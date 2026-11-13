import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { gasHarness } from './gasHarness';

test('rename initialized tabs: only three legacy sheets deleted, atomic failure and rerun safe', () => {
  const gas = gasHarness();
  gas.prepareLegacyLayout();
  const expected = gas.rows('앱_재물조사결과표');
  gas.fail();
  assert.throws(() => gas.finalize(), /Simulated/);
  assert.deepEqual(gas.rows('재물조사결과표'), [['legacy'], ['old-data']]);
  assert.deepEqual(gas.rows('앱_재물조사결과표'), expected);
  gas.finalize();
  assert.deepEqual(gas.rows('재물조사결과표'), expected);
  assert.equal(gas.rows('앱_재물조사결과표'), undefined);
  assert.deepEqual(gas.rows('저장상태')[1], [0, 'empty']);
  const batches = gas.batches;
  gas.finalize();
  assert.equal(gas.batches, batches);
});

test('Apps Script: exact columns, actual results, atomic failures, CAS, authentication and unknown actions', () => {
  const gas = gasHarness();
  const state: any = { admin: { name: 'test' }, assets: [{ 자산코드: 'TEST-ASSET-001', 자산명: 'dd' }], auditRecords: [{ id: 'audit1', assetCode: 'TEST-ASSET-001', assetName: 'dd', result: '정상', memo: '=IMPORTXML("bad")', isCompleted: true }], assetHistories: [], auditSessions: [], moveRecords: [], disposalRecords: [], categories: [], masterCodes: [], mutations: {}, sessions: {} };
  assert.equal(gas.post({ action: 'readState' }).code, 'AUTH_REQUIRED');
  assert.equal(gas.call({ action: 'deleteAsset' }).status, 'error');
  assert.equal(gas.call({ action: 'readState' }).state, null);
  assert.equal(gas.call({ action: 'commitState', expectedRevision: 0, state }).status, 'success');
  const rows = gas.rows('재물조사결과표');
  const header = rows[0], row = rows[1];
  assert.equal(row[header.indexOf('자산코드')], 'TEST-ASSET-001');
  assert.equal(row[header.indexOf('자산명')], 'dd');
  assert.equal(row[header.indexOf('조사결과')], '정상');
  assert.equal(row[header.indexOf('조사메모')], '=IMPORTXML("bad")');
  assert.deepEqual(gas.call({ action: 'readState' }).state, state);
  state.auditRecords[0].result = '수리필요';
  assert.equal(gas.call({ action: 'commitState', expectedRevision: 0, state }).code, 'CONFLICT');
  gas.fail();
  assert.equal(gas.call({ action: 'commitState', expectedRevision: 1, state }).status, 'error');
  assert.equal(gas.call({ action: 'readState' }).state.auditRecords[0].result, '정상');
  assert.equal(gas.call({ action: 'commitState', expectedRevision: 1, state }).status, 'success');
  assert.equal(gas.call({ action: 'readState' }).state.auditRecords.length, 1);
  assert.equal(gas.call({ action: 'readState', revision: 2 }).notModified, true);
  state.auditRecords = []; state.assets = [];
  assert.equal(gas.call({ action: 'commitState', expectedRevision: 2, state }).status, 'success');
  assert.equal(gas.call({ action: 'readState' }).state.assets.length, 0);
});

