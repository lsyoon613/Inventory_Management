import test from 'node:test';
import assert from 'node:assert/strict';
import { indexedDB } from 'fake-indexeddb';
import { renderToStaticMarkup } from 'react-dom/server';
import React from 'react';
import { saveWithOutbox, pendingWrites, retryPendingWrites, receiptMessage, reportServerReadStatus, rememberDataEpoch, currentDataEpoch } from '../src/services/saveQueue';
import { loadAuditHistory } from '../src/services/auditHistory';
import { cacheAuditRecords, getAuditRecordsByAsset } from '../src/db/indexedDb';
import { SaveStatusBanner } from '../src/components/SaveStatusBanner';

const values = new Map<string, string>();
const storage = { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => { values.set(k, v); }, removeItem: (k: string) => values.delete(k) };
const win = new EventTarget() as any; win.indexedDB = indexedDB;
Object.assign(globalThis, { window: win, localStorage: storage });
const testNavigator = { onLine: true };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: testNavigator });

test('offline status, HTTP errors, lost response, durable queue, and retry', async () => {
  values.clear(); testNavigator.onLine = false;
  const offline = await saveWithOutbox('/api/audit-records', { id: 'offline-1' });
  assert.equal(offline.success, false); assert.equal(offline.pending, true); assert.equal(pendingWrites().length, 1);
  assert.match(receiptMessage(offline), /서버에 저장되지 않았습니다/);
  const html = renderToStaticMarkup(React.createElement(SaveStatusBanner));
  assert.match(html, /서버 전송 대기 1건/); assert.match(html, /다른 기기에서는 보이지 않을 수 있습니다/);
  testNavigator.onLine = true;
  let mutationId = '';
  globalThis.fetch = (async (_url: any, options: any) => { mutationId = options.headers['X-Mutation-Id']; return new Response(JSON.stringify({ success: false, message: 'disk failed' }), { status: 500 }); }) as any;
  await retryPendingWrites(); assert.equal(pendingWrites().length, 1, '500 must retain queued data');
  const id = pendingWrites()[0].id;
  globalThis.fetch = (async () => { throw new TypeError('response lost'); }) as any;
  await retryPendingWrites(); assert.equal(pendingWrites()[0].id, id);
  globalThis.fetch = (async (_url: any, options: any) => { assert.equal(options.headers['X-Mutation-Id'], mutationId); return Response.json({ success: true }); }) as any;
  await retryPendingWrites(); assert.equal(pendingWrites().length, 0);
  assert.match(renderToStaticMarkup(React.createElement(SaveStatusBanner)), /서버 저장 완료/);
  assert.match(receiptMessage({ success: true, storage: 'google-sheets' }), /구글 시트 저장 완료/);
});

test('new device reads server history; pending correction overlays and empty cache is authoritative', async () => {
  values.clear(); testNavigator.onLine = true;
  const record = { id: 'history-1', assetCode: 'TEST-ASSET-002', auditDate: '2026-11-12', auditTimestamp: '2026-11-12T10:00:00Z', result: '정상', memo: 'server memo' } as any;
  assert.equal((await getAuditRecordsByAsset(record.assetCode)).length, 0);
  globalThis.fetch = (async () => Response.json({ success: true, records: [record] })) as any;
  let history = await loadAuditHistory(record.assetCode);
  assert.equal(history.records[0].memo, 'server memo'); assert.equal(history.offline, false);
  testNavigator.onLine = false;
  await saveWithOutbox('/api/audit-records', { ...record, result: '수리필요' });
  history = await loadAuditHistory(record.assetCode);
  assert.equal(history.records.length, 1); assert.equal(history.records[0].result, '수리필요');
  await cacheAuditRecords([record]);
  values.clear(); globalThis.fetch = (async () => { throw new Error('offline'); }) as any;
  history = await loadAuditHistory(record.assetCode); assert.equal(history.offline, true); assert.equal(history.records.length, 1);
  testNavigator.onLine = true;
  globalThis.fetch = (async () => Response.json({ success: true, records: [] })) as any;
  history = await loadAuditHistory(record.assetCode); assert.equal(history.records.length, 0, 'do not resurrect stale local histories');
  await cacheAuditRecords([]); assert.equal((await getAuditRecordsByAsset(record.assetCode)).length, 0);
});

test('active transmission is blue; failure stays amber; confirmed retry turns green', async () => {
  values.clear(); testNavigator.onLine = true; reportServerReadStatus(true);
  let respond!: (value: Response) => void;
  let entered!: () => void;
  const started = new Promise<void>(r => { entered = r; });
  globalThis.fetch = (async () => { entered(); return new Promise<Response>(r => { respond = r; }); }) as any;
  const pending = saveWithOutbox('/api/audit-records', { id: 'banner-test' });
  await started;
  const during = renderToStaticMarkup(React.createElement(SaveStatusBanner));
  assert.match(during, /저장 중/);
  assert.match(during, /bg-blue-50/);
  assert.doesNotMatch(during, /다시 전송|bg-amber-100|구글 시트 저장 완료/);
  respond(Response.json({ success: false, message: 'storage unavailable' }, { status: 503 }));
  await pending;
  const failed = renderToStaticMarkup(React.createElement(SaveStatusBanner));
  assert.match(failed, /bg-amber-100/);
  assert.match(failed, /다시 전송/);
  assert.equal(pendingWrites().length, 1);
  globalThis.fetch = (async () => Response.json({ success: true, storage: 'google-sheets' })) as any;
  await retryPendingWrites();
  const saved = renderToStaticMarkup(React.createElement(SaveStatusBanner));
  assert.match(saved, /bg-emerald-100/);
  assert.match(saved, /구글 시트 저장 완료/);
  assert.equal(pendingWrites().length, 0);
});

test('quota failure must not claim a locally saved request', async () => {
  values.clear(); testNavigator.onLine = false;
  const original = storage.setItem;
  storage.setItem = () => { throw new Error('quota exceeded'); };
  try { await assert.rejects(saveWithOutbox('/api/audit-records', { id: 'quota' }), /저장되지 않았습니다/); }
  finally { storage.setItem = original; }
  assert.equal(pendingWrites().length, 0);
});

test('server read failure is visible even when the device reports online', () => {
  values.clear(); testNavigator.onLine = true;
  reportServerReadStatus(false);
  assert.match(renderToStaticMarkup(React.createElement(SaveStatusBanner)), /서버의 최신 자료를 조회하지 못했습니다/);
  reportServerReadStatus(true);
});


test('reset isolates stale offline requests and sends only newly entered data', async () => {
  values.clear(); testNavigator.onLine = false;
  await saveWithOutbox('/api/assets', { 자산코드: 'OLD' });
  assert.equal(pendingWrites().length, 1);
  rememberDataEpoch('new-dataset');
  assert.equal(currentDataEpoch(), 'new-dataset');
  assert.equal(pendingWrites().length, 0);
  assert.equal(JSON.parse(values.get('INVENTORY_TEMPLATE_PRE_RESET_WRITES_V1')!)[0].body.자산코드, 'OLD');
  testNavigator.onLine = true;
  let calls = 0;
  globalThis.fetch = (async (_url: any, options: any) => {
    calls++;
    assert.equal(options.headers['X-Data-Epoch'], 'new-dataset');
    assert.equal(JSON.parse(options.body).자산코드, 'NEW');
    return Response.json({ success: true, storage: 'google-sheets' });
  }) as any;
  await retryPendingWrites(); assert.equal(calls, 0);
  await saveWithOutbox('/api/assets', { 자산코드: 'NEW' });
  assert.equal(calls, 1);
});
