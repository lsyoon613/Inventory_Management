import { koreaDate } from './shared/koreaDate';
import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import * as XLSX from 'xlsx';
import { SheetStore, sheetTransactions } from './server/sheetStore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const SHEETS_PRIMARY = process.env.STORAGE_BACKEND === 'google-sheets';
if (SHEETS_PRIMARY && (!process.env.ADMIN_INITIAL_PASSWORD || process.env.ADMIN_INITIAL_PASSWORD === 'CHANGE_THIS_BEFORE_USE')) {
  throw new Error('운영 저장소 생성 전에 ADMIN_INITIAL_PASSWORD를 설정하세요.');
}
if (process.env.K_SERVICE && !SHEETS_PRIMARY && !process.env.DATA_DIR) {
  throw new Error('Cloud Run 운영 배포에는 영구 저장소를 DATA_DIR에 연결해야 합니다. 컨테이너 내부 파일 저장으로 운영할 수 없습니다.');
}
const SHEET_URL = process.env.GOOGLE_SHEET_URL || ''; 
const sheetStore = SHEETS_PRIMARY ? new SheetStore(SHEET_URL, process.env.GOOGLE_SHEET_SECRET || '') : null;
const DB_FILE = path.join(DATA_DIR, 'app_store.json');

// Middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Initial Default Category Items
const DEFAULT_LOCATIONS = [
  '1층 안내데스크/로비',
  '1층 열린주민카페',
  '1층 주간보호실',
  '2층 통합사무실',
  '2층 관장실/회의실',
  '2층 소회의실',
  '2층 상담실',
  '3층 다목적 프로그램실 1',
  '3층 다목적 프로그램실 2',
  '3층 물리치료실',
  '3층 정보화교육장',
  '4층 대강당',
  '지하 1층 경로식당',
  '지하 1층 조리실',
  '지하 1층 창고',
  '지상 주차장 (복지차량 1호)',
  '지상 주차장 (복지차량 2호)'
];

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

const DEFAULT_STATUSES = [
  '사용중(정상)',
  '정상',
  '보관중',
  '수리필요',
  '수리중',
  '폐기예정',
  '폐기',
  '분실/미확인'
];

const DEFAULT_AUDIT_STATUSES = [
  '미조사',
  '정상',
  '위치불일치',
  '수리필요',
  '확인 필요',
  '미확인',
  '소재 불명'
];

const DEFAULT_CATEGORIES = [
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

const DEFAULT_UNITS = [
  '대',
  '개',
  '조',
  '세트',
  '식',
  '권',
  '점',
  '대(차량)'
];

const DEFAULT_USAGES = [
  '업무용(사무행정)',
  '사업용(이용자 프로그램)',
  '교육 및 훈련용',
  '의료 및 재활치료용',
  '시설 환경 및 공용',
  '후원 및 기증용'
];

const DEFAULT_PARKING_LOTS = [
  '지상 주차장 1구역 (복지차량 1호 전용면)',
  '지상 주차장 2구역 (복지차량 2호 전용면)',
  '지하 1층 주차면 101호',
  '지하 1층 주차면 102호',
  '장애인 전용 주차구역',
  '방문자 전용 주차구역'
];

// Types
export type CategoryItemType =
  | 'location'
  | 'department'
  | 'status'
  | 'auditStatus'
  | 'category'
  | 'unit'
  | 'usage'
  | 'parking'
  | string;

export interface AssetMasterCode {
  code: string; // e.g. ASET_LC_CD, ASET_UNIT_CD, ASET_USG_CD, PKLOT_CD
  name: string; // e.g. 자산위치코드, 자산단위코드, 자산용도코드, 주차장코드
  relatedMenu: string; // e.g. 고정자산관리 > 고정자산등록 > 자산상세정보(위치)
  categoryType: CategoryItemType;
  description?: string;
  isSystem?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ManagedCategoryItem {
  id: string;
  type: CategoryItemType;
  masterCode?: string;
  name: string;
  order: number;
  isActive: boolean;
  isSystem?: boolean;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAccount {
  username: string;
  passwordSalt: string;
  passwordHash: string;
  name: string;
  updatedAt: string;
}

export interface DatabaseStore {
  deletedAuditSessionIds?: string[];
  dataEpoch?: string;
  lastResetId?: string;
  mutations?: Record<string, { signature: string; response: any }>;
  admin: AdminAccount;
  sessions: Record<string, { username: string; expiresAt: number }>;
  masterCodes: AssetMasterCode[];
  categories: ManagedCategoryItem[];
  assets: any[];
  auditSessions: any[];
  auditRecords: any[];
  moveRecords: any[];
  disposalRecords: any[];
  assetHistories: any[];
  googleSheetConfig?: {
    webAppUrl: string;
    sheetName: string;
    enabled: boolean;
    lastSync?: string;
    lastSyncStatus?: string;
    totalSynced?: number;
  };
  sampleCleared?: boolean;
  isInitialized?: boolean;
}

const DEFAULT_MASTER_CODES: AssetMasterCode[] = [
  {
    code: 'ASET_LC_CD',
    name: '자산위치코드',
    relatedMenu: '고정자산관리 > 고정자산등록 > 자산상세정보(위치)',
    categoryType: 'location',
    description: '기관 내 층별 실사 및 보관 위치 코드',
    isSystem: true,
    createdAt: '2026-10-23T00:00:00.000Z',
    updatedAt: '2026-10-23T00:00:00.000Z'
  },
  {
    code: 'ASET_UNIT_CD',
    name: '자산단위코드',
    relatedMenu: '고정자산관리 > 고정자산등록 > 자산상세정보(단위)',
    categoryType: 'unit',
    description: '비품 수량 측정 단위 (대, 개, 조, 세트 등)',
    isSystem: true,
    createdAt: '2026-10-23T00:00:00.000Z',
    updatedAt: '2026-10-23T00:00:00.000Z'
  },
  {
    code: 'ASET_USG_CD',
    name: '자산용도코드',
    relatedMenu: '고정자산관리 > 고정자산등록 > 자산상세정보(용도)',
    categoryType: 'usage',
    description: '사회복지사업 및 사무행정 활용 용도 구분',
    isSystem: true,
    createdAt: '2026-10-23T00:00:00.000Z',
    updatedAt: '2026-10-23T00:00:00.000Z'
  },
  {
    code: 'PKLOT_CD',
    name: '주차장코드',
    relatedMenu: '고정자산관리 > 차량정보(주차장위치)',
    categoryType: 'parking',
    description: '기관 소유 복지차량 및 업무용 차량 주차구역',
    isSystem: true,
    createdAt: '2026-10-23T00:00:00.000Z',
    updatedAt: '2026-10-23T00:00:00.000Z'
  },
  {
    code: 'DEPT_CD',
    name: '운영부서코드',
    relatedMenu: '고정자산관리 > 부서지정 > 운영/관리부서',
    categoryType: 'department',
    description: '비품 실사용 및 관리책임 운영 부서',
    isSystem: true,
    createdAt: '2026-10-23T00:00:00.000Z',
    updatedAt: '2026-10-23T00:00:00.000Z'
  },
  {
    code: 'ASET_STAT_CD',
    name: '자산상태코드',
    relatedMenu: '고정자산관리 > 상태관리 > 자산상태',
    categoryType: 'status',
    description: '자산의 물리적/기능적 상태 구분',
    isSystem: true,
    createdAt: '2026-10-23T00:00:00.000Z',
    updatedAt: '2026-10-23T00:00:00.000Z'
  },
  {
    code: 'AUDIT_STAT_CD',
    name: '재물조사상태코드',
    relatedMenu: '재물조사관리 > 실사결과 > 재물조사상태',
    categoryType: 'auditStatus',
    description: '정기 재물조사 시 현장 실사 판정 상태',
    isSystem: true,
    createdAt: '2026-10-23T00:00:00.000Z',
    updatedAt: '2026-10-23T00:00:00.000Z'
  },
  {
    code: 'ASET_CAT_CD',
    name: '자산분류코드',
    relatedMenu: '고정자산관리 > 품목분류 > 자산분류',
    categoryType: 'category',
    description: '고정자산 및 비품 대분류 체계',
    isSystem: true,
    createdAt: '2026-10-23T00:00:00.000Z',
    updatedAt: '2026-10-23T00:00:00.000Z'
  }
];

// Default Social Welfare Center Assets
const DEFAULT_ASSETS = [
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

const DEFAULT_AUDIT_SESSIONS = [
  {
    id: 'session-2026-1',
    name: '2026년 상반기 정기 재물조사',
    startDate: '2026-03-01',
    endDate: '2026-03-31',
    targetDepartment: '전체',
    targetCategory: '전체',
    status: 'active',
    notes: '사회복지시설 재무회계규칙 제42조에 따른 상반기 정기 자산 실사',
    createdAt: '2026-03-01T00:00:00.000Z'
  }
];

const DEFAULT_AUDIT_RECORDS = [
  {
    id: 'rec-1',
    assetCode: 'WEL-MED-2023-001',
    sessionId: 'session-2026-1',
    sessionName: '2026년 상반기 정기 재물조사',
    auditDate: '2026-03-10',
    auditTimestamp: '2026-03-10T09:30:00.000Z',
    result: '정상',
    registeredLocation: '1층 주간보호실',
    actualLocation: '1층 주간보호실',
    memo: '5대 모두 정상 점검 완료. 타이어 마모 상태 양호.',
    isCompleted: true
  },
  {
    id: 'rec-2',
    assetCode: 'WEL-FUR-2023-019',
    sessionId: 'session-2026-1',
    sessionName: '2026년 상반기 정기 재물조사',
    auditDate: '2026-03-10',
    auditTimestamp: '2026-03-10T14:15:00.000Z',
    result: '위치불일치',
    registeredLocation: '2층 소회의실',
    actualLocation: '3층 다목적 프로그램실 2',
    memo: '프로그램 긴급 진행을 위해 3층으로 임시 이동되어 있었음.',
    isCompleted: true
  },
  {
    id: 'rec-3',
    assetCode: 'WEL-MED-2021-003',
    sessionId: 'session-2026-1',
    sessionName: '2026년 상반기 정기 재물조사',
    auditDate: '2026-03-12',
    auditTimestamp: '2026-03-12T11:00:00.000Z',
    result: '수리필요',
    registeredLocation: '3층 물리치료실',
    actualLocation: '3층 물리치료실',
    memo: '2번 출력단자 접촉 불량 발생. 제조사 AS 접수 필요.',
    isCompleted: true
  }
];

// Password hashing helpers using native crypto
function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const chosenSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, chosenSalt, 10000, 64, 'sha512').toString('hex');
  return { salt: chosenSalt, hash };
}

function verifyPassword(password: string, salt: string, hash: string): boolean {
  const hashed = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(hashed, 'hex'));
}

// Generate Initial Default Store
function buildInitialStore(): DatabaseStore {
  const now = new Date().toISOString();
  const defaultAdminPassword = process.env.ADMIN_INITIAL_PASSWORD || 'admin1234!';
  const { salt, hash } = hashPassword(defaultAdminPassword);

  let categoryItems: ManagedCategoryItem[] = [];

  const addItems = (type: CategoryItemType, masterCode: string, list: string[]) => {
    list.forEach((name, idx) => {
      categoryItems.push({
        id: `${type}-${Date.now()}-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`,
        type,
        masterCode,
        name,
        order: idx + 1,
        isActive: true,
        isSystem: true,
        createdAt: now,
        updatedAt: now
      });
    });
  };

  addItems('location', 'ASET_LC_CD', DEFAULT_LOCATIONS);
  addItems('department', 'DEPT_CD', DEFAULT_DEPARTMENTS);
  addItems('status', 'ASET_STAT_CD', DEFAULT_STATUSES);
  addItems('auditStatus', 'AUDIT_STAT_CD', DEFAULT_AUDIT_STATUSES);
  addItems('category', 'ASET_CAT_CD', DEFAULT_CATEGORIES);
  addItems('unit', 'ASET_UNIT_CD', DEFAULT_UNITS);
  addItems('usage', 'ASET_USG_CD', DEFAULT_USAGES);
  addItems('parking', 'PKLOT_CD', DEFAULT_PARKING_LOTS);

  return {
    admin: {
      username: 'admin',
      passwordSalt: salt,
      passwordHash: hash,
      name: '사회복지관 최고관리자',
      updatedAt: now
    },
    sessions: {},
    masterCodes: DEFAULT_MASTER_CODES,
    categories: categoryItems,
    assets: [],
    auditSessions: [],
    auditRecords: [],
    moveRecords: [],
    disposalRecords: [],
    assetHistories: [],
    googleSheetConfig: {
      webAppUrl: SHEET_URL,
      sheetName: '재물조사결과표',
      enabled: Boolean(SHEET_URL),
      totalSynced: 0
    }
  };
}

// In-Memory Database with Atomic Disk Sync
let db: DatabaseStore;
let committedDatabase: string | undefined;

function initDatabase() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      db = JSON.parse(raw);
      committedDatabase = raw;
      // Migrate if any keys missing
      if (!db.categories || db.categories.length === 0) {
        const initial = buildInitialStore();
        db.categories = initial.categories;
      }
      if (!db.masterCodes || db.masterCodes.length === 0) {
        db.masterCodes = [...DEFAULT_MASTER_CODES];
      }
      // Migrate missing category types (unit, usage, parking)
      const existingTypes = new Set(db.categories.map((c) => c.type));
      const now = new Date().toISOString();
      const addMissingCategoryType = (type: CategoryItemType, masterCode: string, list: string[]) => {
        if (!existingTypes.has(type)) {
          list.forEach((name, idx) => {
            db.categories.push({
              id: `${type}-${Date.now()}-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`,
              type,
              masterCode,
              name,
              order: idx + 1,
              isActive: true,
              isSystem: true,
              createdAt: now,
              updatedAt: now
            });
          });
        }
      };
      addMissingCategoryType('unit', 'ASET_UNIT_CD', DEFAULT_UNITS);
      addMissingCategoryType('usage', 'ASET_USG_CD', DEFAULT_USAGES);
      addMissingCategoryType('parking', 'PKLOT_CD', DEFAULT_PARKING_LOTS);

      // Link masterCode on category items if missing
      db.categories.forEach((cat) => {
        if (!cat.masterCode) {
          if (cat.type === 'location') cat.masterCode = 'ASET_LC_CD';
          else if (cat.type === 'department') cat.masterCode = 'DEPT_CD';
          else if (cat.type === 'status') cat.masterCode = 'ASET_STAT_CD';
          else if (cat.type === 'auditStatus') cat.masterCode = 'AUDIT_STAT_CD';
          else if (cat.type === 'category') cat.masterCode = 'ASET_CAT_CD';
          else if (cat.type === 'unit') cat.masterCode = 'ASET_UNIT_CD';
          else if (cat.type === 'usage') cat.masterCode = 'ASET_USG_CD';
          else if (cat.type === 'parking') cat.masterCode = 'PKLOT_CD';
        }
      });

      if (!db.sessions) db.sessions = {};
      if (!Array.isArray(db.assets)) {
        db.assets = [];
      }

      if (!db.auditSessions) db.auditSessions = [];
      if (!Array.isArray(db.auditRecords)) db.auditRecords = [];
      if (!db.moveRecords) db.moveRecords = [];
      if (!db.disposalRecords) db.disposalRecords = [];
      if (!db.assetHistories) db.assetHistories = [];
      if (!db.googleSheetConfig) {
        db.googleSheetConfig = {
          webAppUrl: SHEET_URL,
          sheetName: '재물조사결과표',
          enabled: Boolean(SHEET_URL),
          totalSynced: 0
        };
      } else {
        // Ensure webAppUrl is set to the provided URL if it was pointing to empty or placeholder
        if (!db.googleSheetConfig.webAppUrl) {
          db.googleSheetConfig.webAppUrl = SHEET_URL;
        }
        if (!db.googleSheetConfig.sheetName) {
          db.googleSheetConfig.sheetName = '재물조사결과표';
        }
      }
      saveDatabase();
    } catch (e) {
      throw new Error('기존 데이터베이스를 읽지 못했습니다. 자동 초기화하지 않습니다.', { cause: e });
    }
  } else {
    db = buildInitialStore();
    saveDatabase();
  }
}

