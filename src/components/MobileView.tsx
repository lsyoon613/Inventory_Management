import type { SaveReceipt } from '../services/saveQueue';
import React from 'react';
import {
  Search,
  Plus,
  QrCode,
  MapPin,
  Printer,
  Clock,
  RotateCcw,
  Layers,
  ClipboardCheck,
  FolderKanban,
  FileSpreadsheet,
  Upload,
  Download,
  HelpCircle,
  Monitor,
  CheckCircle2,
  X,
  ChevronRight,
  FileCheck,
  FileText,
  Settings,
  ShieldCheck,
  Trash2
} from 'lucide-react';
import { Asset, AuditRecord, AuditResultType, AuditSession, AdminUser, ManagedCategoryItem } from '../types';
import { MobileTab, MobileBottomNav } from './MobileBottomNav';
import { MobileAssetCard } from './MobileAssetCard';
import { MobileFieldAuditSheet } from './MobileFieldAuditSheet';
import { LocationMapView } from './LocationMapView';

interface MobileViewProps {
  assets: Asset[];
  activeSession: AuditSession | null;
  dashboardStats: {
    total: number;
    normal: number;
    repair: number;
    disposed: number;
    audited: number;
    uninspected: number;
    mismatch: number;
    unconfirmed: number;
  };
  allAuditRecords: AuditRecord[];
  filteredAssets: Asset[];
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  categories: string[];
  selectedCategory: string;
  setSelectedCategory: (c: string) => void;
  selectedStatus: string;
  setSelectedStatus: (s: string) => void;
  selectedAuditResult: string;
  setSelectedAuditResult: (r: string) => void;
  handleResetFilters: () => void;
  viewMode: 'table' | 'map';
  setViewMode: (v: 'table' | 'map') => void;
  mobileTab: MobileTab;
  setMobileTab: (t: MobileTab) => void;
  mobileDirectCode: string | null;
  setMobileDirectCode: (c: string | null) => void;
  mobileAuditFilter: 'uninspected' | 'audited';
  setMobileAuditFilter: (f: 'uninspected' | 'audited') => void;
  onOpenDetail: (asset: Asset) => void;
  onOpenEdit: (asset: Asset) => void;
  onOpenMove: (asset: Asset) => void;
  onOpenDisposal: (asset: Asset) => void;
  onOpenAudit: (asset: Asset) => void;
  onDeleteAsset?: (asset: Asset) => void;
  selectedCodes?: Set<string>;
  onToggleCode?: (code: string) => void;
  onToggleSelectAll?: () => void;
  onBulkDelete?: () => void;
  onAddNew: (prefilledLoc?: string) => void;
  onOpenQrPrint: (assets: Asset[]) => void;
  onLookupAsset: (code: string) => Promise<Asset | null>;
  onSaveAudit: (
    asset: Asset,
    result: AuditResultType,
    actualLocation: string,
    memo: string
  ) => Promise<SaveReceipt>;
  onSwitchToDesktop: () => void;
  onOpenSessionManager: () => void;
  onOpenExcelUpload: () => void;
  onDownloadExcel: () => void;
  onDownloadStandaloneHtml: () => void;
  onToggleSampleData: () => void;
  hasSampleData: boolean;
  onShowUsageGuide: () => void;
  onOpenFixedAssetExport: () => void;
  onOpenAnnualReport: () => void;
  onOpenHistory?: () => void;
  onExportDisposedAssets?: () => void;
  onOpenAdminSettings?: () => void;
  isAdminLoggedIn?: boolean;
  adminUser?: AdminUser | null;
  managedAuditStatuses?: ManagedCategoryItem[];
  onRefreshGoogleSheet?: () => void;
}

