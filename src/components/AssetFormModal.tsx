import { koreaDate } from '../../shared/koreaDate';
import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Save,
  AlertCircle,
  Calculator,
  CheckCircle2,
  Sparkles,
  Camera,
  Upload,
  Info,
  Layers,
  HelpCircle
} from 'lucide-react';
import { Asset, ManagedCategoryItem } from '../types';
import {
  HOPE_MAIN_CATEGORIES,
  getHopeDetailItems,
  getHopeDetailItemByCode,
  suggestHopeItem,
  getHopeMainCategory
} from '../utils/hopeItemCodes';
import {
  calculateStraightLineDepreciation,
  compareDepreciation
} from '../utils/depreciationUtils';

interface AssetFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialAsset?: Asset | null;
  initialLocation?: string;
  onSave: (asset: Asset, originalCode?: string) => Promise<void>;
  existingCodes: string[];
  managedCategories?: ManagedCategoryItem[];
  managedLocations?: ManagedCategoryItem[];
  managedDepartments?: ManagedCategoryItem[];
  managedStatuses?: ManagedCategoryItem[];
  managedUnits?: ManagedCategoryItem[];
  managedUsages?: ManagedCategoryItem[];
  managedParkingLots?: ManagedCategoryItem[];
  allManagedCategories?: ManagedCategoryItem[];
}

const CATEGORIES = [
  '사무용가구',
  '전산장비',
  '의료/재활기기',
  '프로그램비품',
  '주방/조리기기',
  '차량/운송기구',
  '냉난방/공조기기',
  '방송/음향설비',
  '일반비품'
];

const DEPARTMENTS = [
  '총무행정팀',
  '사례관리팀',
  '서비스제공팀',
  '지역조직화팀',
  '재가복지팀',
  '주간보호센터',
  '어린이집/유치원',
  '부설연구소'
];

const STATUSES = ['사용중(정상)', '정상', '보관중', '수리필요', '폐기', '분실', '미확인'];

const ACQUISITION_TYPES = ['구입', '기증(후원)', '보조금취득', '관리전환', '자체제작', '기타'];

const DEFAULT_UNITS = ['대', '개', '조', '세트', '식', '권', '점', '대(차량)', 'EA'];

