import { assetsForSession, recordsForSession, latestAuditRecords } from '../../shared/auditScope';
import { koreaDate } from '../../shared/koreaDate';
import React, { useState } from 'react';
import { X, Plus, Calendar, CheckCircle2, AlertTriangle, Download, FolderCheck } from 'lucide-react';
import { Asset, AuditRecord, AuditSession } from '../types';
import { exportToLegacyExcel } from '../utils/excelUtils';

interface AuditSessionManagerProps {
  isOpen: boolean;
  isAdmin: boolean;
  onDeleteSession: (session: AuditSession, confirmName: string) => Promise<void>;
  onClose: () => void;
  sessions: AuditSession[];
  activeSession: AuditSession | null;
  onSelectSession: (session: AuditSession) => void;
  onCreateSession: (session: AuditSession) => Promise<void>;
  assets: Asset[];
  allAuditRecords: AuditRecord[];
}

export const AuditSessionManager: React.FC<AuditSessionManagerProps> = ({
  isOpen,
  isAdmin,
  onDeleteSession,
  onClose,
  sessions = [],
  activeSession,
  onSelectSession,
  onCreateSession,
  assets = [],
  allAuditRecords = []
}) => {
  const [deleting, setDeleting] = useState<AuditSession | null>(null);
  const [confirmName, setConfirmName] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [assignmentError, setAssignmentError] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState(koreaDate());
  const [endDate, setEndDate] = useState(
    koreaDate(Date.now() + 30 * 86400000)
  );
  const [targetDepartment, setTargetDepartment] = useState('전체');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const getSessionStats = (sessionId: string) => {
    const targets = assetsForSession(assets, allAuditRecords, sessionId);
    const sessionRecords = recordsForSession(assets, allAuditRecords, sessionId);
    const latest = latestAuditRecords(sessionRecords);
    const completed = latest.filter(r => r.isCompleted).length;
    const totalTarget = targets.length;
    const count = (result: string) => latest.filter(r => r.isCompleted && r.result === result).length;
    return { totalTarget, completed, uninspected: totalTarget - completed,
      normal: count('정상'), mismatch: count('위치불일치'), repair: count('수리필요'), unconfirmed: count('미확인'),
      completionRate: totalTarget ? Math.round(completed / totalTarget * 100) : 0, sessionRecords, targets };
  };
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName || !startDate) {
      alert('회차명과 시작일은 필수 입력 항목입니다.');
      return;
    }

    // 중복 회차 생성 방지 및 필수 값 유효성 검사 (화면 튕김 현상 방지)
    const isDuplicate = sessions.some((s) => s.name.toLowerCase() === cleanName.toLowerCase());
    if (isDuplicate) {
      alert(`이미 등록된 회차명 [${cleanName}]이(가) 존재합니다. 다른 이름을 사용해 주세요.`);
      return;
    }

    setIsSubmitting(true);
    try {
      const newSession: AuditSession = {
        id: `session-${Date.now()}`,
        name: cleanName,
        startDate,
        endDate: endDate || startDate,
        targetDepartment,
        status: 'active',
        notes: notes.trim(),
        createdAt: new Date().toISOString()
      };

      await onCreateSession(newSession);
      setShowCreateForm(false);
      setName('');
      setNotes('');
    } catch (err: any) {
      alert(`회차 생성 실패: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExportSession = (session: AuditSession) => {
    const { sessionRecords, targets } = getSessionStats(session.id);
    if (!targets.length) { setAssignmentError('이 회차에는 조사 대상 비품이 없습니다.'); return; }
    exportToLegacyExcel(targets, `${session.name}_조사결과`, {
      includeAuditSheet: true, auditRecords: sessionRecords, sessionName: session.name
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-6 pt-4 text-sm text-slate-600">
          비품 목록은 모든 회차가 공유합니다. 조사 결과·완료 여부·메모만 회차별로 관리합니다.
          {!isAdmin && <p>회차 삭제는 관리자 설정에서 로그인한 뒤 사용할 수 있습니다.</p>}
          {deleting && isAdmin && <div className="mt-3 border border-red-300 bg-red-50 rounded-lg p-3" role="group" aria-label="회차 삭제 확인">
            <p className="font-bold text-red-800">[{deleting.name}] 회차 삭제</p>
            <p>이 회차와 조사 이력 {allAuditRecords.filter(r => r.sessionId === deleting.id).length}건을 영구 삭제합니다. 공통 비품과 다른 회차 기록은 유지됩니다.</p>
            <label className="block mt-2">확인을 위해 회차 이름을 그대로 입력하세요.
              <input aria-label="삭제할 회차 이름" value={confirmName} onChange={e => setConfirmName(e.target.value)} disabled={deleteBusy} className="block border rounded p-2 w-full bg-white" />
            </label>
            <button className="mt-2 px-3 py-2 bg-red-700 text-white rounded disabled:opacity-40" disabled={deleteBusy || confirmName !== deleting.name} onClick={async () => {
              setDeleteBusy(true); setAssignmentError('');
              try { await onDeleteSession(deleting, confirmName); setDeleting(null); setConfirmName(''); }
              catch (error: any) { setAssignmentError(error.message || '회차 삭제에 실패했습니다.'); }
              finally { setDeleteBusy(false); }
            }}>{deleteBusy ? '삭제 중…' : '영구 삭제 확인'}</button>
            <button className="ml-2 px-3 py-2 border rounded" disabled={deleteBusy} onClick={() => { setDeleting(null); setConfirmName(''); }}>취소</button>
          </div>}
          {assignmentError && <p role="alert" className="text-red-700">{assignmentError}</p>}
        </div>
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <FolderCheck className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">재물조사 회차 관리</h2>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 rounded">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">
              상반기/하반기 또는 정기/수시 재물조사 회차를 구분하여 독립적으로 실사 결과를 집계합니다.
            </p>
            {!showCreateForm && (
              <button
                onClick={() => setShowCreateForm(true)}
                className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition shadow-xs"
              >
                <Plus className="w-4 h-4" />
                새 회차 시작
              </button>
            )}
          </div>

          {/* New Session Form */}
          {showCreateForm && (
            <form
              onSubmit={handleCreateSubmit}
              className="p-5 bg-blue-50/50 border border-blue-200 rounded-xl space-y-3"
            >
              <h3 className="text-sm font-bold text-blue-950">신규 재물조사 회차 개설</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    조사 회차명 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="예: 2026년도 하반기 정기 재물조사"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    조사 시작일 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    조사 종료예정일 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">비고 및 지침</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="예: 보건복지부 사회복지시설 관리지침 준수"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="px-3 py-1.5 border border-slate-300 text-slate-600 rounded-lg text-xs hover:bg-slate-50 transition"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition"
                >
                  개설 완료
                </button>
              </div>
            </form>
          )}

          {/* Session Cards List */}
          <div className="space-y-4">
            {sessions.map((sess) => {
              const isActive = activeSession?.id === sess.id;
              const stats = getSessionStats(sess.id);

              return (
                <div
                  key={sess.id}
                  className={`p-5 rounded-xl border transition ${
                    isActive
                      ? 'border-blue-500 bg-blue-50/20 shadow-xs ring-1 ring-blue-500'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-base font-bold text-slate-900">{sess.name}</h4>
                        {isActive ? (
                          <span className="text-[11px] bg-blue-600 text-white px-2 py-0.5 rounded-full font-semibold">
                            현재 활성 회차
                          </span>
                        ) : (
                          <button
                            onClick={() => onSelectSession(sess)}
                            className="text-[11px] text-blue-600 hover:underline font-semibold"
                          >
                            이 회차로 전환
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        기간: {sess.startDate} ~ {sess.endDate}
                        {sess.notes && <span>· {sess.notes}</span>}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isAdmin && <button disabled={deleteBusy} className="px-3 py-2 text-xs border border-red-300 text-red-700 rounded-lg" onClick={() => { setDeleting(sess); setConfirmName(''); setAssignmentError(''); }}>회차 삭제</button>}

                      <button
                        onClick={() => handleExportSession(sess)}
                        className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-medium flex items-center gap-1 transition"
                      >
                        <Download className="w-3.5 h-3.5" />
                        회차 결과 엑셀
                      </button>
                    </div>
                  </div>

                  {/* Progress Bar & KPI Metrics */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-semibold text-slate-700">
                        조사 진행률 ({stats.completed}건 완료 / 총 {stats.totalTarget}건 대상)
                      </span>
                      <span className="font-bold text-blue-700 tabular-nums">
                        {stats.completionRate}%
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 transition-all duration-300"
                        style={{ width: `${stats.completionRate}%` }}
                      />
                    </div>

                    {/* Breakdown Badges */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-3 text-xs">
                      <div className="bg-slate-50 p-2 rounded-lg border border-slate-100 text-center">
                        <span className="text-slate-400 block text-[11px]">미조사</span>
                        <strong className="text-slate-700 tabular-nums">{stats.uninspected}건</strong>
                      </div>
                      <div className="bg-emerald-50 p-2 rounded-lg border border-emerald-100 text-center">
                        <span className="text-emerald-600 block text-[11px]">정상 확인</span>
                        <strong className="text-emerald-800 tabular-nums">{stats.normal}건</strong>
                      </div>
                      <div className="bg-amber-50 p-2 rounded-lg border border-amber-100 text-center">
                        <span className="text-amber-600 block text-[11px]">위치불일치</span>
                        <strong className="text-amber-800 tabular-nums">{stats.mismatch}건</strong>
                      </div>
                      <div className="bg-rose-50 p-2 rounded-lg border border-rose-100 text-center">
                        <span className="text-rose-600 block text-[11px]">수리필요</span>
                        <strong className="text-rose-800 tabular-nums">{stats.repair}건</strong>
                      </div>
                      <div className="bg-slate-50 p-2 rounded-lg border border-slate-100 text-center">
                        <span className="text-slate-400 block text-[11px]">미확인</span>
                        <strong className="text-slate-700 tabular-nums">{stats.unconfirmed}건</strong>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end px-6 py-3 border-t border-slate-200 bg-slate-50">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 text-white rounded-lg text-xs font-semibold hover:bg-slate-700 transition"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
};
