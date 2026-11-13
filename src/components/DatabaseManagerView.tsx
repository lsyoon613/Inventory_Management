import React, { useState, useEffect, useMemo } from 'react';
import {
  Database,
  Server,
  HardDrive,
  RefreshCw,
  Download,
  Upload,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  ExternalLink,
  Clock,
  Smartphone,
  Monitor,
  Search,
  Trash2,
  History,
  List,
  Calendar,
  Layers,
  ArrowRight,
  ShieldCheck,
  FileText,
  Activity,
  AlertCircle
} from 'lucide-react';
import {
  Asset,
  AuditRecord,
  AuditSession,
  MoveRecord,
  DisposalRecord,
  AssetEditHistory
} from '../types';
import {
  fetchDatabaseStatus,
  fetchDatabaseBackups,
  createManualDatabaseBackup,
  restoreDatabaseFromBackup,
  fetchSyncLogs,
  DatabaseStatusResponse,
  BackupFileInfo,
  SyncLogItem,
  testGoogleSheetConnection,
  syncAllAuditsToGoogleSheet
} from '../services/api';
import { resetBusinessData, getStoredAdminToken } from '../services/api';

interface DatabaseManagerViewProps {
  assets: Asset[];
  auditRecords: AuditRecord[];
  auditSessions: AuditSession[];
  moveRecords: MoveRecord[];
  disposalRecords: DisposalRecord[];
  assetHistories: AssetEditHistory[];
  onRefreshAll: () => Promise<void>;
  showToast: (msg: string) => void;
}

type DataViewerTab =
  | 'assets'
  | 'auditRecords'
  | 'sessions'
  | 'histories'
  | 'disposals'
  | 'moves'
  | 'syncLogs';

