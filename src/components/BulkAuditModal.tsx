import React, { useEffect, useMemo, useState } from 'react';
import { Building2, ClipboardCheck, ListChecks, Users, X } from 'lucide-react';
import { Asset, AuditResultType, AuditSession, BulkAssetFields, ManagedCategoryItem } from '../types';
import { koreaDate } from '../../shared/koreaDate';
import { PendingSaveError } from '../services/saveQueue';

export interface BulkAuditPayload {
  result?: AuditResultType;
  actualLocation?: string;
  memo?: string;
  auditDate?: string;
  isCompleted?: boolean;
  assetFields?: BulkAssetFields;
}

interface BulkAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
  assets: Asset[];
  activeSession: AuditSession | null;
  managedAuditStatuses?: ManagedCategoryItem[];
  managedDepartments?: ManagedCategoryItem[];
  allAssets?: Asset[];
  onApply: (payload: BulkAuditPayload) => Promise<void>;
}

export const BulkAuditModal: React.FC<BulkAuditModalProps> = ({
  isOpen,
  onClose,
  assets,
  activeSession,
  managedAuditStatuses = [],
  managedDepartments = [],
  allAssets = [],
  onApply
}) => {
  const availableStatuses = useMemo(() => {
    if (managedAuditStatuses && managedAuditStatuses.length > 0) {
      const active = [...managedAuditStatuses]
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .filter((s) => s.isActive)
        .map((s) => s.name);
      return active.length > 0 ? active : ['정상', '위치불일치', '수리필요', '확인 필요', '미확인', '미조사'];
    }
    return ['정상', '위치불일치', '수리필요', '확인 필요', '미확인', '미조사'];
  }, [managedAuditStatuses]);

  const departmentOptions = useMemo(() => {
    const options: string[] = [];
    const add = (name?: string) => {
      const value = (name || '').trim();
      if (value && !options.includes(value)) options.push(value);
    };
    [...managedDepartments]
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .filter((d) => d.isActive)
      .forEach((d) => add(d.name));
    [...allAssets, ...assets].forEach((asset) => {
      add(asset.운영부서);
      add(asset.관리부서);
    });
    return options;
  }, [managedDepartments, allAssets, assets]);

  const managerOptions = useMemo(() => {
    const main = new Set<string>();
    const sub = new Set<string>();
    [...allAssets, ...assets].forEach((asset) => {
      const mainName = (asset.운영담당자정 || '').trim();
      const subName = (asset.운영담당자부 || '').trim();
      if (mainName) main.add(mainName);
      if (subName) sub.add(subName);
    });
    return {
      main: Array.from(main).sort((a, b) => a.localeCompare(b, 'ko')),
      sub: Array.from(sub).sort((a, b) => a.localeCompare(b, 'ko'))
    };
  }, [allAssets, assets]);

  const [applyResult, setApplyResult] = useState(true);
  const [result, setResult] = useState('정상');
  const [applyLocation, setApplyLocation] = useState(false);
  const [actualLocation, setActualLocation] = useState('');
  const [applyMemo, setApplyMemo] = useState(false);
  const [memo, setMemo] = useState('');
  const [applyDate, setApplyDate] = useState(true);
  const [auditDate, setAuditDate] = useState(koreaDate());
  const [applyCompleted, setApplyCompleted] = useState(true);
  const [isCompleted, setIsCompleted] = useState(true);
  const [applyManagingDept, setApplyManagingDept] = useState(false);
  const [managingDept, setManagingDept] = useState('');
  const [applyOperatingDept, setApplyOperatingDept] = useState(false);
  const [operatingDept, setOperatingDept] = useState('');
  const [applyManagerMain, setApplyManagerMain] = useState(false);
  const [managerMain, setManagerMain] = useState('');
  const [applyManagerSub, setApplyManagerSub] = useState(false);
  const [managerSub, setManagerSub] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasPendingSave, setHasPendingSave] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setApplyResult(true);
    setResult(availableStatuses.includes('정상') ? '정상' : availableStatuses[0] || '정상');
    setApplyLocation(false);
    setActualLocation('');
    setApplyMemo(false);
    setMemo('');
    setApplyDate(true);
    setAuditDate(koreaDate());
    setApplyCompleted(true);
    setIsCompleted(true);
    setApplyManagingDept(false);
    setManagingDept('');
    setApplyOperatingDept(false);
    setOperatingDept('');
    setApplyManagerMain(false);
    setManagerMain('');
    setApplyManagerSub(false);
    setManagerSub('');
    setError('');
    setIsSubmitting(false);
    setHasPendingSave(false);
  }, [isOpen, activeSession?.id]);

  if (!isOpen) return null;

  const clearAllSelections = () => {
    setApplyResult(false);
    setApplyLocation(false);
    setApplyMemo(false);
    setApplyDate(false);
    setApplyCompleted(false);
    setApplyManagingDept(false);
    setApplyOperatingDept(false);
    setApplyManagerMain(false);
    setApplyManagerSub(false);
    setError('');
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting || hasPendingSave) return;
    setError('');

    if (assets.length === 0) {
      setError('일괄 수정할 비품을 선택해 주세요.');
      return;
    }

    const hasAuditFields = applyResult || applyLocation || applyMemo || applyDate || applyCompleted;
    const hasAssetFields = applyManagingDept || applyOperatingDept || applyManagerMain || applyManagerSub;
    if (!hasAuditFields && !hasAssetFields) {
      setError('일괄 적용할 항목을 하나 이상 선택해 주세요.');
      return;
    }
    if (hasAuditFields && !activeSession) {
      setError('조사 회차가 없습니다. 재물조사 항목을 적용하려면 재물조사 회차 관리에서 회차를 먼저 만들어 주세요. 운영 정보만 변경하려면 재물조사 항목 체크를 해제해 주세요.');
      return;
    }
    if (applyLocation && !actualLocation.trim()) {
      setError('실제확인위치를 적용하려면 위치를 입력해 주세요.');
      return;
    }
    if (applyResult && result === '위치불일치' && (!applyLocation || !actualLocation.trim())) {
      setError("'위치불일치' 결과를 일괄 적용하려면 실제확인위치도 함께 체크하고 입력해 주세요.");
      return;
    }
    if (applyResult && result === '수리필요' && (!applyMemo || !memo.trim())) {
      setError("'수리필요' 결과를 일괄 적용하려면 조사메모도 함께 체크하고 사유를 입력해 주세요.");
      return;
    }
    if (applyManagingDept && !managingDept.trim()) {
      setError('관리부서를 일괄 변경하려면 부서를 선택해 주세요.');
      return;
    }
    if (applyOperatingDept && !operatingDept.trim()) {
      setError('운영부서를 일괄 변경하려면 부서를 선택해 주세요.');
      return;
    }
    if (applyManagerMain && !managerMain.trim()) {
      setError('운영담당자(정)를 일괄 변경하려면 성명을 입력해 주세요.');
      return;
    }
    if (applyManagerSub && !managerSub.trim()) {
      setError('운영담당자(부)를 일괄 변경하려면 성명을 입력해 주세요.');
      return;
    }

    const payload: BulkAuditPayload = {};
    if (applyResult) payload.result = result as AuditResultType;
    if (applyLocation) payload.actualLocation = actualLocation.trim();
    if (applyMemo) payload.memo = memo.trim();
    if (applyDate) payload.auditDate = auditDate;
    if (applyCompleted) payload.isCompleted = isCompleted;

    const assetFields: BulkAssetFields = {};
    if (applyManagingDept) assetFields.관리부서 = managingDept.trim();
    if (applyOperatingDept) assetFields.운영부서 = operatingDept.trim();
    if (applyManagerMain) assetFields.운영담당자정 = managerMain.trim();
    if (applyManagerSub) assetFields.운영담당자부 = managerSub.trim();
    if (Object.keys(assetFields).length > 0) payload.assetFields = assetFields;

    setIsSubmitting(true);
    try {
      await onApply(payload);
      onClose();
    } catch (err: any) {
      if (err instanceof PendingSaveError && err.receipt?.pending) setHasPendingSave(true);
      setError(err?.message || '일괄 저장 중 오류가 발생했습니다.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const fieldRowClass = (enabled: boolean) =>
    `grid grid-cols-1 sm:grid-cols-[7.5rem_1fr] gap-2 sm:items-center p-2.5 rounded-lg border transition ${
      enabled ? 'border-blue-200 bg-blue-50/40' : 'border-slate-200 bg-slate-50/60'
    }`;
  const inputClass =
    'w-full px-3 py-2 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed';
  const checkboxClass = 'w-4 h-4 rounded text-blue-600 focus:ring-blue-500';

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-2xl w-full min-w-0 max-w-2xl max-h-[calc(100dvh-1rem)] md:max-h-[90vh] overflow-hidden flex flex-col">
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3 border-b border-slate-200">
          <div className="flex items-center gap-2 min-w-0">
            <ClipboardCheck className="w-5 h-5 text-blue-600 shrink-0" />
            <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              선택 비품 정보 일괄수정
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1 text-slate-400 hover:text-slate-700 rounded disabled:opacity-40"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
          {!activeSession && (
            <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded p-3">
              조사 회차가 없어 재물조사 항목은 적용할 수 없습니다. 운영 정보만 변경하려면 재물조사 항목 체크를 해제해 주세요.
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-800 bg-red-50 border border-red-200 rounded p-3 whitespace-pre-line">
              {error}
            </p>
          )}

          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <ListChecks className="w-4 h-4 text-blue-600" />
                선택된 비품 <span className="text-blue-700 tabular-nums">{assets.length}건</span>
              </div>
              {activeSession && (
                <span className="text-[11px] bg-blue-100 text-blue-800 px-2 py-0.5 rounded font-medium truncate max-w-[60%]">
                  {activeSession.name}
                </span>
              )}
            </div>
            <div className="mt-2 max-h-36 overflow-y-auto rounded border border-slate-200 bg-white divide-y divide-slate-100">
              {assets.map((asset, index) => (
                <div key={asset.자산코드} className="flex items-center gap-2 px-2.5 py-1.5 text-[11px]">
                  <span className="w-6 shrink-0 text-right text-slate-400 tabular-nums">{index + 1}</span>
                  <span className="shrink-0 font-mono font-semibold text-blue-700">{asset.자산코드}</span>
                  <span className="flex-1 truncate font-medium text-slate-800">{asset.자산명}</span>
                  <span className="hidden sm:block shrink-0 max-w-[38%] truncate text-slate-500" title={asset.자산위치}>
                    {asset.자산위치}
                  </span>
                </div>
              ))}
              {assets.length === 0 && (
                <p className="px-3 py-3 text-center text-xs text-slate-400">선택된 비품이 없습니다.</p>
              )}
            </div>
          </div>

          <div className="flex items-start justify-between gap-2 text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 leading-relaxed">
            <p>
              체크한 항목만 선택된 모든 비품에 일괄 적용됩니다. 체크하지 않은 항목은 기존 재물조사·운영 정보를 그대로 유지합니다.
              {activeSession && ' 현재 회차에 기존 조사 기록이 있으면 그 기록을 갱신하고, 없으면 새 조사 기록을 만듭니다.'}
            </p>
            <button
              type="button"
              onClick={clearAllSelections}
              disabled={isSubmitting}
              className="shrink-0 px-2 py-1 border border-slate-300 bg-white text-slate-600 rounded hover:bg-slate-100 disabled:opacity-50"
            >
              모두 해제
            </button>
          </div>

          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 pt-1">
            <ClipboardCheck className="w-4 h-4 text-blue-600" />
            <span>재물조사 정보</span>
          </div>

          {/* 조사결과 */}
          <div className={fieldRowClass(applyResult)}>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={applyResult}
                onChange={(e) => setApplyResult(e.target.checked)}
                className={checkboxClass}
              />
              조사결과
            </label>
            <select
              value={result}
              onChange={(e) => setResult(e.target.value)}
              disabled={!applyResult}
              className={inputClass}
            >
              {availableStatuses.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>

          {/* 실제확인위치 */}
          <div className={fieldRowClass(applyLocation)}>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={applyLocation}
                onChange={(e) => setApplyLocation(e.target.checked)}
                className={checkboxClass}
              />
              실제확인위치
            </label>
            <input
              type="text"
              value={actualLocation}
              onChange={(e) => setActualLocation(e.target.value)}
              disabled={!applyLocation}
              placeholder="예: 3층 프로그램실 1 (모든 선택 비품에 동일 적용)"
              className={inputClass}
            />
          </div>

          {/* 조사메모 */}
          <div className={fieldRowClass(applyMemo)}>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={applyMemo}
                onChange={(e) => setApplyMemo(e.target.checked)}
                className={checkboxClass}
              />
              조사메모
            </label>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              disabled={!applyMemo}
              placeholder="예: 일괄 실사 확인 / 수리 필요 사유"
              className={inputClass}
            />
          </div>

          {/* 조사일자 */}
          <div className={fieldRowClass(applyDate)}>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={applyDate}
                onChange={(e) => setApplyDate(e.target.checked)}
                className={checkboxClass}
              />
              조사일자
            </label>
            <input
              type="date"
              value={auditDate}
              onChange={(e) => setAuditDate(e.target.value)}
              disabled={!applyDate}
              className={inputClass}
            />
          </div>

          {/* 완료여부 */}
          <div className={fieldRowClass(applyCompleted)}>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={applyCompleted}
                onChange={(e) => setApplyCompleted(e.target.checked)}
                className={checkboxClass}
              />
              완료여부
            </label>
            <select
              value={isCompleted ? '완료' : '미완료'}
              onChange={(e) => setIsCompleted(e.target.value === '완료')}
              disabled={!applyCompleted}
              className={inputClass}
            >
              <option value="완료">완료 (기본값)</option>
              <option value="미완료">미완료</option>
            </select>
          </div>

          <div className="pt-2 border-t border-slate-200 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Building2 className="w-4 h-4 text-indigo-600" />
                <span>운영 정보</span>
              </div>
              <span className="text-[11px] text-slate-500 text-right">
                운영 정보만 변경하려면 위 재물조사 항목 체크를 해제하세요.
              </span>
            </div>

            {/* 관리부서 */}
            <div className={fieldRowClass(applyManagingDept)}>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={applyManagingDept}
                  onChange={(e) => setApplyManagingDept(e.target.checked)}
                  className={checkboxClass}
                />
                관리부서
              </label>
              <select
                value={managingDept}
                onChange={(e) => setManagingDept(e.target.value)}
                disabled={!applyManagingDept}
                className={inputClass}
              >
                <option value="">— 부서 선택 —</option>
                {departmentOptions.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            {/* 운영부서 */}
            <div className={fieldRowClass(applyOperatingDept)}>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={applyOperatingDept}
                  onChange={(e) => setApplyOperatingDept(e.target.checked)}
                  className={checkboxClass}
                />
                운영부서
              </label>
              <select
                value={operatingDept}
                onChange={(e) => setOperatingDept(e.target.value)}
                disabled={!applyOperatingDept}
                className={inputClass}
              >
                <option value="">— 부서 선택 —</option>
                {departmentOptions.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 pt-1">
              <Users className="w-3.5 h-3.5 text-indigo-600" />
              <span>담당자 정보</span>
            </div>

            {/* 운영담당자(정) */}
            <div className={fieldRowClass(applyManagerMain)}>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={applyManagerMain}
                  onChange={(e) => setApplyManagerMain(e.target.checked)}
                  className={checkboxClass}
                />
                운영담당자 (정)
              </label>
              <input
                type="text"
                list="bulk-manager-main-suggestions"
                value={managerMain}
                onChange={(e) => setManagerMain(e.target.value)}
                disabled={!applyManagerMain}
                placeholder="예: 홍길동 (기존 담당자 선택 또는 직접 입력)"
                className={inputClass}
              />
              <datalist id="bulk-manager-main-suggestions">
                {managerOptions.main.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>

            {/* 운영담당자(부) */}
            <div className={fieldRowClass(applyManagerSub)}>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={applyManagerSub}
                  onChange={(e) => setApplyManagerSub(e.target.checked)}
                  className={checkboxClass}
                />
                운영담당자 (부)
              </label>
              <input
                type="text"
                list="bulk-manager-sub-suggestions"
                value={managerSub}
                onChange={(e) => setManagerSub(e.target.value)}
                disabled={!applyManagerSub}
                placeholder="예: 이복지 (기존 담당자 선택 또는 직접 입력)"
                className={inputClass}
              />
              <datalist id="bulk-manager-sub-suggestions">
                {managerOptions.sub.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200 text-xs text-emerald-800 space-y-1">
            <div className="font-semibold flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>구글 스프레드시트 실시간 동기화</span>
            </div>
            <p className="text-[11px] text-emerald-700 leading-relaxed">
              [일괄 적용]을 누르면 체크한 재물조사 정보와 운영 정보가 선택한 모든 비품에 저장되며 서버와 구글 시트에 함께 반영됩니다.
              서버 확인 전에는 화면 상단 저장 상태를 확인해 주세요.
            </p>
          </div>

          <div className="sticky bottom-0 z-10 -mx-4 sm:-mx-6 -mb-4 sm:-mb-6 mt-2 flex items-center justify-end gap-2 px-4 sm:px-6 py-3 bg-white/95 backdrop-blur border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-sm hover:bg-slate-50 transition disabled:opacity-50"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={isSubmitting || hasPendingSave || assets.length === 0}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting
                ? '서버 저장 확인 중…'
                : hasPendingSave
                ? '기기에 보관됨 — 연결 후 자동 전송'
                : `일괄 적용 (${assets.length}건)`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
