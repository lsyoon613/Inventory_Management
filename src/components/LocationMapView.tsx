import React, { useState, useMemo } from 'react';
import {
  MapPin,
  Building,
  CheckCircle2,
  AlertTriangle,
  Wrench,
  HelpCircle,
  Eye,
  ArrowRightLeft,
  ClipboardCheck,
  Plus,
  ChevronRight,
  Layers,
  Filter,
  Warehouse,
  Car,
  QrCode,
  Printer
} from 'lucide-react';
import { Asset, AuditResultType } from '../types';

interface LocationMapViewProps {
  assets: Asset[];
  onOpenDetail: (asset: Asset) => void;
  onOpenEdit: (asset: Asset) => void;
  onOpenMove: (asset: Asset) => void;
  onOpenDisposal: (asset: Asset) => void;
  onOpenAudit: (asset: Asset) => void;
  onAddNewToLocation: (location: string) => void;
  onOpenQrPrint?: (asset: Asset) => void;
  onBatchPrintQr?: (assets: Asset[]) => void;
}

interface LocationGroup {
  locationName: string;
  floor: string;
  assets: Asset[];
  totalCount: number;
  totalQuantity: number;
  normalCount: number;
  repairCount: number;
  mismatchCount: number;
  uninspectedCount: number;
  unconfirmedCount: number;
  disposedCount: number;
}

// Floor detection helper
function detectFloor(location: string): string {
  const loc = location.trim();
  if (loc.startsWith('지하') || loc.includes('B1') || loc.includes('B2')) return '지하 1층';
  if (loc.startsWith('1층') || loc.includes('1F')) return '1층';
  if (loc.startsWith('2층') || loc.includes('2F')) return '2층';
  if (loc.startsWith('3층') || loc.includes('3F')) return '3층';
  if (loc.startsWith('4층') || loc.includes('4F')) return '4층';
  if (loc.includes('주차장') || loc.includes('야외') || loc.includes('차량') || loc.includes('옥상')) {
    return '옥외 / 주차장';
  }
  return '기타 구역';
}

const FLOOR_ORDER = ['4층', '3층', '2층', '1층', '지하 1층', '옥외 / 주차장', '기타 구역'];

