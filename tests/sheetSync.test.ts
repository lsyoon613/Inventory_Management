import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { gasHarness } from './gasHarness';

const serial = (year: number, month: number, day: number) =>
  (Date.UTC(year, month - 1, day) - Date.UTC(1899, 11, 30)) / 86400000;

function baseState() {
  return {
    admin: { name: 'tester' },
    assets: [
      {
        자산분류: '전산기기',
        자산코드: 'A-001',
        자산명: '노트북',
        취득일자: '2024-03-01',
        취득수량: 1,
        현재수량: 1,
        자산금액: 1500000,
        감가상각충당금: 300000,
        잔존가액: 1200000,
        자산상태: '사용중(정상)',
        자산위치: '1층 사무실',
        운영부서: '총무팀',
        용도: '업무',
        위치: '1층 사무실'
      }
    ],
    auditRecords: [],
    assetHistories: [],
    auditSessions: [{ id: 'round-1', name: '2026 상반기' }],
    moveRecords: [],
    disposalRecords: [],
    categories: [],
    masterCodes: [],
    mutations: {},
    sessions: {}
  };
}

function column(header: any[], label: string) {
  const index = header.indexOf(label);
  assert.ok(index >= 0, 'missing column: ' + label);
  return index;
}

test('Sheets -> app reconcile: visible edits, CAS revision bump, expiry of stale write', () => {
  const gas = gasHarness();
  let state: any = baseState();
  assert.equal(gas.call({ action: 'commitState', expectedRevision: 0, state }).status, 'success');
  assert.equal(gas.call({ action: 'readState', revision: 1 }).notModified, true);
  assert.notEqual(gas.property('STATE_COUNTS'), null);

  const header = gas.rows('자산대장')[0];
  const nameCol = column(header, '자산명');
  const dateCol = column(header, '취득일자');
  const amountCol = column(header, '자산금액');
  const qtyCol = column(header, '현재수량');
  gas.setCell('자산대장', 1, nameCol, '시트에서 수정한 노트북');
  gas.setCell('자산대장', 1, dateCol, serial(2026, 2, 10));
  gas.setCell('자산대장', 1, amountCol, '2,500,000');
  gas.setCell('자산대장', 1, qtyCol, '3');
  gas.markDirty('자산대장');

  const read = gas.call({ action: 'readState', revision: 1 });
  assert.equal(read.status, 'success', JSON.stringify(read));
  assert.equal(read.revision, 2);
  assert.equal(read.state.assets[0].자산명, '시트에서 수정한 노트북');
  assert.equal(read.state.assets[0].취득일자, '2026-02-10');
  assert.equal(read.state.assets[0].자산금액, 2500000);
  assert.equal(read.state.assets[0].현재수량, 3);
  assert.equal(read.state.assets[0].위치, '1층 사무실');

  const jsonCol = column(header, '시스템데이터_JSON');
  assert.equal(JSON.parse(gas.rows('자산대장')[1][jsonCol]).자산명, '시트에서 수정한 노트북');
  assert.equal(gas.property('SHEET_DIRTY_TOKEN'), null);

  const batches = gas.batches;
  assert.equal(gas.call({ action: 'readState', revision: 2 }).notModified, true);
  assert.equal(gas.batches, batches, 'clean CAS poll must not rewrite sheets');

  // A client still holding revision 2 cannot overwrite a newer direct sheet edit.
  gas.setCell('자산대장', 1, nameCol, '시트에서 두 번째 수정');
  gas.markDirty('자산대장');
  const stale = gas.call({ action: 'commitState', expectedRevision: 2, state: read.state });
  assert.equal(stale.status, 'error');
  assert.equal(stale.code, 'CONFLICT');

  const after = gas.call({ action: 'readState', revision: 2 });
  assert.equal(after.revision, 3);
  assert.equal(after.state.assets[0].자산명, '시트에서 두 번째 수정');

  // Retrying with the refreshed state keeps the sheet edit and persists the app write.
  after.state.assets.push({
    자산분류: '비품', 자산코드: 'A-002', 자산명: '앱에서 추가', 취득일자: '2025-01-05',
    취득수량: 1, 현재수량: 1, 자산금액: 0, 감가상각충당금: 0, 잔존가액: 0,
    자산상태: '사용중(정상)', 자산위치: '2층', 운영부서: '복지팀', 용도: ''
  });
  const saved = gas.call({ action: 'commitState', expectedRevision: 3, state: after.state });
  assert.equal(saved.status, 'success');
  assert.equal(saved.revision, 4);
  const final = gas.call({ action: 'readState', revision: 3 });
  assert.equal(final.revision, 4);
  assert.equal(final.state.assets.length, 2);
  assert.equal(final.state.assets[0].자산명, '시트에서 두 번째 수정');
});

