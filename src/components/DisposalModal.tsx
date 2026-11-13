import { koreaDate } from '../../shared/koreaDate';
import React, { useState } from 'react';
import { X, Trash2, AlertTriangle, RotateCcw } from 'lucide-react';
import { Asset, DisposalRecord } from '../types';

interface DisposalModalProps {
  isOpen: boolean;
  onClose: () => void;
  asset: Asset | null;
  onSaveDisposal: (record: DisposalRecord, updatedAsset: Asset) => Promise<void>;
}

export const DisposalModal: React.FC<DisposalModalProps> = ({
  isOpen,
  onClose,
  asset,
  onSaveDisposal
}) => {
  if (!isOpen || !asset) return null;

  const isAlreadyDisposed = asset.자산상태 === '폐기';

  const [date, setDate] = useState(koreaDate());
  const [reason, setReason] = useState(
    isAlreadyDisposed
      ? '실수로 인한 오폐기 취소 및 정상 비품 복구'
      : '내구연한 만료 및 노후화로 인한 사용 불가 (수리비 과다)'
  );
  const [remarks, setRemarks] = useState('');
  const [confirmStep, setConfirmStep] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      alert(isAlreadyDisposed ? '복구 사유를 입력해 주세요.' : '폐기 사유를 입력해 주세요.');
      return;
    }

    if (!confirmStep) {
      setConfirmStep(true);
      return;
    }

    setIsSubmitting(true);
    try {
      const record: DisposalRecord = {
        id: `disp-${Date.now()}`,
        assetCode: asset.자산코드,
        assetName: asset.자산명,
        disposalDate: date,
        reason: reason.trim(),
        remarks: remarks.trim(),
        type: isAlreadyDisposed ? 'recovery' : 'disposal',
        previousStatus: asset.자산상태,
        createdAt: new Date().toISOString()
      };

      const updatedAsset: Asset = {
        ...asset,
        자산상태: isAlreadyDisposed ? '사용중(정상)' : '폐기',
        updatedAt: new Date().toISOString()
      };

      await onSaveDisposal(record, updatedAsset);
      onClose();
    } catch (err: any) {
      alert(`처리 오류: ${err.message}`);
    } finally {
      setIsSubmitting(false);
      setConfirmStep(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            {!isAlreadyDisposed ? (
              <Trash2 className="w-5 h-5 text-rose-600" />
            ) : (
              <RotateCcw className="w-5 h-5 text-emerald-600" />
            )}
            <h2 className="text-lg font-bold text-slate-900">
              {!isAlreadyDisposed ? '비품 폐기 심의 및 처리' : '폐기 자산 정상 복구'}
            </h2>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 rounded">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
            <span className="text-xs text-blue-600 font-semibold">{asset.자산코드}</span>
            <h4 className="text-sm font-bold text-slate-900">{asset.자산명}</h4>
            <div className="flex gap-4 text-xs text-slate-500 mt-1">
              <span>위치: {asset.자산위치}</span>
              <span>부서: {asset.운영부서}</span>
              <span>잔존가액: {asset.잔존가액.toLocaleString()}원</span>
            </div>
          </div>

          {!isAlreadyDisposed ? (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <div>
                <strong>비품 폐기 주의 안내</strong>
                <p className="mt-0.5 text-rose-700 leading-relaxed">
                  폐기 처리 시 자산상태가 '폐기'로 변경되며 대장상 관리 대상에서 제외됩니다. 기존
                  취득 및 이력 정보는 전산 보존됩니다.
                </p>
              </div>
            </div>
          ) : (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-start gap-2">
              <RotateCcw className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <div>
                <strong>비품 복구 안내</strong>
                <p className="mt-0.5 text-emerald-700 leading-relaxed">
                  오폐기 처리되었던 자산을 '사용중(정상)' 상태로 환원하며 복구 사유가 감사 로그에
                  기록됩니다.
                </p>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isAlreadyDisposed ? '복구 일자' : '폐기 일자'} <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isAlreadyDisposed ? '복구 사유' : '폐기 사유'} <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={2}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="구체적인 사유 입력 (예: 부품 단종으로 수리 불가 및 심의 완료)"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">처리 비고</label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="결재 문서 번호 또는 위원회 심의 비고"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {confirmStep && (
            <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg text-xs text-amber-900 font-medium">
              {!isAlreadyDisposed
                ? '정말로 이 비품을 폐기 처리하시겠습니까? 다시 한번 확인 후 최종 확정 버튼을 눌러주세요.'
                : '이 비품을 정상 관리 상태로 복구하시겠습니까?'}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setConfirmStep(false);
                onClose();
              }}
              className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm hover:bg-slate-50 transition"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className={`px-5 py-2 text-white rounded-lg text-sm font-semibold transition disabled:opacity-50 ${
                !isAlreadyDisposed
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {confirmStep
                ? !isAlreadyDisposed
                  ? '최종 폐기 확정'
                  : '최종 복구 확정'
                : !isAlreadyDisposed
                ? '폐기 진행'
                : '복구 진행'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
