import { assetsForSession, recordsForSession, latestAuditRecords } from '../shared/auditScope';
import { acquisitionYearOf, NO_ACQUISITION_DATE } from '../shared/acquisitionYear';
import { removeRoundAssets, fetchInventoryState } from './services/api';
import { refreshStorageIdentity } from './services/api';
import { koreaDate } from '../shared/koreaDate';
import { SaveStatusBanner } from './components/SaveStatusBanner';
import { mergePendingAudits } from './services/auditHistory';
import { receiptMessage, subscribeSaveStatus, pendingWrites, reportServerReadStatus, type SaveReceipt } from './services/saveQueue';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  Filter,
  RotateCcw,
  FileSpreadsheet,
  Download,
  Upload,
  Plus,
  Camera,
  FolderKanban,
  CheckCircle2,
  AlertTriangle,
  Wrench,
  Trash2,
  Clock,
  Eye,
  ArrowRightLeft,
  ClipboardCheck,
  Check,
  Layers,
  Database,
  Building2,
  MapPin,
  Tag,
  LayoutGrid,
  List,
  QrCode,
  Printer,
  HelpCircle,
  Smartphone,
  Monitor,
  FileText,
  ShieldCheck,
  Settings,
  Edit,
  History
} from 'lucide-react';
import {
  Asset,
  AuditRecord,
  AuditSession,
  MoveRecord,
  DisposalRecord,
  AuditResultType,
  LEGACY_13_COLUMNS,
  ManagedCategoryItem,
  AdminUser,
  AssetEditHistory,
  AssetChangeType,
  AssetFieldChange
} from './types';
import {
  getAllAssets,
  putAsset,
  putAssetsBatch,
  syncReplaceAllAssets,
  deleteAsset,
  deleteAssetsBatch,
  getAllAuditSessions,
  putAuditSession,
  getAllAuditRecords,
  putAuditRecord,
  cacheAuditRecords,
  cacheAuditRecord,
  getAllMoveRecords,
  putMoveRecord,
  getAllDisposalRecords,
  putDisposalRecord,
  getAllAssetHistories,
  putAssetHistory,
  putAssetHistoriesBatch,
  seedSampleData,
  clearSampleDataOnly,
  clearAllAssetsOnly,
  clearAllDatabase,
  getAssetByCode,
  renameAssetCode,
  SAMPLE_ASSET_CODES
} from './db/indexedDb';
import * as XLSX from 'xlsx';
import {
  exportToLegacyExcel,
  exportOfficialAuditResultExcel,
  generateFixedAssetWorkbook,
  exportDisposedAssetsExcel,
  exportAssetEditHistoryExcel
} from './utils/excelUtils';
import {
  ExcelDownloadOptionModal,
  ExcelDownloadOption
} from './components/ExcelDownloadOptionModal';
import {
  saveAssetsToStorage,
  loadAssetsFromStorage,
  saveAuditRecordsToStorage,
  loadAuditRecordsFromStorage,
  saveSessionsToStorage,
  loadSessionsFromStorage,
  saveMoveRecordsToStorage,
  loadMoveRecordsFromStorage,
  saveDisposalRecordsToStorage,
  loadDisposalRecordsFromStorage,
  saveAssetHistoriesToStorage,
  loadAssetHistoriesFromStorage
} from './utils/localStorageManager';
import { downloadStandaloneHtml } from './utils/standaloneHtmlGenerator';
import {
  fetchCategories,
  checkAdminAuth,
  syncInitialDataToServer,
  syncAssetToServer,
  syncAssetsBatchToServer,
  deleteAssetFromServer,
  deleteAssetsBatchFromServer,
  fetchAssetsFromServer,
  clearSampleAssetsFromServer,
  clearAllAssetsFromServer,
  syncAuditRecordToServer,
  syncAuditRecordsToServer,
  syncAuditSessionToServer,
  deleteAuditSessionFromServer,
  syncMoveRecordToServer,
  syncDisposalRecordToServer,
  fetchAuditRecordsFromServer,
  fetchAuditSessionsFromServer,
  fetchMoveRecordsFromServer,
  fetchDisposalRecordsFromServer,
  fetchAssetHistoriesFromServer,
  syncAssetHistoryToServer,
  syncAssetHistoriesBatchToServer,
  sendSyncLog,
  fetchDatabaseStatus,
  sendAuditToGoogleSheetApi,
  fetchGoogleSheetAssets,
  syncAssetToGoogleSheet
} from './services/api';

import { ScannerModal } from './components/ScannerModal';
import { AssetDetailModal } from './components/AssetDetailModal';
import { AssetFormModal } from './components/AssetFormModal';
import { MoveModal } from './components/MoveModal';
import { DisposalModal } from './components/DisposalModal';
import { AuditDirectModal } from './components/AuditDirectModal';
import { BulkAuditModal, type BulkAuditPayload } from './components/BulkAuditModal';
import { AcquisitionYearFilter } from './components/AcquisitionYearFilter';
import { AuditSessionManager } from './components/AuditSessionManager';
import { ExcelUploadModal } from './components/ExcelUploadModal';
import { LocationMapView } from './components/LocationMapView';
import { QrLabelPrintModal } from './components/QrLabelPrintModal';
import { QrUsageGuide } from './components/QrUsageGuide';
import { FixedAssetExportModal } from './components/FixedAssetExportModal';
import { AnnualAuditReportModal } from './components/AnnualAuditReportModal';
import { MobileBottomNav, MobileTab } from './components/MobileBottomNav';
import { MobileFieldAuditSheet } from './components/MobileFieldAuditSheet';
import { MobileAssetCard } from './components/MobileAssetCard';
import { MobileView } from './components/MobileView';
import { AdminLoginModal } from './components/AdminLoginModal';
import { AdminSettingsModal } from './components/AdminSettingsModal';
import { AssetHistoryModal } from './components/AssetHistoryModal';

