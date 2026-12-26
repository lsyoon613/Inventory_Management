/**
 * 희망이음(망이음) 자산품목코드 및 상세품목코드 마스터 데이터
 * 
 * 중요 원칙:
 * 1. 코드는 반드시 문자열(string)로 보존하여 앞자리 0('0001', '0001100001') 손실을 방지합니다.
 * 2. 제공된 코드 체계를 임의로 변경하거나 누락된 코드를 임의 생성하지 않습니다.
 *    (FC01600004는 제공 목록에 없으므로 생성하지 않음)
 */

export interface HopeMainCategory {
  code: string;
  name: string;
  order: number;
}

export interface HopeDetailItem {
  mainCode: string;
  mainName: string;
  code: string;
  name: string;
  order: number;
}

// 1. 희망이음 대분류 품목 목록
export const HOPE_MAIN_CATEGORIES: HopeMainCategory[] = [
  { code: 'FC01200000', name: '차량', order: 1 },
  { code: 'FC01300000', name: '책상/테이블', order: 2 },
  { code: 'FC01400000', name: '의자', order: 3 },
  { code: 'FC01500000', name: '가구', order: 4 },
  { code: 'FC01600000', name: '전자제품', order: 5 },
  { code: 'FC01700000', name: '기타', order: 6 },
  { code: '0001', name: '모니터(별도)', order: 7 }
];

// 2. 희망이음 상세품목 목록
export const HOPE_DETAIL_ITEMS: HopeDetailItem[] = [
  // 5-1. 차량 — FC01200000
  { mainCode: 'FC01200000', mainName: '차량', code: 'FC01200001', name: '차량', order: 1 },
  { mainCode: 'FC01200000', mainName: '차량', code: 'FC01200002', name: '차량용품', order: 2 },
  { mainCode: 'FC01200000', mainName: '차량', code: 'FC01200003', name: '기타', order: 3 },

  // 5-2. 책상/테이블 — FC01300000
  { mainCode: 'FC01300000', mainName: '책상/테이블', code: 'FC01300001', name: '책상', order: 1 },
  { mainCode: 'FC01300000', mainName: '책상/테이블', code: 'FC01300002', name: '프로그램용', order: 2 },
  { mainCode: 'FC01300000', mainName: '책상/테이블', code: 'FC01300003', name: '테이블/아일랜드 테이블', order: 3 },
  { mainCode: 'FC01300000', mainName: '책상/테이블', code: 'FC01300004', name: '트라 테이블', order: 4 },
  { mainCode: 'FC01300000', mainName: '책상/테이블', code: 'FC01300005', name: '기타', order: 5 },

  // 5-3. 의자 — FC01400000
  { mainCode: 'FC01400000', mainName: '의자', code: 'FC01400001', name: '사무용의자', order: 1 },
  { mainCode: 'FC01400000', mainName: '의자', code: 'FC01400002', name: '프로그램실 의자', order: 2 },
  { mainCode: 'FC01400000', mainName: '의자', code: 'FC01400003', name: '강당용 의자', order: 3 },
  { mainCode: 'FC01400000', mainName: '의자', code: 'FC01400004', name: '검정 플라스틱 의자', order: 4 },
  { mainCode: 'FC01400000', mainName: '의자', code: 'FC01400005', name: '소파/벤치', order: 5 },
  { mainCode: 'FC01400000', mainName: '의자', code: 'FC01400006', name: '기타', order: 6 },

  // 5-4. 가구 — FC01500000
  { mainCode: 'FC01500000', mainName: '가구', code: 'FC01500001', name: '책장/선반', order: 1 },
  { mainCode: 'FC01500000', mainName: '가구', code: 'FC01500002', name: '다용도장/서랍/수납장/사물함', order: 2 },
  { mainCode: 'FC01500000', mainName: '가구', code: 'FC01500003', name: '파티션', order: 3 },
  { mainCode: 'FC01500000', mainName: '가구', code: 'FC01500004', name: '안내데스크, 강연대', order: 4 },
  { mainCode: 'FC01500000', mainName: '가구', code: 'FC01500005', name: '싱크대', order: 5 },
  { mainCode: 'FC01500000', mainName: '가구', code: 'FC01500006', name: '게시판/보드/홍보물비치대', order: 6 },
  { mainCode: 'FC01500000', mainName: '가구', code: 'FC01500007', name: '기타', order: 7 },

  // 5-5. 전자제품 — FC01600000 (FC01600004는 제외)
  { mainCode: 'FC01600000', mainName: '전자제품', code: 'FC01600001', name: '미화용품', order: 1 },
  { mainCode: 'FC01600000', mainName: '전자제품', code: 'FC01600002', name: '냉난방용품', order: 2 },
  { mainCode: 'FC01600000', mainName: '전자제품', code: 'FC01600003', name: '주방용품', order: 3 },
  { mainCode: 'FC01600000', mainName: '전자제품', code: 'FC01600005', name: 'TV/모니터/스크린/빔', order: 4 },
  { mainCode: 'FC01600000', mainName: '전자제품', code: 'FC01600006', name: '음향장비', order: 5 },
  { mainCode: 'FC01600000', mainName: '전자제품', code: 'FC01600007', name: '데스크탑/태블릿/노트북', order: 6 },
  { mainCode: 'FC01600000', mainName: '전자제품', code: 'FC01600008', name: '카메라/녹음기/스위치/외장하드', order: 7 },
  { mainCode: 'FC01600000', mainName: '전자제품', code: 'FC01600009', name: '핸드드라이기', order: 8 },
  { mainCode: 'FC01600000', mainName: '전자제품', code: 'FC01600010', name: '기타', order: 9 },

  // 5-6. 기타 — FC01700000
  { mainCode: 'FC01700000', mainName: '기타', code: 'FC01700001', name: '이젤/삼각대/스틸트러스/캐노피', order: 1 },
  { mainCode: 'FC01700000', mainName: '기타', code: 'FC01700002', name: '매트/운동용품/피아노', order: 2 },
  { mainCode: 'FC01700000', mainName: '기타', code: 'FC01700003', name: '소프트웨어', order: 3 },
  { mainCode: 'FC01700000', mainName: '기타', code: 'FC01700004', name: '카드/휠체어', order: 4 },
  { mainCode: 'FC01700000', mainName: '기타', code: 'FC01700005', name: '의자 트렁크', order: 5 },
  { mainCode: 'FC01700000', mainName: '기타', code: 'FC01700006', name: '사업용품(나눔박스)', order: 6 },
  { mainCode: 'FC01700000', mainName: '기타', code: 'FC01700007', name: '기타', order: 7 },

  // 5-7. 별도 모니터 분류 — 0001
  { mainCode: '0001', mainName: '모니터(별도)', code: '0001100001', name: '모니터', order: 1 }
];

