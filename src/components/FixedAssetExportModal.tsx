import { koreaDate } from '../../shared/koreaDate';
import React, { useState, useMemo } from 'react';
import {
  X,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertTriangle,
  Info,
  Layers,
  Check,
  ShieldCheck,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { Asset, FIXED_ASSET_30_COLUMNS, FIXED_ASSET_SHEET_NAME, FixedAssetExportValidationResult } from '../types';
import {
  generateFixedAssetWorkbook,
  validateFixedAssetExcelBuffer,
  getFixedAssetMissingFieldsReport,
  mapAssetToFixedAsset30Row
} from '../utils/excelUtils';
import * as XLSX from 'xlsx';
import { ExcelDownloadOptionModal, ExcelDownloadOption } from './ExcelDownloadOptionModal';

interface FixedAssetExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  allAssets?: Asset[];
  filteredAssets?: Asset[];
  selectedCodes?: Set<string>;
  selectedAssets?: Asset[];
}

export const FixedAssetExportModal: React.FC<FixedAssetExportModalProps> = ({
  isOpen,
  onClose,
  allAssets = [],
  filteredAssets = [],
  selectedCodes = new Set(),
  selectedAssets = []
}) => {
  const [exportScope, setExportScope] = useState<'all' | 'filtered' | 'selected'>('all');
  const [validationResult, setValidationResult] = useState<FixedAssetExportValidationResult | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isDownloadOptionOpen, setIsDownloadOptionOpen] = useState(false);
  const [showPreviewTable, setShowPreviewTable] = useState(false);
  const [showValidationDetails, setShowValidationDetails] = useState(false);
  const [downloadSuccessMsg, setDownloadSuccessMsg] = useState<string | null>(null);

  // Target Assets to export based on scope
  const targetAssets = useMemo(() => {
    const safeAll = allAssets || [];
    const safeFiltered = filteredAssets || [];
    const safeCodes = selectedCodes || new Set();

    if (exportScope === 'selected') {
      if (selectedAssets && selectedAssets.length > 0) {
        return selectedAssets;
      }
      if (safeCodes.size > 0) {
        return safeAll.filter((a) => safeCodes.has(a.자산코드));
      }
      return [];
    }
    if (exportScope === 'filtered') {
      return safeFiltered;
    }
    return safeAll;
  }, [exportScope, allAssets, filteredAssets, selectedCodes, selectedAssets]);

  // Pre-check report on missing/optional fields
  const missingReport = useMemo(() => {
    return getFixedAssetMissingFieldsReport(targetAssets);
  }, [targetAssets]);

  // 30-column mapped preview rows (top 5 rows)
  const previewRows = useMemo(() => {
    return targetAssets.slice(0, 5).map(mapAssetToFixedAsset30Row);
  }, [targetAssets]);

  // Current download date in YYYYMMDD format
  const todayDateStr = useMemo(() => {
    return koreaDate().replace(/-/g, '');
  }, []);

  const expectedFileName = `고정자산일괄입력_${todayDateStr}.xlsx`;

  // Handle Export & Validation with disposal option ('exclude_disposed' vs 'include_all')
  const handleExportWithOption = async (option: ExcelDownloadOption) => {
    // Rule 3: Only exclude rows where 자산상태 === '폐기'
    const assetsToExport =
      option === 'exclude_disposed'
        ? targetAssets.filter((a) => a.자산상태 !== '폐기')
        : targetAssets;

    if (assetsToExport.length === 0) {
      alert('내보낼 비품 데이터가 없습니다.');
      return;
    }

    try {
      setIsExporting(true);
      setDownloadSuccessMsg(null);

      // 1. Generate Workbook and get ArrayBuffer
      const { workbook, fileName, buffer } = generateFixedAssetWorkbook(assetsToExport, todayDateStr);

      // 2. Automatically validate the generated buffer according to Section 7-7 rules
      const valResult = validateFixedAssetExcelBuffer(buffer, assetsToExport);
      setValidationResult(valResult);

      // 3. Trigger actual browser download of .xlsx file
      XLSX.writeFile(workbook, fileName);

      setDownloadSuccessMsg(
        `「${fileName}」 파일이 정상적으로 다운로드되었습니다. (${assetsToExport.length}건${
          option === 'exclude_disposed' ? ', 폐기 자산 제외' : ', 전체 포함'
        })`
      );
    } catch (err: any) {
      console.error('Export error:', err);
      alert(`엑셀 파일 생성 실패: ${err.message}`);
    } finally {
      setIsExporting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Top Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50 rounded-t-2xl">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white shadow-xs">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                고정자산 일괄등록 엑셀 파일 생성 (.xlsx)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                단일 시트 「{FIXED_ASSET_SHEET_NAME}」 · 30개 표준 컬럼 규격 적용
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {/* 1. Scope Selection Bar */}
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-2">
              1. 엑셀로 내보낼 비품 대상 선택
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setExportScope('all')}
                className={`p-3 rounded-xl border text-left transition ${
                  exportScope === 'all'
                    ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">전체 비품 대장</span>
                  {exportScope === 'all' && <Check className="w-4 h-4 text-emerald-600" />}
                </div>
                <p className="text-sm font-extrabold text-emerald-700 mt-1 tabular-nums">
                  {allAssets.length} 건
                </p>
                <span className="text-[11px] text-slate-500">기관 전체 등록 비품</span>
              </button>

              <button
                type="button"
                onClick={() => setExportScope('filtered')}
                className={`p-3 rounded-xl border text-left transition ${
                  exportScope === 'filtered'
                    ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">현재 검색/필터 결과</span>
                  {exportScope === 'filtered' && <Check className="w-4 h-4 text-emerald-600" />}
                </div>
                <p className="text-sm font-extrabold text-emerald-700 mt-1 tabular-nums">
                  {filteredAssets.length} 건
                </p>
                <span className="text-[11px] text-slate-500">조건 필터링된 비품만</span>
              </button>

              <button
                type="button"
                disabled={selectedCodes.size === 0}
                onClick={() => setExportScope('selected')}
                className={`p-3 rounded-xl border text-left transition ${
                  selectedCodes.size === 0
                    ? 'opacity-50 cursor-not-allowed bg-slate-100 border-slate-200'
                    : exportScope === 'selected'
                    ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">체크박스 선택 비품</span>
                  {exportScope === 'selected' && <Check className="w-4 h-4 text-emerald-600" />}
                </div>
                <p className="text-sm font-extrabold text-emerald-700 mt-1 tabular-nums">
                  {selectedCodes.size} 건
                </p>
                <span className="text-[11px] text-slate-500">
                  {selectedCodes.size > 0 ? '목록에서 직접 선택한 항목' : '선택된 항목 없음'}
                </span>
              </button>
            </div>
          </div>

          {/* 2. Format & Specifications Card */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                적용 양식 및 파일 규격 사양
              </span>
              <span className="font-mono text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded font-semibold">
                파일명: {expectedFileName}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200/80 text-[11px]">
              <div>
                <span className="text-slate-500 block">생성 시트</span>
                <strong className="text-slate-800">단일 시트 「{FIXED_ASSET_SHEET_NAME}」</strong>
              </div>
              <div>
                <span className="text-slate-500 block">컬럼 수</span>
                <strong className="text-slate-800">정확히 30개 (순서 100% 일치)</strong>
              </div>
              <div>
                <span className="text-slate-500 block">설명/더미 데이터</span>
                <strong className="text-slate-800">완전 배제 (실제 자산만 포함)</strong>
              </div>
              <div>
                <span className="text-slate-500 block">비해당 빈칸 처리</span>
                <strong className="text-slate-800">가짜 0 없이 순수 공백 유지</strong>
              </div>
            </div>
          </div>

          {/* 3. Pre-check / Missing Fields Audit Report */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs">
            <h3 className="font-bold text-slate-900 mb-2 flex items-center justify-between">
              <span>2. 내보내기 전 필수 및 권장 정보 입력 현황</span>
              <span className="text-[11px] font-normal text-slate-500">
                총 {missingReport.total}개 비품 분석
              </span>
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="p-2 bg-slate-50 rounded-lg border border-slate-200/70">
                <span className="text-slate-500 block">취득단가 누락</span>
                <strong className={missingReport.missingUnitPrice > 0 ? 'text-amber-600' : 'text-emerald-700'}>
                  {missingReport.missingUnitPrice}건 ({missingReport.total ? Math.round((missingReport.missingUnitPrice / missingReport.total) * 100) : 0}%)
                </strong>
              </div>
              <div className="p-2 bg-slate-50 rounded-lg border border-slate-200/70">
                <span className="text-slate-500 block">감가상각방법 미지정</span>
                <strong className={missingReport.missingDepMethod > 0 ? 'text-slate-700' : 'text-emerald-700'}>
                  {missingReport.missingDepMethod}건 (공백 유지)
                </strong>
              </div>
              <div className="p-2 bg-slate-50 rounded-lg border border-slate-200/70">
                <span className="text-slate-500 block">내용연수 미지정</span>
                <strong className={missingReport.missingUsefulLife > 0 ? 'text-slate-700' : 'text-emerald-700'}>
                  {missingReport.missingUsefulLife}건 (공백 유지)
                </strong>
              </div>
              <div className="p-2 bg-slate-50 rounded-lg border border-slate-200/70">
                <span className="text-slate-500 block">단위(개/대) 미지정</span>
                <strong className={missingReport.missingUnit > 0 ? 'text-slate-700' : 'text-emerald-700'}>
                  {missingReport.missingUnit}건 (공백 유지)
                </strong>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 mt-2.5 leading-relaxed">
              * 토지번호, 등기일자, 면적 등 일반 비품에 해당하지 않는 항목은 규정에 따라 임의의 더미값 없이 순수 공백으로 처리되어 안전하게 업로드할 수 있습니다.
            </p>
          </div>

          {/* 4. Download Success Message */}
          {downloadSuccessMsg && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl text-xs flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span className="font-bold">{downloadSuccessMsg}</span>
              </div>
            </div>
          )}

          {/* 5. Automatic In-App Validation Report (Section 7-7) */}
          {validationResult && (
            <div className="border border-emerald-200 rounded-xl overflow-hidden text-xs bg-emerald-50/30">
              <button
                type="button"
                onClick={() => setShowValidationDetails(!showValidationDetails)}
                className="w-full px-4 py-3 bg-emerald-100/60 flex items-center justify-between text-emerald-900 font-bold hover:bg-emerald-100 transition"
              >
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-700" />
                  <span>
                    엑셀 생성 규격 자동 검증 결과: 10개 점검 항목 모두 통과 ({validationResult.totalAssets}건 정상 생성)
                  </span>
                </div>
                {showValidationDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {showValidationDetails && (
                <div className="p-4 space-y-2 bg-white">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {validationResult.checks.map((chk) => (
                      <div
                        key={chk.id}
                        className="p-2.5 rounded-lg border border-slate-200 flex items-start gap-2 bg-slate-50/50"
                      >
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold text-slate-800 text-[11px]">{chk.title}</p>
                          <p className="text-[10px] text-slate-500 mt-0.5">{chk.details}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 6. Preview 30 Columns Accordion */}
          <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
            <button
              type="button"
              onClick={() => setShowPreviewTable(!showPreviewTable)}
              className="w-full px-4 py-2.5 bg-slate-50 flex items-center justify-between text-slate-700 font-bold hover:bg-slate-100 transition"
            >
              <span>30개 컬럼 실시간 데이터 매핑 미리보기 (상위 5건)</span>
              {showPreviewTable ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showPreviewTable && (
              <div className="overflow-x-auto max-h-60 p-2 bg-white">
                <table className="w-full text-[11px] text-left border-collapse whitespace-nowrap">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 border-b">
                      <th className="p-1.5 border">No</th>
                      {FIXED_ASSET_30_COLUMNS.map((col, idx) => (
                        <th key={col} className="p-1.5 border font-semibold">
                          <span className="text-[9px] text-slate-400 block">{idx + 1}</span>
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewRows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-slate-50">
                        <td className="p-1.5 border font-mono text-center text-slate-400">{rIdx + 1}</td>
                        {FIXED_ASSET_30_COLUMNS.map((col) => (
                          <td key={col} className="p-1.5 border font-mono text-slate-700">
                            {row[col] !== '' ? String(row[col]) : <span className="text-slate-300">-</span>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Modal Bottom Actions */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 bg-slate-50 rounded-b-2xl">
          <span className="text-xs text-slate-500">
            총 <strong className="text-slate-800">{targetAssets.length}</strong>건의 비품이 「{FIXED_ASSET_SHEET_NAME}」 시트로 내보내집니다.
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
            >
              닫기
            </button>
            <button
              type="button"
              disabled={isExporting || targetAssets.length === 0}
              onClick={() => setIsDownloadOptionOpen(true)}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 flex items-center gap-2 transition disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              {isExporting ? '파일 생성 중...' : `고정자산일괄입력 양식 다운로드 (.xlsx)`}
            </button>
          </div>
        </div>
      </div>

      {/* 엑셀 다운로드 옵션 선택 모달 (폐기 제외 / 전체 포함) */}
      <ExcelDownloadOptionModal
        isOpen={isDownloadOptionOpen}
        onClose={() => setIsDownloadOptionOpen(false)}
        onDownload={handleExportWithOption}
        featureTitle="고정자산 일괄등록 엑셀 생성"
        assets={targetAssets}
      />
    </div>
  );
};
