export interface Asset {
  // Legacy 13 fields (Mandatory existing system schema)
  자산분류: string;
  자산코드: string; // Unique Primary Key
  자산명: string;
  취득일자: string; // YYYY-MM-DD
  취득수량: number;
  현재수량: number;
  자산금액: number;
  감가상각충당금: number;
  잔존가액: number;
  자산상태: string; // "사용중(정상)", "정상", "수리필요", "보관중", "폐기", "미확인", "분실" 등
  자산위치: string;
  운영부서: string;
  용도: string;

  // Additional 망이음(희망이음) 자산기본정보 및 상세정보 필드
  감가상각방법?: '정액법' | string;   // e.g. "정액법" (복지관 회계 정액법 고정)
  취득단가?: number;       // e.g. 1500000
  취득구분?: string;       // e.g. "구입", "기증", "관리전환", "자체제작"
  내용연수?: number;       // e.g. 5 (내용연수 년)
  상태변경일자?: string;   // YYYY-MM-DD
  취득사유?: string;       // e.g. "사업수행", "신규교체", "기능보강사업"
  사진?: string;           // 자산 이미지 URL 또는 DataURL

  // 망이음 자산품목 및 상세품목 코드 연동
  대분류품목?: string;     // e.g. "전자제품"
  대분류코드?: string;     // e.g. "FC01600000"
  상세품목?: string;       // e.g. "주방용품"
  상세품목코드?: string;   // e.g. "FC01600003" (문자열 보존)
  품목?: string;           // e.g. "전산기기", "사무용가구", "의료재활"
  단위?: string;           // e.g. "대", "개", "조", "세트"
  위치?: string;           // maps to 자산위치
  모델명?: string;         // e.g. "EB-L200F"
  모델번호?: string;       // e.g. "H991A"
  규격명?: string;         // e.g. "4500안시, Full HD"
  구매사업체명?: string;   // e.g. "(주)한국엡손비품몰"
  제조사업체명?: string;   // e.g. "Seiko Epson Corp."
  제조번호?: string;       // e.g. "SN-2024-88419"
  관리부서?: string;       // e.g. "총무행정팀" (운영부서와 구분 관리)
  운영담당자정?: string;   // 운영담당자(정) e.g. "김사회"
  운영담당자부?: string;   // 운영담당자(부) e.g. "이복지"
  소재지명?: string;       // 부동산/시설 e.g. "서울특별시 서초구 반포대로 123"
  토지번호?: string;       // 부동산 해당 시
  구조명?: string;         // 시설 해당 시 e.g. "철근콘크리트조"
  면적?: number | null;    // 시설/토지 해당 시 e.g. 45.5
  비고?: string;           // 비고 및 실사 특이사항
  등기일자?: string;       // 부동산/차량 해당 시 YYYY-MM-DD

  주차위치?: string;       // 차량/운송기구의 주차장 코드 연동 (PKLOT_CD)

  // Follow-up Actions & Flagging for Annual Audit
  followUpStatus?: 'none' | 'pending_repair' | 'pending_relocation' | 'pending_disposal' | 'pending_info_fix' | 'completed';
  followUpNotes?: string;
  isNewlyDiscovered?: boolean; // 실사 중 발견된 신규 비품

