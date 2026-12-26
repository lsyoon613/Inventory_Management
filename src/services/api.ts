import { clearAllDatabase } from '../db/indexedDb';
import { clearAllLocalStorage } from '../utils/localStorageManager';
import { currentDataEpoch, dataEpochHeaders, rememberDataEpoch } from './saveQueue';
import { requireServerSave, saveWithOutbox, type SaveReceipt } from './saveQueue';
import {
  ManagedCategoryItem,
  CategoryItemType,
  AssetMasterCode,
  AdminUser,
  Asset,
  AuditSession,
  AuditRecord,
  MoveRecord,
  DisposalRecord,
  AssetEditHistory,
  BulkAssetFields
} from '../types';

const TOKEN_KEY = 'social_welfare_admin_token';

export function getStoredAdminToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredAdminToken(token: string) {
  if (typeof window !== 'undefined') {
    localStorage.setItem(TOKEN_KEY, token);
  }
}

export function clearStoredAdminToken() {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(TOKEN_KEY);
  }
}

function getAuthHeaders(): HeadersInit {
  const token = getStoredAdminToken();
  const headers: HeadersInit = {
    'Content-Type': 'application/json'
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

// 1. Auth API
export async function loginAdmin(
  username: string,
  password: string
): Promise<{ success: boolean; user?: AdminUser; token?: string; message?: string }> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...dataEpochHeaders() },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (res.ok && data.success && data.token) {
      setStoredAdminToken(data.token);
      return { success: true, user: data.user, token: data.token };
    }
    return { success: false, message: data.message || '로그인에 실패했습니다.' };
  } catch (err: any) {
    return { success: false, message: '서버 연결 실패: ' + err.message };
  }
}

export async function checkAdminAuth(): Promise<{ isAuthenticated: boolean; user: AdminUser | null }> {
  const token = getStoredAdminToken();
  if (!token) return { isAuthenticated: false, user: null };

  try {
    const res = await fetch('/api/auth/me', {
      headers: getAuthHeaders()
    });
    const data = await res.json();
    if (res.ok && data.authenticated && data.user) {
      return { isAuthenticated: true, user: data.user };
    }
    clearStoredAdminToken();
    return { isAuthenticated: false, user: null };
  } catch {
    return { isAuthenticated: false, user: null };
  }
}

export async function logoutAdmin(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: getAuthHeaders()
    });
  } catch (_) {
    // Ignore error
  } finally {
    clearStoredAdminToken();
  }
}

export async function changeAdminPassword(
  currentPassword: string,
  newPassword: string
): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ currentPassword, newPassword })
    });
    const data = await res.json();
    return {
      success: res.ok && data.success,
      message: data.message || (res.ok ? '비밀번호가 변경되었습니다.' : '비밀번호 변경 실패')
    };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

// 2. Master Codes API
export async function fetchMasterCodes(): Promise<{ success: boolean; masterCodes: AssetMasterCode[] }> {
  try {
    const res = await fetch('/api/config/master-codes');
    const data = await res.json();
    if (res.ok && data.success && Array.isArray(data.masterCodes)) {
      return { success: true, masterCodes: data.masterCodes };
    }
    return { success: false, masterCodes: [] };
  } catch (err) {
    console.warn('Failed to fetch master codes:', err);
    return { success: false, masterCodes: [] };
  }
}

