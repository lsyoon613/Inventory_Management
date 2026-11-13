import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, mkdir, rmdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';

test('HTTP persistence: save, sheet failure, replay, correction, disk failure, restart', async t => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'inventory-template-test-'));
  let sheetCalls = 0;
  const sheet = http.createServer((req, res) => {
    req.resume(); res.setHeader('Content-Type', 'application/json');
    if (req.method === 'POST') { sheetCalls++; res.end(JSON.stringify({ status: 'error', message: 'simulated failure' })); }
    else res.end(JSON.stringify([{ 자산코드: 'TEST-ASSET-002', 자산명: 'OLD SHEET NAME' }]));
  });
  sheet.listen(0, '127.0.0.1'); await once(sheet, 'listening');
  const sheetPort = (sheet.address() as any).port;
  const portReservation = http.createServer(); portReservation.listen(0, '127.0.0.1'); await once(portReservation, 'listening');
  const port = (portReservation.address() as any).port; await new Promise<void>(r => portReservation.close(() => r()));
  const base = `http://127.0.0.1:${port}`;
  let child: ReturnType<typeof spawn>;
  let output = '';
  async function start() {
    child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
      cwd: path.resolve('.'), windowsHide: true,
      env: { ...process.env, NODE_ENV: 'production', PORT: String(port), HOST: '127.0.0.1', DATA_DIR: dataDir, GOOGLE_SHEET_URL: `http://127.0.0.1:${sheetPort}/exec`, K_SERVICE: '', STORAGE_BACKEND: 'local', ADMIN_INITIAL_PASSWORD: 'test-only-password' },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    child.stdout!.on('data', b => { output += b; }); child.stderr!.on('data', b => { output += b; });
    for (let i = 0; i < 100; i++) {
      try { if ((await fetch(base + '/api/assets')).ok) return; } catch {}
      if (child.exitCode !== null) throw new Error(output);
      await new Promise(r => setTimeout(r, 100));
    }
    throw new Error('Server did not start: ' + output);
  }
  async function stop() { if (child && child.exitCode === null) { const exited = once(child, 'exit'); child.kill(); await exited; } }
  t.after(async () => { await stop(); await new Promise<void>(r => sheet.close(() => r())); });
  const get = async (route: string) => fetch(base + route).then(r => r.json());
  const post = async (route: string, body: any, id: string) => {
    const response = await fetch(base + route, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Mutation-Id': id }, body: JSON.stringify(body) });
    return { status: response.status, data: await response.json() };
  };
  await start();
  assert.equal((await get('/api/assets')).assets.length, 0, 'startup must not import from Sheets');
  const asset = { 자산코드: 'TEST-ASSET-002', 자산명: 'NEW NAME', 자산위치: 'Room A', 자산분류: '비품' };
  const saved = await post('/api/assets', asset, 'asset-request-1');
  assert.equal(saved.data.success, true);
  assert.equal(saved.data.googleSheetSync.success, false, 'HTTP 200 status:error must not become success');
  const firstCallCount = sheetCalls;
  assert.equal((await post('/api/assets', asset, 'asset-request-1')).data.success, true);
  assert.equal(sheetCalls, firstCallCount, 'lost response retry must not repeat sheet writes');
  assert.equal((await get('/api/asset-histories')).histories.length, 1);
  assert.equal((await post('/api/assets', { ...asset, 자산명: 'conflict' }, 'asset-request-1')).status, 409);
  const readOnly = await get('/api/google-sheets/assets');
  assert.equal(readOnly.assets[0].자산명, 'OLD SHEET NAME');
  assert.equal((await get('/api/assets')).assets[0].자산명, 'NEW NAME', 'sheet reads cannot overwrite server');
  await post('/api/audit-sessions', { id: 'round-test', name: '테스트 회차' }, 'round-setup');
  await post('/api/assets/batch', { assets: [], sessionId: 'round-test', targetCodes: [asset.자산코드] }, 'membership-setup');
  const audit = { sessionId: 'round-test', id: 'audit-1', assetCode: asset.자산코드, auditDate: '2026-11-12', auditTimestamp: '2026-11-12T01:00:00Z', result: '정상', actualLocation: 'Room B', memo: 'saved memo', isCompleted: true };
  assert.equal((await post('/api/audit-records', audit, 'audit-request-1')).data.success, true);
  let data = await get('/api/assets'); assert.equal(data.assets[0].최근재물조사결과, '정상'); assert.equal(data.assets[0].자산위치, 'Room B');
  await post('/api/audit-records', audit, 'audit-request-1');
  assert.equal((await get('/api/audit-records')).records.length, 1);
  const corrected = { ...audit, result: '수리필요', editHistory: [{ editedAt: '2026-11-12T02:00:00Z', previousResult: '정상', reason: 'rechecked' }] };
  await post('/api/audit-records', corrected, 'correction-1');
  assert.equal((await get('/api/audit-records')).records[0].result, '수리필요');
  assert.equal((await get('/api/assets')).assets[0].최근재물조사결과, '수리필요');
  await post('/api/assets', { ...asset, 자산명: 'EDIT FROM ANOTHER DEVICE', 최근재물조사일: null, 최근재물조사결과: '미조사' }, 'stale-device-edit');
  assert.equal((await get('/api/assets')).assets[0].최근재물조사결과, '수리필요', 'stale asset form must not erase audit summary');
  await post('/api/assets/batch', { assets: [{ ...asset, 최근재물조사일: null, 최근재물조사결과: '미조사' }] }, 'import-batch');
  assert.equal((await get('/api/assets')).assets[0].최근재물조사결과, '수리필요', 'Excel re-import preserves audit summary');
  await post('/api/audit-records', { ...audit, id: 'older', auditDate: '2026-11-01', auditTimestamp: '2026-11-01T00:00:00Z' }, 'old-audit');
  assert.equal((await get('/api/assets')).assets[0].최근재물조사결과, '수리필요', 'late offline records cannot replace a newer summary');
  const dbFile = path.join(dataDir, 'app_store.json');
  const beforeFailure = await readFile(dbFile, 'utf8');
  await mkdir(dbFile + '.tmp');
  const failed = await post('/api/assets', { 자산코드: 'TEST-ASSET-001', 자산명: 'DISK FAILURE TEST' }, 'disk-fail');
  assert.equal(failed.status, 500); assert.equal(failed.data.success, false);
  assert.equal((await get('/api/assets')).assets.length, 1, 'failed disk write must roll back memory');
  assert.equal(await readFile(dbFile, 'utf8'), beforeFailure);
  await rmdir(dbFile + '.tmp');
  await stop(); await start();
  assert.equal((await get('/api/assets')).assets[0].최근재물조사결과, '수리필요');
  const callsBeforeReplay = sheetCalls;
  await post('/api/audit-records', audit, 'audit-request-1');
  assert.equal(sheetCalls, callsBeforeReplay);
  assert.equal((await get('/api/audit-records')).records.length, 2);
  assert.equal((await get('/api/audit-records')).records.find((r: any) => r.id === 'audit-1').result, '수리필요', 'replaying an old request must not undo a later correction');
  const retry = await post('/api/assets', { 자산코드: 'TEST-ASSET-001', 자산명: 'DISK FAILURE TEST' }, 'disk-fail');
  assert.equal(retry.data.success, true, 'disk failure must not leave a false receipt');
  const move = { id: 'move-1', assetCode: asset.자산코드, toLocation: 'Room C', toDepartment: 'Team B' };
  await post('/api/move-records', move, 'move-request');
  assert.equal((await get('/api/assets')).assets[0].자산위치, 'Room C');
  await post('/api/move-records', move, 'move-request');
  assert.equal((await get('/api/move-records')).records.filter((record: any) => record.id === 'move-1').length, 1);
  await post('/api/disposal-records', { id: 'disposal-1', assetCode: asset.자산코드, type: 'disposal' }, 'disposal-request');
  assert.equal((await get('/api/assets')).assets[0].자산상태, '폐기');
});
