import { koreaDate } from '../../shared/koreaDate';
import React, { useState } from 'react';
import { X, ArrowRightLeft } from 'lucide-react';
import { Asset, MoveRecord, ManagedCategoryItem } from '../types';

interface MoveModalProps {
  isOpen: boolean;
  onClose: () => void;
  asset: Asset | null;
  onSaveMove: (record: MoveRecord, updatedAsset: Asset) => Promise<void>;
  managedLocations?: ManagedCategoryItem[];
  managedDepartments?: ManagedCategoryItem[];
}

const DEFAULT_DEPARTMENTS = [
  '총무행정팀',
  '사례관리팀',
  '서비스제공팀',
  '지역조직화팀',
  '재가복지팀',
  '주간보호센터',
  '어린이집/유치원',
  '부설연구소'
];

export const MoveModal: React.FC<MoveModalProps> = ({
  isOpen,
  onClose,
  asset,
  onSaveMove,
  managedLocations = [],
  managedDepartments = []
}) => {
  if (!isOpen || !asset) return null;

  const availableDepts = managedDepartments.length > 0
    ? [...managedDepartments].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).filter((d) => d.isActive).map((d) => d.name)
    : DEFAULT_DEPARTMENTS;

  const availableLocs = managedLocations.length > 0
    ? [...managedLocations].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).filter((l) => l.isActive).map((l) => l.name)
    : [];

  const [toLocation, setToLocation] = useState(asset.자산위치);
  const [toDepartment, setToDepartment] = useState(asset.운영부서);
  const [moveDate, setMoveDate] = useState(koreaDate());
  const [reason, setReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!toLocation.trim()) {
      alert('변경 후 자산위치를 입력해 주세요.');
      return;
    }
    if (!reason.trim()) {
      alert('이동 사유를 입력해 주세요.');
      return;
    }

    setIsSubmitting(true);
    try {
      const record: MoveRecord = {
        id: `move-${Date.now()}`,
        assetCode: asset.자산코드,
        moveDate,
        fromLocation: asset.자산위치,
        toLocation: toLocation.trim(),
        fromDepartment: asset.운영부서,
        toDepartment: toDepartment.trim(),
        reason: reason.trim(),
        remarks: remarks.trim(),
        createdAt: new Date().toISOString()
      };

      const updatedAsset: Asset = {
        ...asset,
        자산위치: toLocation.trim(),
        운영부서: toDepartment.trim(),
        updatedAt: new Date().toISOString()
      };

      await onSaveMove(record, updatedAsset);
      onClose();
    } catch (err: any) {
      alert(`이동 처리 오류: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">비품 이동 및 부서 재배치</h2>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 rounded">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
            <span className="text-xs text-blue-600 font-semibold">{asset.자산코드}</span>
            <h4 className="text-sm font-bold text-slate-900">{asset.자산명}</h4>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs">
            <div className="p-2.5 bg-slate-100 rounded-lg">
              <span className="text-slate-500 block mb-1">현재 (변경 전) 위치</span>
              <p className="font-semibold text-slate-800">{asset.자산위치}</p>
            </div>
            <div className="p-2.5 bg-slate-100 rounded-lg">
              <span className="text-slate-500 block mb-1">현재 (변경 전) 부서</span>
              <p className="font-semibold text-slate-800">{asset.운영부서}</p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              변경 후 자산위치 <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              list="move-modal-locations-list"
              required
              value={toLocation}
              onChange={(e) => setToLocation(e.target.value)}
              placeholder="예: 3층 프로그램실 2"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <datalist id="move-modal-locations-list">
              {availableLocs.map((l) => (
                <option key={l} value={l} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              변경 후 운영부서 <span className="text-rose-500">*</span>
            </label>
            <select
              value={toDepartment}
              onChange={(e) => setToDepartment(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              {availableDepts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              이동일자 <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              required
              value={moveDate}
              onChange={(e) => setMoveDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              이동 사유 <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="예: 프로그램 신설에 따른 기기 재배치"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">비고 (인계인수 사항 등)</label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="예: 실무자 간 비품 정상 작동 인계 확인 완료"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm hover:bg-slate-50 transition"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition disabled:opacity-50"
            >
              이동 완료 처리
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
