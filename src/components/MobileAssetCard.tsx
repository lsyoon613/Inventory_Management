import React from 'react';
import { MapPin, Building2, QrCode, ClipboardCheck, Edit, Eye, Trash2 } from 'lucide-react';
import { Asset } from '../types';

interface MobileAssetCardProps {
  asset: Asset;
  onAuditDirect: (asset: Asset) => void;
  onViewDetail: (asset: Asset) => void;
  onOpenQr: (asset: Asset) => void;
  onOpenEdit?: (asset: Asset) => void;
  onDeleteAsset?: (asset: Asset) => void;
  isSelected?: boolean;
  onToggleSelect?: (code: string) => void;
}

export const MobileAssetCard: React.FC<MobileAssetCardProps> = ({
  asset,
  onAuditDirect,
  onViewDetail,
  onOpenQr,
  onOpenEdit,
  onDeleteAsset,
  isSelected = false,
  onToggleSelect
}) => {
  const isAudited = !!asset.최근재물조사일;

  return (
    <div
      className={`bg-white border rounded-2xl p-3.5 shadow-xs transition hover:shadow-sm ${
        isSelected ? 'border-blue-400 bg-blue-50/20' : 'border-slate-200/90'
      }`}
    >
      {/* Top Header: Checkbox, Category, Code, Status */}
      <div className="flex items-center justify-between mb-1.5">
        <div className="flex items-center gap-2 flex-wrap">
          {onToggleSelect && (
            <input
              type="checkbox"
              checked={isSelected}
              onChange={() => onToggleSelect(asset.자산코드)}
              className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
          )}
          <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
            {asset.자산분류}
          </span>
          <span className="text-[11px] font-mono text-slate-500 font-semibold">
            {asset.자산코드}
          </span>
        </div>
        <span
          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
            asset.자산상태 === '폐기'
              ? 'bg-rose-100 text-rose-800'
              : asset.자산상태 === '수리필요'
              ? 'bg-amber-100 text-amber-800'
              : 'bg-emerald-100 text-emerald-800'
          }`}
        >
          {asset.자산상태}
        </span>
      </div>

      {/* Asset Name */}
      <h3
        onClick={() => onViewDetail(asset)}
        className="text-[15px] font-bold text-slate-900 leading-snug cursor-pointer hover:text-blue-600 transition"
      >
        {asset.자산명}
      </h3>

      {/* Location & Department */}
      <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-slate-100 text-xs">
        <div className="flex items-center gap-1 text-slate-600 truncate">
          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate">{asset.자산위치}</span>
        </div>
        <div className="flex items-center gap-1 text-slate-600 truncate">
          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate">{asset.운영부서}</span>
        </div>
      </div>

      {/* Audit Status Pill */}
      <div className="mt-2.5 flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-100 text-xs">
        <span className="text-slate-500 text-[11px]">재물조사 상태:</span>
        {isAudited ? (
          <span
            className={`font-bold text-[11px] px-2 py-0.5 rounded ${
              asset.최근재물조사결과 === '정상'
                ? 'bg-blue-100 text-blue-800'
                : asset.최근재물조사결과 === '수리필요'
                ? 'bg-rose-100 text-rose-800'
                : asset.최근재물조사결과 === '위치불일치'
                ? 'bg-amber-100 text-amber-800'
                : 'bg-slate-100 text-slate-800'
            }`}
          >
            {asset.최근재물조사결과 || '완료'} ({asset.최근재물조사일})
          </span>
        ) : (
          <span className="font-bold text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
            미조사
          </span>
        )}
      </div>

      {/* Touch Action Buttons */}
      <div className="space-y-1.5 mt-3 pt-1">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onAuditDirect(asset)}
            className="h-9 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition shadow-xs"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            현장 실사
          </button>

          <button
            type="button"
            onClick={() => onViewDetail(asset)}
            className="h-9 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-700 font-semibold text-xs rounded-xl flex items-center justify-center gap-1 transition"
          >
            <Eye className="w-3.5 h-3.5 text-slate-600" />
            상세보기
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => (onOpenEdit ? onOpenEdit(asset) : onViewDetail(asset))}
            className="h-9 bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition"
          >
            <Edit className="w-3.5 h-3.5 text-blue-600" />
            수정
          </button>

          {onDeleteAsset ? (
            <button
              type="button"
              onClick={() => onDeleteAsset(asset)}
              className="h-9 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-xs rounded-xl flex items-center justify-center gap-1 transition"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-600" />
              삭제
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={() => onOpenQr(asset)}
            className="h-9 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-700 font-semibold text-xs rounded-xl flex items-center justify-center gap-1 transition"
          >
            <QrCode className="w-3.5 h-3.5 text-slate-600" />
            QR 라벨
          </button>
        </div>
      </div>
    </div>
  );
};
