import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Settings,
  MapPin,
  Building2,
  Tag,
  ClipboardCheck,
  Layers,
  ShieldCheck,
  Plus,
  ArrowUp,
  ArrowDown,
  Trash2,
  Check,
  AlertTriangle,
  RotateCcw,
  Save,
  KeyRound,
  Lock,
  LogOut,
  HelpCircle,
  Search,
  CheckSquare,
  Square,
  Car,
  Package,
  Boxes,
  Database,
  SlidersHorizontal,
  ChevronRight,
  Info
} from 'lucide-react';
import {
  ManagedCategoryItem,
  CategoryItemType,
  AssetMasterCode,
  AdminUser,
  Asset,
  AuditRecord,
  AuditSession,
  MoveRecord,
  DisposalRecord,
  AssetEditHistory
} from '../types';
import {
  fetchMasterCodes,
  createMasterCode,
  updateMasterCode,
  deleteMasterCode,
  batchSaveCategoryItems,
  fetchCategoryUsageCounts,
  changeAdminPassword
} from '../services/api';
import { DatabaseManagerView } from './DatabaseManagerView';

interface AdminSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  adminUser: AdminUser | null;
  onLogout: () => void;
  categories: ManagedCategoryItem[];
  assets: Asset[];
  auditRecords?: AuditRecord[];
  auditSessions?: AuditSession[];
  moveRecords?: MoveRecord[];
  disposalRecords?: DisposalRecord[];
  assetHistories?: AssetEditHistory[];
  onRefreshAll?: () => Promise<void>;
  onCategoriesUpdated: () => Promise<void>;
  showToast: (msg: string) => void;
}

interface EditableDetailRow {
  id: string; // Real or temp-
  type: string;
  masterCode?: string;
  name: string;
  order: number;
  isActive: boolean;
  description?: string;
  isNew?: boolean;
  isDirty?: boolean;
}

