import { Asset, AuditRecord, AuditSession, MoveRecord, DisposalRecord, AssetEditHistory } from '../types';

const DB_NAME = 'SocialWelfareAssetDB';
const DB_VERSION = 3;

export function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('이 브라우저는 IndexedDB를 지원하지 않습니다.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      // 1. Assets Store
      if (!db.objectStoreNames.contains('assets')) {
        const assetStore = db.createObjectStore('assets', { keyPath: '자산코드' });
        assetStore.createIndex('자산분류', '자산분류', { unique: false });
        assetStore.createIndex('자산상태', '자산상태', { unique: false });
        assetStore.createIndex('자산위치', '자산위치', { unique: false });
        assetStore.createIndex('운영부서', '운영부서', { unique: false });
      }

      // 2. Audit Sessions Store
      if (!db.objectStoreNames.contains('audit_sessions')) {
        db.createObjectStore('audit_sessions', { keyPath: 'id' });
      }

      // 3. Audit Records Store
      if (!db.objectStoreNames.contains('audit_records')) {
        const auditStore = db.createObjectStore('audit_records', { keyPath: 'id' });
        auditStore.createIndex('assetCode', 'assetCode', { unique: false });
        auditStore.createIndex('sessionId', 'sessionId', { unique: false });
        auditStore.createIndex('auditDate', 'auditDate', { unique: false });
      }

      // 4. Move Records Store
      if (!db.objectStoreNames.contains('move_records')) {
        const moveStore = db.createObjectStore('move_records', { keyPath: 'id' });
        moveStore.createIndex('assetCode', 'assetCode', { unique: false });
        moveStore.createIndex('moveDate', 'moveDate', { unique: false });
      }

      // 5. Disposal Records Store
      if (!db.objectStoreNames.contains('disposal_records')) {
        const dispStore = db.createObjectStore('disposal_records', { keyPath: 'id' });
        dispStore.createIndex('assetCode', 'assetCode', { unique: false });
        dispStore.createIndex('disposalDate', 'disposalDate', { unique: false });
      }

      // 6. Asset Histories Store
      if (!db.objectStoreNames.contains('asset_histories')) {
        const histStore = db.createObjectStore('asset_histories', { keyPath: 'id' });
        histStore.createIndex('assetCode', 'assetCode', { unique: false });
        histStore.createIndex('editedDate', 'editedDate', { unique: false });
        histStore.createIndex('changeType', 'changeType', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Helper generic for transactions
async function withTransaction<T>(
  storeNames: string | string[],
  mode: IDBTransactionMode,
  callback: (stores: Record<string, IDBObjectStore>) => Promise<T>
): Promise<T> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, mode);
    const names = Array.isArray(storeNames) ? storeNames : [storeNames];
    const storeMap: Record<string, IDBObjectStore> = {};
    names.forEach((name) => {
      storeMap[name] = tx.objectStore(name);
    });

    let result: T;
    callback(storeMap)
      .then((res) => {
        result = res;
      })
      .catch((err) => {
        try {
          tx.abort();
        } catch (_) {}
        reject(err);
      });

    tx.oncomplete = () => {
      resolve(result);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
  });
}