test('Sheets -> app reconcile: new asset rows, new audit rows, deleted rows and invalid rows', () => {
  const gas = gasHarness();
  assert.equal(gas.call({ action: 'commitState', expectedRevision: 0, state: baseState() }).status, 'success');

  const header = gas.rows('자산대장')[0];
  const nextRow: any[] = new Array(header.length).fill('');
  nextRow[column(header, '자산분류')] = '비품';
  nextRow[column(header, '자산코드')] = 'NEW-001';
  nextRow[column(header, '자산명')] = '시트에서 추가한 의자';
  nextRow[column(header, '취득일자')] = serial(2027, 5, 20);
  nextRow[column(header, '취득수량')] = '2';
  nextRow[column(header, '자산금액')] = '1,200,000';
  gas.appendRow('자산대장', nextRow);

  const auditHeader = gas.rows('재물조사결과표')[0];
  const auditRow: any[] = new Array(auditHeader.length).fill('');
  auditRow[column(auditHeader, '기록ID')] = 'audit-sheet-1';
  auditRow[column(auditHeader, '회차명')] = '2026 상반기';
  auditRow[column(auditHeader, '자산명')] = '시트에서 추가한 의자';
  auditRow[column(auditHeader, '자산코드')] = 'NEW-001';
  auditRow[column(auditHeader, '조사일자')] = serial(2026, 6, 1);
  auditRow[column(auditHeader, '조사결과')] = '정상';
  auditRow[column(auditHeader, '조사완료여부')] = '완료';
  auditRow[column(auditHeader, '회차ID')] = 'round-1';
  gas.appendRow('재물조사결과표', auditRow);
  gas.markDirty('자산대장');

  const created = gas.call({ action: 'readState', revision: 1 });
  assert.equal(created.status, 'success', JSON.stringify(created));
  assert.equal(created.revision, 2);
  assert.equal(created.state.assets.length, 2);
  const added = created.state.assets.find((asset: any) => asset.자산코드 === 'NEW-001');
  assert.equal(added.자산명, '시트에서 추가한 의자');
  assert.equal(added.취득일자, '2027-05-20');
  assert.equal(added.취득수량, 2);
  assert.equal(added.현재수량, 1);
  assert.equal(added.자산금액, 1200000);
  assert.equal(added.자산상태, '사용중(정상)');
  assert.equal(added.용도, '');
  assert.equal(created.state.auditRecords.length, 1);
  assert.equal(created.state.auditRecords[0].id, 'audit-sheet-1');
  assert.equal(created.state.auditRecords[0].auditDate, '2026-06-01');
  assert.equal(created.state.auditRecords[0].sessionId, 'round-1');
  assert.equal(created.state.auditRecords[0].isCompleted, true);
  assert.equal(gas.call({ action: 'readState', revision: 2 }).notModified, true);

  gas.deleteRow('자산대장', 1); // remove A-001 directly in the sheet
  gas.markDirty('자산대장');
  const deleted = gas.call({ action: 'readState', revision: 2 });
  assert.equal(deleted.status, 'success', JSON.stringify(deleted));
  assert.equal(deleted.revision, 3);
  assert.equal(deleted.state.assets.length, 1);
  assert.equal(deleted.state.assets[0].자산코드, 'NEW-001');

  const invalidRow: any[] = new Array(header.length).fill('');
  invalidRow[column(header, '자산명')] = '코드 없는 행';
  gas.appendRow('자산대장', invalidRow);
  gas.markDirty('자산대장');
  const invalid = gas.call({ action: 'readState', revision: 3 });
  assert.equal(invalid.status, 'error');
  assert.match(invalid.message, /자산코드/);
  assert.notEqual(gas.property('SHEET_DIRTY_TOKEN'), null);

  gas.setCell('자산대장', 2, column(header, '자산코드'), 'NEW-002');
  gas.markDirty('자산대장');
  const fixed = gas.call({ action: 'readState', revision: 3 });
  assert.equal(fixed.status, 'success', JSON.stringify(fixed));
  assert.equal(fixed.revision, 4);
  assert.equal(fixed.state.assets.length, 2);
  assert.ok(fixed.state.assets.some((asset: any) => asset.자산코드 === 'NEW-002'));
});

