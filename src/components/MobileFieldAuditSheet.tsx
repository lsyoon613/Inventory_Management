import { koreaDate } from '../../shared/koreaDate';
import { loadAuditHistory } from '../services/auditHistory';
import { receiptMessage, isAuditPending, type SaveReceipt } from '../services/saveQueue';
import React, { useState, useEffect, useRef } from 'react';
import { useQrCamera } from '../services/useQrCamera';
import {
  Camera,
  QrCode,
  Search,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Edit,
  Building2,
  MapPin,
  ChevronDown,
  ChevronUp,
  History,
  X,
  Volume2
} from 'lucide-react';
import { Asset, AuditResultType, AuditSession, AuditRecord, ManagedCategoryItem } from '../types';
import { getAuditRecordsByAsset } from '../db/indexedDb';

interface MobileFieldAuditSheetProps {
  activeSession: AuditSession | null;
  onLookupAsset: (code: string) => Promise<Asset | null>;
  onSaveAudit: (
    asset: Asset,
    result: AuditResultType,
    actualLocation: string,
    memo: string
  ) => Promise<SaveReceipt>;
  onOpenEditAsset: (asset: Asset) => void;
  onOpenNewAssetModal?: (prefilledCode: string) => void;
  initialCode?: string | null;
  onClearInitialCode?: () => void;
  managedAuditStatuses?: ManagedCategoryItem[];
}

const QUICK_MEMO_CHIPS = [
  '외관 이상 없음',
  '의자 다리 파손, 수리 필요',
  '등록된 위치는 301호이나 실제로는 302호에 있음',
  '모니터 전원이 켜지지 않음',
  '구성품 일부 누락'
];