// ASSET CRUD
export async function getAllAssets(): Promise<Asset[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('assets', 'readonly');
    const store = tx.objectStore('assets');
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function getAssetByCode(code: string): Promise<Asset | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('assets', 'readonly');
    const store = tx.objectStore('assets');
    const req = store.get(code);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function putAsset(asset: Asset): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('assets', 'readwrite');
    const store = tx.objectStore('assets');
    const req = store.put(asset);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function putAssetsBatch(assets: Asset[]): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('assets', 'readwrite');
    const store = tx.objectStore('assets');
    for (const a of assets) {
      store.put(a);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Replaces the entire contents of the assets store with the provided assets array.
 * Guarantees that any asset deleted on the server is removed from local IndexedDB.
 */
export async function syncReplaceAllAssets(assets: Asset[]): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('assets', 'readwrite');
    const store = tx.objectStore('assets');
    const clearReq = store.clear();
    clearReq.onsuccess = () => {
      for (const a of assets) {
        store.put(a);
      }
    };
    clearReq.onerror = () => reject(clearReq.error);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteAsset(code: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('assets', 'readwrite');
    const store = tx.objectStore('assets');
    const req = store.delete(code);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function deleteAssetsBatch(codes: string[]): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('assets', 'readwrite');
    const store = tx.objectStore('assets');
    for (const code of codes) {
      store.delete(code);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function renameAssetCode(oldCode: string, newAsset: Asset): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      ['assets', 'audit_records', 'move_records', 'disposal_records'],
      'readwrite'
    );
    const assetStore = tx.objectStore('assets');
    const auditStore = tx.objectStore('audit_records');
    const moveStore = tx.objectStore('move_records');
    const disposalStore = tx.objectStore('disposal_records');

    // Delete old asset key & put new asset key
    assetStore.delete(oldCode);
    assetStore.put(newAsset);

    // Update audit_records
    const auditReq = auditStore.getAll();
    auditReq.onsuccess = () => {
      const records: AuditRecord[] = auditReq.result || [];
      records.forEach((rec) => {
        if (rec.assetCode === oldCode) {
          rec.assetCode = newAsset.자산코드;
          auditStore.put(rec);
        }
      });
    };

    // Update move_records
    const moveReq = moveStore.getAll();
    moveReq.onsuccess = () => {
      const records: MoveRecord[] = moveReq.result || [];
      records.forEach((rec) => {
        if (rec.assetCode === oldCode) {
          rec.assetCode = newAsset.자산코드;
          moveStore.put(rec);
        }
      });
    };

    // Update disposal_records
    const dispReq = disposalStore.getAll();
    dispReq.onsuccess = () => {
      const records: DisposalRecord[] = dispReq.result || [];
      records.forEach((rec) => {
        if (rec.assetCode === oldCode) {
          rec.assetCode = newAsset.자산코드;
          disposalStore.put(rec);
        }
      });
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// AUDIT SESSIONS
export async function getAllAuditSessions(): Promise<AuditSession[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('audit_sessions', 'readonly');
    const store = tx.objectStore('audit_sessions');
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function putAuditSession(session: AuditSession): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('audit_sessions', 'readwrite');
    const store = tx.objectStore('audit_sessions');
    const req = store.put(session);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function deleteAuditSession(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('audit_sessions', 'readwrite');
    const store = tx.objectStore('audit_sessions');
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

// AUDIT RECORDS
export async function getAllAuditRecords(): Promise<AuditRecord[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('audit_records', 'readonly');
    const store = tx.objectStore('audit_records');
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function getAuditRecordsByAsset(assetCode: string): Promise<AuditRecord[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('audit_records', 'readonly');
    const store = tx.objectStore('audit_records');
    const index = store.index('assetCode');
    const req = index.getAll(assetCode);
    req.onsuccess = () => {
      const records = req.result || [];
      // Sort newest first
      records.sort((a, b) => b.auditTimestamp.localeCompare(a.auditTimestamp));
      resolve(records);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function putAuditRecord(record: AuditRecord): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['audit_records', 'assets'], 'readwrite');
    const auditStore = tx.objectStore('audit_records');
    const assetStore = tx.objectStore('assets');

    auditStore.put(record);

    // Update asset's recent audit info
    const assetReq = assetStore.get(record.assetCode);
    assetReq.onsuccess = () => {
      const asset: Asset | undefined = assetReq.result;
      if (asset) {
        // Only update if this audit is newer or equal
        if (!asset.최근재물조사일 || record.auditDate >= asset.최근재물조사일) {
          asset.최근재물조사일 = record.auditDate;
          asset.최근재물조사결과 = record.result;
          asset.updatedAt = new Date().toISOString();
          assetStore.put(asset);
        }
      }
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// MOVE RECORDS
export async function getAllMoveRecords(): Promise<MoveRecord[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('move_records', 'readonly');
    const store = tx.objectStore('move_records');
    const req = store.getAll();
    req.onsuccess = () => {
      const list = req.result || [];
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getMoveRecordsByAsset(assetCode: string): Promise<MoveRecord[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('move_records', 'readonly');
    const store = tx.objectStore('move_records');
    const index = store.index('assetCode');
    const req = index.getAll(assetCode);
    req.onsuccess = () => {
      const list = req.result || [];
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function putMoveRecord(record: MoveRecord, updatedAsset: Asset): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['move_records', 'assets'], 'readwrite');
    const moveStore = tx.objectStore('move_records');
    const assetStore = tx.objectStore('assets');

    moveStore.put(record);
    assetStore.put(updatedAsset);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// DISPOSAL RECORDS
export async function getAllDisposalRecords(): Promise<DisposalRecord[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('disposal_records', 'readonly');
    const store = tx.objectStore('disposal_records');
    const req = store.getAll();
    req.onsuccess = () => {
      const list = req.result || [];
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getDisposalRecordsByAsset(assetCode: string): Promise<DisposalRecord[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('disposal_records', 'readonly');
    const store = tx.objectStore('disposal_records');
    const index = store.index('assetCode');
    const req = index.getAll(assetCode);
    req.onsuccess = () => {
      const list = req.result || [];
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function putDisposalRecord(record: DisposalRecord, updatedAsset: Asset): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['disposal_records', 'assets'], 'readwrite');
    const dispStore = tx.objectStore('disposal_records');
    const assetStore = tx.objectStore('assets');

    dispStore.put(record);
    assetStore.put(updatedAsset);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Standard Sample Asset Codes for identification
export const SAMPLE_ASSET_CODES = new Set<string>([
  'WEL-MED-2023-001',
  'WEL-COM-2022-014',
  'WEL-PRG-2024-008',
  'WEL-MED-2021-003',
  'WEL-KIT-2020-002',
  'WEL-FUR-2023-019',
  'WEL-CAR-2019-001',
  'WEL-GEN-2022-005',
  'WEL-PRG-2018-002'
]);

// KOREAN REALISTIC SAMPLE DATA FOR SOCIAL WELFARE CENTER
export const SAMPLE_ASSETS: Asset[] = [
  {
    자산분류: '의료/재활기기',
    자산코드: 'WEL-MED-2023-001',
    자산명: '수동 휠체어 (알루미늄 경량형)',
    취득일자: '2023-03-15',
    취득수량: 5,
    현재수량: 5,
    자산금액: 1750000,
    감가상각충당금: 580000,
    잔존가액: 1170000,
    자산상태: '사용중(정상)',
    자산위치: '1층 주간보호실',
    운영부서: '서비스제공팀',
    용도: '어르신 이동 지원 및 대여용',
    최근재물조사일: '2026-03-10',
    최근재물조사결과: '정상',
    isSample: true
  },
  {
    자산분류: '전산장비',
    자산코드: 'WEL-COM-2022-014',
    자산명: '행정업무용 고성능 복합기 (컬러 레이저)',
    취득일자: '2022-07-20',
    취득수량: 1,
    현재수량: 1,
    자산금액: 3200000,
    감가상각충당금: 1920000,
    잔존가액: 1280000,
    자산상태: '사용중(정상)',
    자산위치: '2층 통합사무실',
    운영부서: '총무행정팀',
    용도: '기관 공문서 및 사업보고서 출력용',
    최근재물조사일: '2026-03-10',
    최근재물조사결과: '정상',
    isSample: true
  },
  {
    자산분류: '프로그램비품',
    자산코드: 'WEL-PRG-2024-008',
    자산명: '4K 초단초점 빔프로젝터 & 전동 스크린',
    취득일자: '2024-01-10',
    취득수량: 1,
    현재수량: 1,
    자산금액: 2450000,
    감가상각충당금: 490000,
    잔존가액: 1960000,
    자산상태: '사용중(정상)',
    자산위치: '3층 다목적 프로그램실 1',
    운영부서: '지역조직화팀',
    용도: '주민역량강화 교육 및 영화상영 프로그램',
    최근재물조사일: '2026-03-11',
    최근재물조사결과: '정상',
    isSample: true
  },
  {
    자산분류: '의료/재활기기',
    자산코드: 'WEL-MED-2021-003',
    자산명: '간섭파 물리치료기 (ICT 4채널)',
    취득일자: '2021-09-01',
    취득수량: 1,
    현재수량: 1,
    자산금액: 4800000,
    감가상각충당금: 3600000,
    잔존가액: 1200000,
    자산상태: '수리필요',
    자산위치: '3층 물리치료실',
    운영부서: '서비스제공팀',
    용도: '이용자 관절 및 통증 완화 재활치료',
    최근재물조사일: '2026-03-12',
    최근재물조사결과: '수리필요',
    isSample: true
  },
  {
    자산분류: '주방/조리기기',
    자산코드: 'WEL-KIT-2020-002',
    자산명: '경로식당 대형 자외선 식기소독장',
    취득일자: '2020-05-18',
    취득수량: 2,
    현재수량: 2,
    자산금액: 2800000,
    감가상각충당금: 2520000,
    잔존가액: 280000,
    자산상태: '사용중(정상)',
    자산위치: '지하 1층 경로식당',
    운영부서: '재가복지팀',
    용도: '저소득 어르신 급식용 식기 위생 소독',
    최근재물조사일: '2026-03-10',
    최근재물조사결과: '정상',
    isSample: true
  },
  {
    자산분류: '사무용가구',
    자산코드: 'WEL-FUR-2023-019',
    자산명: '회의용 대형 모듈형 테이블 (10인용)',
    취득일자: '2023-11-05',
    취득수량: 1,
    현재수량: 1,
    자산금액: 1200000,
    감가상각충당금: 240000,
    잔존가액: 960000,
    자산상태: '사용중(정상)',
    자산위치: '2층 소회의실',
    운영부서: '사례관리팀',
    용도: '민관협력 통합사례회의 및 상담용',
    최근재물조사일: '2026-03-10',
    최근재물조사결과: '위치불일치',
    isSample: true
  },
  {
    자산분류: '차량/운송기구',
    자산코드: 'WEL-CAR-2019-001',
    자산명: '이동목욕차량 휠체어 전동 유압리프트',
    취득일자: '2019-04-20',
    취득수량: 1,
    현재수량: 1,
    자산금액: 5500000,
    감가상각충당금: 5200000,
    잔존가액: 300000,
    자산상태: '사용중(정상)',
    자산위치: '지상 주차장 (복지차량 1호)',
    운영부서: '재가복지팀',
    용도: '중증 장애인 및 거동불편 노인 방문목욕',
    최근재물조사일: null,
    최근재물조사결과: '미조사',
    isSample: true
  },
  {
    자산분류: '일반비품',
    자산코드: 'WEL-GEN-2022-005',
    자산명: '헤파필터 대용량 공기청정기',
    취득일자: '2022-03-02',
    취득수량: 4,
    현재수량: 4,
    자산금액: 1600000,
    감가상각충당금: 960000,
    잔존가액: 640000,
    자산상태: '사용중(정상)',
    자산위치: '1층 열린주민카페',
    운영부서: '지역조직화팀',
    용도: '주민 개방공간 실내 공기질 정화',
    최근재물조사일: null,
    최근재물조사결과: '미조사',
    isSample: true
  },
  {
    자산분류: '프로그램비품',
    자산코드: 'WEL-PRG-2018-002',
    자산명: '구형 앰프 및 유선 마이크 세트',
    취득일자: '2018-02-14',
    취득수량: 1,
    현재수량: 1,
    자산금액: 950000,
    감가상각충당금: 950000,
    잔존가액: 0,
    자산상태: '폐기',
    자산위치: '지하 1층 창고',
    운영부서: '총무행정팀',
    용도: '행사용 (내구연한 만료 및 부품수급불가)',
    최근재물조사일: '2025-11-20',
    최근재물조사결과: '정상',
    isSample: true
  }
];

export const INITIAL_AUDIT_SESSION: AuditSession = {
  id: 'session-2026-1',
  name: '2026년 상반기 정기 재물조사',
  startDate: '2026-03-01',
  endDate: '2026-03-31',
  targetDepartment: '전체',
  targetCategory: '전체',
  status: 'active',
  notes: '사회복지시설 재무회계규칙 제42조에 따른 상반기 정기 자산 실사',
  createdAt: '2026-03-01T00:00:00.000Z'
};

export async function seedSampleData(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['assets', 'audit_sessions', 'audit_records', 'move_records'], 'readwrite');
    const assetStore = tx.objectStore('assets');
    const sessionStore = tx.objectStore('audit_sessions');
    const auditStore = tx.objectStore('audit_records');
    const moveStore = tx.objectStore('move_records');

    // 1. Session
    sessionStore.put(INITIAL_AUDIT_SESSION);

    // 2. Assets
    SAMPLE_ASSETS.forEach((a) => assetStore.put(a));

    // 3. Sample Audit records for 3 items
    auditStore.put({
      id: 'rec-1',
      assetCode: 'WEL-MED-2023-001',
      sessionId: INITIAL_AUDIT_SESSION.id,
      sessionName: INITIAL_AUDIT_SESSION.name,
      auditDate: '2026-03-10',
      auditTimestamp: '2026-03-10T09:30:00.000Z',
      result: '정상',
      registeredLocation: '1층 주간보호실',
      actualLocation: '1층 주간보호실',
      memo: '5대 모두 정상 점검 완료. 타이어 마모 상태 양호.',
      isCompleted: true
    });

    auditStore.put({
      id: 'rec-2',
      assetCode: 'WEL-FUR-2023-019',
      sessionId: INITIAL_AUDIT_SESSION.id,
      sessionName: INITIAL_AUDIT_SESSION.name,
      auditDate: '2026-03-10',
      auditTimestamp: '2026-03-10T14:15:00.000Z',
      result: '위치불일치',
      registeredLocation: '2층 소회의실',
      actualLocation: '3층 다목적 프로그램실 2',
      memo: '프로그램 긴급 진행을 위해 3층으로 임시 이동되어 있었음.',
      isCompleted: true
    });

    auditStore.put({
      id: 'rec-3',
      assetCode: 'WEL-MED-2021-003',
      sessionId: INITIAL_AUDIT_SESSION.id,
      sessionName: INITIAL_AUDIT_SESSION.name,
      auditDate: '2026-03-12',
      auditTimestamp: '2026-03-12T11:00:00.000Z',
      result: '수리필요',
      registeredLocation: '3층 물리치료실',
      actualLocation: '3층 물리치료실',
      memo: '2번 출력단자 접촉 불량 발생. 제조사 AS 접수 필요.',
      isCompleted: true
    });

    // 4. Sample Move record
    moveStore.put({
      id: 'move-1',
      assetCode: 'WEL-GEN-2022-005',
      moveDate: '2025-08-10',
      fromLocation: '2층 사무실',
      toLocation: '1층 열린주민카페',
      fromDepartment: '총무행정팀',
      toDepartment: '지역조직화팀',
      reason: '주민 공간 쾌적도 개선을 위한 비품 재배치',
      remarks: '인계인수 완료',
      createdAt: '2025-08-10T10:00:00.000Z'
    });

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearSampleDataOnly(): Promise<string[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['assets', 'audit_records', 'move_records'], 'readwrite');
    const assetStore = tx.objectStore('assets');
    const auditStore = tx.objectStore('audit_records');
    const moveStore = tx.objectStore('move_records');

    const req = assetStore.getAll();
    let removedCodes: string[] = [];

    req.onsuccess = () => {
      const all: Asset[] = req.result || [];
      const sampleAssets = all.filter((a) => a.isSample || SAMPLE_ASSET_CODES.has(a.자산코드));
      removedCodes = sampleAssets.map((a) => a.자산코드);
      removedCodes.forEach((code) => assetStore.delete(code));

      // Also clean up sample audit and move records
      const sampleRecIds = ['rec-1', 'rec-2', 'rec-3'];
      sampleRecIds.forEach((id) => auditStore.delete(id));
      moveStore.delete('move-1');
    };

    tx.oncomplete = () => resolve(removedCodes);
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllAssetsOnly(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains('assets')) {
      resolve();
      return;
    }
    const tx = db.transaction(['assets'], 'readwrite');
    const assetStore = tx.objectStore('assets');
    assetStore.clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllDatabase(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const stores = ['assets', 'audit_sessions', 'audit_records', 'move_records', 'disposal_records', 'asset_histories'];
    const activeStores = stores.filter((s) => db.objectStoreNames.contains(s));
    const tx = db.transaction(activeStores, 'readwrite');
    activeStores.forEach((name) => {
      tx.objectStore(name).clear();
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// 7. ASSET EDIT HISTORIES CRUD
export async function getAllAssetHistories(): Promise<AssetEditHistory[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains('asset_histories')) {
      resolve([]);
      return;
    }
    const tx = db.transaction('asset_histories', 'readonly');
    const store = tx.objectStore('asset_histories');
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

export async function putAssetHistory(history: AssetEditHistory): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains('asset_histories')) {
      resolve();
      return;
    }
    const tx = db.transaction('asset_histories', 'readwrite');
    const store = tx.objectStore('asset_histories');
    const request = store.put(history);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export async function putAssetHistoriesBatch(histories: AssetEditHistory[]): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains('asset_histories')) {
      resolve();
      return;
    }
    const tx = db.transaction('asset_histories', 'readwrite');
    const store = tx.objectStore('asset_histories');
    histories.forEach((h) => store.put(h));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}


// Cache server history without re-applying old audits to current asset summaries.
export async function cacheAuditRecords(records: AuditRecord[]): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('audit_records', 'readwrite');
    const store = tx.objectStore('audit_records');
    store.clear();
    records.forEach(record => store.put(record));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function cacheAuditRecord(record: AuditRecord): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('audit_records', 'readwrite');
    tx.objectStore('audit_records').put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
