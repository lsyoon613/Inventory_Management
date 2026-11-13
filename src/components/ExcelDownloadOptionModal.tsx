import React, { useState, useEffect } from 'react';
import {
  X,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  Trash2,
  Layers,
  AlertCircle,
  Clock,
  ClipboardList
} from 'lucide-react';
import { Asset } from '../types';

export type ExcelDownloadOption =
  | 'exclude_disposed'
  | 'include_all'
  | 'audit_all'
  | 'audit_completed'
  | 'audit_uninspected'
  | 'audit_disposed';

interface ExcelDownloadOptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDownload: (option: ExcelDownloadOption) => void;
  featureTitle: string; // e.g., '고정자산 일괄등록 엑셀 생성' or '재물조사 결과 엑셀 다운로드'
  feature?: 'fixedAsset' | 'auditResult';
  assets: Asset[];
  onOpenAdvancedPreview?: () => void;
}

export const ExcelDownloadOptionModal: React.FC<ExcelDownloadOptionModalProps> = ({
  isOpen,
  onClose,
  onDownload,
  featureTitle,
  feature = 'fixedAsset',
  assets = [],
  onOpenAdvancedPreview
}) => {
  const isAuditResult = feature === 'auditResult' || featureTitle.includes('재물조사');

  // Default option
  const [selectedOption, setSelectedOption] = useState<ExcelDownloadOption>(
    isAuditResult ? 'audit_all' : 'exclude_disposed'
  );

  useEffect(() => {
    if (isOpen) {
      setSelectedOption(isAuditResult ? 'audit_all' : 'exclude_disposed');
    }
  }, [isOpen, isAuditResult]);

  if (!isOpen) return null;

  // Counts
  const totalCount = assets.length;
  const disposedCount = assets.filter((a) => a.자산상태 === '폐기').length;
  const activeCount = assets.filter((a) => a.자산상태 !== '폐기').length;

  const completedCount = assets.filter(
    (a) => a.최근재물조사결과 && a.최근재물조사결과 !== '미조사'
  ).length;
  const uninspectedCount = assets.filter(
    (a) => !a.최근재물조사결과 || a.최근재물조사결과 === '미조사'
  ).length;

  const getTargetCount = () => {
    switch (selectedOption) {
      case 'exclude_disposed':
        return activeCount;
      case 'include_all':
      case 'audit_all':
        return totalCount;
      case 'audit_completed':
        return completedCount;
      case 'audit_uninspected':
        return uninspectedCount;
      case 'audit_disposed':
        return disposedCount;
      default:
        return totalCount;
    }
  };

  const handleConfirmDownload = () => {
    onDownload(selectedOption);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150"
        role="dialog"
        aria-modal="true"
        aria-labelledby="excel-option-title"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-xs">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 id="excel-option-title" className="text-base font-bold text-slate-900 leading-tight">
                엑셀 다운로드 옵션 선택
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">{featureTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4">
          <div className="text-xs text-slate-600 leading-relaxed">
            {isAuditResult ? (
              <span>다운로드할 <strong>재물조사 결과 범위</strong>를 선택해 주세요.</span>
            ) : (
              <span>엑셀 파일 다운로드 시 <strong>폐기 자산</strong> 포함 여부를 선택해 주세요.</span>
            )}
          </div>

          {/* Option Cards */}
          <div className="space-y-2.5">
            {isAuditResult ? (
              <>
                {/* 1. 전체 자산 */}
                <label
                  className={`flex items-start gap-3.5 p-3 rounded-xl border cursor-pointer transition select-none ${
                    selectedOption === 'audit_all'
                      ? 'border-blue-600 bg-blue-50/60 ring-2 ring-blue-500/20 shadow-xs'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="excel-audit-option"
                    value="audit_all"
                    checked={selectedOption === 'audit_all'}
                    onChange={() => setSelectedOption('audit_all')}
                    className="mt-0.5 w-4 h-4 text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer"
                  />
                  <div className="flex-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                        <Layers className="w-4 h-4 text-slate-600" />
                        전체 자산
                      </span>
                      <span className="font-bold text-blue-700 tabular-nums">{totalCount}건</span>
                    </div>
                    <p className="text-slate-500 text-[11px] mt-0.5">
                      조사 완료 및 미조사, 폐기 비품을 포함한 전체 자산 대장 및 실사 현황
                    </p>
                  </div>
                </label>

                {/* 2. 조사 완료 자산 */}
                <label
                  className={`flex items-start gap-3.5 p-3 rounded-xl border cursor-pointer transition select-none ${
                    selectedOption === 'audit_completed'
                      ? 'border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-500/20 shadow-xs'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="excel-audit-option"
                    value="audit_completed"
                    checked={selectedOption === 'audit_completed'}
                    onChange={() => setSelectedOption('audit_completed')}
                    className="mt-0.5 w-4 h-4 text-emerald-600 focus:ring-emerald-500 border-slate-300 cursor-pointer"
                  />
                  <div className="flex-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        조사 완료 자산
                      </span>
                      <span className="font-bold text-emerald-700 tabular-nums">{completedCount}건</span>
                    </div>
                    <p className="text-slate-500 text-[11px] mt-0.5">
                      현장 실사가 완료되어 정상·수리·위치변경 판정이 내려진 비품만 다운로드
                    </p>
                  </div>
                </label>

                {/* 3. 미조사 자산 */}
                <label
                  className={`flex items-start gap-3.5 p-3 rounded-xl border cursor-pointer transition select-none ${
                    selectedOption === 'audit_uninspected'
                      ? 'border-amber-600 bg-amber-50/60 ring-2 ring-amber-500/20 shadow-xs'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="excel-audit-option"
                    value="audit_uninspected"
                    checked={selectedOption === 'audit_uninspected'}
                    onChange={() => setSelectedOption('audit_uninspected')}
                    className="mt-0.5 w-4 h-4 text-amber-600 focus:ring-amber-500 border-slate-300 cursor-pointer"
                  />
                  <div className="flex-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-amber-600" />
                        미조사 자산
                      </span>
                      <span className="font-bold text-amber-700 tabular-nums">{uninspectedCount}건</span>
                    </div>
                    <p className="text-slate-500 text-[11px] mt-0.5">
                      아직 QR 실사가 진행되지 않은 미실사 비품 목록 (현장 실사용 명단)
                    </p>
                  </div>
                </label>

                {/* 4. 폐기 자산 */}
                <label
                  className={`flex items-start gap-3.5 p-3 rounded-xl border cursor-pointer transition select-none ${
                    selectedOption === 'audit_disposed'
                      ? 'border-rose-600 bg-rose-50/60 ring-2 ring-rose-500/20 shadow-xs'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="excel-audit-option"
                    value="audit_disposed"
                    checked={selectedOption === 'audit_disposed'}
                    onChange={() => setSelectedOption('audit_disposed')}
                    className="mt-0.5 w-4 h-4 text-rose-600 focus:ring-rose-500 border-slate-300 cursor-pointer"
                  />
                  <div className="flex-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                        <Trash2 className="w-4 h-4 text-rose-600" />
                        폐기 자산
                      </span>
                      <span className="font-bold text-rose-700 tabular-nums">{disposedCount}건</span>
                    </div>
                    <p className="text-slate-500 text-[11px] mt-0.5">
                      파손/불용 등으로 폐기 처리된 자산 목록 및 폐기 이력
                    </p>
                  </div>
                </label>
              </>
            ) : (
              <>
                {/* 1. 폐기 제외 (기본값) */}
                <label
                  className={`flex items-start gap-3.5 p-3.5 rounded-xl border cursor-pointer transition select-none ${
                    selectedOption === 'exclude_disposed'
                      ? 'border-blue-600 bg-blue-50/60 ring-2 ring-blue-500/20 shadow-xs'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="excel-disposal-option"
                    value="exclude_disposed"
                    checked={selectedOption === 'exclude_disposed'}
                    onChange={() => setSelectedOption('exclude_disposed')}
                    className="mt-0.5 w-4 h-4 text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer"
                  />
                  <div className="flex-1 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm">폐기 제외</span>
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-100 text-emerald-800 rounded-full">
                        기본 선택
                      </span>
                    </div>
                    <p className="text-slate-600 mt-0.5 font-medium">폐기 자산을 제외하고 다운로드</p>
                    <p className="text-slate-400 text-[11px] mt-1">
                      자산상태가 &apos;폐기&apos;인 비품({disposedCount}건)을 제외하고, 정상·보관·수리 비품(
                      <strong className="text-blue-700 font-bold">{activeCount}건</strong>)만 엑셀에 반영합니다.
                    </p>
                  </div>
                </label>

                {/* 2. 전체 포함 */}
                <label
                  className={`flex items-start gap-3.5 p-3.5 rounded-xl border cursor-pointer transition select-none ${
                    selectedOption === 'include_all'
                      ? 'border-blue-600 bg-blue-50/60 ring-2 ring-blue-500/20 shadow-xs'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="excel-disposal-option"
                    value="include_all"
                    checked={selectedOption === 'include_all'}
                    onChange={() => setSelectedOption('include_all')}
                    className="mt-0.5 w-4 h-4 text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer"
                  />
                  <div className="flex-1 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm">전체 포함</span>
                    </div>
                    <p className="text-slate-600 mt-0.5 font-medium">폐기 자산을 포함하여 다운로드</p>
                    <p className="text-slate-400 text-[11px] mt-1">
                      폐기 자산({disposedCount}건)을 포함한 전체 비품(
                      <strong className="text-slate-900 font-bold">{totalCount}건</strong>)을 엑셀에 반영합니다.
                    </p>
                  </div>
                </label>
              </>
            )}
          </div>

          {/* Current Selection Summary Callout */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs flex items-center justify-between">
            <span className="text-slate-600 font-medium">다운로드 대상 비품 수:</span>
            <div className="flex items-center gap-1.5">
              <strong className="text-base font-extrabold text-blue-700 tabular-nums">
                {getTargetCount()}
              </strong>
              <span className="text-slate-500 text-xs">건</span>
            </div>
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="flex items-center justify-between gap-2.5 px-6 py-4 border-t border-slate-100 bg-slate-50">
          <div>
            {!isAuditResult && onOpenAdvancedPreview && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdvancedPreview();
                }}
                className="text-[11px] text-blue-600 hover:text-blue-800 hover:underline font-semibold flex items-center gap-1"
              >
                30컬럼 규격 검증 및 상세 미리보기 &gt;
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold transition"
            >
              취소
            </button>
            <button
              type="button"
              onClick={handleConfirmDownload}
              disabled={getTargetCount() === 0}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:bg-slate-300 text-white rounded-xl text-xs font-bold transition shadow-xs flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              다운로드
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