  // Internal Management Metadata
  최근재물조사일?: string | null; // YYYY-MM-DD
  최근재물조사결과?: AuditResultType | null;
  isSample?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface BulkAssetFields {
  운영부서?: string;
  관리부서?: string;
  운영담당자정?: string;
  운영담당자부?: string;
}

export type AuditResultType = '정상' | '위치불일치' | '수리필요' | '미확인' | '미조사';

export interface AuditSession {
  id: string;
  name: string; // e.g. "2026년 상반기 정기 재물조사"
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  targetDepartment?: string; // "전체" or specific dept
  targetCategory?: string; // "전체" or specific category
  status: 'active' | 'closed';
  notes?: string;
  createdAt: string;
}

export interface AuditRecord {
  id: string;
  assetCode: string;
  assetName?: string;
  sessionId: string;
  sessionName: string;
  auditDate: string; // YYYY-MM-DD (Asia/Seoul)
  auditTimestamp: string; // ISO
  result: AuditResultType;
  registeredLocation: string; // 당시 등록 위치
  actualLocation: string; // 실제 확인 위치
  memo: string;
  isCompleted: boolean;
  inspector?: string;
  editHistory?: Array<{
    editedAt: string;
    previousResult: AuditResultType;
    reason: string;
  }>;
}

export interface MoveRecord {
  id: string;
  assetCode: string;
  moveDate: string; // YYYY-MM-DD
  fromLocation: string;
  toLocation: string;
  fromDepartment: string;
  toDepartment: string;
  reason: string;
  remarks: string;
  createdAt: string;
}

export interface DisposalRecord {
  id: string;
  assetCode: string;
  assetName: string;
  disposalDate: string; // YYYY-MM-DD
  reason: string;
  remarks: string;
  type: 'disposal' | 'recovery';
  previousStatus: string;
  createdAt: string;
  quantity?: number;
  disposalMethod?: string;
  disposalAmount?: number;
  approvedBy?: string;
}

export interface AssetFieldChange {
  fieldName: string;
  fieldLabel: string;
  beforeValue: any;
  afterValue: any;
}

export type AssetChangeType = '수정' | '이동' | '폐기' | '복구' | '재물조사' | '신규등록';

export interface AssetEditHistory {
  id: string;
  assetCode: string;
  assetName: string;
  category?: string;
  changeType: AssetChangeType;
  changes: AssetFieldChange[];
  reason?: string;
  editor?: string;
  editedAt: string; // ISO 8601 string
  editedDate: string; // YYYY-MM-DD
}

// 1. Existing Legacy 13 Columns
export const LEGACY_13_COLUMNS = [
  '자산분류',
  '자산코드',
  '자산명',
  '취득일자',
  '취득수량',
  '현재수량',
  '자산금액',
  '감가상각충당금',
  '잔존가액',
  '자산상태',
  '자산위치',
  '운영부서',
  '용도'
] as const;

export type LegacyColumn = (typeof LEGACY_13_COLUMNS)[number];

// 2. Exact 30 Columns for 「고정자산일괄입력 양식」
export const FIXED_ASSET_30_COLUMNS = [
  '자산코드',
  '자산명',
  '자산분류',
  '취득일자',
  '감가상각방법',
  '취득단가',
  '취득수량',
  '취득구분',
  '내용연수',
  '취득사유',
  '품목',
  '용도',
  '단위',
  '위치',
  '모델명',
  '모델번호',
  '규격명',
  '구매사업체명',
  '제조사업체명',
  '제조번호',
  '관리부서',
  '운영부서',
  '운영담당자(정)',
  '운영담당자(부)',
  '소재지명',
  '토지번호',
  '구조명',
  '면적',
  '비고',
  '등기일자'
] as const;

export type FixedAsset30Column = (typeof FIXED_ASSET_30_COLUMNS)[number];

export const FIXED_ASSET_SHEET_NAME = '고정자산일괄입력 양식';

export interface FixedAssetValidationCheck {
  id: string;
  title: string;
  passed: boolean;
  details: string;
}

export interface FixedAssetExportValidationResult {
  isValid: boolean;
  fileName: string;
  sheetName: string;
  totalAssets: number;
  dataRowCount: number;
  columnCount: number;
  checks: FixedAssetValidationCheck[];
}

// 3. Admin & Classification Management Types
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
  createdAt?: string;
  updatedAt?: string;
}

export interface ManagedCategoryItem {
  id: string;
  type: CategoryItemType;
  masterCode?: string; // Links to AssetMasterCode.code (e.g. 'ASET_LC_CD')
  name: string;
  order: number;
  isActive: boolean;
  isSystem?: boolean;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUser {
  username: string;
  name: string;
  role: 'admin';
}

export interface AuthState {
  isAuthenticated: boolean;
  user: AdminUser | null;
  token: string | null;
}