/**
 * 대분류 코드로 대분류 객체 조회
 */
export function getHopeMainCategory(code: string): HopeMainCategory | undefined {
  if (!code) return undefined;
  return HOPE_MAIN_CATEGORIES.find((c) => c.code === String(code).trim());
}

/**
 * 대분류 명칭으로 대분류 객체 조회
 */
export function getHopeMainCategoryByName(name: string): HopeMainCategory | undefined {
  if (!name) return undefined;
  const clean = name.trim();
  return HOPE_MAIN_CATEGORIES.find((c) => c.name === clean);
}

/**
 * 특정 대분류에 속하는 상세품목 목록 조회
 */
export function getHopeDetailItems(mainCode: string): HopeDetailItem[] {
  if (!mainCode) return [];
  const clean = String(mainCode).trim();
  return HOPE_DETAIL_ITEMS.filter((item) => item.mainCode === clean).sort((a, b) => a.order - b.order);
}

/**
 * 상세품목 코드로 상세품목 객체 조회 (문자열 엄격 일치)
 */
export function getHopeDetailItemByCode(code: string): HopeDetailItem | undefined {
  if (!code) return undefined;
  const clean = String(code).trim();
  return HOPE_DETAIL_ITEMS.find((item) => item.code === clean);
}

/**
 * 상세품목명과 대분류로 상세품목 조회
 */
