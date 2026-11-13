import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { exportOfficialAuditResultExcel } from '../src/utils/excelUtils';

test('Excel contains actual audit history and labels unconfirmed local records', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'inventory-template-excel-'));
  const file = path.join(dir, 'audit.xlsx');
  const asset = { 자산코드: 'TEST-ASSET-001', 자산명: '테스트 비품', 자산분류: '비품', 취득수량: 1, 현재수량: 1, 자산금액: 100, 잔존가액: 100 } as any;
  const record = { id: 'pending-1', assetCode: asset.자산코드, assetName: asset.자산명, auditDate: '2026-11-12', result: '수리필요', memo: '테스트 메모' } as any;
  exportOfficialAuditResultExcel([asset], file, [record], ['pending-1']);
  const workbook = XLSX.read(await readFile(file));
  assert.deepEqual(workbook.SheetNames, ['고정자산대장', '재물조사이력']);
  const rows: any[] = XLSX.utils.sheet_to_json(workbook.Sheets['재물조사이력']);
  assert.equal(rows[0].조사메모, '테스트 메모'); assert.equal(rows[0].조사결과, '수리필요');
  assert.match(rows[0].서버저장상태, /서버 전송 대기/);
});
