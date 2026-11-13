export interface SaveReceipt {
  reportedAt?: number;
  success: boolean;
  pending?: boolean;
  message?: string;
  googleSheetSync?: { success: boolean; message?: string; skipped?: boolean };
  [key: string]: any;
}
export interface PendingWrite {
  dataEpoch?: string;
  id: string;
  path: string;
  body: any;
  createdAt: string;
  error?: string;
}
const KEY = 'INVENTORY_TEMPLATE_PENDING_WRITES_V1';
const RECEIPT_KEY = 'INVENTORY_TEMPLATE_SAVE_RECEIPT_V1';
const EPOCH_KEY = 'INVENTORY_TEMPLATE_DATA_EPOCH_V1';
const ARCHIVE_KEY = 'INVENTORY_TEMPLATE_PRE_RESET_WRITES_V1';
export function currentDataEpoch() { return localStorage.getItem(EPOCH_KEY) || 'legacy'; }
export function dataEpochHeaders() { return { 'X-Data-Epoch': currentDataEpoch() }; }
export function rememberDataEpoch(epoch: string): boolean {
  if (!epoch || epoch === currentDataEpoch()) return false;
  const old = pendingWrites().filter(row => (row.dataEpoch || 'legacy') !== epoch);
  if (old.length) {
    const archived = JSON.parse(localStorage.getItem(ARCHIVE_KEY) || '[]');
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify([...archived, ...old]));
    store(pendingWrites().filter(row => (row.dataEpoch || 'legacy') === epoch));
  }
  localStorage.removeItem(RECEIPT_KEY);
  localStorage.setItem(EPOCH_KEY, epoch);
  notify();
  return true;
}
const EVENT = 'inventory-template-save-status';
const READ_EVENT = 'inventory-template-read-status';
let serverReadable: boolean | null = null;
let retrying: Promise<void> | null = null;
let localLock: Promise<unknown> = Promise.resolve();
let sending = false;
export function isSendingWrites() { return sending; }
async function whileSending<T>(work: () => Promise<T>): Promise<T> {
  sending = navigator.onLine;
  notify();
  try { return await work(); }
  finally { sending = false; notify(); }
}