function saveDatabase() {
  // In Sheets mode, route-level writes are staged. The transaction middleware
  // commits the complete change before sending any successful HTTP response.
  if (SHEETS_PRIMARY) return;
  try {
    const tmpFile = `${DB_FILE}.tmp`;
    const snapshot = JSON.stringify(db, null, 2);
    fs.writeFileSync(tmpFile, snapshot, { encoding: 'utf-8', flush: true });
    fs.renameSync(tmpFile, DB_FILE);
    committedDatabase = snapshot;
  } catch (err) {
    if (committedDatabase) db = JSON.parse(committedDatabase);
    console.error('Failed to persist database to disk:', err);
    throw new Error('서버 저장소에 기록하지 못했습니다. 저장 완료되지 않았습니다.');
  }
}

if (SHEETS_PRIMARY) db = buildInitialStore();
else initDatabase();

// Google Sheets is a secondary integration. Reads never replace the server database.

// Real-time synchronization via Server-Sent Events (SSE)
const sseClients = new Set<Response>();
let stagedEvents: Array<[string, any]> | null = null;
let stagedSyncLogs: Array<[string, string, 'success' | 'failure', string]> | null = null;

export function broadcastEvent(eventType: string, data: any) {
  if (stagedEvents) { stagedEvents.push([eventType, data]); return; }
  const payload = `event: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

// In-Memory Sync Logs with FIFO capping
export interface SyncLogEntry {
  id: string;
  timestamp: string;
  type: string;
  device: string;
  status: 'success' | 'failure';
  detail: string;
}

const syncLogs: SyncLogEntry[] = [
  {
    id: `log-init-${Date.now()}`,
    timestamp: new Date().toISOString(),
    type: '시스템가동',
    device: 'Central Server',
    status: 'success',
    detail: '반포종합사회복지관 중앙 영구 데이터베이스 엔진 정상 가동'
  }
];

export function addSyncLog(type: string, device: string, status: 'success' | 'failure', detail: string) {
  if (stagedSyncLogs) { stagedSyncLogs.push([type, device, status, detail]); return; }
  syncLogs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    type,
    device,
    status,
    detail
  });
  if (syncLogs.length > 200) syncLogs.pop();
}

// ==========================================
// Google Spreadsheet (Google Apps Script Web App) Real-time Sync
// ==========================================
// Google Spreadsheet Integration (Apps Script Web App)
// Target Sheet 1: '재물조사결과표' (9 Required Core Fields: 회차명, 자산코드, 비품명, 조사일자, 조사결과, 전산등록위치, 실제확인위치, 조사메모, 조사완료여부)
// Target Sheet 2: '자산대장' (신규 등록: addAsset, 정보 수정: updateAsset, 목록 조회: getAsset)
// ==========================================
export const DEFAULT_GAS_URL =
  SHEET_URL;

export interface GoogleSheetAuditData {
  회차명?: string;
  자산코드?: string;
  비품명?: string;
  자산명?: string;
  조사일자?: string;
  조사결과?: string;
  전산등록위치?: string;
  실제확인위치?: string;
  조사메모?: string;
  조사완료여부?: string;
  // Aliases for compatibility
  assetCode?: string;
  assetName?: string;
  sessionName?: string;
  auditDate?: string;
  result?: string;
  registeredLocation?: string;
  actualLocation?: string;
  memo?: string;
  isCompleted?: boolean | string;
}

export async function sendAuditToGoogleSheet(
  auditData: GoogleSheetAuditData
): Promise<{ success: boolean; message: string; data?: any; skipped?: boolean }> {
  if (SHEETS_PRIMARY) return { success: false, skipped: true, message: '요청 종료 시 조사 기록과 대장을 함께 시트에 저장합니다.' };
  const url = (db.googleSheetConfig && db.googleSheetConfig.webAppUrl) || DEFAULT_GAS_URL;
  if (!url || db.googleSheetConfig?.enabled === false) {
    return { success: false, skipped: true, message: '구글 스프레드시트 연동이 비활성화되어 있습니다.' };
  }

  const sessionName = (auditData.회차명 || auditData.sessionName || '정기 재물조사').trim();
  const assetCode = (auditData.자산코드 || auditData.assetCode || '').trim();
  const matchedAsset = db.assets.find((a) => a.자산코드 === assetCode);
  const assetName = (
    auditData.비품명 ||
    auditData.자산명 ||
    auditData.assetName ||
    (matchedAsset ? matchedAsset.자산명 : '')
  ).trim();
  const auditDate = (auditData.조사일자 || auditData.auditDate || koreaDate()).trim();
  const result = (auditData.조사결과 || auditData.result || '정상').trim();
  const registeredLocation = (
    auditData.전산등록위치 ||
    auditData.registeredLocation ||
    (matchedAsset ? matchedAsset.자산위치 : '')
  ).trim();
  const actualLocation = (auditData.실제확인위치 || auditData.actualLocation || registeredLocation).trim();
  const memo = (auditData.조사메모 || auditData.memo || '').trim();
  const isCompleted =
    auditData.조사완료여부 !== undefined
      ? String(auditData.조사완료여부)
      : auditData.isCompleted === false
      ? '미완료'
      : '완료';

  const payload = {
    // 9 Core Fields requested by user (Korean Keys)
    회차명: sessionName,
    자산코드: assetCode,
    비품명: assetName,
    자산명: assetName,
    조사일자: auditDate,
    조사결과: result,
    전산등록위치: registeredLocation,
    실제확인위치: actualLocation,
    조사메모: memo,
    조사완료여부: isCompleted,

    // English Compatibility Keys
    sessionName,
    roundName: sessionName,
    assetCode,
    assetName,
    equipmentName: assetName,
    auditDate,
    result,
    inspectionResult: result,
    registeredLocation,
    actualLocation,
    verifiedLocation: actualLocation,
    memo,
    isCompleted,
    sheetName: (db.googleSheetConfig && db.googleSheetConfig.sheetName) || '재물조사결과표',
    action: 'audit',
    timestamp: new Date().toISOString()
  };

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload),
      redirect: 'follow',
      signal: AbortSignal.timeout(8000)
    });

    const text = await res.text();
    let parsed: any = null;
    try {
      parsed = JSON.parse(text);
    } catch (_) {}

    const isSuccess = res.ok && !!parsed && parsed.success !== false && parsed.status !== 'error' && (parsed.status === 'success' || parsed.success === true);

    if (db.googleSheetConfig) {
      db.googleSheetConfig.lastSync = new Date().toISOString();
      db.googleSheetConfig.lastSyncStatus = isSuccess ? 'success' : 'failure';
      if (isSuccess) {
        db.googleSheetConfig.totalSynced = (db.googleSheetConfig.totalSynced || 0) + 1;
      }
      saveDatabase();
    }

    if (isSuccess) {
      addSyncLog(
        '구글시트',
        'GAS WebApp',
        'success',
        `[${assetCode}] 구글 시트 '재물조사결과표' 행 추가 완료 (${assetName}, ${result}, 회차: ${sessionName})`
      );
      return {
        success: true,
        message: `구글 스프레드시트('재물조사결과표')에 비품[${assetCode} ${assetName}] 9개 항목이 안전하게 저장되었습니다.`,
        data: parsed
      };
    } else {
      addSyncLog(
        '구글시트',
        'GAS WebApp',
        'failure',
        `[${assetCode}] 구글 시트 전송 실패: ${text.slice(0, 100)}`
      );
      return { success: false, message: '구글 시트 저장 실패: ' + text.slice(0, 100) };
    }
  } catch (err: any) {
    addSyncLog(
      '구글시트',
      'GAS WebApp',
      'failure',
      `[${assetCode}] 구글 시트 통신 오류: ${err.message}`
    );
    return { success: false, message: '구글 시트 통신 오류: ' + err.message };
  }
}

export async function sendAssetToGoogleSheet(
  action: 'addAsset' | 'updateAsset' | 'deleteAsset',
  assetData: any
): Promise<{ success: boolean; message: string; data?: any; skipped?: boolean }> {
  if (SHEETS_PRIMARY) return { success: false, skipped: true, message: '요청 종료 시 시트에 저장합니다.' };
  const url = (db.googleSheetConfig && db.googleSheetConfig.webAppUrl) || DEFAULT_GAS_URL;
  if (!url || db.googleSheetConfig?.enabled === false) {
    return { success: false, skipped: true, message: '구글 스프레드시트 연동이 비활성화되어 있습니다.' };
  }

  const payload = {
    action,
    ...assetData,
    asset: assetData
  };

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload),
      redirect: 'follow',
      signal: AbortSignal.timeout(8000)
    });

    const text = await res.text();
    let parsed: any = null;
    try {
      parsed = JSON.parse(text);
    } catch (_) {}

    const isSuccess = res.ok && !!parsed && parsed.success !== false && parsed.status !== 'error' && (parsed.status === 'success' || parsed.success === true);
    const actionLabel = action === 'addAsset' ? '신규 등록' : action === 'updateAsset' ? '정보 수정' : '삭제';
    const code = assetData.자산코드 || '';
    const name = assetData.자산명 || assetData.비품명 || '';

    if (isSuccess) {
      addSyncLog(
        '구글시트',
        'GAS WebApp',
        'success',
        `[${code}] 구글 시트 '자산대장' ${actionLabel} 완료 (${name})`
      );
      return {
        success: true,
        message: `구글 스프레드시트('자산대장')에 [${code} ${name}] ${actionLabel}이 안전하게 반영되었습니다.`,
        data: parsed
      };
    } else {
      addSyncLog(
        '구글시트',
        'GAS WebApp',
        'failure',
        `[${code}] 구글 시트 '자산대장' ${actionLabel} 실패: ${text.slice(0, 100)}`
      );
      return {
        success: false,
        message: `구글 시트 '자산대장' 반영 실패: ${text.slice(0, 100)}`
      };
    }
  } catch (err: any) {
    const actionLabel = action === 'addAsset' ? '신규 등록' : action === 'updateAsset' ? '수정' : '삭제';
    addSyncLog('구글시트', 'GAS WebApp', 'failure', `'자산대장' ${actionLabel} 통신 오류: ${err.message}`);
    return { success: false, message: `구글 시트 연동 오류: ${err.message}` };
  }
}

export async function fetchAssetsFromGoogleSheet(): Promise<{ success: boolean; message: string; assets: any[] }> {
  if (SHEETS_PRIMARY) return { success: true, message: '운영 시트의 자산대장입니다.', assets: db.assets };
  const url = (db.googleSheetConfig && db.googleSheetConfig.webAppUrl) || DEFAULT_GAS_URL;
  if (!url || !db.googleSheetConfig?.enabled) return { success: false, message: '구글 시트 연동이 설정되지 않았습니다.', assets: [] };
  try {
    const targetUrl = url.includes('?') ? `${url}&action=getAsset` : `${url}?action=getAsset`;
    const res = await fetch(targetUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) {
      return { success: false, message: `구글 시트 조회 실패 (상태: ${res.status})`, assets: [] };
    }
    const data = await res.json();
    if (Array.isArray(data)) {
      addSyncLog(
        '구글시트',
        'GAS WebApp',
        'success',
        `구글 시트 '자산대장'에서 최신 대장 목록 ${data.length}건 조회 완료 (?action=getAsset)`
      );
      return {
        success: true,
        message: `구글 시트 '자산대장'에서 ${data.length}건의 최신 대장 목록을 성공적으로 불러왔습니다.`,
        assets: data
      };
    }
    return { success: false, message: '반환된 데이터가 올바른 배열 형식이 아닙니다.', assets: [] };
  } catch (err: any) {
    addSyncLog('구글시트', 'GAS WebApp', 'failure', `'자산대장' 조회 오류: ${err.message}`);
    return { success: false, message: `구글 시트 조회 통신 오류: ${err.message}`, assets: [] };
  }
}

// Authentication Middleware
function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: '관리자 로그인이 필요한 기능입니다.'
    });
  }

  const token = authHeader.slice(7).trim();
  const session = db.sessions[token];

  if (!session || session.expiresAt < Date.now()) {
    if (session) {
      delete db.sessions[token];
      saveDatabase();
    }
    return res.status(403).json({
      success: false,
      message: '관리자 세션이 만료되었거나 유효하지 않습니다. 다시 로그인해 주세요.'
    });
  }

  // Extend session expiry (7 days)
  session.expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
  next();
}

// API ROUTER
const api = express.Router();
if (sheetStore) api.use(sheetTransactions(sheetStore, {
  get: () => db,
  set: state => { db = state; },
  initial: buildInitialStore,
  begin: () => { stagedEvents = []; stagedSyncLogs = []; },
  finish: committed => {
    const events = stagedEvents || [];
    stagedEvents = null;
    const logs = stagedSyncLogs || [];
    stagedSyncLogs = null;
    if (committed) {
      if (events.some(([type]) => type === 'database:reset')) syncLogs.length = 0;
      events.forEach(([type, data]) => broadcastEvent(type, data));
      logs.forEach(args => addSyncLog(...args));
    }
  }
}));
api.use((req, res, next) => {
  const businessWrite = !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && /^\/(assets(?:\/|$)|audit-records|audit-sessions|move-records|disposal-records|asset-histories|rounds|asset\/inspect|sync\/initial)/.test(req.path);
  if (businessWrite && db.dataEpoch && req.header('X-Data-Epoch') !== db.dataEpoch)
    return res.status(409).json({ success: false, code: 'DATA_RESET', message: '자료가 초기화됐습니다. 이전 화면의 입력은 저장하지 않습니다. 새로고침 후 다시 입력하세요.', dataEpoch: db.dataEpoch });
  next();
});
for (const method of ['get', 'post', 'put', 'delete'] as const) {
  const register = (api[method] as any).bind(api);
  (api as any)[method] = (route: string, ...handlers: any[]) => register(route,
    ...handlers.map(handler => (req: Request, res: Response, next: NextFunction) => {
      try { Promise.resolve(handler(req, res, next)).catch(next); } catch (error) { next(error); }
    }));
}
// A receipt is committed with the domain data. Replaying a timed-out request cannot
// append another audit or repeat an external sheet write, including after restart.
api.use((req, res, next) => {
  if (SHEETS_PRIMARY) return next();
  const id = req.header('X-Mutation-Id');
  if (req.method !== 'POST' || !id) return next();
  if (!/^[a-zA-Z0-9-]{1,100}$/.test(id)) return res.status(400).json({ success: false, message: '잘못된 저장 요청 ID입니다.' });
  const signature = crypto.createHash('sha256').update(req.path + JSON.stringify(req.body)).digest('hex');
  const previous = db.mutations?.[id];
  if (previous) {
    if (previous.signature !== signature) return res.status(409).json({ success: false, message: '같은 요청 ID의 내용이 다릅니다.' });
    return res.json(previous.response);
  }
  db.mutations ||= {};
  db.mutations[id] = { signature, response: { success: true, googleSheetSync: { success: false, message: '서버 저장 확인됨. 시트 반영 여부는 확인되지 않았습니다.' } } };
  const json = res.json.bind(res);
  res.json = ((body: any) => {
    res.json = json;
    if (body?.success === true) {
      db.mutations ||= {};
      db.mutations[id] = { signature, response: body };
      saveDatabase();
    } else {
      delete db.mutations?.[id];
    }
    return json(body);
  }) as typeof res.json;
  next();
});

// SSE Real-Time Sync Event Stream
api.get('/events', (req: Request, res: Response) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
    'Access-Control-Allow-Origin': '*'
  });

  res.write(': connected\n\n');
  sseClients.add(res);

  // Send a heartbeat comment every 25 seconds to keep connection alive
  const pingInterval = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(pingInterval);
      sseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(pingInterval);
    sseClients.delete(res);
  });
});

// 1. Auth Endpoints
api.post('/auth/login', (req: Request, res: Response) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ success: false, message: '아이디와 비밀번호를 입력해 주세요.' });
  }

  if (username.trim() !== db.admin.username) {
    return res.status(401).json({ success: false, message: '아이디 또는 비밀번호가 일치하지 않습니다.' });
  }

  const isValid = verifyPassword(password, db.admin.passwordSalt, db.admin.passwordHash);
  if (!isValid) {
    return res.status(401).json({ success: false, message: '아이디 또는 비밀번호가 일치하지 않습니다.' });
  }

  // Generate secure token
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions[token] = {
    username: db.admin.username,
    expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 // 7 days
  };
  saveDatabase();

  return res.json({
    success: true,
    token,
    user: {
      username: db.admin.username,
      name: db.admin.name,
      role: 'admin'
    }
  });
});

api.get('/auth/me', (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.json({ authenticated: false, user: null });
  }

  const token = authHeader.slice(7).trim();
  const session = db.sessions[token];

  if (!session || session.expiresAt < Date.now()) {
    if (session) {
      delete db.sessions[token];
      saveDatabase();
    }
    return res.json({ authenticated: false, user: null });
  }

  return res.json({
    authenticated: true,
    user: {
      username: db.admin.username,
      name: db.admin.name,
      role: 'admin'
    }
  });
});

api.post('/auth/logout', (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (db.sessions[token]) {
      delete db.sessions[token];
      saveDatabase();
    }
  }
  return res.json({ success: true, message: '로그아웃되었습니다.' });
});

api.post('/auth/change-password', requireAdmin, (req: Request, res: Response) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ success: false, message: '현재 비밀번호와 새 비밀번호를 모두 입력해 주세요.' });
  }

  if (newPassword.length < 6) {
    return res.status(400).json({ success: false, message: '새 비밀번호는 최소 6자 이상이어야 합니다.' });
  }

  const isValid = verifyPassword(currentPassword, db.admin.passwordSalt, db.admin.passwordHash);
  if (!isValid) {
    return res.status(400).json({ success: false, message: '현재 비밀번호가 올바르지 않습니다.' });
  }

  const { salt, hash } = hashPassword(newPassword);
  db.admin.passwordSalt = salt;
  db.admin.passwordHash = hash;
  db.admin.updatedAt = new Date().toISOString();
  saveDatabase();

  return res.json({ success: true, message: '관리자 비밀번호가 성공적으로 변경되었습니다.' });
});

// 2. Master Code & Classification Management (Public Read, Admin Write)
api.get('/config/master-codes', (_req: Request, res: Response) => {
  return res.json({ success: true, masterCodes: db.masterCodes || [] });
});

api.post('/admin/master-codes', requireAdmin, (req: Request, res: Response) => {
  const { code, name, relatedMenu, categoryType, description } = req.body;
  if (!code || !code.trim() || !name || !name.trim()) {
    return res.status(400).json({ success: false, message: '코드값과 코드명을 모두 입력해 주세요.' });
  }

  const cleanCode = code.trim().toUpperCase();
  const cleanName = name.trim();

  // Duplicate check
  const exists = db.masterCodes.some((m) => m.code === cleanCode);
  if (exists) {
    return res.status(400).json({ success: false, message: `이미 존재하는 코드값 [${cleanCode}] 입니다.` });
  }

  const now = new Date().toISOString();
  const newMasterCode: AssetMasterCode = {
    code: cleanCode,
    name: cleanName,
    relatedMenu: (relatedMenu || '').trim() || '고정자산관리 > 자산상세정보',
    categoryType: (categoryType || cleanCode.toLowerCase()).trim(),
    description: (description || '').trim(),
    isSystem: false,
    createdAt: now,
    updatedAt: now
  };

  db.masterCodes.push(newMasterCode);
  saveDatabase();
  broadcastEvent('categories:updated', { masterCodes: db.masterCodes, categories: db.categories });

  return res.status(201).json({
    success: true,
    message: `자산코드 [${cleanCode}]가 등록되었습니다.`,
    masterCode: newMasterCode
  });
});

api.put('/admin/master-codes/:code', requireAdmin, (req: Request, res: Response) => {
  const { code } = req.params;
  const { name, relatedMenu, description } = req.body;

  const found = db.masterCodes.find((m) => m.code === code);
  if (!found) {
    return res.status(404).json({ success: false, message: '해당 자산코드를 찾을 수 없습니다.' });
  }

  if (name && name.trim()) {
    found.name = name.trim();
  }
  if (relatedMenu !== undefined) {
    found.relatedMenu = relatedMenu.trim();
  }
  if (description !== undefined) {
    found.description = description.trim();
  }

  found.updatedAt = new Date().toISOString();
  saveDatabase();
  broadcastEvent('categories:updated', { masterCodes: db.masterCodes, categories: db.categories });

  return res.json({
    success: true,
    message: `자산코드 [${found.code}] 정보가 수정되었습니다.`,
    masterCode: found
  });
});

api.delete('/admin/master-codes/:code', requireAdmin, (req: Request, res: Response) => {
  const { code } = req.params;
  const found = db.masterCodes.find((m) => m.code === code);
  if (!found) {
    return res.status(404).json({ success: false, message: '해당 자산코드를 찾을 수 없습니다.' });
  }

  if (found.isSystem) {
    return res.status(400).json({ success: false, message: '시스템 기본 자산코드는 삭제할 수 없습니다.' });
  }

  // Check if detail items exist
  const items = db.categories.filter((c) => c.masterCode === code || c.type === found.categoryType);
  if (items.length > 0) {
    return res.status(400).json({
      success: false,
      message: `상세 항목이 ${items.length}개 등록되어 있어 코드를 삭제할 수 없습니다. 상세 항목을 먼저 삭제해 주세요.`
    });
  }

  db.masterCodes = db.masterCodes.filter((m) => m.code !== code);
  saveDatabase();
  broadcastEvent('categories:updated', { masterCodes: db.masterCodes, categories: db.categories });

  return res.json({ success: true, message: `자산코드 [${code}]가 삭제되었습니다.` });
});

// Category Items List (Supports ?type= or ?masterCode=)
api.get('/config/categories', (req: Request, res: Response) => {
  const type = req.query.type as CategoryItemType | undefined;
  const masterCode = req.query.masterCode as string | undefined;

  let items = db.categories;
  if (masterCode) {
    items = items.filter((item) => item.masterCode === masterCode);
  } else if (type) {
    items = items.filter((item) => item.type === type);
  }

  // Sort by order asc
  items = [...items].sort((a, b) => a.order - b.order);
  return res.json({ success: true, categories: items });
});

// Calculate Asset Usage Count for each item
function countAssetUsageForItem(item: ManagedCategoryItem): number {
  const name = item.name.trim();
  let count = 0;

  if (item.type === 'location' || item.masterCode === 'ASET_LC_CD') {
    count = db.assets.filter((a) => (a.자산위치 || '').trim() === name || (a.위치 || '').trim() === name).length;
  } else if (item.type === 'department' || item.masterCode === 'DEPT_CD') {
    count = db.assets.filter((a) => (a.운영부서 || '').trim() === name || (a.관리부서 || '').trim() === name).length;
  } else if (item.type === 'status' || item.masterCode === 'ASET_STAT_CD') {
    count = db.assets.filter((a) => (a.자산상태 || '').trim() === name).length;
  } else if (item.type === 'auditStatus' || item.masterCode === 'AUDIT_STAT_CD') {
    count = db.assets.filter((a) => (a.최근재물조사결과 || '').trim() === name).length;
  } else if (item.type === 'category' || item.masterCode === 'ASET_CAT_CD') {
    count = db.assets.filter((a) => (a.자산분류 || '').trim() === name).length;
  } else if (item.type === 'unit' || item.masterCode === 'ASET_UNIT_CD') {
    count = db.assets.filter((a) => (a.단위 || '').trim() === name).length;
  } else if (item.type === 'usage' || item.masterCode === 'ASET_USG_CD') {
    count = db.assets.filter((a) => (a.용도 || '').trim() === name).length;
  } else if (item.type === 'parking' || item.masterCode === 'PKLOT_CD') {
    count = db.assets.filter(
      (a) => (a.주차위치 || '').trim() === name || (a.자산위치 || '').trim() === name
    ).length;
  } else {
    // Custom classification fallback
    count = db.assets.filter(
      (a) =>
        (a.자산위치 || '').trim() === name ||
        (a.용도 || '').trim() === name ||
        (a.단위 || '').trim() === name ||
        (a.품목 || '').trim() === name
    ).length;
  }
  return count;
}

api.get('/admin/categories/usage-counts', requireAdmin, (_req: Request, res: Response) => {
  const counts: Record<string, number> = {};
  db.categories.forEach((cat) => {
    counts[cat.id] = countAssetUsageForItem(cat);
  });
  return res.json({ success: true, counts });
});

// Create Category Item (Admin Only)
api.post('/admin/categories', requireAdmin, (req: Request, res: Response) => {
  const { type, masterCode, name, description, isActive } = req.body;

  if (!type || !name || !name.trim()) {
    return res.status(400).json({ success: false, message: '분류 유형과 항목명을 입력해 주세요.' });
  }

  const trimmedName = name.trim();

  // 중복 검증 (Duplicate check within the same type / masterCode)
  const isDuplicate = db.categories.some(
    (item) =>
      (item.type === type || (masterCode && item.masterCode === masterCode)) &&
      item.name.toLowerCase() === trimmedName.toLowerCase()
  );

  if (isDuplicate) {
    return res.status(400).json({
      success: false,
      message: `이미 등록된 [${trimmedName}] 항목이 존재합니다. 중복 등록할 수 없습니다.`
    });
  }

  // Calculate highest order
  const sameItems = db.categories.filter((c) => c.type === type || (masterCode && c.masterCode === masterCode));
  const maxOrder = sameItems.length > 0 ? Math.max(...sameItems.map((c) => c.order)) : 0;

  const newItem: ManagedCategoryItem = {
    id: `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    masterCode: masterCode || undefined,
    name: trimmedName,
    order: maxOrder + 1,
    isActive: isActive !== undefined ? !!isActive : true,
    isSystem: false,
    description: description ? description.trim() : '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  db.categories.push(newItem);
  saveDatabase();
  broadcastEvent('categories:updated', { masterCode: newItem.masterCode, categoryType: newItem.type, categories: db.categories });

  return res.status(201).json({
    success: true,
    message: `[${trimmedName}] 항목이 성공적으로 등록되었습니다.`,
    item: newItem
  });
});

