import { koreaDate } from '../../shared/koreaDate';
/**
 * 사회복지시설 회계규칙 및 희망이음 기준
 * 정액법(Straight-Line Method) 감가상각 및 잔존가치액 자동 계산 유틸리티
 */

export interface DepreciationCalculationInput {
  cost: number;              // 취득원가 (자산금액 / 취득비용)
  usefulYears: number;       // 내용연수 (년) - 통상 5년 등
  acquiredDate: string;      // 취득일자 (YYYY-MM-DD)
  targetDate?: string;       // 감가상각 기준일자 (기본: 오늘 날짜)
  keepMemoValue?: boolean;   // 비망가액 1,000원 보존 여부 (기본: false, 0원 완전상각)
}

export interface DepreciationCalculationResult {
  isValid: boolean;
  errorMessage?: string;
  cost: number;
  usefulYears: number;
  acquiredDate: string;
  targetDate: string;
  totalMonths: number;
  elapsedMonths: number;
  monthlyDepreciation: number;
  calculatedAccumulatedDepreciation: number; // 계산된 감가상각충당금
  calculatedBookValue: number;              // 계산된 잔존가치액 (취득원가 - 감가상각충당금)
  isFullyDepreciated: boolean;              // 상각 완료 여부
}

export interface DepreciationComparison {
  hasDifference: boolean;
  differenceAccumulated: number;
  differenceBookValue: number;
  explanation: string;
}

/**
 * 정액법 기준 잔존가치액 및 감가상각충당금 자동 계산
 * 
 * 공식:
 * 1. 총 상각월수 = 내용연수 * 12
 * 2. 경과월수 = 취득일자부터 기준일까지의 월수 (미래일자면 0)
 * 3. 월상각비 = 취득원가 / 총 상각월수
 * 4. 누적 감가상각충당금 = Math.min(취득원가, Math.floor(월상각비 * 경과월수))
 * 5. 잔존가치액 = Math.max(0, 취득원가 - 감가상각충당금)
 */
export function calculateStraightLineDepreciation(
  input: DepreciationCalculationInput
): DepreciationCalculationResult {
  const { cost, usefulYears, acquiredDate, targetDate = koreaDate(), keepMemoValue = false } = input;

  // 1. 유효성 검증
  if (!cost || cost <= 0) {
    return {
      isValid: false,
      errorMessage: '취득원가(자산금액)가 0 이하이거나 입력되지 않았습니다.',
      cost: 0,
      usefulYears: usefulYears || 5,
      acquiredDate: acquiredDate || '',
      targetDate,
      totalMonths: 0,
      elapsedMonths: 0,
      monthlyDepreciation: 0,
      calculatedAccumulatedDepreciation: 0,
      calculatedBookValue: 0,
      isFullyDepreciated: false
    };
  }

  if (!usefulYears || usefulYears <= 0) {
    return {
      isValid: false,
      errorMessage: '내용연수는 1년 이상이어야 합니다.',
      cost,
      usefulYears: 0,
      acquiredDate: acquiredDate || '',
      targetDate,
      totalMonths: 0,
      elapsedMonths: 0,
      monthlyDepreciation: 0,
      calculatedAccumulatedDepreciation: 0,
      calculatedBookValue: cost,
      isFullyDepreciated: false
    };
  }

  if (!acquiredDate || !/^\d{4}-\d{2}-\d{2}$/.test(acquiredDate)) {
    return {
      isValid: false,
      errorMessage: '올바른 취득일자(YYYY-MM-DD)가 필요합니다.',
      cost,
      usefulYears,
      acquiredDate: acquiredDate || '',
      targetDate,
      totalMonths: usefulYears * 12,
      elapsedMonths: 0,
      monthlyDepreciation: 0,
      calculatedAccumulatedDepreciation: 0,
      calculatedBookValue: cost,
      isFullyDepreciated: false
    };
  }

  const [acqY, acqM, acqD] = acquiredDate.split('-').map(Number);
  const [tarY, tarM, tarD] = targetDate.split('-').map(Number);

  // 경과월수 계산
  let elapsedMonths = (tarY - acqY) * 12 + (tarM - acqM);
  if (tarD < acqD) {
    // 해당 월의 날짜 미도달 시 월수 차감 고려 (정밀 월할 상각)
    elapsedMonths = Math.max(0, elapsedMonths - 1);
  }

  // 미래 취득일자 예외 방지
  if (elapsedMonths < 0) {
    elapsedMonths = 0;
  }

  const totalMonths = usefulYears * 12;
  const monthlyDepreciation = Math.floor(cost / totalMonths);

  // 상각 한도 (비망가액 1000원 보존 시 취득원가 - 1,000원)
  const maxDepreciable = keepMemoValue && cost > 1000 ? cost - 1000 : cost;

  let calculatedAccumulatedDepreciation = Math.floor(monthlyDepreciation * elapsedMonths);
  if (calculatedAccumulatedDepreciation >= maxDepreciable) {
    calculatedAccumulatedDepreciation = maxDepreciable;
  }
  if (calculatedAccumulatedDepreciation < 0) {
    calculatedAccumulatedDepreciation = 0;
  }

  // 잔존가치액 = 취득원가 - 감가상각충당금 (절대 음수 방지)
  const calculatedBookValue = Math.max(0, cost - calculatedAccumulatedDepreciation);
  const isFullyDepreciated = calculatedAccumulatedDepreciation >= maxDepreciable;

  return {
    isValid: true,
    cost,
    usefulYears,
    acquiredDate,
    targetDate,
    totalMonths,
    elapsedMonths,
    monthlyDepreciation,
    calculatedAccumulatedDepreciation,
    calculatedBookValue,
    isFullyDepreciated
  };
}

/**
 * 기존 입력된 감가상각충당금/잔존가액과 정액법 자동 계산값 비교
 */
export function compareDepreciation(
  cost: number,
  currentDepreciation: number,
  currentBookValue: number,
  calcResult: DepreciationCalculationResult
): DepreciationComparison {
  if (!calcResult.isValid) {
    return {
      hasDifference: false,
      differenceAccumulated: 0,
      differenceBookValue: 0,
      explanation: '계산 조건 미충족 (기존 값 유지)'
    };
  }

  const diffDep = calcResult.calculatedAccumulatedDepreciation - (currentDepreciation || 0);
  const diffBook = calcResult.calculatedBookValue - (currentBookValue || 0);
  const hasDiff = Math.abs(diffDep) > 1 || Math.abs(diffBook) > 1;

  let explanation = '기존 회계 금액과 정액법 계산치가 일치합니다.';
  if (hasDiff) {
    explanation = `정액법 계산치: 충당금 ${calcResult.calculatedAccumulatedDepreciation.toLocaleString()}원 / 잔존가액 ${calcResult.calculatedBookValue.toLocaleString()}원 (차이: ${diffBook > 0 ? '+' : ''}${diffBook.toLocaleString()}원)`;
  }

  return {
    hasDifference: hasDiff,
    differenceAccumulated: diffDep,
    differenceBookValue: diffBook,
    explanation
  };
}