export async function createMasterCode(payload: {
  code: string;
  name: string;
  relatedMenu?: string;
  categoryType?: string;
  description?: string;
}): Promise<{ success: boolean; masterCode?: AssetMasterCode; message?: string }> {
  try {
    const res = await fetch('/api/admin/master-codes', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    return {
      success: res.ok && data.success,
      masterCode: data.masterCode,
      message: data.message
    };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

export async function updateMasterCode(
  code: string,
  payload: { name?: string; relatedMenu?: string; description?: string }
): Promise<{ success: boolean; masterCode?: AssetMasterCode; message?: string }> {
  try {
    const res = await fetch(`/api/admin/master-codes/${encodeURIComponent(code)}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    return {
      success: res.ok && data.success,
      masterCode: data.masterCode,
      message: data.message
    };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

export async function deleteMasterCode(code: string): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch(`/api/admin/master-codes/${encodeURIComponent(code)}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    const data = await res.json();
    return { success: res.ok && data.success, message: data.message };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

// 3. Category Configuration API
export async function fetchCategories(
  typeOrCode?: { type?: CategoryItemType; masterCode?: string } | CategoryItemType
): Promise<{ success: boolean; categories: ManagedCategoryItem[] }> {
  try {
    let url = '/api/config/categories';
    if (typeof typeOrCode === 'string') {
      url = `/api/config/categories?type=${encodeURIComponent(typeOrCode)}`;
    } else if (typeOrCode) {
      const params = new URLSearchParams();
      if (typeOrCode.type) params.set('type', typeOrCode.type);
      if (typeOrCode.masterCode) params.set('masterCode', typeOrCode.masterCode);
      url = `/api/config/categories?${params.toString()}`;
    }
    const res = await fetch(url);
    const data = await res.json();
    if (res.ok && data.success && Array.isArray(data.categories)) {
      return { success: true, categories: data.categories };
    }
    return { success: false, categories: [] };
  } catch (err) {
    console.warn('Failed to fetch categories from server, using fallback', err);
    return { success: false, categories: [] };
  }
}

export async function batchSaveCategoryItems(payload: {
  masterCode?: string;
  categoryType?: string;
  items: Array<{
    id?: string;
    name: string;
    order: number;
    isActive: boolean;
    description?: string;
  }>;
  deletedIds?: string[];
}): Promise<{
  success: boolean;
  message?: string;
  categories?: ManagedCategoryItem[];
  inUse?: boolean;
  inUseCount?: number;
}> {
  try {
    const res = await fetch('/api/admin/categories/batch', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    return {
      success: res.ok && data.success,
      message: data.message,
      categories: data.categories,
      inUse: data.inUse,
      inUseCount: data.inUseCount
    };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

export async function fetchCategoryUsageCounts(): Promise<Record<string, number>> {
  try {
    const res = await fetch('/api/admin/categories/usage-counts', {
      headers: getAuthHeaders()
    });
    const data = await res.json();
    if (res.ok && data.success && data.counts) {
      return data.counts;
    }
    return {};
  } catch {
    return {};
  }
}

export async function createCategoryItem(payload: {
  type: CategoryItemType;
  name: string;
  isActive?: boolean;
  description?: string;
}): Promise<{ success: boolean; item?: ManagedCategoryItem; message?: string }> {
  try {
    const res = await fetch('/api/admin/categories', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    return {
      success: res.ok && data.success,
      item: data.item,
      message: data.message
    };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

export async function updateCategoryItem(
  id: string,
  payload: {
    name?: string;
    isActive?: boolean;
    order?: number;
    description?: string;
  }
): Promise<{ success: boolean; item?: ManagedCategoryItem; message?: string }> {
  try {
    const res = await fetch(`/api/admin/categories/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    return {
      success: res.ok && data.success,
      item: data.item,
      message: data.message
    };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

export async function deleteCategoryItem(
  id: string
): Promise<{ success: boolean; message: string; inUse?: boolean; inUseCount?: number }> {
  try {
    const res = await fetch(`/api/admin/categories/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    const data = await res.json();
    return {
      success: res.ok && data.success,
      message: data.message,
      inUse: data.inUse,
      inUseCount: data.inUseCount
    };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

export async function reorderCategoryItems(
  items: Array<{ id: string; order: number }>
): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch('/api/admin/categories/reorder', {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify({ items })
    });
    const data = await res.json();
    return {
      success: res.ok && data.success,
      message: data.message || '순서가 저장되었습니다.'
    };
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

// 3. Centralized Server Sync & Storage API
export async function syncInitialDataToServer(data: {
  assets: Asset[];
  auditSessions: AuditSession[];
  auditRecords: AuditRecord[];
  moveRecords: MoveRecord[];
  disposalRecords: DisposalRecord[];
}): Promise<void> {
  try {
    await fetch('/api/sync/initial', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...dataEpochHeaders() },
      body: JSON.stringify(data)
    });
  } catch (err) {
    console.warn('Initial server sync warning:', err);
  }
}

export async function syncAssetToServer(asset: Asset, action?: 'addAsset' | 'updateAsset', originalCode?: string, sessionId?: string): Promise<SaveReceipt> {
  return requireServerSave('/api/assets', { ...asset, ...(action ? { action } : {}), ...(originalCode ? { originalCode } : {}) });
}

export async function syncAssetsBatchToServer(assets: Asset[], sessionId?: string, targetCodes: string[] = []): Promise<void> {
  await requireServerSave('/api/assets/batch', { assets });
}

export async function fetchAssetsFromServer(): Promise<{ success: boolean; assets: Asset[] }> {
  try {
    const res = await fetch('/api/assets');
    const data = await res.json();
    if (res.ok && data.success && Array.isArray(data.assets)) {
      return { success: true, assets: data.assets };
    }
    return { success: false, assets: [] };
  } catch (err) {
    console.warn('Failed to fetch assets from server:', err);
    return { success: false, assets: [] };
  }
}

export async function clearSampleAssetsFromServer(): Promise<{ success: boolean; count: number }> {
  try {
    const res = await fetch('/api/assets/clear-sample', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...dataEpochHeaders() }
    });
    const data = await res.json();
    return { success: res.ok && data.success, count: data.count || 0 };
  } catch (err) {
    console.warn('Failed to clear sample assets from server:', err);
    return { success: false, count: 0 };
  }
}

export async function clearAllAssetsFromServer(): Promise<{ success: boolean; deletedCount: number; message?: string }> {
  try {
    const res = await fetch('/api/assets/clear-all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...dataEpochHeaders() }
    });
    const data = await res.json();
    return {
      success: res.ok && data.success,
      deletedCount: data.deletedCount || 0,
      message: data.message
    };
  } catch (err) {
    console.warn('Failed to clear all assets from server:', err);
    return { success: false, deletedCount: 0 };
  }
}

export async function deleteAssetFromServer(code: string): Promise<void> {
  const res = await fetch(`/api/assets/${encodeURIComponent(code)}`, {
    method: 'DELETE', headers: dataEpochHeaders()
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || `서버 비품 삭제 실패 (${res.status})`);
  }
}

export async function deleteAssetsBatchFromServer(codes: string[]): Promise<void> {
  const res = await fetch('/api/assets/delete-batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...dataEpochHeaders() },
    body: JSON.stringify({ codes })
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || `서버 비품 일괄 삭제 실패 (${res.status})`);
  }
}

export async function syncAuditRecordToServer(record: AuditRecord): Promise<SaveReceipt> {
  return saveWithOutbox('/api/audit-records', record);
}

// Persists a bulk edit for selected assets together when possible: audit records and/or operating info.
export async function syncAuditRecordsToServer(
  records: AuditRecord[],
  options?: {
    assetFields?: BulkAssetFields;
    targetAssetCodes?: string[];
    editor?: string;
  }
): Promise<SaveReceipt> {
  const body: any = { records };
  if (options?.assetFields && Object.keys(options.assetFields).length > 0) {
    body.assetFields = options.assetFields;
    body.targetAssetCodes = options.targetAssetCodes || [];
    if (options.editor) body.editor = options.editor;
  }
  return requireServerSave('/api/audit-records/batch', body);
}

export async function syncAuditSessionToServer(session: AuditSession): Promise<void> {
  await requireServerSave('/api/audit-sessions', session);
}

export async function syncMoveRecordToServer(record: MoveRecord): Promise<void> {
  await requireServerSave('/api/move-records', record);
}

export async function syncDisposalRecordToServer(record: DisposalRecord): Promise<void> {
  await requireServerSave('/api/disposal-records', record);
}

export async function fetchAssetHistoriesFromServer(
  startDate?: string,
  endDate?: string,
  assetCode?: string
): Promise<{ success: boolean; histories: AssetEditHistory[] }> {
  try {
    const params = new URLSearchParams();
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    if (assetCode) params.set('assetCode', assetCode);

    const queryString = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`/api/asset-histories${queryString}`);
    const data = await res.json();
    if (res.ok && data.success && Array.isArray(data.histories)) {
      return { success: true, histories: data.histories };
    }
    return { success: false, histories: [] };
  } catch (err) {
    console.warn('Failed to fetch asset histories from server:', err);
    return { success: false, histories: [] };
  }
}

export async function syncAssetHistoryToServer(history: AssetEditHistory): Promise<void> {
  await requireServerSave('/api/asset-histories', history);
}

export async function syncAssetHistoriesBatchToServer(histories: AssetEditHistory[]): Promise<void> {
  await requireServerSave('/api/asset-histories/batch', { histories });
}

export async function fetchAuditRecordsFromServer(): Promise<{ success: boolean; records: AuditRecord[] }> {
  try {
    const res = await fetch('/api/audit-records', { signal: AbortSignal.timeout(10000) });
    const data = await res.json();
    if (res.ok && data.success && Array.isArray(data.records)) {
      return { success: true, records: data.records };
    }
    return { success: false, records: [] };
  } catch (err) {
    console.warn('Failed to fetch audit records from server:', err);
    return { success: false, records: [] };
  }
}

export async function fetchAuditSessionsFromServer(): Promise<{ success: boolean; sessions: AuditSession[] }> {
  try {
    const res = await fetch('/api/audit-sessions');
    const data = await res.json();
    if (res.ok && data.success && Array.isArray(data.sessions)) {
      return { success: true, sessions: data.sessions };
    }
    return { success: false, sessions: [] };
  } catch (err) {
    console.warn('Failed to fetch audit sessions from server:', err);
    return { success: false, sessions: [] };
  }
}

export async function fetchMoveRecordsFromServer(): Promise<{ success: boolean; records: MoveRecord[] }> {
  try {
    const res = await fetch('/api/move-records');
    const data = await res.json();
    if (res.ok && data.success && Array.isArray(data.records)) {
      return { success: true, records: data.records };
    }
    return { success: false, records: [] };
  } catch (err) {
    console.warn('Failed to fetch move records from server:', err);
    return { success: false, records: [] };
  }
}

export async function fetchDisposalRecordsFromServer(): Promise<{ success: boolean; records: DisposalRecord[] }> {
  try {
    const res = await fetch('/api/disposal-records');
    const data = await res.json();
    if (res.ok && data.success && Array.isArray(data.records)) {
      return { success: true, records: data.records };
    }
    return { success: false, records: [] };
  } catch (err) {
    console.warn('Failed to fetch disposal records from server:', err);
    return { success: false, records: [] };
  }
}

// 5. Database Status & Management API
export interface DatabaseInfo {
  type: string;
  status: string;
  engine: string;
  storageFile: string;
  storageSize: number;
  lastModified: string;
  activeClients: number;
  backupCount: number;
  firebaseConfigured: boolean;
  firebaseConsoleUrl: string;
  googleSheetsReady: boolean;
  googleSheetConfig?: GoogleSheetConfig;
}

export interface DatabaseStatusResponse {
  success: boolean;
  dbInfo: DatabaseInfo;
  counts: {
    assets: number;
    auditRecords: number;
    auditSessions: number;
    moveRecords: number;
    disposalRecords: number;
    assetHistories: number;
    categories: number;
  };
}

export async function fetchDatabaseStatus(): Promise<DatabaseStatusResponse | null> {
  try {
    const res = await fetch('/api/db/status');
    const data = await res.json();
    if (res.ok && data.success) {
      return data as DatabaseStatusResponse;
    }
    return null;
  } catch (err) {
    console.warn('Failed to fetch DB status:', err);
    return null;
  }
}

export interface BackupFileInfo {
  fileName: string;
  sizeBytes: number;
  sizeFormatted: string;
  createdAt: string;
}

export async function fetchDatabaseBackups(): Promise<{ success: boolean; backups: BackupFileInfo[] }> {
  try {
    const res = await fetch('/api/db/backups');
    const data = await res.json();
    if (res.ok && data.success && Array.isArray(data.backups)) {
      return { success: true, backups: data.backups };
    }
    return { success: false, backups: [] };
  } catch (err) {
    return { success: false, backups: [] };
  }
}

export async function createManualDatabaseBackup(): Promise<{ success: boolean; message: string; backup?: BackupFileInfo }> {
  try {
    const res = await fetch('/api/db/backup-now', {
      method: 'POST',
      headers: getAuthHeaders()
    });
    const data = await res.json();
    return {
      success: res.ok && data.success,
      message: data.message || '백업 생성 완료',
      backup: data.backup
    };
  } catch (err: any) {
    return { success: false, message: '백업 요청 실패: ' + err.message };
  }
}

export async function restoreDatabaseFromBackup(fileName: string): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch('/api/db/restore', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ fileName })
    });
    const data = await res.json();
    return {
      success: res.ok && data.success,
      message: data.message || '복원 처리 완료'
    };
  } catch (err: any) {
    return { success: false, message: '복원 요청 실패: ' + err.message };
  }
}

export interface SyncLogItem {
  id: string;
  timestamp: string;
  type: string;
  device: string;
  status: 'success' | 'failure';
  detail: string;
}

export async function fetchSyncLogs(): Promise<{ success: boolean; logs: SyncLogItem[] }> {
  try {
    const res = await fetch('/api/db/sync-logs');
    const data = await res.json();
    if (res.ok && data.success && Array.isArray(data.logs)) {
      return { success: true, logs: data.logs };
    }
    return { success: false, logs: [] };
  } catch {
    return { success: false, logs: [] };
  }
}

export async function sendSyncLog(type: string, status: 'success' | 'failure', detail: string): Promise<void> {
  try {
    await fetch('/api/db/sync-logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...dataEpochHeaders() },
      body: JSON.stringify({
        type,
        device: typeof window !== 'undefined' && window.innerWidth < 768 ? 'Mobile (모바일)' : 'Desktop PC',
        status,
        detail
      })
    });
  } catch (_) {}
}

// ============================================================
// 6. Google Spreadsheet (Google Apps Script Web App) API
// Google Sheet URL is configured on the server only.
// Target Sheet: '재물조사결과표'
// Transmitted Fields (8): 회차명, 자산코드, 조사일자, 조사결과, 전산등록위치, 실제확인위치, 조사메모, 조사완료여부
// ============================================================

export interface GoogleSheetAuditData {
  회차명?: string;
  자산코드?: string;
  비품명?: string;
  자산명?: string;
  조사일자?: string;
  조사결과?: string;
  전산등록위치?: string;
  실제확인위치?: string;
  조사메모?: string;
  조사완료여부?: string;
  // Aliases for compatibility
  assetCode?: string;
  assetName?: string;
  sessionName?: string;
  auditDate?: string;
  result?: string;
  registeredLocation?: string;
  actualLocation?: string;
  memo?: string;
  isCompleted?: boolean | string;
}

export interface GoogleSheetConfig {
  webAppUrl: string;
  sheetName: string;
  enabled: boolean;
  lastSync?: string;
  lastSyncStatus?: string;
  totalSynced?: number;
}

export async function fetchGoogleSheetConfig(): Promise<{ success: boolean; config: GoogleSheetConfig }> {
  try {
    const res = await fetch('/api/google-sheets/config');
    const data = await res.json();
    if (res.ok && data.success && data.config) {
      return { success: true, config: data.config };
    }
    return {
      success: false,
      config: {
        webAppUrl: '',
        sheetName: '재물조사결과표',
        enabled: true,
        totalSynced: 0
      }
    };
  } catch (err: any) {
    return {
      success: false,
      config: {
        webAppUrl: '',
        sheetName: '재물조사결과표',
        enabled: true,
        totalSynced: 0
      }
    };
  }
}

export async function updateGoogleSheetConfig(
  payload: Partial<GoogleSheetConfig>
): Promise<{ success: boolean; config?: GoogleSheetConfig; message?: string }> {
  try {
    const res = await fetch('/api/google-sheets/config', {
      method: 'PUT',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    return data;
  } catch (err: any) {
    return { success: false, message: err.message };
  }
}

/**
 * Fetch latest asset list from Google Apps Script Web App (?action=getAsset)
 */
export async function fetchGoogleSheetAssets(): Promise<{ success: boolean; message: string; assets: Asset[] }> {
  try {
    const res = await fetch('/api/google-sheets/assets', { signal: AbortSignal.timeout(12000) });
    const data = await res.json();
    return { success: res.ok && data.success === true, message: data.message || '', assets: data.assets || [] };
  } catch { return { success: false, message: '구글 시트 조회 실패', assets: [] }; }
}

export async function syncAssetToGoogleSheet(action: 'addAsset' | 'updateAsset' | 'deleteAsset', asset: any): Promise<any> {
  const res = await fetch('/api/google-sheets/asset', { method: 'POST', headers: { 'Content-Type': 'application/json', ...dataEpochHeaders() }, body: JSON.stringify({ action, asset }), signal: AbortSignal.timeout(12000) });
  const data = await res.json();
  return { ...data, success: res.ok && data.success === true };
}

export async function sendAuditToGoogleSheetApi(auditData: any): Promise<any> {
  const res = await fetch('/api/google-sheets/sync-audit', { method: 'POST', headers: { 'Content-Type': 'application/json', ...dataEpochHeaders() }, body: JSON.stringify(auditData), signal: AbortSignal.timeout(12000) });
  const data = await res.json();
  return { ...data, success: res.ok && data.success === true };
}

export async function testGoogleSheetConnection(): Promise<{ success: boolean; message: string }> {
  try {
    const res = await fetch('/api/google-sheets/test-connection', {
      method: 'POST'
    });
    const data = await res.json();
    return data;
  } catch (err: any) {
    return { success: false, message: '연동 테스트 요청 실패: ' + err.message };
  }
}

export async function syncAllAuditsToGoogleSheet(): Promise<{
  success: boolean;
  message: string;
  successCount?: number;
  failCount?: number;
}> {
  try {
    const res = await fetch('/api/google-sheets/sync-all', {
      method: 'POST',
      headers: getAuthHeaders()
    });
    const data = await res.json();
    return data;
  } catch (err: any) {
    return { success: false, message: '전체 동기화 실패: ' + err.message };
  }
}




// Observe resets before using cached business data. Configuration and login remain intact.
export async function refreshStorageIdentity(): Promise<void> {
  const response = await fetch('/api/storage/revision', { signal: AbortSignal.timeout(15000) });
  const data = await response.json();
  if (!response.ok || !data.success) return;
  if (data.dataEpoch && data.dataEpoch !== currentDataEpoch()) {
    await clearAllDatabase();
    clearAllLocalStorage();
    rememberDataEpoch(data.dataEpoch);
    // Close pre-reset forms as well as clearing cached rows.
    window.location.reload();
  }
}

export async function resetBusinessData(confirmation: string) {
  const response = await fetch('/api/db/reset-business-data', {
    method: 'POST', headers: getAuthHeaders(),
    body: JSON.stringify({ confirmation, expectedEpoch: currentDataEpoch(), resetId: crypto.randomUUID() }),
    signal: AbortSignal.timeout(65000)
  });
  const data = await response.json();
  if (!response.ok || !data.success) throw new Error(data.message || '초기화 완료를 확인하지 못했습니다.');
  await clearAllDatabase();
  clearAllLocalStorage();
  rememberDataEpoch(data.dataEpoch);
  return data;
}

export async function removeRoundAssets(sessionId: string, codes: string[]): Promise<void> {
  await requireServerSave(`/api/audit-sessions/${encodeURIComponent(sessionId)}/assets/remove`, { codes });
}

export async function fetchInventoryState(): Promise<{success: boolean; assets: Asset[]; records: AuditRecord[]; sessions: AuditSession[]}> {
  try {
    const res = await fetch('/api/inventory-state', { cache: 'no-store', signal: AbortSignal.timeout(20000) });
    const data = await res.json();
    if (res.ok && data.success && Array.isArray(data.assets) && Array.isArray(data.records) && Array.isArray(data.sessions)) return data;
  } catch (error) { console.warn('Inventory refresh failed', error); }
  return { success: false, assets: [], records: [], sessions: [] };
}


export async function deleteAuditSessionFromServer(id: string, confirmName: string): Promise<void> {
  const response = await fetch(`/api/audit-sessions/${encodeURIComponent(id)}`, {
    method: 'DELETE', headers: { ...getAuthHeaders(), ...dataEpochHeaders() },
    body: JSON.stringify({ confirmName }), signal: AbortSignal.timeout(30000)
  });
  const data = await response.json();
  if (!response.ok || data.success !== true) throw new Error(data.message || '회차 삭제가 확인되지 않았습니다. 새로고침 후 확인해 주세요.');
}
