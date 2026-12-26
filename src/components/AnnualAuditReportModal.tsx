import React, { useState, useMemo } from 'react';
import {
  X,
  FileText,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Wrench,
  RotateCcw,
  Download,
  Building,
  MapPin,
  ClipboardList,
  Check,
  FileSpreadsheet
} from 'lucide-react';
import { Asset, AuditRecord, AuditSession } from '../types';

interface AnnualAuditReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  assets?: Asset[];
  auditRecords?: AuditRecord[];
  activeSession: AuditSession | null;
  onOpenFixedAssetExport: () => void;
  onExportDisposedExcel?: () => void;
}

export const AnnualAuditReportModal: React.FC<AnnualAuditReportModalProps> = ({
  isOpen,
  onClose,
  assets = [],
  auditRecords = [],
  activeSession,
  onOpenFixedAssetExport,
  onExportDisposedExcel
}) => {
  const [activeTab, setActiveTab] = useState<'summary' | 'mismatch' | 'repair' | 'disposal' | 'notes'>('summary');

  // KPI Calculations
  const metrics = useMemo(() => {
    const safeAssets = assets || [];
    const total = safeAssets.length;
    let audited = 0;
    let uninspected = 0;
    let normal = 0;
    let mismatch = 0;
    let repair = 0;
    let disposalNeeded = 0;
    let newlyDiscovered = 0;

    assets.forEach((a) => {
      if (a.최근재물조사일) audited++;
      else uninspected++;

      if (a.최근재물조사결과 === '정상') normal++;
      if (a.최근재물조사결과 === '위치불일치') mismatch++;
      if (a.최근재물조사결과 === '수리필요' || a.자산상태 === '수리필요') repair++;
      if (a.자산상태 === '폐기' || a.최근재물조사결과 === '미확인') disposalNeeded++;
      if (a.isNewlyDiscovered) newlyDiscovered++;
    });

    const completionRate = total ? Math.round((audited / total) * 100) : 0;

    return {
      total,
      audited,
      uninspected,
      normal,
      mismatch,
      repair,
      disposalNeeded,
      newlyDiscovered,
      completionRate
    };
  }, [assets]);

  // Breakdown by location/room
  const locationBreakdown = useMemo(() => {
    const map = new Map<string, { total: number; audited: number; uninspected: number }>();
    (assets || []).forEach((a) => {
      const loc = a.자산위치 || '미지정';
      if (!map.has(loc)) {
        map.set(loc, { total: 0, audited: 0, uninspected: 0 });
      }
      const data = map.get(loc)!;
      data.total++;
      if (a.최근재물조사일) data.audited++;
      else data.uninspected++;
    });

    return Array.from(map.entries())
      .map(([loc, stat]) => ({
        location: loc,
        ...stat,
        rate: stat.total ? Math.round((stat.audited / stat.total) * 100) : 0
      }))
      .sort((a, b) => b.total - a.total);
  }, [assets]);

  // Special Follow-up lists
  const mismatchList = useMemo(() => {
    return (assets || []).filter((a) => a.최근재물조사결과 === '위치불일치');
  }, [assets]);

  const repairList = useMemo(() => {
    return (assets || []).filter((a) => a.최근재물조사결과 === '수리필요' || a.자산상태 === '수리필요');
  }, [assets]);

  const disposalList = useMemo(() => {
    return (assets || []).filter((a) => a.자산상태 === '폐기' || a.최근재물조사결과 === '미확인');
  }, [assets]);

  const notesList = useMemo(() => {
    return (auditRecords || []).filter((r) => r.memo && r.memo.trim().length > 0);
  }, [auditRecords]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50 rounded-t-2xl no-print">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-xs">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                사회복지관 연간 비품 재물조사 결과 보고서
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeSession ? activeSession.name : '2026년도 정기 비품 실사'} · 실사 결과 및 후속 조치 현황
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 transition"
            >
              <Printer className="w-3.5 h-3.5" />
              인쇄
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 px-6 pt-2 bg-white gap-2 overflow-x-auto no-scrollbar text-xs font-bold no-print">
          <button
            onClick={() => setActiveTab('summary')}
            className={`pb-2.5 px-3 border-b-2 transition ${
              activeTab === 'summary'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            종합 실사 현황
          </button>
          <button
            onClick={() => setActiveTab('mismatch')}
            className={`pb-2.5 px-3 border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'mismatch'
                ? 'border-amber-600 text-amber-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>위치 불일치 ({mismatchList.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('repair')}
            className={`pb-2.5 px-3 border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'repair'
                ? 'border-rose-600 text-rose-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>수리·점검 필요 ({repairList.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('disposal')}
            className={`pb-2.5 px-3 border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'disposal'
                ? 'border-purple-600 text-purple-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>폐기·분실 확인 ({disposalList.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('notes')}
            className={`pb-2.5 px-3 border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'notes'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>실사 특이사항 ({notesList.length})</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {activeTab === 'summary' && (
            <div className="space-y-6">
              {/* 8-Card Key Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                  <span className="text-[11px] font-semibold text-slate-500">전체 비품 수</span>
                  <p className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{metrics.total}건</p>
                </div>
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl">
                  <span className="text-[11px] font-semibold text-emerald-700">실사 완료</span>
                  <p className="text-xl font-bold text-emerald-800 mt-1 tabular-nums">
                    {metrics.audited}건 ({metrics.completionRate}%)
                  </p>
                </div>
                <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl">
                  <span className="text-[11px] font-semibold text-amber-700">미실사 비품</span>
                  <p className="text-xl font-bold text-amber-800 mt-1 tabular-nums">{metrics.uninspected}건</p>
                </div>
                <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl">
                  <span className="text-[11px] font-semibold text-blue-700">정상 판정</span>
                  <p className="text-xl font-bold text-blue-800 mt-1 tabular-nums">{metrics.normal}건</p>
                </div>
                <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl">
                  <span className="text-[11px] font-semibold text-amber-700">위치 변경 (불일치)</span>
                  <p className="text-xl font-bold text-amber-800 mt-1 tabular-nums">{metrics.mismatch}건</p>
                </div>
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl">
                  <span className="text-[11px] font-semibold text-rose-700">수리·점검 필요</span>
                  <p className="text-xl font-bold text-rose-800 mt-1 tabular-nums">{metrics.repair}건</p>
                </div>
                <div className="p-3.5 bg-purple-50 border border-purple-200 rounded-xl">
                  <span className="text-[11px] font-semibold text-purple-700">폐기/미확인 대상</span>
                  <p className="text-xl font-bold text-purple-800 mt-1 tabular-nums">{metrics.disposalNeeded}건</p>
                </div>
                <div className="p-3.5 bg-teal-50 border border-teal-200 rounded-xl">
                  <span className="text-[11px] font-semibold text-teal-700">실사 중 신규 발견</span>
                  <p className="text-xl font-bold text-teal-800 mt-1 tabular-nums">{metrics.newlyDiscovered}건</p>
                </div>
              </div>

              {/* Progress by Room/Location Matrix */}
              <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                <div className="bg-slate-50 px-4 py-3 border-b font-bold text-slate-800 flex items-center justify-between">
                  <span>층별·공간별 실사 진행 현황 매트릭스</span>
                  <span className="text-[11px] font-normal text-slate-500">
                    {locationBreakdown.length}개 위치 공간
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-slate-100 text-slate-700 border-b">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">비품 위치 (공간명)</th>
                        <th className="py-2.5 px-4 font-semibold text-right">전체 비품</th>
                        <th className="py-2.5 px-4 font-semibold text-right">실사 완료</th>
                        <th className="py-2.5 px-4 font-semibold text-right">미실사</th>
                        <th className="py-2.5 px-4 font-semibold text-center">진행률</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {locationBreakdown.map((row) => (
                        <tr key={row.location} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-medium text-slate-900 flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            {row.location}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums">{row.total}</td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-emerald-700 font-bold">
                            {row.audited}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-amber-700 font-medium">
                            {row.uninspected}
                          </td>
                          <td className="py-2.5 px-4 text-center">
                            <div className="flex items-center gap-2 justify-center">
                              <div className="w-16 h-2 bg-slate-200 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-emerald-500 rounded-full"
                                  style={{ width: `${row.rate}%` }}
                                />
                              </div>
                              <span className="font-mono text-[11px] text-slate-600">{row.rate}%</span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'mismatch' && (
            <div className="space-y-3 text-xs">
              <p className="text-slate-600">
                실사 당시 전산 등록위치와 다른 장소에서 발견된 비품 목록입니다. 비품 이동 처리를 통해 전산 위치를 갱신할 수 있습니다.
              </p>
              {mismatchList.length === 0 ? (
                <div className="p-8 text-center text-slate-400 border rounded-xl">
                  위치 불일치 비품이 없습니다.
                </div>
              ) : (
                <div className="divide-y border rounded-xl">
                  {mismatchList.map((a) => (
                    <div key={a.자산코드} className="p-3 flex items-center justify-between hover:bg-slate-50">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-blue-600 font-bold">{a.자산코드}</span>
                          <span className="font-bold text-slate-900">{a.자산명}</span>
                        </div>
                        <p className="text-slate-500 mt-1">
                          등록위치: <strong className="text-slate-700">{a.자산위치}</strong> ({a.운영부서})
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded bg-amber-100 text-amber-800 font-bold text-[11px]">
                        위치 변경 필요
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'repair' && (
            <div className="space-y-3 text-xs">
              <p className="text-slate-600">
                파손, 노후화 또는 기능 이상으로 AS 수리 및 안전 점검이 필요한 비품 목록입니다.
              </p>
              {repairList.length === 0 ? (
                <div className="p-8 text-center text-slate-400 border rounded-xl">
                  수리 또는 점검이 필요한 비품이 없습니다.
                </div>
              ) : (
                <div className="divide-y border rounded-xl">
                  {repairList.map((a) => (
                    <div key={a.자산코드} className="p-3 flex items-center justify-between hover:bg-slate-50">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-rose-600 font-bold">{a.자산코드}</span>
                          <span className="font-bold text-slate-900">{a.자산명}</span>
                        </div>
                        <p className="text-slate-500 mt-1">
                          위치: {a.자산위치} · 부서: {a.운영부서} · 최근조사: {a.최근재물조사일 || '미조사'}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded bg-rose-100 text-rose-800 font-bold text-[11px]">
                        수리·점검 대상
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'disposal' && (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <p className="text-slate-600">
                  내구연한 만료, 수리 불가 또는 실사 미확인으로 불용/폐기 심의 검토가 필요한 비품 목록입니다.
                </p>
                {onExportDisposedExcel && (
                  <button
                    type="button"
                    onClick={onExportDisposedExcel}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-xs transition"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    폐기 자산 엑셀 다운로드 ({disposalList.length}건)
                  </button>
                )}
              </div>
              {disposalList.length === 0 ? (
                <div className="p-8 text-center text-slate-400 border rounded-xl">
                  폐기 대상 비품이 없습니다.
                </div>
              ) : (
                <div className="divide-y border rounded-xl">
                  {disposalList.map((a) => (
                    <div key={a.자산코드} className="p-3 flex items-center justify-between hover:bg-slate-50">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-purple-600 font-bold">{a.자산코드}</span>
                          <span className="font-bold text-slate-900">{a.자산명}</span>
                        </div>
                        <p className="text-slate-500 mt-1">
                          상태: {a.자산상태} · 위치: {a.자산위치}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded bg-purple-100 text-purple-800 font-bold text-[11px]">
                        불용/폐기 심의 필요
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'notes' && (
            <div className="space-y-3 text-xs">
              <p className="text-slate-600">
                현장 실사 과정에서 조사자가 직접 기록한 특이사항 및 세부 메모 내역입니다.
              </p>
              {notesList.length === 0 ? (
                <div className="p-8 text-center text-slate-400 border rounded-xl">
                  등록된 특이사항 메모가 없습니다.
                </div>
              ) : (
                <div className="divide-y border rounded-xl">
                  {notesList.map((rec) => {
                    const target = assets.find((a) => a.자산코드 === rec.assetCode);
                    return (
                      <div key={rec.id} className="p-3 hover:bg-slate-50">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900">
                            {target ? target.자산명 : rec.assetCode} ({rec.assetCode})
                          </span>
                          <span className="text-slate-400 font-mono text-[11px]">{rec.auditDate}</span>
                        </div>
                        <p className="text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-200 mt-1.5 whitespace-pre-wrap">
                          {rec.memo}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-1">
                          확인 위치: {rec.actualLocation} · 판정: {rec.result}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 bg-slate-50 rounded-b-2xl no-print">
          <span className="text-xs text-slate-500">
            총 <strong className="text-slate-800">{metrics.total}건</strong> 중{' '}
            <strong className="text-emerald-700">{metrics.audited}건 ({metrics.completionRate}%)</strong> 실사 완료
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => {
                onClose();
                onOpenFixedAssetExport();
              }}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition"
            >
              <FileSpreadsheet className="w-4 h-4" />
              고정자산 일괄등록 엑셀 생성
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
            >
              닫기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
