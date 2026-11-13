import { koreaDate } from '../../shared/koreaDate';
import React, { useState, useMemo } from 'react';
import {
  X,
  History,
  FileSpreadsheet,
  Download,
  Search,
  Calendar,
  Filter,
  ArrowRight,
  RotateCcw,
  Clock,
  Tag,
  CheckCircle2,
  Trash2,
  Building,
  MapPin,
  Sparkles
} from 'lucide-react';
import { AssetEditHistory, AssetChangeType } from '../types';
import { exportAssetEditHistoryExcel } from '../utils/excelUtils';

interface AssetHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  histories: AssetEditHistory[];
  onShowToast?: (msg: string) => void;
}

export const AssetHistoryModal: React.FC<AssetHistoryModalProps> = ({
  isOpen,
  onClose,
  histories = [],
  onShowToast
}) => {
  // Preset calculations
  const todayStr = koreaDate();
  const initialStartDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30); // Default past 30 days
    return koreaDate(d);
  }, []);

  const [startDate, setStartDate] = useState<string>(initialStartDate);
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [selectedType, setSelectedType] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  if (!isOpen) return null;

  // Preset Date Handlers
  const handleSetPreset = (preset: 'today' | '7days' | '30days' | 'thisMonth' | 'thisYear' | 'all') => {
    const today = new Date();
    const todayIso = koreaDate(today);

    if (preset === 'today') {
      setStartDate(todayIso);
      setEndDate(todayIso);
    } else if (preset === '7days') {
      const d = new Date();
      d.setDate(d.getDate() - 7);
      setStartDate(koreaDate(d));
      setEndDate(todayIso);
    } else if (preset === '30days') {
      const d = new Date();
      d.setDate(d.getDate() - 30);
      setStartDate(koreaDate(d));
      setEndDate(todayIso);
    } else if (preset === 'thisMonth') {
      const y = today.getFullYear();
      const m = String(today.getMonth() + 1).padStart(2, '0');
      setStartDate(`${y}-${m}-01`);
      setEndDate(todayIso);
    } else if (preset === 'thisYear') {
      const y = today.getFullYear();
      setStartDate(`${y}-01-01`);
      setEndDate(todayIso);
    } else if (preset === 'all') {
      setStartDate('');
      setEndDate('');
    }
  };

  // Filter histories
  const filteredHistories = histories
    .filter((h) => {
      const itemDate = h.editedDate || (h.editedAt ? h.editedAt.slice(0, 10) : '');

      if (startDate && itemDate < startDate) return false;
      if (endDate && itemDate > endDate) return false;

      if (selectedType !== 'all' && h.changeType !== selectedType) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchCode = (h.assetCode || '').toLowerCase().includes(q);
        const matchName = (h.assetName || '').toLowerCase().includes(q);
        const matchReason = (h.reason || '').toLowerCase().includes(q);
        const matchChanges = (h.changes || []).some(
          (c) =>
            (c.fieldLabel || '').toLowerCase().includes(q) ||
            String(c.beforeValue || '').toLowerCase().includes(q) ||
            String(c.afterValue || '').toLowerCase().includes(q)
        );
        if (!matchCode && !matchName && !matchReason && !matchChanges) return false;
      }

      return true;
    })
    .sort((a, b) => (b.editedAt || '').localeCompare(a.editedAt || ''));

  // Metrics for current filtered view
  const stats = {
    total: filteredHistories.length,
    edit: filteredHistories.filter((h) => h.changeType === '수정').length,
    move: filteredHistories.filter((h) => h.changeType === '이동').length,
    disposal: filteredHistories.filter((h) => h.changeType === '폐기').length,
    recovery: filteredHistories.filter((h) => h.changeType === '복구').length,
    audit: filteredHistories.filter((h) => h.changeType === '재물조사').length,
    create: filteredHistories.filter((h) => h.changeType === '신규등록').length
  };

  // Export to Excel
  const handleExport = () => {
    if (filteredHistories.length === 0) {
      alert('다운로드할 수정 이력 데이터가 없습니다.');
      return;
    }

    exportAssetEditHistoryExcel(filteredHistories, startDate, endDate);
    if (onShowToast) {
      onShowToast(`수정 이력 ${filteredHistories.length}건이 엑셀로 다운로드되었습니다.`);
    }
  };

  const getBadgeStyle = (type: AssetChangeType) => {
    switch (type) {
      case '수정':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case '이동':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case '폐기':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case '복구':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case '재물조사':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case '신규등록':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl h-[90vh] max-h-[850px] border border-slate-200 flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-modal-title"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-xs">
              <History className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="history-modal-title" className="text-base sm:text-lg font-bold text-slate-900">
                  자산 수정 이력 관리
                </h2>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                  총 {histories.length}건 누적
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                지정 기간 내 변경된 비품 정보 및 수정 전·후 대조 내역 조회 / 엑셀 다운로드
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Controls Bar */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-white space-y-3">
          {/* Top Row: Date range & Preset Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Date Pickers */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                조회 기간:
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 outline-hidden"
                />
                <span className="text-slate-400 font-bold">~</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-800 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 outline-hidden"
                />
              </div>

              {/* Quick Preset Buttons */}
              <div className="flex items-center gap-1 ml-1">
                <button
                  type="button"
                  onClick={() => handleSetPreset('today')}
                  className="px-2 py-1 rounded-md text-[11px] font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 transition"
                >
                  오늘
                </button>
                <button
                  type="button"
                  onClick={() => handleSetPreset('7days')}
                  className="px-2 py-1 rounded-md text-[11px] font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 transition"
                >
                  최근 7일
                </button>
                <button
                  type="button"
                  onClick={() => handleSetPreset('30days')}
                  className="px-2 py-1 rounded-md text-[11px] font-medium bg-indigo-50 text-indigo-700 font-semibold hover:bg-indigo-100 transition"
                >
                  최근 30일
                </button>
                <button
                  type="button"
                  onClick={() => handleSetPreset('thisMonth')}
                  className="px-2 py-1 rounded-md text-[11px] font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 transition"
                >
                  이번 달
                </button>
                <button
                  type="button"
                  onClick={() => handleSetPreset('thisYear')}
                  className="px-2 py-1 rounded-md text-[11px] font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 transition"
                >
                  올해
                </button>
                <button
                  type="button"
                  onClick={() => handleSetPreset('all')}
                  className="px-2 py-1 rounded-md text-[11px] font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 transition"
                >
                  전체
                </button>
              </div>
            </div>

            {/* Export Button */}
            <button
              type="button"
              onClick={handleExport}
              disabled={filteredHistories.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-bold shadow-xs transition"
            >
              <FileSpreadsheet className="w-4 h-4" />
              수정 이력 엑셀 다운로드 ({filteredHistories.length}건)
            </button>
          </div>

          {/* Bottom Row: Search & Type Filter Chips */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
              <span className="text-slate-500 font-medium mr-1 flex items-center gap-1">
                <Filter className="w-3 h-3" /> 구분:
              </span>
              {[
                { key: 'all', label: '전체' },
                { key: '수정', label: `정보수정 (${stats.edit})` },
                { key: '이동', label: `위치이동 (${stats.move})` },
                { key: '폐기', label: `폐기 (${stats.disposal})` },
                { key: '복구', label: `복구 (${stats.recovery})` },
                { key: '재물조사', label: `재물조사 (${stats.audit})` },
                { key: '신규등록', label: `신규등록 (${stats.create})` }
              ].map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setSelectedType(chip.key)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                    selectedType === chip.key
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {/* Keyword Search Input */}
            <div className="relative min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="자산코드, 자산명, 변경내역 검색..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 outline-hidden"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 text-xs"
                >
                  ×
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Modal Body / History List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50/50 space-y-3">
          {filteredHistories.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-12 text-center text-slate-400">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center mb-3">
                <History className="w-7 h-7 text-slate-400" />
              </div>
              <h4 className="text-sm font-bold text-slate-700">조회된 수정 이력이 없습니다</h4>
              <p className="text-xs text-slate-500 mt-1 max-w-sm">
                지정한 기간({startDate || '처음'} ~ {endDate || '현재'}) 또는 검색 조건에 부합하는 자산 변경 내역이 없습니다.
              </p>
              <button
                type="button"
                onClick={() => handleSetPreset('all')}
                className="mt-4 px-3 py-1.5 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition"
              >
                전체 기간으로 조회
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredHistories.map((item) => {
                let formattedTime = item.editedAt;
                try {
                  const d = new Date(item.editedAt);
                  if (!isNaN(d.getTime())) {
                    const y = d.getFullYear();
                    const m = String(d.getMonth() + 1).padStart(2, '0');
                    const day = String(d.getDate()).padStart(2, '0');
                    const hh = String(d.getHours()).padStart(2, '0');
                    const mm = String(d.getMinutes()).padStart(2, '0');
                    const ss = String(d.getSeconds()).padStart(2, '0');
                    formattedTime = `${y}-${m}-${day} ${hh}:${mm}:${ss}`;
                  }
                } catch (_) {}

                return (
                  <div
                    key={item.id}
                    className="p-4 bg-white rounded-xl border border-slate-200/90 shadow-2xs hover:shadow-xs transition space-y-2.5"
                  >
                    {/* Header line */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-xs font-bold border ${getBadgeStyle(
                            item.changeType
                          )}`}
                        >
                          {item.changeType}
                        </span>
                        <span className="font-mono text-xs font-bold text-blue-600">{item.assetCode}</span>
                        <span className="text-xs font-bold text-slate-900">{item.assetName}</span>
                        {item.category && (
                          <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            {item.category}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span className="font-mono">{formattedTime}</span>
                        <span className="text-slate-300">|</span>
                        <span>작업자: <strong>{item.editor || '관리자'}</strong></span>
                      </div>
                    </div>

                    {/* Changes Before vs After */}
                    <div className="space-y-1.5">
                      {item.changes && item.changes.length > 0 ? (
                        item.changes.map((change, cIdx) => (
                          <div
                            key={cIdx}
                            className="flex flex-wrap items-center text-xs bg-slate-50 px-3 py-2 rounded-lg border border-slate-200/60"
                          >
                            <span className="font-semibold text-slate-700 min-w-[90px] flex items-center gap-1">
                              <Tag className="w-3 h-3 text-slate-400" />
                              {change.fieldLabel || change.fieldName}
                            </span>
                            <div className="flex items-center gap-2 flex-1 flex-wrap">
                              <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-800 line-through text-[11px] font-mono border border-rose-200/50">
                                {change.beforeValue !== undefined &&
                                change.beforeValue !== null &&
                                change.beforeValue !== ''
                                  ? String(change.beforeValue)
                                  : '(없음)'}
                              </span>
                              <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-bold text-[11px] font-mono border border-emerald-200/50">
                                {change.afterValue !== undefined &&
                                change.afterValue !== null &&
                                change.afterValue !== ''
                                  ? String(change.afterValue)
                                  : '(공백)'}
                              </span>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="text-xs text-slate-500 italic px-2">세부 항목 변경 정보 없음</div>
                      )}
                    </div>

                    {/* Reason / Memo if available */}
                    {item.reason && (
                      <div className="text-xs text-slate-600 bg-amber-50/60 p-2 rounded-lg border border-amber-200/60 flex items-start gap-1.5">
                        <strong className="text-amber-800 shrink-0">사유:</strong>
                        <span>{item.reason}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-slate-200 bg-slate-50/90">
          <div className="text-xs text-slate-500">
            조회 기간: <strong className="text-slate-800">{startDate || '전체'} ~ {endDate || '전체'}</strong> (총{' '}
            <strong className="text-indigo-600">{filteredHistories.length}건</strong> 표시 중)
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              disabled={filteredHistories.length === 0}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition"
            >
              <FileSpreadsheet className="w-4 h-4" />
              엑셀 다운로드
            </button>
            <button
              type="button"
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
