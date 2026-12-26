import { receiptMessage, type SaveReceipt } from '../services/saveQueue';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useQrCamera } from '../services/useQrCamera';
import { Camera, X, CheckCircle, AlertTriangle, Search, Volume2 } from 'lucide-react';
import { Asset, AuditResultType, AuditSession, ManagedCategoryItem } from '../types';

interface ScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeSession: AuditSession | null;
  onLookupAsset: (code: string) => Promise<Asset | null>;
  onSaveAudit: (
    asset: Asset,
    result: AuditResultType,
    actualLocation: string,
    memo: string
  ) => Promise<SaveReceipt>;
  onOpenNewAssetModal?: (prefilledCode: string) => void;
  managedAuditStatuses?: ManagedCategoryItem[];
}

export const ScannerModal: React.FC<ScannerModalProps> = ({
  isOpen,
  onClose,
  activeSession,
  onLookupAsset,
  onSaveAudit,
  onOpenNewAssetModal,
  managedAuditStatuses = []
}) => {
  const [manualCode, setManualCode] = useState('');
  const [scannedAsset, setScannedAsset] = useState<Asset | null>(null);
  const [unfoundCode, setUnfoundCode] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const availableAuditResults = useMemo(() => {
    if (managedAuditStatuses && managedAuditStatuses.length > 0) {
      const active = [...managedAuditStatuses]
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .filter((s) => s.isActive)
        .map((s) => s.name);
      return active.length > 0 ? active : ['정상', '위치불일치', '수리필요', '확인 필요', '미확인', '미조사'];
    }
    return ['정상', '위치불일치', '수리필요', '확인 필요', '미확인', '미조사'];
  }, [managedAuditStatuses]);

  // Audit form state for scanned asset
  const [auditResult, setAuditResult] = useState<string>('정상');
  const [actualLocation, setActualLocation] = useState('');
  const [auditMemo, setAuditMemo] = useState('');
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  const lastScannedCodeRef = useRef<string>('');
  const lastScannedTimeRef = useRef<number>(0);

  // Play audio beep on scan
  const playBeep = () => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, audioCtx.currentTime); // A5 note
      gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.15);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.15);
    } catch (_) {
      // Audio not permitted or supported
    }
  };

  const handleBarcodeDetected = async (decodedText: string) => {
    const cleanCode = decodedText.trim();
    if (!cleanCode) return;

    // Debounce 2.5s for same code
    const now = Date.now();
    if (cleanCode === lastScannedCodeRef.current && now - lastScannedTimeRef.current < 2500) {
      return;
    }

    lastScannedCodeRef.current = cleanCode;
    lastScannedTimeRef.current = now;
    playBeep();

    await processAssetCode(cleanCode);
  };

  const processAssetCode = async (code: string) => {
    setIsProcessing(true);
    setSaveSuccessMsg(null);
    setUnfoundCode(null);

    try {
      const found = await onLookupAsset(code);
      if (found) {
        setScannedAsset(found);
        setAuditResult('정상');
        setActualLocation(found.자산위치);
        setAuditMemo('');
      } else {
        setScannedAsset(null);
        setUnfoundCode(code);
      }
    } catch (e: any) {
      alert(`자산 조회 오류: ${e.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const { scannerStarted, cameraStarting, cameraError, cameraProgress, startCamera, stopCamera } =
    useQrCamera('qr-reader-region', isOpen, handleBarcodeDetected);

  useEffect(() => {
    if (!isOpen) {
      setScannedAsset(null);
      setUnfoundCode(null);
      setSaveSuccessMsg(null);
    }
  }, [isOpen]);

  const handleSaveAudit = async () => {
    if (!scannedAsset) return;

    if (auditResult === '위치불일치' && !actualLocation.trim()) {
      alert('위치불일치 상태의 경우 실제 확인한 위치를 입력해 주세요.');
      return;
    }

    setIsProcessing(true);
    try {
      const receipt = await onSaveAudit(scannedAsset, auditResult as AuditResultType, actualLocation, auditMemo);
      setSaveSuccessMsg(receiptMessage(receipt));
      setTimeout(() => {
        setSaveSuccessMsg(null);
        setScannedAsset(null);
      }, 2000);
    } catch (e: any) {
      alert(`재물조사 저장 실패: ${e.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4 bg-slate-900/70 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[calc(100dvh-1rem)] min-w-0 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="shrink-0 flex items-start justify-between gap-2 px-4 sm:px-6 py-3 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-2">
            <Camera className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">QR / 바코드 현장 재물조사</h2>
            {activeSession && (
              <span className="text-xs bg-blue-50 text-blue-700 px-2.5 py-1 rounded-md font-medium border border-blue-200">
                회차: {activeSession.name}
              </span>
            )}
          </div>
          <button
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-6 flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {/* Left Column: Camera Viewfinder & Manual Input */}
          <div className="flex flex-col gap-4">
            <div className="bg-slate-900 rounded-xl overflow-hidden relative min-h-[300px] flex items-center justify-center border border-slate-700">
              <div id="qr-reader-region" className="w-full h-full" />

              {!scannerStarted && !cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-900/90 text-white gap-3">
                  <Camera className="w-10 h-10 text-slate-400" />
                  <p role="status" className="text-sm">{cameraStarting ? cameraProgress : '카메라가 아직 활성화되지 않았습니다.'}</p>
                  <button
                    onClick={startCamera}
                    disabled={cameraStarting}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition"
                  >
                    {cameraStarting ? '카메라 연결 중…' : '카메라 켜기'}
                  </button>
                </div>
              )}

              {cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-900/95 text-white gap-3">
                  <AlertTriangle className="w-10 h-10 text-amber-400" />
                  <p className="text-xs text-amber-200 leading-relaxed px-4">{cameraError}</p>
                  <button
                    onClick={startCamera}
                    disabled={cameraStarting}
                    className="px-4 py-1.5 bg-slate-700 hover:bg-slate-600 text-xs rounded-md transition"
                  >
                    {cameraStarting ? '카메라 연결 중…' : '다시 시도'}
                  </button>
                </div>
              )}
            </div>

            {/* Camera Controls & Status */}
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>QR코드 및 1D 바코드(Code128 등) 지원</span>
              <div className="flex gap-2">
                {scannerStarted ? (
                  <button
                    onClick={stopCamera}
                    className="px-2.5 py-1 text-slate-600 hover:text-slate-900 bg-slate-100 rounded text-xs"
                  >
                    카메라 중지
                  </button>
                ) : (
                  <button
                    onClick={startCamera}
                    disabled={cameraStarting}
                    className="px-2.5 py-1 text-blue-600 hover:text-blue-700 bg-blue-50 rounded text-xs font-medium"
                  >
                    {cameraStarting ? '카메라 연결 중…' : '카메라 다시 시작'}
                  </button>
                )}
              </div>
            </div>

            {/* Manual Code Input Option (For PC or Damaged Labels) */}
            <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                수동 자산코드 입력 (바코드 손상 또는 카메라 미사용 시)
              </label>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (manualCode.trim()) {
                    processAssetCode(manualCode.trim());
                  }
                }}
                className="flex gap-2"
              >
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    placeholder="예: WEL-MED-2023-001"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isProcessing || !manualCode.trim()}
                  className="px-4 py-2 bg-slate-800 text-white rounded-lg text-sm font-medium hover:bg-slate-700 disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Search className="w-4 h-4" />
                  검색
                </button>
              </form>
            </div>
          </div>

          {/* Right Column: Scan Result & Audit Submission */}
          <div className="flex flex-col">
            {saveSuccessMsg && (
              <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-sm flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>{saveSuccessMsg}</span>
              </div>
            )}

            {unfoundCode && (
              <div className="p-6 bg-amber-50 border border-amber-200 rounded-xl text-center flex flex-col items-center gap-3">
                <AlertTriangle className="w-10 h-10 text-amber-600" />
                <h3 className="text-base font-bold text-amber-900">미등록 자산코드 감지</h3>
                <p className="text-sm text-amber-800">
                  스캔된 코드 <strong className="font-mono text-slate-900">[{unfoundCode}]</strong> 는 등록되어 있지 않습니다.
                </p>
                <div className="flex gap-2 mt-2">
                  <button
                    onClick={() => {
                      if (onOpenNewAssetModal) {
                        onClose();
                        onOpenNewAssetModal(unfoundCode);
                      }
                    }}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-sm font-medium transition"
                  >
                    이 코드로 신규 비품 등록하기
                  </button>
                  <button
                    onClick={() => setUnfoundCode(null)}
                    className="px-3 py-2 bg-white border border-slate-300 text-slate-700 rounded-lg text-sm hover:bg-slate-50 transition"
                  >
                    다시 스캔
                  </button>
                </div>
              </div>
            )}

            {scannedAsset && (
              <div className="flex-1 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
                <div>
                  <div className="flex items-start justify-between border-b border-slate-100 pb-3 mb-4">
                    <div>
                      <span className="text-xs text-blue-600 font-semibold">{scannedAsset.자산분류}</span>
                      <h3 className="text-lg font-bold text-slate-900 leading-tight mt-0.5">
                        {scannedAsset.자산명}
                      </h3>
                      <p className="text-xs font-mono text-slate-500 mt-1">자산코드: {scannedAsset.자산코드}</p>
                    </div>
                    <span className="text-xs px-2.5 py-1 rounded bg-slate-100 font-medium text-slate-700">
                      {scannedAsset.자산상태}
                    </span>
                  </div>

                  {/* Registered Info Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs bg-slate-50 p-3 rounded-lg mb-4 border border-slate-200/70">
                    <div>
                      <span className="text-slate-500 block text-[10px]">전산 등록위치:</span>
                      <p className="font-semibold text-slate-800 mt-0.5">{scannedAsset.자산위치}</p>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px]">운영부서 / 관리부서:</span>
                      <p className="font-semibold text-slate-800 mt-0.5">
                        {scannedAsset.운영부서}
                        {scannedAsset.관리부서 && scannedAsset.관리부서 !== scannedAsset.운영부서 && (
                          <span className="text-slate-400 font-normal"> ({scannedAsset.관리부서})</span>
                        )}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px]">수량 / 자산상태:</span>
                      <p className="font-semibold text-slate-800 mt-0.5 tabular-nums">
                        {scannedAsset.현재수량}개 · {scannedAsset.자산상태}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px]">망이음 상세품목:</span>
                      <p className="font-semibold text-indigo-700 mt-0.5 truncate">
                        {scannedAsset.상세품목 || scannedAsset.품목 || '-'}
                        {scannedAsset.상세품목코드 && (
                          <span className="ml-1 font-mono text-[10px] text-indigo-900 bg-indigo-50 px-1 py-0.2 rounded border border-indigo-200">
                            [{scannedAsset.상세품목코드}]
                          </span>
                        )}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px]">잔존가치액 (정액법):</span>
                      <p className="font-bold text-blue-700 mt-0.5 tabular-nums">
                        {scannedAsset.잔존가액.toLocaleString()} 원
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px]">최근 재물조사:</span>
                      <p className="font-semibold text-slate-800 mt-0.5">
                        {scannedAsset.최근재물조사일 || '조사 이력 없음'}
                      </p>
                    </div>
                  </div>

                  {/* 5-State Selection */}
                  <div className="mb-4">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      현장 재물조사 결과 선택 (필수)
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {availableAuditResults.map((res: string) => {
                        const isSelected = auditResult === res;
                        return (
                          <button
                            key={res}
                            type="button"
                            onClick={() => {
                              setAuditResult(res);
                              if (res === '정상') {
                                setActualLocation(scannedAsset.자산위치);
                              }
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

                  {/* Dynamic inputs based on selected state */}
                  {auditResult === '위치불일치' && (
                    <div className="mb-3">
                      <label className="block text-xs font-semibold text-amber-800 mb-1">
                        실제 확인한 위치 (필수 입력)
                      </label>
                      <input
                        type="text"
                        value={actualLocation}
                        onChange={(e) => setActualLocation(e.target.value)}
                        placeholder="예: 3층 다목적 프로그램실 2"
                        className="w-full px-3 py-2 text-xs border border-amber-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 bg-amber-50/50"
                      />
                    </div>
                  )}

                  {auditResult === '수리필요' && (
                    <div className="mb-3">
                      <label className="block text-xs font-semibold text-rose-800 mb-1">
                        수리 필요 사유 및 파손 상태
                      </label>
                      <input
                        type="text"
                        value={auditMemo}
                        onChange={(e) => setAuditMemo(e.target.value)}
                        placeholder="예: 전원 케이블 피복 손상, AS 부품 신청 요망"
                        className="w-full px-3 py-2 text-xs border border-rose-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500 bg-rose-50/50"
                      />
                    </div>
                  )}

                  {/* General Memo */}
                  {auditResult !== '수리필요' && (
                    <div className="mb-4">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        조사 메모 (선택사항)
                      </label>
                      <input
                        type="text"
                        value={auditMemo}
                        onChange={(e) => setAuditMemo(e.target.value)}
                        placeholder="실사 확인 특이사항 기록"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  )}
                </div>

                {/* Confirm Action Button */}
                <div className="pt-3 border-t border-slate-100 flex flex-col gap-2">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleSaveAudit}
                      disabled={isProcessing}
                      className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition shadow-xs flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle className="w-4 h-4" />
                      재물조사 완료 (확인)
                    </button>
                    <button
                      type="button"
                      onClick={() => setScannedAsset(null)}
                      className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium transition"
                    >
                      취소
                    </button>
                  </div>
                  <div className="text-[11px] text-emerald-700 bg-emerald-50 px-2.5 py-1.5 rounded-md border border-emerald-200 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                    <span>완료 시 구글 스프레드시트(<strong>재물조사결과표</strong>) 시트에 9가지 항목(자산코드, 비품명 포함)이 안전하게 저장됩니다.</span>
                  </div>
                </div>
              </div>
            )}

            {!scannedAsset && !unfoundCode && (
              <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-xl p-8 text-center text-slate-400">
                <Volume2 className="w-10 h-10 mb-2 text-slate-300" />
                <p className="text-sm font-medium text-slate-600">바코드 또는 QR코드를 카메라에 비춰주세요</p>
                <p className="text-xs text-slate-400 mt-1">
                  스캔 즉시 자산 정보가 로드되며 재물조사 결과를 기록할 수 있습니다.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