export const MobileView: React.FC<MobileViewProps> = ({
  assets = [],
  activeSession,
  dashboardStats,
  allAuditRecords = [],
  filteredAssets = [],
  searchQuery,
  setSearchQuery,
  categories = [],
  selectedCategory,
  setSelectedCategory,
  selectedStatus,
  setSelectedStatus,
  selectedAuditResult,
  setSelectedAuditResult,
  handleResetFilters,
  viewMode,
  setViewMode,
  mobileTab,
  setMobileTab,
  mobileDirectCode,
  setMobileDirectCode,
  mobileAuditFilter,
  setMobileAuditFilter,
  onOpenDetail,
  onOpenEdit,
  onOpenMove,
  onOpenDisposal,
  onOpenAudit,
  onDeleteAsset,
  selectedCodes = new Set(),
  onToggleCode,
  onToggleSelectAll,
  onBulkDelete,
  onAddNew,
  onOpenQrPrint,
  onLookupAsset,
  onSaveAudit,
  onSwitchToDesktop,
  onOpenSessionManager,
  onOpenExcelUpload,
  onDownloadExcel,
  onDownloadStandaloneHtml,
  onToggleSampleData,
  hasSampleData,
  onShowUsageGuide,
  onOpenFixedAssetExport,
  onOpenAnnualReport,
  onOpenHistory,
  onExportDisposedAssets,
  onOpenAdminSettings,
  isAdminLoggedIn = false,
  adminUser = null,
  managedAuditStatuses = [],
  onRefreshGoogleSheet
}) => {
  return (
    <div className="flex-1 flex flex-col bg-slate-50 pb-20 w-full overflow-x-hidden min-h-screen">
      {/* Mobile Top App Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 px-3.5 py-2.5 flex items-center justify-between shadow-2xs">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold text-xs shadow-xs">
            복지
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 leading-tight">사회복지 비품관리</h1>
            <p className="text-[10px] text-slate-500 truncate max-w-[170px]">
              {activeSession ? activeSession.name : '조사 회차를 설정하세요'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {onRefreshGoogleSheet && (
            <button
              type="button"
              onClick={onRefreshGoogleSheet}
              className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition"
              title="구글 시트(?action=getAsset) 최신 대장 불러오기"
            >
              <RotateCcw className="w-3 h-3 text-emerald-600" />
              <span>시트</span>
            </button>
          )}
          {onOpenAdminSettings && (
            <button
              type="button"
              onClick={onOpenAdminSettings}
              className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition ${
                isAdminLoggedIn
                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
              title="관리자 설정"
            >
              {isAdminLoggedIn ? (
                <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
              ) : (
                <Settings className="w-3.5 h-3.5 text-slate-500" />
              )}
              <span>{isAdminLoggedIn ? '관리자' : '설정'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onSwitchToDesktop}
            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition"
            title="PC 대형 모니터 화면으로 전환"
          >
            <Monitor className="w-3 h-3 text-slate-600" />
            PC
          </button>
          <button
            type="button"
            onClick={() => onAddNew()}
            className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 transition shadow-xs"
          >
            <Plus className="w-3 h-3" />
            등록
          </button>
        </div>
      </header>

      {/* Main Tab View */}
      <main className="flex-1 w-full max-w-md mx-auto">
        {/* If Map View is toggled on mobile */}
        {viewMode === 'map' ? (
          <div className="p-3">
            <div className="flex items-center justify-between mb-3 bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
              <span className="text-xs font-bold text-slate-800">위치별 비품 지도 뷰</span>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className="text-xs text-blue-600 font-bold hover:underline"
              >
                ← 목록으로 돌아가기
              </button>
            </div>
            <LocationMapView
              assets={assets}
              onOpenDetail={onOpenDetail}
              onOpenEdit={onOpenEdit}
              onOpenMove={onOpenMove}
              onOpenDisposal={onOpenDisposal}
              onOpenAudit={(a) => {
                setMobileDirectCode(a.자산코드);
                setMobileTab('scan');
                setViewMode('table');
              }}
              onAddNewToLocation={(loc) => onAddNew(loc)}
              onOpenQrPrint={(a) => onOpenQrPrint([a])}
            />
          </div>
        ) : (
          <>
            {/* TAB 1: HOME */}
            {mobileTab === 'home' && (
              <div className="p-3 space-y-3.5 animate-in fade-in duration-150">
                {/* Active Session & Progress Banner */}
                <div className="bg-gradient-to-br from-blue-700 via-blue-800 to-indigo-900 text-white rounded-2xl p-4 shadow-md">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] bg-white/20 text-white font-bold px-2 py-0.5 rounded-full">
                      정기 재물조사 진행중
                    </span>
                    <span className="text-[11px] text-blue-200 font-mono">
                      {activeSession?.startDate} ~ {activeSession?.endDate}
                    </span>
                  </div>
                  <h2 className="text-base font-bold mt-1 leading-snug">
                    {activeSession?.name || '조사 회차를 설정하세요'}
                  </h2>

                  {/* Progress Bar */}
                  <div className="mt-3.5">
                    <div className="flex justify-between text-xs mb-1 font-semibold">
                      <span>실사 진행률</span>
                      <span className="text-blue-200">
                        {dashboardStats.audited} / {dashboardStats.total}건 (
                        {dashboardStats.total
                          ? Math.round((dashboardStats.audited / dashboardStats.total) * 100)
                          : 0}
                        %)
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-blue-950/60 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-400 rounded-full transition-all duration-500"
                        style={{
                          width: `${
                            dashboardStats.total
                              ? Math.min(100, (dashboardStats.audited / dashboardStats.total) * 100)
                              : 0
                          }%`
                        }}
                      />
                    </div>
                  </div>

                  {/* Large Touch CTA: [현장 QR / 바코드 실사 시작] */}
                  <button
                    type="button"
                    onClick={() => setMobileTab('scan')}
                    className="w-full mt-4 py-3 bg-white text-blue-900 hover:bg-blue-50 active:scale-[0.98] rounded-xl font-bold text-sm shadow-md flex items-center justify-center gap-2 transition"
                  >
                    <QrCode className="w-5 h-5 text-blue-700" />
                    현장 QR / 바코드 실사 시작
                  </button>
                </div>

                {/* 4 KPI Grid Cards */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div
                    onClick={() => {
                      handleResetFilters();
                      setMobileTab('assets');
                    }}
                    className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs cursor-pointer active:scale-95 transition"
                  >
                    <span className="text-[11px] text-slate-500 block font-medium">전체 비품</span>
                    <p className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">
                      {dashboardStats.total}건
                    </p>
                  </div>

                  <div
                    onClick={() => {
                      handleResetFilters();
                      setSelectedStatus('사용중(정상)');
                      setMobileTab('assets');
                    }}
                    className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs cursor-pointer active:scale-95 transition"
                  >
                    <span className="text-[11px] text-emerald-600 block font-bold">정상 비품</span>
                    <p className="text-lg font-bold text-emerald-700 mt-0.5 tabular-nums">
                      {dashboardStats.normal}건
                    </p>
                  </div>

                  <div
                    onClick={() => {
                      setMobileAuditFilter('uninspected');
                      setMobileTab('audit');
                    }}
                    className="bg-white p-3 rounded-xl border border-amber-200 bg-amber-50/20 shadow-2xs cursor-pointer active:scale-95 transition"
                  >
                    <span className="text-[11px] text-amber-600 block font-bold">미조사 비품</span>
                    <p className="text-lg font-bold text-amber-700 mt-0.5 tabular-nums">
                      {dashboardStats.uninspected}건
                    </p>
                  </div>

                  <div
                    onClick={() => {
                      handleResetFilters();
                      setSelectedAuditResult('위치불일치');
                      setMobileTab('assets');
                    }}
                    className="bg-white p-3 rounded-xl border border-rose-200 bg-rose-50/20 shadow-2xs cursor-pointer active:scale-95 transition"
                  >
                    <span className="text-[11px] text-rose-600 block font-bold">확인필요 (불일치/수리)</span>
                    <p className="text-lg font-bold text-rose-700 mt-0.5 tabular-nums">
                      {dashboardStats.mismatch + dashboardStats.repair}건
                    </p>
                  </div>
                </div>

                {/* Quick Action Shortcuts */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => onAddNew()}
                    className="p-2.5 bg-white border border-slate-200 rounded-xl text-center shadow-2xs active:bg-slate-50 transition"
                  >
                    <Plus className="w-4 h-4 text-blue-600 mx-auto mb-1" />
                    <span className="text-[11px] font-bold text-slate-700 block">비품 신규 등록</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setViewMode('map')}
                    className="p-2.5 bg-white border border-slate-200 rounded-xl text-center shadow-2xs active:bg-slate-50 transition"
                  >
                    <MapPin className="w-4 h-4 text-emerald-600 mx-auto mb-1" />
                    <span className="text-[11px] font-bold text-slate-700 block">위치별 지도 뷰</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenQrPrint(assets)}
                    className="p-2.5 bg-white border border-slate-200 rounded-xl text-center shadow-2xs active:bg-slate-50 transition"
                  >
                    <Printer className="w-4 h-4 text-slate-700 mx-auto mb-1" />
                    <span className="text-[11px] font-bold text-slate-700 block">A4 라벨 출력</span>
                  </button>
                </div>

                {/* Section 7 & 8 Key Action Banners */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onOpenFixedAssetExport}
                    className="p-3 bg-gradient-to-r from-emerald-600 to-teal-700 text-white rounded-xl text-left shadow-2xs active:scale-[0.98] transition flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <span className="text-[10px] font-bold bg-white/20 px-1.5 py-0.5 rounded">30개 컬럼</span>
                      <FileSpreadsheet className="w-4 h-4 text-emerald-100" />
                    </div>
                    <div>
                      <div className="font-bold text-xs">고정자산 엑셀</div>
                      <div className="text-[10px] text-emerald-100">일괄입력 양식(.xlsx)</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenAnnualReport}
                    className="p-3 bg-gradient-to-r from-blue-700 to-indigo-800 text-white rounded-xl text-left shadow-2xs active:scale-[0.98] transition flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <span className="text-[10px] font-bold bg-white/20 px-1.5 py-0.5 rounded">실사 현황</span>
                      <FileText className="w-4 h-4 text-blue-100" />
                    </div>
                    <div>
                      <div className="font-bold text-xs">연간 실사보고서</div>
                      <div className="text-[10px] text-blue-100">층별·공간별 분석</div>
                    </div>
                  </button>
                </div>

                {/* Recent Field Audit Feed */}
                <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-2xs">
                  <div className="flex items-center justify-between mb-2 pb-2 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-500" />
                      최근 현장 실사 완료 내역
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileAuditFilter('audited');
                        setMobileTab('audit');
                      }}
                      className="text-[11px] font-semibold text-blue-600 hover:underline"
                    >
                      전체보기
                    </button>
                  </div>

                  {allAuditRecords.length === 0 ? (
                    <div className="text-center py-5 text-slate-400 text-xs">
                      아직 진행된 재물조사 내역이 없습니다.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {allAuditRecords.slice(0, 3).map((rec) => {
                        const target = assets.find((a) => a.자산코드 === rec.assetCode);
                        return (
                          <div
                            key={rec.id}
                            onClick={() => {
                              if (target) onOpenDetail(target);
                            }}
                            className="p-2.5 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between text-xs cursor-pointer hover:bg-slate-100 transition"
                          >
                            <div className="truncate mr-2">
                              <span className="font-bold text-slate-900 block truncate">
                                {target ? target.자산명 : rec.assetCode}
                              </span>
                              <span className="text-[10px] text-slate-400 font-mono">
                                {rec.auditDate} · {rec.actualLocation}
                              </span>
                            </div>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                                rec.result === '정상'
                                  ? 'bg-blue-100 text-blue-800'
                                  : rec.result === '수리필요'
                                  ? 'bg-rose-100 text-rose-800'
                                  : rec.result === '위치불일치'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-800'
                              }`}
                            >
                              {rec.result}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: ASSETS LIST (Card View) */}
            {mobileTab === 'assets' && (
              <div className="p-3 space-y-3 animate-in fade-in duration-150">
                {/* Search Bar */}
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="비품명, 자산코드, 위치, 부서 검색..."
                    className="w-full pl-9 pr-8 py-2.5 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 p-0.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Horizontal Category Chips */}
                <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('')}
                    className={`px-3 py-1.5 rounded-full font-bold whitespace-nowrap transition text-xs ${
                      !selectedCategory
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'bg-white text-slate-600 border border-slate-200'
                    }`}
                  >
                    전체 분류
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(selectedCategory === cat ? '' : cat)}
                      className={`px-3 py-1.5 rounded-full font-bold whitespace-nowrap transition text-xs ${
                        selectedCategory === cat
                          ? 'bg-blue-600 text-white shadow-2xs'
                          : 'bg-white text-slate-600 border border-slate-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* Horizontal Status Chips */}
                <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
                  {[
                    { label: '전체 상태', value: '' },
                    { label: '미조사만', value: '미조사', isAudit: true },
                    { label: '사용중(정상)', value: '사용중(정상)' },
                    { label: '수리필요', value: '수리필요' },
                    { label: '위치불일치', value: '위치불일치', isAudit: true },
                    { label: '폐기', value: '폐기' }
                  ].map((chip) => {
                    const isActive = chip.isAudit
                      ? selectedAuditResult === chip.value
                      : selectedStatus === chip.value;
                    return (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => {
                          if (chip.isAudit) {
                            setSelectedAuditResult(selectedAuditResult === chip.value ? '' : chip.value);
                          } else {
                            setSelectedStatus(selectedStatus === chip.value ? '' : chip.value);
                          }
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition ${
                          isActive
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>

                {/* Count and Reset Bar */}
                <div className="flex items-center justify-between text-xs text-slate-500 px-1 pt-1">
                  <span>
                    총 <strong className="text-slate-900 font-bold">{filteredAssets.length}</strong>개 비품
                  </span>
                  {(searchQuery || selectedCategory || selectedStatus || selectedAuditResult) && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="text-blue-600 font-semibold hover:underline flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      필터 초기화
                    </button>
                  )}
                </div>

                {/* Mobile Selection & Batch Action Toolbar */}
                {filteredAssets.length > 0 && (
                  <div className="bg-white p-2.5 rounded-xl border border-slate-200 flex items-center justify-between text-xs shadow-2xs">
                    <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={filteredAssets.length > 0 && selectedCodes.size === filteredAssets.length}
                        onChange={onToggleSelectAll}
                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                      <span>전체 선택</span>
                      {selectedCodes.size > 0 && (
                        <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                          {selectedCodes.size}건
                        </span>
                      )}
                    </label>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {selectedCodes.size > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = assets.filter((a) => selectedCodes.has(a.자산코드));
                            onOpenQrPrint(target);
                          }}
                          className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition shadow-2xs"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          선택 라벨 ({selectedCodes.size})
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenQrPrint(filteredAssets)}
                        className="px-2.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 transition shadow-2xs"
                        title="조회된 비품 전체 QR 라벨 인쇄"
                      >
                        <Printer className="w-3.5 h-3.5 text-blue-600" />
                        전체 라벨
                      </button>

                      <button
                        type="button"
                        disabled={selectedCodes.size === 0}
                        onClick={onBulkDelete}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                          selectedCodes.size > 0
                            ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 active:bg-rose-200'
                            : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed opacity-60'
                        }`}
                        title={selectedCodes.size === 0 ? '삭제할 비품을 선택해 주세요' : '선택한 비품 일괄 삭제'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        선택 삭제
                      </button>
                    </div>
                  </div>
                )}

                {/* Asset Cards List */}
                {filteredAssets.length === 0 ? (
                  <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 text-slate-400">
                    <Layers className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                    <p className="text-xs font-semibold text-slate-600">일치하는 비품이 없습니다.</p>
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="mt-3 px-3 py-1.5 bg-slate-100 text-slate-700 text-xs rounded-lg font-medium"
                    >
                      필터 해제하고 전체 보기
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredAssets.map((asset) => (
                      <MobileAssetCard
                        key={asset.자산코드}
                        asset={asset}
                        isSelected={selectedCodes.has(asset.자산코드)}
                        onToggleSelect={onToggleCode}
                        onAuditDirect={(a) => {
                          setMobileDirectCode(a.자산코드);
                          setMobileTab('scan');
                        }}
                        onViewDetail={onOpenDetail}
                        onOpenEdit={onOpenEdit}
                        onDeleteAsset={onDeleteAsset}
                        onOpenQr={onOpenDetail}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: AUDIT DASHBOARD & LIST */}
            {mobileTab === 'audit' && (
              <div className="p-3 space-y-3.5 animate-in fade-in duration-150">
                {/* Active Session Info */}
                <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                      현재 재물조사 회차
                    </span>
                    <button
                      type="button"
                      onClick={onOpenSessionManager}
                      className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 flex items-center gap-1"
                    >
                      <FolderKanban className="w-3.5 h-3.5" />
                      회차 관리
                    </button>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 mt-1">
                    {activeSession?.name || '조사 회차를 설정하세요'}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    기간: {activeSession?.startDate} ~ {activeSession?.endDate}
                  </p>

                  <div className="grid grid-cols-4 gap-1.5 mt-3 pt-3 border-t border-slate-100 text-center text-xs">
                    <div className="bg-blue-50/70 p-1.5 rounded-lg">
                      <span className="text-[10px] text-blue-700 font-semibold block">정상</span>
                      <strong className="text-sm text-blue-900">{dashboardStats.normal}</strong>
                    </div>
                    <div className="bg-amber-50/70 p-1.5 rounded-lg">
                      <span className="text-[10px] text-amber-700 font-semibold block">미조사</span>
                      <strong className="text-sm text-amber-900">{dashboardStats.uninspected}</strong>
                    </div>
                    <div className="bg-orange-50/70 p-1.5 rounded-lg">
                      <span className="text-[10px] text-orange-700 font-semibold block">위치불일치</span>
                      <strong className="text-sm text-orange-900">{dashboardStats.mismatch}</strong>
                    </div>
                    <div className="bg-rose-50/70 p-1.5 rounded-lg">
                      <span className="text-[10px] text-rose-700 font-semibold block">수리필요</span>
                      <strong className="text-sm text-rose-900">{dashboardStats.repair}</strong>
                    </div>
                  </div>
                </div>

                {/* Filter Segmented Control */}
                <div className="grid grid-cols-2 bg-slate-200/80 p-1 rounded-xl text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setMobileAuditFilter('uninspected')}
                    className={`py-2 rounded-lg transition ${
                      mobileAuditFilter === 'uninspected'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    미조사 비품 ({dashboardStats.uninspected}건)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileAuditFilter('audited')}
                    className={`py-2 rounded-lg transition ${
                      mobileAuditFilter === 'audited'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    실사 완료 ({dashboardStats.audited}건)
                  </button>
                </div>

                {/* List based on selected audit filter */}
                {mobileAuditFilter === 'uninspected' ? (
                  <div className="space-y-2.5">
                    {assets
                      .filter((a) => !a.최근재물조사일)
                      .map((asset) => (
                        <div
                          key={asset.자산코드}
                          className="bg-white p-3.5 rounded-2xl border border-amber-200/80 shadow-2xs space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded">
                              {asset.자산분류}
                            </span>
                            <span className="text-[11px] font-mono text-slate-500 font-semibold">
                              {asset.자산코드}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-slate-900 leading-snug">
                            {asset.자산명}
                          </h4>
                          <div className="flex items-center gap-3 text-xs text-slate-500">
                            <span>
                              위치: <strong className="text-slate-700">{asset.자산위치}</strong>
                            </span>
                            <span>
                              부서: <strong className="text-slate-700">{asset.운영부서}</strong>
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setMobileDirectCode(asset.자산코드);
                              setMobileTab('scan');
                            }}
                            className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold text-xs rounded-xl shadow-xs flex items-center justify-center gap-1.5 transition"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            지금 실사하기 (결과 입력)
                          </button>
                        </div>
                      ))}
                    {dashboardStats.uninspected === 0 && (
                      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 text-center text-emerald-800">
                        <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-600 mb-2" />
                        <h4 className="text-sm font-bold">모든 비품의 재물조사가 완료되었습니다!</h4>
                        <p className="text-xs text-emerald-600 mt-1">
                          완료 탭에서 조사 결과 및 특이사항을 확인하세요.
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {assets
                      .filter((a) => !!a.최근재물조사일)
                      .map((asset) => (
                        <div
                          key={asset.자산코드}
                          onClick={() => onOpenDetail(asset)}
                          className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs space-y-1.5 cursor-pointer hover:border-blue-300 transition"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-mono text-slate-500 font-semibold">
                              {asset.자산코드}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                asset.최근재물조사결과 === '정상'
                                  ? 'bg-blue-100 text-blue-800'
                                  : asset.최근재물조사결과 === '수리필요'
                                  ? 'bg-rose-100 text-rose-800'
                                  : asset.최근재물조사결과 === '위치불일치'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-800'
                              }`}
                            >
                              {asset.최근재물조사결과 || '완료'}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-slate-900 leading-snug">
                            {asset.자산명}
                          </h4>
                          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                            <span>조사일: {asset.최근재물조사일}</span>
                            <span>위치: {asset.자산위치}</span>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: QR SCAN & DIRECT FIELD AUDIT */}
            {mobileTab === 'scan' && (
              <MobileFieldAuditSheet
                activeSession={activeSession}
                onLookupAsset={onLookupAsset}
                onSaveAudit={onSaveAudit}
                onOpenEditAsset={onOpenEdit}
                onOpenNewAssetModal={(code) => onAddNew(code)}
                initialCode={mobileDirectCode}
                onClearInitialCode={() => setMobileDirectCode(null)}
                managedAuditStatuses={managedAuditStatuses}
              />
            )}

            {/* TAB 5: MORE TOOLS */}
            {mobileTab === 'more' && (
              <div className="p-3 space-y-2.5 animate-in fade-in duration-150">
                <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs divide-y divide-slate-100 overflow-hidden text-xs">
                  {/* Admin Settings Button */}
                  {onOpenAdminSettings && (
                    <button
                      type="button"
                      onClick={onOpenAdminSettings}
                      className="w-full p-3.5 flex items-center justify-between bg-amber-50/70 hover:bg-amber-100/70 transition text-left"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-amber-600 flex items-center justify-center text-white shadow-2xs shrink-0">
                          <Settings className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-amber-950 text-xs">관리자 설정 센터</span>
                            {isAdminLoggedIn ? (
                              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.2 rounded-full border border-emerald-300">
                                인증됨
                              </span>
                            ) : (
                              <span className="text-[10px] text-amber-700 bg-amber-100 px-1.5 py-0.2 rounded-full">
                                로그인 필요
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-amber-800 font-normal mt-0.5">
                            자산위치·운영부서·자산상태·재물조사기준 및 정렬 순서 관리
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-amber-600 shrink-0" />
                    </button>
                  )}

                  {/* High-priority Section 7 & 8 Actions */}
                  <button
                    type="button"
                    onClick={onOpenFixedAssetExport}
                    className="w-full p-3.5 flex items-center justify-between bg-emerald-50/50 hover:bg-emerald-100/50 transition text-left"
                  >
                    <div className="flex items-center gap-2.5 font-bold text-emerald-900">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <span>고정자산 일괄등록 엑셀 생성 (.xlsx)</span>
                        <p className="text-[10px] text-emerald-700 font-normal mt-0.5">
                          제공 양식 30개 컬럼 규격 일치 / 단일 시트
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] bg-emerald-200 text-emerald-800 font-bold px-2 py-0.5 rounded-full shrink-0">
                      30컬럼
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenAnnualReport}
                    className="w-full p-3.5 flex items-center justify-between bg-blue-50/50 hover:bg-blue-100/50 transition text-left"
                  >
                    <div className="flex items-center gap-2.5 font-bold text-blue-900">
                      <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                      <div>
                        <span>연간 비품 재물조사 결과 보고서</span>
                        <p className="text-[10px] text-blue-700 font-normal mt-0.5">
                          층별·공간별 실사 진행률 및 불일치·수리 후속조치
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-blue-400 shrink-0" />
                  </button>

                  {onOpenHistory && (
                    <button
                      type="button"
                      onClick={onOpenHistory}
                      className="w-full p-3.5 flex items-center justify-between bg-indigo-50/50 hover:bg-indigo-100/50 transition text-left"
                    >
                      <div className="flex items-center gap-2.5 font-bold text-indigo-950">
                        <Clock className="w-4 h-4 text-indigo-600 shrink-0" />
                        <div>
                          <span>자산 수정 이력 조회 및 엑셀</span>
                          <p className="text-[10px] text-indigo-700 font-normal mt-0.5">
                            기간별 비품 정보 수정 및 변경 전·후 대조 내역
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-indigo-400 shrink-0" />
                    </button>
                  )}

                  {onExportDisposedAssets && (
                    <button
                      type="button"
                      onClick={onExportDisposedAssets}
                      className="w-full p-3.5 flex items-center justify-between bg-rose-50/50 hover:bg-rose-100/50 transition text-left"
                    >
                      <div className="flex items-center gap-2.5 font-bold text-rose-950">
                        <Trash2 className="w-4 h-4 text-rose-600 shrink-0" />
                        <div>
                          <span>폐기 자산 엑셀 다운로드</span>
                          <p className="text-[10px] text-rose-700 font-normal mt-0.5">
                            재물조사 완료 후 폐기 처리된 자산만 별도 다운로드
                          </p>
                        </div>
                      </div>
                      <span className="text-[10px] bg-rose-200 text-rose-800 font-bold px-2 py-0.5 rounded-full shrink-0">
                        {dashboardStats.disposed}건
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setViewMode('map')}
                    className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition text-left"
                  >
                    <div className="flex items-center gap-2.5 font-bold text-slate-800">
                      <MapPin className="w-4 h-4 text-emerald-600" />
                      위치별 지도 뷰 (비품 배치도)
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenQrPrint(assets)}
                    className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition text-left"
                  >
                    <div className="flex items-center gap-2.5 font-bold text-slate-800">
                      <Printer className="w-4 h-4 text-blue-600" />
                      A4 QR 라벨 일괄 출력 및 인쇄
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>

                  <button
                    type="button"
                    onClick={onDownloadExcel}
                    className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition text-left"
                  >
                    <div className="flex items-center gap-2.5 font-bold text-slate-800">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                      13개 표준 항목 엑셀 대장 다운로드
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>

                  <button
                    type="button"
                    onClick={onOpenExcelUpload}
                    className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition text-left"
                  >
                    <div className="flex items-center gap-2.5 font-bold text-slate-800">
                      <Upload className="w-4 h-4 text-purple-600" />
                      전산 엑셀 비품 일괄 업로드
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>

                  <button
                    type="button"
                    onClick={onOpenSessionManager}
                    className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition text-left"
                  >
                    <div className="flex items-center gap-2.5 font-bold text-slate-800">
                      <FolderKanban className="w-4 h-4 text-indigo-600" />
                      재물조사 회차 관리
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>

                  <button
                    type="button"
                    onClick={onDownloadStandaloneHtml}
                    className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition text-left"
                  >
                    <div className="flex items-center gap-2.5 font-bold text-slate-800">
                      <Download className="w-4 h-4 text-teal-600" />
                      단일 실행본 HTML 다운로드 (오프라인용)
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>

                  <button
                    type="button"
                    onClick={onShowUsageGuide}
                    className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition text-left"
                  >
                    <div className="flex items-center gap-2.5 font-bold text-slate-800">
                      <HelpCircle className="w-4 h-4 text-amber-600" />
                      QR코드 5단계 현장 사용 가이드
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>

                  <button
                    type="button"
                    onClick={onToggleSampleData}
                    className="w-full p-3.5 flex items-center justify-between hover:bg-slate-50 transition text-left"
                  >
                    <div className="flex items-center gap-2.5 font-bold text-slate-800">
                      <RotateCcw className="w-4 h-4 text-slate-600" />
                      {hasSampleData ? '샘플 데이터만 삭제하기' : '표준 샘플 데이터 복원하기'}
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>

                  <button
                    type="button"
                    onClick={onSwitchToDesktop}
                    className="w-full p-3.5 flex items-center justify-between bg-blue-50/70 hover:bg-blue-100/70 transition font-bold text-blue-800 text-left"
                  >
                    <div className="flex items-center gap-2.5">
                      <Monitor className="w-4 h-4 text-blue-600" />
                      PC 관리자 전체 화면으로 전환
                    </div>
                    <span className="text-blue-600 font-semibold text-xs">전환 ›</span>
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Fixed Bottom Navigation (5 tabs) */}
      <MobileBottomNav
        currentTab={mobileTab}
        onSelectTab={(tab) => {
          setMobileTab(tab);
          if (viewMode === 'map') setViewMode('table');
        }}
        uninspectedCount={dashboardStats.uninspected}
      />
    </div>
  );
};