export default function App() {
  // Database States (Hydrated immediately from browser localStorage for instant rendering)
  const [masterAssets, setAssets] = useState<Asset[]>(() => loadAssetsFromStorage() || []);
  const [sessions, setSessions] = useState<AuditSession[]>(() => loadSessionsFromStorage() || []);
  const [selectedSessionId, setSelectedSessionId] = useState(() => localStorage.getItem('BANPO_SELECTED_ROUND_V1') || '');
  const activeSession = sessions.find(s => s.id === selectedSessionId) || null;
  const setActiveSession = (session: AuditSession | null) => {
    const id = session?.id || '';
    localStorage.setItem('BANPO_SELECTED_ROUND_V1', id);
    setSelectedSessionId(id);
    void refreshData();
  };
  const [allAuditRecords, setAllAuditRecords] = useState<AuditRecord[]>(() => loadAuditRecordsFromStorage() || []);
  const assets = useMemo(() => assetsForSession(masterAssets, allAuditRecords, activeSession?.id || null), [masterAssets, allAuditRecords, activeSession?.id]);
  const roundRecords = useMemo(() => recordsForSession(masterAssets, allAuditRecords, activeSession?.id || null), [masterAssets, allAuditRecords, activeSession?.id]);
  const lookupRoundAsset = async (code: string) => {
    const asset = masterAssets.find(a => a.자산코드 === code);
    return assets.find(a => a.자산코드 === code) || null;
  };
  const [allMoveRecords, setAllMoveRecords] = useState<MoveRecord[]>(() => loadMoveRecordsFromStorage() || []);
  const [allDisposalRecords, setAllDisposalRecords] = useState<DisposalRecord[]>(() => loadDisposalRecordsFromStorage() || []);
  const [assetHistories, setAssetHistories] = useState<AssetEditHistory[]>(() => loadAssetHistoriesFromStorage() || []);
  const [isLoading, setIsLoading] = useState(false);

  // Managed Categories State from Server
  const [managedCategories, setManagedCategories] = useState<ManagedCategoryItem[]>([]);

  // Admin Auth State
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(false);
  const [isAdminLoginOpen, setIsAdminLoginOpen] = useState(false);
  const [isAdminSettingsOpen, setIsAdminSettingsOpen] = useState(false);

  // Search, Filters & Sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedLocation, setSelectedLocation] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedAuditResult, setSelectedAuditResult] = useState('');
  const [selectedAcquisitionYears, setSelectedAcquisitionYears] = useState<string[]>([]);
  const [sortOption, setSortOption] = useState<
    'code_asc' | 'name_asc' | 'audit_none_first' | 'audit_oldest' | 'audit_newest' | 'amount_desc'
  >('code_asc');

  // Checkbox selections for bulk actions
  const [selectedCodes, setSelectedCodes] = useState<Set<string>>(new Set());

  // View Mode: 'table' (대장 목록 뷰) | 'map' (위치별 지도 뷰)
  const [viewMode, setViewMode] = useState<'table' | 'map'>('table');

  // Modal States
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [detailAsset, setDetailAsset] = useState<Asset | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formAsset, setFormAsset] = useState<Asset | null>(null);
  const [formPrefillCode, setFormPrefillCode] = useState('');
  const [formPrefillLocation, setFormPrefillLocation] = useState('');

  const [isMoveOpen, setIsMoveOpen] = useState(false);
  const [moveAsset, setMoveAsset] = useState<Asset | null>(null);

  const [isDisposalOpen, setIsDisposalOpen] = useState(false);
  const [disposalAsset, setDisposalAsset] = useState<Asset | null>(null);

  const [isAuditDirectOpen, setIsAuditDirectOpen] = useState(false);
  const [auditDirectAsset, setAuditDirectAsset] = useState<Asset | null>(null);
  const [isBulkAuditOpen, setIsBulkAuditOpen] = useState(false);

  const [isSessionManagerOpen, setIsSessionManagerOpen] = useState(false);
  const [isExcelUploadOpen, setIsExcelUploadOpen] = useState(false);
  const [isFixedAssetExportOpen, setIsFixedAssetExportOpen] = useState(false);
  const [isAnnualReportOpen, setIsAnnualReportOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);

  // 엑셀 다운로드 옵션 선택 모달 State (선택창: 폐기 제외 / 전체 포함)
  const [downloadOptionConfig, setDownloadOptionConfig] = useState<{
    isOpen: boolean;
    feature: 'fixedAsset' | 'auditResult';
    featureTitle: string;
    sourceAssets: Asset[];
  } | null>(null);

  // QR Print Modal States
  const [isQrPrintOpen, setIsQrPrintOpen] = useState(false);
  const [qrPrintAssets, setQrPrintAssets] = useState<Asset[]>([]);
  const [showUsageGuide, setShowUsageGuide] = useState(true);

  // Layout Mode: 'auto' | 'mobile' | 'desktop'
  const [layoutMode, setLayoutMode] = useState<'auto' | 'mobile' | 'desktop'>('auto');
  const [windowWidth, setWindowWidth] = useState<number>(
    typeof window !== 'undefined' ? window.innerWidth : 1024
  );
  const [mobileTab, setMobileTab] = useState<MobileTab>('home');
  const [mobileDirectCode, setMobileDirectCode] = useState<string | null>(null);
  const [mobileAuditFilter, setMobileAuditFilter] = useState<'uninspected' | 'audited'>('uninspected');

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const isMobile = layoutMode === 'mobile' || (layoutMode === 'auto' && windowWidth < 768);

  const handleOpenQrPrint = (targetAssets: Asset[]) => {
    if (targetAssets.length === 0) {
      showToast('인쇄할 비품을 선택해 주세요.');
      return;
    }
    setQrPrintAssets(targetAssets);
    setIsQrPrintOpen(true);
  };

  // Toast Notification
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);

  };
  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);


  useEffect(() => {
    setSelectedCodes(new Set());
    setSearchQuery(''); setSelectedAuditResult('');
    setSelectedAcquisitionYears([]); setIsBulkAuditOpen(false);
    setIsDetailOpen(false); setIsFormOpen(false); setIsMoveOpen(false); setIsDisposalOpen(false);
    setIsAuditDirectOpen(false); setIsScannerOpen(false); setIsExcelUploadOpen(false);
    setIsAnnualReportOpen(false); setIsFixedAssetExportOpen(false); setIsQrPrintOpen(false);
    setDownloadOptionConfig(null); setMobileDirectCode(null);
  }, [selectedSessionId]);

  // Load categories from server
  const loadCategories = async () => {
    try {
      const res = await fetchCategories();
      if (res.success && Array.isArray(res.categories)) {
        setManagedCategories(res.categories);
      }
    } catch (err) {
      console.warn('Failed to load categories:', err);
    }
  };

  // Initial Data Load & Hydration
  // Initial Data Load & Hydration (Server-Authoritative Multi-Device Persistence)
  const refreshVersion = useRef(0);
  const refreshData = async () => {
    const version = ++refreshVersion.current;
    try {
      setIsLoading(true);
      await refreshStorageIdentity().catch(() => {});

      const inventory = await fetchInventoryState();
      // 1. Fetch from server first (Authoritative persistent source for all devices)
      const [
        serverAuditsRes,
        serverSessionsRes,
        serverMovesRes,
        serverDisposalsRes,
        serverHistoriesRes,
        serverAssetsRes
      ] = await Promise.all([
        Promise.resolve({ success: inventory.success, records: inventory.records }),
        Promise.resolve({ success: inventory.success, sessions: inventory.sessions }),
        fetchMoveRecordsFromServer().catch(() => ({ success: false, records: [] })),
        fetchDisposalRecordsFromServer().catch(() => ({ success: false, records: [] })),
        fetchAssetHistoriesFromServer().catch(() => ({ success: false, histories: [] })),
        Promise.resolve({ success: inventory.success, assets: inventory.assets })
      ]);

      if (version !== refreshVersion.current) return;
      // 1-1. Audit Records (Accumulative - server first, fallback to storage)
      reportServerReadStatus(serverAuditsRes.success && serverAssetsRes.success);
      let finalAudits: AuditRecord[] = [];
      if (serverAuditsRes.success && Array.isArray(serverAuditsRes.records)) {
        finalAudits = serverAuditsRes.records;
      } else {
        const localAudits = await getAllAuditRecords();
        const storedAudits = loadAuditRecordsFromStorage();
        finalAudits = storedAudits && storedAudits.length >= localAudits.length ? storedAudits : localAudits;
      }
      finalAudits = mergePendingAudits(finalAudits);
      await cacheAuditRecords(finalAudits);
      setAllAuditRecords(finalAudits);
      saveAuditRecordsToStorage(finalAudits);

      // 1-2. Audit Sessions
      let finalSessions: AuditSession[] = [];
      if (serverSessionsRes.success && Array.isArray(serverSessionsRes.sessions)) {
        finalSessions = serverSessionsRes.sessions;
      } else {
        const localSessions = await getAllAuditSessions();
        const storedSessions = loadSessionsFromStorage();
        finalSessions = storedSessions && storedSessions.length >= localSessions.length ? storedSessions : localSessions;
      }
      setSessions(finalSessions);
      // Refresh data without replacing the user-selected round.
      saveSessionsToStorage(finalSessions);

      // 1-3. Move Records
      let finalMoves: MoveRecord[] = [];
      if (serverMovesRes.success && Array.isArray(serverMovesRes.records)) {
        finalMoves = serverMovesRes.records;
      } else {
        const localMoves = await getAllMoveRecords();
        const storedMoves = loadMoveRecordsFromStorage();
        finalMoves = storedMoves && storedMoves.length >= localMoves.length ? storedMoves : localMoves;
      }
      setAllMoveRecords(finalMoves);
      saveMoveRecordsToStorage(finalMoves);

      // 1-4. Disposal Records
      let finalDisposals: DisposalRecord[] = [];
      if (serverDisposalsRes.success && Array.isArray(serverDisposalsRes.records)) {
        finalDisposals = serverDisposalsRes.records;
      } else {
        const localDisposals = await getAllDisposalRecords();
        const storedDisposals = loadDisposalRecordsFromStorage();
        finalDisposals = storedDisposals && storedDisposals.length >= localDisposals.length ? storedDisposals : localDisposals;
      }
      setAllDisposalRecords(finalDisposals);
      saveDisposalRecordsToStorage(finalDisposals);

      // 1-5. Edit Histories
      let mergedHistories: AssetEditHistory[] = [];
      if (serverHistoriesRes.success && Array.isArray(serverHistoriesRes.histories)) {
        mergedHistories = serverHistoriesRes.histories;
      } else {
        const localHistories = await getAllAssetHistories();
        const storedHistories = loadAssetHistoriesFromStorage();
        mergedHistories = storedHistories && storedHistories.length >= localHistories.length ? storedHistories : localHistories;
      }

      // Server is authoritative, including an intentionally empty inventory.
      let currentAllAssets: Asset[] = [];
      if (serverAssetsRes.success) {
        currentAllAssets = serverAssetsRes.assets;
        await syncReplaceAllAssets(currentAllAssets);
      } else {
        currentAllAssets = loadAssetsFromStorage() || await getAllAssets();
      }

      setAssets(currentAllAssets);
      saveAssetsToStorage(currentAllAssets);

      setAssetHistories(mergedHistories);
      saveAssetHistoriesToStorage(mergedHistories);

      // 4. Load managed categories from server
      await loadCategories();

      // 5. Check admin session
      const auth = await checkAdminAuth();
      if (auth.isAuthenticated && auth.user) {
        setAdminUser(auth.user);
        setIsAdminLoggedIn(true);
      }
    } catch (err: any) {
      console.error('Error loading data:', err);
      showToast(`데이터 로딩 실패: ${err.message}`);
    } finally {
      if (version === refreshVersion.current) setIsLoading(false);
    }
  };

  // Real-time multi-client sync state via Server-Sent Events
  const [isSyncConnected, setIsSyncConnected] = useState(false);

  useEffect(() => {
    refreshData();
  }, []);

  // SSE covers this instance; revision polling also sees writes on another Cloud Run instance.
  useEffect(() => {
    const resetInAnotherTab = (event: StorageEvent) => {
      if (event.key === 'BANPO_DATA_EPOCH_V1' && event.oldValue !== event.newValue) window.location.reload();
    };
    window.addEventListener('storage', resetInAnotherTab);
    return () => window.removeEventListener('storage', resetInAnotherTab);
  }, []);

  useEffect(() => {
    let revision: number | null | undefined;
    let busy = false;
    let cancelled = false;
    const check = async () => {
      if (busy || !navigator.onLine || document.visibilityState === 'hidden') return;
      busy = true;
      try {
        const response = await fetch('/api/storage/revision', { signal: AbortSignal.timeout(15000) });
        const data = await response.json();
        if (!response.ok || !data.success) { reportServerReadStatus(false); return; }
        reportServerReadStatus(true);
        if (!cancelled && data.revision !== null && revision !== data.revision) {
          revision = data.revision;
          await refreshData();
        }
      } catch { reportServerReadStatus(false); }
      finally { busy = false; }
    };
    const timer = window.setInterval(check, 15000);
    window.addEventListener('focus', check);
    window.addEventListener('online', check);
    return () => { cancelled = true; clearInterval(timer); window.removeEventListener('focus', check); window.removeEventListener('online', check); };
  }, []);

  // Persistent localStorage synchronization effects on state change
  useEffect(() => {
    saveAssetsToStorage(masterAssets);
  }, [masterAssets]);

  useEffect(() => {
    if (allAuditRecords.length > 0) {
      saveAuditRecordsToStorage(allAuditRecords);
    }
  }, [allAuditRecords]);

  useEffect(() => {
    if (sessions.length > 0) {
      saveSessionsToStorage(sessions);
    }
  }, [sessions]);

  // Multi-client real-time synchronization via Server-Sent Events (SSE)
  useEffect(() => {
    let es: EventSource | null = null;
    let reconnectTimer: any = null;

    const connectSSE = () => {
      try {
        es = new EventSource('/api/events');
        es.addEventListener('database:reset', () => { void refreshStorageIdentity(); });

        es.onopen = () => {
          setIsSyncConnected(true);
        };

        es.addEventListener('categories:updated', (event: MessageEvent) => {
          try {
            const data = JSON.parse(event.data);
            if (data && Array.isArray(data.categories)) {
              setManagedCategories(data.categories);
            } else {
              loadCategories();
            }
          } catch {
            loadCategories();
          }
        });

        es.addEventListener('assets:updated', async (event: MessageEvent) => {
          try {
            const data = JSON.parse(event.data);
            if (data && Array.isArray(data.assets)) {
              setAssets(data.assets);
              saveAssetsToStorage(data.assets);
              // Cleanly replace local IndexedDB so deleted assets don't revive on page refresh
              await syncReplaceAllAssets(data.assets);
            }
          } catch (e) {
            console.warn('Failed to parse SSE asset update:', e);
          }
        });

        es.addEventListener('audits:updated', async (event: MessageEvent) => {
          try {
            const data = JSON.parse(event.data);
            if (data && Array.isArray(data.auditSessions)) {
              setSessions(data.auditSessions);
              saveSessionsToStorage(data.auditSessions);
            }
            if (data && Array.isArray(data.auditRecords)) {
              const records = mergePendingAudits(data.auditRecords);
              await cacheAuditRecords(records);
              setAllAuditRecords(records);
              saveAuditRecordsToStorage(records);
            }
          } catch {}
        });

        es.addEventListener('moves:updated', (event: MessageEvent) => {
          try {
            const data = JSON.parse(event.data);
            if (data && Array.isArray(data.records)) {
              setAllMoveRecords(data.records);
              saveMoveRecordsToStorage(data.records);
            }
          } catch {}
        });

        es.addEventListener('disposals:updated', (event: MessageEvent) => {
          try {
            const data = JSON.parse(event.data);
            if (data && Array.isArray(data.records)) {
              setAllDisposalRecords(data.records);
              saveDisposalRecordsToStorage(data.records);
            }
          } catch {}
        });

        es.addEventListener('history:updated', (event: MessageEvent) => {
          try {
            const data = JSON.parse(event.data);
            if (data && Array.isArray(data.histories)) {
              setAssetHistories(data.histories);
              saveAssetHistoriesToStorage(data.histories);
            }
          } catch {}
        });

        es.onerror = () => {
          setIsSyncConnected(false);
          if (es && es.readyState === EventSource.CLOSED) {
            es.close();
            reconnectTimer = setTimeout(connectSSE, 3000);
          }
        };
      } catch (err) {
        console.warn('SSE connection init error:', err);
      }
    };

    connectSSE();

    return () => {
      if (es) es.close();
      if (reconnectTimer) clearTimeout(reconnectTimer);
    };
  }, []);

  // Filter Categories, Locations, Departments, Statuses from Managed Categories (in configured order)
  const categories = useMemo(() => {
    const managed = managedCategories
      .filter((c) => c.type === 'category' || c.masterCode === 'ASET_CAT_CD')
      .sort((a, b) => a.order - b.order);
    if (managed.length > 0) {
      const list = managed.map((m) => m.name);
      assets.forEach((a) => {
        if (a.자산분류 && !list.includes(a.자산분류)) list.push(a.자산분류);
      });
      return list;
    }
    return Array.from(new Set(assets.map((a) => a.자산분류).filter(Boolean))).sort();
  }, [managedCategories, assets]);

  const locations = useMemo(() => {
    const managed = managedCategories
      .filter((c) => c.type === 'location' || c.masterCode === 'ASET_LC_CD')
      .sort((a, b) => a.order - b.order);
    if (managed.length > 0) {
      const list = managed.map((m) => m.name);
      assets.forEach((a) => {
        if (a.자산위치 && !list.includes(a.자산위치)) list.push(a.자산위치);
      });
      return list;
    }
    return Array.from(new Set(assets.map((a) => a.자산위치).filter(Boolean))).sort();
  }, [managedCategories, assets]);

  const departments = useMemo(() => {
    const managed = managedCategories
      .filter((c) => c.type === 'department' || c.masterCode === 'DEPT_CD')
      .sort((a, b) => a.order - b.order);
    if (managed.length > 0) {
      const list = managed.map((m) => m.name);
      assets.forEach((a) => {
        if (a.운영부서 && !list.includes(a.운영부서)) list.push(a.운영부서);
      });
      return list;
    }
    return Array.from(new Set(assets.map((a) => a.운영부서).filter(Boolean))).sort();
  }, [managedCategories, assets]);

  const statuses = useMemo(() => {
    const defaultList = ['사용중(정상)', '정상', '보관중', '수리필요', '수리중', '폐기예정', '폐기', '분실/미확인'];
    const managed = managedCategories
      .filter((c) => c.type === 'status' || c.masterCode === 'ASET_STAT_CD')
      .sort((a, b) => a.order - b.order);
    const list = managed.length > 0 ? [...managed.map((m) => m.name)] : [...defaultList];
    if (!list.includes('사용중(정상)')) {
      list.unshift('사용중(정상)');
    }
    assets.forEach((a) => {
      if (a.자산상태 && !list.includes(a.자산상태)) list.push(a.자산상태);
    });
    return list;
  }, [managedCategories, assets]);

  const auditStatuses = useMemo(() => {
    const managed = managedCategories
      .filter((c) => c.type === 'auditStatus' || c.masterCode === 'AUDIT_STAT_CD')
      .sort((a, b) => a.order - b.order);
    if (managed.length > 0) {
      return managed.map((m) => m.name);
    }
    return ['미조사', '조사완료', '정상', '위치불일치', '수리필요', '확인 필요', '미확인', '소재 불명'];
  }, [managedCategories]);

  // 취득일자 연도 옵션: 구글 시트에서 동기화된 자산 데이터(assets)에서 매번 동적으로 계산합니다.
  const acquisitionYearOptions = useMemo(() => {
    const counts: Record<string, number> = {};
    let missingCount = 0;
    assets.forEach((asset) => {
      const year = acquisitionYearOf(asset.취득일자);
      if (year) counts[year] = (counts[year] || 0) + 1;
      else missingCount++;
    });
    const years = Object.keys(counts).sort((a, b) => b.localeCompare(a));
    return { years, counts, missingCount };
  }, [assets]);

  // 시트에서 연도가 사라지면(삭제·수정) 선택된 연도에서도 자동 제거
  useEffect(() => {
    setSelectedAcquisitionYears((prev) => {
      const next = prev.filter((key) =>
        key === NO_ACQUISITION_DATE
          ? acquisitionYearOptions.missingCount > 0
          : acquisitionYearOptions.years.includes(key)
      );
      return next.length === prev.length ? prev : next;
    });
  }, [acquisitionYearOptions]);

  // Filtered & Sorted Asset List
  const filteredAssets = useMemo(() => {
    return assets
      .filter((a) => {
        // Search query
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const match =
            a.자산명.toLowerCase().includes(q) ||
            a.자산코드.toLowerCase().includes(q) ||
            a.자산위치.toLowerCase().includes(q) ||
            a.운영부서.toLowerCase().includes(q) ||
            a.자산분류.toLowerCase().includes(q) ||
            a.용도.toLowerCase().includes(q);
          if (!match) return false;
        }

        // Category filter
        if (selectedCategory && a.자산분류 !== selectedCategory) return false;

        // Location filter
        if (selectedLocation && a.자산위치 !== selectedLocation) return false;

        // Department filter
        if (selectedDepartment && a.운영부서 !== selectedDepartment) return false;

        // Status filter (Accurate normalization for welfare center operational assets)
        if (selectedStatus) {
          if (selectedStatus === '사용중(정상)' || selectedStatus === '정상') {
            // Normal assets are operational assets that are not disposed and not in repair
            // Exactly matches dashboardStats.normal calculation
            const isAbnormal =
              a.자산상태 === '폐기' ||
              a.자산상태 === '폐기예정' ||
              a.자산상태 === '수리필요' ||
              a.자산상태 === '수리중' ||
              a.자산상태 === '분실/미확인';
            if (isAbnormal) return false;
          } else if (selectedStatus === '폐기') {
            if (a.자산상태 !== '폐기' && a.자산상태 !== '폐기예정') return false;
          } else if (selectedStatus === '수리필요') {
            if (a.자산상태 !== '수리필요' && a.자산상태 !== '수리중') return false;
          } else {
            if (a.자산상태 !== selectedStatus) return false;
          }
        }

        // Audit Result filter
        if (selectedAuditResult) {
          if (selectedAuditResult === '미조사') {
            if (a.최근재물조사일 && a.최근재물조사결과 && a.최근재물조사결과 !== '미조사') return false;
          } else if (selectedAuditResult === '조사완료') {
            if (!a.최근재물조사일 || a.최근재물조사결과 === '미조사') return false;
          } else {
            if (a.최근재물조사결과 !== selectedAuditResult) return false;
          }
        }

        // Acquisition year filter (multi-select, OR across selected years)
        if (selectedAcquisitionYears.length > 0) {
          const yearKey = acquisitionYearOf(a.취득일자) || NO_ACQUISITION_DATE;
          if (!selectedAcquisitionYears.includes(yearKey)) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortOption === 'name_asc') {
          return a.자산명.localeCompare(b.자산명, 'ko');
        }
        if (sortOption === 'code_asc') {
          return a.자산코드.localeCompare(b.자산코드);
        }
        if (sortOption === 'amount_desc') {
          return b.자산금액 - a.자산금액;
        }
        if (sortOption === 'audit_none_first') {
          if (!a.최근재물조사일 && b.최근재물조사일) return -1;
          if (a.최근재물조사일 && !b.최근재물조사일) return 1;
          return a.자산코드.localeCompare(b.자산코드);
        }
        if (sortOption === 'audit_oldest') {
          return (a.최근재물조사일 || '9999').localeCompare(b.최근재물조사일 || '9999');
        }
        if (sortOption === 'audit_newest') {
          return (b.최근재물조사일 || '').localeCompare(a.최근재물조사일 || '');
        }
        return 0;
      });
  }, [
    assets,
    searchQuery,
    selectedCategory,
    selectedLocation,
    selectedDepartment,
    selectedStatus,
    selectedAuditResult,
    selectedAcquisitionYears,
    sortOption
  ]);

  // Dashboard KPI metrics
  const dashboardStats = useMemo(() => {
    const total = assets.length;
    let normal = 0;
    let repair = 0;
    let disposed = 0;
    let audited = 0;
    let uninspected = 0;
    let mismatch = 0;
    let unconfirmed = 0;

    assets.forEach((a) => {
      if (a.자산상태 === '폐기') disposed++;
      else if (a.자산상태 === '수리필요') repair++;
      else normal++;

      if (a.최근재물조사일) audited++;
      else uninspected++;

      if (a.최근재물조사결과 === '위치불일치') mismatch++;
      if (a.최근재물조사결과 === '미확인') unconfirmed++;
    });

    return { total, normal, repair, disposed, audited, uninspected, mismatch, unconfirmed };
  }, [assets]);

  // Reset Filters
  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('');
    setSelectedLocation('');
    setSelectedDepartment('');
    setSelectedStatus('');
    setSelectedAuditResult('');
    setSelectedAcquisitionYears([]);
    setSortOption('code_asc');
  };

  // KPI Card click filter handler
  const handleKpiCardClick = (
    type: 'all' | 'normal' | 'repair' | 'disposed' | 'audited' | 'uninspected' | 'mismatch' | 'unconfirmed'
  ) => {
    handleResetFilters();
    if (type === 'normal') setSelectedStatus('사용중(정상)');
    else if (type === 'repair') setSelectedStatus('수리필요');
    else if (type === 'disposed') setSelectedStatus('폐기');
    else if (type === 'audited') setSelectedAuditResult('조사완료');
    else if (type === 'uninspected') setSelectedAuditResult('미조사');
    else if (type === 'mismatch') setSelectedAuditResult('위치불일치');
    else if (type === 'unconfirmed') setSelectedAuditResult('미확인');
  };

  // Checkbox selection
  const handleToggleSelectAll = () => {
    if (selectedCodes.size === filteredAssets.length) {
      setSelectedCodes(new Set());
    } else {
      setSelectedCodes(new Set(filteredAssets.map((a) => a.자산코드)));
    }
  };

  const handleToggleCode = (code: string) => {
    const next = new Set(selectedCodes);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    setSelectedCodes(next);
  };

  // Helper to record asset edit history
  const recordAssetHistory = async (
    changeType: AssetChangeType,
    assetCode: string,
    assetName: string,
    category: string | undefined,
    changes: AssetFieldChange[],
    reason?: string
  ) => {
    if (changes.length === 0 && changeType !== '신규등록') return;

    const todayStr = koreaDate();
    const historyItem: AssetEditHistory = {
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      assetCode,
      assetName,
      category: category || '일반비품',
      changeType,
      changes,
      reason: reason || '',
      editor: adminUser?.name || '관리자',
      editedAt: new Date().toISOString(),
      editedDate: todayStr
    };

    setAssetHistories((prev) => [historyItem, ...prev]);
    saveAssetHistoriesToStorage([historyItem, ...assetHistories]);
    await putAssetHistory(historyItem);
    await syncAssetHistoryToServer(historyItem);
  };

  useEffect(() => {
    return subscribeSaveStatus(() => {
      if (pendingWrites().length === 0) refreshData();
    });
  }, []);

  // A receipt, rather than a toast, determines whether the operation is confirmed.
  const handleSaveAudit = async (
    targetAsset: Asset,
    result: AuditResultType,
    actualLocation: string,
    memo: string
  ) => {
    const today = koreaDate();
    const session = activeSession;
    if (!session) throw new Error('재물조사 회차 관리에서 회차를 먼저 만들어 주세요.');
    if (!assets.some(a => a.자산코드 === targetAsset.자산코드)) throw new Error('선택한 회차의 조사 대상이 아닙니다.');
    const inspectorName = adminUser?.name || '재물조사원';

    // Unique ID ensuring records never overwrite previous audits of the same asset
    const recordId = `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const record: AuditRecord = {
      id: recordId,
      assetCode: targetAsset.자산코드,
      assetName: targetAsset.자산명,
      sessionId: session.id,
      sessionName: session.name,
      auditDate: today,
      auditTimestamp: new Date().toISOString(),
      result,
      registeredLocation: targetAsset.자산위치,
      actualLocation: actualLocation || targetAsset.자산위치,
      memo: memo || '',
      isCompleted: true,
      inspector: inspectorName
    };

    const updatedAsset: Asset = {
      ...targetAsset,
      최근재물조사일: today,
      최근재물조사결과: result,
      자산위치: actualLocation || targetAsset.자산위치,
      위치: actualLocation || targetAsset.자산위치,
      updatedAt: new Date().toISOString()
    };

    try {
      // One server request commits the audit and its asset summary together.
      const receipt = await syncAuditRecordToServer(record);
      await cacheAuditRecord(record).catch(() => {});

      // 4. Update UI State immediately
      setAllAuditRecords((prev) => [record, ...prev.filter((r) => r.id !== record.id)]);
      if (receipt.success) {
        await refreshData();
      }

      return receipt;
    } catch (saveErr: any) {
      console.error('재물조사 저장 오류:', saveErr);
      throw saveErr;
    }
  };

  // Bulk edit for selected assets: audit records and/or operating info (department/managers).
  const handleBulkApplyAudit = async (payload: BulkAuditPayload) => {
    const session = activeSession;
    const targets = assets.filter((a) => selectedCodes.has(a.자산코드));
    if (targets.length === 0) throw new Error('일괄 수정할 비품을 선택해 주세요.');

    const assetFields = payload.assetFields && Object.keys(payload.assetFields).length > 0 ? payload.assetFields : undefined;
    const hasAuditFields =
      payload.result !== undefined ||
      payload.actualLocation !== undefined ||
      payload.memo !== undefined ||
      payload.auditDate !== undefined ||
      payload.isCompleted !== undefined;
    if (!session && hasAuditFields) throw new Error('재물조사 회차 관리에서 회차를 먼저 만들어 주세요.');
    if (!assetFields && !hasAuditFields) throw new Error('일괄 적용할 항목을 하나 이상 선택해 주세요.');

    const inspector = adminUser?.name || '재물조사원';
    const editor = adminUser?.name || '사용자';
    const now = new Date().toISOString();
    const today = koreaDate();
    const stamp = Date.now();
    const targetCodes = targets.map((a) => a.자산코드);
    let records: AuditRecord[] = [];

    if (hasAuditFields && session) {
      const latestByAsset = new Map(
        latestAuditRecords(roundRecords.filter((r) => r.sessionId === session.id)).map((r) => [r.assetCode, r])
      );

      records = targets.map((asset, index) => {
        const existing = latestByAsset.get(asset.자산코드);
        const fallbackResult: AuditResultType =
          existing?.result ||
          (asset.최근재물조사결과 && asset.최근재물조사결과 !== '미조사' ? asset.최근재물조사결과 : '정상');
        const result = payload.result ?? fallbackResult;
        const auditDate = payload.auditDate || existing?.auditDate || today;
        const actualLocation = payload.actualLocation ?? existing?.actualLocation ?? asset.자산위치 ?? '';
        const memo = payload.memo ?? existing?.memo ?? '';
        const isCompleted = payload.isCompleted ?? existing?.isCompleted ?? true;

        if (existing) {
          const editHistory = [...(existing.editHistory || [])];
          if (payload.result !== undefined && payload.result !== existing.result) {
            editHistory.push({
              editedAt: now,
              previousResult: existing.result,
              reason: '일괄 재물조사 수정'
            });
          }
          return {
            ...existing,
            assetName: asset.자산명 || existing.assetName || '',
            sessionName: session.name,
            auditDate,
            result,
            registeredLocation: existing.registeredLocation || asset.자산위치 || '',
            actualLocation: actualLocation || asset.자산위치 || '',
            memo,
            isCompleted,
            inspector,
            ...(editHistory.length ? { editHistory } : {})
          };
        }

        return {
          id: `audit-${stamp}-${index}-${Math.random().toString(36).slice(2, 7)}`,
          assetCode: asset.자산코드,
          assetName: asset.자산명,
          sessionId: session.id,
          sessionName: session.name,
          auditDate,
          auditTimestamp: now,
          result,
          registeredLocation: asset.자산위치 || '',
          actualLocation: actualLocation || asset.자산위치 || '',
          memo,
          isCompleted,
          inspector
        };
      });
    }

    const CHUNK_SIZE = 2000;
    if (records.length > 0) {
      for (let i = 0; i < records.length; i += CHUNK_SIZE) {
        await syncAuditRecordsToServer(
          records.slice(i, i + CHUNK_SIZE),
          assetFields
            ? { assetFields, targetAssetCodes: targetCodes.slice(i, i + CHUNK_SIZE), editor }
            : undefined
        );
      }
    } else if (assetFields) {
      for (let i = 0; i < targetCodes.length; i += CHUNK_SIZE) {
        await syncAuditRecordsToServer([], {
          assetFields,
          targetAssetCodes: targetCodes.slice(i, i + CHUNK_SIZE),
          editor
        });
      }
    }

    if (records.length > 0) await cacheAuditRecords(records).catch(() => {});
    const changedParts: string[] = [];
    if (records.length > 0) changedParts.push('재물조사 정보');
    if (assetFields) changedParts.push('운영 정보');
    showToast(`선택한 ${targets.length}건의 ${changedParts.join(' 및 ')}를 일괄 저장했습니다.`);
    await refreshData();
  };

  // The server commits the asset and its change history together.
  const handleSaveAsset = async (assetData: Asset, originalCode?: string) => {
    const receipt = await syncAssetToServer(assetData, originalCode ? 'updateAsset' : 'addAsset', originalCode, activeSession?.id);
    await refreshData();
    if (detailAsset && (detailAsset.자산코드 === originalCode || detailAsset.자산코드 === assetData.자산코드)) setDetailAsset(receipt.asset || assetData);
  };

  // Single Asset Delete
  const handleDeleteAsset = async (asset: Asset) => {

    const isConfirmed = window.confirm(`[${asset.자산명} (${asset.자산코드})]\n공통 자산대장에서 해당 비품을 삭제하시겠습니까? 모든 회차의 비품 목록에 영향을 줍니다.`);
    if (!isConfirmed) {
      return;
    }

    try {
      // 1. Delete from IndexedDB
      await deleteAsset(asset.자산코드);

      // 2. Delete from Server API & Google Sheet
      await deleteAssetFromServer(asset.자산코드);

      // 3. Update React state immediately with filter
      setAssets((prev) => {
        const next = prev.filter((a) => a.자산코드 !== asset.자산코드);
        saveAssetsToStorage(next);
        return next;
      });
      setSelectedCodes((prev) => {
        const next = new Set(prev);
        next.delete(asset.자산코드);
        return next;
      });

      if (detailAsset && detailAsset.자산코드 === asset.자산코드) {
        setIsDetailOpen(false);
        setDetailAsset(null);
      }

      // Mark initialized to prevent auto re-seeding when 0 assets remain
      localStorage.setItem('social_welfare_sample_initialized', 'true');

      // 4. Success message shown only after actual deletion succeeded
      showToast(`비품 [${asset.자산명}]이(가) 성공적으로 삭제되었습니다.`);
    } catch (err: any) {
      console.error('Delete asset error:', err);
      alert(`비품 삭제 처리 중 오류가 발생했습니다: ${err.message || '데이터베이스 통신 오류'}`);
    }
  };

  // Bulk Asset Delete
  const handleBulkDelete = async () => {

    if (selectedCodes.size === 0) {
      alert('삭제할 비품을 선택해 주세요.');
      return;
    }

    const count = selectedCodes.size;
    const isConfirmed = window.confirm(
      `선택한 ${count}개의 비품을 삭제하시겠습니까?\n삭제된 비품은 공통 대장에서 영구히 제거되며 모든 회차의 비품 목록에 영향을 줍니다.`
    );
    if (!isConfirmed) {
      return;
    }

    try {
      const codesToDelete = Array.from(selectedCodes);

      // 1. Delete batch from IndexedDB
      await deleteAssetsBatch(codesToDelete);

      // 2. Delete batch from Server API
      await deleteAssetsBatchFromServer(codesToDelete);

      // 3. Update React state with filter
      const codeSet = new Set(codesToDelete);
      setAssets((prev) => {
        const next = prev.filter((a) => !codeSet.has(a.자산코드));
        saveAssetsToStorage(next);
        return next;
      });
      setSelectedCodes(new Set());

      if (detailAsset && codeSet.has(detailAsset.자산코드)) {
        setIsDetailOpen(false);
        setDetailAsset(null);
      }

      localStorage.setItem('social_welfare_sample_initialized', 'true');
      showToast(`선택한 ${count}건의 비품이 성공적으로 삭제되었습니다.`);
    } catch (err: any) {
      console.error('Bulk delete asset error:', err);
      alert(`비품 일괄 삭제 중 오류가 발생했습니다: ${err.message || '데이터베이스 통신 오류'}`);
    }
  };

  // Records and corresponding asset summaries are committed by one server request.
  const handleSaveMove = async (record: MoveRecord, updatedAsset: Asset) => {
    await syncMoveRecordToServer(record);
    await refreshData();
    showToast(`비품 [${updatedAsset.자산명}] 이동 기록 서버 저장 완료`);
  };

  const handleSaveDisposal = async (record: DisposalRecord, updatedAsset: Asset) => {
    await syncDisposalRecordToServer(record);
    await refreshData();
    showToast(`비품 [${updatedAsset.자산명}] 폐기/복구 기록 서버 저장 완료`);
  };

  // Export Disposed Assets Only (재물조사 완료 후 폐기 처리된 자산만 별도로 엑셀 파일로 다운로드)
  const handleExportDisposedAssets = () => {
    const disposedAssets = assets.filter(
      (a) => a.자산상태 === '폐기' || a.자산상태 === '폐기예정'
    );

    if (disposedAssets.length === 0) {
      alert('현재 등록된 폐기 처리 자산이 없습니다.');
      return;
    }

    const todayStr = koreaDate().replace(/-/g, '');
    const fileName = `폐기_불용자산대장_${todayStr}.xlsx`;
    exportDisposedAssetsExcel(disposedAssets, allDisposalRecords, fileName);
    showToast(`폐기 자산 ${disposedAssets.length}건이 엑셀(${fileName})로 다운로드되었습니다.`);
  };

  // Excel Commit Upload
  const handleCommitExcelUpload = async (
    newAssets: Asset[],
    updatedAssets: Asset[],
    skippedCount: number,
    uploadedCodes: string[] = []
  ) => {
    const combined = [...newAssets, ...updatedAssets];
    if (combined.length > 0) {
      await syncAssetsBatchToServer(combined, activeSession?.id, uploadedCodes);
    }
    await refreshData();
    showToast(
      `[${activeSession?.name || '공통 자산대장'}] 업로드 완료: 신규 ${newAssets.length}건, 갱신 ${updatedAssets.length}건, 스킵 ${skippedCount}건`
    );
  };

  // Manual import is explicit; refreshes never import or overwrite from Sheets.
  const handleFetchGoogleSheets = async () => {
    if (!window.confirm('구글 시트에서 서버에 없는 새 비품만 가져옵니다. 기존 비품과 조사 결과는 변경하지 않습니다. 계속할까요?')) return;
    setIsLoading(true);
    try {
      const [sheetRes, serverRes] = await Promise.all([fetchGoogleSheetAssets(), fetchAssetsFromServer()]);
      if (!sheetRes.success || !serverRes.success) throw new Error('서버와 구글 시트 조회에 성공해야 가져올 수 있습니다.');
      const codes = new Set(serverRes.assets.map(a => a.자산코드));
      const additions = sheetRes.assets.filter(a => a.자산코드 && !codes.has(a.자산코드));
      if (additions.length) await syncAssetsBatchToServer(additions, activeSession?.id);
      await refreshData();
      showToast(`새 비품 ${additions.length}건 서버 저장 완료`);
    } catch (err: any) { showToast(err.message); }
    finally { setIsLoading(false); }
  };

  // Export current list to 13-column Excel
  const handleExportExcel = (mode: 'all' | 'filtered' | 'selected') => {
    let listToExport = assets;
    let label = '전체비품대장';

    if (mode === 'filtered') {
      listToExport = filteredAssets;
      label = '필터검색결과_비품대장';
    } else if (mode === 'selected') {
      listToExport = assets.filter((a) => selectedCodes.has(a.자산코드));
      label = `선택비품대장_${listToExport.length}건`;
    }

    if (listToExport.length === 0) {
      alert('내보낼 비품 데이터가 없습니다.');
      return;
    }

    const today = koreaDate();
    exportToLegacyExcel(listToExport, `사회복지관_${label}_${today}`);
    showToast(`${listToExport.length}건의 자산 대장이 엑셀로 다운로드되었습니다.`);
  };

  // Open Excel Download Option Modal (선택창: 폐기 제외 / 전체 포함)
  const handleOpenDownloadOptionModal = (
    feature: 'fixedAsset' | 'auditResult',
    customAssets?: Asset[]
  ) => {
    let sourceAssets: Asset[];
    if (customAssets && customAssets.length > 0) {
      sourceAssets = customAssets;
    } else if (filteredAssets.length > 0) {
      sourceAssets = filteredAssets;
    } else {
      sourceAssets = assets;
    }

    if (sourceAssets.length === 0) {
      alert('내보낼 비품 데이터가 없습니다.');
      return;
    }

    setDownloadOptionConfig({
      isOpen: true,
      feature,
      featureTitle:
        feature === 'fixedAsset'
          ? '고정자산 일괄등록 엑셀 생성'
          : '재물조사 결과 엑셀 다운로드',
      sourceAssets
    });
  };

  // Execute Excel download based on user-selected disposal / audit segment option
  const handleExecuteExcelDownload = (option: ExcelDownloadOption) => {
    if (!downloadOptionConfig) return;

    const { feature, sourceAssets } = downloadOptionConfig;

    let assetsToExport: Asset[] = sourceAssets;
    let optionLabel = '전체 포함';

    if (option === 'exclude_disposed') {
      assetsToExport = sourceAssets.filter((a) => a.자산상태 !== '폐기');
      optionLabel = '폐기 제외';
    } else if (option === 'include_all' || option === 'audit_all') {
      assetsToExport = sourceAssets;
      optionLabel = '전체 자산';
    } else if (option === 'audit_completed') {
      assetsToExport = sourceAssets.filter(
        (a) => a.최근재물조사결과 && a.최근재물조사결과 !== '미조사'
      );
      optionLabel = '조사 완료 자산';
    } else if (option === 'audit_uninspected') {
      assetsToExport = sourceAssets.filter(
        (a) => !a.최근재물조사결과 || a.최근재물조사결과 === '미조사'
      );
      optionLabel = '미조사 자산';
    } else if (option === 'audit_disposed') {
      assetsToExport = sourceAssets.filter((a) => a.자산상태 === '폐기');
      optionLabel = '폐기 자산';
    }

    if (assetsToExport.length === 0) {
      alert(`[${optionLabel}] 조건에 해당하는 비품 데이터가 없습니다.`);
      setDownloadOptionConfig(null);
      return;
    }

    const todayStr = koreaDate();
    const dateTag = todayStr.replace(/-/g, '');

    if (feature === 'fixedAsset') {
      const { workbook, fileName } = generateFixedAssetWorkbook(assetsToExport, dateTag);
      XLSX.writeFile(workbook, fileName);
      showToast(
        `고정자산 일괄등록 엑셀(${fileName}) 다운로드 완료 (${assetsToExport.length}건, ${optionLabel})`
      );
    } else if (feature === 'auditResult') {
      const suffix =
        option === 'audit_completed'
          ? '_조사완료'
          : option === 'audit_uninspected'
          ? '_미조사'
          : option === 'audit_disposed'
          ? '_폐기자산'
          : '_전체';
      const roundLabel = (activeSession?.name || '전체회차').replace(/[\\/:*?"<>|]/g, '_');
      const fileName = `재물조사결과_${roundLabel}${suffix}_${dateTag}.xlsx`;
      exportOfficialAuditResultExcel(assetsToExport, fileName, roundRecords,
        pendingWrites().filter(item => item.path === '/api/audit-records').map(item => item.body.id));
      showToast(
        `재물조사 결과 엑셀(${fileName}) 다운로드 완료 (${assetsToExport.length}건, ${optionLabel})`
      );
    }

    setDownloadOptionConfig(null);
  };

  // Export official audit result / fixed asset register matching attached screenshot format (with subtotals)
  const handleExportOfficialAuditExcel = (mode: 'all' | 'filtered' | 'selected') => {
    let listToExport = assets;
    if (mode === 'filtered') {
      listToExport = filteredAssets;
    } else if (mode === 'selected') {
      listToExport = assets.filter((a) => selectedCodes.has(a.자산코드));
    }
    handleOpenDownloadOptionModal('auditResult', listToExport);
  };

  // Sample data toggle (Delete Sample Assets or Seed Standard Sample Data)
  const handleToggleSampleData = async () => {
    const currentSamples = assets.filter(
      (a) => a.isSample === true || SAMPLE_ASSET_CODES.has(a.자산코드)
    );
    const hasSample = currentSamples.length > 0;

    if (hasSample) {
      if (
        !confirm(
          `샘플 데이터 ${currentSamples.length}건을 삭제하시겠습니까?\n(사용자가 직접 등록하거나 업로드한 실제 비품은 안전하게 유지됩니다)`
        )
      ) {
        return;
      }

      try {
        const sampleCodes = currentSamples.map((a) => a.자산코드);

        // 1. Clear sample records from local IndexedDB
        await clearSampleDataOnly();
        await deleteAssetsBatch(sampleCodes);

        // 2. Clear sample assets from server persistent storage
        await clearSampleAssetsFromServer();
        await deleteAssetsBatchFromServer(sampleCodes).catch(() => {});

        // 3. Mark persistent flags to prevent re-seeding on reload
        localStorage.setItem('social_welfare_sample_cleared', 'true');
        localStorage.setItem('social_welfare_sample_initialized', 'true');

        // 4. Update React state immediately
        const sampleCodeSet = new Set(sampleCodes);
        setAssets((prev) => prev.filter((a) => !sampleCodeSet.has(a.자산코드)));
        setSelectedCodes((prev) => {
          const next = new Set(prev);
          sampleCodes.forEach((c) => next.delete(c));
          return next;
        });

        showToast(`샘플 비품 ${sampleCodes.length}건이 성공적으로 정리되었습니다.`);
      } catch (err: any) {
        console.error('Error clearing sample data:', err);
        alert(`샘플 데이터 정리 중 오류가 발생했습니다: ${err.message}`);
      }
    } else {
      try {
        // Generate Standard Sample Data
        await seedSampleData();
        localStorage.removeItem('social_welfare_sample_cleared');
        localStorage.setItem('social_welfare_sample_initialized', 'true');

        const seededAssets = await getAllAssets();
        setAssets(seededAssets);
        await syncAssetsBatchToServer(
          seededAssets.filter((asset) => asset.isSample === true || SAMPLE_ASSET_CODES.has(asset.자산코드)),
          activeSession?.id
        );

        const reloadedAudits = await getAllAuditRecords();
        setAllAuditRecords(reloadedAudits);

        showToast('사회복지관 표준 샘플 비품 데이터가 생성되었습니다.');
      } catch (err: any) {
        console.error('Error seeding sample data:', err);
        alert(`샘플 데이터 생성 중 오류: ${err.message}`);
      }
    }
  };

  // Full Asset Deletion Handler
  const handleClearAllAssets = async () => {
    if (assets.length === 0) {
      showToast('삭제할 비품 목록이 비어 있습니다.');
      return;
    }

    if (
      !confirm(
        `현재 등록된 비품 목록 전체(${assets.length}건)를 삭제하시겠습니까?\n\n※ 비품 목록만 삭제되며 기존 재물조사 이력 및 설정은 안전하게 보존됩니다.`
      )
    ) {
      return;
    }

    try {
      // 1. Clear local IndexedDB assets
      await clearAllAssetsOnly();

      // 2. Clear local browser storage
      saveAssetsToStorage([]);
      localStorage.setItem('social_welfare_sample_cleared', 'true');
      localStorage.setItem('social_welfare_sample_initialized', 'true');

      // 3. Clear server storage with disk backup
      await clearAllAssetsFromServer();

      // 4. Update UI state
      setAssets([]);
      setSelectedCodes(new Set());

      showToast('비품 목록 전체가 성공적으로 삭제되었습니다.');
    } catch (err: any) {
      console.error('Error clearing all assets:', err);
      alert(`비품 목록 전체 삭제 중 오류: ${err.message}`);
    }
  };

  // Download Standalone Single HTML
  const handleDownloadStandaloneHtml = async () => {
    try {
      await downloadStandaloneHtml();
      showToast('독립 실행본 다운로드: 입력은 이 기기에만 저장되며 서버와 연동되지 않습니다.');
    } catch {
      showToast('HTML 파일 다운로드 중 오류가 발생했습니다.');
    }
  };

  // Accurately determine if sample assets currently exist in the active list
  const hasSampleData = assets.some(
    (a) => a.isSample === true || SAMPLE_ASSET_CODES.has(a.자산코드)
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
      <SaveStatusBanner message={toastMessage} />

      <section className="px-4 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center gap-3">
        <label htmlFor="round-scope" className="text-sm font-bold">조회할 조사 회차</label>
        <select id="round-scope" className="border rounded-lg px-3 py-2 max-w-full text-sm" value={activeSession?.id || ''}
          onChange={e => setActiveSession(sessions.find(s => s.id === e.target.value) || null)}>
          <option value="">공통 자산대장 · 전체 회차</option>
          {sessions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <button className="text-sm text-blue-700 underline" onClick={() => setIsSessionManagerOpen(true)}>회차 관리</button>
        <p className="basis-full text-xs text-slate-600">{activeSession
          ? `공통 비품 ${assets.length}건을 표시합니다. 조사 결과·완료 여부·메모는 선택한 회차 기준입니다. 업로드는 공통 자산대장에 등록됩니다.`
          : '전체 비품을 공통으로 관리합니다. 회차를 선택하면 같은 비품 목록에서 해당 회차의 조사 결과를 확인할 수 있습니다.'}</p>
      </section>

      {isMobile ? (
        <MobileView
          key={activeSession?.id || 'master'}
          assets={assets}
          activeSession={activeSession}
          dashboardStats={dashboardStats}
          allAuditRecords={roundRecords}
          filteredAssets={filteredAssets}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          categories={categories}
          selectedCategory={selectedCategory}
          setSelectedCategory={setSelectedCategory}
          selectedStatus={selectedStatus}
          setSelectedStatus={setSelectedStatus}
          selectedAuditResult={selectedAuditResult}
          setSelectedAuditResult={setSelectedAuditResult}
          handleResetFilters={handleResetFilters}
          viewMode={viewMode}
          setViewMode={setViewMode}
          mobileTab={mobileTab}
          setMobileTab={setMobileTab}
          mobileDirectCode={mobileDirectCode}
          setMobileDirectCode={setMobileDirectCode}
          mobileAuditFilter={mobileAuditFilter}
          setMobileAuditFilter={setMobileAuditFilter}
          onOpenDetail={(a) => {
            setDetailAsset(a);
            setIsDetailOpen(true);
          }}
          onOpenEdit={(a) => {
            setFormAsset(masterAssets.find(item => item.자산코드 === a.자산코드) || a);
            setIsFormOpen(true);
          }}
          onOpenMove={(a) => {
            setMoveAsset(masterAssets.find(item => item.자산코드 === a.자산코드) || a);
            setIsMoveOpen(true);
          }}
          onOpenDisposal={(a) => {
            setDisposalAsset(masterAssets.find(item => item.자산코드 === a.자산코드) || a);
            setIsDisposalOpen(true);
          }}
          onOpenAudit={(a) => {
            setAuditDirectAsset(a);
            setIsAuditDirectOpen(true);
          }}
          onDeleteAsset={handleDeleteAsset}
          selectedCodes={selectedCodes}
          onToggleCode={handleToggleCode}
          onToggleSelectAll={handleToggleSelectAll}
          onBulkDelete={handleBulkDelete}
          onAddNew={(loc) => {
            setFormAsset(null);
            setFormPrefillLocation(loc || '');
            setFormPrefillCode('');
            setIsFormOpen(true);
          }}
          onOpenQrPrint={(t) => handleOpenQrPrint(t)}
          onLookupAsset={lookupRoundAsset}
          onSaveAudit={handleSaveAudit}
          onSwitchToDesktop={() => setLayoutMode('desktop')}
          onOpenSessionManager={() => setIsSessionManagerOpen(true)}
          onOpenExcelUpload={() => setIsExcelUploadOpen(true)}
          onDownloadExcel={() => handleOpenDownloadOptionModal('auditResult')}
          onDownloadStandaloneHtml={handleDownloadStandaloneHtml}
          onToggleSampleData={handleToggleSampleData}
          hasSampleData={hasSampleData}
          onShowUsageGuide={() => setShowUsageGuide(true)}
          onOpenFixedAssetExport={() => handleOpenDownloadOptionModal('fixedAsset')}
          onOpenAnnualReport={() => setIsAnnualReportOpen(true)}
          onOpenHistory={() => setIsHistoryModalOpen(true)}
          onExportDisposedAssets={handleExportDisposedAssets}
          onOpenAdminSettings={() => (isAdminLoggedIn ? setIsAdminSettingsOpen(true) : setIsAdminLoginOpen(true))}
          isAdminLoggedIn={isAdminLoggedIn}
          adminUser={adminUser}
          managedAuditStatuses={managedCategories.filter((c) => c.type === 'auditStatus')}
        />
      ) : (
        <>
          {/* Top Bar Contract (Zone 1: Brand Wordmark, Zone 2: Nav Links, Zone 3: Primary Action) */}
          <header className="app-header bg-white border-b border-slate-200">
        <div className="app-header-inner max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Brand Wordmark */}
          <div className="app-header-brand flex items-center gap-3">
            <div className="shrink-0 w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold text-sm shadow-xs">
              복지
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold text-slate-900 leading-tight">
                  사회복지관 비품·재물조사 관리 시스템
                </h1>
                {isSyncConnected && (
                  <span
                    className="hidden lg:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"
                    title="중앙 서버와 실시간으로 연결되어 다중 직원/컴퓨터 변경 사항이 즉시 동기화됩니다."
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    실시간 동기화
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                기존 전산 13개 컬럼 호환 · QR/바코드 실사 · 이력 추적
              </p>
            </div>
          </div>

          {/* Zone 2: Navigation Links */}
          <nav aria-label="주요 메뉴" className="app-header-nav text-sm font-medium text-slate-600">
            <button
              onClick={() => {
                setViewMode('table');
                handleResetFilters();
              }}
              className={`hover:text-blue-600 transition-colors  ${
                viewMode === 'table' ? 'text-blue-600 font-semibold' : ''
              }`}
            >
              전체 비품 대장
            </button>
            <button
              onClick={() => setViewMode('map')}
              className={`hover:text-blue-600 transition-colors  flex items-center gap-1.5 ${
                viewMode === 'map' ? 'text-blue-600 font-semibold' : ''
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
              위치별 지도 뷰
            </button>
            <button
              onClick={() => setIsScannerOpen(true)}
              className="hover:text-blue-600 transition-colors  flex items-center gap-1.5"
            >
              <Camera className="w-4 h-4" />
              현장 QR·바코드 실사
            </button>
            <button
              onClick={() => setIsSessionManagerOpen(true)}
              className="hover:text-blue-600 transition-colors  flex items-center gap-1.5"
            >
              <FolderKanban className="w-4 h-4" />
              재물조사 회차 관리
            </button>
            <button
              onClick={() => handleOpenDownloadOptionModal('fixedAsset')}
              className="text-emerald-700 hover:text-emerald-800 font-semibold transition-colors  flex items-center gap-1.5"
              title="제공 양식 30개 컬럼 고정자산 일괄등록 엑셀 생성"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              고정자산 엑셀 (30컬럼)
            </button>
            <button
              onClick={() => setIsAnnualReportOpen(true)}
              className="text-blue-700 hover:text-blue-800 font-semibold transition-colors  flex items-center gap-1.5"
              title="층별·공간별 실사 진행률 및 불일치·수리 후속조치 보고서"
            >
              <FileText className="w-4 h-4 text-blue-600" />
              연간 실사보고서
            </button>
            <button
              onClick={() => setIsHistoryModalOpen(true)}
              className="text-indigo-700 hover:text-indigo-800 font-semibold transition-colors  flex items-center gap-1.5"
              title="사용자 지정 기간별 자산 정보 수정 및 변경 전·후 이력 조회 / 엑셀 다운로드"
            >
              <History className="w-4 h-4 text-indigo-600" />
              수정 이력 ({assetHistories.length}건)
            </button>
            <button
              onClick={handleExportDisposedAssets}
              className="text-rose-700 hover:text-rose-800 font-semibold transition-colors  flex items-center gap-1.5"
              title="재물조사 완료 후 폐기 처리된 자산만 별도로 엑셀 파일(.xlsx)로 다운로드합니다."
            >
              <Trash2 className="w-4 h-4 text-rose-600" />
              폐기 자산 엑셀 ({dashboardStats.disposed}건)
            </button>
            <button
              onClick={() => setIsExcelUploadOpen(true)}
              className="hover:text-blue-600 transition-colors  flex items-center gap-1.5"
            >
              <Upload className="w-4 h-4" />
              전산 엑셀 업로드
            </button>
            <button
              onClick={() => (isAdminLoggedIn ? setIsAdminSettingsOpen(true) : setIsAdminLoginOpen(true))}
              className={`hover:text-purple-700 transition-colors  flex items-center gap-1.5 ${
                isAdminLoggedIn ? 'text-purple-700 font-bold' : 'text-slate-600'
              }`}
              title="관리자 설정 (자산위치·운영부서·자산상태·재물조사상태 분류 및 정렬 순서 관리)"
            >
              <Settings className={`w-4 h-4 ${isAdminLoggedIn ? 'text-purple-600' : 'text-slate-500'}`} />
              관리자 설정
              {isAdminLoggedIn && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block animate-pulse" title="관리자 인증 완료" />
              )}
            </button>
          </nav>

          {/* Zone 3: Primary CTA Buttons */}
          <div className="app-header-actions">
            <button
              onClick={() => setLayoutMode('mobile')}
              className="px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition  flex items-center gap-1.5"
              title="스마트폰 최적화 모바일 화면으로 전환"
            >
              <Smartphone className="w-3.5 h-3.5" />
              모바일 뷰 전환
            </button>
            <button
              onClick={() => {
                setFormAsset(null);
                setFormPrefillCode('');
                setIsFormOpen(true);
              }}
              className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition  flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              신규 비품 등록
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1 w-full space-y-6">
        {/* KPI Summary Dashboard Grid (Section 13) */}
        <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          <button
            onClick={() => handleKpiCardClick('all')}
            className="p-3 bg-white rounded-xl border border-slate-200 hover:border-blue-400 hover:shadow-xs transition text-left flex flex-col justify-between"
          >
            <span className="text-[11px] font-medium text-slate-500 truncate w-full">전체 등록 자산</span>
            <span className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
              {dashboardStats.total}
            </span>
          </button>

          <button
            onClick={() => handleKpiCardClick('normal')}
            className="p-3 bg-white rounded-xl border border-slate-200 hover:border-emerald-400 hover:shadow-xs transition text-left flex flex-col justify-between"
          >
            <span className="text-[11px] font-medium text-emerald-700 truncate w-full">정상 자산</span>
            <span className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">
              {dashboardStats.normal}
            </span>
          </button>

          <button
            onClick={() => handleKpiCardClick('repair')}
            className="p-3 bg-white rounded-xl border border-slate-200 hover:border-amber-400 hover:shadow-xs transition text-left flex flex-col justify-between"
          >
            <span className="text-[11px] font-medium text-amber-700 truncate w-full">수리필요 자산</span>
            <span className="text-xl font-bold text-amber-700 mt-1 tabular-nums">
              {dashboardStats.repair}
            </span>
          </button>

          <button
            onClick={() => handleKpiCardClick('disposed')}
            className="p-3 bg-white rounded-xl border border-slate-200 hover:border-rose-400 hover:shadow-xs transition text-left flex flex-col justify-between"
          >
            <span className="text-[11px] font-medium text-rose-700 truncate w-full">폐기 자산</span>
            <span className="text-xl font-bold text-rose-700 mt-1 tabular-nums">
              {dashboardStats.disposed}
            </span>
          </button>

          <button
            onClick={() => handleKpiCardClick('audited')}
            className="p-3 bg-white rounded-xl border border-slate-200 hover:border-blue-400 hover:shadow-xs transition text-left flex flex-col justify-between"
          >
            <span className="text-[11px] font-medium text-blue-700 truncate w-full">조사 완료 자산</span>
            <span className="text-xl font-bold text-blue-700 mt-1 tabular-nums">
              {dashboardStats.audited}
            </span>
          </button>

          <button
            onClick={() => handleKpiCardClick('uninspected')}
            className="p-3 bg-white rounded-xl border border-slate-200 hover:border-indigo-400 hover:shadow-xs transition text-left flex flex-col justify-between"
          >
            <span className="text-[11px] font-medium text-indigo-700 truncate w-full">미조사 자산</span>
            <span className="text-xl font-bold text-indigo-700 mt-1 tabular-nums">
              {dashboardStats.uninspected}
            </span>
          </button>

          <button
            onClick={() => handleKpiCardClick('mismatch')}
            className="p-3 bg-white rounded-xl border border-slate-200 hover:border-amber-400 hover:shadow-xs transition text-left flex flex-col justify-between"
          >
            <span className="text-[11px] font-medium text-amber-800 truncate w-full">위치불일치</span>
            <span className="text-xl font-bold text-amber-800 mt-1 tabular-nums">
              {dashboardStats.mismatch}
            </span>
          </button>

          <button
            onClick={() => handleKpiCardClick('unconfirmed')}
            className="p-3 bg-white rounded-xl border border-slate-200 hover:border-slate-400 hover:shadow-xs transition text-left flex flex-col justify-between"
          >
            <span className="text-[11px] font-medium text-slate-600 truncate w-full">미확인 자산</span>
            <span className="text-xl font-bold text-slate-700 mt-1 tabular-nums">
              {dashboardStats.unconfirmed}
            </span>
          </button>
        </section>

        {/* 5-Step Beginner Guide for QR Generation & Scan */}
        {showUsageGuide && (
          <QrUsageGuide
            onOpenBatchPrintAll={() => handleOpenQrPrint(filteredAssets)}
            onOpenScanner={() => setIsScannerOpen(true)}
          />
        )}

        {/* Search, Filter & Quick Action Bar */}
        <section className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="flex-1 flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="자산명, 자산코드, 위치, 운영부서, 용도 실시간 검색..."
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <button
                onClick={handleResetFilters}
                className="px-3 py-2 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition whitespace-nowrap flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                필터 초기화
              </button>
            </div>

            {/* Excel, QR & Export Operations */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => handleOpenDownloadOptionModal('fixedAsset')}
                className="px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 rounded-lg transition flex items-center gap-1.5 shadow-sm"
                title="양식 일치: 자산기본정보일괄등록 양식 30개 컬럼 규격에 맞춰 .xlsx 파일을 생성합니다."
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                고정자산 일괄등록 엑셀 생성 (30개 컬럼 .xlsx)
              </button>

              <button
                onClick={() => handleOpenDownloadOptionModal('auditResult')}
                className="px-3.5 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition flex items-center gap-1.5 shadow-sm"
                title="첨부 사진 공식 양식: 13개 표준 컬럼 및 분류별 소계·합계 행이 포함된 고정자산대장/재물조사 결과 엑셀(.xlsx)을 다운로드합니다."
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-blue-200" />
                재물조사 결과 엑셀 다운로드 (공식 양식)
              </button>

              <button
                onClick={handleExportDisposedAssets}
                className="px-3.5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition flex items-center gap-1.5 shadow-sm"
                title="재물조사 완료 후 폐기 처리된 자산만 별도로 엑셀 파일(.xlsx)로 다운로드합니다."
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-100" />
                폐기 자산 엑셀 ({dashboardStats.disposed}건)
              </button>

              <button
                onClick={() => setIsHistoryModalOpen(true)}
                className="px-3.5 py-2 text-xs font-bold text-indigo-900 bg-indigo-50 hover:bg-indigo-100 border border-indigo-300 rounded-lg transition flex items-center gap-1.5 shadow-xs"
                title="사용자가 지정한 기간별 자산 정보 수정 및 변경 전·후 이력 조회 / 엑셀 다운로드"
              >
                <History className="w-3.5 h-3.5 text-indigo-600" />
                자산 수정 이력 ({assetHistories.length}건)
              </button>

              <button
                onClick={() => setIsAnnualReportOpen(true)}
                className="px-3 py-2 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-300 rounded-lg transition flex items-center gap-1.5 shadow-xs"
                title="층별·공간별 실사 진행 현황 및 변동/후속조치 보고서"
              >
                <FileText className="w-3.5 h-3.5 text-blue-600" />
                연간 실사 보고서
              </button>

              <button
                onClick={() => handleOpenQrPrint(filteredAssets)}
                className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg transition flex items-center gap-1.5 shadow-xs"
                title="조회된 모든 비품의 QR 라벨을 A4 용지에 출력합니다."
              >
                <Printer className="w-3.5 h-3.5 text-slate-600" />
                QR 라벨 인쇄 ({filteredAssets.length}건)
              </button>

              <button
                onClick={() => handleExportExcel('filtered')}
                className="px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition flex items-center gap-1.5 shadow-xs"
                title="기존 13개 표준 필드 엑셀 대장"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                13개 컬럼 엑셀
              </button>

              <button
                onClick={() => setIsExcelUploadOpen(true)}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5 text-slate-500" />
                엑셀 파일 업로드
              </button>

              <button
                onClick={handleDownloadStandaloneHtml}
                title="인터넷 연결 없이 브라우저에서 단독 실행 가능한 단일 HTML 파일 다운로드"
                className="px-3 py-2 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-blue-600" />
                오프라인 단일 HTML 저장
              </button>

              <button
                onClick={handleToggleSampleData}
                className="px-3 py-2 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition flex items-center gap-1"
              >
                <Database className="w-3.5 h-3.5 text-slate-500" />
                {hasSampleData ? '샘플 비품 제거' : '샘플 비품 생성'}
              </button>
            </div>
          </div>

          {/* Filter Dropdowns Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-2 pt-2 border-t border-slate-100 text-xs">
            {/* 1. Category */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">자산분류</label>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full p-1.5 border border-slate-300 rounded-md bg-white text-xs"
              >
                <option value="">전체 분류 ({categories.length}개)</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* 2. Location */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">자산위치</label>
              <select
                value={selectedLocation}
                onChange={(e) => setSelectedLocation(e.target.value)}
                className="w-full p-1.5 border border-slate-300 rounded-md bg-white text-xs"
              >
                <option value="">전체 위치 ({locations.length}개)</option>
                {locations.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            {/* 3. Department */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">운영부서</label>
              <select
                value={selectedDepartment}
                onChange={(e) => setSelectedDepartment(e.target.value)}
                className="w-full p-1.5 border border-slate-300 rounded-md bg-white text-xs"
              >
                <option value="">전체 부서 ({departments.length}개)</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            {/* 4. Status */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">자산상태</label>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="w-full p-1.5 border border-slate-300 rounded-md bg-white text-xs"
              >
                <option value="">전체 상태 ({statuses.length}개)</option>
                {statuses.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            {/* 5. Audit Result */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                재물조사 상태
              </label>
              <select
                value={selectedAuditResult}
                onChange={(e) => setSelectedAuditResult(e.target.value)}
                className="w-full p-1.5 border border-slate-300 rounded-md bg-white text-xs"
              >
                <option value="">전체 조사상태 ({auditStatuses.length}개)</option>
                {auditStatuses.map((ast) => (
                  <option key={ast} value={ast}>
                    {ast}
                  </option>
                ))}
              </select>
            </div>

            {/* 6. Acquisition Date (multi-select years derived from sheet-backed asset data) */}
            <AcquisitionYearFilter
              years={acquisitionYearOptions.years}
              yearCounts={acquisitionYearOptions.counts}
              missingCount={acquisitionYearOptions.missingCount}
              selected={selectedAcquisitionYears}
              onChange={setSelectedAcquisitionYears}
            />

            {/* 7. Sorting */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                정렬 순서
              </label>
              <select
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value as any)}
                className="w-full p-1.5 border border-slate-300 rounded-md bg-white text-xs font-medium"
              >
                <option value="code_asc">자산코드순 (오름차순)</option>
                <option value="name_asc">자산명 가나다순</option>
                <option value="audit_none_first">재물조사 이력 없는 순</option>
                <option value="audit_oldest">최근 조사일 오래된 순</option>
                <option value="audit_newest">최근 조사일 최신순</option>
                <option value="amount_desc">자산금액 높은 순</option>
              </select>
            </div>
          </div>
        </section>

        {/* View Mode Toggle Bar (대장 목록 뷰 vs 시설 위치별 지도 뷰) */}
        <div className="flex items-center justify-between pb-1">
          <div className="flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200 shadow-2xs">
            <button
              onClick={() => setViewMode('table')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition flex items-center gap-1.5 ${
                viewMode === 'table'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              대장 목록 뷰 ({filteredAssets.length}건)
            </button>
            <button
              onClick={() => setViewMode('map')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition flex items-center gap-1.5 ${
                viewMode === 'map'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              시설 위치 지도 뷰
            </button>
          </div>

          <div className="text-xs text-slate-500 hidden sm:block">
            {viewMode === 'map'
              ? '시설 층별·구역별 배치 현황 및 비품 수량 카운트'
              : '전체 자산 상세 목록 및 13개 컬럼 전산 대장'}
          </div>
        </div>

        {viewMode === 'map' ? (
          <LocationMapView
            assets={filteredAssets}
            onOpenDetail={(a) => {
              setDetailAsset(a);
              setIsDetailOpen(true);
            }}
            onOpenEdit={(a) => {
              setFormAsset(masterAssets.find(item => item.자산코드 === a.자산코드) || a);
              setFormPrefillLocation(a.자산위치);
              setIsFormOpen(true);
            }}
            onOpenMove={(a) => {
              setMoveAsset(masterAssets.find(item => item.자산코드 === a.자산코드) || a);
              setIsMoveOpen(true);
            }}
            onOpenDisposal={(a) => {
              setDisposalAsset(masterAssets.find(item => item.자산코드 === a.자산코드) || a);
              setIsDisposalOpen(true);
            }}
            onOpenAudit={(a) => {
              setAuditDirectAsset(a);
              setIsAuditDirectOpen(true);
            }}
            onAddNewToLocation={(loc) => {
              setFormAsset(null);
              setFormPrefillCode('');
              setFormPrefillLocation(loc);
              setIsFormOpen(true);
            }}
            onOpenQrPrint={(a) => handleOpenQrPrint([a])}
            onBatchPrintQr={(batch) => handleOpenQrPrint(batch)}
          />
        ) : (
          /* Asset Table Section */
          <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            {/* Table Control Header */}
            <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="font-semibold text-slate-700">
                  조회 결과: <strong className="text-blue-700 tabular-nums">{filteredAssets.length}</strong>건 / 전체 자산:{' '}
                  <span className="tabular-nums font-semibold">{assets.length}</span>건
                </span>

                <div className="h-4 w-px bg-slate-300 hidden sm:block" />

                {/* Bulk Controls */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleToggleSelectAll}
                    className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg font-semibold flex items-center gap-1.5 transition shadow-2xs text-[11px]"
                  >
                    <input
                      type="checkbox"
                      checked={filteredAssets.length > 0 && selectedCodes.size === filteredAssets.length}
                      onChange={() => {}} // Handled by button click
                      className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-blue-500 cursor-pointer pointer-events-none"
                    />
                    <span>전체 선택</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleBulkDelete}
                    disabled={selectedCodes.size === 0}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition ${
                      selectedCodes.size > 0
                        ? 'bg-rose-50 border border-rose-300 text-rose-700 hover:bg-rose-100 shadow-2xs'
                        : 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed opacity-60'
                    }`}
                    title={selectedCodes.size === 0 ? '삭제할 비품을 선택해 주세요' : `선택한 ${selectedCodes.size}개 비품 일괄 삭제`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    선택 삭제 {selectedCodes.size > 0 ? `(${selectedCodes.size}개)` : ''}
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsBulkAuditOpen(true)}
                    disabled={selectedCodes.size === 0}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition ${
                      selectedCodes.size > 0
                        ? 'bg-indigo-50 border border-indigo-300 text-indigo-700 hover:bg-indigo-100 shadow-2xs'
                        : 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed opacity-60'
                    }`}
                    title={
                      selectedCodes.size === 0
                        ? '재물조사·운영 정보를 일괄 수정할 비품을 선택해 주세요'
                        : `선택한 ${selectedCodes.size}개 비품의 재물조사·운영 정보 일괄 수정`
                    }
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    일괄수정 {selectedCodes.size > 0 ? `(${selectedCodes.size}개)` : ''}
                  </button>

                  {selectedCodes.size > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const target = assets.filter((a) => selectedCodes.has(a.자산코드));
                          handleOpenQrPrint(target);
                        }}
                        className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold flex items-center gap-1.5 transition shadow-2xs text-[11px]"
                        title="선택한 비품의 폼텍 3105 QR 라벨을 일괄 인쇄합니다."
                      >
                        <Printer className="w-3.5 h-3.5" />
                        선택 인쇄 ({selectedCodes.size}개)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedCodes(new Set())}
                        className="px-2 py-1 text-slate-500 hover:text-slate-800 transition text-[11px]"
                      >
                        선택 해제
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => handleOpenQrPrint(filteredAssets.length > 0 ? filteredAssets : assets)}
                    disabled={assets.length === 0}
                    className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg font-semibold flex items-center gap-1.5 transition shadow-2xs text-[11px]"
                    title="현재 조회된 전체 비품의 폼텍 3105 QR 라벨을 인쇄합니다."
                  >
                    <Printer className="w-3.5 h-3.5 text-blue-600" />
                    <span>전체 비품 라벨 인쇄 ({filteredAssets.length}건)</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {activeSession && (
                  <div className="flex items-center gap-1.5 text-slate-600">
                    <span className="text-slate-400">기준 회차:</span>
                    <strong className="text-slate-800">{activeSession.name}</strong>
                    <button
                      onClick={() => setIsSessionManagerOpen(true)}
                      className="text-blue-600 hover:underline font-semibold ml-1"
                    >
                      회차 전환
                    </button>
                  </div>
                )}
              </div>
            </div>

          {/* Table for PC */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100/75 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                  <th className="py-3 px-4 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={
                        filteredAssets.length > 0 &&
                        selectedCodes.size === filteredAssets.length
                      }
                      onChange={handleToggleSelectAll}
                      className="rounded text-blue-600 focus:ring-blue-500"
                    />
                  </th>
                  <th className="py-3 px-4 whitespace-nowrap">자산코드</th>
                  <th className="py-3 px-4 min-w-[200px]">자산명</th>
                  <th className="py-3 px-4 whitespace-nowrap">자산분류</th>
                  <th className="py-3 px-4 text-center whitespace-nowrap">수량</th>
                  <th className="py-3 px-4 whitespace-nowrap">자산위치</th>
                  <th className="py-3 px-4 whitespace-nowrap">운영부서</th>
                  <th className="py-3 px-4 text-center whitespace-nowrap">자산상태</th>
                  <th className="py-3 px-4 whitespace-nowrap">최근 재물조사일</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">관리 작업</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredAssets.map((asset) => {
                  const isSelected = selectedCodes.has(asset.자산코드);
                  const isDisposed = asset.자산상태 === '폐기';
                  const isRepair = asset.자산상태 === '수리필요';

                  const statusBadgeClass = isDisposed
                    ? 'bg-rose-100 text-rose-800 border border-rose-200'
                    : isRepair
                    ? 'bg-amber-100 text-amber-800 border border-amber-200'
                    : 'bg-emerald-100 text-emerald-800 border border-emerald-200';

                  return (
                    <tr
                      key={asset.자산코드}
                      className={`hover:bg-slate-50 transition ${
                        isSelected ? 'bg-blue-50/40' : ''
                      }`}
                    >
                      <td className="py-3 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleCode(asset.자산코드)}
                          className="rounded text-blue-600 focus:ring-blue-500"
                        />
                      </td>

                      <td className="py-3 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">
                        {asset.자산코드}
                      </td>

                      <td className="py-3 px-4">
                        <button
                          onClick={() => {
                            setDetailAsset(asset);
                            setIsDetailOpen(true);
                          }}
                          className="text-left font-semibold text-blue-600 hover:text-blue-800 hover:underline"
                        >
                          {asset.자산명}
                        </button>
                        {asset.isSample && (
                          <span className="ml-1.5 text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-normal">
                            샘플
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {asset.자산분류}
                      </td>

                      <td className="py-3 px-4 text-center tabular-nums font-semibold text-slate-800 whitespace-nowrap">
                        {asset.현재수량}개
                      </td>

                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                          {asset.자산위치}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        <span className="flex items-center gap-1">
                          <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                          {asset.운영부서}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded ${statusBadgeClass}`}
                        >
                          {asset.자산상태}
                        </span>
                      </td>

                      <td className="py-3 px-4 tabular-nums text-slate-600 whitespace-nowrap">
                        {asset.최근재물조사일 ? (
                          <div className="flex items-center gap-1">
                            <span>{asset.최근재물조사일}</span>
                            {asset.최근재물조사결과 && (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                                  asset.최근재물조사결과 === '정상'
                                    ? 'bg-blue-50 text-blue-700'
                                    : asset.최근재물조사결과 === '수리필요'
                                    ? 'bg-rose-50 text-rose-700'
                                    : asset.최근재물조사결과 === '위치불일치'
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {asset.최근재물조사결과}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">재물조사 이력 없음</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => {
                              setDetailAsset(asset);
                              setIsDetailOpen(true);
                            }}
                            className="px-2 py-1 text-[11px] bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded transition font-medium"
                          >
                            상세보기
                          </button>
                          <button
                            onClick={() => {
                              setFormAsset(masterAssets.find(item => item.자산코드 === asset.자산코드) || asset);
                              setFormPrefillLocation(asset.자산위치);
                              setIsFormOpen(true);
                            }}
                            className="px-2 py-1 text-[11px] bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100 rounded transition font-bold flex items-center gap-1 shadow-2xs"
                            title="비품 정보 수정"
                          >
                            <Edit className="w-3 h-3 text-blue-600" />
                            수정
                          </button>
                          <button
                            onClick={() => handleDeleteAsset(asset)}
                            className="px-2 py-1 text-[11px] bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 rounded transition font-bold flex items-center gap-1 shadow-2xs"
                            title="비품 삭제"
                          >
                            <Trash2 className="w-3 h-3 text-rose-600" />
                            삭제
                          </button>
                          <button
                            onClick={() => handleOpenQrPrint([asset])}
                            className="px-2 py-1 text-[11px] bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded transition font-medium flex items-center gap-1"
                            title="QR코드 라벨 인쇄 및 다운로드"
                          >
                            <QrCode className="w-3 h-3 text-slate-600" />
                            QR
                          </button>
                          <button
                            onClick={() => {
                              setMoveAsset(masterAssets.find(item => item.자산코드 === asset.자산코드) || asset);
                              setIsMoveOpen(true);
                            }}
                            className="px-2 py-1 text-[11px] bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded transition font-medium"
                          >
                            이동
                          </button>
                          {!isDisposed ? (
                            <button
                              onClick={() => {
                                setDisposalAsset(masterAssets.find(item => item.자산코드 === asset.자산코드) || asset);
                                setIsDisposalOpen(true);
                              }}
                              className="px-2 py-1 text-[11px] bg-amber-50 border border-amber-200 text-amber-700 hover:bg-amber-100 rounded transition font-medium"
                              title="폐기 상태로 변경"
                            >
                              폐기
                            </button>
                          ) : (
                            <button
                              onClick={() => {
                                setDisposalAsset(masterAssets.find(item => item.자산코드 === asset.자산코드) || asset);
                                setIsDisposalOpen(true);
                              }}
                              className="px-2 py-1 text-[11px] bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 rounded transition font-medium"
                            >
                              복구
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setAuditDirectAsset(asset);
                              setIsAuditDirectOpen(true);
                            }}
                            className="px-2 py-1 text-[11px] bg-blue-600 text-white hover:bg-blue-700 rounded transition font-medium shadow-2xs"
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

          {/* Empty State */}
          {filteredAssets.length === 0 && !isLoading && (
            <div className="py-16 text-center text-slate-400">
              <FolderKanban className="w-12 h-12 mx-auto text-slate-300 mb-2" />
              <p className="text-sm font-semibold text-slate-600">
                검색 조건과 일치하는 비품이 없습니다.
              </p>
              <p className="text-xs text-slate-400 mt-1">
                필터를 초기화하거나 신규 비품을 등록해 보세요.
              </p>
              <button
                onClick={handleResetFilters}
                className="mt-3 px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium transition"
              >
                필터 전체 해제
              </button>
            </div>
          )}

          {isLoading && (
            <div className="py-16 text-center text-slate-400">
              <p className="text-sm font-medium text-slate-500">데이터베이스를 불러오는 중입니다...</p>
            </div>
          )}
        </section>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-6 mt-12 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>© 2026 사회복지관 비품·자산 관리 시스템 · 보건복지부 재무회계규칙 제42조 준수</p>
          <div className="flex items-center gap-4 text-slate-600">
            <span>표준 13개 컬럼 전산 호환 보증</span>
            <span>·</span>
            <span>서버 저장 상태는 상단에서 확인</span>
          </div>
        </div>
      </footer>
        </>
      )}

      {/* Modals */}
      <ScannerModal
        key={activeSession?.id || 'master'}
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        activeSession={activeSession}
        onLookupAsset={lookupRoundAsset}
        onSaveAudit={handleSaveAudit}
        managedAuditStatuses={managedCategories.filter((c) => c.type === 'auditStatus')}
        onOpenNewAssetModal={(code) => {
          setFormAsset(null);
          setFormPrefillCode(code);
          setIsFormOpen(true);
        }}
      />

      <AssetDetailModal
        key={activeSession?.id || 'master'}
        sessionId={activeSession?.id}
        isOpen={isDetailOpen}
        asset={assets.find(a => a.자산코드 === detailAsset?.자산코드) || detailAsset}
        onClose={() => setIsDetailOpen(false)}
        onOpenEdit={(a) => {
          setIsDetailOpen(false);
          setFormAsset(masterAssets.find(item => item.자산코드 === a.자산코드) || a);
          setIsFormOpen(true);
        }}
        onDeleteAsset={handleDeleteAsset}
        onOpenMove={(a) => {
          setIsDetailOpen(false);
          setMoveAsset(masterAssets.find(item => item.자산코드 === a.자산코드) || a);
          setIsMoveOpen(true);
        }}
        onOpenDisposal={(a) => {
          setIsDetailOpen(false);
          setDisposalAsset(masterAssets.find(item => item.자산코드 === a.자산코드) || a);
          setIsDisposalOpen(true);
        }}
        onOpenAudit={(a) => {
          setIsDetailOpen(false);
          setAuditDirectAsset(a);
          setIsAuditDirectOpen(true);
        }}
        onOpenQrPrint={(a) => handleOpenQrPrint([a])}
      />

      <AssetFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setFormPrefillLocation('');
        }}
        initialAsset={formAsset}
        initialLocation={formPrefillLocation}
        onSave={handleSaveAsset}
        existingCodes={assets.map((a) => a.자산코드)}
        managedCategories={managedCategories.filter((c) => c.type === 'category' || c.masterCode === 'ASET_CAT_CD')}
        managedLocations={managedCategories.filter((c) => c.type === 'location' || c.masterCode === 'ASET_LC_CD')}
        managedDepartments={managedCategories.filter((c) => c.type === 'department' || c.masterCode === 'DEPT_CD')}
        managedStatuses={managedCategories.filter((c) => c.type === 'status' || c.masterCode === 'ASET_STAT_CD')}
        managedUnits={managedCategories.filter((c) => c.type === 'unit' || c.masterCode === 'ASET_UNIT_CD')}
        managedUsages={managedCategories.filter((c) => c.type === 'usage' || c.masterCode === 'ASET_USG_CD')}
        managedParkingLots={managedCategories.filter((c) => c.type === 'parking' || c.masterCode === 'PKLOT_CD')}
        allManagedCategories={managedCategories}
      />

      <MoveModal
        isOpen={isMoveOpen}
        onClose={() => setIsMoveOpen(false)}
        asset={moveAsset}
        onSaveMove={handleSaveMove}
        managedLocations={managedCategories.filter((c) => c.type === 'location' || c.masterCode === 'ASET_LC_CD')}
        managedDepartments={managedCategories.filter((c) => c.type === 'department' || c.masterCode === 'DEPT_CD')}
      />

      <DisposalModal
        isOpen={isDisposalOpen}
        onClose={() => setIsDisposalOpen(false)}
        asset={disposalAsset}
        onSaveDisposal={handleSaveDisposal}
      />

      <AuditDirectModal
        key={activeSession?.id || 'master'}
        isOpen={isAuditDirectOpen}
        onClose={() => setIsAuditDirectOpen(false)}
        asset={auditDirectAsset}
        activeSession={activeSession}
        onSaveAudit={handleSaveAudit}
        managedAuditStatuses={managedCategories.filter((c) => c.type === 'auditStatus')}
      />

      <BulkAuditModal
        key={`bulk-${activeSession?.id || 'master'}`}
        isOpen={isBulkAuditOpen}
        onClose={() => setIsBulkAuditOpen(false)}
        assets={assets.filter((a) => selectedCodes.has(a.자산코드))}
        activeSession={activeSession}
        managedAuditStatuses={managedCategories.filter((c) => c.type === 'auditStatus' || c.masterCode === 'AUDIT_STAT_CD')}
        managedDepartments={managedCategories.filter((c) => c.type === 'department' || c.masterCode === 'DEPT_CD')}
        allAssets={masterAssets}
        onApply={handleBulkApplyAudit}
      />

      <AuditSessionManager
        isAdmin={isAdminLoggedIn}
        onDeleteSession={async (session, confirmName) => {
          await deleteAuditSessionFromServer(session.id, confirmName);
          if (selectedSessionId === session.id) setActiveSession(null);
          await refreshData();
          showToast(`회차 [${session.name}]와 해당 조사 이력을 삭제했습니다. 공통 비품은 유지됩니다.`);
        }}
        isOpen={isSessionManagerOpen}
        onClose={() => setIsSessionManagerOpen(false)}
        sessions={sessions}
        activeSession={activeSession}
        onSelectSession={(sess) => {
          setActiveSession(sess);
          showToast(`[${sess.name}] 회차로 전환되었습니다.`);
        }}
        onCreateSession={async (newSess) => {
          await putAuditSession(newSess);
          await syncAuditSessionToServer(newSess);
          await refreshData();
          setActiveSession(newSess);
          showToast(`새 조사 회차 [${newSess.name}]가 개설되었습니다.`);
        }}
        assets={masterAssets}
        allAuditRecords={allAuditRecords}
      />

      <ExcelUploadModal
        key={activeSession?.id || 'master'}
        isOpen={isExcelUploadOpen}
        onClose={() => setIsExcelUploadOpen(false)}
        scopeName={activeSession?.name || '공통 자산대장 (회차 미지정)'}
        existingAssets={masterAssets}
        onCommitUpload={handleCommitExcelUpload}
      />

      {/* QR Label Print & Preview Modal */}
      <QrLabelPrintModal
        isOpen={isQrPrintOpen}
        onClose={() => setIsQrPrintOpen(false)}
        assets={qrPrintAssets}
      />

      {/* Floating Batch Selection Bar */}
      {selectedCodes.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl border border-slate-700 flex items-center gap-4 text-xs font-semibold no-print animate-fade-in">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
            <span>
              선택된 비품 <strong className="text-blue-300 text-sm tabular-nums">{selectedCodes.size}</strong>개
            </span>
          </div>
          <div className="h-4 w-px bg-slate-700"></div>
          <button
            onClick={() => {
              const target = assets.filter((a) => selectedCodes.has(a.자산코드));
              handleOpenQrPrint(target);
            }}
            className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl flex items-center gap-1.5 transition font-bold shadow-xs"
            title="선택한 비품을 폼텍 3105(21칸) 규격 QR 라벨로 인쇄합니다."
          >
            <Printer className="w-3.5 h-3.5" />
            폼텍 3105 QR 라벨 인쇄 ({selectedCodes.size}개)
          </button>
          <button
            onClick={() => {
              const selectedList = assets.filter((a) => selectedCodes.has(a.자산코드));
              handleOpenDownloadOptionModal('fixedAsset', selectedList);
            }}
            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl flex items-center gap-1.5 transition font-bold shadow-xs"
            title="선택한 비품을 고정자산일괄입력 양식(30컬럼 .xlsx)으로 내보냅니다."
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            고정자산 엑셀 내보내기 ({selectedCodes.size}개)
          </button>
          <button
            onClick={() => setIsBulkAuditOpen(true)}
            className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl flex items-center gap-1.5 transition font-bold shadow-xs"
            title="선택한 비품의 재물조사·운영 정보를 한 번에 수정합니다."
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            일괄수정 ({selectedCodes.size}개)
          </button>
          <button
            onClick={handleBulkDelete}
            className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl flex items-center gap-1.5 transition font-bold shadow-xs"
            title="선택한 비품을 시스템에서 영구 삭제합니다."
          >
            <Trash2 className="w-3.5 h-3.5" />
            선택 삭제 ({selectedCodes.size}개)
          </button>
          <button
            onClick={() => {
              const target = assets.filter((a) => selectedCodes.has(a.자산코드));
              handleOpenQrPrint(target);
            }}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl flex items-center gap-1.5 transition border border-slate-700"
          >
            <Download className="w-3.5 h-3.5 text-blue-300" />
            개별 PNG 다운로드
          </button>
          <button
            onClick={() => setSelectedCodes(new Set())}
            className="px-2.5 py-1.5 text-slate-400 hover:text-white rounded-xl transition"
          >
            선택 해제
          </button>
        </div>
      )}

      {/* 30-Column Fixed Asset Excel Export Modal (Section 7) */}
      <FixedAssetExportModal
        isOpen={isFixedAssetExportOpen}
        onClose={() => setIsFixedAssetExportOpen(false)}
        allAssets={assets}
        filteredAssets={filteredAssets}
        selectedCodes={selectedCodes}
        selectedAssets={assets.filter((a) => selectedCodes.has(a.자산코드))}
      />

      {/* Annual Audit Result Report Modal (Section 8) */}
      <AnnualAuditReportModal
        isOpen={isAnnualReportOpen}
        onClose={() => setIsAnnualReportOpen(false)}
        assets={assets}
        auditRecords={roundRecords}
        activeSession={activeSession}
        onOpenFixedAssetExport={() => {
          setIsAnnualReportOpen(false);
          setIsFixedAssetExportOpen(true);
        }}
        onExportDisposedExcel={handleExportDisposedAssets}
      />

      {/* Asset Edit History Modal (Section 9) */}
      <AssetHistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        histories={assetHistories}
        onShowToast={showToast}
      />

      {/* Admin Login & Settings Modals */}
      <AdminLoginModal
        isOpen={isAdminLoginOpen}
        onClose={() => setIsAdminLoginOpen(false)}
        onLoginSuccess={(user) => {
          setAdminUser(user);
          setIsAdminLoggedIn(true);
          setIsAdminLoginOpen(false);
          setIsAdminSettingsOpen(true);
          showToast(`관리자(${user.name}) 계정으로 인증되었습니다.`);
        }}
      />

      <AdminSettingsModal
        isOpen={isAdminSettingsOpen}
        onClose={() => setIsAdminSettingsOpen(false)}
        adminUser={adminUser}
        onLogout={() => {
          setAdminUser(null);
          setIsAdminLoggedIn(false);
          setIsAdminSettingsOpen(false);
          showToast('관리자 세션이 종료되었습니다.');
        }}
        categories={managedCategories}
        assets={masterAssets}
        showToast={showToast}
        onCategoriesUpdated={async () => {
          await loadCategories();
        }}
      />

      {/* 엑셀 다운로드 옵션 선택 모달 (선택창: 폐기 제외 / 전체 포함) */}
      {downloadOptionConfig && (
        <ExcelDownloadOptionModal
          isOpen={downloadOptionConfig.isOpen}
          onClose={() => setDownloadOptionConfig(null)}
          onDownload={handleExecuteExcelDownload}
          featureTitle={downloadOptionConfig.featureTitle}
          assets={downloadOptionConfig.sourceAssets}
          onOpenAdvancedPreview={
            downloadOptionConfig.feature === 'fixedAsset'
              ? () => setIsFixedAssetExportOpen(true)
              : undefined
          }
        />
      )}
    </div>
  );
}