export function pendingWrites(): PendingWrite[] {
  const raw = localStorage.getItem(KEY);
  if (!raw) return [];
  const data = JSON.parse(raw);
  if (!Array.isArray(data)) throw new Error('전송 대기 기록을 읽지 못했습니다. 이 브라우저의 데이터를 삭제하지 마세요.');
  return data;
}
function notify() { window.dispatchEvent(new Event(EVENT)); }
function store(rows: PendingWrite[]) {
  // Never claim a local backup exists if quota/privacy settings reject this write.
  localStorage.setItem(KEY, JSON.stringify(rows));
  notify();
}
export function lastSaveReceipt(): SaveReceipt | null {
  try { return JSON.parse(localStorage.getItem(RECEIPT_KEY) || 'null'); } catch { return null; }
}
function report(receipt: SaveReceipt) {
  receipt = { ...receipt, reportedAt: Date.now() };
  try { localStorage.setItem(RECEIPT_KEY, JSON.stringify(receipt)); } catch { /* queue is already durable */ }
  notify();
  return receipt;
}
export const SAVE_SUCCESS_VISIBLE_MS = 5000;
export function isSaveSuccessExpired(receipt: SaveReceipt | null, now = Date.now()) {
  return !!receipt?.success && !receipt.pending &&
    !(receipt.googleSheetSync?.success === false && !receipt.googleSheetSync.skipped) &&
    now - (receipt.reportedAt || 0) >= SAVE_SUCCESS_VISIBLE_MS;
}
export function isAuditPending(id: string): boolean {
  return pendingWrites().some(item => item.path === '/api/audit-records' && item.body.id === id);
}
export function subscribeSaveStatus(listener: () => void) {
  window.addEventListener(EVENT, listener);
  window.addEventListener('storage', listener);
  return () => { window.removeEventListener(EVENT, listener); window.removeEventListener('storage', listener); };
}
export function getServerReadStatus() { return serverReadable; }
export function reportServerReadStatus(ok: boolean) {
  if (serverReadable === ok) return;
  serverReadable = ok;
  window.dispatchEvent(new Event(READ_EVENT));
}
export function subscribeReadStatus(listener: () => void) {
  window.addEventListener(READ_EVENT, listener);
  return () => window.removeEventListener(READ_EVENT, listener);
}
async function locked<T>(fn: () => Promise<T>): Promise<T> {
  if (navigator.locks) return navigator.locks.request('inventory-template-write-queue', fn);
  const task = localLock.then(fn, fn);
  localLock = task.catch(() => {});
  return task;
}
export function receiptMessage(receipt: SaveReceipt): string {
  if (receipt.pending) return receipt.message || '서버에 저장되지 않았습니다. 현재 기기에 임시 보관 중이며 다른 기기에서는 보이지 않습니다.';
  if (!receipt.success) return receipt.message || '저장 실패';
  if (receipt.storage === 'google-sheets') return '구글 시트 저장 완료 — 다른 기기에서도 확인할 수 있습니다.';
  if (receipt.googleSheetSync && !receipt.googleSheetSync.success && !receipt.googleSheetSync.skipped)
    return '서버 저장 완료 · 구글 시트 반영 실패 — 관리자 확인이 필요합니다.';
  return '서버 저장 완료 — 다른 기기에서도 확인할 수 있습니다.';
}
async function transmit(item: PendingWrite): Promise<SaveReceipt> {
  if (!navigator.onLine) return report({ success: false, pending: true, message: '서버에 저장되지 않았습니다. 현재 기기에 임시 보관 중이며 다른 기기에서는 보이지 않습니다.' });
  try {
    const response = await fetch(item.path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Mutation-Id': item.id, 'X-Data-Epoch': item.dataEpoch || 'legacy' },
      body: JSON.stringify(item.body), signal: AbortSignal.timeout(65000)
    });
    const data = await response.json();
    if (data.code === 'DATA_RESET') {
      // Preserve old input locally for inspection, but never replay it into the new dataset.
      return report({ success: false, pending: true, message: data.message });
    }
    if (!response.ok || data.success !== true) {
      const error = data.message || `서버 저장 실패 (${response.status})`;
      store(pendingWrites().map(row => row.id === item.id ? { ...row, error } : row));
      return report({ success: false, pending: true, message: `${error} — 서버 저장이 확인되지 않아 기기에 보관 중입니다. 다른 기기에서는 보이지 않을 수 있습니다.` });
    }
    store(pendingWrites().filter(row => row.id !== item.id));
    return report(data);
  } catch {
    return report({ success: false, pending: true, message: '서버 저장 여부를 확인하지 못했습니다. 현재 기기에 보관 중이며 연결 후 같은 기록으로 다시 확인합니다.' });
  }
}
export async function saveWithOutbox(path: string, body: any): Promise<SaveReceipt> {
  return locked(() => whileSending(async () => {
    const rows = pendingWrites();
    let item = rows.find(row => row.path === path && JSON.stringify(row.body) === JSON.stringify(body));
    if (!item) {
      item = { id: crypto.randomUUID(), path, body, createdAt: new Date().toISOString(), dataEpoch: currentDataEpoch() };
      try { store([...rows, item]); } catch { throw new Error('서버 전송 전 임시 보관에 실패했습니다. 저장되지 않았습니다. 입력 화면을 닫지 마세요.'); }
    }
    // Preserve order: an older pending mutation must not overwrite a newer one on retry.
    for (const row of pendingWrites()) {
      const result = await transmit(row);
      if (row.id === item.id) return result;
      if (!result.success) return report({ success: false, pending: true, message: '서버에 저장되지 않았습니다. 앞선 전송 대기 기록과 함께 현재 기기에 임시 보관 중입니다.' });
    }
    return report({ success: false, pending: true });
  }));
}
export function retryPendingWrites(): Promise<void> {
  if (retrying) return retrying;
  retrying = locked(async () => {
    if (!pendingWrites().length) return;
    await whileSending(async () => {
      for (const item of pendingWrites()) {
        if (!(await transmit(item)).success) break;
      }
    });
  }).finally(() => { retrying = null; });
  return retrying;
}
export class PendingSaveError extends Error {
  constructor(public receipt: SaveReceipt) { super(receiptMessage(receipt)); }
}
export async function requireServerSave(path: string, body: any): Promise<SaveReceipt> {
  const receipt = await saveWithOutbox(path, body);
  if (!receipt.success) throw new PendingSaveError(receipt);
  return receipt;
}