export const LocationMapView: React.FC<LocationMapViewProps> = ({
  assets = [],
  onOpenDetail,
  onOpenEdit,
  onOpenMove,
  onOpenDisposal,
  onOpenAudit,
  onAddNewToLocation,
  onOpenQrPrint,
  onBatchPrintQr
}) => {
  const [selectedFloor, setSelectedFloor] = useState<string>('전체');
  const [activeLocationName, setActiveLocationName] = useState<string | null>(null);
  const [excludeDisposedForQr, setExcludeDisposedForQr] = useState<boolean>(true); // 기본값: 폐기 자산 제외

  // Group assets by location
  const locationGroups = useMemo(() => {
    const map = new Map<string, Asset[]>();

    (assets || []).forEach((a) => {
      const loc = a.자산위치.trim() || '위치 미지정';
      if (!map.has(loc)) {
        map.set(loc, []);
      }
      map.get(loc)!.push(a);
    });

    const groups: LocationGroup[] = [];

    map.forEach((items, loc) => {
      const floor = detectFloor(loc);
      let normal = 0;
      let repair = 0;
      let mismatch = 0;
      let uninspected = 0;
      let unconfirmed = 0;
      let disposed = 0;
      let totalQty = 0;

      items.forEach((item) => {
        totalQty += item.현재수량;
        if (item.자산상태 === '폐기') disposed++;
        else if (item.자산상태 === '수리필요') repair++;
        else normal++;

        if (!item.최근재물조사일 || item.최근재물조사결과 === '미조사') {
          uninspected++;
        } else if (item.최근재물조사결과 === '위치불일치') {
          mismatch++;
        } else if (item.최근재물조사결과 === '수리필요') {
          // counted in repair
        } else if (item.최근재물조사결과 === '미확인') {
          unconfirmed++;
        }
      });

      groups.push({
        locationName: loc,
        floor,
        assets: items,
        totalCount: items.length,
        totalQuantity: totalQty,
        normalCount: normal,
        repairCount: repair,
        mismatchCount: mismatch,
        uninspectedCount: uninspected,
        unconfirmedCount: unconfirmed,
        disposedCount: disposed
      });
    });

    // Sort by floor order then location name
    groups.sort((a, b) => {
      const fA = FLOOR_ORDER.indexOf(a.floor);
      const fB = FLOOR_ORDER.indexOf(b.floor);
      if (fA !== fB) return fA - fB;
      return a.locationName.localeCompare(b.locationName, 'ko');
    });

    return groups;
  }, [assets]);

  // Extract unique available floors
  const availableFloors = useMemo(() => {
    const set = new Set(locationGroups.map((g) => g.floor));
    return FLOOR_ORDER.filter((f) => set.has(f));
  }, [locationGroups]);

  // Filter groups by active floor tab
  const displayedGroups = useMemo(() => {
    if (selectedFloor === '전체') return locationGroups;
    return locationGroups.filter((g) => g.floor === selectedFloor);
  }, [locationGroups, selectedFloor]);

  // Currently focused location group
  const activeGroup = useMemo(() => {
    if (activeLocationName) {
      return locationGroups.find((g) => g.locationName === activeLocationName) || null;
    }
    return displayedGroups[0] || null;
  }, [locationGroups, activeLocationName, displayedGroups]);

  // Assets to print for the active room based on disposal toggle
  const roomPrintableAssets = useMemo(() => {
    if (!activeGroup) return [];
    if (excludeDisposedForQr) {
      return activeGroup.assets.filter((a) => a.자산상태 !== '폐기' && a.자산상태 !== '폐기예정');
    }
    return activeGroup.assets;
  }, [activeGroup, excludeDisposedForQr]);

  const handlePrintActiveRoomQr = () => {
    if (!activeGroup || roomPrintableAssets.length === 0) return;
    if (onBatchPrintQr) {
      onBatchPrintQr(roomPrintableAssets);
    } else if (onOpenQrPrint && roomPrintableAssets[0]) {
      onOpenQrPrint(roomPrintableAssets[0]);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Floor Bar & Visual Summary */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Building className="w-4 h-4 text-blue-600" />
            사회복지관 층별·위치별 비품 배치 지도 뷰
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            시설 내 실별/구역별 비품 수량 및 재물조사 현황을 한눈에 파악하고 현장 점검할 수 있습니다.
          </p>
        </div>

        {/* Floor Navigation Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          <button
            onClick={() => setSelectedFloor('전체')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap ${
              selectedFloor === '전체'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            전체 구역 ({locationGroups.length}개 위치)
          </button>
          {availableFloors.map((floor) => {
            const countInFloor = locationGroups
              .filter((g) => g.floor === floor)
              .reduce((sum, g) => sum + g.totalCount, 0);
            return (
              <button
                key={floor}
                onClick={() => setSelectedFloor(floor)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition whitespace-nowrap flex items-center gap-1 ${
                  selectedFloor === floor
                    ? 'bg-blue-600 text-white shadow-xs font-semibold'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <span>{floor}</span>
                <span className="text-[10px] opacity-75 tabular-nums">({countInFloor})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Grid: Location Cards (Map Floorplan Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {displayedGroups.map((group) => {
          const isSelected = activeGroup?.locationName === group.locationName;
          const hasIssues = group.repairCount > 0 || group.mismatchCount > 0;

          return (
            <div
              key={group.locationName}
              onClick={() => setActiveLocationName(group.locationName)}
              className={`p-4 rounded-xl border transition cursor-pointer flex flex-col justify-between relative bg-white ${
                isSelected
                  ? 'border-blue-500 ring-2 ring-blue-500/20 shadow-sm'
                  : 'border-slate-200 hover:border-blue-300 hover:shadow-xs'
              }`}
            >
              {/* Header: Floor & Location Name */}
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                  <span className="px-2 py-0.5 bg-slate-100 rounded text-[11px] font-medium text-slate-600">
                    {group.floor}
                  </span>
                  <div className="flex items-center gap-1 text-[11px]">
                    {group.mismatchCount > 0 && (
                      <span className="text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded font-semibold border border-amber-200">
                        위치불일치 {group.mismatchCount}
                      </span>
                    )}
                    {group.repairCount > 0 && (
                      <span className="text-rose-700 bg-rose-50 px-1.5 py-0.2 rounded font-semibold border border-rose-200">
                        수리필요 {group.repairCount}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-start justify-between gap-2 mt-1">
                  <h3 className="text-base font-bold text-slate-900 leading-snug flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-blue-600 shrink-0" />
                    {group.locationName}
                  </h3>
                </div>

                {/* Prominent Asset Count Box */}
                <div className="mt-3 p-3 bg-slate-50 rounded-lg border border-slate-100 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-slate-500 block">배치된 비품 품목</span>
                    <strong className="text-lg font-bold text-slate-900 tabular-nums">
                      {group.totalCount}
                    </strong>
                    <span className="text-xs text-slate-600 ml-1">종</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-slate-500 block">총 비품 수량</span>
                    <strong className="text-lg font-bold text-blue-700 tabular-nums">
                      {group.totalQuantity}
                    </strong>
                    <span className="text-xs text-blue-700 ml-1">개</span>
                  </div>
                </div>

                {/* Audit & Health Breakdown Pills */}
                <div className="grid grid-cols-3 gap-1.5 mt-3 text-center text-[11px]">
                  <div className="bg-emerald-50/70 p-1.5 rounded border border-emerald-100 text-emerald-800">
                    <span className="block text-[10px] text-emerald-600 font-medium">정상</span>
                    <strong className="tabular-nums font-bold">{group.normalCount}</strong>
                  </div>
                  <div className="bg-indigo-50/70 p-1.5 rounded border border-indigo-100 text-indigo-800">
                    <span className="block text-[10px] text-indigo-600 font-medium">미조사</span>
                    <strong className="tabular-nums font-bold">{group.uninspectedCount}</strong>
                  </div>
                  <div className="bg-slate-100 p-1.5 rounded text-slate-700">
                    <span className="block text-[10px] text-slate-500 font-medium">폐기</span>
                    <strong className="tabular-nums font-bold">{group.disposedCount}</strong>
                  </div>
                </div>
              </div>

              {/* Action Link Footer */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium">
                  {isSelected ? '선택됨 · 아래 목록 표시' : '클릭하여 비품 목록 보기'}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    title={`${group.locationName} QR 라벨 일괄 인쇄 (${excludeDisposedForQr ? group.assets.filter((a) => a.자산상태 !== '폐기' && a.자산상태 !== '폐기예정').length : group.assets.length}건)`}
                    onClick={(e) => {
                      e.stopPropagation();
                      const printItems = excludeDisposedForQr
                        ? group.assets.filter((a) => a.자산상태 !== '폐기' && a.자산상태 !== '폐기예정')
                        : group.assets;
                      if (onBatchPrintQr) onBatchPrintQr(printItems);
                      else if (onOpenQrPrint && printItems[0]) onOpenQrPrint(printItems[0]);
                    }}
                    className="p-1.5 hover:bg-blue-50 rounded text-slate-500 hover:text-blue-600 transition flex items-center gap-1 border border-transparent hover:border-blue-200"
                  >
                    <Printer className="w-3.5 h-3.5 text-blue-600" />
                    <span className="text-[11px] font-semibold text-blue-700 hidden sm:inline">QR 인쇄</span>
                  </button>
                  <ChevronRight
                    className={`w-4 h-4 transition ${
                      isSelected ? 'text-blue-600 transform rotate-90' : 'text-slate-400'
                    }`}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Location Focused Asset Detail Drawer / Panel */}
      {activeGroup && (
        <div className="bg-white rounded-xl border border-blue-200 shadow-sm overflow-hidden">
          {/* Header */}
          <div className="px-6 py-4 bg-blue-50/40 border-b border-blue-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-blue-100 text-blue-800">
                  {activeGroup.floor}
                </span>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-blue-600" />
                  {activeGroup.locationName} 비품 목록 (총 {activeGroup.totalCount}종 / {activeGroup.totalQuantity}개)
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                이 위치에 등록된 비품을 직접 확인하고, 폐기 포함/제외 옵션을 선택하여 QR 코드를 일괄 인쇄할 수 있습니다.
              </p>
            </div>

            <div className="flex items-center flex-wrap gap-2.5">
              {/* Disposal Option Checkbox/Toggle */}
              <label className="inline-flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs cursor-pointer shadow-2xs hover:bg-slate-50 transition select-none">
                <input
                  type="checkbox"
                  checked={excludeDisposedForQr}
                  onChange={(e) => setExcludeDisposedForQr(e.target.checked)}
                  className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
                />
                <span className="text-slate-800 font-bold">
                  폐기 자산 제외
                </span>
                <span className="text-[11px] text-slate-500">
                  {excludeDisposedForQr ? '(정상/수리필요만)' : '(폐기 포함)'}
                </span>
              </label>

              {/* QR Batch Print Button for this room */}
              <button
                onClick={handlePrintActiveRoomQr}
                disabled={roomPrintableAssets.length === 0}
                className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition shadow-xs whitespace-nowrap"
                title={`${activeGroup.locationName}에 배치된 ${roomPrintableAssets.length}건의 비품 QR 라벨을 인쇄합니다.`}
              >
                <Printer className="w-3.5 h-3.5 text-blue-300" />
                위치 비품 QR 일괄 인쇄 ({roomPrintableAssets.length}건)
              </button>

              <button
                onClick={() => onAddNewToLocation(activeGroup.locationName)}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition shadow-xs whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                새 비품 등록
              </button>
            </div>
          </div>

          {/* Asset List for this Room */}
          <div className="divide-y divide-slate-100 overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider">
                  <th className="py-2.5 px-4">자산코드</th>
                  <th className="py-2.5 px-4 min-w-[180px]">자산명</th>
                  <th className="py-2.5 px-4">자산분류</th>
                  <th className="py-2.5 px-4 text-center">수량</th>
                  <th className="py-2.5 px-4">운영부서</th>
                  <th className="py-2.5 px-4 text-center">상태</th>
                  <th className="py-2.5 px-4">최근 재물조사일</th>
                  <th className="py-2.5 px-4 text-right">작업</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeGroup.assets.map((asset) => {
                  const isDisposed = asset.자산상태 === '폐기';
                  const isRepair = asset.자산상태 === '수리필요';

                  const badgeClass = isDisposed
                    ? 'bg-rose-100 text-rose-800'
                    : isRepair
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-800';

                  return (
                    <tr key={asset.자산코드} className="hover:bg-slate-50/75 transition">
                      <td className="py-2.5 px-4 font-mono font-medium text-slate-800">
                        {asset.자산코드}
                      </td>
                      <td className="py-2.5 px-4">
                        <button
                          onClick={() => onOpenDetail(asset)}
                          className="font-semibold text-blue-600 hover:underline text-left"
                        >
                          {asset.자산명}
                        </button>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{asset.자산분류}</td>
                      <td className="py-2.5 px-4 text-center tabular-nums font-semibold">
                        {asset.현재수량}개
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">{asset.운영부서}</td>
                      <td className="py-2.5 px-4 text-center">
                        <span className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded ${badgeClass}`}>
                          {asset.자산상태}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 tabular-nums text-slate-600">
                        {asset.최근재물조사일 ? (
                          <div className="flex items-center gap-1">
                            <span>{asset.최근재물조사일}</span>
                            {asset.최근재물조사결과 && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 font-medium">
                                {asset.최근재물조사결과}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">미조사</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => onOpenDetail(asset)}
                            className="px-2 py-1 text-[11px] bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded font-medium"
                          >
                            상세
                          </button>
                          <button
                            onClick={() => onOpenQrPrint?.(asset)}
                            className="px-2 py-1 text-[11px] bg-white border border-blue-200 text-blue-700 hover:bg-blue-50 rounded font-medium flex items-center gap-1"
                            title="QR코드 라벨 인쇄"
                          >
                            <QrCode className="w-3 h-3 text-blue-600" />
                            QR
                          </button>
                          <button
                            onClick={() => onOpenMove(asset)}
                            className="px-2 py-1 text-[11px] bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded font-medium"
                          >
                            이동
                          </button>
                          <button
                            onClick={() => onOpenAudit(asset)}
                            className="px-2.5 py-1 text-[11px] bg-blue-600 text-white hover:bg-blue-700 rounded font-medium shadow-2xs"
                          >
                            재물조사
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