test('Sheets primary HTTP: two instances, response loss/retry, correction, failure, fresh restart and 1500 assets', async t => {
  const gas = gasHarness();
  let loseResponse = false;
  const remote = http.createServer((req, res) => {
    req.setEncoding('utf8');
    let raw = ''; req.on('data', b => raw += b);
    req.on('end', () => {
      const data = JSON.parse(raw);
      if (data.action === 'commitState') assert.ok(data.state.assets.every((x: any) => x.자산코드), 'Invalid outgoing assets: ' + JSON.stringify(data.state.assets.filter((x: any) => !x.자산코드).slice(0, 1)));
      const result = gas.post(data);
      if (loseResponse && data.action === 'commitState') { loseResponse = false; res.destroy(); return; }
      res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(result));
    });
  });
  remote.listen(0, '127.0.0.1'); await once(remote, 'listening');
  const url = `http://127.0.0.1:${(remote.address() as any).port}/exec`;
  const children: ReturnType<typeof spawn>[] = [];
  async function start() {
    const reservation = http.createServer(); reservation.listen(0, '127.0.0.1'); await once(reservation, 'listening');
    const port = (reservation.address() as any).port;
    await new Promise<void>(r => reservation.close(() => r()));
    const base = `http://127.0.0.1:${port}`;
    let output = '';
    const child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
      cwd: path.resolve('.'), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, NODE_ENV: 'test', PORT: String(port), HOST: '127.0.0.1', K_SERVICE: 'test-cloud-run', STORAGE_BACKEND: 'google-sheets', GOOGLE_SHEET_URL: url, GOOGLE_SHEET_SECRET: gas.secret, DATA_DIR: path.join(path.resolve('.'), 'nonexistent-unused-cache'), ADMIN_INITIAL_PASSWORD: 'test-only-password' }
    });
    children.push(child);
    child.stdout!.on('data', b => output += b); child.stderr!.on('data', b => output += b);
    for (let i = 0; i < 150; i++) {
      try { if ((await fetch(base + '/api/assets')).ok) return base; } catch {}
      if (child.exitCode !== null) throw new Error(output);
      await new Promise(r => setTimeout(r, 100));
    }
    throw new Error(output);
  }
  t.after(async () => {
    for (const child of children) if (child.exitCode === null) { const exit = once(child, 'exit'); child.kill(); await exit; }
    await new Promise<void>(r => remote.close(() => r()));
  });
  const get = (base: string, route: string) => fetch(base + route).then(r => r.json());
  const post = async (base: string, route: string, body: any, id: string) => {
    const r = await fetch(base + route, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Mutation-Id': id }, body: JSON.stringify(body) });
    return { status: r.status, data: await r.json() };
  };
  const a = await start(), b = await start();
  const assets = Array.from({ length: 1500 }, (_, i) => ({ 자산코드: i ? `A-${i}` : 'TEST-ASSET-001', 자산명: i ? `비품 ${i}` : 'dd', 자산위치: 'Room A' }));
  assert.equal((await post(a, '/api/assets/batch', { assets }, 'upload1500')).data.success, true);
  const uploaded = gas.call({ action: 'readState' }).state.assets;
  assert.equal(uploaded.length, 1500);
  assert.ok(uploaded.every((x: any) => x.자산코드), JSON.stringify(uploaded.filter((x: any) => !x.자산코드).slice(0, 2)));
  await post(a, '/api/audit-sessions', { id: 'session-2026-1', name: '정기조사' }, 'round-setup');
  await post(a, '/api/assets/batch', { assets: [], sessionId: 'session-2026-1', targetCodes: ['TEST-ASSET-001'] }, 'membership-setup');
  const audit = { id: 'audit-1', assetCode: 'TEST-ASSET-001', assetName: 'dd', sessionId: 'session-2026-1', sessionName: '정기조사', auditDate: '2026-11-13', result: '정상', actualLocation: 'Room B', memo: '실제 조사 메모', isCompleted: true };
  let saved = await post(b, '/api/audit-records', audit, 'audit-request');
  assert.equal(saved.data.success, true, JSON.stringify(saved));
  assert.equal(saved.data.storage, 'google-sheets');
  let remoteState = gas.call({ action: 'readState' }).state;
  assert.equal(remoteState.assets.length, 1500);
  assert.equal(remoteState.auditRecords[0].memo, '실제 조사 메모');
  assert.equal(remoteState.assets[0].최근재물조사결과, '정상');
  const corrected = { ...audit, result: '수리필요', memo: '재확인 메모', editHistory: [{ previousResult: '정상', reason: '재확인' }] };
  loseResponse = true;
  assert.equal((await post(a, '/api/audit-records', corrected, 'correct1')).status, 503);
  saved = await post(b, '/api/audit-records', corrected, 'correct1');
  assert.equal(saved.data.success, true);
  assert.equal(gas.call({ action: 'readState' }).state.auditRecords.length, 1);
  const correctionHistory = gas.call({ action: 'readState' }).state.assetHistories.find((x: any) => x.id === 'change-correct1');
  assert.ok(correctionHistory.changes.some((x: any) => x.fieldName === 'memo' && x.beforeValue === '실제 조사 메모' && x.afterValue === '재확인 메모'));
  assert.ok(correctionHistory.changes.some((x: any) => x.fieldName === 'result' && x.beforeValue === '정상' && x.afterValue === '수리필요'));
  const count = gas.batches;
  await post(a, '/api/audit-records', audit, 'audit-request');
  assert.equal(gas.batches, count, 'replay cannot revert a correction');
  gas.fail();
  const failed = await post(a, '/api/audit-records', { ...corrected, result: '분실' }, 'failed1');
  assert.equal(failed.status, 503);
  assert.equal(gas.call({ action: 'readState' }).state.auditRecords[0].result, '수리필요');
  assert.equal(gas.call({ action: 'readState' }).state.mutations.failed1, undefined);
  const c = await start();
  assert.equal((await get(c, '/api/audit-records')).records[0].result, '수리필요');
  assert.equal((await get(c, '/api/assets')).assets[0].최근재물조사결과, '수리필요');
  const concurrent = await Promise.all([
    post(a, '/api/assets', { 자산코드: 'NEW-A', 자산명: 'A' }, 'new-a'),
    post(b, '/api/assets', { 자산코드: 'NEW-B', 자산명: 'B' }, 'new-b')
  ]);
  for (let i = 0; i < 2; i++) if (concurrent[i].status === 409) {
    const label = i ? 'B' : 'A';
    assert.equal((await post(i ? b : a, '/api/assets', { 자산코드: 'NEW-' + label, 자산명: label }, 'new-' + label.toLowerCase())).data.success, true);
  } else assert.equal(concurrent[i].data.success, true, JSON.stringify(concurrent[i]));
  remoteState = gas.call({ action: 'readState' }).state;
  assert.ok(remoteState.assets.some((x: any) => x.자산코드 === 'NEW-A'));
  assert.ok(remoteState.assets.some((x: any) => x.자산코드 === 'NEW-B'));
  assert.equal((await post(a, '/api/google-sheets/sync-audit', audit, 'unsupported')).status, 400);
  assert.equal((await get(a, '/api/no-such-route')).success, false);
  // Independent clients repeatedly retrieve the authoritative state, without cookies/cache.
  for (let i = 0; i < 24; i++) {
    const base = [a, b, c][i % 3];
    assert.equal((await post(base, '/api/assets', { 자산코드: `REPEAT-${i}`, 자산명: `반복 ${i}` }, `repeat-${i}`)).data.success, true);
    const loaded = await get(base, '/api/assets');
    assert.ok(loaded.assets.some((x: any) => x.자산코드 === `REPEAT-${i}`));
    assert.equal((await get(base, '/api/audit-records')).records[0].memo, '재확인 메모');
  }
  assert.equal(gas.call({ action: 'readState' }).state.auditSessions.length, 1, 'only explicit test round exists');
  const login = await post(a, '/api/auth/login', { username: 'admin', password: 'test-only-password' }, 'login');
  assert.equal(login.data.success, true);
  const resetBody = { resetId: 'reset-test-1', expectedEpoch: 'legacy', confirmation: '테스트 완료 후 전체 비품자료 초기화' };
  const reset = async (body: any = resetBody) => {
    const r = await fetch(a + '/api/db/reset-business-data', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${login.data.token}` }, body: JSON.stringify(body) });
    return { status: r.status, data: await r.json() };
  };
  assert.equal((await post(a, '/api/db/reset-business-data', resetBody, 'unauthorized')).status, 401);
  assert.equal((await reset({ ...resetBody, confirmation: '' })).status, 400);
  const before = gas.call({ action: 'readState' }).state;
  gas.fail();
  assert.equal((await reset()).status, 503);
  assert.equal(gas.call({ action: 'readState' }).state.assets.length, before.assets.length);
  const cleared = await reset();
  assert.equal(cleared.data.success, true);
  const after = gas.call({ action: 'readState' }).state;
  for (const key of ['assets', 'auditRecords', 'auditSessions', 'moveRecords', 'disposalRecords', 'assetHistories']) assert.equal(after[key].length, 0, key);
  assert.equal(Object.keys(after.mutations).length, 0);
  for (const key of ['categories', 'masterCodes', 'admin']) assert.deepEqual(after[key], before[key], key);
  assert.equal((await post(b, '/api/assets', assets[0], 'upload1500')).data.code, 'DATA_RESET');
  assert.equal((await post(c, '/api/audit-records', audit, 'stale-audit')).data.code, 'DATA_RESET');
  const d = await start();
  for (let i = 0; i < 12; i++) assert.equal((await get(d, '/api/assets')).assets.length, 0);
  const fresh = await fetch(d + '/api/assets', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Data-Epoch': cleared.data.dataEpoch, 'X-Mutation-Id': 'post-reset' }, body: JSON.stringify({ 자산코드: 'REAL-1', 자산명: '초기화 이후' }) });
  assert.equal((await fresh.json()).success, true);
  assert.equal((await reset()).data.success, true, 'retrying reset must not erase subsequent records');
  assert.equal(gas.call({ action: 'readState' }).state.assets.length, 1);

});
