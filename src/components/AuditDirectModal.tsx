import { receiptMessage, type SaveReceipt } from '../services/saveQueue';
import React, { useState, useMemo, useEffect } from 'react';
import { X, ClipboardCheck, AlertTriangle } from 'lucide-react';
import { Asset, AuditResultType, AuditSession, ManagedCategoryItem } from '../types';

interface AuditDirectModalProps {
  isOpen: boolean;
  onClose: () => void;
  asset: Asset | null;
  activeSession: AuditSession | null;
  managedAuditStatuses?: ManagedCategoryItem[];
  onSaveAudit: (
    asset: Asset,
    result: AuditResultType,
    actualLocation: string,
    memo: string
  ) => Promise<SaveReceipt>;
}

export const AuditDirectModal: React.FC<AuditDirectModalProps> = ({
  isOpen,
  onClose,
  asset,
  activeSession,
  managedAuditStatuses = [],
  onSaveAudit
}) => {
  const availableStatuses = useMemo(() => {
    if (managedAuditStatuses && managedAuditStatuses.length > 0) {
      const active = [...managedAuditStatuses]
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .filter((s) => s.isActive)
        .map((s) => s.name);
      return active.length > 0 ? active : ['정상', '위치불일치', '수리필요', '확인 필요', '미확인', '미조사'];
    }
    return ['정상', '위치불일치', '수리필요', '확인 필요', '미확인', '미조사'];
  }, [managedAuditStatuses]);

  const [result, setResult] = useState<string>(asset?.최근재물조사결과 || '정상');
  const [actualLocation, setActualLocation] = useState(asset?.자산위치 || '');
  const [memo, setMemo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [hasPendingSave, setHasPendingSave] = useState(false);
  useEffect(() => {
    if (isOpen && asset) {
      setResult(asset.최근재물조사결과 && asset.최근재물조사결과 !== '미조사' ? asset.최근재물조사결과 : '정상');
      setActualLocation(asset.자산위치 || '');
      setMemo('');
      setHasPendingSave(false);
      setSaveError('');
    }
  }, [isOpen, asset?.자산코드]);

  if (!isOpen || !asset) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || hasPendingSave) return;
    setSaveError('');
    if (!activeSession) { setSaveError('조사 회차가 없습니다. 재물조사 회차 관리에서 회차를 먼저 만들어 주세요.'); return; }
    if (result === '위치불일치' && !actualLocation.trim()) {
      setSaveError('위치불일치 상태의 경우 실제 확인한 위치를 입력해 주세요.');
      return;
    }

    setIsSubmitting(true);
    try {
      const receipt = await onSaveAudit(asset, result as AuditResultType, actualLocation.trim(), memo.trim());
      if (receipt.success) onClose();
      else { setSaveError(receiptMessage(receipt)); setHasPendingSave(Boolean(receipt.pending)); }
    } catch (err: any) {
      setSaveError(`재물조사 기록 실패: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-2xl w-full min-w-0 max-w-lg max-h-[calc(100dvh-1rem)] overflow-hidden flex flex-col">
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">현장 재물조사 결과 등록</h2>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 rounded">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
          {!activeSession && <p className="text-sm text-amber-900 bg-amber-50 rounded p-3">조사 회차가 없습니다. 재물조사 회차 관리에서 회차를 먼저 만들어 주세요.</p>}
          {saveError && <p role="alert" className="text-sm text-red-800 bg-red-50 rounded p-3">{saveError}</p>}
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
            <div className="flex items-center justify-between">
              <span className="text-xs text-blue-600 font-semibold">{asset.자산코드}</span>
              {activeSession && (
                <span className="text-[11px] bg-blue-100 text-blue-800 px-2 py-0.5 rounded font-medium">
                  {activeSession.name}
                </span>
              )}
            </div>
            <h4 className="text-sm font-bold text-slate-900 mt-1">{asset.자산명}</h4>
            <div className="grid grid-cols-2 gap-2 text-xs text-slate-500 mt-2 pt-2 border-t border-slate-200">
              <div>등록위치: <span className="text-slate-800 font-semibold">{asset.자산위치}</span></div>
              <div>운영부서: <span className="text-slate-800 font-semibold">{asset.운영부서}</span></div>
              {asset.상세품목 && (
                <div>상세품목: <span className="text-indigo-700 font-semibold">{asset.상세품목} {asset.상세품목코드 ? `[${asset.상세품목코드}]` : ''}</span></div>
              )}
              <div>잔존가치액: <span className="text-blue-700 font-bold">{asset.잔존가액.toLocaleString()}원</span> (정액법)</div>
              <div>현재수량: <span className="text-slate-800 font-semibold">{asset.현재수량}개</span></div>
              <div>최근조사: <span className="text-slate-800 font-semibold">{asset.최근재물조사일 || '이력 없음'}</span></div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              재물조사 판정 결과 선택 <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {availableStatuses.map((res) => {
                const isSelected = result === res;
                return (
                  <button
                    key={res}
                    type="button"
                    onClick={() => {
                      setResult(res);
                      if (res === '정상') setActualLocation(asset.자산위치);
                    }}
                    className={`px-3 py-2 text-xs font-medium rounded-lg border text-center transition ${
                      isSelected
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {res}
                  </button>
                );
              })}
            </div>
          </div>

          {result === '위치불일치' && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
              <label className="block text-xs font-semibold text-amber-900 mb-1">
                실제 확인된 위치 (필수)
              </label>
              <input
                type="text"
                required
                value={actualLocation}
                onChange={(e) => setActualLocation(e.target.value)}
                placeholder="예: 3층 프로그램실 1"
                className="w-full px-3 py-2 text-xs border border-amber-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
              />
              <span className="text-[11px] text-amber-700 mt-1 block">
                전산 등록 위치({asset.자산위치})와 다른 실제 보관 위치를 기재하세요.
              </span>
            </div>
          )}

          {result === '수리필요' && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg">
              <label className="block text-xs font-semibold text-rose-900 mb-1">
                수리 필요 사유 및 파손 상태
              </label>
              <input
                type="text"
                required
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="예: 손잡이 파손, 케이블 단선, AS 기사 출장 요청"
                className="w-full px-3 py-2 text-xs border border-rose-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500 bg-white"
              />
            </div>
          )}

          {result !== '수리필요' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                조사 메모 (선택사항)
              </label>
              <input
                type="text"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="실사 확인 특이사항 기록"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}

          <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200 text-xs text-emerald-800 space-y-1">
            <div className="font-semibold flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>구글 스프레드시트 실시간 동기화</span>
            </div>
            <p className="text-[11px] text-emerald-700 leading-relaxed">
              결과 선택 후 [재물조사 완료]를 누르세요. 서버 확인 전에는 임시 보관이며, 저장 상태는 화면 상단에 표시됩니다.
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm hover:bg-slate-50 transition"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={isSubmitting || hasPendingSave}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition disabled:opacity-50"
            >
              {isSubmitting ? '서버 저장 확인 중…' : hasPendingSave ? '전송 대기 중 · 상단 저장 안내를 확인하세요' : '재물조사 완료 (확인)'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
