import type { Asset, AuditRecord } from '../src/types';

// Master assets are shared; membership and inspection outcomes are per round.
export function sessionIdsForAsset(asset: Asset, records: AuditRecord[]): string[] {
  const excluded = new Set(asset.excludedAuditSessionIds || []);
  return [...new Set([...(asset.auditSessionIds || []), ...records.filter(r => r.assetCode === asset.자산코드 && r.sessionId).map(r => r.sessionId)])].filter(id => !excluded.has(id));
}
export function belongsToSession(asset: Asset, sessionId: string, records: AuditRecord[]): boolean {
  return sessionIdsForAsset(asset, records).includes(sessionId);
}
export function latestAuditRecords(records: AuditRecord[]): AuditRecord[] {
  const result = new Map<string, AuditRecord>();
  const rank = (r: AuditRecord) => `${r.auditDate || ''}|${r.auditTimestamp || ''}|${r.id}`;
  for (const record of records) {
    const key = `${record.sessionId}\0${record.assetCode}`;
    const old = result.get(key);
    if (!old || rank(record) >= rank(old)) result.set(key, record);
  }
  return [...result.values()];
}
export function assetsForSession(assets: Asset[], records: AuditRecord[], sessionId: string | null): Asset[] {
  if (!sessionId) return assets;
  const latest = new Map(latestAuditRecords(records.filter(r => r.sessionId === sessionId)).map(r => [r.assetCode, r]));
  return assets.filter(a => belongsToSession(a, sessionId, records)).map(asset => {
    const record = latest.get(asset.자산코드);
    return { ...asset,
      최근재물조사일: record?.isCompleted ? record.auditDate : null,
      최근재물조사결과: record?.isCompleted ? record.result : '미조사',
      // Historical actual location comes from this round, never from another round's audit.
      자산위치: record?.actualLocation || asset.자산위치,
      위치: record?.actualLocation || asset.위치,
    };
  });
}
export function recordsForSession(assets: Asset[], records: AuditRecord[], sessionId: string | null): AuditRecord[] {
  if (!sessionId) return records;
  const codes = new Set(assetsForSession(assets, records, sessionId).map(a => a.자산코드));
  return records.filter(r => r.sessionId === sessionId && codes.has(r.assetCode));
}
