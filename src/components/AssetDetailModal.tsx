import { loadAuditHistory } from '../services/auditHistory';
import { syncAuditRecordToServer, fetchMoveRecordsFromServer, fetchDisposalRecordsFromServer } from '../services/api';
import { receiptMessage, subscribeSaveStatus, isAuditPending } from '../services/saveQueue';
import React, { useState, useEffect } from 'react';
import {
  X,
  Edit,
  ArrowRightLeft,
  Trash2,
  ClipboardCheck,
  History,
  Calendar,
  MapPin,
  Building2,
  Tag,
  RotateCcw,
  QrCode,
  Printer,
  Download,
  Maximize2
} from 'lucide-react';
import { Asset, AuditRecord, MoveRecord, DisposalRecord, AuditResultType } from '../types';
import { getAuditRecordsByAsset, getMoveRecordsByAsset, getDisposalRecordsByAsset, cacheAuditRecord } from '../db/indexedDb';
import { generateQrDataUrl, downloadSingleQrLabel } from '../utils/qrCodeUtils';

interface AssetDetailModalProps {
  sessionId?: string;
  asset: Asset | null;
  isOpen: boolean;
  onClose: () => void;
  onOpenEdit: (asset: Asset) => void;
  onOpenMove: (asset: Asset) => void;
  onOpenDisposal: (asset: Asset) => void;
  onOpenAudit: (asset: Asset) => void;
  onOpenQrPrint?: (asset: Asset) => void;
  onDeleteAsset?: (asset: Asset) => void;
}