export const DatabaseManagerView: React.FC<DatabaseManagerViewProps> = ({
  assets,
  auditRecords,
  auditSessions,
  moveRecords,
  disposalRecords,
  assetHistories,
  onRefreshAll,
  showToast
}) => {
  // DB status state
  const [dbStatus, setDbStatus] = useState<DatabaseStatusResponse | null>(null);
  const usesSheets = dbStatus?.dbInfo.engine.startsWith('Google Sheets') ?? false;
  const [backups, setBackups] = useState<BackupFileInfo[]>([]);
  const [syncLogs, setSyncLogs] = useState<SyncLogItem[]>([]);
  const [isLoadingStatus, setIsLoadingStatus] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [showResetForm, setShowResetForm] = useState(false);
  const [resetConfirmation, setResetConfirmation] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [isCreatingBackup, setIsCreatingBackup] = useState(false);
  const [isTestingSheet, setIsTestingSheet] = useState(false);
  const [isSyncingAllSheet, setIsSyncingAllSheet] = useState(false);

  // Restore Modal State
  const [restoreConfirmFile, setRestoreConfirmFile] = useState<BackupFileInfo | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);

  // Data Viewer Tab
  const [viewerTab, setViewerTab] = useState<DataViewerTab>('assets');
  const [searchQuery, setSearchQuery] = useState('');

  // Load Status and Backups
  const loadInfo = async () => {
    setIsLoadingStatus(true);
    try {
      const [statusRes, backupsRes, logsRes] = await Promise.all([
        fetchDatabaseStatus(),
        fetchDatabaseBackups(),
        fetchSyncLogs()
      ]);
      if (statusRes) setDbStatus(statusRes);
      if (backupsRes.success) setBackups(backupsRes.backups);
      if (logsRes.success) setSyncLogs(logsRes.logs);
    } catch (e) {
      console.warn('Failed to load DB info:', e);
    } finally {
      setIsLoadingStatus(false);
    }
  };

  useEffect(() => {
    loadInfo();
    const interval = setInterval(loadInfo, 15000);
    return () => clearInterval(interval);
  }, []);

  // Handle Manual Backup Creation
  const handleCreateBackup = async () => {
    setIsCreatingBackup(true);
    try {
      const res = await createManualDatabaseBackup();
      if (res.success) {
        showToast('전체 데이터베이스 수동 백업이 생성되었습니다.');
        await loadInfo();
      } else {
        alert(res.message || '백업 생성에 실패했습니다.');
      }
    } catch (err: any) {
      alert(`백업 생성 오류: ${err.message}`);
    } finally {
      setIsCreatingBackup(false);
    }
  };

  // Handle Restore
  const handleExecuteRestore = async () => {
    if (!restoreConfirmFile) return;
    setIsRestoring(true);
    try {
      const res = await restoreDatabaseFromBackup(restoreConfirmFile.fileName);
      if (res.success) {
        showToast(res.message);
        setRestoreConfirmFile(null);
        await onRefreshAll();
        await loadInfo();
      } else {
        alert(res.message || '복원에 실패했습니다.');
      }
    } catch (err: any) {
      alert(`복원 오류: ${err.message}`);
    } finally {
      setIsRestoring(false);
    }
  };

  // Handle Google Sheet Connection Test
  const handleTestGoogleSheet = async () => {
    setIsTestingSheet(true);
    try {
      const res = await testGoogleSheetConnection();
      if (res.success) {
        showToast('구글 스프레드시트(재물조사결과표) 연동 테스트 성공! 정상 응답을 수신했습니다.');
        await loadInfo();
      } else {
        alert(res.message || '구글 시트 연동 테스트에 실패했습니다.');
      }
    } catch (err: any) {
      alert(`구글 시트 연동 테스트 오류: ${err.message}`);
    } finally {
      setIsTestingSheet(false);
    }
  };

  // Handle Sync All Audits to Google Sheet
  const handleSyncAllGoogleSheet = async () => {
    if (
      !confirm(
        `현재 데이터베이스에 저장된 총 ${auditRecords.length}건의 재물조사 누적기록을 구글 시트('재물조사결과표')로 전송하시겠습니까?`
      )
    ) {
      return;
    }
    setIsSyncingAllSheet(true);
    try {
      const res = await syncAllAuditsToGoogleSheet();
      if (res.success) {
        showToast(res.message || '전체 재물조사 결과가 구글 시트에 전송되었습니다.');
        await loadInfo();
      } else {
        alert(res.message || '동기화 중 오류가 발생했습니다.');
      }
    } catch (err: any) {
      alert(`구글 시트 동기화 오류: ${err.message}`);
    } finally {
      setIsSyncingAllSheet(false);
    }
  };

  // Filtered Data based on tab and searchQuery
  const filteredAssets = useMemo(() => {
    if (!searchQuery.trim()) return assets;
    const q = searchQuery.toLowerCase().trim();
    return assets.filter(
      (a) =>
        (a.자산코드 && a.자산코드.toLowerCase().includes(q)) ||
        (a.자산명 && a.자산명.toLowerCase().includes(q)) ||
        (a.자산위치 && a.자산위치.toLowerCase().includes(q)) ||
        (a.운영부서 && a.운영부서.toLowerCase().includes(q))
    );
  }, [assets, searchQuery]);

  const filteredAuditRecords = useMemo(() => {
    if (!searchQuery.trim()) return auditRecords;
    const q = searchQuery.toLowerCase().trim();
    return auditRecords.filter(
      (r) =>
        (r.assetCode && r.assetCode.toLowerCase().includes(q)) ||
        (r.sessionName && r.sessionName.toLowerCase().includes(q)) ||
        (r.result && r.result.toLowerCase().includes(q)) ||
        (r.memo && r.memo.toLowerCase().includes(q))
    );
  }, [auditRecords, searchQuery]);

  const filteredHistories = useMemo(() => {
    if (!searchQuery.trim()) return assetHistories;
    const q = searchQuery.toLowerCase().trim();
    return assetHistories.filter(
      (h) =>
        (h.assetCode && h.assetCode.toLowerCase().includes(q)) ||
        (h.assetName && h.assetName.toLowerCase().includes(q)) ||
        (h.changeType && h.changeType.toLowerCase().includes(q)) ||
        (h.reason && h.reason.toLowerCase().includes(q))
    );
  }, [assetHistories, searchQuery]);

  const filteredDisposals = useMemo(() => {
    if (!searchQuery.trim()) return disposalRecords;
    const q = searchQuery.toLowerCase().trim();
    return disposalRecords.filter(
      (d) =>
        (d.assetCode && d.assetCode.toLowerCase().includes(q)) ||
        (d.assetName && d.assetName.toLowerCase().includes(q)) ||
        (d.reason && d.reason.toLowerCase().includes(q))
    );
  }, [disposalRecords, searchQuery]);

  return (
    <div className="flex-1 flex flex-col overflow-y-auto bg-slate-50 p-6 space-y-6">
      {/* 1. Header Overview & Connection Status Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-xl bg-emerald-600 flex items-center justify-center text-white shadow-xs shrink-0">
              <Database className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-slate-900 leading-tight">
                  중앙 데이터베이스 관리
                </h3>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  {dbStatus?.success ? '저장소 조회 확인됨' : '저장소 확인 필요'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {usesSheets ? '구글 시트에 저장된 자료를 모바일과 PC가 함께 사용합니다.' : '모바일과 PC의 서버 저장 기록을 확인합니다. 운영 배포 시 영구 저장소 연결이 필요합니다.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadInfo}
              disabled={isLoadingStatus}
              className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingStatus ? 'animate-spin' : ''}`} />
              새로고침
            </button>
            <button
              onClick={handleCreateBackup}
              disabled={isCreatingBackup || usesSheets}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs transition flex items-center gap-1.5 disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              {isCreatingBackup ? '백업 생성 중...' : '스냅샷 즉시 백업'}
            </button>
            <a
              href="/api/db/export-all"
              download
              className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              전체 DB 엑셀 다운로드
            </a>
          </div>
        </div>

        {/* Status Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
            <span className="text-[11px] font-semibold text-slate-500 block">등록 비품 대장</span>
            <span className="text-lg font-bold text-slate-900 mt-0.5 block">
              {(assets || []).length.toLocaleString()} <span className="text-xs font-normal text-slate-500">건</span>
            </span>
          </div>
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
            <span className="text-[11px] font-semibold text-slate-500 block">재물조사 누적기록</span>
            <span className="text-lg font-bold text-blue-600 mt-0.5 block">
              {(auditRecords || []).length.toLocaleString()} <span className="text-xs font-normal text-slate-500">건</span>
            </span>
          </div>
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
            <span className="text-[11px] font-semibold text-slate-500 block">조사 회차</span>
            <span className="text-lg font-bold text-slate-900 mt-0.5 block">
              {(auditSessions || []).length.toLocaleString()} <span className="text-xs font-normal text-slate-500">회차</span>
            </span>
          </div>
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
            <span className="text-[11px] font-semibold text-slate-500 block">폐기 자산 관리</span>
            <span className="text-lg font-bold text-rose-600 mt-0.5 block">
              {(disposalRecords || []).length.toLocaleString()} <span className="text-xs font-normal text-slate-500">건</span>
            </span>
          </div>
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
            <span className="text-[11px] font-semibold text-slate-500 block">데이터 변경 이력</span>
            <span className="text-lg font-bold text-purple-600 mt-0.5 block">
              {(assetHistories || []).length.toLocaleString()} <span className="text-xs font-normal text-slate-500">건</span>
            </span>
          </div>
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
            <span className="text-[11px] font-semibold text-slate-500 block">실시간 연동 기기</span>
            <span className="text-lg font-bold text-emerald-600 mt-0.5 block flex items-center gap-1">
              <Activity className="w-4 h-4 text-emerald-500" />
              {dbStatus?.dbInfo.activeClients || 1} <span className="text-xs font-normal text-slate-500">대</span>
            </span>
          </div>
        </div>

        {/* Database Technical Details & Cloud Connectors */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 text-xs">
          {/* Left: Storage Engine */}
          <div className="bg-blue-50/50 border border-blue-100 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center gap-2 font-bold text-blue-900">
              <Server className="w-4 h-4 text-blue-600" />
              서버 저장소 정보
            </div>
            <div className="text-slate-600 space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-500">데이터베이스 유형:</span>
                <span className="font-semibold text-slate-800">
                  {dbStatus?.dbInfo.type || '서버 저장소 확인 필요'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">물리 저장 경로:</span>
                <span className="font-mono text-slate-700 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                  data/app_store.json
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">마지막 디스크 저장:</span>
                <span className="font-semibold text-slate-800">
                  {dbStatus?.dbInfo.lastModified
                    ? new Date(dbStatus.dbInfo.lastModified).toLocaleString('ko-KR')
                    : '실시간 반영 완료'}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Cloud DB & Google Workspace Integrations */}
          <div className="bg-emerald-50/50 border border-emerald-100 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between font-bold text-emerald-900">
              <div className="flex items-center gap-2">
                <ExternalLink className="w-4 h-4 text-emerald-600" />
                외부 클라우드 데이터베이스 콘솔 바로가기
              </div>
              <span className="text-[10px] bg-emerald-200/60 text-emerald-800 px-2 py-0.5 rounded-full font-bold">
                연결 지원
              </span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              {usesSheets ? '운영 자료는 연결된 구글 스프레드시트에 보관됩니다. 백업은 시트의 사본 만들기를 사용하세요.' : '현재 연결된 저장소를 확인하고 전체 자료를 엑셀로 내려받을 수 있습니다.'}
            </p>
            <div className="flex items-center gap-2 pt-1">
              <a
                href="https://sheets.google.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300/60 rounded-md transition"
              >
                구글 스프레드시트 열기
                <ExternalLink className="w-3 h-3 text-amber-700" />
              </a>
              <a
                href="/api/db/export-all"
                download
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300/60 rounded-md transition"
              >
                Google 시트용 엑셀 즉시 생성
                <Download className="w-3 h-3 text-emerald-700" />
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Google Spreadsheet Real-Time Web App Integration Center */}
      <div className="bg-gradient-to-br from-emerald-50 via-white to-teal-50/40 rounded-2xl border-2 border-emerald-500/40 shadow-xs p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center text-white shadow-sm shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-base font-bold text-slate-900">
                  구글 스프레드시트 저장·조회
                </h4>
                <span className="text-[11px] bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                  {dbStatus?.dbInfo.googleSheetConfig?.enabled ? '연결 설정됨' : '연결 설정 필요'}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                {usesSheets ? '재물조사 완료를 누르면 조사 결과와 비품의 최신 상태를 함께 저장합니다. 정정 시 기존 기록을 갱신하고 변경 전후 내용도 남깁니다. 저장 확인 전에는 기기에 임시 보관됩니다.' : '재물조사 완료를 누른 뒤 화면에 표시되는 서버 저장 상태와 시트 반영 상태를 확인하세요.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTestGoogleSheet}
              disabled={isTestingSheet}
              className="px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 rounded-lg transition flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-emerald-600 ${isTestingSheet ? 'animate-spin' : ''}`} />
              저장소 연결 확인
            </button>
            <button
              type="button"
              onClick={handleSyncAllGoogleSheet}
              disabled={isSyncingAllSheet || usesSheets || auditRecords.length === 0}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition shadow-xs flex items-center gap-1.5 disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              누적 기록 전체 전송 ({auditRecords.length}건)
            </button>
          </div>
        </div>

        {/* Configuration & Field Mappings */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
          <div className="bg-white/80 border border-emerald-200/80 rounded-xl p-3 space-y-1.5">
            <span className="font-bold text-emerald-950 flex items-center gap-1.5">
              <ExternalLink className="w-3.5 h-3.5 text-emerald-600" />
              연동 웹 앱 주소 (Web App URL)
            </span>
            <div className="font-mono text-[11px] text-slate-700 bg-slate-50 p-2 rounded-lg border border-slate-200 break-all select-all">
              {dbStatus?.dbInfo.googleSheetConfig?.webAppUrl ||
                '연결된 구글 시트 없음'}
            </div>
            <div className="flex justify-between text-[11px] text-slate-500 pt-0.5">
              <span>대상 시트명: <strong className="text-emerald-800">{usesSheets ? '재물조사결과표' : '재물조사결과표'}</strong></span>
              <span>조사 기록: <strong className="text-emerald-700 font-mono">{auditRecords.length}건</strong></span>
            </div>
          </div>

          <div className="bg-white/80 border border-emerald-200/80 rounded-xl p-3 space-y-1.5">
            <span className="font-bold text-slate-800 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              시트에 저장되는 주요 조사 항목
            </span>
            <div className="grid grid-cols-3 gap-1.5 pt-0.5">
              {[
                { no: 1, name: '회차명' },
                { no: 2, name: '자산코드' },
                { no: 3, name: '비품명' },
                { no: 4, name: '조사일자' },
                { no: 5, name: '조사결과' },
                { no: 6, name: '전산등록위치' },
                { no: 7, name: '실제확인위치' },
                { no: 8, name: '조사메모' },
                { no: 9, name: '조사완료여부' }
              ].map((item) => (
                <div
                  key={item.name}
                  className="bg-emerald-50/70 border border-emerald-200/70 rounded-md px-2 py-1 flex items-center gap-1 text-[11px]"
                >
                  <span className="w-4 h-4 rounded-full bg-emerald-200 text-emerald-800 font-bold text-[10px] flex items-center justify-center shrink-0">
                    {item.no}
                  </span>
                  <span className="font-semibold text-slate-800 truncate">{item.name}</span>
                </div>
              ))}
            </div>
            <p className="text-[10px] text-slate-500 pt-1">
              * [재물조사 완료] 버튼 클릭 시 9가지 항목이 '재물조사결과표' 시트에 안전하게 쌓입니다.
            </p>
          </div>
        </div>

        {/* '자산대장' Sheet Sync Status */}
        <div className="p-3 bg-white/90 border border-emerald-200 rounded-xl text-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-900 flex items-center gap-1.5">
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              '자산대장' 시트 실시간 연동 규칙
            </span>
            <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-semibold">
              양방향 동기화 활성
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
            <div className="p-2 bg-emerald-50/50 rounded-lg border border-emerald-100">
              <div className="font-semibold text-emerald-900">1. 신규 비품 등록</div>
              <p className="text-slate-600 text-[10px] mt-0.5">
                <code className="bg-white px-1 py-0.5 rounded text-emerald-700">action: 'addAsset'</code><br />
                자산대장 시트에 새 행으로 즉시 추가
              </p>
            </div>
            <div className="p-2 bg-blue-50/50 rounded-lg border border-blue-100">
              <div className="font-semibold text-blue-900">2. 비품 정보 수정</div>
              <p className="text-slate-600 text-[10px] mt-0.5">
                <code className="bg-white px-1 py-0.5 rounded text-blue-700">action: 'updateAsset'</code><br />
                자산대장 시트의 해당 내용 실시간 수정
              </p>
            </div>
            <div className="p-2 bg-purple-50/50 rounded-lg border border-purple-100">
              <div className="font-semibold text-purple-900">3. 최신 대장 조회</div>
              <p className="text-slate-600 text-[10px] mt-0.5">
                <code className="bg-white px-1 py-0.5 rounded text-purple-700">?action=getAsset</code><br />
                앱 시작 및 새로고침 시 최신 대장 불러오기
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Database Backup & Restore Center */}
      <section className="bg-white rounded-2xl border border-red-200 p-6 space-y-3">
        <h4 className="font-bold text-slate-900">테스트 종료 후 빈 자료로 시작</h4>
        <p className="text-sm text-slate-600">비품, 조사 회차, 조사 결과, 이동·폐기·수정이력과 저장 확인 기록을 모두 삭제합니다. 위치·부서·상태 등의 설정과 관리자 계정은 유지합니다. 테스트 완료 후, 운영 입력을 시작하기 전에 한 번만 실행하세요.</p>
        <button type="button" disabled={isResetting} className="border border-red-400 text-red-700 rounded px-4 py-2 hover:bg-red-50 cursor-pointer disabled:opacity-50" onClick={() => {
          setResetMessage('');
          setShowResetForm(true);
        }}>전체 비품자료 초기화 (관리자)</button>
        {showResetForm && (
          <div className="border border-red-200 rounded-lg bg-red-50 p-4 space-y-3">
            <p className="text-sm text-red-900">테스트를 모두 마친 뒤 실행하세요. 모든 기기의 입력을 중단하고, 아래 문구를 정확히 입력한 뒤 초기화 실행을 누르세요.</p>
            <label htmlFor="reset-business-confirmation" className="block text-sm font-semibold text-red-900">테스트 완료 후 전체 비품자료 초기화</label>
            <input id="reset-business-confirmation" type="text" autoComplete="off" value={resetConfirmation} disabled={isResetting} onChange={event => setResetConfirmation(event.target.value)} className="w-full border border-red-300 rounded px-3 py-2 bg-white text-slate-900" />
            <div className="flex gap-3">
              <button type="button" disabled={isResetting || resetConfirmation !== '테스트 완료 후 전체 비품자료 초기화'} className="bg-red-700 text-white rounded px-4 py-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed" onClick={async () => {
                if (!getStoredAdminToken()) { setResetMessage('앱의 관리자 모드에 다시 로그인한 뒤 실행하세요.'); return; }
                setIsResetting(true);
                setResetMessage('서버에서 초기화 중입니다. 완료 안내가 나올 때까지 기다려 주세요.');
                try {
                  const data = await resetBusinessData(resetConfirmation);
                  setResetMessage(data.message);
                  setResetConfirmation('');
                  setShowResetForm(false);
                  await onRefreshAll();
                  await loadInfo();
                } catch (error: any) { setResetMessage(error.message || '초기화를 확인하지 못했습니다.'); }
                finally { setIsResetting(false); }
              }}>{isResetting ? '초기화 중…' : '초기화 실행'}</button>
              <button type="button" disabled={isResetting} className="border border-slate-300 rounded px-4 py-2 bg-white cursor-pointer" onClick={() => { setShowResetForm(false); setResetConfirmation(''); setResetMessage(''); }}>취소</button>
            </div>
          </div>
        )}
        {resetMessage && <p role="status" aria-live="polite" className="text-sm font-medium text-slate-900">{resetMessage}</p>}
      </section>
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-600 flex items-center justify-center text-white shadow-xs">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-base font-bold text-slate-900">데이터베이스 스냅샷 백업 &amp; 복원 센터</h4>
              <p className="text-xs text-slate-500">
                {usesSheets ? '구글 시트의 파일 → 사본 만들기로 백업하세요.' : `디스크 백업 목록 (${backups.length}개 파일)`}
              </p>
            </div>
          </div>

          <button
            onClick={handleCreateBackup}
            disabled={isCreatingBackup || usesSheets}
            className="px-3 py-1.5 text-xs font-semibold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-lg transition flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5 text-purple-600" />
            현재 상태 신규 백업 저장
          </button>
        </div>

        {backups.length === 0 ? (
          <div className="text-center py-6 text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
            {usesSheets ? '시트 저장 모드에서는 서버 임시 디스크에 백업하지 않습니다. 시트 사본을 별도로 보관하세요.' : '생성된 백업 파일이 없습니다. 상단의 [신규 백업 저장] 버튼을 눌러 스냅샷을 생성하세요.'}
          </div>
        ) : (
          <div className="border border-slate-200 rounded-xl overflow-hidden max-h-56 overflow-y-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-600 font-semibold sticky top-0 border-b border-slate-200">
                <tr>
                  <th className="px-3.5 py-2.5">백업 파일명</th>
                  <th className="px-3.5 py-2.5 w-24">용량</th>
                  <th className="px-3.5 py-2.5 w-44">생성 일시</th>
                  <th className="px-3.5 py-2.5 w-24 text-right">복원 작업</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {backups.map((b) => (
                  <tr key={b.fileName} className="hover:bg-slate-50/80 transition">
                    <td className="px-3.5 py-2 font-mono text-[11px] text-slate-900">
                      {b.fileName}
                    </td>
                    <td className="px-3.5 py-2 text-slate-500">{b.sizeFormatted}</td>
                    <td className="px-3.5 py-2 text-slate-500">
                      {new Date(b.createdAt).toLocaleString('ko-KR')}
                    </td>
                    <td className="px-3.5 py-2 text-right">
                      <button
                        onClick={() => setRestoreConfirmFile(b)}
                        className="px-2.5 py-1 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md transition"
                      >
                        이 시점으로 복원
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 3. Data Tables Direct Viewer (6 Core Areas) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h4 className="text-base font-bold text-slate-900">데이터베이스 6대 핵심 영역 직접 조회</h4>
            <p className="text-xs text-slate-500 mt-0.5">
              실제 데이터베이스에 저장된 원본 레코드를 구분하여 실시간 확인 및 검색할 수 있습니다.
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="자산코드, 자산명, 키워드 검색..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
          <button
            onClick={() => setViewerTab('assets')}
            className={`px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 transition shrink-0 ${
              viewerTab === 'assets'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            전체 비품 대장 ({assets.length})
          </button>
          <button
            onClick={() => setViewerTab('auditRecords')}
            className={`px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 transition shrink-0 ${
              viewerTab === 'auditRecords'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            재물조사 누적이력 ({auditRecords.length})
          </button>
          <button
            onClick={() => setViewerTab('sessions')}
            className={`px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 transition shrink-0 ${
              viewerTab === 'sessions'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            조사 회차 관리 ({auditSessions.length})
          </button>
          <button
            onClick={() => setViewerTab('histories')}
            className={`px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 transition shrink-0 ${
              viewerTab === 'histories'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            신규등록 &amp; 수정이력 ({assetHistories.length})
          </button>
          <button
            onClick={() => setViewerTab('disposals')}
            className={`px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 transition shrink-0 ${
              viewerTab === 'disposals'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            폐기 자산 목록 ({disposalRecords.length})
          </button>
          <button
            onClick={() => setViewerTab('syncLogs')}
            className={`px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 transition shrink-0 ${
              viewerTab === 'syncLogs'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            실시간 동기화 로그 ({syncLogs.length})
          </button>
        </div>

        {/* Tab 1: 전체 비품 대장 */}
        {viewerTab === 'assets' && (
          <div className="border border-slate-200 rounded-xl overflow-hidden max-h-96 overflow-y-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-700 font-semibold sticky top-0 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5">자산코드</th>
                  <th className="px-3 py-2.5">자산명</th>
                  <th className="px-3 py-2.5">분류</th>
                  <th className="px-3 py-2.5">취득일</th>
                  <th className="px-3 py-2.5">수량</th>
                  <th className="px-3 py-2.5">금액(원)</th>
                  <th className="px-3 py-2.5">상태</th>
                  <th className="px-3 py-2.5">위치</th>
                  <th className="px-3 py-2.5">운영부서</th>
                  <th className="px-3 py-2.5">최근조사결과</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredAssets.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                      등록된 비품 데이터가 없습니다. (엑셀 파일 일괄등록 대기 중)
                    </td>
                  </tr>
                ) : (
                  filteredAssets.map((a) => (
                    <tr key={a.자산코드} className="hover:bg-slate-50/80 transition">
                      <td className="px-3 py-2 font-mono font-bold text-slate-900">{a.자산코드}</td>
                      <td className="px-3 py-2 font-medium">{a.자산명}</td>
                      <td className="px-3 py-2 text-slate-500">{a.자산분류}</td>
                      <td className="px-3 py-2 text-slate-500">{a.취득일자}</td>
                      <td className="px-3 py-2">{a.현재수량 || 1}</td>
                      <td className="px-3 py-2 font-mono">{Number(a.자산금액 || 0).toLocaleString()}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            a.자산상태 === '폐기'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {a.자산상태 || '정상'}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-600">{a.자산위치}</td>
                      <td className="px-3 py-2 text-slate-600">{a.운영부서}</td>
                      <td className="px-3 py-2 font-semibold text-blue-600">
                        {a.최근재물조사결과 || '미조사'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 2: 재물조사 누적기록 */}
        {viewerTab === 'auditRecords' && (
          <div className="border border-slate-200 rounded-xl overflow-hidden max-h-96 overflow-y-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-700 font-semibold sticky top-0 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5">자산코드</th>
                  <th className="px-3 py-2.5">조사회차</th>
                  <th className="px-3 py-2.5">실사일자</th>
                  <th className="px-3 py-2.5">판정 결과</th>
                  <th className="px-3 py-2.5">대장 위치</th>
                  <th className="px-3 py-2.5">실제 확인 위치</th>
                  <th className="px-3 py-2.5">특이사항 메모</th>
                  <th className="px-3 py-2.5">저장 타임스탬프</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredAuditRecords.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      누적된 재물조사 기록이 없습니다.
                    </td>
                  </tr>
                ) : (
                  filteredAuditRecords.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-3 py-2 font-mono font-bold text-slate-900">{r.assetCode}</td>
                      <td className="px-3 py-2 text-slate-600">{r.sessionName || '정기 실사'}</td>
                      <td className="px-3 py-2 font-semibold text-slate-800">{r.auditDate}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            r.result === '정상'
                              ? 'bg-blue-100 text-blue-800'
                              : r.result === '위치불일치'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {r.result}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-500">{r.registeredLocation || '-'}</td>
                      <td className="px-3 py-2 font-semibold text-slate-800">{r.actualLocation || '-'}</td>
                      <td className="px-3 py-2 text-slate-600 max-w-xs truncate">{r.memo || '-'}</td>
                      <td className="px-3 py-2 text-slate-400 font-mono text-[10px]">
                        {r.auditTimestamp ? new Date(r.auditTimestamp).toLocaleString('ko-KR') : '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 3: 조사 회차 관리 */}
        {viewerTab === 'sessions' && (
          <div className="border border-slate-200 rounded-xl overflow-hidden max-h-96 overflow-y-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-700 font-semibold sticky top-0 border-b border-slate-200">
                <tr>
                  <th className="px-3.5 py-2.5">회차 ID</th>
                  <th className="px-3.5 py-2.5">회차명</th>
                  <th className="px-3.5 py-2.5">조사 시작일</th>
                  <th className="px-3.5 py-2.5">조사 종료일</th>
                  <th className="px-3.5 py-2.5">대상 부서</th>
                  <th className="px-3.5 py-2.5">진행 상태</th>
                  <th className="px-3.5 py-2.5">비고</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {auditSessions.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/80 transition">
                    <td className="px-3.5 py-2 font-mono text-slate-500">{s.id}</td>
                    <td className="px-3.5 py-2 font-bold text-slate-900">{s.name}</td>
                    <td className="px-3.5 py-2">{s.startDate}</td>
                    <td className="px-3.5 py-2">{s.endDate}</td>
                    <td className="px-3.5 py-2 text-slate-600">{s.targetDepartment || '전체'}</td>
                    <td className="px-3.5 py-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          s.status === 'active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {s.status === 'active' ? '진행중' : '완료'}
                      </span>
                    </td>
                    <td className="px-3.5 py-2 text-slate-500">{s.notes || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 4: 신규 등록 및 수정 이력 */}
        {viewerTab === 'histories' && (
          <div className="border border-slate-200 rounded-xl overflow-hidden max-h-96 overflow-y-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-700 font-semibold sticky top-0 border-b border-slate-200">
                <tr>
                  <th className="px-3.5 py-2.5">자산코드</th>
                  <th className="px-3.5 py-2.5">비품명</th>
                  <th className="px-3.5 py-2.5">구분</th>
                  <th className="px-3.5 py-2.5">변경 내용</th>
                  <th className="px-3.5 py-2.5">사유</th>
                  <th className="px-3.5 py-2.5">수정자</th>
                  <th className="px-3.5 py-2.5">일시</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredHistories.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      기록된 수정 내역이 없습니다.
                    </td>
                  </tr>
                ) : (
                  filteredHistories.map((h) => (
                    <tr key={h.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-3.5 py-2 font-mono font-bold text-slate-900">{h.assetCode}</td>
                      <td className="px-3.5 py-2 font-medium">{h.assetName}</td>
                      <td className="px-3.5 py-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800">
                          {h.changeType}
                        </span>
                      </td>
                      <td className="px-3.5 py-2 text-slate-700">
                        {h.changes && h.changes.length > 0 ? (
                          <div className="space-y-0.5">
                            {h.changes.map((c, i) => (
                              <div key={i} className="text-[11px]">
                                <span className="font-semibold text-slate-600">{c.fieldLabel}:</span>{' '}
                                <span className="text-slate-400 line-through">{c.beforeValue}</span> →{' '}
                                <span className="font-bold text-blue-700">{c.afterValue}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="px-3.5 py-2 text-slate-600 max-w-xs truncate">{h.reason}</td>
                      <td className="px-3.5 py-2 text-slate-500">{h.editor || '관리자'}</td>
                      <td className="px-3.5 py-2 text-slate-400 font-mono text-[10px]">
                        {h.editedAt ? new Date(h.editedAt).toLocaleString('ko-KR') : h.editedDate}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 5: 폐기 자산 목록 */}
        {viewerTab === 'disposals' && (
          <div className="border border-slate-200 rounded-xl overflow-hidden max-h-96 overflow-y-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-700 font-semibold sticky top-0 border-b border-slate-200">
                <tr>
                  <th className="px-3.5 py-2.5">자산코드</th>
                  <th className="px-3.5 py-2.5">비품명</th>
                  <th className="px-3.5 py-2.5">폐기일자</th>
                  <th className="px-3.5 py-2.5">수량</th>
                  <th className="px-3.5 py-2.5">처분방법</th>
                  <th className="px-3.5 py-2.5">매각금액(원)</th>
                  <th className="px-3.5 py-2.5">폐기 사유</th>
                  <th className="px-3.5 py-2.5">승인자</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredDisposals.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      폐기 처리된 자산이 없습니다.
                    </td>
                  </tr>
                ) : (
                  filteredDisposals.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-3.5 py-2 font-mono font-bold text-rose-700">{d.assetCode}</td>
                      <td className="px-3.5 py-2 font-medium">{d.assetName}</td>
                      <td className="px-3.5 py-2">{d.disposalDate}</td>
                      <td className="px-3.5 py-2">{d.quantity}</td>
                      <td className="px-3.5 py-2 font-semibold">{d.disposalMethod || '폐기'}</td>
                      <td className="px-3.5 py-2 font-mono">{Number(d.disposalAmount || 0).toLocaleString()}</td>
                      <td className="px-3.5 py-2 text-slate-600 max-w-xs truncate">{d.reason}</td>
                      <td className="px-3.5 py-2 text-slate-500">{d.approvedBy || '관리자'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 6: 실시간 동기화 로그 */}
        {viewerTab === 'syncLogs' && (
          <div className="border border-slate-200 rounded-xl overflow-hidden max-h-96 overflow-y-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-700 font-semibold sticky top-0 border-b border-slate-200">
                <tr>
                  <th className="px-3.5 py-2.5 w-44">발생 시각</th>
                  <th className="px-3.5 py-2.5 w-28">구분</th>
                  <th className="px-3.5 py-2.5 w-28">기기 환경</th>
                  <th className="px-3.5 py-2.5 w-20">상태</th>
                  <th className="px-3.5 py-2.5">상세 내용</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {syncLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      기록된 동기화 로그가 없습니다.
                    </td>
                  </tr>
                ) : (
                  syncLogs.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-3.5 py-2 font-mono text-slate-500">
                        {new Date(l.timestamp).toLocaleString('ko-KR')}
                      </td>
                      <td className="px-3.5 py-2 font-semibold text-slate-800">{l.type}</td>
                      <td className="px-3.5 py-2 text-slate-600">{l.device}</td>
                      <td className="px-3.5 py-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            l.status === 'success'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {l.status === 'success' ? '성공' : '실패'}
                        </span>
                      </td>
                      <td className="px-3.5 py-2 text-slate-700">{l.detail}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 4. Restore Confirmation Modal */}
      {restoreConfirmFile && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-rose-200 overflow-hidden p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h4 className="text-base font-bold text-slate-900">데이터베이스 복원 확인</h4>
                <p className="text-xs text-rose-600 font-medium">주의: 현재 데이터가 선택한 백업 시점으로 교체됩니다.</p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1.5 font-mono">
              <div className="text-slate-600">파일명: <strong className="text-slate-900">{restoreConfirmFile.fileName}</strong></div>
              <div className="text-slate-600">용량: {restoreConfirmFile.sizeFormatted}</div>
              <div className="text-slate-600">생성일: {new Date(restoreConfirmFile.createdAt).toLocaleString('ko-KR')}</div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              복원 실행 전 현재 상태의 안전 스냅샷이 자동으로 생성되며, 복원이 완료되면 연결된 모든 모바일 기기와 PC에 즉시 반영됩니다. 계속하시겠습니까?
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRestoreConfirmFile(null)}
                disabled={isRestoring}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleExecuteRestore}
                disabled={isRestoring}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-xs transition flex items-center gap-1.5 disabled:opacity-50"
              >
                {isRestoring ? '복원 진행 중...' : '데이터베이스 복원 실행'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