export const AdminSettingsModal: React.FC<AdminSettingsModalProps> = ({
  isOpen,
  onClose,
  adminUser,
  onLogout,
  categories,
  assets,
  auditRecords = [],
  auditSessions = [],
  moveRecords = [],
  disposalRecords = [],
  assetHistories = [],
  onRefreshAll,
  onCategoriesUpdated,
  showToast
}) => {
  // Top Level Navigation: 'codeManager' | 'databaseManager' | 'security'
  const [activeMainTab, setActiveMainTab] = useState<'codeManager' | 'databaseManager' | 'security'>('codeManager');

  // Master Codes list from server
  const [masterCodes, setMasterCodes] = useState<AssetMasterCode[]>([]);
  const [selectedCode, setSelectedCode] = useState<string>('ASET_LC_CD');
  const [masterCodeSearch, setMasterCodeSearch] = useState<string>('');

  // Right-pane detail items state
  const [detailRows, setDetailRows] = useState<EditableDetailRow[]>([]);
  const [deletedRowIds, setDeletedRowIds] = useState<string[]>([]);
  const [selectedRowIds, setSelectedRowIds] = useState<Set<string>>(new Set());
  const [detailSearch, setDetailSearch] = useState<string>('');

  // Saving state
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [saveErrorMsg, setSaveErrorMsg] = useState<string | null>(null);

  // Asset usage counts
  const [usageCounts, setUsageCounts] = useState<Record<string, number>>({});

  // In-use guard modal
  const [inUseWarning, setInUseWarning] = useState<{
    itemName: string;
    count: number;
    itemId: string;
  } | null>(null);

  // Add Master Code Modal
  const [isAddCodeOpen, setIsAddCodeOpen] = useState(false);
  const [newCodeVal, setNewCodeVal] = useState('');
  const [newCodeName, setNewCodeName] = useState('');
  const [newCodeMenu, setNewCodeMenu] = useState('');
  const [newCodeDesc, setNewCodeDesc] = useState('');
  const [addCodeError, setAddCodeError] = useState<string | null>(null);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPasswordConfirm, setNewPasswordConfirm] = useState('');
  const [passwordMsg, setPasswordMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Load master codes & usage counts on modal open
  const loadInitialServerData = async () => {
    try {
      const [codesRes, usageRes] = await Promise.all([
        fetchMasterCodes(),
        fetchCategoryUsageCounts()
      ]);
      if (codesRes.success && codesRes.masterCodes) {
        setMasterCodes(codesRes.masterCodes);
        if (!selectedCode && codesRes.masterCodes.length > 0) {
          setSelectedCode(codesRes.masterCodes[0].code);
        }
      }
      if (usageRes) {
        setUsageCounts(usageRes);
      }
    } catch (e) {
      console.warn('Failed to fetch initial admin data:', e);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadInitialServerData();
    }
  }, [isOpen]);

  // Active master code object
  const currentMasterCode = useMemo(() => {
    return (
      masterCodes.find((m) => m.code === selectedCode) ||
      masterCodes[0] || {
        code: 'ASET_LC_CD',
        name: '자산위치코드',
        relatedMenu: '고정자산관리 > 고정자산등록 > 자산상세정보(위치)',
        categoryType: 'location'
      }
    );
  }, [masterCodes, selectedCode]);

  // Sync right-pane detail rows whenever selectedCode or categories changes (reverting uncommitted edits)
  const syncDetailRowsFromCategories = () => {
    if (!currentMasterCode) return;
    const items = categories
      .filter((c) => {
        if (c.masterCode) return c.masterCode === currentMasterCode.code;
        return c.type === currentMasterCode.categoryType;
      })
      .sort((a, b) => a.order - b.order)
      .map((c) => ({
        id: c.id,
        type: c.type,
        masterCode: c.masterCode || currentMasterCode.code,
        name: c.name,
        order: c.order,
        isActive: c.isActive,
        description: c.description,
        isNew: false,
        isDirty: false
      }));

    setDetailRows(items);
    setDeletedRowIds([]);
    setSelectedRowIds(new Set());
    setSaveSuccessMsg(null);
    setSaveErrorMsg(null);
  };

  useEffect(() => {
    if (isOpen) {
      syncDetailRowsFromCategories();
    }
  }, [selectedCode, categories, isOpen]);

  // Check if there are any uncommitted changes in right pane
  const hasUnsavedChanges = useMemo(() => {
    return (
      deletedRowIds.length > 0 ||
      detailRows.some((r) => r.isNew || r.isDirty)
    );
  }, [deletedRowIds, detailRows]);

  // Filter master codes on left
  const filteredMasterCodes = useMemo(() => {
    const q = masterCodeSearch.trim().toLowerCase();
    if (!q) return masterCodes;
    return masterCodes.filter(
      (m) =>
        m.code.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.relatedMenu.toLowerCase().includes(q)
    );
  }, [masterCodes, masterCodeSearch]);

  // Filter detail items on right
  const filteredDetailRows = useMemo(() => {
    const q = detailSearch.trim().toLowerCase();
    if (!q) return detailRows;
    return detailRows.filter((r) => r.name.toLowerCase().includes(q));
  }, [detailRows, detailSearch]);

  // Quick navigation items for top toolbar
  const quickCodeButtons: { code: string; label: string; icon: any }[] = [
    { code: 'ASET_LC_CD', label: '자산위치', icon: MapPin },
    { code: 'ASET_UNIT_CD', label: '자산단위', icon: Package },
    { code: 'ASET_USG_CD', label: '자산용도', icon: Tag },
    { code: 'PKLOT_CD', label: '주차장코드', icon: Car },
    { code: 'DEPT_CD', label: '운영부서', icon: Building2 },
    { code: 'ASET_STAT_CD', label: '자산상태', icon: SlidersHorizontal },
    { code: 'AUDIT_STAT_CD', label: '재물조사상태', icon: ClipboardCheck },
    { code: 'ASET_CAT_CD', label: '자산분류', icon: Layers }
  ];

  // ROW ACTIONS (Right Pane)
  // 1. 행추가 (Add Row)
  const handleAddRow = () => {
    const maxOrder =
      detailRows.length > 0 ? Math.max(...detailRows.map((r) => r.order)) : 0;
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newRow: EditableDetailRow = {
      id: tempId,
      type: currentMasterCode.categoryType,
      masterCode: currentMasterCode.code,
      name: '',
      order: maxOrder + 1,
      isActive: true,
      description: '',
      isNew: true,
      isDirty: true
    };
    setDetailRows([...detailRows, newRow]);
    setSaveErrorMsg(null);
  };

  // Check if a category item is currently referenced by existing assets
  const checkRowAssetUsage = (row: EditableDetailRow): number => {
    if (row.isNew) return 0;
    // Check usageCounts state
    if (usageCounts[row.id] !== undefined && usageCounts[row.id] > 0) {
      return usageCounts[row.id];
    }
    // Directly check assets array
    const name = (row.name || '').trim();
    if (!name || !assets || assets.length === 0) return 0;

    const t = row.type;
    const m = row.masterCode;

    if (t === 'location' || m === 'ASET_LC_CD') {
      return assets.filter((a) => (a.자산위치 || '').trim() === name || (a.위치 || '').trim() === name).length;
    } else if (t === 'department' || m === 'DEPT_CD') {
      return assets.filter((a) => (a.운영부서 || '').trim() === name || (a.관리부서 || '').trim() === name).length;
    } else if (t === 'status' || m === 'ASET_STAT_CD') {
      return assets.filter((a) => (a.자산상태 || '').trim() === name).length;
    } else if (t === 'auditStatus' || m === 'AUDIT_STAT_CD') {
      return assets.filter((a) => (a.최근재물조사결과 || '').trim() === name).length;
    } else if (t === 'category' || m === 'ASET_CAT_CD') {
      return assets.filter((a) => (a.자산분류 || '').trim() === name).length;
    } else if (t === 'unit' || m === 'ASET_UNIT_CD') {
      return assets.filter((a) => (a.단위 || '').trim() === name).length;
    } else if (t === 'usage' || m === 'ASET_USG_CD') {
      return assets.filter((a) => (a.용도 || '').trim() === name).length;
    } else if (t === 'parking' || m === 'PKLOT_CD') {
      return assets.filter((a) => (a.주차위치 || '').trim() === name || (a.자산위치 || '').trim() === name).length;
    } else {
      return assets.filter((a) =>
        (a.자산위치 || '').trim() === name ||
        (a.용도 || '').trim() === name ||
        (a.단위 || '').trim() === name ||
        (a.품목 || '').trim() === name
      ).length;
    }
  };

  // 2. 행삭제 (Delete selected rows)
  const handleDeleteSelected = () => {
    // 1. Check if no rows are selected
    if (selectedRowIds.size === 0) {
      alert('삭제할 항목을 선택해 주세요.');
      setSaveErrorMsg('삭제할 항목을 선택해 주세요.');
      return;
    }

    // 2. Data Protection: Check if any selected item is currently used by assets
    const inUseItems: { row: EditableDetailRow; count: number }[] = [];
    for (const id of selectedRowIds) {
      const row = detailRows.find((r) => r.id === id);
      if (row) {
        const count = checkRowAssetUsage(row);
        if (count > 0) {
          inUseItems.push({ row, count });
        }
      }
    }

    if (inUseItems.length > 0) {
      const firstInUse = inUseItems[0];
      alert('등록된 자산에서 사용 중인 항목입니다. 사용 중지 기능을 이용해 주세요.');
      setSaveErrorMsg(`등록된 자산에서 사용 중인 항목입니다. 사용 중지 기능을 이용해 주세요. ([${firstInUse.row.name}] ${firstInUse.count}건 참조 중)`);
      setInUseWarning({
        itemName: firstInUse.row.name,
        count: firstInUse.count,
        itemId: firstInUse.row.id
      });
      return;
    }

    // 3. User Confirmation Dialog
    const count = selectedRowIds.size;
    const isConfirmed = window.confirm(
      `선택한 ${count}개 항목을 삭제하시겠습니까?\n([저장] 버튼을 클릭하면 최종 데이터베이스에 영구 반영됩니다.)`
    );
    if (!isConfirmed) {
      // 취소를 누르면 데이터가 변경되지 않아야 한다.
      return;
    }

    // 4. Perform Deletion
    const newlyDeleted: string[] = [];
    const remainingRows = detailRows.filter((r) => {
      if (selectedRowIds.has(r.id)) {
        if (!r.isNew) {
          newlyDeleted.push(r.id);
        }
        return false;
      }
      return true;
    });

    setDeletedRowIds((prev) => Array.from(new Set([...prev, ...newlyDeleted])));
    setDetailRows(remainingRows);
    setSelectedRowIds(new Set());
    setSaveErrorMsg(null);
    setSaveSuccessMsg(`선택한 ${count}개 항목이 삭제 목록에 지정되었습니다. [저장]을 눌러 최종 반영하세요.`);
    showToast(`선택한 ${count}개 항목이 목록에서 제거되었습니다. [저장]을 눌러 반영하세요.`);
  };

  // 2-1. 단일 행 삭제
  const handleDeleteSingleRow = (row: EditableDetailRow) => {
    if (!row.isNew) {
      const count = checkRowAssetUsage(row);
      if (count > 0) {
        alert('등록된 자산에서 사용 중인 항목입니다. 사용 중지 기능을 이용해 주세요.');
        setSaveErrorMsg(`[${row.name}] 등록된 자산에서 사용 중인 항목입니다. 사용 중지 기능을 이용해 주세요.`);
        setInUseWarning({
          itemName: row.name,
          count,
          itemId: row.id
        });
        return;
      }
    }

    const isConfirmed = window.confirm(
      `[${row.name || '선택한 항목'}]을(를) 삭제하시겠습니까?\n([저장] 버튼을 클릭하면 최종 데이터베이스에 영구 반영됩니다.)`
    );
    if (!isConfirmed) {
      return;
    }

    if (!row.isNew) {
      setDeletedRowIds((prev) => Array.from(new Set([...prev, row.id])));
    }
    setDetailRows((prev) => prev.filter((r) => r.id !== row.id));
    setSelectedRowIds((prev) => {
      const next = new Set(prev);
      next.delete(row.id);
      return next;
    });
    setSaveErrorMsg(null);
    setSaveSuccessMsg(`[${row.name || '항목'}]이(가) 삭제 목록에 지정되었습니다. [저장] 버튼을 눌러 확정해 주세요.`);
    showToast(`[${row.name || '항목'}]이(가) 목록에서 제거되었습니다.`);
  };

  // 3. 행취소 (Revert changes)
  const handleRevertChanges = () => {
    if (hasUnsavedChanges) {
      if (!confirm('저장하지 않은 모든 변경사항을 취소하고 원래 데이터로 되돌리시겠습니까?')) {
        return;
      }
    }
    syncDetailRowsFromCategories();
    setSaveSuccessMsg(null);
    setSaveErrorMsg(null);
  };

  // 4. 저장 (Batch Save)
  const handleSaveBatch = async () => {
    setSaveErrorMsg(null);
    setSaveSuccessMsg(null);

    // Validation 1: Blank names
    for (const row of detailRows) {
      if (!row.name || !row.name.trim()) {
        setSaveErrorMsg('상세항목명은 빈 값일 수 없습니다. 비어있는 항목을 입력하거나 삭제해 주세요.');
        return;
      }
    }

    // Validation 2: Duplicate names
    const nameSet = new Set<string>();
    for (const row of detailRows) {
      const lower = row.name.trim().toLowerCase();
      if (nameSet.has(lower)) {
        setSaveErrorMsg(`중복된 상세항목명 [${row.name.trim()}]이(가) 존재합니다. 고유한 명칭을 입력해 주세요.`);
        return;
      }
      nameSet.add(lower);
    }

    setIsSaving(true);
    try {
      const payload = {
        masterCode: currentMasterCode.code,
        categoryType: currentMasterCode.categoryType,
        items: detailRows.map((r, idx) => ({
          id: r.id,
          name: r.name.trim(),
          order: typeof r.order === 'number' ? r.order : idx + 1,
          isActive: r.isActive,
          description: r.description || ''
        })),
        deletedIds: deletedRowIds
      };

      const res = await batchSaveCategoryItems(payload);

      if (res.success) {
        setSaveSuccessMsg('자산코드 상세 항목이 성공적으로 저장되었습니다.');
        showToast(`[${currentMasterCode.name}] 항목이 저장되었습니다.`);
        await onCategoriesUpdated();
        // Reload usage counts
        const updatedUsage = await fetchCategoryUsageCounts();
        setUsageCounts(updatedUsage);
        setDeletedRowIds([]);
      } else {
        if (res.inUse) {
          setSaveErrorMsg(
            res.message || '비품 대장에서 사용 중인 항목은 삭제할 수 없습니다. 사용 여부를 N으로 변경해 주세요.'
          );
        } else {
          setSaveErrorMsg(res.message || '저장 중 오류가 발생했습니다.');
        }
      }
    } catch (err: any) {
      setSaveErrorMsg(`서버 통신 실패: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  // Inline field updates
  const handleUpdateRowName = (id: string, name: string) => {
    setDetailRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, name, isDirty: true } : r))
    );
  };

  const handleUpdateRowOrder = (id: string, orderVal: number) => {
    setDetailRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, order: orderVal, isDirty: true } : r))
    );
  };

  const handleToggleRowActive = (id: string) => {
    setDetailRows((prev) =>
      prev.map((r) => (r.id === id ? { ...r, isActive: !r.isActive, isDirty: true } : r))
    );
  };

  const handleMoveRow = (index: number, direction: 'up' | 'down') => {
    const newIdx = direction === 'up' ? index - 1 : index + 1;
    if (newIdx < 0 || newIdx >= detailRows.length) return;

    const copy = [...detailRows];
    const temp = copy[index];
    copy[index] = copy[newIdx];
    copy[newIdx] = temp;

    // Recalculate order numbers sequentially
    const updated = copy.map((r, i) => ({
      ...r,
      order: i + 1,
      isDirty: true
    }));

    setDetailRows(updated);
  };

  // Toggle select all
  const handleToggleSelectAll = () => {
    if (selectedRowIds.size === filteredDetailRows.length) {
      setSelectedRowIds(new Set());
    } else {
      setSelectedRowIds(new Set(filteredDetailRows.map((r) => r.id)));
    }
  };

  const handleToggleSelectRow = (id: string) => {
    const next = new Set(selectedRowIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedRowIds(next);
  };

  // Add Master Code Handler
  const handleCreateMasterCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddCodeError(null);

    const cleanCode = newCodeVal.trim().toUpperCase();
    const cleanName = newCodeName.trim();

    if (!cleanCode || !cleanName) {
      setAddCodeError('코드값과 코드명을 입력해 주세요.');
      return;
    }

    try {
      const res = await createMasterCode({
        code: cleanCode,
        name: cleanName,
        relatedMenu: newCodeMenu.trim(),
        description: newCodeDesc.trim(),
        categoryType: cleanCode.toLowerCase()
      });

      if (res.success && res.masterCode) {
        showToast(`새 자산코드 [${cleanCode}]가 등록되었습니다.`);
        await loadInitialServerData();
        setSelectedCode(cleanCode);
        setIsAddCodeOpen(false);
        setNewCodeVal('');
        setNewCodeName('');
        setNewCodeMenu('');
        setNewCodeDesc('');
      } else {
        setAddCodeError(res.message || '코드 등록 실패');
      }
    } catch (err: any) {
      setAddCodeError(err.message);
    }
  };

  // Change Admin Password Handler
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);

    if (newPassword.length < 6) {
      setPasswordMsg({ text: '새 비밀번호는 최소 6자 이상이어야 합니다.', isError: true });
      return;
    }
    if (newPassword !== newPasswordConfirm) {
      setPasswordMsg({ text: '새 비밀번호가 일치하지 않습니다.', isError: true });
      return;
    }

    setIsChangingPassword(true);
    try {
      const res = await changeAdminPassword(currentPassword, newPassword);
      if (res.success) {
        setPasswordMsg({ text: '관리자 비밀번호가 성공적으로 변경되었습니다.', isError: false });
        setCurrentPassword('');
        setNewPassword('');
        setNewPasswordConfirm('');
      } else {
        setPasswordMsg({ text: res.message || '비밀번호 변경 실패', isError: true });
      }
    } catch (err: any) {
      setPasswordMsg({ text: err.message, isError: true });
    } finally {
      setIsChangingPassword(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/65 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-7xl h-[92vh] max-h-[900px] flex flex-col border border-slate-200 overflow-hidden text-slate-800">
        {/* 1. Modal Top Header */}
        <div className="flex items-center justify-between px-6 py-3.5 bg-slate-900 text-white shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-white shadow-xs">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white tracking-tight">
                  사회복지관 관리자 모드
                </h2>
                <span className="text-[11px] bg-blue-500/20 text-blue-300 border border-blue-400/30 px-2 py-0.5 rounded-full font-semibold">
                  자산코드 & 분류체계 통합관리
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                인증된 관리자: <strong className="text-slate-200">{adminUser?.name || '최고관리자'}</strong> (서버 실시간 동기화)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveMainTab('codeManager')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                activeMainTab === 'codeManager'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              자산코드 관리
            </button>
            <button
              onClick={() => setActiveMainTab('databaseManager')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                activeMainTab === 'databaseManager'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Database className="w-3.5 h-3.5 text-emerald-400" />
              데이터베이스 관리
            </button>
            <button
              onClick={() => setActiveMainTab('security')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                activeMainTab === 'security'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              보안 및 계정 관리
            </button>
            <div className="h-4 w-px bg-slate-700 mx-1"></div>
            <button
              onClick={onLogout}
              className="px-2.5 py-1.5 text-rose-300 hover:bg-rose-950/40 rounded-lg text-xs font-semibold flex items-center gap-1 transition"
              title="관리자 로그아웃"
            >
              <LogOut className="w-3.5 h-3.5" />
              로그아웃
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 2. Quick Code Shortcuts Bar (When in codeManager mode) */}
        {activeMainTab === 'codeManager' && (
          <div className="bg-slate-100 border-b border-slate-200 px-6 py-2 flex items-center justify-between gap-3 overflow-x-auto shrink-0 no-scrollbar">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-[11px] font-bold text-slate-500 mr-1 shrink-0 flex items-center gap-1">
                <SlidersHorizontal className="w-3 h-3 text-slate-400" />
                분류 바로가기:
              </span>
              {quickCodeButtons.map((btn) => {
                const Icon = btn.icon;
                const isSelected = selectedCode === btn.code;
                const count = categories.filter((c) => {
                  if (c.masterCode) return c.masterCode === btn.code;
                  const foundM = masterCodes.find((m) => m.code === btn.code);
                  return foundM ? c.type === foundM.categoryType : false;
                }).length;

                return (
                  <button
                    key={btn.code}
                    onClick={() => {
                      if (hasUnsavedChanges) {
                        if (!confirm('저장하지 않은 변경사항이 있습니다. 이동하시겠습니까? (이동 시 미저장 내역은 취소됩니다)')) {
                          return;
                        }
                      }
                      setSelectedCode(btn.code);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition shrink-0 ${
                      isSelected
                        ? 'bg-blue-600 text-white font-bold shadow-xs'
                        : 'bg-white text-slate-700 hover:bg-slate-200 border border-slate-300/70'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{btn.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                        isSelected
                          ? 'bg-blue-800 text-blue-100'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              onClick={() => setIsAddCodeOpen(true)}
              className="px-2.5 py-1 bg-white hover:bg-slate-50 text-blue-700 border border-blue-300 rounded-lg text-xs font-bold flex items-center gap-1 shrink-0 transition shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              신규 코드 추가
            </button>
          </div>
        )}

        {/* 3. Main Body */}
        {activeMainTab === 'codeManager' ? (
          <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
            {/* LEFT PANE: Master Codes Table (자산코드 목록) */}
            <div className="w-full md:w-[380px] lg:w-[420px] bg-slate-50 border-r border-slate-200 flex flex-col shrink-0">
              {/* Left Pane Search Bar */}
              <div className="p-3 border-b border-slate-200 bg-white">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Boxes className="w-4 h-4 text-blue-600" />
                    자산코드 목록 (마스터 코드)
                  </h3>
                  <span className="text-[11px] font-semibold text-slate-500">
                    총 {masterCodes.length}개 코드
                  </span>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={masterCodeSearch}
                    onChange={(e) => setMasterCodeSearch(e.target.value)}
                    placeholder="코드값 또는 코드명 검색..."
                    className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Master Codes Table */}
              <div className="flex-1 overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 text-slate-600 font-bold sticky top-0 border-b border-slate-200 shadow-2xs z-10">
                    <tr>
                      <th className="py-2 px-2.5 w-10 text-center">번호</th>
                      <th className="py-2 px-2.5">코드값</th>
                      <th className="py-2 px-2.5">코드명</th>
                      <th className="py-2 px-2 w-7"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 bg-white">
                    {filteredMasterCodes.map((m, idx) => {
                      const isSelected = selectedCode === m.code;
                      const itemCount = categories.filter((c) => {
                        if (c.masterCode) return c.masterCode === m.code;
                        return c.type === m.categoryType;
                      }).length;

                      return (
                        <tr
                          key={m.code}
                          onClick={() => {
                            if (selectedCode === m.code) return;
                            if (hasUnsavedChanges) {
                              if (
                                !confirm(
                                  '저장하지 않은 변경사항이 있습니다. 다른 코드로 이동하시겠습니까? (이동 시 미저장 내역은 취소됩니다)'
                                )
                              ) {
                                return;
                              }
                            }
                            setSelectedCode(m.code);
                          }}
                          className={`cursor-pointer transition ${
                            isSelected
                              ? 'bg-blue-50 text-blue-900 font-semibold border-l-4 border-l-blue-600'
                              : 'hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <td className="py-2 px-2.5 text-center text-slate-400 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-2.5">
                            <span className="font-mono text-xs font-bold text-blue-700 block">
                              {m.code}
                            </span>
                            <span className="text-[10px] text-slate-400 line-clamp-1 block">
                              {m.relatedMenu}
                            </span>
                          </td>
                          <td className="py-2 px-2.5">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-semibold">{m.name}</span>
                              <span
                                className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold tabular-nums ${
                                  isSelected
                                    ? 'bg-blue-200 text-blue-900'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                                title="등록된 상세 항목 수"
                              >
                                {itemCount}
                              </span>
                            </div>
                          </td>
                          <td className="py-2 px-2 text-center text-slate-400">
                            {isSelected && <ChevronRight className="w-3.5 h-3.5 text-blue-600" />}
                          </td>
                        </tr>
                      );
                    })}

                    {filteredMasterCodes.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-400 text-xs">
                          검색된 자산코드가 없습니다.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Left Pane Footer Info */}
              <div className="p-2.5 bg-slate-100 border-t border-slate-200 text-[11px] text-slate-500 flex items-center justify-between">
                <span>표준 자산코드 관리 구조 적용됨</span>
                <span className="font-bold text-blue-700">실시간 연동 활성</span>
              </div>
            </div>

            {/* RIGHT PANE: Detail Items Table (자산코드 상세 항목) */}
            <div className="flex-1 flex flex-col min-h-0 bg-white">
              {/* Selected Master Code Header & Action Buttons */}
              <div className="p-4 border-b border-slate-200 bg-slate-50/70">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-xs bg-blue-100 text-blue-800 border border-blue-300 px-2 py-0.5 rounded">
                        {currentMasterCode.code}
                      </span>
                      <h3 className="text-sm font-bold text-slate-900">
                        {currentMasterCode.name} 상세 항목
                      </h3>
                      <span className="text-[11px] text-slate-500 font-semibold">
                        (총 {detailRows.length}개)
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                      <Info className="w-3.5 h-3.5 text-slate-400" />
                      연관 시스템 경로: <span className="font-semibold text-slate-700">{currentMasterCode.relatedMenu}</span>
                    </p>
                  </div>

                  {/* Top Action Buttons (행추가 / 행삭제 / 행취소 / 저장) */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAddRow}
                      className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold flex items-center gap-1 transition shadow-2xs"
                    >
                      <Plus className="w-3.5 h-3.5 text-blue-600" />
                      행추가
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteSelected}
                      title={selectedRowIds.size > 0 ? `선택된 ${selectedRowIds.size}개 항목 삭제` : '삭제할 항목을 선택해 주세요'}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition shadow-2xs cursor-pointer ${
                        selectedRowIds.size > 0
                          ? 'bg-rose-50 text-rose-700 border border-rose-300 hover:bg-rose-100'
                          : 'bg-white text-slate-600 border border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      <Trash2 className={`w-3.5 h-3.5 ${selectedRowIds.size > 0 ? 'text-rose-600' : 'text-slate-500'}`} />
                      행삭제 {selectedRowIds.size > 0 ? `(${selectedRowIds.size})` : ''}
                    </button>
                    <button
                      type="button"
                      onClick={handleRevertChanges}
                      disabled={!hasUnsavedChanges}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition shadow-2xs ${
                        hasUnsavedChanges
                          ? 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
                          : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                      }`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      행취소
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveBatch}
                      disabled={isSaving}
                      className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition shadow-xs disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {isSaving ? '저장 중...' : '저장'}
                    </button>
                  </div>
                </div>

                {/* Sub-bar: Search within detail items & Status feedback */}
                <div className="mt-3 pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={detailSearch}
                      onChange={(e) => setDetailSearch(e.target.value)}
                      placeholder="상세항목명 검색..."
                      className="w-full pl-8 pr-3 py-1 bg-white border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>

                  <div className="flex items-center gap-3">
                    {hasUnsavedChanges && (
                      <span className="text-amber-600 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded text-[11px] font-bold flex items-center gap-1 animate-pulse">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        미저장 변경사항이 있습니다. [저장] 버튼을 눌러주세요.
                      </span>
                    )}
                    {saveSuccessMsg && (
                      <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded text-[11px] font-semibold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        {saveSuccessMsg}
                      </span>
                    )}
                    {saveErrorMsg && (
                      <span className="text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded text-[11px] font-semibold flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                        {saveErrorMsg}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Detail Items ERP Table */}
              <div className="flex-1 overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0 border-b border-slate-300 shadow-2xs z-10">
                    <tr>
                      <th className="py-2.5 px-3 w-10 text-center">
                        <label className="flex items-center justify-center cursor-pointer m-0">
                          <input
                            type="checkbox"
                            checked={filteredDetailRows.length > 0 && selectedRowIds.size === filteredDetailRows.length}
                            onChange={handleToggleSelectAll}
                            aria-label="전체 항목 선택"
                            className="w-4 h-4 text-blue-600 bg-white border-slate-300 rounded cursor-pointer focus:ring-blue-500 focus:ring-offset-0"
                          />
                        </label>
                      </th>
                      <th className="py-2.5 px-2.5 w-12 text-center">번호</th>
                      <th className="py-2.5 px-3">
                        상세항목명 <span className="text-rose-500">*</span>
                      </th>
                      <th className="py-2.5 px-3 w-28 text-center">정렬순서</th>
                      <th className="py-2.5 px-3 w-28 text-center">사용여부</th>
                      <th className="py-2.5 px-3 w-28 text-center">사용 자산 수</th>
                      <th className="py-2.5 px-3 w-28 text-center">순서 / 삭제</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {filteredDetailRows.map((row, idx) => {
                      const isSelected = selectedRowIds.has(row.id);
                      const usage = usageCounts[row.id] || 0;

                      return (
                        <tr
                          key={row.id}
                          className={`transition ${
                            isSelected
                              ? 'bg-blue-50/60'
                              : row.isDirty
                              ? 'bg-amber-50/40'
                              : 'hover:bg-slate-50/80'
                          }`}
                        >
                          {/* Checkbox */}
                          <td
                            className="py-2 px-3 text-center cursor-pointer select-none"
                            onClick={(e) => {
                              if ((e.target as HTMLElement).tagName !== 'INPUT') {
                                handleToggleSelectRow(row.id);
                              }
                            }}
                          >
                            <label className="flex items-center justify-center cursor-pointer m-0">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleSelectRow(row.id)}
                                aria-label={`${row.name || '항목'} 선택`}
                                className="w-4 h-4 text-blue-600 bg-white border-slate-300 rounded cursor-pointer focus:ring-blue-500 focus:ring-offset-0"
                              />
                            </label>
                          </td>

                          {/* No. */}
                          <td className="py-2 px-2.5 text-center text-slate-400 tabular-nums font-mono">
                            {idx + 1}
                          </td>

                          {/* Detail Item Name (Direct Input) */}
                          <td className="py-1.5 px-3">
                            <input
                              type="text"
                              value={row.name}
                              onChange={(e) => handleUpdateRowName(row.id, e.target.value)}
                              placeholder="상세항목명 입력..."
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50"
                            />
                            {row.isNew && (
                              <span className="text-[10px] text-blue-600 font-bold mt-0.5 block">
                                * 신규 추가 항목
                              </span>
                            )}
                          </td>

                          {/* Sort Order (Direct Input) */}
                          <td className="py-1.5 px-3 text-center">
                            <input
                              type="number"
                              min="1"
                              value={row.order}
                              onChange={(e) =>
                                handleUpdateRowOrder(row.id, Number(e.target.value) || 1)
                              }
                              className="w-16 px-2 py-1.5 border border-slate-300 rounded-lg text-xs text-center font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 mx-auto"
                            />
                          </td>

                          {/* Active Y/N Switch */}
                          <td className="py-1.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleRowActive(row.id)}
                              className={`px-3 py-1 rounded-md text-xs font-bold transition inline-flex items-center gap-1 cursor-pointer ${
                                row.isActive
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-emerald-200'
                                  : 'bg-slate-200 text-slate-600 border border-slate-300 hover:bg-slate-300'
                              }`}
                              title={
                                row.isActive
                                  ? '사용 중: 신규 등록 및 변경 시 선택 가능'
                                  : '사용 중지: 과거 내역은 유지되며 신규 선택에서 제외됨'
                              }
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  row.isActive ? 'bg-emerald-600' : 'bg-slate-400'
                                }`}
                              />
                              {row.isActive ? 'Y (사용)' : 'N (중지)'}
                            </button>
                          </td>

                          {/* Asset Usage Count */}
                          <td className="py-1.5 px-3 text-center">
                            {usage > 0 ? (
                              <span className="text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                                {usage}건 사용
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400">미사용</span>
                            )}
                          </td>

                          {/* Up/Down Quick Move & Delete */}
                          <td className="py-1.5 px-3 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveRow(idx, 'up')}
                                className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                                title="위로 이동"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === detailRows.length - 1}
                                onClick={() => handleMoveRow(idx, 'down')}
                                className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                                title="아래로 이동"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSingleRow(row)}
                                className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition cursor-pointer"
                                title="이 행 삭제"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredDetailRows.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-slate-400 text-xs">
                          {detailSearch
                            ? '검색된 상세 항목이 없습니다.'
                            : '등록된 상세 항목이 없습니다. 상단의 [행추가] 버튼을 눌러 추가하세요.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Right Pane Footer Summary & Help */}
              <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-600 gap-2 shrink-0">
                <div className="flex items-center gap-4">
                  <span>
                    총 <strong className="text-slate-900">{detailRows.length}</strong>개 항목
                  </span>
                  <span>
                    사용 중:{' '}
                    <strong className="text-emerald-700">
                      {detailRows.filter((r) => r.isActive).length}
                    </strong>
                    개
                  </span>
                  <span>
                    사용 중지:{' '}
                    <strong className="text-slate-500">
                      {detailRows.filter((r) => !r.isActive).length}
                    </strong>
                    개
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-400">
                    * 상세항목을 '사용 중지'해도 기존에 등록된 비품의 분류는 유지됩니다.
                  </span>
                  <button
                    type="button"
                    onClick={handleSaveBatch}
                    disabled={isSaving}
                    className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition shadow-xs disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    저장하기
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : activeMainTab === 'databaseManager' ? (
          <DatabaseManagerView
            assets={assets}
            auditRecords={auditRecords}
            auditSessions={auditSessions}
            moveRecords={moveRecords}
            disposalRecords={disposalRecords}
            assetHistories={assetHistories}
            onRefreshAll={onRefreshAll || (async () => {})}
            showToast={showToast}
          />
        ) : (
          /* SECURITY & PASSWORD TAB */
          <div className="flex-1 p-8 overflow-y-auto max-w-xl mx-auto w-full">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
              <div className="flex items-center gap-3 pb-4 border-b border-slate-200">
                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 font-bold">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">관리자 계정 보안 설정</h3>
                  <p className="text-xs text-slate-500">
                    사회복지관 비품·재물조사 관리자 로그인 비밀번호를 변경합니다.
                  </p>
                </div>
              </div>

              <form onSubmit={handleChangePassword} className="mt-5 space-y-4 text-xs">
                {passwordMsg && (
                  <div
                    className={`p-3 rounded-xl border flex items-center gap-2 ${
                      passwordMsg.isError
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}
                  >
                    {passwordMsg.isError ? (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    ) : (
                      <Check className="w-4 h-4 shrink-0" />
                    )}
                    <span>{passwordMsg.text}</span>
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    현재 비밀번호 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="현재 비밀번호를 입력하세요"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    새 비밀번호 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="최소 6자 이상의 새 비밀번호"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    새 비밀번호 확인 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPasswordConfirm}
                    onChange={(e) => setNewPasswordConfirm(e.target.value)}
                    placeholder="새 비밀번호를 한 번 더 입력하세요"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isChangingPassword}
                    className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold flex items-center justify-center gap-1.5 transition shadow-xs disabled:opacity-50"
                  >
                    <KeyRound className="w-4 h-4" />
                    {isChangingPassword ? '변경 처리 중...' : '비밀번호 변경 확정'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* 4. In-Use Warning Modal */}
      {inUseWarning && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/70">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-3 text-amber-600 mb-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <h4 className="text-base font-bold text-slate-900">사용 중인 분류 항목 삭제 불가</h4>
                <p className="text-xs text-amber-700 font-bold mt-0.5">
                  등록된 자산에서 사용 중인 항목입니다. 사용 중지 기능을 이용해 주세요.
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed mb-4">
              선택한 <strong className="text-blue-700">[{inUseWarning.itemName}]</strong> 항목은 현재 비품 대장에서{' '}
              <strong className="text-rose-600 font-bold">{inUseWarning.count}건</strong>의 비품에 등록되어 사용 중입니다.
              <br />
              과거 데이터의 무결성과 재물조사 대장 보존을 위해 완전 삭제 대신{' '}
              <span className="font-bold text-slate-900">'사용 중지(N)'</span>로 변경해 주시기 바랍니다.
            </p>

            <div className="flex items-center justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setInUseWarning(null)}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition"
              >
                확인 및 닫기
              </button>
              <button
                type="button"
                onClick={() => {
                  handleUpdateRowName(inUseWarning.itemId, inUseWarning.itemName);
                  setDetailRows((prev) =>
                    prev.map((r) =>
                      r.id === inUseWarning.itemId ? { ...r, isActive: false, isDirty: true } : r
                    )
                  );
                  setInUseWarning(null);
                  showToast(`[${inUseWarning.itemName}] 사용 상태가 '중지(N)'로 변경되었습니다. [저장]을 눌러 확정하세요.`);
                }}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-xl transition shadow-xs"
              >
                '사용 중지(N)'로 변경
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Add Master Code Modal */}
      {isAddCodeOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/70">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Boxes className="w-5 h-5 text-blue-600" />
                <h4 className="text-sm font-bold text-slate-900">신규 자산코드 추가</h4>
              </div>
              <button
                onClick={() => setIsAddCodeOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateMasterCode} className="mt-4 space-y-3 text-xs">
              {addCodeError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg">
                  {addCodeError}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  코드값 (영문 대문자/언더바) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newCodeVal}
                  onChange={(e) => setNewCodeVal(e.target.value.toUpperCase())}
                  placeholder="예: PROGRAM_CD, DONOR_CD"
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono text-xs focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  코드명 <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newCodeName}
                  onChange={(e) => setNewCodeName(e.target.value)}
                  placeholder="예: 후원처구분코드, 사업분류코드"
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  관련 메뉴(항목)
                </label>
                <input
                  type="text"
                  value={newCodeMenu}
                  onChange={(e) => setNewCodeMenu(e.target.value)}
                  placeholder="예: 고정자산관리 > 자산상세정보"
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">코드 설명</label>
                <textarea
                  rows={2}
                  value={newCodeDesc}
                  onChange={(e) => setNewCodeDesc(e.target.value)}
                  placeholder="코드의 관리 목적이나 사용 규칙"
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAddCodeOpen(false)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold"
                >
                  취소
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold shadow-xs"
                >
                  추가 확정
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