export const AssetDetailModal: React.FC<AssetDetailModalProps> = ({
  asset,
  sessionId,
  isOpen,
  onClose,
  onOpenEdit,
  onOpenMove,
  onOpenDisposal,
  onOpenAudit,
  onOpenQrPrint,
  onDeleteAsset
}) => {
  const [historyNotice, setHistoryNotice] = useState('');
  const [isCorrecting, setIsCorrecting] = useState(false);
  const [activeTab, setActiveTab] = useState<'info' | 'audit' | 'move' | 'disposal'>('info');
  const [auditRecords, setAuditRecords] = useState<AuditRecord[]>([]);
  const [moveRecords, setMoveRecords] = useState<MoveRecord[]>([]);
  const [disposalRecords, setDisposalRecords] = useState<DisposalRecord[]>([]);
  const [editingAuditId, setEditingAuditId] = useState<string | null>(null);
  const [editReason, setEditReason] = useState('');
  const [editResult, setEditResult] = useState<AuditResultType>('정상');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [isEnlargedQrOpen, setIsEnlargedQrOpen] = useState(false);
  const [isDownloadingQr, setIsDownloadingQr] = useState(false);

  useEffect(() => {
    if (asset && isOpen) {
      loadHistories(asset.자산코드);
      generateQrDataUrl(asset.자산코드, { width: 360, margin: 2 })
        .then(setQrDataUrl)
        .catch((err) => console.error('Failed to generate QR code:', err));
    }
  }, [asset, isOpen]);

  const handleDownloadQr = async () => {
    if (!asset) return;
    try {
      setIsDownloadingQr(true);
      await downloadSingleQrLabel(asset);
    } catch (err) {
      console.error(err);
      alert('QR코드 이미지 생성 중 오류가 발생했습니다.');
    } finally {
      setIsDownloadingQr(false);
    }
  };

  const loadHistories = async (code: string) => {
    try {
      const [audits, moves, disposals] = await Promise.all([
        loadAuditHistory(code),
        fetchMoveRecordsFromServer(),
        fetchDisposalRecordsFromServer()
      ]);
      setAuditRecords(sessionId ? audits.records.filter(r => r.sessionId === sessionId) : audits.records);
      setHistoryNotice(audits.offline ? '서버 조회 실패 — 이 기기에 보관된 이력입니다. 최신 기록과 다를 수 있습니다.' : '');
      setMoveRecords(moves.success ? moves.records.filter(r => r.assetCode === code) : await getMoveRecordsByAsset(code));
      setDisposalRecords(disposals.success ? disposals.records.filter(r => r.assetCode === code) : await getDisposalRecordsByAsset(code));
      if (!moves.success || !disposals.success) setHistoryNotice('일부 이력의 서버 조회에 실패했습니다. 기기에 보관된 내용과 다를 수 있습니다.');
    } catch (err) {
      console.error('Failed to load histories:', err);
    }
  };

  const handleSaveAuditCorrection = async (rec: AuditRecord) => {
    if (!editReason.trim()) {
      alert('정정 사유를 입력해 주세요.');
      return;
    }

    const updatedHistory = [...(rec.editHistory || [])];
    updatedHistory.push({
      editedAt: new Date().toISOString(),
      previousResult: rec.result,
      reason: editReason.trim()
    });

    const updatedRecord: AuditRecord = {
      ...rec,
      result: editResult,
      editHistory: updatedHistory
    };

    setIsCorrecting(true);
    try {
      const receipt = await syncAuditRecordToServer(updatedRecord);
      await cacheAuditRecord(updatedRecord).catch(() => {});
      setEditingAuditId(null);
      setEditReason('');
      if (asset) await loadHistories(asset.자산코드);
      setHistoryNotice(receiptMessage(receipt));
    } catch (error: any) { setHistoryNotice(error.message); }
    finally { setIsCorrecting(false); }
  };

  useEffect(() => {
    if (!isOpen || !asset) return;
    return subscribeSaveStatus(() => { loadHistories(asset.자산코드); });
  }, [isOpen, asset?.자산코드]);

  if (!isOpen || !asset) return null;

  const isDisposed = asset.자산상태 === '폐기';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col">
        {historyNotice && <p role="status" className="bg-amber-100 px-4 py-3 text-sm text-amber-950">{historyNotice}</p>}
        {/* Modal Top Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                  {asset.자산분류}
                </span>
                <span className="text-xs font-mono text-slate-500">[{asset.자산코드}]</span>
                {asset.isSample && (
                  <span className="text-[11px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                    샘플데이터
                  </span>
                )}
              </div>
              <h2 className="text-xl font-bold text-slate-900 mt-0.5">{asset.자산명}</h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 px-6 gap-6 text-sm font-medium">
          <button
            onClick={() => setActiveTab('info')}
            className={`py-3 border-b-2 transition-colors ${
              activeTab === 'info'
                ? 'border-blue-600 text-blue-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            기본 정보 (13개 전산항목)
          </button>
          <button
            onClick={() => setActiveTab('audit')}
            className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'audit'
                ? 'border-blue-600 text-blue-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            재물조사 이력
            <span className="text-xs px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {auditRecords.length}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('move')}
            className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'move'
                ? 'border-blue-600 text-blue-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            이동 및 배치 이력
            <span className="text-xs px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {moveRecords.length}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('disposal')}
            className={`py-3 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'disposal'
                ? 'border-blue-600 text-blue-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            폐기·복구 기록
            <span className="text-xs px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {disposalRecords.length}
            </span>
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-6 overflow-y-auto flex-1">
          {activeTab === 'info' && (
            <div className="space-y-6">
              {/* QR Code Auto-Generated Banner Card */}
              <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 text-white p-4 sm:p-5 rounded-2xl shadow-sm flex flex-col md:flex-row items-center justify-between gap-5 border border-slate-700/60">
                <div className="flex items-center gap-4 w-full md:w-auto">
                  <div className="bg-white p-2 rounded-xl shadow-md shrink-0 relative group">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`QR-${asset.자산코드}`}
                        className="w-24 h-24 object-contain rounded cursor-pointer"
                        onClick={() => setIsEnlargedQrOpen(true)}
                        title="클릭하여 크게보기"
                      />
                    ) : (
                      <div className="w-24 h-24 bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                        생성 중...
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsEnlargedQrOpen(true)}
                      className="absolute inset-0 bg-slate-900/50 rounded-xl opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition text-xs font-semibold gap-1"
                    >
                      <Maximize2 className="w-4 h-4" />
                      확대
                    </button>
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-bold tracking-wider text-blue-300 bg-blue-900/70 px-2 py-0.5 rounded border border-blue-400/30 flex items-center gap-1">
                        <QrCode className="w-3 h-3" />
                        자산코드 자동 연동 QR
                      </span>
                      <span className="text-xs text-slate-300 font-mono font-bold">
                        [{asset.자산코드}]
                      </span>
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-white mt-1 leading-snug truncate">
                      {asset.자산명}
                    </h3>
                    <p className="text-xs text-slate-300 mt-0.5">
                      스마트폰 카메라로 스캔하면 즉시 재물조사 화면이 호출되는 고해상도 QR 라벨입니다.
                    </p>
                  </div>
                </div>

                <div className="flex sm:flex-col gap-2 w-full md:w-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsEnlargedQrOpen(true)}
                    className="flex-1 sm:flex-initial px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition border border-white/20"
                  >
                    <Maximize2 className="w-3.5 h-3.5 text-slate-300" />
                    QR코드 보기
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadQr}
                    disabled={isDownloadingQr}
                    className="flex-1 sm:flex-initial px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition border border-white/20"
                  >
                    <Download className="w-3.5 h-3.5 text-blue-300" />
                    {isDownloadingQr ? '생성 중...' : 'QR 다운로드'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenQrPrint?.(asset)}
                    className="flex-1 sm:flex-initial px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-sm"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    QR 라벨 인쇄
                  </button>
                </div>
              </div>

              {/* Financial Highlight Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-slate-50 p-4 rounded-xl border border-blue-100">
                <div>
                  <span className="text-xs text-slate-500 font-medium">자산 취득금액 (취득비용)</span>
                  <p className="text-base font-bold text-slate-900 mt-0.5 tabular-nums">
                    {asset.자산금액.toLocaleString()} 원
                  </p>
                  <span className="text-[10px] text-slate-400">
                    단가 {asset.취득단가 ? `${asset.취득단가.toLocaleString()}원` : '-'} × {asset.취득수량}개
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 font-medium">감가상각충당금</span>
                  <p className="text-base font-bold text-slate-700 mt-0.5 tabular-nums">
                    {asset.감가상각충당금.toLocaleString()} 원
                  </p>
                  <span className="text-[10px] text-blue-600 font-medium">
                    상각방법: {asset.감가상각방법 || '정액법'}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 font-medium">잔존가치액 (잔존가액)</span>
                  <p className="text-base font-bold text-blue-700 mt-0.5 tabular-nums">
                    {asset.잔존가액.toLocaleString()} 원
                  </p>
                  <span className="text-[10px] text-emerald-600 font-medium">
                    내용연수: {asset.내용연수 ? `${asset.내용연수}년` : '미입력'}
                  </span>
                </div>
              </div>

              {/* SECTION 1: 자산기본정보 */}
              <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
                <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                    <h4 className="text-xs font-bold text-slate-800 tracking-tight">자산기본정보</h4>
                    <span className="text-[10px] text-slate-400 font-normal">망이음 연동 및 회계·상각 기준</span>
                  </div>
                  <span className="text-[10px] bg-blue-100 text-blue-800 font-semibold px-2 py-0.5 rounded">
                    감가상각: {asset.감가상각방법 || '정액법'} 고정
                  </span>
                </div>

                <div className="p-4 space-y-4">
                  {/* Photo & Core Identification */}
                  <div className="flex flex-col sm:flex-row gap-4 items-start">
                    {asset.사진 ? (
                      <div className="w-28 h-28 rounded-lg overflow-hidden border border-slate-200 bg-slate-50 shrink-0">
                        <img
                          src={asset.사진}
                          alt={asset.자산명}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="w-28 h-28 rounded-lg border border-dashed border-slate-200 bg-slate-50/60 shrink-0 flex flex-col items-center justify-center text-slate-400 p-2 text-center">
                        <Tag className="w-6 h-6 mb-1 text-slate-300" />
                        <span className="text-[10px]">사진 미등록</span>
                      </div>
                    )}

                    <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                      <div>
                        <span className="text-[10px] text-slate-400 block font-medium">자산코드</span>
                        <strong className="font-mono text-blue-700 text-sm">{asset.자산코드}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block font-medium">자산명</span>
                        <strong className="text-slate-900">{asset.자산명}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block font-medium">자산분류</span>
                        <span className="text-slate-800 font-semibold">{asset.자산분류}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block font-medium">자산상태</span>
                        <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                          asset.자산상태 === '폐기'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}>
                          {asset.자산상태}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block font-medium">상태변경일자</span>
                        <span className="font-mono text-slate-700">{asset.상태변경일자 || '-'}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block font-medium">감가상각방법</span>
                        <span className="text-blue-700 font-bold">{asset.감가상각방법 || '정액법'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Accounting & Acquisition Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">취득일자</span>
                      <strong className="font-mono text-slate-800">{asset.취득일자 || '-'}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">내용연수</span>
                      <strong className="text-slate-800">
                        {asset.내용연수 ? `${asset.내용연수}년 (${asset.내용연수 * 12}개월)` : '-'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">취득구분</span>
                      <span className="text-slate-800 font-medium">{asset.취득구분 || '구입'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">취득사유</span>
                      <span className="text-slate-800">{asset.취득사유 || '사업수행'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">취득단가</span>
                      <strong className="text-slate-800 tabular-nums">
                        {asset.취득단가 ? `${asset.취득단가.toLocaleString()} 원` : '-'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">취득수량 / 현재수량</span>
                      <strong className="text-slate-800 tabular-nums">
                        {asset.취득수량}개 / {asset.현재수량}개
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">자산금액 (취득비용)</span>
                      <strong className="text-slate-900 tabular-nums font-bold">
                        {asset.자산금액.toLocaleString()} 원
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">잔존가치액 (잔존가액)</span>
                      <strong className="text-blue-700 tabular-nums font-bold">
                        {asset.잔존가액.toLocaleString()} 원
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 2: 자산상세정보 */}
              <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
                <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-indigo-600"></span>
                    <h4 className="text-xs font-bold text-slate-800 tracking-tight">자산상세정보</h4>
                    <span className="text-[10px] text-slate-400 font-normal">망이음 자산품목코드 및 실무 운영정보</span>
                  </div>
                  {asset.상세품목코드 && (
                    <span className="text-[10px] font-mono bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded border border-indigo-200 font-bold">
                      코드: {asset.상세품목코드}
                    </span>
                  )}
                </div>

                <div className="p-4 space-y-4 text-xs">
                  {/* Hope Item Codes Cascade Display */}
                  <div className="bg-indigo-50/50 p-3 rounded-lg border border-indigo-100">
                    <span className="text-[10px] font-bold text-indigo-900 block mb-1">
                      희망이음 품목 매핑 정보
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-[10px] text-indigo-600 font-medium block">망이음 대분류품목</span>
                        <div className="font-semibold text-slate-800 mt-0.5">
                          {asset.대분류품목 ? (
                            <>
                              {asset.대분류품목}
                              {asset.대분류코드 && (
                                <span className="ml-1.5 font-mono text-[11px] text-indigo-700 font-bold">
                                  [{asset.대분류코드}]
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-slate-400 font-normal">미지정</span>
                          )}
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] text-indigo-600 font-medium block">망이음 상세품목 (연동코드)</span>
                        <div className="font-semibold text-slate-900 mt-0.5">
                          {asset.상세품목 ? (
                            <>
                              {asset.상세품목}
                              {asset.상세품목코드 && (
                                <span className="ml-1.5 font-mono text-[11px] text-indigo-900 font-bold bg-white px-1.5 py-0.5 rounded border border-indigo-200">
                                  [{asset.상세품목코드}]
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-slate-400 font-normal">미지정</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Location & Organization Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200/70">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">품목 (일반)</span>
                      <strong className="text-slate-800">{asset.품목 || '-'}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">단위</span>
                      <strong className="text-slate-800">{asset.단위 || '대'}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">위치 (보관장소)</span>
                      <strong className="text-slate-800">{asset.자산위치 || asset.위치}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">관리부서 (책임)</span>
                      <strong className="text-slate-800">{asset.관리부서 || asset.운영부서}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">운영부서 (실사용)</span>
                      <strong className="text-slate-800">{asset.운영부서}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">운영담당자 (정)</span>
                      <strong className="text-slate-800">{asset.운영담당자정 || '-'}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">운영담당자 (부)</span>
                      <strong className="text-slate-800">{asset.운영담당자부 || '-'}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">모델명</span>
                      <strong className="text-slate-800">{asset.모델명 || '-'}</strong>
                    </div>
                  </div>

                  {/* Model, Spec & Vendors */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block">모델번호</span>
                      <span className="text-slate-700">{asset.모델번호 || '-'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">규격명</span>
                      <span className="text-slate-700">{asset.규격명 || '-'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">제조번호 (S/N)</span>
                      <span className="font-mono text-slate-700">{asset.제조번호 || '-'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">제조사업체명</span>
                      <span className="text-slate-700">{asset.제조사업체명 || '-'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">구매사업체명</span>
                      <span className="text-slate-700">{asset.구매사업체명 || '-'}</span>
                    </div>
                    {asset.주차위치 && (
                      <div className="col-span-2">
                        <span className="text-[10px] text-blue-600 font-bold block">주차위치 (PKLOT_CD)</span>
                        <span className="text-slate-800 font-medium">{asset.주차위치}</span>
                      </div>
                    )}
                  </div>

                  {/* Usage & Notes */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <p><strong className="text-slate-500 font-medium">용도:</strong> {asset.용도 || '미지정'}</p>
                    {asset.비고 && <p><strong className="text-slate-500 font-medium">비고:</strong> {asset.비고}</p>}
                  </div>
                </div>
              </div>

              {/* Recent Audit Info Box */}
              <div className="bg-blue-50/60 border border-blue-200/80 rounded-xl p-4 flex items-center justify-between">
                <div>
                  <span className="text-xs text-blue-700 font-semibold">최근 재물조사 현황</span>
                  <div className="flex items-center gap-2 mt-1">
                    <p className="text-sm font-bold text-slate-900">
                      {asset.최근재물조사일 ? `최근 조사일: ${asset.최근재물조사일}` : '재물조사 이력 없음'}
                    </p>
                    {asset.최근재물조사결과 && (
                      <span className="text-xs bg-white text-blue-800 border border-blue-200 px-2 py-0.5 rounded font-medium">
                        {asset.최근재물조사결과}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => onOpenAudit(asset)}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium transition"
                >
                  새 재물조사 등록
                </button>
              </div>
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500">
                  서버의 조사 이력을 최신순으로 표시합니다. 전송 대기 기록은 별도로 표시됩니다.
                </p>
                <button
                  onClick={() => onOpenAudit(asset)}
                  className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium transition"
                >
                  + 새 재물조사 기록
                </button>
              </div>

              {auditRecords.length === 0 ? (
                <div className="text-center py-12 text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <ClipboardCheck className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                  <p className="text-sm">등록된 재물조사 이력이 없습니다.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {auditRecords.map((r) => (
                    <div
                      key={r.id}
                      className="p-4 border border-slate-200 rounded-xl hover:border-slate-300 transition bg-white"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 text-xs font-semibold rounded ${
                                r.result === '정상'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : r.result === '수리필요'
                                  ? 'bg-rose-100 text-rose-800'
                                  : r.result === '위치불일치'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {r.result} {isAuditPending(r.id) ? '(서버 전송 대기)' : ''}
                            </span>
                            <span className="text-xs text-slate-500 font-medium">{r.sessionName}</span>
                            <span className="text-xs text-slate-400">·</span>
                            <span className="text-xs font-mono text-slate-600 tabular-nums">
                              조사일자: {r.auditDate}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-4 mt-2 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg">
                            <div>
                              <span className="text-slate-400">당시 전산위치:</span> {r.registeredLocation}
                            </div>
                            <div>
                              <span className="text-slate-400">실제 확인위치:</span>{' '}
                              <strong className="text-slate-800">{r.actualLocation}</strong>
                            </div>
                          </div>

                          {r.memo && (
                            <p className="text-xs text-slate-700 mt-2 bg-slate-50/50 p-2 rounded">
                              <span className="font-semibold text-slate-500">메모:</span> {r.memo}
                            </p>
                          )}

                          {r.editHistory && r.editHistory.length > 0 && (
                            <div className="mt-2 text-[11px] text-amber-700 bg-amber-50 p-2 rounded border border-amber-200">
                              <strong>정정 이력:</strong>{' '}
                              {r.editHistory.map((h, i) => (
                                <span key={i} className="block mt-0.5">
                                  [{h.editedAt.slice(0, 10)}] {h.previousResult} → {r.result} (사유:{' '}
                                  {h.reason})
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div>
                          {editingAuditId === r.id ? (
                            <div className="p-3 bg-slate-50 rounded-lg border border-slate-300 w-64">
                              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                결과 수정
                              </label>
                              <select
                                value={editResult}
                                onChange={(e) => setEditResult(e.target.value as AuditResultType)}
                                className="w-full text-xs p-1.5 border border-slate-300 rounded mb-2"
                              >
                                <option value="정상">정상</option>
                                <option value="위치불일치">위치불일치</option>
                                <option value="수리필요">수리필요</option>
                                <option value="미확인">미확인</option>
                              </select>
                              <input
                                type="text"
                                value={editReason}
                                onChange={(e) => setEditReason(e.target.value)}
                                placeholder="정정 사유 입력"
                                className="w-full text-xs p-1.5 border border-slate-300 rounded mb-2"
                              />
                              <div className="flex gap-1 justify-end">
                                <button
                                  disabled={isCorrecting} onClick={() => handleSaveAuditCorrection(r)}
                                  className="px-2.5 py-1 bg-blue-600 text-white rounded text-xs"
                                >
                                  저장
                                </button>
                                <button
                                  onClick={() => setEditingAuditId(null)}
                                  className="px-2 py-1 bg-slate-200 text-slate-700 rounded text-xs"
                                >
                                  취소
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              onClick={() => {
                                setEditingAuditId(r.id);
                                setEditResult(r.result);
                                setEditReason('');
                              }}
                              className="text-xs text-slate-400 hover:text-blue-600 transition"
                            >
                              정정
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'move' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500">
                  비품의 위치 또는 운영부서가 변경된 과거 이력이 보존됩니다.
                </p>
                <button
                  onClick={() => onOpenMove(asset)}
                  className="px-3 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-medium transition"
                >
                  + 새 이동 처리
                </button>
              </div>

              {moveRecords.length === 0 ? (
                <div className="text-center py-12 text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <ArrowRightLeft className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                  <p className="text-sm">등록된 이동 이력이 없습니다.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {moveRecords.map((m) => (
                    <div key={m.id} className="p-4 border border-slate-200 rounded-xl bg-white">
                      <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                        <span className="font-semibold text-slate-800">이동일자: {m.moveDate}</span>
                        <span className="text-slate-400">기록일시: {m.createdAt.slice(0, 10)}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 p-3 rounded-lg mb-2">
                        <div>
                          <span className="text-slate-400 block mb-0.5">이동 전 위치/부서</span>
                          <span className="font-medium text-slate-700">
                            {m.fromLocation} ({m.fromDepartment})
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block mb-0.5">이동 후 위치/부서</span>
                          <span className="font-bold text-blue-700">
                            {m.toLocation} ({m.toDepartment})
                          </span>
                        </div>
                      </div>
                      <div className="text-xs text-slate-700">
                        <span className="font-medium text-slate-500">사유:</span> {m.reason}
                        {m.remarks && <span className="ml-2 text-slate-500">({m.remarks})</span>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'disposal' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500">
                  자산 폐기 및 실수 복구 이력이 모두 추적됩니다.
                </p>
                {!isDisposed ? (
                  <button
                    onClick={() => onOpenDisposal(asset)}
                    className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-medium transition"
                  >
                    폐기 처리
                  </button>
                ) : (
                  <button
                    onClick={() => onOpenDisposal(asset)}
                    className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-medium transition"
                  >
                    폐기 취소 (정상 복구)
                  </button>
                )}
              </div>

              {disposalRecords.length === 0 ? (
                <div className="text-center py-12 text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <Trash2 className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                  <p className="text-sm">폐기 또는 복구 이력이 없습니다.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {disposalRecords.map((d) => (
                    <div
                      key={d.id}
                      className={`p-4 border rounded-xl ${
                        d.type === 'disposal'
                          ? 'border-rose-200 bg-rose-50/30'
                          : 'border-emerald-200 bg-emerald-50/30'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-2">
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            d.type === 'disposal'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {d.type === 'disposal' ? '폐기 처리' : '복구 처리'}
                        </span>
                        <span className="font-mono text-slate-500 tabular-nums">일자: {d.disposalDate}</span>
                      </div>
                      <p className="text-xs text-slate-800">
                        <span className="font-semibold">사유:</span> {d.reason}
                      </p>
                      {d.remarks && (
                        <p className="text-xs text-slate-600 mt-1">
                          <span className="font-semibold">비고:</span> {d.remarks}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Bottom Actions */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 bg-slate-50 rounded-b-xl">
          <div className="flex gap-2">
            <button
              onClick={() => onOpenEdit(asset)}
              className="px-3.5 py-2 bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <Edit className="w-4 h-4 text-blue-600" />
              자산 정보 수정
            </button>
            <button
              onClick={() => onOpenMove(asset)}
              className="px-3.5 py-2 bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <ArrowRightLeft className="w-4 h-4 text-slate-500" />
              위치·부서 이동
            </button>
            {!isDisposed ? (
              <button
                onClick={() => onOpenDisposal(asset)}
                className="px-3.5 py-2 bg-white border border-amber-300 text-amber-700 hover:bg-amber-50 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition"
                title="비품 상태를 '폐기'로 변경"
              >
                <Trash2 className="w-4 h-4 text-amber-600" />
                폐기
              </button>
            ) : (
              <button
                onClick={() => onOpenDisposal(asset)}
                className="px-3.5 py-2 bg-emerald-50 border border-emerald-300 text-emerald-800 hover:bg-emerald-100 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition"
              >
                <RotateCcw className="w-4 h-4 text-emerald-600" />
                복구
              </button>
            )}
            {onDeleteAsset && (
              <button
                onClick={() => onDeleteAsset(asset)}
                className="px-3.5 py-2 bg-rose-50 border border-rose-300 text-rose-700 hover:bg-rose-100 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition"
                title="해당 비품을 대장에서 영구 삭제"
              >
                <Trash2 className="w-4 h-4 text-rose-600" />
                비품 삭제
              </button>
            )}
            <button
              onClick={() => onOpenQrPrint?.(asset)}
              className="px-3.5 py-2 bg-white border border-blue-300 text-blue-700 hover:bg-blue-50 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <Printer className="w-4 h-4 text-blue-600" />
              QR 라벨 인쇄
            </button>
          </div>
          <button
            onClick={() => onOpenAudit(asset)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition shadow-xs"
          >
            <ClipboardCheck className="w-4 h-4" />
            재물조사 등록
          </button>
        </div>
      </div>

      {/* Enlarged QR Code Modal */}
      {isEnlargedQrOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full text-center shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <span className="text-xs font-bold text-blue-700">QR코드 원본 확대보기</span>
              <button
                onClick={() => setIsEnlargedQrOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 inline-block">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt={asset.자산코드}
                  className="w-56 h-56 mx-auto object-contain"
                />
              )}
            </div>

            <div className="mt-3">
              <div className="font-mono text-base font-bold text-slate-900">{asset.자산코드}</div>
              <div className="text-sm font-semibold text-slate-700 mt-0.5">{asset.자산명}</div>
              <div className="text-xs text-slate-500 mt-1">
                {asset.자산위치} · {asset.운영부서}
              </div>
            </div>

            <div className="mt-5 flex gap-2">
              <button
                onClick={handleDownloadQr}
                className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition"
              >
                <Download className="w-4 h-4" />
                PNG 다운로드
              </button>
              <button
                onClick={() => {
                  setIsEnlargedQrOpen(false);
                  onOpenQrPrint?.(asset);
                }}
                className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition"
              >
                <Printer className="w-4 h-4" />
                라벨 출력
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
