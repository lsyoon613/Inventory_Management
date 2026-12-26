import React, { useState, useEffect } from 'react';
import {
  X,
  Printer,
  Download,
  Info,
  Layers,
  Sparkles,
  CheckCircle2
} from 'lucide-react';
import { Asset } from '../types';
import { generateQrDataUrl, downloadSingleQrLabel } from '../utils/qrCodeUtils';

interface QrLabelPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  assets: Asset[];
}

export type LabelLayout = 'formtec-3105' | '24' | '14' | '8';

export const QrLabelPrintModal: React.FC<QrLabelPrintModalProps> = ({
  isOpen,
  onClose,
  assets = []
}) => {
  // Default to Formtec 3105 (21 labels / 3x7 standard address & asset label)
  const [layout, setLayout] = useState<LabelLayout>('formtec-3105');
  const [showBorderLines, setShowBorderLines] = useState(true);
  const [showLocationDept, setShowLocationDept] = useState(true);
  const [showAcquiredDate, setShowAcquiredDate] = useState(true);
  const [qrMap, setQrMap] = useState<Map<string, string>>(new Map());
  const [isLoadingQr, setIsLoadingQr] = useState(false);
  const [downloadingProgress, setDownloadingProgress] = useState<number | null>(null);

  // Generate QR code data URLs for all provided assets
  useEffect(() => {
    if (!isOpen || (assets || []).length === 0) return;

    let isMounted = true;
    setIsLoadingQr(true);

    const generateAll = async () => {
      const newMap = new Map<string, string>();
      for (const asset of assets) {
        if (!newMap.has(asset.자산코드)) {
          try {
            // High resolution QR code with quiet zone
            const dataUrl = await generateQrDataUrl(asset.자산코드, { width: 240, margin: 1 });
            newMap.set(asset.자산코드, dataUrl);
          } catch (e) {
            console.error(`Failed to generate QR for ${asset.자산코드}`, e);
          }
        }
      }
      if (isMounted) {
        setQrMap(newMap);
        setIsLoadingQr(false);
      }
    };

    generateAll();

    return () => {
      isMounted = false;
    };
  }, [isOpen, assets]);

  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadAllPngs = async () => {
    if (assets.length === 0) return;
    setDownloadingProgress(0);

    for (let i = 0; i < assets.length; i++) {
      const asset = assets[i];
      try {
        await downloadSingleQrLabel(asset);
        setDownloadingProgress(Math.round(((i + 1) / assets.length) * 100));
        await new Promise((r) => setTimeout(r, 100));
      } catch (err) {
        console.error(`Error downloading QR for ${asset.자산코드}:`, err);
      }
    }

    setTimeout(() => {
      setDownloadingProgress(null);
    }, 1500);
  };

  // Layout calculations
  // formtec-3105: 21 labels (3 cols x 7 rows, 63.5mm x 38.1mm)
  // 24-label: 24 labels (3 cols x 8 rows)
  // 14-label: 14 labels (2 cols x 7 rows)
  // 8-label: 8 labels (2 cols x 4 rows)
  const perPageCount = layout === 'formtec-3105' ? 21 : layout === '24' ? 24 : layout === '14' ? 14 : 8;
  const totalPages = Math.ceil(assets.length / perPageCount) || 1;

  return (
    <>
      {/* Interactive Modal (Hidden in Print Mode) */}
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-xs no-print overflow-y-auto">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[94vh] flex flex-col my-auto border border-slate-200">
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50 rounded-t-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-xs">
                <Printer className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">
                    비품 QR 라벨 일괄 인쇄 및 미리보기
                  </h2>
                  <span className="text-xs bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded-full">
                    선택 비품 {assets.length}개
                  </span>
                  <span className="text-xs bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                    <Sparkles className="w-3 h-3" />
                    반포종합사회복지관
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  한국폼텍 3105(21칸) 규격 및 표준 라벨지에 정확하게 맞춰 A4 용지로 출력합니다.
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-xl transition"
              title="닫기"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Options & Configuration Bar */}
          <div className="px-6 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            {/* Formats */}
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-slate-500" />
                용지 규격:
              </span>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setLayout('formtec-3105')}
                  className={`px-3 py-1.5 rounded-md font-bold transition flex items-center gap-1.5 ${
                    layout === 'formtec-3105'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  폼텍 3105 (21칸, 63.5×38.1mm)
                </button>
                <button
                  type="button"
                  onClick={() => setLayout('24')}
                  className={`px-3 py-1.5 rounded-md font-semibold transition ${
                    layout === '24'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  일반 24칸 (3×8)
                </button>
                <button
                  type="button"
                  onClick={() => setLayout('14')}
                  className={`px-3 py-1.5 rounded-md font-semibold transition ${
                    layout === '14'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  일반 14칸 (2×7)
                </button>
                <button
                  type="button"
                  onClick={() => setLayout('8')}
                  className={`px-3 py-1.5 rounded-md font-semibold transition ${
                    layout === '8'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  대형 8칸 (2×4)
                </button>
              </div>
            </div>

            {/* Display Toggles */}
            <div className="flex items-center gap-4 text-slate-700">
              <label className="flex items-center gap-1.5 cursor-pointer font-medium select-none">
                <input
                  type="checkbox"
                  checked={showBorderLines}
                  onChange={(e) => setShowBorderLines(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                외곽 가이드 절취선
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer font-medium select-none">
                <input
                  type="checkbox"
                  checked={showLocationDept}
                  onChange={(e) => setShowLocationDept(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                위치 및 운영부서
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer font-medium select-none">
                <input
                  type="checkbox"
                  checked={showAcquiredDate}
                  onChange={(e) => setShowAcquiredDate(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="font-bold text-blue-800">취득일자 강조 표시</span>
              </label>
            </div>

            {/* Expected A4 page count */}
            <div className="text-slate-600 font-semibold bg-slate-100 px-2.5 py-1 rounded-lg">
              예상 용지: <strong className="text-blue-700 font-bold">{totalPages}장</strong> (총 {assets.length}개 비품)
            </div>
          </div>

          {/* Formtec 3105 Specification Alert Notice */}
          <div className="px-6 py-2.5 bg-amber-50 border-b border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>폼텍(Formtec) 3105 공식 규격 적용 완료:</strong> 라벨 크기 63.5 × 38.1 mm · 3열 7행(21칸) · 상하 15.15mm, 좌우 7.25mm 여백.
                인쇄 시 <strong>여백: 없음(0)</strong>, <strong>배율: 100%(실제 크기)</strong>, <strong>머리글/바닥글: 해제</strong>를 설정해 주세요.
              </span>
            </div>
            <span className="text-[11px] text-amber-700 shrink-0 hidden md:inline">
              * 일반 A4지에 먼저 시험 인쇄 후 폼텍 라벨지와 겹쳐보시면 안전합니다.
            </span>
          </div>

          {/* Live Preview Area */}
          <div className="flex-1 overflow-y-auto p-6 bg-slate-200 flex justify-center">
            {isLoadingQr ? (
              <div className="py-24 text-center">
                <div className="inline-block w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin mb-3"></div>
                <p className="text-sm font-semibold text-slate-700">QR 라벨을 생성하는 중입니다...</p>
                <p className="text-xs text-slate-500 mt-1">고해상도 QR 이미지와 비품 정보를 조합하고 있습니다.</p>
              </div>
            ) : assets.length === 0 ? (
              <div className="py-24 text-center text-slate-500">
                <p className="text-sm font-semibold">인쇄할 비품이 선택되지 않았습니다.</p>
                <p className="text-xs text-slate-400 mt-1">비품 목록에서 체크박스를 선택하거나 '전체 비품 라벨 인쇄'를 이용해 주세요.</p>
              </div>
            ) : (
              <div className="w-full max-w-[210mm] space-y-8">
                {/* A4 Preview Mockup Sheet */}
                {Array.from({ length: totalPages }).map((_, pageIdx) => {
                  const pageAssets = assets.slice(
                    pageIdx * perPageCount,
                    (pageIdx + 1) * perPageCount
                  );

                  // Fill empty slots on the last page to maintain the exact 3x7 grid positions
                  const emptySlotsCount = perPageCount - pageAssets.length;

                  return (
                    <div
                      key={pageIdx}
                      className="bg-white shadow-xl rounded-lg border border-slate-300 relative mx-auto"
                      style={{
                        width: '210mm',
                        minHeight: '297mm',
                        padding: layout === 'formtec-3105' ? '15.15mm 7.25mm' : '8mm 6mm',
                        boxSizing: 'border-box'
                      }}
                    >
                      {/* Page Indicator Tag */}
                      <div className="absolute top-2 right-4 text-[10px] text-slate-400 font-mono no-print">
                        A4 용지 #{pageIdx + 1} / {totalPages} · {layout === 'formtec-3105' ? '폼텍 3105 규격 (21칸)' : `${perPageCount}칸`}
                      </div>

                      {/* Labels Grid */}
                      {layout === 'formtec-3105' ? (
                        <div
                          className="grid"
                          style={{
                            gridTemplateColumns: 'repeat(3, 63.5mm)',
                            gridTemplateRows: 'repeat(7, 38.1mm)',
                            columnGap: '2.5mm',
                            rowGap: '0mm',
                            width: '195.5mm',
                            height: '266.7mm'
                          }}
                        >
                          {pageAssets.map((asset) => {
                            const qrUrl = qrMap.get(asset.자산코드);

                            return (
                              <div
                                key={asset.자산코드}
                                className={`box-border p-1.5 flex flex-col justify-between bg-white relative transition ${
                                  showBorderLines
                                    ? 'border border-dashed border-slate-300'
                                    : 'border border-transparent'
                                }`}
                                style={{
                                  width: '63.5mm',
                                  height: '38.1mm'
                                }}
                              >
                                {/* 1. Organization Header */}
                                <div className="flex items-center justify-between border-b border-blue-100 pb-0.5">
                                  <span className="text-[10px] font-extrabold text-blue-900 tracking-tight">
                                    반포종합사회복지관
                                  </span>
                                  <span className="text-[8px] font-bold text-slate-400">
                                    비품관리표
                                  </span>
                                </div>

                                {/* 2. Main Content: QR & Details */}
                                <div className="flex items-center gap-1.5 flex-1 min-h-0 pt-0.5">
                                  {/* QR Code */}
                                  <div className="w-[23mm] h-[23mm] shrink-0 bg-white border border-slate-200 rounded p-0.5 flex items-center justify-center">
                                    {qrUrl ? (
                                      <img
                                        src={qrUrl}
                                        alt={asset.자산코드}
                                        className="w-full h-full object-contain"
                                      />
                                    ) : (
                                      <div className="text-[9px] text-slate-400 font-mono">QR</div>
                                    )}
                                  </div>

                                  {/* Asset Info Details */}
                                  <div className="flex-1 min-w-0 flex flex-col justify-between h-full py-0.5">
                                    <div>
                                      {/* Asset Name */}
                                      <h4
                                        className="text-[11px] font-extrabold text-slate-900 leading-tight line-clamp-2"
                                        title={asset.자산명}
                                      >
                                        {asset.자산명}
                                      </h4>

                                      {/* Asset Code */}
                                      <div className="text-[9.5px] font-mono font-bold text-slate-700 tracking-tight mt-0.5">
                                        {asset.자산코드}
                                      </div>
                                    </div>

                                    {/* Prominent Acquired Date & Department */}
                                    <div className="mt-auto space-y-0.5">
                                      {showAcquiredDate && (
                                        <div className="text-[10.5px] font-extrabold text-blue-900 leading-tight bg-blue-50/80 px-1 py-0.5 rounded border border-blue-200/60 truncate">
                                          {asset.취득일자 ? `취득: ${asset.취득일자}` : '취득일: 기록없음'}
                                        </div>
                                      )}
                                      {showLocationDept && (
                                        <div className="text-[8px] text-slate-500 truncate leading-none">
                                          {asset.자산위치} · {asset.운영부서}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}

                          {/* Empty Placeholder Slots to keep positions intact */}
                          {emptySlotsCount > 0 &&
                            Array.from({ length: emptySlotsCount }).map((_, emptyIdx) => (
                              <div
                                key={`empty-${emptyIdx}`}
                                className={`box-border p-1.5 flex items-center justify-center text-[10px] text-slate-300 font-mono ${
                                  showBorderLines ? 'border border-dashed border-slate-200' : ''
                                }`}
                                style={{ width: '63.5mm', height: '38.1mm' }}
                              >
                                [빈 라벨 칸]
                              </div>
                            ))}
                        </div>
                      ) : (
                        /* Fallback 24/14/8 grid preview */
                        <div
                          className={`grid gap-2 h-full ${
                            layout === '24'
                              ? 'grid-cols-3'
                              : layout === '14'
                              ? 'grid-cols-2'
                              : 'grid-cols-2'
                          }`}
                        >
                          {pageAssets.map((asset) => {
                            const qrUrl = qrMap.get(asset.자산코드);
                            return (
                              <div
                                key={asset.자산코드}
                                className={`p-2 rounded flex items-center gap-2.5 bg-white relative transition ${
                                  showBorderLines
                                    ? 'border border-dashed border-slate-300'
                                    : 'border border-transparent'
                                }`}
                                style={{ height: layout === '24' ? '32mm' : layout === '14' ? '36mm' : '62mm' }}
                              >
                                {qrUrl && (
                                  <img
                                    src={qrUrl}
                                    alt={asset.자산코드}
                                    className="w-14 h-14 shrink-0 object-contain rounded border border-slate-200 p-0.5"
                                  />
                                )}
                                <div className="flex-1 min-w-0 flex flex-col justify-between h-full py-0.5">
                                  <div>
                                    <div className="text-[10px] font-extrabold text-blue-900 leading-none">
                                      반포종합사회복지관
                                    </div>
                                    <h4 className="text-xs font-bold text-slate-900 truncate mt-0.5">
                                      {asset.자산명}
                                    </h4>
                                    <div className="text-[10px] font-mono font-bold text-slate-700">
                                      {asset.자산코드}
                                    </div>
                                  </div>
                                  <div>
                                    {showAcquiredDate && (
                                      <div className="text-[10.5px] font-extrabold text-blue-900">
                                        {asset.취득일자 ? `취득: ${asset.취득일자}` : ''}
                                      </div>
                                    )}
                                    {showLocationDept && (
                                      <div className="text-[8.5px] text-slate-500 truncate">
                                        {asset.자산위치} | {asset.운영부서}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex flex-col sm:flex-row items-center justify-between px-6 py-4 border-t border-slate-200 bg-slate-50 rounded-b-2xl gap-3">
            <div className="text-xs text-slate-600 flex items-center gap-2">
              <Info className="w-4 h-4 text-blue-600 shrink-0" />
              <span>
                인쇄 시 <strong>A4 용지</strong>, <strong>여백 없음(또는 최소)</strong>,{' '}
                <strong>배경 그래픽 포함</strong>을 체크하시면 폼텍 규격에 완벽히 정렬됩니다.
              </span>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-xl text-xs font-semibold transition"
              >
                취소
              </button>

              <button
                type="button"
                onClick={handleDownloadAllPngs}
                disabled={downloadingProgress !== null || assets.length === 0}
                className="px-4 py-2.5 bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-xl text-xs font-semibold flex items-center gap-2 transition disabled:opacity-50"
              >
                <Download className="w-4 h-4 text-slate-500" />
                {downloadingProgress !== null
                  ? `PNG 저장 중 (${downloadingProgress}%)`
                  : '개별 PNG 일괄 저장'}
              </button>

              <button
                type="button"
                onClick={handlePrint}
                disabled={isLoadingQr || assets.length === 0}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition shadow-sm disabled:opacity-50"
              >
                <Printer className="w-4 h-4" />
                A4 라벨지 인쇄하기 ({assets.length}개)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Standalone Printable Sheet (Rendered strictly during window.print()) */}
      <div id="printable-qr-sheet" className="hidden-in-screen">
        <div className="print-page-container">
          {layout === 'formtec-3105' ? (
            /* FORMTEC 3105 EXACT PRINT TEMPLATE */
            Array.from({ length: totalPages }).map((_, pageIdx) => {
              const pageAssets = assets.slice(pageIdx * 21, (pageIdx + 1) * 21);
              const emptyCount = 21 - pageAssets.length;

              return (
                <div key={pageIdx} className="formtec-3105-page">
                  <div className="formtec-3105-grid">
                    {pageAssets.map((asset) => {
                      const qrUrl = qrMap.get(asset.자산코드);

                      return (
                        <div
                          key={asset.자산코드}
                          className={`formtec-3105-label ${showBorderLines ? 'has-border' : ''}`}
                        >
                          {/* Top: Organization Header */}
                          <div className="flex items-center justify-between border-b border-slate-200 pb-0.5">
                            <span className="label-org-badge">
                              반포종합사회복지관
                            </span>
                            <span style={{ fontSize: '7pt', color: '#64748b', fontWeight: 600 }}>
                              비품라벨
                            </span>
                          </div>

                          {/* Middle: QR & Details */}
                          <div className="flex items-center gap-1.5 flex-1 min-h-0 pt-0.5">
                            {qrUrl && (
                              <img
                                src={qrUrl}
                                alt={asset.자산코드}
                                className="label-qr-img"
                                style={{ width: '23mm', height: '23mm' }}
                              />
                            )}
                            <div className="flex-1 min-w-0 flex flex-col justify-between h-full py-0.5">
                              <div>
                                <div className="label-asset-name" title={asset.자산명}>
                                  {asset.자산명}
                                </div>
                                <div className="label-asset-code">
                                  {asset.자산코드}
                                </div>
                              </div>

                              <div>
                                {showAcquiredDate && asset.취득일자 && (
                                  <div className="label-asset-date">
                                    취득: {asset.취득일자}
                                  </div>
                                )}
                                {showLocationDept && (
                                  <div className="label-asset-dept">
                                    {asset.자산위치} · {asset.운영부서}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Placeholder slots to ensure remaining labels stay strictly in place */}
                    {emptyCount > 0 &&
                      Array.from({ length: emptyCount }).map((_, eIdx) => (
                        <div
                          key={`empty-print-${eIdx}`}
                          className="formtec-3105-label empty-placeholder"
                        />
                      ))}
                  </div>
                </div>
              );
            })
          ) : (
            /* Fallback 24/14/8 layouts */
            Array.from({ length: totalPages }).map((_, pageIdx) => {
              const pageAssets = assets.slice(pageIdx * perPageCount, (pageIdx + 1) * perPageCount);

              return (
                <div key={pageIdx} className="print-page">
                  <div
                    className={`print-grid ${
                      layout === '24'
                        ? 'grid-24'
                        : layout === '14'
                        ? 'grid-14'
                        : 'grid-8'
                    }`}
                  >
                    {pageAssets.map((asset) => {
                      const qrUrl = qrMap.get(asset.자산코드);

                      return (
                        <div
                          key={asset.자산코드}
                          className={`print-label label-${layout} ${showBorderLines ? 'has-border' : ''}`}
                        >
                          {qrUrl && (
                            <img
                              src={qrUrl}
                              alt={asset.자산코드}
                              className="label-qr-img"
                              style={{
                                width: layout === '24' ? '22mm' : layout === '14' ? '26mm' : '40mm',
                                height: layout === '24' ? '22mm' : layout === '14' ? '26mm' : '40mm'
                              }}
                            />
                          )}
                          <div className="flex-1 min-w-0 flex flex-col justify-between h-full py-0.5 ml-2">
                            <div>
                              <div className="label-org-badge">반포종합사회복지관</div>
                              <div className="label-asset-name">{asset.자산명}</div>
                              <div className="label-asset-code">{asset.자산코드}</div>
                            </div>
                            <div>
                              {showAcquiredDate && asset.취득일자 && (
                                <div className="label-asset-date">취득: {asset.취득일자}</div>
                              )}
                              {showLocationDept && (
                                <div className="label-asset-dept">
                                  {asset.자산위치} | {asset.운영부서}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </>
  );
};