export const MobileFieldAuditSheet: React.FC<MobileFieldAuditSheetProps> = ({
  activeSession,
  onLookupAsset,
  onSaveAudit,
  onOpenEditAsset,
  onOpenNewAssetModal,
  initialCode,
  onClearInitialCode,
  managedAuditStatuses = []
}) => {
  const [manualCode, setManualCode] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const availableAuditResults = (managedAuditStatuses && managedAuditStatuses.length > 0)
    ? managedAuditStatuses.filter((s) => s.isActive).map((s) => s.name)
    : ['정상', '위치불일치', '수리필요', '미확인'];

  // Scanned / Target Asset state
  const [currentAsset, setCurrentAsset] = useState<Asset | null>(null);
  const [unfoundCode, setUnfoundCode] = useState<string | null>(null);

  // Form states for audit
  const [auditResult, setAuditResult] = useState<AuditResultType | string>('정상');
  const [actualLocation, setActualLocation] = useState('');
  const [auditMemo, setAuditMemo] = useState('');
  const [pastRecords, setPastRecords] = useState<AuditRecord[]>([]);
  const [historyOffline, setHistoryOffline] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  // Saved confirmation card state
  const [savedData, setSavedData] = useState<{
    completed: boolean;
    receipt: SaveReceipt;
    date: string;
    result: AuditResultType;
    memo: string;
    actualLocation: string;
    assetName: string;
  } | null>(null);

  const lastScannedCodeRef = useRef<string>('');
  const lastScannedTimeRef = useRef<number>(0);

  // Sound beep on scan
  const playBeep = () => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.15);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.15);
    } catch (_) {}
  };

  const handleBarcodeDetected = async (decodedText: string) => {
    const cleanCode = decodedText.trim();
    if (!cleanCode) return;

    const now = Date.now();
    // Debounce 2.5 seconds for duplicate scan
    if (cleanCode === lastScannedCodeRef.current && now - lastScannedTimeRef.current < 2500) {
      return;
    }

    lastScannedCodeRef.current = cleanCode;
    lastScannedTimeRef.current = now;
    playBeep();

    await handleLookup(cleanCode);
  };

  const { scannerStarted, cameraStarting, cameraError, cameraProgress, startCamera, stopCamera } =
    useQrCamera('mobile-qr-reader-region', !currentAsset && !savedData && !unfoundCode && !isProcessing && !initialCode, handleBarcodeDetected);

  const handleLookup = async (code: string) => {
    setIsProcessing(true);
    setUnfoundCode(null);
    setSavedData(null);
    setSaveError('');

    try {
      const found = await onLookupAsset(code);
      if (found) {
        setCurrentAsset(found);
        setAuditResult((found.최근재물조사결과 && found.최근재물조사결과 !== '미조사') ? found.최근재물조사결과 : '정상');
        setActualLocation(found.자산위치);
        setAuditMemo('');
        // Load past records
        const history = await loadAuditHistory(found.자산코드);
        setPastRecords(history.records.filter(r => r.sessionId === activeSession?.id));
        setHistoryOffline(history.offline);
        // Pause camera while reviewing asset
        stopCamera();
      } else {
        setCurrentAsset(null);
        setUnfoundCode(code);
      }
    } catch (err: any) {
      setSaveError(`자산 조회 실패: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  useEffect(() => {
    if (initialCode) {
      void handleLookup(initialCode);
      onClearInitialCode?.();
    }
  }, [initialCode]);

  // Handle Complete Audit
  const handleCompleteAudit = async () => {
    if (isProcessing || isSaving) return;
    setSaveError('');
    if (!currentAsset) { setSaveError('비품을 먼저 조회해 주세요.'); return; }
    if (!activeSession) { setSaveError('조사 회차가 없습니다. 재물조사 회차 관리에서 회차를 만든 뒤 다시 진행해 주세요.'); return; }

    if (auditResult === '위치불일치' && !actualLocation.trim()) {
      setSaveError('위치불일치 상태의 경우 실제 확인한 위치를 입력해 주세요.');
      return;
    }

    setIsProcessing(true);
    setIsSaving(true);
    try {
      // Korean Standard Time (KST) format
      const today = koreaDate();
      const receipt = await onSaveAudit(currentAsset, auditResult as AuditResultType, actualLocation.trim() || currentAsset.자산위치, auditMemo.trim());

      setSavedData({
        completed: receipt.success,
        receipt,
        date: today,
        result: auditResult as AuditResultType,
        memo: auditMemo.trim() || '입력한 메모 없음',
        actualLocation: actualLocation.trim() || currentAsset.자산위치,
        assetName: currentAsset.자산명
      });
      setCurrentAsset(null);
    } catch (err: any) {
      setSaveError(`재물조사 저장 실패: ${err.message || '원인을 확인하지 못했습니다.'}`);
    } finally {
      setIsProcessing(false);
      setIsSaving(false);
    }
  };

  // Resume camera for next item
  const handleScanNext = () => {
    setSavedData(null);
    setCurrentAsset(null);
    setUnfoundCode(null);
    setManualCode('');
  };

  // Add suggestion chip to memo
  const handleAddChip = (text: string) => {
    setAuditMemo((prev) => {
      if (!prev.trim()) return text;
      if (prev.includes(text)) return prev;
      return `${prev}, ${text}`;
    });
  };

  return (
    <div className="w-full max-w-lg mx-auto pb-24 px-3 sm:px-4 pt-3">
      {/* Session Banner */}
      <div className="bg-slate-900 text-white p-3.5 rounded-xl shadow-xs mb-3.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <QrCode className="w-5 h-5 text-blue-400 shrink-0" />
          <div>
            <h2 className="text-sm font-bold text-white leading-tight">스마트 현장 재물조사</h2>
            <p className="text-[11px] text-slate-300 mt-0.5 truncate max-w-[230px]">
              {activeSession ? activeSession.name : '2026년 정기 비품 재물조사'}
            </p>
          </div>
        </div>
        <span className="text-[10px] bg-blue-500/30 text-blue-300 border border-blue-400/40 px-2 py-0.5 rounded-full font-semibold">
          실시간 연동
        </span>
      </div>

      {/* 1. SAVED CONFIRMATION SCREEN (With prominent [다음 비품 스캔] button) */}
      {savedData && (
        <div className="bg-white border-2 border-emerald-500 rounded-2xl p-5 shadow-md mb-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="flex items-center gap-3 text-emerald-700 mb-3">
            <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">{savedData.receipt.success ? '서버 저장 완료' : '서버 전송 대기'}</h3>
              <p className="text-xs text-emerald-700 font-medium">
                {receiptMessage(savedData.receipt)}
              </p>
            </div>
          </div>

          <div className="bg-emerald-50/60 rounded-xl p-3.5 border border-emerald-200 text-xs space-y-2 mb-4">
            <div className="flex justify-between border-b border-emerald-100 pb-1.5">
              <span className="text-slate-500 font-medium">대상 비품</span>
              <span className="font-bold text-slate-900">{savedData.assetName}</span>
            </div>
            <div className="flex justify-between border-b border-emerald-100 pb-1.5">
              <span className="text-slate-500 font-medium">재물조사 완료 여부</span>
              <span className="font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                {savedData.receipt.success ? '서버 확인됨' : '기기에 임시 보관 — 서버 저장 미확인'}
              </span>
            </div>
            <div className="flex justify-between border-b border-emerald-100 pb-1.5">
              <span className="text-slate-500 font-medium">최근 재물조사일</span>
              <span className="font-semibold text-slate-800">{savedData.date}</span>
            </div>
            <div className="flex justify-between border-b border-emerald-100 pb-1.5">
              <span className="text-slate-500 font-medium">조사 결과</span>
              <span
                className={`font-bold px-2 py-0.5 rounded ${
                  savedData.result === '정상'
                    ? 'bg-blue-100 text-blue-800'
                    : savedData.result === '수리필요'
                    ? 'bg-rose-100 text-rose-800'
                    : savedData.result === '위치불일치'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-slate-100 text-slate-800'
                }`}
              >
                {savedData.result}
              </span>
            </div>
            <div className="flex justify-between border-b border-emerald-100 pb-1.5">
              <span className="text-slate-500 font-medium">확인 위치</span>
              <span className="font-semibold text-slate-800">{savedData.actualLocation}</span>
            </div>
            <div>
              <span className="text-slate-500 font-medium block mb-0.5">입력한 특이사항</span>
              <p className="font-medium text-slate-800 bg-white p-2 rounded border border-emerald-100 whitespace-pre-wrap">
                {savedData.memo}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleScanNext}
            className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl text-sm font-bold shadow-md shadow-blue-500/20 flex items-center justify-center gap-2 transition"
          >
            <Camera className="w-5 h-5" />
            다음 비품 스캔 (연속 조사 진행)
          </button>
        </div>
      )}

      {/* 2. UNREGISTERED ASSET ALERT */}
      {unfoundCode && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-5 text-center mb-4">
          <AlertTriangle className="w-10 h-10 text-amber-600 mx-auto mb-2" />
          <h3 className="text-base font-bold text-amber-900">미등록 자산코드입니다</h3>
          <p className="text-xs text-amber-800 mt-1">
            스캔된 코드 <strong className="font-mono text-slate-900 bg-amber-100 px-1.5 py-0.5 rounded">[{unfoundCode}]</strong> 에 해당하는 비품 정보가 없습니다.
          </p>
          <div className="mt-4 flex flex-col gap-2">
            {onOpenNewAssetModal && (
              <button
                type="button"
                onClick={() => {
                  onOpenNewAssetModal(unfoundCode);
                  setUnfoundCode(null);
                }}
                className="w-full py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl transition shadow-xs"
              >
                이 코드로 신규 비품 등록하기
              </button>
            )}
            <button
              type="button"
              onClick={handleScanNext}
              className="w-full py-2.5 bg-white border border-slate-300 text-slate-700 font-medium text-xs rounded-xl hover:bg-slate-50 transition"
            >
              다시 스캔하기
            </button>
          </div>
        </div>
      )}

      {/* 3. SCANNED ASSET AUDIT SHEET (When asset is loaded) */}
      {currentAsset && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 space-y-4 animate-in fade-in duration-200">
          {/* Asset Identity Card */}
          <div className="border-b border-slate-100 pb-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                {currentAsset.자산분류}
              </span>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                  currentAsset.자산상태 === '폐기'
                    ? 'bg-rose-100 text-rose-800'
                    : currentAsset.자산상태 === '수리필요'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {currentAsset.자산상태}
              </span>
            </div>
            <h3 className="text-base font-bold text-slate-900 leading-snug">
              {currentAsset.자산명}
            </h3>
            <p className="text-xs font-mono text-slate-500 mt-0.5">
              자산코드: <span className="font-semibold text-slate-700">{currentAsset.자산코드}</span>
            </p>
          </div>

          {/* Quick Info Grid */}
          <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-200/60">
            <div className="flex items-start gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
              <div>
                <span className="text-slate-400 text-[10px] block">전산 등록위치</span>
                <span className="font-semibold text-slate-800">{currentAsset.자산위치}</span>
              </div>
            </div>
            <div className="flex items-start gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
              <div>
                <span className="text-slate-400 text-[10px] block">운영부서 / 관리부서</span>
                <span className="font-semibold text-slate-800">
                  {currentAsset.운영부서}
                  {currentAsset.관리부서 && currentAsset.관리부서 !== currentAsset.운영부서 && (
                    <span className="text-slate-400 font-normal"> ({currentAsset.관리부서})</span>
                  )}
                </span>
              </div>
            </div>
            <div className="pt-1 border-t border-slate-200/50">
              <span className="text-slate-400 text-[10px] block">망이음 상세품목</span>
              <span className="font-semibold text-indigo-700 truncate block">
                {currentAsset.상세품목 || currentAsset.품목 || '-'}
                {currentAsset.상세품목코드 && (
                  <span className="ml-1 font-mono text-[10px] text-indigo-900 bg-white px-1 py-0.2 rounded border border-indigo-200">
                    [{currentAsset.상세품목코드}]
                  </span>
                )}
              </span>
            </div>
            <div className="pt-1 border-t border-slate-200/50">
              <span className="text-slate-400 text-[10px] block">잔존가치액 (정액법)</span>
              <span className="font-bold text-blue-700 tabular-nums">
                {currentAsset.잔존가액.toLocaleString()} 원
              </span>
            </div>
            <div className="pt-1 border-t border-slate-200/50">
              <span className="text-slate-400 text-[10px] block">현재수량</span>
              <span className="font-semibold text-slate-800">{currentAsset.현재수량} 개</span>
            </div>
            <div className="pt-1 border-t border-slate-200/50">
              <span className="text-slate-400 text-[10px] block">최근 재물조사일</span>
              <span className="font-semibold text-slate-800">
                {currentAsset.최근재물조사일 || '미조사'}
              </span>
            </div>
          </div>

          {/* Direct Edit Button */}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => onOpenEditAsset(currentAsset)}
              className="text-xs text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 transition"
            >
              <Edit className="w-3.5 h-3.5" />
              비품 정보 직접 수정 (13개 필드)
            </button>
          </div>

          {historyOffline && <p role="status" className="bg-amber-100 p-3 text-sm">서버 조회 실패 — 이 기기에 보관된 이력입니다.</p>}
          {/* Field Audit Inputs */}
          <div className="space-y-3.5 pt-2 border-t border-slate-100">
            {/* 1. Audit Result Selection */}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                현장 재물조사 결과 선택 <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {availableAuditResults.map((res) => {
                  const isSelected = auditResult === res;
                  return (
                    <button
                      key={res}
                      type="button"
                      onClick={() => {
                        setAuditResult(res);
                        if (res === '정상') {
                          setActualLocation(currentAsset.자산위치);
                        }
                      }}
                      className={`h-11 text-xs font-bold rounded-xl border transition-all ${
                        isSelected
                          ? res === '정상'
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                            : res === '위치불일치'
                            ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                            : res === '수리필요'
                            ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                            : 'bg-slate-700 text-white border-slate-700 shadow-xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 active:scale-95'
                      }`}
                    >
                      {res}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Actual Location (Editable) */}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                실제 확인한 위치 {auditResult === '위치불일치' && <span className="text-amber-600 font-bold">(필수)</span>}
              </label>
              <input
                type="text"
                value={actualLocation}
                onChange={(e) => setActualLocation(e.target.value)}
                placeholder="실제 비품이 위치한 방/공간 입력 (예: 3층 프로그램실 2)"
                className={`w-full px-3 py-2.5 text-xs rounded-xl border focus:outline-none focus:ring-2 ${
                  auditResult === '위치불일치'
                    ? 'border-amber-400 bg-amber-50/40 focus:ring-amber-500 text-amber-950 font-medium'
                    : 'border-slate-300 focus:ring-blue-500 bg-white'
                }`}
              />
            </div>

            {/* Smart Prompt when status is mismatch or repair */}
            {(auditResult === '위치불일치' || auditResult === '수리필요') && (
              <div
                className={`p-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 ${
                  auditResult === '수리필요'
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {auditResult === '수리필요'
                    ? '수리 필요 상태입니다. 파손 부위나 결함 내용을 아래 특이사항에 적어주세요.'
                    : '위치불일치 상태입니다. 비품이 발견된 실제 공간 및 이동 사유를 입력해 주세요.'}
                </span>
              </div>
            )}

            {/* 3. Field Memo & Quick Suggestion Chips */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-slate-800">
                  특이사항 및 현장 조사 메모
                </label>
                <span className="text-[10px] text-slate-400">선택 또는 칩 클릭</span>
              </div>

              {/* Multi-line Textarea */}
              <textarea
                rows={3}
                value={auditMemo}
                onChange={(e) => setAuditMemo(e.target.value)}
                placeholder="현장 실사 특이사항을 입력하거나 아래 추천 문구를 눌러 자동 입력하세요."
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              />

              {/* 5 Quick Suggestion Chips */}
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {QUICK_MEMO_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => handleAddChip(chip)}
                    className="text-[11px] bg-slate-100 hover:bg-blue-50 hover:text-blue-700 active:bg-blue-100 text-slate-700 px-2.5 py-1 rounded-full border border-slate-200 transition text-left"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
            </div>

            {/* 4. Past Audit History Accordion */}
            {pastRecords.length > 0 && (
              <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                <button
                  type="button"
                  onClick={() => setShowHistory(!showHistory)}
                  className="w-full px-3 py-2 bg-slate-50 flex items-center justify-between text-slate-700 font-semibold hover:bg-slate-100 transition"
                >
                  <span className="flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-slate-500" />
                    이전 조사 이력 및 특이사항 조회 ({pastRecords.length}건)
                  </span>
                  {showHistory ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showHistory && (
                  <div className="p-2 space-y-2 max-h-40 overflow-y-auto bg-white">
                    {pastRecords.map((r) => (
                      <div key={r.id} className="p-2 bg-slate-50 rounded-lg border border-slate-100 text-[11px]">
                        <div className="flex justify-between font-semibold text-slate-800 mb-0.5">
                          <span>{r.auditDate} ({r.sessionName})</span>
                          <span className="text-blue-600 font-bold">{r.result} {isAuditPending(r.id) ? '(서버 전송 대기)' : ''}</span>
                        </div>
                        <p className="text-slate-600 whitespace-pre-wrap">{r.memo || '특이사항 없음'}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {!activeSession && <p role="status" className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3">조사 회차가 없습니다. 재물조사 회차 관리에서 회차를 먼저 만들어 주세요.</p>}
            {saveError && <p role="alert" className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg p-3">{saveError}</p>}
            {/* Action Buttons: 재물조사 완료 / 취소 */}
            <div className="pt-2 space-y-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCompleteAudit}
                  disabled={isProcessing}
                  className="flex-1 h-12 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-sm font-bold shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 transition disabled:opacity-50"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  {isSaving ? '서버 저장 확인 중…' : isProcessing ? '비품 조회 중…' : '재물조사 완료'}
                </button>
                <button
                  type="button"
                  onClick={handleScanNext}
                  disabled={isSaving}
                  className="px-4 h-12 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition"
                >
                  취소
                </button>
              </div>
              <div className="text-[11px] text-emerald-800 bg-emerald-50 px-2.5 py-1.5 rounded-lg border border-emerald-200 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <span>결과 선택만으로는 저장되지 않습니다. 완료 버튼을 누른 뒤 서버 저장 상태를 확인하세요.</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. CAMERA VIEWFINDER & SEARCH BAR (Default active state when ready to scan) */}
      {!currentAsset && !savedData && !unfoundCode && (
        <div className="space-y-4">
          {/* Camera Viewfinder */}
          <div className="bg-slate-900 rounded-2xl overflow-hidden relative aspect-square max-h-[340px] flex items-center justify-center border-2 border-slate-700 shadow-md">
            <div id="mobile-qr-reader-region" className="w-full h-full" />

            {!scannerStarted && !cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-900/90 text-white gap-3">
                <Camera className="w-12 h-12 text-slate-400" />
                <p role="status" className="text-xs text-slate-300">{cameraStarting ? cameraProgress : '카메라가 아직 켜지지 않았습니다.'}</p>
                <button
                  type="button"
                  onClick={startCamera}
                    disabled={cameraStarting}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition shadow-md"
                >
                  {cameraStarting ? '카메라 연결 중…' : '스마트폰 카메라 켜기'}
                </button>
              </div>
            )}

            {cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center bg-slate-950/95 text-white gap-2.5">
                <AlertTriangle className="w-10 h-10 text-amber-400 shrink-0" />
                <h4 className="text-xs font-bold text-amber-200">카메라 연결 안내</h4>
                <p className="text-[11px] text-slate-300 leading-relaxed px-2">{cameraError}</p>
                <div className="flex gap-2 mt-1">
                  <button
                    type="button"
                    onClick={startCamera}
                    disabled={cameraStarting}
                    className="px-4 py-1.5 bg-slate-700 hover:bg-slate-600 text-xs rounded-lg transition"
                  >
                    {cameraStarting ? '카메라 연결 중…' : '다시 시도'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Quick Camera Toggle */}
          <div className="flex items-center justify-between text-xs px-1 text-slate-500">
            <span>QR코드 및 1D 바코드 자동 인식</span>
            {scannerStarted ? (
              <button
                type="button"
                onClick={stopCamera}
                className="text-[11px] text-slate-600 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-lg"
              >
                카메라 일시 중지
              </button>
            ) : (
              <button
                type="button"
                onClick={startCamera}
                    disabled={cameraStarting}
                className="text-[11px] text-blue-600 bg-blue-50 hover:bg-blue-100 font-semibold px-2.5 py-1 rounded-lg"
              >
                {cameraStarting ? '카메라 연결 중…' : '카메라 다시 켜기'}
              </button>
            )}
          </div>

          {/* Manual Code Input Bar (Essential for camera permission denial or worn tags) */}
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              수동 자산코드 입력 (라벨 훼손 또는 PC 테스트용)
            </label>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (manualCode.trim()) {
                  handleLookup(manualCode.trim());
                }
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="예: WEL-PRG-2024-008"
                className="flex-1 px-3 py-2.5 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
              <button
                type="submit"
                disabled={isProcessing || !manualCode.trim()}
                className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold disabled:opacity-50 transition flex items-center gap-1.5"
              >
                <Search className="w-3.5 h-3.5" />
                조회
              </button>
            </form>

            {/* Quick Test Chips for user verification */}
            <div className="pt-2 border-t border-slate-100">
              <span className="text-[10px] text-slate-400 block mb-1">
                테스트용 빠른 코드 입력 (클릭 시 즉시 조회):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {['WEL-PRG-2024-008', 'WEL-MED-2021-003', 'WEL-FUR-2023-019'].map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleLookup(code)}
                    className="text-[10px] font-mono bg-blue-50 text-blue-700 hover:bg-blue-100 px-2 py-1 rounded-md border border-blue-200 transition"
                  >
                    {code}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