// Update Category Item (Admin Only)
api.put('/admin/categories/:id', requireAdmin, (req: Request, res: Response) => {
  const { id } = req.params;
  const { name, isActive, order, description, masterCode } = req.body;

  const index = db.categories.findIndex((item) => item.id === id);
  if (index === -1) {
    return res.status(404).json({ success: false, message: '해당 분류 항목을 찾을 수 없습니다.' });
  }

  const existing = db.categories[index];

  // If renaming, check for duplicate name
  if (name && name.trim()) {
    const trimmedName = name.trim();
    if (trimmedName.toLowerCase() !== existing.name.toLowerCase()) {
      const isDuplicate = db.categories.some(
        (item) => item.id !== id && item.type === existing.type && item.name.toLowerCase() === trimmedName.toLowerCase()
      );
      if (isDuplicate) {
        return res.status(400).json({
          success: false,
          message: `동일한 이름의 [${trimmedName}] 항목이 이미 존재합니다.`
        });
      }

      // If renamed, update references in assets
      const oldName = existing.name;
      db.assets.forEach((asset) => {
        if (existing.type === 'location' || existing.masterCode === 'ASET_LC_CD') {
          if (asset.자산위치 === oldName) asset.자산위치 = trimmedName;
          if (asset.위치 === oldName) asset.위치 = trimmedName;
        } else if (existing.type === 'department' || existing.masterCode === 'DEPT_CD') {
          if (asset.운영부서 === oldName) asset.운영부서 = trimmedName;
          if (asset.관리부서 === oldName) asset.관리부서 = trimmedName;
        } else if (existing.type === 'status' || existing.masterCode === 'ASET_STAT_CD') {
          if (asset.자산상태 === oldName) asset.자산상태 = trimmedName;
        } else if (existing.type === 'auditStatus' || existing.masterCode === 'AUDIT_STAT_CD') {
          if (asset.최근재물조사결과 === oldName) asset.최근재물조사결과 = trimmedName;
        } else if (existing.type === 'category' || existing.masterCode === 'ASET_CAT_CD') {
          if (asset.자산분류 === oldName) asset.자산분류 = trimmedName;
        } else if (existing.type === 'unit' || existing.masterCode === 'ASET_UNIT_CD') {
          if (asset.단위 === oldName) asset.단위 = trimmedName;
        } else if (existing.type === 'usage' || existing.masterCode === 'ASET_USG_CD') {
          if (asset.용도 === oldName) asset.용도 = trimmedName;
        } else if (existing.type === 'parking' || existing.masterCode === 'PKLOT_CD') {
          if (asset.주차위치 === oldName) asset.주차위치 = trimmedName;
          if (asset.자산위치 === oldName) asset.자산위치 = trimmedName;
        }
      });
      existing.name = trimmedName;
    }
  }

  if (isActive !== undefined) {
    existing.isActive = !!isActive;
  }

  if (order !== undefined && typeof order === 'number') {
    existing.order = order;
  }

  if (description !== undefined) {
    existing.description = description ? description.trim() : '';
  }

  if (masterCode !== undefined) {
    existing.masterCode = masterCode;
  }

  existing.updatedAt = new Date().toISOString();
  saveDatabase();
  broadcastEvent('categories:updated', { masterCode: existing.masterCode, categoryType: existing.type, categories: db.categories });
  broadcastEvent('assets:updated', { assets: db.assets });

  return res.json({
    success: true,
    message: `[${existing.name}] 항목이 성공적으로 수정되었습니다.`,
    item: existing
  });
});

