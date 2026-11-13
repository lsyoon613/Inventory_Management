import { Asset, AuditRecord, AuditSession, MoveRecord, DisposalRecord, AssetEditHistory } from '../types';

const DB_NAME = 'InventoryTemplateDB';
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

// Optional fictional example; never loaded automatically.
export const SAMPLE_ASSET_CODES = new Set<string>(['DEMO-001']);
export const SAMPLE_ASSETS: Asset[] = [{
  자산분류: '일반비품', 자산코드: 'DEMO-001', 자산명: '예시 비품',
  취득일자: '2025-01-01', 취득수량: 1, 현재수량: 1,
  자산금액: 0, 감가상각충당금: 0, 잔존가액: 0,
  자산상태: '정상', 자산위치: '사무실', 운영부서: '관리부서',
  용도: '기능 확인용 가상 비품', 최근재물조사일: '', 최근재물조사결과: '미조사', isSample: true
}];
export async function seedSampleData(): Promise<void> {
  await putAssetsBatch(SAMPLE_ASSETS);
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