test('HTTP /api/storage/revision polls the sheet store so direct sheet edits and bulk audits reach the app', async t => {
  const gas = gasHarness();
  const seed: any = baseState();
  seed.assets.push({
    자산분류: '사무기기', 자산코드: 'A-002', 자산명: '프린터', 취득일자: '2022-11-03',
    취득수량: 1, 현재수량: 1, 자산금액: 800000, 감가상각충당금: 0, 잔존가액: 800000,
    자산상태: '사용중(정상)', 자산위치: '2층 사무실', 운영부서: '총무팀', 용도: '출력', 위치: '2층 사무실'
  });
  assert.equal(gas.call({ action: 'commitState', expectedRevision: 0, state: seed }).status, 'success');

  const remote = http.createServer((req, res) => {
    req.setEncoding('utf8');
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', () => {
      const result = gas.post(JSON.parse(raw));
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(result));
    });
  });
  remote.listen(0, '127.0.0.1');
  await once(remote, 'listening');
  const url = `http://127.0.0.1:${(remote.address() as any).port}/exec`;

  const reservation = http.createServer();
  reservation.listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const port = (reservation.address() as any).port;
  await new Promise<void>((resolve) => reservation.close(() => resolve()));
  const base = `http://127.0.0.1:${port}`;
  let output = '';
  const child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    cwd: path.resolve('.'),
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      HOST: '127.0.0.1',
      K_SERVICE: 'test-cloud-run',
      STORAGE_BACKEND: 'google-sheets',
      GOOGLE_SHEET_URL: url,
      GOOGLE_SHEET_SECRET: gas.secret,
      DATA_DIR: path.join(path.resolve('.'), 'nonexistent-unused-cache'),
      ADMIN_INITIAL_PASSWORD: 'test-only-password'
    }
  });
  child.stdout!.on('data', (chunk) => (output += chunk));
  child.stderr!.on('data', (chunk) => (output += chunk));
  t.after(async () => {
    if (child.exitCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
    await new Promise<void>((resolve) => remote.close(() => resolve()));
  });

  for (let i = 0; i < 150; i++) {
    try {
      if ((await fetch(base + '/api/storage/revision')).ok) break;
    } catch {}
    if (child.exitCode !== null) throw new Error(output);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  const first = await fetch(base + '/api/storage/revision').then((r) => r.json());
  assert.equal(first.success, true);
  assert.equal(first.revision, 1);

  const header = gas.rows('자산대장')[0];
  gas.setCell('자산대장', 1, column(header, '자산명'), 'HTTP에서 감지한 수정');
  gas.setCell('자산대장', 1, column(header, '취득일자'), serial(2023, 8, 9));
  gas.markDirty('자산대장');

  const second = await fetch(base + '/api/storage/revision').then((r) => r.json());
  assert.equal(second.success, true);
  assert.equal(second.revision, 2);
  const inventory = await fetch(base + '/api/inventory-state').then((r) => r.json());
  assert.equal(inventory.assets[0].자산명, 'HTTP에서 감지한 수정');
  assert.equal(inventory.assets[0].취득일자, '2023-08-09');

  // Bulk audit endpoint used by the 일괄 재물조사 modal: updates/creates all records together.
  const postBatch = async (id: string, body: any) => {
    const response = await fetch(base + '/api/audit-records/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Mutation-Id': id },
      body: JSON.stringify(body)
    });
    return { status: response.status, data: await response.json() };
  };
  const recordA: any = {
    id: 'audit-b1', assetCode: 'A-001', assetName: '노트북', sessionId: 'round-1', sessionName: '2026 상반기',
    auditDate: '2026-07-01', result: '위치불일치', registeredLocation: '1층 사무실', actualLocation: '2층 강의실',
    memo: '이동 확인', isCompleted: true, inspector: '관리자'
  };
  const recordB: any = {
    id: 'audit-b2', assetCode: 'A-002', assetName: '프린터', sessionId: 'round-1', sessionName: '2026 상반기',
    auditDate: '2026-07-01', result: '정상', registeredLocation: '2층 사무실', actualLocation: '2층 사무실',
    memo: '', isCompleted: true, inspector: '관리자'
  };
  const firstBatch = await postBatch('bulk-audit-1', { records: [recordA, recordB] });
  assert.equal(firstBatch.data.success, true, JSON.stringify(firstBatch));
  assert.equal(firstBatch.data.count, 2);
  let remoteState = gas.call({ action: 'readState' }).state;
  assert.equal(remoteState.auditRecords.length, 2);
  assert.equal(remoteState.auditRecords.find((r: any) => r.id === 'audit-b1').actualLocation, '2층 강의실');
  assert.equal(remoteState.assets.find((a: any) => a.자산코드 === 'A-001').자산위치, '2층 강의실');
  assert.equal(remoteState.assets.find((a: any) => a.자산코드 === 'A-001').최근재물조사결과, '위치불일치');
  assert.equal(remoteState.assets.find((a: any) => a.자산코드 === 'A-002').최근재물조사결과, '정상');
  assert.ok(remoteState.assetHistories.some((h: any) => h.id === 'change-bulk-audit-1-audit-b1'));
  assert.ok(remoteState.assetHistories.some((h: any) => h.id === 'change-bulk-audit-1-audit-b2'));
  const auditSheet = gas.rows('재물조사결과표');
  const auditHeader = auditSheet[0];
  assert.equal(auditSheet[1][column(auditHeader, '실제확인위치')], '2층 강의실');

  // Updating an existing record through bulk keeps one row and records before/after history.
  const updatedA = { ...recordA, result: '정상', actualLocation: '1층 사무실', memo: '원위치 확인' };
  const secondBatch = await postBatch('bulk-audit-2', { records: [updatedA] });
  assert.equal(secondBatch.data.success, true, JSON.stringify(secondBatch));
  assert.equal(secondBatch.data.updated, 1);
  remoteState = gas.call({ action: 'readState' }).state;
  assert.equal(remoteState.auditRecords.length, 2);
  assert.equal(remoteState.auditRecords.find((r: any) => r.id === 'audit-b1').result, '정상');
  assert.equal(remoteState.assets.find((a: any) => a.자산코드 === 'A-001').최근재물조사결과, '정상');
  assert.equal(remoteState.assets.find((a: any) => a.자산코드 === 'A-001').자산위치, '1층 사무실');
  const secondHistory = remoteState.assetHistories.find((h: any) => h.id === 'change-bulk-audit-2-audit-b1');
  assert.ok(secondHistory.changes.some((x: any) => x.fieldName === 'result' && x.beforeValue === '위치불일치' && x.afterValue === '정상'));
  const historyCount = remoteState.assetHistories.length;
  const replay = await postBatch('bulk-audit-2', { records: [updatedA] });
  assert.equal(replay.data.success, true);
  assert.equal(gas.call({ action: 'readState' }).state.assetHistories.length, historyCount, 'replay must not duplicate history');

  // One invalid record rejects the whole batch before any mutation.
  const bad = await postBatch('bulk-audit-bad', {
    records: [{ ...updatedA, result: '수리필요', memo: '적용되면 안 됨' }, { ...recordB, id: 'audit-bad', assetCode: 'NO-SUCH' }]
  });
  assert.equal(bad.data.success, false);
  remoteState = gas.call({ action: 'readState' }).state;
  assert.equal(remoteState.auditRecords.find((r: any) => r.id === 'audit-b1').result, '정상');
  assert.equal(remoteState.assets.find((a: any) => a.자산코드 === 'A-001').최근재물조사결과, '정상');

  // Operating info-only bulk edit updates selected assets and sheets without touching audit records.
  const infoBody = {
    records: [],
    assetFields: {
      운영부서: '운영1팀',
      관리부서: '관리1팀',
      운영담당자정: '김정',
      운영담당자부: '이부'
    },
    targetAssetCodes: ['A-001', 'A-002'],
    editor: '관리자'
  };
  const infoBatch = await postBatch('bulk-info-1', infoBody);
  assert.equal(infoBatch.data.success, true, JSON.stringify(infoBatch));
  assert.equal(infoBatch.data.count, 0);
  assert.equal(infoBatch.data.assetUpdated, 2);
  assert.equal(infoBatch.data.assetTargetCount, 2);
  assert.equal(infoBatch.data.moveCreated, 2);
  remoteState = gas.call({ action: 'readState' }).state;
  assert.equal(remoteState.auditRecords.length, 2);
  for (const code of ['A-001', 'A-002']) {
    const asset = remoteState.assets.find((a: any) => a.자산코드 === code);
    assert.equal(asset.운영부서, '운영1팀');
    assert.equal(asset.관리부서, '관리1팀');
    assert.equal(asset.운영담당자정, '김정');
    assert.equal(asset.운영담당자부, '이부');
    const history = remoteState.assetHistories.find((h: any) => h.id === `asset-bulk-bulk-info-1-${code}`);
    assert.ok(history, 'asset history should be recorded for ' + code);
    assert.equal(history.reason, '비품 정보 일괄 수정');
    assert.equal(history.editor, '관리자');
    assert.ok(history.changes.some((x: any) => x.fieldName === '운영부서' && x.beforeValue === '총무팀' && x.afterValue === '운영1팀'));
    assert.ok(history.changes.some((x: any) => x.fieldName === '운영담당자정' && x.afterValue === '김정'));
    const move = remoteState.moveRecords.find((m: any) => m.id === `edit-move-bulk-info-1-${code}`);
    assert.ok(move, 'department change should create a move record for ' + code);
    assert.equal(move.fromDepartment, '총무팀');
    assert.equal(move.toDepartment, '운영1팀');
  }
  const assetSheet = gas.rows('자산대장');
  const assetHeader = assetSheet[0];
  const assetJsonCol = column(assetHeader, '시스템데이터_JSON');
  const sheetRowA = assetSheet.find((row: any[]) => row[column(assetHeader, '자산코드')] === 'A-001');
  assert.equal(sheetRowA[column(assetHeader, '운영부서')], '운영1팀');
  const sheetJsonA = JSON.parse(sheetRowA[assetJsonCol]);
  assert.equal(sheetJsonA.관리부서, '관리1팀');
  assert.equal(sheetJsonA.운영담당자정, '김정');
  assert.equal(sheetJsonA.운영담당자부, '이부');

  const historyCountAfterInfo = remoteState.assetHistories.length;
  const moveCountAfterInfo = remoteState.moveRecords.length;
  const replayInfo = await postBatch('bulk-info-1', infoBody);
  assert.equal(replayInfo.data.success, true);
  const afterInfoReplay = gas.call({ action: 'readState' }).state;
  assert.equal(afterInfoReplay.assetHistories.length, historyCountAfterInfo, 'replay must not duplicate asset info history');
  assert.equal(afterInfoReplay.moveRecords.length, moveCountAfterInfo, 'replay must not duplicate move records');

  // Combined edit changes only checked operating fields and keeps the rest intact.
  const combinedAudit = { ...updatedA, result: '위치불일치', actualLocation: '3층 강의실', memo: '일괄 이동' };
  const combined = await postBatch('bulk-info-2', {
    records: [combinedAudit],
    assetFields: { 운영담당자정: '박정' },
    targetAssetCodes: ['A-001'],
    editor: '관리자'
  });
  assert.equal(combined.data.success, true, JSON.stringify(combined));
  assert.equal(combined.data.count, 1);
  assert.equal(combined.data.updated, 1);
  assert.equal(combined.data.assetUpdated, 1);
  remoteState = gas.call({ action: 'readState' }).state;
  const combinedAsset = remoteState.assets.find((a: any) => a.자산코드 === 'A-001');
  assert.equal(combinedAsset.운영담당자정, '박정');
  assert.equal(combinedAsset.운영부서, '운영1팀');
  assert.equal(combinedAsset.관리부서, '관리1팀');
  assert.equal(combinedAsset.운영담당자부, '이부');
  assert.equal(combinedAsset.자산위치, '3층 강의실');
  assert.equal(remoteState.auditRecords.find((r: any) => r.id === 'audit-b1').result, '위치불일치');
  const combinedHistory = remoteState.assetHistories.find((h: any) => h.id === 'asset-bulk-bulk-info-2-A-001');
  assert.ok(combinedHistory);
  assert.deepEqual(combinedHistory.changes.map((x: any) => x.fieldName), ['운영담당자정']);
  assert.equal(remoteState.moveRecords.length, moveCountAfterInfo, 'unchanged operating department must not create a move record');

  // Invalid operating info or an unknown target rejects the entire batch before any mutation.
  const invalidInfo = await postBatch('bulk-info-bad', {
    records: [combinedAudit],
    assetFields: { 운영부서: '' },
    targetAssetCodes: ['A-001']
  });
  assert.equal(invalidInfo.status, 400);
  const badTarget = await postBatch('bulk-info-bad-target', {
    records: [],
    assetFields: { 운영부서: '없는부서' },
    targetAssetCodes: ['NO-SUCH']
  });
  assert.equal(badTarget.data.success, false);
  const afterBadInfo = gas.call({ action: 'readState' }).state;
  assert.equal(afterBadInfo.assets.find((a: any) => a.자산코드 === 'A-001').운영부서, '운영1팀');
  assert.equal(afterBadInfo.assetHistories.length, remoteState.assetHistories.length);
});