// Delete Category Item (Admin Only with In-Use Guard)
api.delete('/admin/categories/:id', requireAdmin, (req: Request, res: Response) => {
  const { id } = req.params;

  const item = db.categories.find((c) => c.id === id);
  if (!item) {
    return res.status(404).json({ success: false, message: '해당 분류 항목을 찾을 수 없습니다.' });
  }

  // Usage Guard: Verify if any asset is currently using this item
  const inUseCount = countAssetUsageForItem(item);
  if (inUseCount > 0) {
    return res.status(400).json({
      success: false,
      inUse: true,
      inUseCount,
      message: `등록된 자산에서 사용 중인 항목입니다. 사용 중지 기능을 이용해 주세요. (현재 ${inUseCount}건의 비품 대장에서 참조 중)`
    });
  }

  // Safe to delete
  db.categories = db.categories.filter((c) => c.id !== id);
  saveDatabase();
  broadcastEvent('categories:updated', { masterCode: item.masterCode, categoryType: item.type, categories: db.categories });

  return res.json({
    success: true,
    message: `[${item.name}] 상세 항목이 삭제되었습니다.`
  });
});

// Batch Update & Save Category Detail Items (Admin Only)
// Handles inline additions, modifications, reordering, and deleted rows atomically
api.post('/admin/categories/batch', requireAdmin, (req: Request, res: Response) => {
  const { masterCode, categoryType, items, deletedIds } = req.body;

  if (!categoryType && !masterCode) {
    return res.status(400).json({ success: false, message: '마스터 코드 또는 분류 유형이 필요합니다.' });
  }

  const type = categoryType || (db.masterCodes.find((m) => m.code === masterCode)?.categoryType || 'location');
  const code = masterCode || (db.masterCodes.find((m) => m.categoryType === type)?.code || '');

  // 1. Validate deletion safety for any requested deletedIds
  if (Array.isArray(deletedIds) && deletedIds.length > 0) {
    for (const delId of deletedIds) {
      const itemToDel = db.categories.find((c) => c.id === delId);
      if (itemToDel) {
        const inUseCount = countAssetUsageForItem(itemToDel);
        if (inUseCount > 0) {
          return res.status(400).json({
            success: false,
            inUse: true,
            inUseCount,
            message: `[${itemToDel.name}] 등록된 자산에서 사용 중인 항목입니다. 사용 중지 기능을 이용해 주세요. (현재 ${inUseCount}건의 비품 대장에서 사용 중)`
          });
        }
      }
    }
    // Delete safe items
    db.categories = db.categories.filter((c) => !deletedIds.includes(c.id));
  }

  // 2. Validate duplicate names among active/provided items
  if (Array.isArray(items)) {
    const names = new Set<string>();
    for (const item of items) {
      const trimName = (item.name || '').trim();
      if (!trimName) {
        return res.status(400).json({ success: false, message: '상세항목명은 빈 값일 수 없습니다.' });
      }
      const lower = trimName.toLowerCase();
      if (names.has(lower)) {
        return res.status(400).json({
          success: false,
          message: `중복된 상세항목명 [${trimName}]이(가) 포함되어 있습니다. 고유한 이름을 사용해 주세요.`
        });
      }
      names.add(lower);
    }

    const now = new Date().toISOString();

    // 3. Process items: update existing or insert new
    items.forEach((item: any, idx: number) => {
      const trimName = item.name.trim();
      const order = typeof item.order === 'number' ? item.order : idx + 1;
      const isActive = item.isActive !== undefined ? !!item.isActive : true;

      if (item.id && !item.id.startsWith('temp-')) {
        const existingIdx = db.categories.findIndex((c) => c.id === item.id);
        if (existingIdx >= 0) {
          const oldName = db.categories[existingIdx].name;
          db.categories[existingIdx].name = trimName;
          db.categories[existingIdx].order = order;
          db.categories[existingIdx].isActive = isActive;
          if (item.description !== undefined) {
            db.categories[existingIdx].description = (item.description || '').trim();
          }
          if (code) db.categories[existingIdx].masterCode = code;
          db.categories[existingIdx].updatedAt = now;

          // Propagate rename to existing assets if modified
          if (oldName !== trimName) {
            db.assets.forEach((asset) => {
              if (type === 'location' || code === 'ASET_LC_CD') {
                if (asset.자산위치 === oldName) asset.자산위치 = trimName;
                if (asset.위치 === oldName) asset.위치 = trimName;
              } else if (type === 'department' || code === 'DEPT_CD') {
                if (asset.운영부서 === oldName) asset.운영부서 = trimName;
                if (asset.관리부서 === oldName) asset.관리부서 = trimName;
              } else if (type === 'status' || code === 'ASET_STAT_CD') {
                if (asset.자산상태 === oldName) asset.자산상태 = trimName;
              } else if (type === 'auditStatus' || code === 'AUDIT_STAT_CD') {
                if (asset.최근재물조사결과 === oldName) asset.최근재물조사결과 = trimName;
              } else if (type === 'category' || code === 'ASET_CAT_CD') {
                if (asset.자산분류 === oldName) asset.자산분류 = trimName;
              } else if (type === 'unit' || code === 'ASET_UNIT_CD') {
                if (asset.단위 === oldName) asset.단위 = trimName;
              } else if (type === 'usage' || code === 'ASET_USG_CD') {
                if (asset.용도 === oldName) asset.용도 = trimName;
              } else if (type === 'parking' || code === 'PKLOT_CD') {
                if (asset.주차위치 === oldName) asset.주차위치 = trimName;
                if (asset.자산위치 === oldName) asset.자산위치 = trimName;
              }
            });
          }
        }
      } else {
        // New item insertion
        const newItem: ManagedCategoryItem = {
          id: `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          type,
          masterCode: code || undefined,
          name: trimName,
          order,
          isActive,
          isSystem: false,
          description: (item.description || '').trim(),
          createdAt: now,
          updatedAt: now
        };
        db.categories.push(newItem);
      }
    });
  }

  saveDatabase();
  broadcastEvent('categories:updated', { masterCode: code, categoryType: type, categories: db.categories });
  broadcastEvent('assets:updated', { assets: db.assets });

  // Return fresh sorted items for this code/type
  const updatedItems = db.categories
    .filter((c) => (code ? c.masterCode === code : c.type === type))
    .sort((a, b) => a.order - b.order);

  return res.json({
    success: true,
    message: '자산코드 상세 항목이 성공적으로 저장되었습니다.',
    categories: updatedItems
  });
});

// Batch Reorder Category Items (Admin Only)
api.put('/admin/categories/reorder', requireAdmin, (req: Request, res: Response) => {
  const { items } = req.body;
  if (!Array.isArray(items)) {
    return res.status(400).json({ success: false, message: '올바른 순서 데이터 형식이 아닙니다.' });
  }

  items.forEach((item: { id: string; order: number }) => {
    const found = db.categories.find((c) => c.id === item.id);
    if (found && typeof item.order === 'number') {
      found.order = item.order;
      found.updatedAt = new Date().toISOString();
    }
  });

  saveDatabase();
  broadcastEvent('categories:updated', { categories: db.categories });

  return res.json({
    success: true,
    message: '정렬 순서가 성공적으로 반영되었습니다.'
  });
});

function appendChangeHistory(req: Request, record: any, asset: any, type: string, changes: any[], historyId?: string) {
  db.assetHistories ||= [];
  const id = historyId || `change-${req.header('X-Mutation-Id') || crypto.randomUUID()}`;
  if (db.assetHistories.some(h => h.id === id)) return;
  db.assetHistories.unshift({
    id,
    assetCode: record.assetCode, assetName: asset?.자산명 || record.assetName || '', category: asset?.자산분류 || '',
    changeType: type, changes, reason: record.reason || record.memo || type,
    editor: record.inspector || '사용자', editedAt: new Date().toISOString(), editedDate: koreaDate()
  });
}

function preserveAuditSummary(asset: any) {
  delete asset.auditSessionIds;
  delete asset.excludedAuditSessionIds;
  const latest = db.auditRecords.filter(r => r.assetCode === asset.자산코드)
    .sort((a, b) => (b.auditDate + (b.auditTimestamp || '')).localeCompare(a.auditDate + (a.auditTimestamp || '')))[0];
  if (latest) {
    asset.최근재물조사일 = latest.auditDate;
    asset.최근재물조사결과 = latest.result;
  }
  return asset;
}

// 3. Centralized Asset & Record Sync Endpoints
api.get('/inventory-state', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.json({ success: true, assets: db.assets, records: db.auditRecords, sessions: db.auditSessions, dataEpoch: db.dataEpoch || 'legacy' });
});

api.get('/assets', (_req: Request, res: Response) => {
  return res.json({ success: true, assets: db.assets, dataEpoch: db.dataEpoch || 'legacy' });
});

api.post('/assets', async (req: Request, res: Response) => {
  const { originalCode, action: requestedAction, sessionId, auditSessionIds: ignoredMembership, excludedAuditSessionIds: ignoredExclusions, ...asset } = req.body;
  if (!asset || !asset.자산코드) {
    return res.status(400).json({ success: false, message: '자산코드가 필요합니다.' });
  }

  if (originalCode && originalCode !== asset.자산코드) {
    if (db.assets.some(a => a.자산코드 === asset.자산코드)) return res.status(409).json({ success: false, message: '변경할 자산코드가 이미 존재합니다.' });
    const old = db.assets.find(a => a.자산코드 === originalCode);
    if (!old) return res.status(404).json({ success: false, message: '변경할 비품을 찾지 못했습니다.' });
    old.자산코드 = asset.자산코드;
    for (const records of [db.auditRecords, db.moveRecords, db.disposalRecords, db.assetHistories]) {
      records.forEach(r => { if (r.assetCode === originalCode) r.assetCode = asset.자산코드; });
    }
  }
  const existingIdx = db.assets.findIndex((a) => a.자산코드 === asset.자산코드);
  const previousAsset = existingIdx >= 0 ? { ...db.assets[existingIdx] } : null;
  const isNew = req.body.action ? req.body.action === 'addAsset' : existingIdx < 0;
  const action: 'addAsset' | 'updateAsset' = req.body.action || (isNew ? 'addAsset' : 'updateAsset');

  if (existingIdx >= 0) {
    db.assets[existingIdx] = preserveAuditSummary({ ...db.assets[existingIdx], ...asset, updatedAt: new Date().toISOString() });
  } else {
    db.assets.push({ ...asset, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  }

  if (previousAsset && (previousAsset.자산위치 !== asset.자산위치 || previousAsset.운영부서 !== asset.운영부서)) {
    db.moveRecords.push({ id: `edit-move-${req.header('X-Mutation-Id') || crypto.randomUUID()}`, assetCode: asset.자산코드,
      moveDate: koreaDate(), fromLocation: previousAsset.자산위치 || '', toLocation: asset.자산위치 || '',
      fromDepartment: previousAsset.운영부서 || '', toDepartment: asset.운영부서 || '', reason: '비품 정보 수정', remarks: '', createdAt: new Date().toISOString() });
  }
  db.assetHistories ||= [];
  db.assetHistories.unshift({ id: `asset-${req.header('X-Mutation-Id') || crypto.randomUUID()}`, assetCode: asset.자산코드,
    assetName: asset.자산명, changeType: previousAsset ? '수정' : '신규등록', category: asset.자산분류,
    editedAt: new Date().toISOString(), editedDate: koreaDate(), editor: '사용자',
    reason: originalCode && originalCode !== asset.자산코드 ? `자산코드 ${originalCode}에서 변경` : '비품 정보 저장',
    changes: Object.keys(asset).filter(key => String(previousAsset?.[key] ?? '') !== String(asset[key] ?? '')).map(key => ({ fieldName: key, fieldLabel: key, beforeValue: previousAsset?.[key] ?? '', afterValue: asset[key] ?? '' })) });
  saveDatabase();
  broadcastEvent('assets:updated', { assets: db.assets });
  broadcastEvent('history:updated', { histories: db.assetHistories });
  broadcastEvent('moves:updated', { records: db.moveRecords });

  // Real-time synchronization to Google Apps Script ('자산대장')
  let googleSheetSync = null;
  try {
    googleSheetSync = await sendAssetToGoogleSheet(action, asset);
  } catch (err: any) {
    console.warn('[GAS AutoSync] Asset sync warning:', err.message);
    googleSheetSync = { success: false, message: err.message };
  }

  return res.json({ success: true, asset: db.assets.find(a => a.자산코드 === asset.자산코드), googleSheetSync });
});

api.post('/assets/batch', (req: Request, res: Response) => {
  const { assets, sessionId, targetCodes = [] } = req.body;
  if (!Array.isArray(assets) || !Array.isArray(targetCodes) || targetCodes.some(c => typeof c !== 'string') || assets.some(a => !a || typeof a.자산코드 !== 'string' || !a.자산코드.trim())) {
    return res.status(400).json({ success: false, message: '올바른 비품 목록과 자산코드가 필요합니다.' });
  }
  const assetMap = new Map<string, any>(db.assets.map(a => [a.자산코드, { ...a }]));
  for (const input of assets) {
    const { auditSessionIds, excludedAuditSessionIds, ...a } = input;
    assetMap.set(a.자산코드, preserveAuditSummary({ ...assetMap.get(a.자산코드), ...a }));
  }
  db.assets = [...assetMap.values()];
  saveDatabase();
  broadcastEvent('assets:updated', { assets: db.assets });
  return res.json({ success: true, count: assets.length, assignedCount: 0 });
});

api.post('/audit-sessions/:id/assets/remove', (_req: Request, res: Response) => {
  return res.status(409).json({ success: false, message: '비품은 공통 자산대장에서 관리합니다. 화면을 새로고침하세요.' });
});

api.put('/assets/:code', async (req: Request, res: Response) => {
  const { code } = req.params;
  const { auditSessionIds: ignoredIds, excludedAuditSessionIds: ignoredExcluded, ...inputAsset } = req.body;
  const previousAsset = db.assets.find(a => a.자산코드 === code);
  const updatedAsset = preserveAuditSummary({ ...previousAsset, ...inputAsset, 자산코드: code });

  const idx = db.assets.findIndex((a) => a.자산코드 === code);
  if (idx === -1) {
    db.assets.push(updatedAsset);
  } else {
    db.assets[idx] = updatedAsset;
  }
  saveDatabase();
  broadcastEvent('assets:updated', { assets: db.assets });

  // Real-time synchronization to Google Apps Script ('자산대장')
  let googleSheetSync = null;
  try {
    googleSheetSync = await sendAssetToGoogleSheet('updateAsset', updatedAsset);
  } catch (err: any) {
    console.warn('[GAS AutoSync] Asset update warning:', err.message);
    googleSheetSync = { success: false, message: err.message };
  }

  return res.json({ success: true, asset: updatedAsset, googleSheetSync });
});

api.delete('/assets/:code', (req: Request, res: Response) => {
  const { code } = req.params;
  db.assets = db.assets.filter((a) => a.자산코드 !== code);
  saveDatabase();
  broadcastEvent('assets:updated', { assets: db.assets });

  sendAssetToGoogleSheet('deleteAsset', { 자산코드: code }).catch((err) => {
    console.warn('[GAS AutoSync] Asset delete warning:', err.message);
  });

  return res.json({ success: true });
});

api.post('/assets/delete-batch', (req: Request, res: Response) => {
  const { codes } = req.body;
  if (!Array.isArray(codes)) {
    return res.status(400).json({ success: false, message: '올바른 자산코드 목록 형식이 아닙니다.' });
  }
  const codeSet = new Set(codes);
  db.assets = db.assets.filter((a) => !codeSet.has(a.자산코드));
  saveDatabase();
  broadcastEvent('assets:updated', { assets: db.assets });
  return res.json({ success: true, count: codes.length });
});

// Remove sample assets endpoint
api.post('/assets/clear-sample', (_req: Request, res: Response) => {
  const SAMPLE_CODES = new Set([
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
  const initialCount = db.assets.length;
  db.assets = db.assets.filter((a) => !a.isSample && !SAMPLE_CODES.has(a.자산코드));
  const removedCount = initialCount - db.assets.length;
  db.sampleCleared = true;
  saveDatabase();
  broadcastEvent('assets:updated', { assets: db.assets });
  return res.json({ success: true, count: removedCount });
});

// Clear all assets endpoint (Complete reset of asset list with safety backup)
api.post('/assets/clear-all', (_req: Request, res: Response) => {
  const initialCount = db.assets ? db.assets.length : 0;
  
  // Safe snapshot backup before clearing
  try {
    const backupFile = path.join(DATA_DIR, 'backups', `assets_backup_clear_all_${Date.now()}.json`);
    fs.writeFileSync(backupFile, JSON.stringify(db.assets || [], null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to create backup during clear-all:', err);
  }

  db.assets = [];
  db.sampleCleared = true;
  db.isInitialized = true;
  saveDatabase();

  broadcastEvent('assets:updated', { assets: [] });

  return res.json({
    success: true,
    message: '비품 대장 목록이 전체 삭제되었습니다.',
    deletedCount: initialCount,
    assets: []
  });
});

// Initial Migration from Client (Only seeds if server was never initialized)
api.post('/sync/initial', (req: Request, res: Response) => {
  if (SHEETS_PRIMARY) return res.status(400).json({ success: false, message: '기기 자료의 자동 초기 업로드는 사용하지 않습니다. 엑셀 업로드 기능을 사용하세요.' });
  const { assets, auditSessions, auditRecords, moveRecords, disposalRecords } = req.body;

  // Only import assets from client if the server is completely empty AND has never been initialized or cleared
  if (!db.isInitialized && !db.sampleCleared && db.assets.length === 0 && Array.isArray(assets) && assets.length > 0) {
    db.assets = [...assets];
  }
  db.isInitialized = true;

  if (Array.isArray(auditSessions) && auditSessions.length > 0) {
    const existingIds = new Set(db.auditSessions.map((s) => s.id));
    auditSessions.forEach((s) => {
      if (!existingIds.has(s.id)) db.auditSessions.push(s);
    });
  }

  if (Array.isArray(auditRecords) && auditRecords.length > 0) {
    const existingIds = new Set(db.auditRecords.map((r) => r.id));
    auditRecords.forEach((r) => {
      if (!existingIds.has(r.id)) db.auditRecords.push(r);
    });
  }

  if (Array.isArray(moveRecords) && moveRecords.length > 0) {
    const existingIds = new Set(db.moveRecords.map((m) => m.id));
    moveRecords.forEach((m) => {
      if (!existingIds.has(m.id)) db.moveRecords.push(m);
    });
  }

  if (Array.isArray(disposalRecords) && disposalRecords.length > 0) {
    const existingIds = new Set(db.disposalRecords.map((d) => d.id));
    disposalRecords.forEach((d) => {
      if (!existingIds.has(d.id)) db.disposalRecords.push(d);
    });
  }

  const { assetHistories } = req.body;
  if (Array.isArray(assetHistories) && assetHistories.length > 0) {
    if (!db.assetHistories) db.assetHistories = [];
    const targetHistories = db.assetHistories;
    const existingIds = new Set(targetHistories.map((h) => h.id));
    assetHistories.forEach((h) => {
      if (!existingIds.has(h.id)) targetHistories.push(h);
    });
  }

  saveDatabase();
  return res.json({
    success: true,
    assets: db.assets,
    auditSessions: db.auditSessions,
    auditRecords: db.auditRecords,
    counts: {
      assets: db.assets.length,
      auditSessions: db.auditSessions.length,
      auditRecords: db.auditRecords.length,
      moveRecords: db.moveRecords.length,
      disposalRecords: db.disposalRecords.length,
      assetHistories: (db.assetHistories || []).length
    }
  });
});

// Records endpoints
api.get('/audit-sessions', (_req: Request, res: Response) => {
  return res.json({ success: true, sessions: db.auditSessions });
});

api.delete('/audit-sessions/:id', requireAdmin, (req: Request, res: Response) => {
  const id = String(req.params.id);
  const session = db.auditSessions.find(s => s.id === id);
  if (!session) return res.status(404).json({ success: false, message: '이미 삭제되었거나 존재하지 않는 회차입니다. 새로고침해 주세요.' });
  if (req.body.confirmName !== session.name) return res.status(400).json({ success: false, message: '삭제할 회차 이름을 정확히 입력해 주세요.' });
  const removed = db.auditRecords.filter(r => r.sessionId === id);
  const codes = new Set(removed.map(r => r.assetCode));
  db.auditSessions = db.auditSessions.filter(s => s.id !== id);
  db.auditRecords = db.auditRecords.filter(r => r.sessionId !== id);
  db.deletedAuditSessionIds = [...new Set([...(db.deletedAuditSessionIds || []), id])];
  // Keep shared asset details; refresh only the derived latest-audit summary.
  for (const asset of db.assets.filter(a => codes.has(a.자산코드))) {
    asset.최근재물조사일 = null;
    asset.최근재물조사결과 = '미조사';
    preserveAuditSummary(asset);
  }
  saveDatabase();
  broadcastEvent('audits:updated', { auditSessions: db.auditSessions, auditRecords: db.auditRecords });
  broadcastEvent('assets:updated', { assets: db.assets });
  return res.json({ success: true, deletedRecords: removed.length });
});

api.post('/audit-sessions', (req: Request, res: Response) => {
  const session = req.body;
  if (!session || !session.id) {
    return res.status(400).json({ success: false, message: '세션 정보가 필요합니다.' });
  }
  if ((db.deletedAuditSessionIds || []).includes(session.id)) return res.status(409).json({ success: false, message: '삭제된 회차는 복원할 수 없습니다. 새 회차를 만들어 주세요.' });
  const idx = db.auditSessions.findIndex((s) => s.id === session.id);
  if (idx >= 0) db.auditSessions[idx] = session;
  else db.auditSessions.push(session);
  saveDatabase();
  broadcastEvent('audits:updated', { auditSessions: db.auditSessions, auditRecords: db.auditRecords });
  return res.json({ success: true, session });
});

api.get('/audit-records', (_req: Request, res: Response) => {
  return res.json({ success: true, records: db.auditRecords });
});

api.post('/audit-records', async (req: Request, res: Response) => {
  const record = req.body;
  if (!record || !record.id || !record.assetCode) {
    return res.status(400).json({ success: false, message: '실사 기록 및 자산코드가 필요합니다.' });
  }

  if (!db.assets.some(a => a.자산코드 === record.assetCode)) return res.status(404).json({ success: false, message: '비품을 먼저 서버에 등록해 주세요.' });
  const round = db.auditSessions.find(s => s.id === record.sessionId);
  if (!round) return res.status(400).json({ success: false, message: '유효한 조사 회차를 선택하세요.' });
  const target = db.assets.find(a => a.자산코드 === record.assetCode)!;
  const prior = db.auditRecords.find(r => r.id === record.id);
  if (prior && (prior.sessionId !== record.sessionId || prior.assetCode !== record.assetCode)) return res.status(409).json({ success: false, message: '기존 조사 기록의 회차나 비품을 바꿀 수 없습니다.' });
  record.sessionName = round.name;
  if (!record.auditDate || !record.result) return res.status(400).json({ success: false, message: '조사일과 결과가 필요합니다.' });
  // 1. Add/Update in auditRecords
  const idx = db.auditRecords.findIndex((r) => r.id === record.id);
  const previousRecord = idx >= 0 ? db.auditRecords[idx] : null;
  if (idx >= 0) db.auditRecords[idx] = record;
  else db.auditRecords.push(record);

  // 2. Automatically update corresponding Asset in db.assets if present
  let matchedAsset: any = null;
  const assetIdx = db.assets.findIndex((a) => a.자산코드 === record.assetCode);
  const latest = db.auditRecords.filter(r => r.assetCode === record.assetCode)
    .sort((a, b) => (b.auditDate + (b.auditTimestamp || '')).localeCompare(a.auditDate + (a.auditTimestamp || '')))[0];
  if (assetIdx >= 0 && latest?.id === record.id) {
    db.assets[assetIdx].최근재물조사일 = record.auditDate || koreaDate();
    db.assets[assetIdx].최근재물조사결과 = record.result || '정상';
    if (record.actualLocation) {
      db.assets[assetIdx].자산위치 = record.actualLocation;
      db.assets[assetIdx].위치 = record.actualLocation;
    }
    db.assets[assetIdx].updatedAt = new Date().toISOString();
    matchedAsset = db.assets[assetIdx];
  }

  const auditFields: Record<string, string> = { result: '조사 판정', actualLocation: '실제 위치', memo: '조사 메모', auditDate: '조사일', isCompleted: '완료 여부', sessionId: '조사 회차' };
  appendChangeHistory(req, record, db.assets[assetIdx], '재물조사', Object.entries(auditFields)
    .filter(([key]) => JSON.stringify(previousRecord?.[key]) !== JSON.stringify(record[key]))
    .map(([key, label]) => ({ fieldName: key, fieldLabel: label, beforeValue: previousRecord?.[key] ?? '', afterValue: record[key] ?? '' })));
  saveDatabase();
  broadcastEvent('history:updated', { histories: db.assetHistories });
  broadcastEvent('audits:updated', { auditSessions: db.auditSessions, auditRecords: db.auditRecords });
  if (matchedAsset) {
    broadcastEvent('assets:updated', { assets: db.assets });
  }

  addSyncLog('재물조사', req.ip || 'Client', 'success', `자산[${record.assetCode}] 실사 결과(${record.result}) 영구 저장 완료`);

  // 3. Google Sheets Real-Time Sync (Appends row to '재물조사결과표')
  const sessionName =
    record.sessionName ||
    db.auditSessions.find((s) => s.id === record.sessionId)?.name ||
    '정기 재물조사';
  const registeredLoc = record.registeredLocation || (matchedAsset ? matchedAsset.자산위치 : '');
  const actualLoc = record.actualLocation || registeredLoc;
  const auditDate = record.auditDate || koreaDate();
  const auditResult = record.result || '정상';
  const auditMemo = record.memo || '';
  const auditCompleted = record.isCompleted !== false ? '완료' : '미완료';
  const assetName = (matchedAsset ? matchedAsset.자산명 : '') || record.assetName || record.비품명 || '';

  let googleSheetResult: any = null;
  try {
    googleSheetResult = idx >= 0 ? { success: false, message: '정정은 서버에 저장되었습니다. 기존 구글 시트 행은 관리자 확인이 필요합니다.' } : await sendAuditToGoogleSheet({
      회차명: sessionName,
      자산코드: record.assetCode,
      비품명: assetName,
      자산명: assetName,
      조사일자: auditDate,
      조사결과: auditResult,
      전산등록위치: registeredLoc,
      실제확인위치: actualLoc,
      조사메모: auditMemo,
      조사완료여부: auditCompleted
    });
  } catch (gasErr: any) {
    console.error('Failed to sync audit to Google Sheets:', gasErr);
    googleSheetResult = { success: false, message: gasErr.message };
  }

  return res.json({
    success: true,
    record,
    asset: matchedAsset,
    googleSheetSync: googleSheetResult
  });
});

// Dedicated Google Sheets Integration Endpoints
api.get('/storage/revision', async (_req, res) => {
  // Poll the sheet store so edits made directly in Google Sheets (which bump the
  // revision through Apps Script) are noticed even when this server instance's
  // cached revision has not changed. readState is a cheap CAS check when clean.
  if (sheetStore) {
    try {
      await sheetStore.read(0);
    } catch (err: any) {
      return res.status(503).json({
        success: false,
        message: err?.message || '구글 시트 저장소의 최신 버전을 확인하지 못했습니다.'
      });
    }
  }
  return res.json({ success: true, revision: sheetStore?.revision ?? null, dataEpoch: db.dataEpoch || 'legacy', backend: SHEETS_PRIMARY ? 'google-sheets' : 'local' });
});
api.get('/google-sheets/config', (_req: Request, res: Response) => {
  return res.json({
    success: true,
    config: db.googleSheetConfig || {
      webAppUrl: DEFAULT_GAS_URL,
      sheetName: '재물조사결과표',
      enabled: Boolean(SHEET_URL),
      totalSynced: 0
    }
  });
});

api.put('/google-sheets/config', requireAdmin, (req: Request, res: Response) => {
  if (SHEETS_PRIMARY) return res.status(400).json({ success: false, message: '운영 저장소 주소는 Cloud Run 환경변수에서 변경하세요.' });
  const { webAppUrl, sheetName, enabled } = req.body;
  if (!db.googleSheetConfig) {
    db.googleSheetConfig = {
      webAppUrl: DEFAULT_GAS_URL,
      sheetName: '재물조사결과표',
      enabled: Boolean(SHEET_URL),
      totalSynced: 0
    };
  }
  if (webAppUrl !== undefined) db.googleSheetConfig.webAppUrl = String(webAppUrl).trim();
  if (sheetName !== undefined) db.googleSheetConfig.sheetName = String(sheetName).trim();
  if (enabled !== undefined) db.googleSheetConfig.enabled = !!enabled;
  saveDatabase();
  return res.json({ success: true, config: db.googleSheetConfig });
});

api.get('/google-sheets/assets', async (_req: Request, res: Response) => {
  return res.json(await fetchAssetsFromGoogleSheet());
});

api.post('/google-sheets/asset', async (req: Request, res: Response) => {
  if (SHEETS_PRIMARY) return res.status(400).json({ success: false, message: '앱의 비품 저장 기능을 사용하세요.' });
  const { action, asset } = req.body;
  if (!action || !asset || !asset.자산코드) {
    return res.status(400).json({ success: false, message: 'action(addAsset/updateAsset)과 비품 정보가 필요합니다.' });
  }
  const result = await sendAssetToGoogleSheet(action, asset);
  return res.json(result);
});

api.post('/google-sheets/sync-audit', async (req: Request, res: Response) => {
  if (SHEETS_PRIMARY) return res.status(400).json({ success: false, message: '앱의 재물조사 완료 기능을 사용하세요.' });
  const result = await sendAuditToGoogleSheet(req.body);
  return res.json(result);
});

api.post('/google-sheets/test-connection', async (_req: Request, res: Response) => {
  if (SHEETS_PRIMARY) return res.json({ success: true, message: '운영 시트 조회에 성공했습니다. 테스트 행을 추가하지 않았습니다.' });
  const today = koreaDate();
  const testPayload = {
    회차명: '구글시트 연동 테스트',
    자산코드: 'WEL-TEST-PING',
    비품명: '연동 테스트 비품',
    조사일자: today,
    조사결과: '정상',
    전산등록위치: '중앙 전산실',
    실제확인위치: '중앙 전산실',
    조사메모: '시스템 연동 테스트 점검 완료 (9개 항목 검증)',
    조사완료여부: '완료'
  };
  const result = await sendAuditToGoogleSheet(testPayload);
  return res.json(result);
});

api.post('/google-sheets/sync-all', requireAdmin, async (_req: Request, res: Response) => {
  if (SHEETS_PRIMARY) return res.json({ success: true, message: '모든 저장은 운영 시트에 직접 반영됩니다. 별도 재전송이 필요하지 않습니다.' });
  const records = db.auditRecords || [];
  if (records.length === 0) {
    return res.json({ success: true, message: '전송할 재물조사 기록이 없습니다.', count: 0 });
  }

  let successCount = 0;
  let failCount = 0;
  for (const r of records) {
    const matched = db.assets.find((a) => a.자산코드 === r.assetCode);
    const result = await sendAuditToGoogleSheet({
      회차명: r.sessionName || '정기 재물조사',
      자산코드: r.assetCode,
      비품명: (matched ? matched.자산명 : '') || r.assetCode,
      조사일자: r.auditDate || koreaDate(),
      조사결과: r.result || '정상',
      전산등록위치: r.registeredLocation || (matched ? matched.자산위치 : ''),
      실제확인위치: r.actualLocation || r.registeredLocation || '',
      조사메모: r.memo || '',
      조사완료여부: r.isCompleted ? '완료' : '미완료'
    });
    if (result.success) successCount++;
    else failCount++;
  }

  return res.json({
    success: true,
    message: `재물조사 누적이력 총 ${records.length}건 중 ${successCount}건이 구글 스프레드시트에 저장되었습니다. (실패: ${failCount}건)`,
    successCount,
    failCount
  });
});

api.post('/audit-records/batch', async (req: Request, res: Response) => {
  const body = req.body || {};
  const rawRecords = body.records;
  const assetFieldLabels: Record<string, string> = {
    운영부서: '운영부서',
    관리부서: '관리부서',
    운영담당자정: '운영담당자(정)',
    운영담당자부: '운영담당자(부)'
  };
  const assetFieldUpdates: Array<[string, string]> = [];
  if (body.assetFields !== undefined) {
    if (!body.assetFields || typeof body.assetFields !== 'object' || Array.isArray(body.assetFields)) {
      return res.status(400).json({ success: false, message: '운영 정보 수정 형식이 올바르지 않습니다.' });
    }
    for (const [field, rawValue] of Object.entries(body.assetFields)) {
      if (!Object.prototype.hasOwnProperty.call(assetFieldLabels, field)) {
        return res.status(400).json({ success: false, message: `일괄 수정할 수 없는 운영 정보 항목입니다: ${field}` });
      }
      if (typeof rawValue !== 'string') {
        return res.status(400).json({ success: false, message: `${assetFieldLabels[field]} 값은 문자열이어야 합니다.` });
      }
      const value = rawValue.trim();
      if (!value) {
        return res.status(400).json({ success: false, message: `${assetFieldLabels[field]} 값을 입력해 주세요.` });
      }
      if (value.length > 100) {
        return res.status(400).json({ success: false, message: `${assetFieldLabels[field]} 값은 100자 이하로 입력해 주세요.` });
      }
      assetFieldUpdates.push([field, value]);
    }
  }
  const hasAssetInfo = assetFieldUpdates.length > 0;

  if (rawRecords !== undefined && !Array.isArray(rawRecords)) {
    return res.status(400).json({ success: false, message: '올바른 실사 기록 목록 형식이 아닙니다.' });
  }
  const records: any[] = Array.isArray(rawRecords) ? rawRecords : [];
  if (!hasAssetInfo && records.length === 0) {
    return res.status(400).json({ success: false, message: '올바른 실사 기록 목록 형식이 아닙니다.' });
  }
  if (records.length > 2000) {
    return res.status(400).json({ success: false, message: '한 번에 2,000건까지만 일괄 저장할 수 있습니다.' });
  }
  if (records.some(r => (db.deletedAuditSessionIds || []).includes(r?.sessionId))) {
    return res.status(409).json({ success: false, message: '삭제된 회차의 조사 기록은 저장할 수 없습니다.' });
  }

  // Validate the whole batch before mutating so one invalid row cannot partially apply.
  const assetByCode = new Map(db.assets.map(a => [a.자산코드, a]));
  const sessionById = new Map(db.auditSessions.map(s => [s.id, s]));

  let targetAssetCodes: string[] = [];
  if (hasAssetInfo) {
    const rawTargets = body.targetAssetCodes;
    if (rawTargets !== undefined && !Array.isArray(rawTargets)) {
      return res.status(400).json({ success: false, message: '운영 정보를 변경할 비품 목록 형식이 올바르지 않습니다.' });
    }
    const providedTargets = Array.isArray(rawTargets) && rawTargets.length > 0
      ? rawTargets
      : records.map(r => r?.assetCode);
    if (providedTargets.some(code => typeof code !== 'string' || !code.trim())) {
      return res.status(400).json({ success: false, message: '운영 정보를 변경할 비품 자산코드가 필요합니다.' });
    }
    targetAssetCodes = providedTargets.map(code => String(code).trim());
    if (targetAssetCodes.length === 0) {
      return res.status(400).json({ success: false, message: '운영 정보를 변경할 비품을 선택해 주세요.' });
    }
    if (targetAssetCodes.length > 2000) {
      return res.status(400).json({ success: false, message: '운영 정보는 한 번에 2,000건까지만 일괄 변경할 수 있습니다.' });
    }
    const seenTargets = new Set<string>();
    for (const code of targetAssetCodes) {
      if (seenTargets.has(code)) {
        return res.status(409).json({ success: false, message: `운영 정보를 변경할 비품 자산코드가 중복되었습니다: ${code}` });
      }
      seenTargets.add(code);
      if (!assetByCode.has(code)) {
        return res.status(404).json({ success: false, message: `서버에 등록되지 않은 비품입니다: ${code}` });
      }
    }
  }

  const batchIds = new Set<string>();
  const validated: any[] = [];
  for (let i = 0; i < records.length; i++) {
    const record = records[i];
    const label = `(${i + 1}번째 기록)`;
    if (!record || !record.id || !record.assetCode) {
      return res.status(400).json({ success: false, message: `${label} 실사 기록 ID와 자산코드가 필요합니다.` });
    }
    if (!assetByCode.has(record.assetCode)) {
      return res.status(404).json({ success: false, message: `${label} 서버에 등록되지 않은 비품입니다: ${record.assetCode}` });
    }
    const round = sessionById.get(record.sessionId);
    if (!round) {
      return res.status(400).json({ success: false, message: `${label} 유효한 조사 회차를 선택하세요.` });
    }
    if (!record.auditDate || !record.result) {
      return res.status(400).json({ success: false, message: `${label} 조사일과 결과가 필요합니다.` });
    }
    if (batchIds.has(record.id)) {
      return res.status(409).json({ success: false, message: `${label} 같은 조사 기록 ID가 목록에 중복되었습니다: ${record.id}` });
    }
    batchIds.add(record.id);
    const prior = db.auditRecords.find(r => r.id === record.id) || null;
    if (prior && (prior.sessionId !== record.sessionId || prior.assetCode !== record.assetCode)) {
      return res.status(409).json({ success: false, message: '기존 조사 기록의 회차나 비품을 바꿀 수 없습니다.' });
    }
    validated.push({ record: { ...record, sessionName: round.name }, prior });
  }

  const touchedAssetCodes = new Set<string>();
  const auditFields: Record<string, string> = { result: '조사 판정', actualLocation: '실제 위치', memo: '조사 메모', auditDate: '조사일', isCompleted: '완료 여부', sessionId: '조사 회차' };
  const requestMutationId = req.header('X-Mutation-Id') || crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const editor = typeof body.editor === 'string' && body.editor.trim() ? body.editor.trim().slice(0, 80) : '사용자';
  const originalAssets = new Map(targetAssetCodes.map(code => [code, { ...(assetByCode.get(code) as any) }]));
  let created = 0;
  let updated = 0;

  for (const { record, prior } of validated) {
    const idx = db.auditRecords.findIndex(r => r.id === record.id);
    if (idx >= 0) {
      db.auditRecords[idx] = record;
      updated++;
    } else {
      db.auditRecords.push(record);
      created++;
    }
    touchedAssetCodes.add(record.assetCode);

    const changes = Object.entries(auditFields)
      .filter(([key]) => JSON.stringify(prior?.[key]) !== JSON.stringify(record[key]))
      .map(([key, label]) => ({ fieldName: key, fieldLabel: label, beforeValue: prior?.[key] ?? '', afterValue: record[key] ?? '' }));
    const historyId = `change-${req.header('X-Mutation-Id') || crypto.randomUUID()}-${record.id}`;
    if (changes.length > 0) appendChangeHistory(req, record, assetByCode.get(record.assetCode), '재물조사', changes, historyId);
  }

  // Recompute the shared asset summary from each asset's global latest audit record,
  // matching the single-audit endpoint behavior.
  for (const code of touchedAssetCodes) {
    const assetIdx = db.assets.findIndex(a => a.자산코드 === code);
    if (assetIdx < 0) continue;
    const latest = db.auditRecords.filter(r => r.assetCode === code)
      .sort((a, b) => (b.auditDate + (b.auditTimestamp || '')).localeCompare(a.auditDate + (a.auditTimestamp || '')))[0];
    if (!latest) continue;
    const next: any = {
      ...db.assets[assetIdx],
      최근재물조사일: latest.auditDate,
      최근재물조사결과: latest.result,
      updatedAt: new Date().toISOString()
    };
    if (latest.actualLocation) {
      next.자산위치 = latest.actualLocation;
      next.위치 = latest.actualLocation;
    }
    db.assets[assetIdx] = preserveAuditSummary(next);
  }

  // Apply checked operating info fields only; unchecked fields keep each asset's existing value.
  let assetUpdated = 0;
  let moveCreated = 0;
  if (hasAssetInfo) {
    for (const code of targetAssetCodes) {
      const assetIdx = db.assets.findIndex(a => a.자산코드 === code);
      if (assetIdx < 0) continue;
      const current = db.assets[assetIdx];
      const changes: any[] = [];
      const patch: Record<string, string> = {};
      for (const [field, newValue] of assetFieldUpdates) {
        const beforeValue = current[field] ?? '';
        if (String(beforeValue) !== newValue) {
          changes.push({ fieldName: field, fieldLabel: assetFieldLabels[field], beforeValue, afterValue: newValue });
          patch[field] = newValue;
        }
      }
      if (changes.length === 0) continue;
      const nextAsset = preserveAuditSummary({ ...current, ...patch, updatedAt: nowIso });
      db.assets[assetIdx] = nextAsset;
      touchedAssetCodes.add(code);
      assetUpdated++;
      appendChangeHistory(req, {
        assetCode: code,
        assetName: nextAsset.자산명,
        reason: '비품 정보 일괄 수정',
        inspector: editor
      }, nextAsset, '수정', changes, `asset-bulk-${requestMutationId}-${code}`);

      const before = originalAssets.get(code);
      if (before && String(before.운영부서 || '') !== String(nextAsset.운영부서 || '')) {
        db.moveRecords ||= [];
        const moveId = `edit-move-${requestMutationId}-${code}`;
        if (!db.moveRecords.some(m => m.id === moveId)) {
          db.moveRecords.push({
            id: moveId,
            assetCode: code,
            moveDate: koreaDate(),
            fromLocation: before.자산위치 || '',
            toLocation: nextAsset.자산위치 || '',
            fromDepartment: before.운영부서 || '',
            toDepartment: nextAsset.운영부서 || '',
            reason: '비품 정보 일괄 수정',
            remarks: '',
            createdAt: nowIso
          });
          moveCreated++;
        }
      }
    }
  }

  saveDatabase();
  broadcastEvent('history:updated', { histories: db.assetHistories });
  broadcastEvent('audits:updated', { auditSessions: db.auditSessions, auditRecords: db.auditRecords });
  if (touchedAssetCodes.size > 0) broadcastEvent('assets:updated', { assets: db.assets });
  if (moveCreated > 0) broadcastEvent('moves:updated', { records: db.moveRecords });
  const logParts: string[] = [];
  if (validated.length > 0) logParts.push(`재물조사 ${validated.length}건`);
  if (hasAssetInfo) logParts.push(`운영 정보 ${targetAssetCodes.length}건 중 ${assetUpdated}건 변경`);
  addSyncLog('재물조사', req.ip || 'Client', 'success', `선택 비품 일괄 저장 완료 (${logParts.join(', ')})`);

  return res.json({
    success: true,
    count: validated.length,
    created,
    updated,
    assetUpdated: hasAssetInfo ? assetUpdated : 0,
    assetTargetCount: hasAssetInfo ? targetAssetCodes.length : 0,
    moveCreated,
    records: validated.map(v => v.record)
  });
});

// Alias for rounds (회차관리) compatible with /api/rounds
api.get('/rounds', (_req: Request, res: Response) => {
  return res.json({ success: true, rounds: db.auditSessions, sessions: db.auditSessions });
});

api.post('/rounds', (req: Request, res: Response) => {
  const { round_name, name, start_date, startDate, end_date, endDate, targetDepartment, notes, status } = req.body;
  const sessionName = (round_name || name || '').trim();
  const sessionStart = (start_date || startDate || '').trim();

  if (!sessionName || !sessionStart) {
    return res.status(400).json({
      success: false,
      message: '회차명과 시작일은 필수 입력 항목입니다.'
    });
  }

  // 중복 회차명 검사
  const existing = db.auditSessions.find((s) => s.name.toLowerCase() === sessionName.toLowerCase());
  if (existing) {
    return res.status(400).json({
      success: false,
      message: `이미 동일한 이름의 [${sessionName}] 회차가 존재합니다.`
    });
  }

  const todayStr = koreaDate();
  const newSession: any = {
    id: req.body.id || `session-${Date.now()}`,
    name: sessionName,
    startDate: sessionStart,
    endDate: (end_date || endDate || sessionStart).trim(),
    targetDepartment: targetDepartment || '전체',
    status: status || 'active',
    notes: (notes || '').trim(),
    createdAt: new Date().toISOString()
  };

  db.auditSessions.push(newSession);
  saveDatabase();
  broadcastEvent('audits:updated', { auditSessions: db.auditSessions, auditRecords: db.auditRecords });

  return res.status(200).json({
    success: true,
    message: '회차 정보가 안전하게 저장되었습니다.',
    session: newSession,
    round: newSession
  });
});

// Dedicated /api/asset/inspect endpoint for mobile/desktop real-time inspection
api.post('/asset/inspect', async (req: Request, res: Response) => {
  const {
    asset_code,
    assetCode,
    round_id,
    roundId,
    verified_location,
    actualLocation,
    asset_condition,
    assetCondition,
    inspection_result,
    inspectionResult,
    memo
  } = req.body;

  const targetCode = String(asset_code || assetCode || '').trim();
  if (!targetCode) {
    return res.status(400).json({
      success: false,
      message: '자산 코드가 입력되지 않았습니다.'
    });
  }

  // 1. 기존 자산대장 및 자산코드 존재 여부 확인 (데이터 유실 방지)
  const assetIdx = db.assets.findIndex((a) => a.자산코드 === targetCode);
  if (assetIdx === -1) {
    return res.status(404).json({
      success: false,
      message: '존재하지 않는 자산 코드입니다. 기존 자산 데이터는 안전하게 보존되었습니다.'
    });
  }

  const existingAsset = db.assets[assetIdx];
  const inspectionDate = koreaDate();
  const nowIso = new Date().toISOString();

  const finalLocation = verified_location || actualLocation || existingAsset.자산위치;
  const finalCondition = asset_condition || assetCondition || existingAsset.자산상태;
  const finalResult = inspection_result || inspectionResult || '정상';
  const finalRoundId = round_id || roundId;
  const sessionObj = db.auditSessions.find((s) => s.id === finalRoundId);
  if (!sessionObj) return res.status(400).json({ success: false, message: '조사 회차를 선택하세요.' });
  const sessionName = sessionObj.name;

  // 2. 재물조사 결과 영구 저장 (기존 메타데이터 안전하게 유지)
  existingAsset.최근재물조사일 = inspectionDate;
  existingAsset.최근재물조사결과 = finalResult;
  if (finalLocation) {
    existingAsset.자산위치 = finalLocation;
    existingAsset.위치 = finalLocation;
  }
  if (finalCondition && finalCondition !== '조사완료') {
    existingAsset.자산상태 = finalCondition;
  }
  existingAsset.updatedAt = nowIso;

  // 3. 실사 기록 (AuditRecord) 생성 및 저장
  const auditRecId = `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const auditRecord = {
    id: auditRecId,
    assetCode: targetCode,
    sessionId: finalRoundId,
    sessionName,
    auditDate: inspectionDate,
    auditTimestamp: nowIso,
    result: finalResult,
    registeredLocation: existingAsset.자산위치,
    actualLocation: finalLocation,
    memo: memo || (finalResult === '위치불일치' ? `실제 위치(${finalLocation}) 확인` : '재물조사 완료'),
    isCompleted: true
  };

  db.auditRecords.push(auditRecord);

  // 4. 자산 수정 이력(AssetEditHistory)에도 자동 기록
  if (!db.assetHistories) db.assetHistories = [];
  const historyItem = {
    id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    assetCode: targetCode,
    assetName: existingAsset.자산명,
    category: existingAsset.자산분류,
    changeType: '재물조사',
    changes: [
      {
        fieldName: '최근재물조사결과',
        fieldLabel: '재물조사 판정',
        beforeValue: '미조사',
        afterValue: finalResult
      },
      {
        fieldName: '자산위치',
        fieldLabel: '확인 위치',
        beforeValue: existingAsset.자산위치,
        afterValue: finalLocation
      }
    ],
    reason: memo || `재물조사 판정 완료 (${finalResult})`,
    editor: '모바일 실사원',
    editedAt: nowIso,
    editedDate: inspectionDate
  };
  db.assetHistories.unshift(historyItem);

  // 5. 디스크 영구 저장
  saveDatabase();

  // 6. 모바일-PC 실시간 연동을 위한 이벤트 브로드캐스트 (SSE: asset_updated, assets:updated, audits:updated)
  broadcastEvent('asset_updated', {
    asset_code: targetCode,
    assetCode: targetCode,
    is_inspected: true,
    last_inspection_date: inspectionDate,
    round_id: finalRoundId,
    asset: existingAsset,
    record: auditRecord
  });
  broadcastEvent('assets:updated', { assets: db.assets });
  broadcastEvent('audits:updated', { auditSessions: db.auditSessions, auditRecords: db.auditRecords });
  broadcastEvent('history:updated', { histories: db.assetHistories });

  // 7. Google Sheets Real-Time Sync
  let googleSheetResult: any = null;
  try {
    googleSheetResult = await sendAuditToGoogleSheet({
      회차명: sessionName,
      자산코드: targetCode,
      조사일자: inspectionDate,
      조사결과: finalResult,
      전산등록위치: existingAsset.자산위치,
      실제확인위치: finalLocation,
      조사메모: memo || (finalResult === '위치불일치' ? `실제 위치(${finalLocation}) 확인` : '재물조사 완료'),
      조사완료여부: '완료'
    });
  } catch (gasErr: any) {
    console.error('Failed to sync mobile inspection to Google Sheets:', gasErr);
    googleSheetResult = { success: false, message: gasErr.message };
  }

  return res.status(200).json({
    success: true,
    message: '재물조사 결과가 성공적으로 영구 저장되었습니다.',
    data: {
      asset_code: targetCode,
      assetCode: targetCode,
      last_inspection_date: inspectionDate,
      asset: existingAsset,
      record: auditRecord,
      googleSheetSync: googleSheetResult
    }
  });
});

api.get('/move-records', (_req: Request, res: Response) => {
  return res.json({ success: true, records: db.moveRecords });
});

api.post('/move-records', async (req: Request, res: Response) => {
  const record = req.body;
  if (!record || !record.id) {
    return res.status(400).json({ success: false, message: '이동 기록이 필요합니다.' });
  }
  const asset = db.assets.find(a => a.자산코드 === record.assetCode);
  if (!asset) return res.status(404).json({ success: false, message: '등록된 비품을 찾지 못했습니다.' });
  asset.자산위치 = record.toLocation; asset.위치 = record.toLocation; asset.운영부서 = record.toDepartment;
  asset.updatedAt = new Date().toISOString();
  const idx = db.moveRecords.findIndex((m) => m.id === record.id);
  if (idx >= 0) db.moveRecords[idx] = record;
  else db.moveRecords.push(record);
  appendChangeHistory(req, record, asset, '이동', [{ fieldName: '자산위치', fieldLabel: '위치', beforeValue: record.fromLocation || '', afterValue: record.toLocation || '' }]);
  saveDatabase();
  broadcastEvent('history:updated', { histories: db.assetHistories });
  addSyncLog('이동', req.ip || 'Client', 'success', `비품 이동 기록 저장: [${record.assetCode}] ${record.fromLocation || ''} -> ${record.toLocation || ''}`);
  broadcastEvent('moves:updated', { records: db.moveRecords });
  broadcastEvent('assets:updated', { assets: db.assets });
  const googleSheetSync = await sendAssetToGoogleSheet('updateAsset', asset);
  return res.json({ success: true, record, googleSheetSync });
});

api.get('/disposal-records', (_req: Request, res: Response) => {
  return res.json({ success: true, records: db.disposalRecords });
});

api.post('/disposal-records', async (req: Request, res: Response) => {
  const record = req.body;
  if (!record || !record.id) {
    return res.status(400).json({ success: false, message: '폐기 기록이 필요합니다.' });
  }
  const asset = db.assets.find(a => a.자산코드 === record.assetCode);
  if (!asset) return res.status(404).json({ success: false, message: '등록된 비품을 찾지 못했습니다.' });
  asset.자산상태 = record.type === 'recovery' ? '사용중(정상)' : '폐기';
  asset.updatedAt = new Date().toISOString();
  const idx = db.disposalRecords.findIndex((d) => d.id === record.id);
  if (idx >= 0) db.disposalRecords[idx] = record;
  else db.disposalRecords.push(record);
  appendChangeHistory(req, record, asset, '폐기/복구', [{ fieldName: '자산상태', fieldLabel: '상태', beforeValue: record.previousStatus || '', afterValue: asset.자산상태 }]);
  saveDatabase();
  broadcastEvent('history:updated', { histories: db.assetHistories });
  addSyncLog('폐기', req.ip || 'Client', 'success', `비품 폐기 기록 저장: [${record.assetCode}] ${record.reason || ''}`);
  broadcastEvent('disposals:updated', { records: db.disposalRecords });
  broadcastEvent('assets:updated', { assets: db.assets });
  const googleSheetSync = await sendAssetToGoogleSheet('updateAsset', asset);
  return res.json({ success: true, record, googleSheetSync });
});

// Asset Edit History Endpoints
api.get('/asset-histories', (req: Request, res: Response) => {
  const { startDate, endDate, assetCode } = req.query;
  let histories = [...(db.assetHistories || [])];

  if (assetCode) {
    histories = histories.filter((h) => h.assetCode === String(assetCode));
  }
  if (startDate) {
    histories = histories.filter((h) => {
      const dateStr = h.editedDate || (h.editedAt ? h.editedAt.slice(0, 10) : '');
      return dateStr >= String(startDate);
    });
  }
  if (endDate) {
    histories = histories.filter((h) => {
      const dateStr = h.editedDate || (h.editedAt ? h.editedAt.slice(0, 10) : '');
      return dateStr <= String(endDate);
    });
  }

  // Sort newest first
  histories.sort((a, b) => (b.editedAt || '').localeCompare(a.editedAt || ''));

  return res.json({ success: true, histories });
});

api.post('/asset-histories', (req: Request, res: Response) => {
  const history = req.body;
  if (!history || !history.id) {
    return res.status(400).json({ success: false, message: '이력 데이터가 필요합니다.' });
  }
  if (!db.assetHistories) db.assetHistories = [];
  const idx = db.assetHistories.findIndex((h) => h.id === history.id);
  if (idx >= 0) db.assetHistories[idx] = history;
  else db.assetHistories.unshift(history);

  saveDatabase();
  broadcastEvent('history:updated', { histories: db.assetHistories });
  return res.json({ success: true, history });
});

api.post('/asset-histories/batch', (req: Request, res: Response) => {
  const { histories } = req.body;
  if (!Array.isArray(histories)) {
    return res.status(400).json({ success: false, message: '올바른 이력 목록 형식이 아닙니다.' });
  }
  if (!db.assetHistories) db.assetHistories = [];
  const map = new Map<string, any>();
  db.assetHistories.forEach((h) => map.set(h.id, h));
  histories.forEach((h) => map.set(h.id, h));

  db.assetHistories = Array.from(map.values()).sort((a, b) => (b.editedAt || '').localeCompare(a.editedAt || ''));
  saveDatabase();
  broadcastEvent('history:updated', { histories: db.assetHistories });
  return res.json({ success: true, count: histories.length });
});

// ==========================================
// 4. Central Database Management & Admin Hub
// ==========================================

// 4.1 Database Status Endpoint
api.post('/db/reset-business-data', requireAdmin, (req, res) => {
  const { resetId, expectedEpoch, confirmation } = req.body;
  if (confirmation !== '테스트 완료 후 전체 비품자료 초기화' || !/^[a-zA-Z0-9-]{1,100}$/.test(resetId || ''))
    return res.status(400).json({ success: false, message: '초기화 확인 문구가 필요합니다.' });
  if (db.lastResetId === resetId) return res.json({ success: true, dataEpoch: db.dataEpoch, message: '이미 완료된 초기화입니다.' });
  if (expectedEpoch !== (db.dataEpoch || 'legacy')) return res.status(409).json({ success: false, message: '자료 상태가 바뀌었습니다. 새로고침 후 확인하세요.' });
  db.assets = []; db.auditRecords = []; db.auditSessions = [];
  db.moveRecords = []; db.disposalRecords = []; db.assetHistories = [];
  db.mutations = {};
  db.dataEpoch = crypto.randomUUID(); db.lastResetId = resetId;
  db.isInitialized = true; db.sampleCleared = true;
  if (db.googleSheetConfig) { db.googleSheetConfig.totalSynced = 0; delete db.googleSheetConfig.lastSync; delete db.googleSheetConfig.lastSyncStatus; }
  saveDatabase();
  broadcastEvent('database:reset', { dataEpoch: db.dataEpoch });
  broadcastEvent('assets:updated', { assets: [] });
  broadcastEvent('audits:updated', { auditSessions: [], auditRecords: [] });
  broadcastEvent('moves:updated', { records: [] });
  broadcastEvent('disposals:updated', { records: [] });
  broadcastEvent('history:updated', { histories: [] });
  return res.json({ success: true, dataEpoch: db.dataEpoch, message: '비품·조사 회차·조사·이동·폐기·수정이력을 비웠습니다. 분류 설정과 관리자 계정은 유지했습니다.' });
});

api.get('/db/status', (_req: Request, res: Response) => {
  const backupDir = path.join(DATA_DIR, 'backups');
  let backupFiles: string[] = [];
  if (fs.existsSync(backupDir)) {
    try {
      backupFiles = fs.readdirSync(backupDir).filter((f) => f.endsWith('.json'));
    } catch (_) {}
  }

  const stat = fs.existsSync(DB_FILE) ? fs.statSync(DB_FILE) : null;
  const firebaseConfigFile = path.join(__dirname, 'firebase-applet-config.json');
  const hasFirebase = fs.existsSync(firebaseConfigFile);

  return res.json({
    success: true,
    dbInfo: {
      type: SHEETS_PRIMARY ? '구글 스프레드시트 영구 저장소' : '서버 파일 저장소 (운영 시 영구 저장소 연결 필요)',
      status: '정상 작동 (Connected)',
      engine: SHEETS_PRIMARY ? 'Google Sheets atomic batch + revision check' : 'Atomic JSON file storage',
      storageFile: SHEETS_PRIMARY ? 'Google Sheets (운영 시트)' : DB_FILE,
      storageSize: stat ? stat.size : 0,
      lastModified: stat ? stat.mtime.toISOString() : new Date().toISOString(),
      activeClients: sseClients.size,
      backupCount: backupFiles.length,
      firebaseConfigured: hasFirebase,
      firebaseConsoleUrl: 'https://console.firebase.google.com/',
      googleSheetsReady: true,
      googleSheetConfig: db.googleSheetConfig || {
        webAppUrl: DEFAULT_GAS_URL,
        sheetName: '재물조사결과표',
        enabled: Boolean(SHEET_URL),
        totalSynced: 0
      }
    },
    counts: {
      assets: (db.assets || []).length,
      auditRecords: (db.auditRecords || []).length,
      auditSessions: (db.auditSessions || []).length,
      moveRecords: (db.moveRecords || []).length,
      disposalRecords: (db.disposalRecords || []).length,
      assetHistories: (db.assetHistories || []).length,
      categories: (db.categories || []).length
    }
  });
});

// 4.2 Database Backups Listing
api.get('/db/backups', (_req: Request, res: Response) => {
  const backupDir = path.join(DATA_DIR, 'backups');
  if (!fs.existsSync(backupDir)) {
    return res.json({ success: true, backups: [] });
  }

  try {
    const files = fs.readdirSync(backupDir)
      .filter((f) => f.endsWith('.json'))
      .map((fileName) => {
        const fullPath = path.join(backupDir, fileName);
        const stat = fs.statSync(fullPath);
        return {
          fileName,
          sizeBytes: stat.size,
          sizeFormatted: (stat.size / 1024).toFixed(1) + ' KB',
          createdAt: stat.birthtime.toISOString() || stat.mtime.toISOString()
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return res.json({ success: true, backups: files });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: '백업 목록 조회 실패: ' + err.message });
  }
});

// 4.3 Create Manual Backup Now (Admin Only)
api.post('/db/backup-now', requireAdmin, (req: Request, res: Response) => {
  if (SHEETS_PRIMARY) return res.status(400).json({ success: false, message: '시트 저장 모드에서는 구글 시트의 사본 만들기로 백업하세요. 서버 임시 디스크에는 백업하지 않습니다.' });
  try {
    const backupDir = path.join(DATA_DIR, 'backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `manual_full_backup_${timestamp}.json`;
    const fullPath = path.join(backupDir, fileName);

    fs.writeFileSync(fullPath, JSON.stringify(db, null, 2), 'utf-8');
    const stat = fs.statSync(fullPath);

    addSyncLog('관리자백업', req.ip || 'Admin', 'success', `수동 전체 백업 생성 완료 (${fileName})`);

    return res.json({
      success: true,
      message: '전체 데이터베이스 수동 백업이 안전하게 생성되었습니다.',
      backup: {
        fileName,
        sizeBytes: stat.size,
        sizeFormatted: (stat.size / 1024).toFixed(1) + ' KB',
        createdAt: stat.birthtime.toISOString()
      }
    });
  } catch (err: any) {
    addSyncLog('관리자백업', req.ip || 'Admin', 'failure', `백업 생성 실패: ${err.message}`);
    return res.status(500).json({ success: false, message: '백업 실패: ' + err.message });
  }
});

// 4.4 Restore Database from Backup (Admin Only)
api.post('/db/restore', requireAdmin, (req: Request, res: Response) => {
  if (SHEETS_PRIMARY) return res.status(400).json({ success: false, message: '시트 저장 모드에서는 로컬 파일 복원을 사용하지 않습니다. 시트 사본과 연결 설정을 확인하세요.' });
  const { fileName } = req.body;
  if (!fileName || typeof fileName !== 'string') {
    return res.status(400).json({ success: false, message: '복원할 백업 파일명이 필요합니다.' });
  }

  // Prevent directory traversal
  const safeName = path.basename(fileName);
  const backupPath = path.join(DATA_DIR, 'backups', safeName);

  if (!fs.existsSync(backupPath)) {
    return res.status(404).json({ success: false, message: '해당 백업 파일을 찾을 수 없습니다.' });
  }

  try {
    const raw = fs.readFileSync(backupPath, 'utf-8');
    const parsed = JSON.parse(raw);

    if (!parsed || typeof parsed !== 'object') {
      return res.status(400).json({ success: false, message: '유효하지 않은 백업 데이터 형식입니다.' });
    }

    // Create safety snapshot before restoring
    const safetyFile = path.join(DATA_DIR, 'backups', `pre_restore_safety_${Date.now()}.json`);
    fs.writeFileSync(safetyFile, JSON.stringify(db, null, 2), 'utf-8');

    if (Array.isArray(parsed.assets)) {
      db.assets = parsed.assets;
      if (Array.isArray(parsed.auditSessions)) db.auditSessions = parsed.auditSessions;
      if (Array.isArray(parsed.auditRecords)) db.auditRecords = parsed.auditRecords;
      if (Array.isArray(parsed.moveRecords)) db.moveRecords = parsed.moveRecords;
      if (Array.isArray(parsed.disposalRecords)) db.disposalRecords = parsed.disposalRecords;
      if (Array.isArray(parsed.assetHistories)) db.assetHistories = parsed.assetHistories;
      if (Array.isArray(parsed.categories)) db.categories = parsed.categories;
    } else if (Array.isArray(parsed)) {
      db.assets = parsed;
    }

    saveDatabase();

    // Broadcast reload events to all connected clients
    broadcastEvent('assets:updated', { assets: db.assets });
    broadcastEvent('audits:updated', { auditSessions: db.auditSessions, auditRecords: db.auditRecords });
    broadcastEvent('moves:updated', { records: db.moveRecords });
    broadcastEvent('disposals:updated', { records: db.disposalRecords });
    broadcastEvent('history:updated', { histories: db.assetHistories });
    broadcastEvent('categories:updated', { categories: db.categories });

    addSyncLog('데이터복원', req.ip || 'Admin', 'success', `[${safeName}] 백업 데이터 복원 완료`);

    return res.json({
      success: true,
      message: `[${safeName}] 백업 데이터가 성공적으로 복원되었습니다. 모든 기기에 즉시 반영됩니다.`,
      counts: {
        assets: (db.assets || []).length,
        auditRecords: (db.auditRecords || []).length,
        auditSessions: (db.auditSessions || []).length
      }
    });
  } catch (err: any) {
    addSyncLog('데이터복원', req.ip || 'Admin', 'failure', `복원 실패: ${err.message}`);
    return res.status(500).json({ success: false, message: '복원 처리 중 오류: ' + err.message });
  }
});

// 4.5 Sync Logs
api.get('/db/sync-logs', (_req: Request, res: Response) => {
  return res.json({ success: true, logs: syncLogs });
});

api.post('/db/sync-logs', (req: Request, res: Response) => {
  const { type, device, status, detail } = req.body;
  addSyncLog(type || '동기화', device || 'Client', status || 'success', detail || '');
  return res.json({ success: true });
});

// 4.6 Comprehensive Multi-Sheet Excel Export of Entire Database
api.get('/db/export-all', (_req: Request, res: Response) => {
  try {
    const wb = XLSX.utils.book_new();

    // 1. Assets Sheet
    const assetsData = (db.assets || []).map((a, i) => ({
      연번: i + 1,
      자산코드: a.자산코드 || '',
      자산명: a.자산명 || '',
      자산분류: a.자산분류 || '',
      규격: a.규격 || '',
      취득일자: a.취득일자 || '',
      취득수량: a.취득수량 || 1,
      현재수량: a.현재수량 || 1,
      단위: a.단위 || '대',
      자산금액: a.자산금액 || 0,
      감가상각충당금: a.감가상각충당금 || 0,
      잔존가액: a.잔존가액 || 0,
      자산상태: a.자산상태 || '',
      자산위치: a.자산위치 || '',
      운영부서: a.운영부서 || '',
      용도: a.용도 || '',
      최근재물조사일: a.최근재물조사일 || '',
      최근재물조사결과: a.최근재물조사결과 || '미조사'
    }));
    const wsAssets = XLSX.utils.json_to_sheet(assetsData.length > 0 ? assetsData : [{ 자산코드: '등록된 비품 없음' }]);
    XLSX.utils.book_append_sheet(wb, wsAssets, '비품대장');

    // 2. Audit Records Sheet
    const auditsData = (db.auditRecords || []).map((r, i) => ({
      순번: i + 1,
      기록ID: r.id,
      자산코드: r.assetCode,
      조사회차명: r.sessionName || '',
      조사일자: r.auditDate || '',
      조사결과: r.result || '',
      대장위치: r.registeredLocation || '',
      실제확인위치: r.actualLocation || '',
      특이사항: r.memo || '',
      조사완료시각: r.auditTimestamp || ''
    }));
    const wsAudits = XLSX.utils.json_to_sheet(auditsData.length > 0 ? auditsData : [{ 자산코드: '기록 없음' }]);
    XLSX.utils.book_append_sheet(wb, wsAudits, '재물조사누적이력');

    // 3. Audit Sessions Sheet
    const sessionsData = (db.auditSessions || []).map((s, i) => ({
      순번: i + 1,
      회차ID: s.id,
      회차명: s.name,
      시작일자: s.startDate,
      종료일자: s.endDate,
      대상부서: s.targetDepartment || '전체',
      진행상태: s.status === 'active' ? '진행중' : '완료',
      비고: s.notes || ''
    }));
    const wsSessions = XLSX.utils.json_to_sheet(sessionsData.length > 0 ? sessionsData : [{ 회차명: '회차 없음' }]);
    XLSX.utils.book_append_sheet(wb, wsSessions, '조사회차관리');

    // 4. Move Records Sheet
    const movesData = (db.moveRecords || []).map((m, i) => ({
      순번: i + 1,
      이동ID: m.id,
      자산코드: m.assetCode,
      이동일자: m.moveDate,
      이전위치: m.fromLocation || '',
      변경위치: m.toLocation || '',
      이전부서: m.fromDepartment || '',
      변경부서: m.toDepartment || '',
      이동사유: m.reason || ''
    }));
    const wsMoves = XLSX.utils.json_to_sheet(movesData.length > 0 ? movesData : [{ 자산코드: '이동 이력 없음' }]);
    XLSX.utils.book_append_sheet(wb, wsMoves, '비품이동이력');

    // 5. Disposal Records Sheet
    const disposalsData = (db.disposalRecords || []).map((d, i) => ({
      순번: i + 1,
      폐기ID: d.id,
      자산코드: d.assetCode,
      자산명: d.assetName,
      폐기일자: d.disposalDate,
      폐기사유: d.reason,
      폐기수량: d.quantity,
      처분방법: d.disposalMethod || '폐기',
      매각금액: d.disposalAmount || 0,
      승인자: d.approvedBy || '관리자'
    }));
    const wsDisposals = XLSX.utils.json_to_sheet(disposalsData.length > 0 ? disposalsData : [{ 자산코드: '폐기 내역 없음' }]);
    XLSX.utils.book_append_sheet(wb, wsDisposals, '폐기비품목록');

    // 6. Histories Sheet
    const historiesData = (db.assetHistories || []).map((h, i) => ({
      순번: i + 1,
      이력ID: h.id,
      자산코드: h.assetCode,
      자산명: h.assetName || '',
      구분: h.changeType,
      변경사유: h.reason || '',
      수정자: h.editor || '관리자',
      수정일시: h.editedAt || ''
    }));
    const wsHistories = XLSX.utils.json_to_sheet(historiesData.length > 0 ? historiesData : [{ 자산코드: '변경 이력 없음' }]);
    XLSX.utils.book_append_sheet(wb, wsHistories, '변경수정이력');

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    const fileName = `반포종합사회복지관_전체데이터베이스_${koreaDate()}.xlsx`;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);
    return res.send(buffer);
  } catch (err: any) {
    return res.status(500).json({ success: false, message: '엑셀 생성 실패: ' + err.message });
  }
});

// Mount API router
api.use((_req, res) => res.status(404).json({ success: false, message: '지원하지 않는 API입니다.' }));
app.use('/api', api);
app.use('/api', (err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  if (!res.headersSent) res.status(500).json({ success: false, message: err.message || '서버 저장 오류' });
});

// Dev vs Prod Vite mounting
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.join(__dirname, 'dist');

  if (isProd && fs.existsSync(distDir)) {
    console.log('Serving production build from dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    console.log('Starting Vite development server in middleware mode');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, process.env.HOST || (process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1'), () => {
    console.log(`[사회복지관 비품·재물조사 관리 시스템] 서버 실행 중: http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