export function getHopeDetailItemByName(name: string, mainCode?: string): HopeDetailItem | undefined {
  if (!name) return undefined;
  const clean = name.trim();
  if (mainCode) {
    const cleanMain = String(mainCode).trim();
    return HOPE_DETAIL_ITEMS.find((item) => item.mainCode === cleanMain && item.name === clean);
  }
  return HOPE_DETAIL_ITEMS.find((item) => item.name === clean);
}

/**
 * 자산명과 자산분류를 바탕으로 희망이음 대분류 및 상세품목 후보 지능형 추천
 * (기존 코드를 강제로 덮어쓰지 않고 추천 후보를 제시하는 용도)
 */
export function suggestHopeItem(assetName: string, category?: string): HopeDetailItem | undefined {
  const text = `${assetName || ''} ${category || ''}`.toLowerCase();

  // 1. 모니터 (별도 분류 0001 우선)
  if (text.includes('모니터') && !text.includes('tv') && !text.includes('빔')) {
    return getHopeDetailItemByCode('0001100001');
  }

  // 2. 차량
  if (text.includes('차량') || text.includes('승합') || text.includes('리프트') || text.includes('스타렉스') || text.includes('카니발')) {
    return getHopeDetailItemByCode('FC01200001');
  }

  // 3. 의자
  if (text.includes('소파') || text.includes('벤치')) return getHopeDetailItemByCode('FC01400005');
  if (text.includes('사무용의자') || text.includes('사무의자')) return getHopeDetailItemByCode('FC01400001');
  if (text.includes('강당') && text.includes('의자')) return getHopeDetailItemByCode('FC01400003');
  if (text.includes('의자')) return getHopeDetailItemByCode('FC01400001');

  // 4. 책상/테이블
  if (text.includes('테이블')) return getHopeDetailItemByCode('FC01300003');
  if (text.includes('책상')) return getHopeDetailItemByCode('FC01300001');

  // 5. 가구
  if (text.includes('책장') || text.includes('선반')) return getHopeDetailItemByCode('FC01500001');
  if (text.includes('서랍') || text.includes('수납') || text.includes('사물함') || text.includes('장식장')) return getHopeDetailItemByCode('FC01500002');
  if (text.includes('파티션')) return getHopeDetailItemByCode('FC01500003');
  if (text.includes('안내데스크') || text.includes('강연대')) return getHopeDetailItemByCode('FC01500004');
  if (text.includes('싱크대')) return getHopeDetailItemByCode('FC01500005');
  if (text.includes('게시판') || text.includes('보드')) return getHopeDetailItemByCode('FC01500006');

  // 6. 전자제품
  if (text.includes('빔') || text.includes('프로젝터') || text.includes('스크린') || text.includes('tv')) return getHopeDetailItemByCode('FC01600005');
  if (text.includes('앰프') || text.includes('스피커') || text.includes('마이크') || text.includes('음향')) return getHopeDetailItemByCode('FC01600006');
  if (text.includes('노트북') || text.includes('데스크탑') || text.includes('pc') || text.includes('태블릿') || text.includes('컴퓨터')) return getHopeDetailItemByCode('FC01600007');
  if (text.includes('카메라') || text.includes('외장하드') || text.includes('스위치')) return getHopeDetailItemByCode('FC01600008');
  if (text.includes('에어컨') || text.includes('히터') || text.includes('온풍기') || text.includes('냉장고') || text.includes('청정기') || text.includes('선풍기')) return getHopeDetailItemByCode('FC01600002');
  if (text.includes('식기소독') || text.includes('조리기') || text.includes('전자레인지') || text.includes('가스레인지') || text.includes('밥솥') || text.includes('세탁기')) return getHopeDetailItemByCode('FC01600003');
  if (text.includes('청소기') || text.includes('미화')) return getHopeDetailItemByCode('FC01600001');

  // 7. 기타
  if (text.includes('휠체어')) return getHopeDetailItemByCode('FC01700004');
  if (text.includes('피아노') || text.includes('매트')) return getHopeDetailItemByCode('FC01700002');
  if (text.includes('소프트웨어') || text.includes('라이선스')) return getHopeDetailItemByCode('FC01700003');

  return undefined;
}
