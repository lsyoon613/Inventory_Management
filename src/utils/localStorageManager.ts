import { Asset, AuditRecord, AuditSession, MoveRecord, DisposalRecord, AssetEditHistory } from '../types';

const STORAGE_KEYS = {
  ASSETS: 'INVENTORY_TEMPLATE_WELFARE_ASSETS_V2',
  SESSIONS: 'INVENTORY_TEMPLATE_WELFARE_SESSIONS_V2',
  AUDIT_RECORDS: 'INVENTORY_TEMPLATE_WELFARE_AUDITS_V2',
  MOVE_RECORDS: 'INVENTORY_TEMPLATE_WELFARE_MOVES_V2',
  DISPOSAL_RECORDS: 'INVENTORY_TEMPLATE_WELFARE_DISPOSALS_V2',
  ASSET_HISTORIES: 'INVENTORY_TEMPLATE_WELFARE_HISTORIES_V2',
  LAST_SYNC: 'INVENTORY_TEMPLATE_WELFARE_LAST_SAVED_AT'
};

/**
 * Safely saves data to browser localStorage
 */
function safeSetItem(key: string, value: any): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const serialized = JSON.stringify(value);
    localStorage.setItem(key, serialized);
    return true;
  } catch (err) {
    console.warn(`[localStorageManager] Failed to save key "${key}":`, err);
    return false;
  }
}

/**
 * Safely reads and parses data from browser localStorage
 */
function safeGetItem<T>(key: string): T | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch (err) {
    console.warn(`[localStorageManager] Failed to parse key "${key}":`, err);
    return null;
  }
}

// 1. Assets Storage
export function saveAssetsToStorage(assets: Asset[]): void {
  if (safeSetItem(STORAGE_KEYS.ASSETS, assets)) {
    safeSetItem(STORAGE_KEYS.LAST_SYNC, new Date().toISOString());
  }
}

export function loadAssetsFromStorage(): Asset[] | null {
  const data = safeGetItem<Asset[]>(STORAGE_KEYS.ASSETS);
  if (Array.isArray(data)) {
    return data;
  }
  return null;
}

// 2. Audit Sessions Storage
export function saveSessionsToStorage(sessions: AuditSession[]): void {
  safeSetItem(STORAGE_KEYS.SESSIONS, sessions);
}

export function loadSessionsFromStorage(): AuditSession[] | null {
  const data = safeGetItem<AuditSession[]>(STORAGE_KEYS.SESSIONS);
  if (Array.isArray(data)) {
    return data;
  }
  return null;
}

// 3. Audit Records Storage
export function saveAuditRecordsToStorage(records: AuditRecord[]): void {
  safeSetItem(STORAGE_KEYS.AUDIT_RECORDS, records);
}

export function loadAuditRecordsFromStorage(): AuditRecord[] | null {
  const data = safeGetItem<AuditRecord[]>(STORAGE_KEYS.AUDIT_RECORDS);
  if (Array.isArray(data)) {
    return data;
  }
  return null;
}

// 4. Move Records Storage
export function saveMoveRecordsToStorage(moves: MoveRecord[]): void {
  safeSetItem(STORAGE_KEYS.MOVE_RECORDS, moves);
}

export function loadMoveRecordsFromStorage(): MoveRecord[] | null {
  const data = safeGetItem<MoveRecord[]>(STORAGE_KEYS.MOVE_RECORDS);
  if (Array.isArray(data)) {
    return data;
  }
  return null;
}

// 5. Disposal Records Storage
export function saveDisposalRecordsToStorage(disposals: DisposalRecord[]): void {
  safeSetItem(STORAGE_KEYS.DISPOSAL_RECORDS, disposals);
}

export function loadDisposalRecordsFromStorage(): DisposalRecord[] | null {
  const data = safeGetItem<DisposalRecord[]>(STORAGE_KEYS.DISPOSAL_RECORDS);
  if (Array.isArray(data)) {
    return data;
  }
  return null;
}

// 6. Asset Edit Histories Storage
export function saveAssetHistoriesToStorage(histories: AssetEditHistory[]): void {
  safeSetItem(STORAGE_KEYS.ASSET_HISTORIES, histories);
}

export function loadAssetHistoriesFromStorage(): AssetEditHistory[] | null {
  const data = safeGetItem<AssetEditHistory[]>(STORAGE_KEYS.ASSET_HISTORIES);
  if (Array.isArray(data)) {
    return data;
  }
  return null;
}

// 7. Clear All Storage (used when user requests full reset)
export function clearAllLocalStorage(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  Object.values(STORAGE_KEYS).forEach((k) => {
    localStorage.removeItem(k);
  });
}