export const AssetFormModal: React.FC<AssetFormModalProps> = ({
  isOpen,
  onClose,
  initialAsset,
  initialLocation,
  onSave,
  existingCodes,
  managedCategories = [],
  managedLocations = [],
  managedDepartments = [],
  managedStatuses = [],
  managedUnits = [],
  allManagedCategories = []
}) => {
  const isEdit = !!initialAsset;

  // Active two tabs as required by user prompt: 자산기본정보 / 자산상세정보
  const [activeTab, setActiveTab] = useState<'basic' | 'detail'>('basic');

  // Categories
  const availableCategories = useMemo(() => {
    const list = managedCategories.length > 0
      ? managedCategories
      : allManagedCategories.filter((c) => c.type === 'category' || c.masterCode === 'ASET_CAT_CD');
    if (list.length > 0) {
      const sorted = [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      const active = sorted.filter((c) => c.isActive).map((c) => c.name);
      if (initialAsset && initialAsset.자산분류 && !active.includes(initialAsset.자산분류)) {
        active.push(initialAsset.자산분류);
      }
      return active.length > 0 ? active : CATEGORIES;
    }
    return CATEGORIES;
  }, [managedCategories, allManagedCategories, initialAsset]);

  // Locations
  const availableLocations = useMemo(() => {
    const list = managedLocations.length > 0
      ? managedLocations
      : allManagedCategories.filter((c) => c.type === 'location' || c.masterCode === 'ASET_LC_CD');
    if (list.length > 0) {
      const sorted = [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      const active = sorted.filter((l) => l.isActive).map((l) => l.name);
      if (initialAsset && initialAsset.자산위치 && !active.includes(initialAsset.자산위치)) {
        active.push(initialAsset.자산위치);
      }
      return active.length > 0 ? active : [];
    }
    return [];
  }, [managedLocations, allManagedCategories, initialAsset]);

  // Departments
  const availableDepartments = useMemo(() => {
    const list = managedDepartments.length > 0
      ? managedDepartments
      : allManagedCategories.filter((c) => c.type === 'department' || c.masterCode === 'DEPT_CD');
    if (list.length > 0) {
      const sorted = [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      const active = sorted.filter((d) => d.isActive).map((d) => d.name);
      if (initialAsset && initialAsset.운영부서 && !active.includes(initialAsset.운영부서)) {
        active.push(initialAsset.운영부서);
      }
      return active.length > 0 ? active : DEPARTMENTS;
    }
    return DEPARTMENTS;
  }, [managedDepartments, allManagedCategories, initialAsset]);

  // Statuses
  const availableStatuses = useMemo(() => {
    const list = managedStatuses.length > 0
      ? managedStatuses
      : allManagedCategories.filter((c) => c.type === 'status' || c.masterCode === 'ASET_STAT_CD');
    if (list.length > 0) {
      const sorted = [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      const active = sorted.filter((s) => s.isActive).map((s) => s.name);
      if (initialAsset && initialAsset.자산상태 && !active.includes(initialAsset.자산상태)) {
        active.push(initialAsset.자산상태);
      }
      return active.length > 0 ? active : STATUSES;
    }
    return STATUSES;
  }, [managedStatuses, allManagedCategories, initialAsset]);

  // Units
  const availableUnits = useMemo(() => {
    const list = managedUnits.length > 0
      ? managedUnits
      : allManagedCategories.filter((c) => c.type === 'unit' || c.masterCode === 'ASET_UNIT_CD');
    if (list.length > 0) {
      const sorted = [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      const active = sorted.filter((u) => u.isActive).map((u) => u.name);
      if (initialAsset && initialAsset.단위 && !active.includes(initialAsset.단위)) {
        active.push(initialAsset.단위);
      }
      return active.length > 0 ? active : DEFAULT_UNITS;
    }
    return DEFAULT_UNITS;
  }, [managedUnits, allManagedCategories, initialAsset]);

  // Form State
  const [formData, setFormData] = useState<Asset>({
    자산분류: '일반비품',
    자산코드: '',
    자산명: '',
    자산상태: '사용중(정상)',
    감가상각방법: '정액법', // 복지관 회계 정액법 고정
    취득일자: koreaDate(),
    상태변경일자: '',
    내용연수: 5,
    취득단가: 0,
    취득수량: 1,
    현재수량: 1,
    자산금액: 0,
    감가상각충당금: 0,
    잔존가액: 0,
    취득구분: '구입',
    취득사유: '사업수행',
    사진: '',

    // 망이음 상세정보
    대분류품목: '',
    대분류코드: '',
    상세품목: '',
    상세품목코드: '',
    품목: '',
    단위: '대',
    위치: initialLocation || '2층 통합사무실',
    자산위치: initialLocation || '2층 통합사무실',
    모델명: '',
    관리부서: '총무행정팀',
    운영부서: '총무행정팀',
    운영담당자정: '',
    운영담당자부: '',
    용도: '기관 사업 및 이용자 서비스용',
    비고: ''
  });

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Initialize or reset form data
  useEffect(() => {
    if (initialAsset) {
      // If code is linked to a hope item, resolve main category
      let mainCode = initialAsset.대분류코드 || '';
      let mainName = initialAsset.대분류품목 || '';
      const detailCode = initialAsset.상세품목코드 || '';

      if (detailCode && !mainCode) {
        const found = getHopeDetailItemByCode(detailCode);
        if (found) {
          mainCode = found.mainCode;
          mainName = found.mainName;
        }
      }

      setFormData({
        ...initialAsset,
        감가상각방법: '정액법', // 모든 자산 정액법 고정
        내용연수: initialAsset.내용연수 && initialAsset.내용연수 > 0 ? initialAsset.내용연수 : 5,
        위치: initialAsset.위치 || initialAsset.자산위치 || '',
        자산위치: initialAsset.자산위치 || initialAsset.위치 || '',
        관리부서: initialAsset.관리부서 || initialAsset.운영부서 || '',
        취득단가:
          initialAsset.취득단가 ??
          (initialAsset.자산금액 && initialAsset.취득수량 ? Math.round(initialAsset.자산금액 / initialAsset.취득수량) : initialAsset.자산금액),
        대분류코드: mainCode,
        대분류품목: mainName
      });
    } else {
      const defaultYear = new Date().getFullYear();
      setFormData({
        자산분류: '일반비품',
        자산코드: `WEL-${defaultYear}-${Math.floor(100 + Math.random() * 900)}`,
        자산명: '',
        자산상태: '사용중(정상)',
        감가상각방법: '정액법', // 신규 자산 정액법 고정
        취득일자: koreaDate(),
        상태변경일자: '',
        내용연수: 5,
        취득단가: 0,
        취득수량: 1,
        현재수량: 1,
        자산금액: 0,
        감가상각충당금: 0,
        잔존가액: 0,
        취득구분: '구입',
        취득사유: '사업수행',
        사진: '',

        대분류품목: '',
        대분류코드: '',
        상세품목: '',
        상세품목코드: '',
        품목: '',
        단위: '대',
        위치: initialLocation || '2층 통합사무실',
        자산위치: initialLocation || '2층 통합사무실',
        모델명: '',
        관리부서: '총무행정팀',
        운영부서: '총무행정팀',
        운영담당자정: '',
        운영담당자부: '',
        용도: '기관 사업 및 이용자 서비스용',
        비고: ''
      });
    }
    setErrorMsg(null);
  }, [initialAsset, initialLocation, isOpen]);

  // Real-time straight-line depreciation calculation based on current form inputs
  const depreciationResult = useMemo(() => {
    return calculateStraightLineDepreciation({
      cost: formData.자산금액 || 0,
      usefulYears: formData.내용연수 || 5,
      acquiredDate: formData.취득일자 || '',
      targetDate: formData.상태변경일자 || koreaDate()
    });
  }, [formData.자산금액, formData.내용연수, formData.취득일자, formData.상태변경일자]);

  const depreciationDiff = useMemo(() => {
    return compareDepreciation(
      formData.자산금액 || 0,
      formData.감가상각충당금 || 0,
      formData.잔존가액 || 0,
      depreciationResult
    );
  }, [formData.자산금액, formData.감가상각충당금, formData.잔존가액, depreciationResult]);

  // Handle amount and unit price calculation
  const handleAmountChange = (field: '자산금액' | '감가상각충당금' | '취득단가' | '취득수량', val: number) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: val };

      if (field === '자산금액' || field === '취득수량') {
        const qty = field === '취득수량' ? val : next.취득수량 || 1;
        const total = field === '자산금액' ? val : next.자산금액 || 0;
        next.취득단가 = qty > 0 ? Math.round(total / qty) : total;
      } else if (field === '취득단가') {
        const qty = next.취득수량 || 1;
        next.자산금액 = val * qty;
      }

      const totalAmt = next.자산금액 || 0;
      const dep = next.감가상각충당금 || 0;
      next.잔존가액 = Math.max(0, totalAmt - dep);

      return next;
    });
  };

  // 1-Click apply straight-line depreciation calculation
  const handleApplyCalculatedDepreciation = () => {
    if (!depreciationResult.isValid) {
      alert(`계산할 수 없습니다: ${depreciationResult.errorMessage}`);
      return;
    }
    setFormData((prev) => ({
      ...prev,
      감가상각충당금: depreciationResult.calculatedAccumulatedDepreciation,
      잔존가액: depreciationResult.calculatedBookValue
    }));
  };

  // Handle Main Category Change (Cascades and resets detail item)
  const handleMainCategoryChange = (mainCode: string) => {
    const mainObj = getHopeMainCategory(mainCode);
    setFormData((prev) => ({
      ...prev,
      대분류코드: mainCode,
      대분류품목: mainObj ? mainObj.name : '',
      // Reset detail item when main category changes
      상세품목: '',
      상세품목코드: ''
    }));
  };

  // Handle Detail Item Change
  const handleDetailItemChange = (detailCode: string) => {
    const detailObj = getHopeDetailItemByCode(detailCode);
    if (detailObj) {
      setFormData((prev) => ({
        ...prev,
        상세품목코드: detailObj.code,
        상세품목: detailObj.name,
        품목: detailObj.name,
        대분류코드: detailObj.mainCode,
        대분류품목: detailObj.mainName
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        상세품목코드: '',
        상세품목: ''
      }));
    }
  };

  // Smart suggestion for 희망이음 품목
  const handleSuggestItem = () => {
    const suggested = suggestHopeItem(formData.자산명, formData.자산분류);
    if (suggested) {
      setFormData((prev) => ({
        ...prev,
        대분류코드: suggested.mainCode,
        대분류품목: suggested.mainName,
        상세품목코드: suggested.code,
        상세품목: suggested.name,
        품목: suggested.name
      }));
    } else {
      alert(`[${formData.자산명}]에 해당하는 추천 품목을 찾지 못했습니다. 목록에서 직접 선택해 주세요.`);
    }
  };

  // Image Upload Handler
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      alert('사진 파일 크기는 5MB 이하여야 합니다.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setFormData((prev) => ({ ...prev, 사진: reader.result as string }));
    };
    reader.readAsDataURL(file);
  };

  // Form submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const code = formData.자산코드.trim();
    const name = formData.자산명.trim();

    if (!code) {
      setErrorMsg('자산코드를 입력해 주세요.');
      setActiveTab('basic');
      return;
    }

    if (!name) {
      setErrorMsg('자산명을 입력해 주세요.');
      setActiveTab('basic');
      return;
    }

    if (!isEdit && existingCodes.includes(code)) {
      setErrorMsg(`이미 존재하는 자산코드입니다: ${code}`);
      setActiveTab('basic');
      return;
    }

    if (formData.취득수량 <= 0) {
      setErrorMsg('취득수량은 1개 이상이어야 합니다.');
      setActiveTab('basic');
      return;
    }

    if (formData.내용연수 !== undefined && formData.내용연수 <= 0) {
      setErrorMsg('내용연수는 1년 이상이어야 합니다.');
      setActiveTab('basic');
      return;
    }

    // Ensure 잔존가치액 is non-negative
    const safeCost = formData.자산금액 || 0;
    const safeDep = formData.감가상각충당금 || 0;
    const safeBook = Math.max(0, safeCost - safeDep);

    try {
      setIsSubmitting(true);
      await onSave(
        {
          ...formData,
          자산코드: code,
          자산명: name,
          감가상각방법: '정액법', // 복지관 회계 정액법 고정 저장
          자산금액: safeCost,
          감가상각충당금: safeDep,
          잔존가액: safeBook,
          자산위치: (formData.위치 || formData.자산위치 || '').trim(),
          위치: (formData.위치 || formData.자산위치 || '').trim(),
          운영부서: (formData.운영부서 || '총무행정팀').trim(),
          관리부서: (formData.관리부서 || formData.운영부서 || '총무행정팀').trim(),
          용도: (formData.용도 || '').trim()
        },
        initialAsset?.자산코드
      );
      onClose();
    } catch (err: any) {
      setErrorMsg(`저장 실패: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const currentDetailItems = formData.대분류코드 ? getHopeDetailItems(formData.대분류코드) : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col border border-slate-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50 rounded-t-2xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-xs">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                  {isEdit ? '비품 정보 수정' : '신규 비품 등록'}
                </h2>
                <span className="text-[11px] bg-blue-100 text-blue-800 font-extrabold px-2 py-0.5 rounded-full">
                  망이음(희망이음) 연동 규격
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                정액법 잔존가치액 자동 계산 및 희망이음 자산품목코드 체계를 지원합니다.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition"
            title="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Two Section Tabs as required by user prompt */}
        <div className="flex border-b border-slate-200 px-6 pt-2 bg-white gap-3 text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab('basic')}
            className={`pb-2.5 px-4 border-b-2 transition flex items-center gap-2 ${
              activeTab === 'basic'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 text-blue-600" />
            <span>1. 자산기본정보</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('detail')}
            className={`pb-2.5 px-4 border-b-2 transition flex items-center gap-2 ${
              activeTab === 'detail'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Layers className="w-4 h-4 text-indigo-600" />
            <span>2. 자산상세정보 (품목코드 연동)</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto flex-1 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* ======================================================== */}
          {/* TAB 1: 자산기본정보                                       */}
          {/* ======================================================== */}
          {activeTab === 'basic' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* 자산코드 */}
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    자산코드 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.자산코드}
                    onChange={(e) => setFormData({ ...formData, 자산코드: e.target.value })}
                    placeholder="예: WEL-PRG-2026-001"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-xs font-semibold"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    고유 자산 식별자 (QR코드 및 대장 키)
                  </span>
                </div>

                {/* 자산분류 */}
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    자산분류 <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formData.자산분류}
                    onChange={(e) => setFormData({ ...formData, 자산분류: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-xs font-medium"
                  >
                    {availableCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 자산명 */}
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-800 mb-1">
                    자산명 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.자산명}
                    onChange={(e) => setFormData({ ...formData, 자산명: e.target.value })}
                    placeholder="예: 알루미늄 경량 휠체어 (미키코리아)"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs font-bold text-slate-900"
                  />
                </div>

                {/* 자산상태 */}
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    자산상태 <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formData.자산상태}
                    onChange={(e) => setFormData({ ...formData, 자산상태: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-xs font-semibold"
                  >
                    {availableStatuses.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 감가상각방법 (정액법 고정) */}
                <div>
                  <label className="block font-bold text-slate-800 mb-1 flex items-center justify-between">
                    <span>감가상각방법</span>
                    <span className="text-[10px] text-blue-700 bg-blue-50 font-bold px-1.5 py-0.5 rounded">
                      복지관 회계 정액법 고정
                    </span>
                  </label>
                  <div className="w-full px-3 py-2 bg-slate-100 border border-slate-300 rounded-xl text-slate-800 font-bold text-xs flex items-center justify-between">
                    <span>정액법 (Straight-Line)</span>
                    <span className="text-[11px] text-slate-500">고정 적용</span>
                  </div>
                </div>

                {/* 취득일자 */}
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    취득일자 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.취득일자}
                    onChange={(e) => setFormData({ ...formData, 취득일자: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs font-mono font-semibold"
                  />
                </div>

                {/* 상태변경일자 (선택) */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    상태변경일자 (선택)
                  </label>
                  <input
                    type="date"
                    value={formData.상태변경일자 || ''}
                    onChange={(e) => setFormData({ ...formData, 상태변경일자: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs font-mono"
                  />
                </div>

                {/* 내용연수 */}
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    내용연수 (년) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    required
                    value={formData.내용연수 ?? 5}
                    onChange={(e) => setFormData({ ...formData, 내용연수: Number(e.target.value) || 5 })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs font-semibold tabular-nums"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    정액법 상각 기간 (통상 비품 5년 등)
                  </span>
                </div>

                {/* 취득구분 */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">취득구분</label>
                  <select
                    value={formData.취득구분 || '구입'}
                    onChange={(e) => setFormData({ ...formData, 취득구분: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-xs font-medium"
                  >
                    {ACQUISITION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 취득수량 & 취득단가 & 자산금액(취득비용) */}
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    취득수량 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={formData.취득수량}
                    onChange={(e) => handleAmountChange('취득수량', Number(e.target.value) || 1)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs tabular-nums font-semibold"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">현재수량</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.현재수량}
                    onChange={(e) => setFormData({ ...formData, 현재수량: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">취득단가 (원)</label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={formData.취득단가 || 0}
                    onChange={(e) => handleAmountChange('취득단가', Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    취득비용 / 자산금액 (원) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formData.자산금액}
                    onChange={(e) => handleAmountChange('자산금액', Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs tabular-nums font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">감가상각충당금 (원)</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.감가상각충당금}
                    onChange={(e) => handleAmountChange('감가상각충당금', Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs tabular-nums font-medium"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    잔존가치액 / 잔존가액 (원)
                  </label>
                  <div className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-extrabold text-blue-900 tabular-nums">
                    {(formData.잔존가액 || 0).toLocaleString()} 원
                  </div>
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    취득원가 − 감가상각충당금 (0원 하한 보장)
                  </span>
                </div>
              </div>

              {/* 정액법 잔존가치액 실시간 계산기 패널 */}
              <div className="p-3.5 bg-slate-50 border border-blue-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-slate-800 text-xs">
                    <Calculator className="w-4 h-4 text-blue-600" />
                    <span>정액법 감가상각 기준 계산치 미리보기</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyCalculatedDepreciation}
                    disabled={!depreciationResult.isValid}
                    className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg font-bold text-[11px] transition shadow-2xs flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    정액법 계산치 적용하기
                  </button>
                </div>

                {depreciationResult.isValid ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px]">
                    <div className="bg-white p-2 rounded-lg border border-slate-200">
                      <span className="text-slate-500 block text-[10px]">경과월수</span>
                      <strong className="text-slate-800 tabular-nums">
                        {depreciationResult.elapsedMonths}개월 / {depreciationResult.totalMonths}개월
                      </strong>
                    </div>
                    <div className="bg-white p-2 rounded-lg border border-slate-200">
                      <span className="text-slate-500 block text-[10px]">월 상각액</span>
                      <strong className="text-slate-800 tabular-nums">
                        {depreciationResult.monthlyDepreciation.toLocaleString()}원
                      </strong>
                    </div>
                    <div className="bg-white p-2 rounded-lg border border-slate-200">
                      <span className="text-slate-500 block text-[10px]">계산 충당금</span>
                      <strong className="text-blue-700 tabular-nums">
                        {depreciationResult.calculatedAccumulatedDepreciation.toLocaleString()}원
                      </strong>
                    </div>
                    <div className="bg-white p-2 rounded-lg border border-slate-200">
                      <span className="text-slate-500 block text-[10px]">계산 잔존가치액</span>
                      <strong className="text-emerald-700 tabular-nums">
                        {depreciationResult.calculatedBookValue.toLocaleString()}원
                      </strong>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-amber-700">
                    * {depreciationResult.errorMessage || '취득일자와 자산금액을 입력하면 정액법 상각액이 계산됩니다.'}
                  </p>
                )}

                {depreciationDiff.hasDifference && (
                  <div className="p-2 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg text-[11px] flex items-center justify-between">
                    <span>
                      <strong>차이 안내:</strong> {depreciationDiff.explanation}
                    </span>
                    <span className="text-[10px] text-amber-600">
                      (승인 시에만 갱신)
                    </span>
                  </div>
                )}
              </div>

              {/* 취득사유 & 사진 등록 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">취득사유</label>
                  <input
                    type="text"
                    value={formData.취득사유 || ''}
                    onChange={(e) => setFormData({ ...formData, 취득사유: e.target.value })}
                    placeholder="예: 사업수행, 노후교체, 기능보강사업"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1 flex items-center justify-between">
                    <span>비품 사진 등록</span>
                    {formData.사진 && (
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, 사진: '' })}
                        className="text-[10px] text-rose-600 hover:underline"
                      >
                        사진 삭제
                      </button>
                    )}
                  </label>
                  <div className="flex items-center gap-2">
                    <label className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer transition flex items-center gap-1.5 shrink-0 text-xs">
                      <Camera className="w-4 h-4 text-slate-500" />
                      <span>파일 선택</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      value={formData.사진 || ''}
                      onChange={(e) => setFormData({ ...formData, 사진: e.target.value })}
                      placeholder="이미지 URL 또는 파일 업로드"
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* TAB 2: 자산상세정보 (품목코드 자동 연동)                   */}
          {/* ======================================================== */}
          {activeTab === 'detail' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              {/* 희망이음 품목코드 연동 가이드 배너 */}
              <div className="p-3.5 bg-indigo-50 border border-indigo-200 rounded-xl flex items-center justify-between gap-3 text-indigo-900">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>
                    <strong>희망이음 자산품목코드 자동 연동:</strong> 대분류 선택 시 해당 상세품목만 필터링되며, 상세품목 선택 시 코드가 자동 저장됩니다.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleSuggestItem}
                  className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-[11px] shrink-0 transition shadow-2xs flex items-center gap-1"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  품목 지능형 추천
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* 1. 대분류 품목 */}
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    대분류 품목 (희망이음)
                  </label>
                  <select
                    value={formData.대분류코드 || ''}
                    onChange={(e) => handleMainCategoryChange(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white text-xs font-semibold"
                  >
                    <option value="">-- 대분류를 선택하세요 --</option>
                    {HOPE_MAIN_CATEGORIES.map((cat) => (
                      <option key={cat.code} value={cat.code}>
                        {cat.name} ({cat.code})
                      </option>
                    ))}
                  </select>
                </div>

                {/* 대분류 품목코드 (읽기 전용 자동 매핑) */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    대분류 코드
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={formData.대분류코드 || ''}
                    placeholder="대분류 선택 시 자동 부여"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-mono text-xs text-slate-600 font-semibold"
                  />
                </div>

                {/* 2. 상세품목 */}
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    상세품목 <span className="text-indigo-600">*</span>
                  </label>
                  <select
                    value={formData.상세품목코드 || ''}
                    onChange={(e) => handleDetailItemChange(e.target.value)}
                    disabled={!formData.대분류코드}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white text-xs font-bold disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <option value="">
                      {formData.대분류코드 ? '-- 상세품목을 선택하세요 --' : '-- 대분류를 먼저 선택하세요 --'}
                    </option>
                    {currentDetailItems.map((item) => (
                      <option key={item.code} value={item.code}>
                        {item.name} ({item.code})
                      </option>
                    ))}
                  </select>
                </div>

                {/* 상세품목코드 (문자열 보존, 앞자리 0 유지) */}
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    상세품목코드 (희망이음 전산코드)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={formData.상세품목코드 || ''}
                    placeholder="상세품목 선택 시 자동 매핑"
                    className="w-full px-3 py-2 bg-indigo-50/70 border border-indigo-200 rounded-xl font-mono text-xs text-indigo-900 font-bold tracking-tight"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    문자열 형식 보존 ('0001100001' 등 앞자리 0 손실 방지)
                  </span>
                </div>

                {/* 단위 */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">단위</label>
                  <select
                    value={formData.단위 || '대'}
                    onChange={(e) => setFormData({ ...formData, 단위: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-xs"
                  >
                    {availableUnits.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 위치 (↔ 자산위치 자동 양방향 연동) */}
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    위치 (자산위치) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.위치 || formData.자산위치 || ''}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        위치: e.target.value,
                        자산위치: e.target.value
                      })
                    }
                    placeholder="예: 1층 열린주민카페, 3층 물리치료실"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs font-semibold"
                  />
                </div>

                {/* 모델명 */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">모델명</label>
                  <input
                    type="text"
                    value={formData.모델명 || ''}
                    onChange={(e) => setFormData({ ...formData, 모델명: e.target.value })}
                    placeholder="예: EB-L200F, LG 그램 16"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs"
                  />
                </div>

                {/* 규격명 */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">규격명</label>
                  <input
                    type="text"
                    value={formData.규격명 || ''}
                    onChange={(e) => setFormData({ ...formData, 규격명: e.target.value })}
                    placeholder="예: 4500안시, Full HD, i7-16GB"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs"
                  />
                </div>

                {/* 관리부서 (운영부서와 구분 관리) */}
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    관리부서 (재물조사 관리책임 부서)
                  </label>
                  <select
                    value={formData.관리부서 || '총무행정팀'}
                    onChange={(e) => setFormData({ ...formData, 관리부서: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-xs font-semibold"
                  >
                    {availableDepartments.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 운영부서 (실제 사용하는 부서) */}
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    운영부서 (실사용 부서)
                  </label>
                  <select
                    value={formData.운영부서 || '총무행정팀'}
                    onChange={(e) => setFormData({ ...formData, 운영부서: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-xs font-semibold"
                  >
                    {availableDepartments.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 운영담당자(정) & 운영담당자(부) */}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">운영담당자 (정)</label>
                  <input
                    type="text"
                    value={formData.운영담당자정 || ''}
                    onChange={(e) => setFormData({ ...formData, 운영담당자정: e.target.value })}
                    placeholder="예: 김사회 과장"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">운영담당자 (부)</label>
                  <input
                    type="text"
                    value={formData.운영담당자부 || ''}
                    onChange={(e) => setFormData({ ...formData, 운영담당자부: e.target.value })}
                    placeholder="예: 이복지 대리"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs"
                  />
                </div>

                {/* 용도 */}
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">용도</label>
                  <input
                    type="text"
                    value={formData.용도 || ''}
                    onChange={(e) => setFormData({ ...formData, 용도: e.target.value })}
                    placeholder="예: 주민 정보화 교육 및 실습용"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs"
                  />
                </div>

                {/* 비고 */}
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">비고 및 특이사항</label>
                  <textarea
                    rows={2}
                    value={formData.비고 || ''}
                    onChange={(e) => setFormData({ ...formData, 비고: e.target.value })}
                    placeholder="자산 관련 이력, 보증기간, 설치 위치 상세 등"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs resize-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Footer Controls */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
            <span className="text-[11px] text-slate-500">
              {activeTab === 'basic' ? '기본정보를 입력한 후 상세정보 탭으로 이동하세요.' : '품목코드와 상세항목을 확인해 주세요.'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-xl font-semibold transition"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl font-bold flex items-center gap-1.5 transition shadow-sm"
              >
                <Save className="w-4 h-4" />
                {isSubmitting ? '저장 중...' : isEdit ? '수정 저장' : '비품 등록'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
