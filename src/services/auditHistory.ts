import type { AuditRecord } from '../types';
import { getAuditRecordsByAsset as getCachedRecords } from '../db/indexedDb';
import { fetchAuditRecordsFromServer } from './api';
import { pendingWrites } from './saveQueue';

export function mergePendingAudits(records: AuditRecord[]): AuditRecord[] {
  const map = new Map(records.map(record => [record.id, record]));
  for (const item of pendingWrites()) {
    if (item.path === '/api/audit-records') map.set(item.body.id, item.body);
  }
  return [...map.values()].sort((a, b) => (b.auditTimestamp || b.auditDate || '').localeCompare(a.auditTimestamp || a.auditDate || ''));
}
export async function loadAuditHistory(code: string): Promise<{ records: AuditRecord[]; offline: boolean }> {
  const server = await fetchAuditRecordsFromServer();
  const records = server.success ? server.records : await getCachedRecords(code);
  return { records: mergePendingAudits(records).filter(r => r.assetCode === code), offline: !server.success };
}
