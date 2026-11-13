import React, { useEffect, useState } from 'react';
import { lastSaveReceipt, pendingWrites, receiptMessage, retryPendingWrites, subscribeSaveStatus, subscribeReadStatus, getServerReadStatus, isSendingWrites, isSaveSuccessExpired, SAVE_SUCCESS_VISIBLE_MS } from '../services/saveQueue';

export function SaveStatusBanner({ message = null }: { message?: string | null } = {}) {
  const [, update] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const refresh = () => update(n => n + 1);
  useEffect(() => {
    const unsubscribe = subscribeSaveStatus(refresh);
    const unsubscribeRead = subscribeReadStatus(refresh);
    const retry = () => { retryPendingWrites().catch(e => setError(e.message)); };
    window.addEventListener('online', retry);
    window.addEventListener('offline', refresh);
    retry();
    const timer = window.setInterval(retry, 30000);
    return () => { unsubscribe(); unsubscribeRead(); window.removeEventListener('online', retry); window.removeEventListener('offline', refresh); clearInterval(timer); };
  }, []);
  let count = 0;
  let queueError = '';
  try { count = pendingWrites().length; } catch (e: any) { queueError = e.message; }
  const receipt = lastSaveReceipt();
  useEffect(() => {
    if (!receipt?.success || !receipt.reportedAt) return;
    const remaining = receipt.reportedAt + SAVE_SUCCESS_VISIBLE_MS - Date.now();
    if (remaining <= 0) return;
    const timer = window.setTimeout(refresh, remaining + 20);
    return () => window.clearTimeout(timer);
  }, [receipt?.reportedAt, receipt?.success]);
  const sending = isSendingWrites() && navigator.onLine;
  const readFailed = getServerReadStatus() === false;
  if (!message && !sending && !receipt && !count && navigator.onLine && !error && !queueError && !readFailed) return null;
  const warning = (count > 0 && !sending) || !navigator.onLine || readFailed || !!error || !!queueError || (!sending && receipt?.googleSheetSync?.success === false && !receipt.googleSheetSync.skipped);
  if (!message && !sending && !warning && isSaveSuccessExpired(receipt)) return null;
  const generalMessage = !sending && !warning ? message : null;
  const generalWarning = !!generalMessage && /실패|오류|없습니다|선택해|임시|연동되지/.test(generalMessage);
  const showWarning = warning || generalWarning;
  return <aside role="status" aria-live="polite" className={`fixed top-4 right-4 z-[80] w-[min(24rem,calc(100vw-2rem))] max-h-[40dvh] overflow-y-auto rounded-xl shadow-lg px-4 py-3 text-sm border ${showWarning ? 'bg-amber-100 text-amber-950 border-amber-300' : sending ? 'bg-blue-50 text-blue-950 border-blue-200' : 'bg-emerald-100 text-emerald-950 border-emerald-300'}`}>
    <strong>{generalMessage ? (generalWarning ? '확인해 주세요' : '알림') : sending ? '저장 중…' : count ? `서버 전송 대기 ${count}건` : !navigator.onLine ? '오프라인 — 저장된 기기 자료를 표시 중입니다.' : '저장 상태'}</strong>
    {readFailed && <p>서버의 최신 자료를 조회하지 못했습니다. 기기에 보관된 자료일 수 있으며 다른 기기의 최신 변경 내용과 다를 수 있습니다.</p>}
    <p className="mt-1 break-words">{generalMessage || queueError || error || (sending ? '서버에 전송하고 저장 확인을 기다리고 있습니다. 완료 안내가 나올 때까지 기다려 주세요.' : count ? '서버 저장이 확인되지 않은 기록입니다. 현재 기기에 보관 중이며 다른 기기에서는 보이지 않을 수 있습니다. 전송 전 브라우저 데이터를 삭제하지 마세요.' : receipt ? receiptMessage(receipt) : '새 입력은 서버 저장 전까지 임시 보관됩니다.')}</p>
    {count > 0 && !sending && <button type="button" disabled={busy || !navigator.onLine} className="mt-2 rounded border border-amber-700 px-3 py-1 disabled:opacity-50" onClick={async () => {
      setBusy(true); setError(''); try { await retryPendingWrites(); } catch(e: any) { setError(e.message); } finally { setBusy(false); }
    }}>{busy ? '전송 확인 중…' : '다시 전송'}</button>}
  </aside>;
}
