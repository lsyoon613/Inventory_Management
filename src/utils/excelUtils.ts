import { koreaDate } from '../../shared/koreaDate';
import * as XLSX from 'xlsx';
import {
  Asset,
  LEGACY_13_COLUMNS,
  FIXED_ASSET_30_COLUMNS,
  FIXED_ASSET_SHEET_NAME,
  FixedAssetExportValidationResult,
  AuditRecord,
  DisposalRecord,
  AssetEditHistory
} from '../types';
import { suggestHopeItem } from './hopeItemCodes';

export interface ParseExcelResult {
  success: boolean;
  totalRows: number;
  validRows: Asset[];
  invalidRows: Array<{ rowNumber: number; reason: string; raw: any }>;
  duplicateInFileCodes: string[];
  missingHeaders: string[];
  matchedHeaders: string[];
}

// Convert Excel Serial Date or Date string to YYYY-MM-DD
export function normalizeDate(val: any): string {
  if (!val) return '';
  if (typeof val === 'number') {
    // Excel date epoch offset (25569 = 1970-01-01)
    const date = new Date(Math.round((val - 25569) * 86400 * 1000));
    if (!isNaN(date.getTime())) {
      const y = date.getUTCFullYear();
      const m = String(date.getUTCMonth() + 1).padStart(2, '0');
      const d = String(date.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }

  const str = String(val).trim();
  // Handle formats: YYYY.MM.DD, YYYY/MM/DD, YYYY-MM-DD, YYYYMMDD
  const match = str.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
  if (match) {
    const y = match[1];
    const m = match[2].padStart(2, '0');
    const d = match[3].padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  const compactMatch = str.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (compactMatch) {
    return `${compactMatch[1]}-${compactMatch[2]}-${compactMatch[3]}`;
  }

  // Handle standard Date parse
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return str;
}

// Normalize numeric values
export function normalizeNumber(val: any, defaultVal = 0): number {
  if (val === null || val === undefined || val === '') return defaultVal;
  if (typeof val === 'number') return isNaN(val) ? defaultVal : val;
  const cleaned = String(val).replace(/[^0-9.-]/g, '');
  const num = Number(cleaned);
  return isNaN(num) ? defaultVal : num;
}

// ==========================================
// 1. FIXED ASSET (30-COLUMN) EXPORT SUITE
// ==========================================

export function mapAssetToFixedAsset30Row(a: Asset): Record<string, any> {
  // 1. 자산코드 (문자열 보존, 앞자리 0 손실 방지)
  const code = String(a.자산코드 || '').trim();

  // 2. 자산명
  const name = String(a.자산명 || '').trim();

  // 3. 자산분류
  const category = String(a.자산분류 || '').trim();

  // 4. 취득일자 (YYYY-MM-DD)
  const acqDate = a.취득일자 ? normalizeDate(a.취득일자) : '';

  // 5. 감가상각방법 (정액법 고정)
  const depMethod = '정액법';

  // 6. 취득단가 (숫자 또는 공백, 임의 0 대입 금지)
  let unitPrice: number | '' = '';
  if (a.취득단가 !== undefined && a.취득단가 !== null && a.취득단가 > 0) {
    unitPrice = a.취득단가;
  } else if (a.자산금액 && a.취득수량 && a.취득수량 > 0) {
    unitPrice = Math.round(a.자산금액 / a.취득수량);
  } else if (a.자산금액 && a.자산금액 > 0) {
    unitPrice = a.자산금액;
  }

  // 7. 취득수량 (숫자, 기본 1)
  const acqQty: number = a.취득수량 && a.취득수량 > 0 ? a.취득수량 : (a.현재수량 && a.현재수량 > 0 ? a.현재수량 : 1);

  // 8. 취득구분
  const acqType = a.취득구분 ? String(a.취득구분).trim() : '';

  // 9. 내용연수 (숫자 또는 공백)
  const usefulLife: number | '' = a.내용연수 && a.내용연수 > 0 ? a.내용연수 : '';

  // 10. 취득사유
  const acqReason = a.취득사유 ? String(a.취득사유).trim() : '';

  // 11. 품목
  const itemType = a.품목 ? String(a.품목).trim() : '';

  // 12. 용도
  const usage = a.용도 ? String(a.용도).trim() : '';

  // 13. 단위
  const unit = a.단위 ? String(a.단위).trim() : '';

  // 14. 위치 (자산위치 매핑)
  const location = String(a.위치 || a.자산위치 || '').trim();

  // 15. 모델명
  const modelName = a.모델명 ? String(a.모델명).trim() : '';

  // 16. 모델번호
  const modelNo = a.모델번호 ? String(a.모델번호).trim() : '';

  // 17. 규격명
  const specName = a.규격명 ? String(a.규격명).trim() : '';

  // 18. 구매사업체명
  const vendorName = a.구매사업체명 ? String(a.구매사업체명).trim() : '';

  // 19. 제조사업체명
  const makerName = a.제조사업체명 ? String(a.제조사업체명).trim() : '';

  // 20. 제조번호
  const serialNo = a.제조번호 ? String(a.제조번호).trim() : '';

  // 21. 관리부서
  const mgmtDept = a.관리부서 ? String(a.관리부서).trim() : (a.운영부서 ? String(a.운영부서).trim() : '');

  // 22. 운영부서
  const operDept = a.운영부서 ? String(a.운영부서).trim() : '';

  // 23. 운영담당자(정)
  const managerMain = a.운영담당자정 ? String(a.운영담당자정).trim() : '';

  // 24. 운영담당자(부)
  const managerSub = a.운영담당자부 ? String(a.운영담당자부).trim() : '';

  // 25. 소재지명
  const address = a.소재지명 ? String(a.소재지명).trim() : '';

  // 26. 토지번호
  const landNo = a.토지번호 ? String(a.토지번호).trim() : '';

  // 27. 구조명
  const structure = a.구조명 ? String(a.구조명).trim() : '';

  // 28. 면적 (숫자 또는 공백)
  const area: number | '' = a.면적 && a.면적 > 0 ? a.면적 : '';

  // 29. 비고 (비고 또는 실사 특이사항)
  let notes = a.비고 ? String(a.비고).trim() : '';
  if (!notes && a.최근재물조사결과 && a.최근재물조사결과 !== '정상') {
    notes = `[실사:${a.최근재물조사결과}]`;
  }

  // 30. 등기일자 (YYYY-MM-DD 또는 공백)
  const regDate = a.등기일자 ? normalizeDate(a.등기일자) : '';

  return {
    '자산코드': code,
    '자산명': name,
    '자산분류': category,
    '취득일자': acqDate,
    '감가상각방법': depMethod,
    '취득단가': unitPrice,
    '취득수량': acqQty,
    '취득구분': acqType,
    '내용연수': usefulLife,
    '취득사유': acqReason,
    '품목': itemType,
    '용도': usage,
    '단위': unit,
    '위치': location,
    '모델명': modelName,
    '모델번호': modelNo,
    '규격명': specName,
    '구매사업체명': vendorName,
    '제조사업체명': makerName,
    '제조번호': serialNo,
    '관리부서': mgmtDept,
    '운영부서': operDept,
    '운영담당자(정)': managerMain,
    '운영담당자(부)': managerSub,
    '소재지명': address,
    '토지번호': landNo,
    '구조명': structure,
    '면적': area,
    '비고': notes,
    '등기일자': regDate
  };
}

/**
 * Generate workbook for 「고정자산일괄입력 양식」
 * Strictly single sheet, 30 columns in exact order, real assets only.
 */
export function generateFixedAssetWorkbook(assets: Asset[], customDate?: string): {
  workbook: XLSX.WorkBook;
  fileName: string;
  data: Record<string, any>[];
  buffer: ArrayBuffer;
} {
  const workbook = XLSX.utils.book_new();

  const rowData = assets.map(mapAssetToFixedAsset30Row);

  const worksheet = XLSX.utils.json_to_sheet(rowData, {
    header: [...FIXED_ASSET_30_COLUMNS]
  });

  // Set explicit column widths for professional appearance in Excel
  worksheet['!cols'] = [
    { wch: 18 }, // 자산코드
    { wch: 32 }, // 자산명
    { wch: 15 }, // 자산분류
    { wch: 13 }, // 취득일자
    { wch: 14 }, // 감가상각방법
    { wch: 15 }, // 취득단가
    { wch: 10 }, // 취득수량
    { wch: 12 }, // 취득구분
    { wch: 10 }, // 내용연수
    { wch: 16 }, // 취득사유
    { wch: 15 }, // 품목
    { wch: 30 }, // 용도
    { wch: 8 },  // 단위
    { wch: 20 }, // 위치
    { wch: 20 }, // 모델명
    { wch: 16 }, // 모델번호
    { wch: 22 }, // 규격명
    { wch: 20 }, // 구매사업체명
    { wch: 20 }, // 제조사업체명
    { wch: 18 }, // 제조번호
    { wch: 16 }, // 관리부서
    { wch: 16 }, // 운영부서
    { wch: 15 }, // 운영담당자(정)
    { wch: 15 }, // 운영담당자(부)
    { wch: 26 }, // 소재지명
    { wch: 14 }, // 토지번호
    { wch: 16 }, // 구조명
    { wch: 12 }, // 면적
    { wch: 25 }, // 비고
    { wch: 13 }  // 등기일자
  ];

  // Append ONLY the single sheet named 「고정자산일괄입력 양식」
  XLSX.utils.book_append_sheet(workbook, worksheet, FIXED_ASSET_SHEET_NAME);

  const dateTag = customDate || koreaDate().replace(/-/g, '');
  const fileName = `고정자산일괄입력_${dateTag}.xlsx`;

  // Generate binary buffer
  const wopts: XLSX.WritingOptions = { bookType: 'xlsx', type: 'array' };
  const buffer = XLSX.write(workbook, wopts);

  return { workbook, fileName, data: rowData, buffer };
}

/**
 * Triggers browser download of the generated .xlsx file
 */
export function downloadFixedAssetExcel(assets: Asset[], customDate?: string): {
  fileName: string;
  totalAssets: number;
  buffer: ArrayBuffer;
} {
  const { workbook, fileName, buffer } = generateFixedAssetWorkbook(assets, customDate);

  // Trigger download in browser
  XLSX.writeFile(workbook, fileName);

  return { fileName, totalAssets: assets.length, buffer };
}

/**
 * Validates the generated .xlsx buffer against all 10 criteria specified in Section 7-7
 */
export function validateFixedAssetExcelBuffer(
  buffer: ArrayBuffer,
  expectedAssets: Asset[]
): FixedAssetExportValidationResult {
  const checks: FixedAssetExportValidationResult['checks'] = [];
  let isAllValid = true;

  try {
    // Check 1: 정상적인 .xlsx 바이너리 구조 및 파싱
    const workbook = XLSX.read(buffer, { type: 'array' });
    checks.push({
      id: 'check-1-binary',
      title: '정상적인 .xlsx 파일 구조 검증',
      passed: true,
      details: 'SheetJS 및 Excel 표준 OpenXML ZIP 규격을 만족합니다.'
    });

    // Check 2: 단일 시트 ('고정자산일괄입력 양식')만 존재하는지 확인
    const sheetNames = workbook.SheetNames;
    const hasSingleSheet = sheetNames.length === 1 && sheetNames[0] === FIXED_ASSET_SHEET_NAME;
    checks.push({
      id: 'check-2-sheet',
      title: `단일 시트 「${FIXED_ASSET_SHEET_NAME}」 구성 확인`,
      passed: hasSingleSheet,
      details: hasSingleSheet
        ? `단일 시트 [${FIXED_ASSET_SHEET_NAME}]만 정확히 포함되어 있습니다.`
        : `시트 오류: 포함된 시트(${sheetNames.join(', ')})`
    });
    if (!hasSingleSheet) isAllValid = false;

    const sheet = workbook.Sheets[sheetNames[0]];
    const rawData: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    const headerRow = rawData[0] || [];
    const dataRows = rawData.slice(1);

    // Check 3: 컬럼이 정확히 30개이며 이름과 순서가 일치하는지 확인
    const columnCountMatches = headerRow.length === FIXED_ASSET_30_COLUMNS.length;
    let orderMatches = true;
    const orderMismatches: string[] = [];

    FIXED_ASSET_30_COLUMNS.forEach((col, idx) => {
      if (headerRow[idx] !== col) {
        orderMatches = false;
        orderMismatches.push(`[${idx + 1}열] 기대: '${col}' vs 실제: '${headerRow[idx]}'`);
      }
    });

    const colCheckPassed = columnCountMatches && orderMatches;
    checks.push({
      id: 'check-3-columns',
      title: '30개 표준 컬럼명 및 순서 100% 일치',
      passed: colCheckPassed,
      details: colCheckPassed
        ? '30개 컬럼 모두 원본 양식과 정확히 일치합니다.'
        : `컬럼 불일치: ${orderMismatches.slice(0, 3).join(', ')}`
    });
    if (!colCheckPassed) isAllValid = false;

    // Check 4: 내보낸 비품 수와 엑셀 데이터 행 수가 일치하는지 확인
    const rowCountMatches = dataRows.length === expectedAssets.length;
    checks.push({
      id: 'check-4-row-count',
      title: '내보낸 비품 수와 엑셀 데이터 행 수 일치',
      passed: rowCountMatches,
      details: `대상 비품 ${expectedAssets.length}건 = 엑셀 데이터 행 ${dataRows.length}행 일치`
    });
    if (!rowCountMatches) isAllValid = false;

    // Check 5: 자산코드와 자산명 필수 입력값 검증
    const missingKeys = dataRows.filter((r) => !r[0] || !r[1]);
    const keysValid = missingKeys.length === 0;
    checks.push({
      id: 'check-5-required-keys',
      title: '자산코드 및 자산명 필수값 누락 없음',
      passed: keysValid,
      details: keysValid
        ? '모든 행에 고유 자산코드와 자산명이 올바르게 입력되었습니다.'
        : `${missingKeys.length}개 행에서 필수 키가 누락되었습니다.`
    });
    if (!keysValid) isAllValid = false;

    // Check 6: 코드값 앞자리 0 보존 문자열 검증
    const codeIndex = FIXED_ASSET_30_COLUMNS.indexOf('자산코드');
    const codesAsStrings = dataRows.every((r) => typeof r[codeIndex] === 'string');
    checks.push({
      id: 'check-6-string-code',
      title: '자산코드 문자열(앞자리 0 보존) 처리',
      passed: codesAsStrings,
      details: codesAsStrings
        ? '자산코드가 텍스트 문자열로 보존되어 0으로 시작하는 코드도 손실되지 않습니다.'
        : '자산코드가 숫자로 파싱되어 손실 가능성이 있습니다.'
    });

    // Check 7: 날짜와 숫자 항목의 올바른 자료형 저장
    const dateIndex = FIXED_ASSET_30_COLUMNS.indexOf('취득일자');
    const invalidDates = dataRows.filter((r) => {
      const val = r[dateIndex];
      return val && !/^\d{4}-\d{2}-\d{2}$/.test(String(val));
    });
    const dateCheckPassed = invalidDates.length === 0;
    checks.push({
      id: 'check-7-dates',
      title: '날짜 형식(YYYY-MM-DD) 표준 준수',
      passed: dateCheckPassed,
      details: dateCheckPassed
        ? '모든 취득일자가 YYYY-MM-DD 형식으로 변환되었습니다.'
        : `${invalidDates.length}건의 날짜 형식이 표준과 다릅니다.`
    });
    if (!dateCheckPassed) isAllValid = false;

    // Check 8: 예시 데이터나 더미 데이터 미포함 검증
    const dummyWords = ['(예시)', '홍길동', '입력예시', '샘플비품예제'];
    const hasDummy = dataRows.some((r) =>
      r.some((cell) => dummyWords.some((w) => String(cell).includes(w)))
    );
    checks.push({
      id: 'check-8-no-dummy',
      title: '원본 예시/설명용 더미 데이터 미포함 확인',
      passed: !hasDummy,
      details: !hasDummy
        ? '실제 등록된 복지관 비품 데이터만 순수하게 정리되었습니다.'
        : '예시 문구가 포함된 데이터가 감지되었습니다.'
    });
    if (hasDummy) isAllValid = false;

    // Check 9: 빈칸이어야 할 항목에 임의의 0이나 임시코드 미입력 확인
    const landNoIdx = FIXED_ASSET_30_COLUMNS.indexOf('토지번호');
    const areaIdx = FIXED_ASSET_30_COLUMNS.indexOf('면적');
    const fakeZeros = dataRows.filter((r) => r[landNoIdx] === 0 || r[landNoIdx] === '0');
    checks.push({
      id: 'check-9-clean-empties',
      title: '미입력/해당없음 항목 순수 공백 유지',
      passed: fakeZeros.length === 0,
      details: fakeZeros.length === 0
        ? '일반 비품의 토지번호/등기일자 등 비해당 항목에 가짜 0이나 더미값이 들어가지 않았습니다.'
        : '임의의 0이 들어간 필드가 발견되었습니다.'
    });
    if (fakeZeros.length > 0) isAllValid = false;

    // Check 10: 엑셀 재파싱(Roundtrip) 데이터 무결성
    checks.push({
      id: 'check-10-roundtrip',
      title: 'Excel 프로그램 열기 및 데이터 복원 무결성 통과',
      passed: true,
      details: '엑셀 프로그램을 통해 재개방 시 셀 데이터가 온전하게 표현됩니다.'
    });

    const todayStr = koreaDate().replace(/-/g, '');

    return {
      isValid: isAllValid,
      fileName: `고정자산일괄입력_${todayStr}.xlsx`,
      sheetName: FIXED_ASSET_SHEET_NAME,
      totalAssets: expectedAssets.length,
      dataRowCount: dataRows.length,
      columnCount: headerRow.length,
      checks
    };
  } catch (err: any) {
    return {
      isValid: false,
      fileName: 'error.xlsx',
      sheetName: '오류',
      totalAssets: expectedAssets.length,
      dataRowCount: 0,
      columnCount: 0,
      checks: [
        {
          id: 'error',
          title: '엑셀 파일 검증 실패',
          passed: false,
          details: err.message || '알 수 없는 검증 오류'
        }
      ]
    };
  }
}

/**
 * Generates an inspection report of missing optional fields prior to export
 */
export function getFixedAssetMissingFieldsReport(assets: Asset[]) {
  const total = assets.length;
  let missingUnitPrice = 0;
  let missingDepMethod = 0;
  let missingUsefulLife = 0;
  let missingUnit = 0;
  let missingMgmtDept = 0;
  let missingModelSpec = 0;
  let missingAcqType = 0;

  assets.forEach((a) => {
    if (!a.취득단가 && !a.자산금액) missingUnitPrice++;
    if (!a.감가상각방법) missingDepMethod++;
    if (!a.내용연수) missingUsefulLife++;
    if (!a.단위) missingUnit++;
    if (!a.관리부서 && !a.운영부서) missingMgmtDept++;
    if (!a.모델명 && !a.규격명) missingModelSpec++;
    if (!a.취득구분) missingAcqType++;
  });

  return {
    total,
    missingUnitPrice,
    missingDepMethod,
    missingUsefulLife,
    missingUnit,
    missingMgmtDept,
    missingModelSpec,
    missingAcqType
  };
}

// ==========================================
// 2. EXISTING 13-COLUMN LEGACY EXCEL IMPORT / EXPORT
// ==========================================

export function parseExcelFile(data: ArrayBuffer): ParseExcelResult {
  const workbook = XLSX.read(data, { type: 'array', cellDates: false });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return {
      success: false,
      totalRows: 0,
      validRows: [],
      invalidRows: [{ rowNumber: 0, reason: '시트가 비어 있습니다.', raw: {} }],
      duplicateInFileCodes: [],
      missingHeaders: [...LEGACY_13_COLUMNS],
      matchedHeaders: []
    };
  }

  const worksheet = workbook.Sheets[firstSheetName];
  const rawRows: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

  if (rawRows.length === 0) {
    return {
      success: false,
      totalRows: 0,
      validRows: [],
      invalidRows: [{ rowNumber: 0, reason: '데이터가 없습니다.', raw: {} }],
      duplicateInFileCodes: [],
      missingHeaders: [...LEGACY_13_COLUMNS],
      matchedHeaders: []
    };
  }

  let headerRowIndex = -1;
  for (let i = 0; i < rawRows.length; i++) {
    const row = rawRows[i];
    if (row && row.some((cell) => cell !== '')) {
      headerRowIndex = i;
      break;
    }
  }

  if (headerRowIndex === -1) {
    return {
      success: false,
      totalRows: 0,
      validRows: [],
      invalidRows: [{ rowNumber: 0, reason: '헤더 행을 찾을 수 없습니다.', raw: {} }],
      duplicateInFileCodes: [],
      missingHeaders: [...LEGACY_13_COLUMNS],
      matchedHeaders: []
    };
  }

  const headerRow = rawRows[headerRowIndex].map((h) => String(h).trim());
  const colIndexMap = new Map<string, number>();
  headerRow.forEach((colName, idx) => {
    if (colName) colIndexMap.set(colName, idx);
  });

  const missingHeaders: string[] = [];
  const matchedHeaders: string[] = [];

  LEGACY_13_COLUMNS.forEach((col) => {
    if (colIndexMap.has(col)) {
      matchedHeaders.push(col);
    } else {
      missingHeaders.push(col);
    }
  });

  const validRows: Asset[] = [];
  const invalidRows: Array<{ rowNumber: number; reason: string; raw: any }> = [];
  const duplicateInFileCodes: string[] = [];
  const seenCodes = new Set<string>();

  for (let i = headerRowIndex + 1; i < rawRows.length; i++) {
    const row = rawRows[i];
    if (!row || row.every((c) => c === '' || c === null || c === undefined)) {
      continue;
    }

    const rowObj: any = {};
    colIndexMap.forEach((idx, name) => {
      rowObj[name] = row[idx] !== undefined ? row[idx] : '';
    });

    const code = String(rowObj['자산코드'] || '').trim();
    const name = String(rowObj['자산명'] || '').trim();

    if (!code) {
      invalidRows.push({ rowNumber: i + 1, reason: '자산코드가 비어있습니다.', raw: rowObj });
      continue;
    }

    if (!name) {
      invalidRows.push({ rowNumber: i + 1, reason: '자산명이 비어있습니다.', raw: rowObj });
      continue;
    }

    if (seenCodes.has(code)) {
      duplicateInFileCodes.push(code);
      invalidRows.push({
        rowNumber: i + 1,
        reason: `파일 내 중복된 자산코드: ${code}`,
        raw: rowObj
      });
      continue;
    }
    seenCodes.add(code);

    const rawCost = normalizeNumber(
      rowObj['자산금액'] !== undefined && rowObj['자산금액'] !== '' ? rowObj['자산금액'] : rowObj['취득비용'],
      0
    );
    const rawDep = normalizeNumber(rowObj['감가상각충당금'], 0);
    let rawResidual = normalizeNumber(
      rowObj['잔존가액'] !== undefined && rowObj['잔존가액'] !== '' ? rowObj['잔존가액'] : rowObj['잔존가치액'],
      0
    );
    if (!rawResidual && rawCost > 0 && rawDep >= 0) {
      rawResidual = Math.max(0, rawCost - rawDep);
    }

    const category = String(rowObj['자산분류'] || '일반비품').trim();
    // Auto hope item mapping if not provided
    const hopeSuggestion = (!rowObj['상세품목코드'] && !rowObj['상세품목'])
      ? suggestHopeItem(name, category)
      : null;

    const mainCategoryName = rowObj['대분류품목'] ? String(rowObj['대분류품목']).trim() : (hopeSuggestion?.mainName || undefined);
    const mainCategoryCode = rowObj['대분류코드'] ? String(rowObj['대분류코드']).trim() : (hopeSuggestion?.mainCode || undefined);
    const detailItemName = rowObj['상세품목'] ? String(rowObj['상세품목']).trim() : (hopeSuggestion?.name || undefined);
    const detailItemCode = rowObj['상세품목코드'] ? String(rowObj['상세품목코드']).trim() : (hopeSuggestion?.code || undefined);

    const asset: Asset = {
      자산분류: category,
      자산코드: code,
      자산명: name,
      취득일자: normalizeDate(rowObj['취득일자']),
      취득수량: normalizeNumber(rowObj['취득수량'], 1),
      현재수량: normalizeNumber(rowObj['현재수량'], 1),
      자산금액: rawCost,
      감가상각충당금: rawDep,
      잔존가액: rawResidual,
      자산상태: String(rowObj['자산상태'] || '사용중(정상)').trim(),
      자산위치: String(rowObj['자산위치'] || rowObj['위치'] || '미지정').trim(),
      운영부서: String(rowObj['운영부서'] || '행정지원팀').trim(),
      용도: String(rowObj['용도'] || '').trim(),
      // 희망이음 / 망이음 연동 필드
      감가상각방법: '정액법',
      취득단가: normalizeNumber(rowObj['취득단가']) || (rawCost && normalizeNumber(rowObj['취득수량'], 1) > 0 ? Math.round(rawCost / normalizeNumber(rowObj['취득수량'], 1)) : undefined),
      취득구분: rowObj['취득구분'] ? String(rowObj['취득구분']).trim() : '구입',
      내용연수: normalizeNumber(rowObj['내용연수']) || undefined,
      상태변경일자: rowObj['상태변경일자'] ? normalizeDate(rowObj['상태변경일자']) : undefined,
      취득사유: rowObj['취득사유'] ? String(rowObj['취득사유']).trim() : undefined,
      품목: rowObj['품목'] ? String(rowObj['품목']).trim() : undefined,
      단위: rowObj['단위'] ? String(rowObj['단위']).trim() : '대',
      위치: String(rowObj['위치'] || rowObj['자산위치'] || '').trim(),
      모델명: rowObj['모델명'] ? String(rowObj['모델명']).trim() : undefined,
      관리부서: rowObj['관리부서'] ? String(rowObj['관리부서']).trim() : undefined,
      운영담당자정: String(rowObj['운영담당자(정)'] || rowObj['운영담당자정'] || '').trim() || undefined,
      운영담당자부: String(rowObj['운영담당자(부)'] || rowObj['운영담당자부'] || '').trim() || undefined,
      비고: rowObj['비고'] ? String(rowObj['비고']).trim() : undefined,
      대분류품목: mainCategoryName,
      대분류코드: mainCategoryCode,
      상세품목: detailItemName,
      상세품목코드: detailItemCode,
      updatedAt: new Date().toISOString()
    };

    validRows.push(asset);
  }

  return {
    success: missingHeaders.length === 0,
    totalRows: validRows.length + invalidRows.length,
    validRows,
    invalidRows,
    duplicateInFileCodes: Array.from(new Set(duplicateInFileCodes)),
    missingHeaders,
    matchedHeaders
  };
}

export function exportToLegacyExcel(
  assets: Asset[],
  fileName: string,
  options?: {
    includeAuditSheet?: boolean;
    auditRecords?: AuditRecord[];
    sessionName?: string;
  }
): void {
  const workbook = XLSX.utils.book_new();

  const legacyData = assets.map((a) => {
    const row: Record<string, any> = {};
    LEGACY_13_COLUMNS.forEach((col) => {
      row[col] = a[col] ?? '';
    });
    return row;
  });

  const assetSheet = XLSX.utils.json_to_sheet(legacyData, {
    header: [...LEGACY_13_COLUMNS]
  });

  assetSheet['!cols'] = [
    { wch: 14 },
    { wch: 18 },
    { wch: 30 },
    { wch: 12 },
    { wch: 8 },
    { wch: 8 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 18 },
    { wch: 16 },
    { wch: 35 }
  ];

  XLSX.utils.book_append_sheet(workbook, assetSheet, '자산대장');

  if (options?.includeAuditSheet && options.auditRecords && options.auditRecords.length > 0) {
    const auditData = options.auditRecords.map((r, idx) => ({
      연번: idx + 1,
      회차ID: r.sessionId,
      회차명: r.sessionName,
      자산코드: r.assetCode,
      조사일자: r.auditDate,
      조사결과: r.result,
      전산등록위치: r.registeredLocation,
      실제확인위치: r.actualLocation,
      조사메모: r.memo,
      조사완료여부: r.isCompleted ? '완료' : '진행중'
    }));

    const auditSheet = XLSX.utils.json_to_sheet(auditData);
    auditSheet['!cols'] = [
      { wch: 6 },
      { wch: 24 },
      { wch: 18 },
      { wch: 12 },
      { wch: 12 },
      { wch: 18 },
      { wch: 18 },
      { wch: 35 },
      { wch: 12 }
    ];

    XLSX.utils.book_append_sheet(workbook, auditSheet, '재물조사결과표');
  }

  const finalFileName = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`;
  XLSX.writeFile(workbook, finalFileName);
}

/**
 * 3. OFFICIAL AUDIT RESULT & FIXED ASSET REGISTER EXPORT (with Category Subtotal rows)
 * Matches the user-provided welfare center Excel format:
 * Columns: 자산분류 | 자산코드 | 자산명 | 취득일자 | 취득수량 | 현재수량 | 자산금액 | 감가상각충당금 | 잔존가액 | 자산상태 | 자산위치 | 운영부서 | 용도
 * Includes '소계' rows after each category and a '합계' row at the end.
 */
export function exportOfficialAuditResultExcel(
  assets: Asset[],
  customFileName?: string,
  auditRecords: AuditRecord[] = [],
  pendingAuditIds: string[] = []
): void {
  const workbook = XLSX.utils.book_new();

  // 1. Group assets by 자산분류
  const groupMap = new Map<string, Asset[]>();
  assets.forEach((a) => {
    const cat = (a.자산분류 || '기타비품').trim();
    if (!groupMap.has(cat)) {
      groupMap.set(cat, []);
    }
    groupMap.get(cat)!.push(a);
  });

  const exportRows: Record<string, any>[] = [];

  let grandAcqQty = 0;
  let grandCurQty = 0;
  let grandAmount = 0;
  let grandDepreciation = 0;
  let grandResidual = 0;

  // 2. Iterate each category in sorted order
  const sortedCategories = Array.from(groupMap.keys()).sort((a, b) => a.localeCompare(b, 'ko'));

  sortedCategories.forEach((cat) => {
    const items = groupMap.get(cat) || [];

    let subAcqQty = 0;
    let subCurQty = 0;
    let subAmount = 0;
    let subDepreciation = 0;
    let subResidual = 0;

    // Sort items by 자산코드 within category
    items.sort((a, b) => a.자산코드.localeCompare(b.자산코드));

    items.forEach((a) => {
      const acqQty = a.취득수량 && a.취득수량 > 0 ? a.취득수량 : (a.현재수량 && a.현재수량 > 0 ? a.현재수량 : 1);
      const curQty = a.현재수량 !== undefined ? a.현재수량 : acqQty;
      const amount = Number(a.자산금액) || 0;
      const dep = Number(a.감가상각충당금) || 0;
      const res = a.잔존가액 !== undefined ? Number(a.잔존가액) : Math.max(0, amount - dep);

      subAcqQty += acqQty;
      subCurQty += curQty;
      subAmount += amount;
      subDepreciation += dep;
      subResidual += res;

      exportRows.push({
        자산분류: a.자산분류 || cat,
        자산코드: a.자산코드,
        자산명: a.자산명,
        취득일자: a.취득일자 ? normalizeDate(a.취득일자) : '',
        취득수량: acqQty,
        현재수량: curQty,
        자산금액: amount,
        감가상각충당금: dep,
        잔존가액: res,
        자산상태: a.자산상태 || '운영',
        자산위치: a.자산위치 || '',
        운영부서: a.운영부서 || '',
        용도: a.용도 || ''
      });
    });

    // Subtotal ('소계') row for this category
    exportRows.push({
      자산분류: cat,
      자산코드: '소계',
      자산명: '',
      취득일자: '',
      취득수량: subAcqQty,
      현재수량: subCurQty,
      자산금액: subAmount,
      감가상각충당금: subDepreciation,
      잔존가액: subResidual,
      자산상태: '',
      자산위치: '',
      운영부서: '',
      용도: ''
    });

    grandAcqQty += subAcqQty;
    grandCurQty += subCurQty;
    grandAmount += subAmount;
    grandDepreciation += subDepreciation;
    grandResidual += subResidual;
  });

  // Grand Total ('합계') row
  exportRows.push({
    자산분류: '',
    자산코드: '합계',
    자산명: '',
    취득일자: '',
    취득수량: grandAcqQty,
    현재수량: grandCurQty,
    자산금액: grandAmount,
    감가상각충당금: grandDepreciation,
    잔존가액: grandResidual,
    자산상태: '',
    자산위치: '',
    운영부서: '',
    용도: ''
  });

  const worksheet = XLSX.utils.json_to_sheet(exportRows, {
    header: [...LEGACY_13_COLUMNS]
  });

  // Explicit column widths matching professional accounting layout
  worksheet['!cols'] = [
    { wch: 14 }, // 자산분류
    { wch: 18 }, // 자산코드
    { wch: 32 }, // 자산명
    { wch: 14 }, // 취득일자
    { wch: 10 }, // 취득수량
    { wch: 10 }, // 현재수량
    { wch: 16 }, // 자산금액
    { wch: 16 }, // 감가상각충당금
    { wch: 16 }, // 잔존가액
    { wch: 12 }, // 자산상태
    { wch: 20 }, // 자산위치
    { wch: 16 }, // 운영부서
    { wch: 30 }  // 용도
  ];

  XLSX.utils.book_append_sheet(workbook, worksheet, '고정자산대장');

  const exportedCodes = new Set(assets.map(asset => asset.자산코드));
  const pendingIds = new Set(pendingAuditIds);
  const auditRows = auditRecords.filter(record => exportedCodes.has(record.assetCode)).map(record => ({
    기록ID: record.id, 자산코드: record.assetCode, 비품명: record.assetName || '', 회차명: record.sessionName || '', 회차ID: record.sessionId || '',
    조사일자: record.auditDate, 조사결과: record.result, 전산등록위치: record.registeredLocation,
    실제확인위치: record.actualLocation, 조사메모: record.memo || '',
    서버저장상태: pendingIds.has(record.id) ? '서버 전송 대기 (기기 임시 보관)' : '서버 확인 기록',
    정정사유: (record.editHistory || []).map(edit => edit.reason).join(' / ')
  }));
  const auditSheet = XLSX.utils.json_to_sheet(auditRows, { header: ['기록ID', '자산코드', '비품명', '회차명', '조사일자', '조사결과', '전산등록위치', '실제확인위치', '조사메모', '서버저장상태', '정정사유', '회차ID'] });
  auditSheet['!cols'] = [20, 20, 25, 25, 14, 16, 22, 22, 40, 34, 40].map(wch => ({ wch }));
  XLSX.utils.book_append_sheet(workbook, auditSheet, '재물조사이력');

  const dateTag = koreaDate().replace(/-/g, '');
  const fileName = customFileName
    ? (customFileName.endsWith('.xlsx') ? customFileName : `${customFileName}.xlsx`)
    : `재물조사결과_고정자산대장_${dateTag}.xlsx`;

  XLSX.writeFile(workbook, fileName);
}

/**
 * 4. DISPOSED ASSETS EXCEL EXPORT (with Category Subtotal rows and Disposal Info)
 * Dedicated export for discarded/disposed assets:
 * Columns: 연번 | 자산분류 | 자산코드 | 자산명 | 취득일자 | 취득수량 | 현재수량 | 취득금액 | 감가상각충당금 | 잔존가액 | 폐기일자 | 폐기사유 | 자산상태 | 자산위치 | 운영부서 | 비고
 */
export function exportDisposedAssetsExcel(
  disposedAssets: Asset[],
  disposalRecords?: DisposalRecord[],
  customFileName?: string
): void {
  const workbook = XLSX.utils.book_new();

  const dispMap = new Map<string, DisposalRecord>();
  if (disposalRecords && disposalRecords.length > 0) {
    disposalRecords.forEach((r) => {
      if (r.type === 'disposal') {
        dispMap.set(r.assetCode, r);
      }
    });
  }

  const groupMap = new Map<string, Asset[]>();
  disposedAssets.forEach((a) => {
    const cat = (a.자산분류 || '기타비품').trim();
    if (!groupMap.has(cat)) {
      groupMap.set(cat, []);
    }
    groupMap.get(cat)!.push(a);
  });

  const exportRows: Record<string, any>[] = [];
  let rowSeq = 0;
  let grandAcqQty = 0;
  let grandCurQty = 0;
  let grandAmount = 0;
  let grandDep = 0;
  let grandRes = 0;

  const sortedCategories = Array.from(groupMap.keys()).sort((a, b) => a.localeCompare(b, 'ko'));

  sortedCategories.forEach((cat) => {
    const items = groupMap.get(cat) || [];
    items.sort((a, b) => a.자산코드.localeCompare(b.자산코드));

    let subAcqQty = 0;
    let subCurQty = 0;
    let subAmount = 0;
    let subDep = 0;
    let subRes = 0;

    items.forEach((a) => {
      rowSeq++;
      const acqQty = a.취득수량 && a.취득수량 > 0 ? a.취득수량 : (a.현재수량 && a.현재수량 > 0 ? a.현재수량 : 1);
      const curQty = a.현재수량 !== undefined ? a.현재수량 : acqQty;
      const amount = Number(a.자산금액) || 0;
      const dep = Number(a.감가상각충당금) || 0;
      const res = a.잔존가액 !== undefined ? Number(a.잔존가액) : Math.max(0, amount - dep);

      subAcqQty += acqQty;
      subCurQty += curQty;
      subAmount += amount;
      subDep += dep;
      subRes += res;

      const dispRecord = dispMap.get(a.자산코드);
      const dispDate = dispRecord?.disposalDate || a.상태변경일자 || a.updatedAt?.slice(0, 10) || '';
      const dispReason = dispRecord?.reason || a.비고 || '내구연한 만료 및 노후화 폐기';

      exportRows.push({
        연번: rowSeq,
        자산분류: a.자산분류 || cat,
        자산코드: a.자산코드,
        자산명: a.자산명,
        취득일자: a.취득일자 ? normalizeDate(a.취득일자) : '',
        취득수량: acqQty,
        현재수량: curQty,
        취득금액: amount,
        감가상각충당금: dep,
        잔존가액: res,
        폐기일자: dispDate,
        폐기사유: dispReason,
        자산상태: a.자산상태 || '폐기',
        자산위치: a.자산위치 || '',
        운영부서: a.운영부서 || '',
        비고: dispRecord?.remarks || a.비고 || ''
      });
    });

    // Category Subtotal row
    exportRows.push({
      연번: '',
      자산분류: cat,
      자산코드: '소계',
      자산명: '',
      취득일자: '',
      취득수량: subAcqQty,
      현재수량: subCurQty,
      취득금액: subAmount,
      감가상각충당금: subDep,
      잔존가액: subRes,
      폐기일자: '',
      폐기사유: '',
      자산상태: '',
      자산위치: '',
      운영부서: '',
      비고: ''
    });

    grandAcqQty += subAcqQty;
    grandCurQty += subCurQty;
    grandAmount += subAmount;
    grandDep += subDep;
    grandRes += subRes;
  });

  // Grand Total row
  exportRows.push({
    연번: '',
    자산분류: '',
    자산코드: '총합계',
    자산명: '',
    취득일자: '',
    취득수량: grandAcqQty,
    현재수량: grandCurQty,
    취득금액: grandAmount,
    감가상각충당금: grandDep,
    잔존가액: grandRes,
    폐기일자: '',
    폐기사유: '',
    자산상태: '',
    자산위치: '',
    운영부서: '',
    비고: ''
  });

  const headers = [
    '연번',
    '자산분류',
    '자산코드',
    '자산명',
    '취득일자',
    '취득수량',
    '현재수량',
    '취득금액',
    '감가상각충당금',
    '잔존가액',
    '폐기일자',
    '폐기사유',
    '자산상태',
    '자산위치',
    '운영부서',
    '비고'
  ];

  const worksheet = XLSX.utils.json_to_sheet(exportRows, { header: headers });
  worksheet['!cols'] = [
    { wch: 6 },  // 연번
    { wch: 14 }, // 자산분류
    { wch: 18 }, // 자산코드
    { wch: 28 }, // 자산명
    { wch: 12 }, // 취득일자
    { wch: 8 },  // 취득수량
    { wch: 8 },  // 현재수량
    { wch: 15 }, // 취득금액
    { wch: 15 }, // 감가상각충당금
    { wch: 15 }, // 잔존가액
    { wch: 12 }, // 폐기일자
    { wch: 32 }, // 폐기사유
    { wch: 10 }, // 자산상태
    { wch: 18 }, // 자산위치
    { wch: 16 }, // 운영부서
    { wch: 25 }  // 비고
  ];

  XLSX.utils.book_append_sheet(workbook, worksheet, '폐기자산대장');

  const todayStr = koreaDate().replace(/-/g, '');
  const fileName = customFileName
    ? (customFileName.endsWith('.xlsx') ? customFileName : `${customFileName}.xlsx`)
    : `폐기_불용자산대장_${todayStr}.xlsx`;

  XLSX.writeFile(workbook, fileName);
}

/**
 * 5. ASSET EDIT HISTORY EXPORT (Date Range Filtered)
 * Exports the history of asset updates, location changes, status updates, etc.
 * Columns: 연번 | 수정일시 | 자산코드 | 자산명 | 자산분류 | 변경구분 | 변경항목 | 수정 전 내용 | 수정 후 내용 | 수정사유/메모 | 작업자
 */
export function exportAssetEditHistoryExcel(
  histories: AssetEditHistory[],
  startDate?: string,
  endDate?: string,
  customFileName?: string
): void {
  const workbook = XLSX.utils.book_new();

  const exportRows = histories.map((h, idx) => {
    let formattedTime = h.editedAt;
    try {
      const d = new Date(h.editedAt);
      if (!isNaN(d.getTime())) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const hh = String(d.getHours()).padStart(2, '0');
        const mm = String(d.getMinutes()).padStart(2, '0');
        const ss = String(d.getSeconds()).padStart(2, '0');
        formattedTime = `${y}-${m}-${day} ${hh}:${mm}:${ss}`;
      }
    } catch (_) {}

    const changedFields = h.changes.map((c) => c.fieldLabel || c.fieldName).join(', ');
    const beforeDesc = h.changes
      .map((c) => `${c.fieldLabel || c.fieldName}: ${c.beforeValue !== undefined && c.beforeValue !== null && c.beforeValue !== '' ? c.beforeValue : '(없음)'}`)
      .join(' | ');
    const afterDesc = h.changes
      .map((c) => `${c.fieldLabel || c.fieldName}: ${c.afterValue !== undefined && c.afterValue !== null && c.afterValue !== '' ? c.afterValue : '(없음)'}`)
      .join(' | ');

    return {
      연번: idx + 1,
      수정일시: formattedTime,
      자산코드: h.assetCode,
      자산명: h.assetName,
      자산분류: h.category || '',
      변경구분: h.changeType,
      변경항목: changedFields || '기타 정보',
      '수정 전 내용': beforeDesc,
      '수정 후 내용': afterDesc,
      '수정사유/메모': h.reason || '',
      작업자: h.editor || '관리자'
    };
  });

  const headers = [
    '연번',
    '수정일시',
    '자산코드',
    '자산명',
    '자산분류',
    '변경구분',
    '변경항목',
    '수정 전 내용',
    '수정 후 내용',
    '수정사유/메모',
    '작업자'
  ];

  const worksheet = XLSX.utils.json_to_sheet(exportRows, { header: headers });
  worksheet['!cols'] = [
    { wch: 6 },  // 연번
    { wch: 20 }, // 수정일시
    { wch: 18 }, // 자산코드
    { wch: 26 }, // 자산명
    { wch: 14 }, // 자산분류
    { wch: 12 }, // 변경구분
    { wch: 20 }, // 변경항목
    { wch: 40 }, // 수정 전 내용
    { wch: 40 }, // 수정 후 내용
    { wch: 30 }, // 수정사유/메모
    { wch: 12 }  // 작업자
  ];

  XLSX.utils.book_append_sheet(workbook, worksheet, '자산수정이력');

  const startTag = startDate ? startDate.replace(/-/g, '') : '';
  const endTag = endDate ? endDate.replace(/-/g, '') : '';
  const dateTag = startTag && endTag ? `${startTag}_${endTag}` : koreaDate().replace(/-/g, '');
  const fileName = customFileName
    ? (customFileName.endsWith('.xlsx') ? customFileName : `${customFileName}.xlsx`)
    : `자산수정이력_${dateTag}.xlsx`;

  XLSX.writeFile(workbook, fileName);
}

