import React, { useState } from 'react';
import { X, Upload, FileSpreadsheet, CheckCircle, AlertTriangle, AlertCircle } from 'lucide-react';
import { parseExcelFile, ParseExcelResult } from '../utils/excelUtils';
import { Asset, LEGACY_13_COLUMNS } from '../types';

interface ExcelUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingAssets: Asset[];
  scopeName?: string;
  onCommitUpload: (
    newAssets: Asset[],
    updatedAssets: Asset[],
    skippedCount: number,
    uploadedCodes: string[]
  ) => Promise<void>;
}

type DuplicateResolution = 'update' | 'skip';

export const ExcelUploadModal: React.FC<ExcelUploadModalProps> = ({
  isOpen,
  onClose,
  existingAssets,
  scopeName,
  onCommitUpload
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parseResult, setParseResult] = useState<ParseExcelResult | null>(null);
  const [duplicatePolicy, setDuplicatePolicy] = useState<DuplicateResolution>('skip');
  const [isProcessing, setIsProcessing] = useState(false);
  const [uploadSummary, setUploadSummary] = useState<{
    successCount: number;
    updatedCount: number;
    skippedCount: number;
    errorCount: number;
  } | null>(null);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedFile(file);
    setUploadSummary(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const buffer = event.target?.result as ArrayBuffer;
        const result = parseExcelFile(buffer);
        setParseResult(result);
      } catch (err: any) {
        alert(`엑셀 파일 파싱 오류: ${err.message}`);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const existingCodeSet = new Set(existingAssets.map((a) => a.자산코드));

  // Count existing duplicates
  const existingDupCount = parseResult
    ? parseResult.validRows.filter((r) => existingCodeSet.has(r.자산코드)).length
    : 0;

  const handleExecuteUpload = async () => {
    if (!parseResult || parseResult.validRows.length === 0) return;

    setIsProcessing(true);
    try {
      const toInsert: Asset[] = [];
      const toUpdate: Asset[] = [];
      let skipped = 0;

      for (const row of parseResult.validRows) {
        if (existingCodeSet.has(row.자산코드)) {
          if (duplicatePolicy === 'update') {
            const old = existingAssets.find((a) => a.자산코드 === row.자산코드);
            toUpdate.push({
              ...row,
              최근재물조사일: old?.최근재물조사일 || null,
              최근재물조사결과: old?.최근재물조사결과 || null,
              updatedAt: new Date().toISOString()
            });
          } else {
            skipped++;
          }
        } else {
          toInsert.push(row);
        }
      }

      await onCommitUpload(toInsert, toUpdate, skipped, parseResult.validRows.map(a => a.자산코드));

      setUploadSummary({
        successCount: toInsert.length,
        updatedCount: toUpdate.length,
        skippedCount: skipped,
        errorCount: parseResult.invalidRows.length
      });
    } catch (err: any) {
      alert(`업로드 반영 실패: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        <p className="px-6 pt-4 text-sm font-semibold text-blue-700">등록 범위: {scopeName} · 기존 비품을 유지해도 선택 회차의 대상에는 추가됩니다.</p>
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
            <h2 className="text-lg font-bold text-slate-900">기존 전산 호환 엑셀 파일 업로드</h2>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 rounded">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* File Picker Zone */}
          <div className="border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-xl p-6 text-center transition bg-slate-50">
            <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">
              전산 자산대장 엑셀 파일(.xlsx, .xls)을 선택하세요
            </p>
            <p className="text-xs text-slate-500 mt-1">
              기존 전산 13개 표준 컬럼 명칭을 기반으로 자동 매핑됩니다.
            </p>
            <input
              type="file"
              accept=".xlsx, .xls"
              onChange={handleFileChange}
              className="mt-4 block mx-auto text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-4 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
            />
            {selectedFile && (
              <p className="text-xs text-emerald-700 font-semibold mt-2">
                선택된 파일: {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
              </p>
            )}
          </div>

          {/* Validation & Header Check Result */}
          {parseResult && (
            <div className="space-y-4">
              {/* Header Match Status */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide mb-2">
                  13개 표준 컬럼 헤더 매핑 결과 ({parseResult.matchedHeaders.length} / 13개 확인)
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {LEGACY_13_COLUMNS.map((col) => {
                    const isMatched = parseResult.matchedHeaders.includes(col);
                    return (
                      <span
                        key={col}
                        className={`text-[11px] px-2 py-0.5 rounded font-medium ${
                          isMatched
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-100 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {isMatched ? '✓' : '✗'} {col}
                      </span>
                    );
                  })}
                </div>

                {parseResult.missingHeaders.length > 0 && (
                  <p className="text-xs text-rose-600 mt-2 font-medium flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    필수 누락 컬럼: {parseResult.missingHeaders.join(', ')} (해당 항목은 기본값으로
                    보정됩니다)
                  </p>
                )}
              </div>

              {/* Data Summary Badges */}
              <div className="grid grid-cols-3 gap-3 text-center text-xs">
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                  <span className="text-slate-500 block">읽어온 데이터 행</span>
                  <strong className="text-base text-blue-800 tabular-nums font-bold">
                    {parseResult.totalRows} 건
                  </strong>
                </div>
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
                  <span className="text-emerald-700 block">정상 유효 행</span>
                  <strong className="text-base text-emerald-800 tabular-nums font-bold">
                    {parseResult.validRows.length} 건
                  </strong>
                </div>
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                  <span className="text-amber-700 block">기존 중복 자산코드</span>
                  <strong className="text-base text-amber-800 tabular-nums font-bold">
                    {existingDupCount} 건
                  </strong>
                </div>
              </div>

              {/* Duplicate Handling Policy */}
              {existingDupCount > 0 && (
                <div className="p-4 bg-amber-50/70 border border-amber-300 rounded-xl space-y-2">
                  <label className="block text-xs font-bold text-amber-900">
                    기존 시스템과 동일한 자산코드({existingDupCount}건) 처리 방침 선택:
                  </label>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <label
                      className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer transition ${
                        duplicatePolicy === 'skip'
                          ? 'border-amber-600 bg-white shadow-xs font-semibold'
                          : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="dupPolicy"
                        value="skip"
                        checked={duplicatePolicy === 'skip'}
                        onChange={() => setDuplicatePolicy('skip')}
                        className="mt-0.5"
                      />
                      <div>
                        <span>기존 데이터 유지 (스킵)</span>
                        <p className="text-[11px] text-slate-500 font-normal mt-0.5">
                          기존 기본정보는 유지하고, 선택한 회차의 조사 대상에 추가합니다. 신규 코드는 새로 등록합니다.
                        </p>
                      </div>
                    </label>

                    <label
                      className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer transition ${
                        duplicatePolicy === 'update'
                          ? 'border-amber-600 bg-white shadow-xs font-semibold'
                          : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="dupPolicy"
                        value="update"
                        checked={duplicatePolicy === 'update'}
                        onChange={() => setDuplicatePolicy('update')}
                        className="mt-0.5"
                      />
                      <div>
                        <span>엑셀 데이터로 업데이트 (덮어쓰기)</span>
                        <p className="text-[11px] text-slate-500 font-normal mt-0.5">
                          공통 자산대장의 기본정보를 수정합니다. 다른 회차에서도 기본정보는 바뀌지만 각 회차의 조사 결과는 유지됩니다.
                        </p>
                      </div>
                    </label>
                  </div>
                </div>
              )}

              {/* Invalid Rows Warning */}
              {parseResult.invalidRows.length > 0 && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
                  <strong className="block mb-1">
                    오류 발생 행 ({parseResult.invalidRows.length}건):
                  </strong>
                  <ul className="list-disc pl-4 space-y-0.5 max-h-24 overflow-y-auto">
                    {parseResult.invalidRows.slice(0, 5).map((inv, idx) => (
                      <li key={idx}>
                        행 {inv.rowNumber}: {inv.reason}
                      </li>
                    ))}
                    {parseResult.invalidRows.length > 5 && (
                      <li>외 {parseResult.invalidRows.length - 5}건 추가...</li>
                    )}
                  </ul>
                </div>
              )}

              {/* Upload Result Summary Report */}
              {uploadSummary && (
                <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-xl text-xs space-y-1 text-emerald-900">
                  <div className="flex items-center gap-1.5 font-bold text-sm text-emerald-800 mb-1">
                    <CheckCircle className="w-4 h-4" />
                    업로드 반영이 완료되었습니다.
                  </div>
                  <p>· 신규 등록 성공: {uploadSummary.successCount}건</p>
                  <p>· 기존 데이터 갱신: {uploadSummary.updatedCount}건</p>
                  <p>· 중복으로 인한 유지(스킵): {uploadSummary.skippedCount}건</p>
                  {uploadSummary.errorCount > 0 && (
                    <p className="text-rose-700">· 제외된 오류 행: {uploadSummary.errorCount}건</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 bg-slate-50">
          <span className="text-xs text-slate-500">
            * 업로드된 데이터는 브라우저 IndexedDB에 즉시 보관됩니다.
          </span>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-100 transition"
            >
              {uploadSummary ? '닫기' : '취소'}
            </button>
            {parseResult && !uploadSummary && (
              <button
                onClick={handleExecuteUpload}
                disabled={isProcessing || parseResult.validRows.length === 0}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition disabled:opacity-50 flex items-center gap-1.5 shadow-xs"
              >
                <CheckCircle className="w-4 h-4" />
                {isProcessing ? '저장 처리 중...' : '데이터베이스 반영'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
