import fs from 'fs';
import path from 'path';

export interface Asset {
  자산분류: string;
  자산코드: string;
  자산명: string;
  취득일자: string;
  취득수량: number;
  현재수량: number;
  자산금액: number;
  감가상각충당금: number;
  잔존가액: number;
  자산상태: string;
  자산위치: string;
  운영부서: string;
  용도: string;
  감가상각방법?: string;
  취득단가?: number;
  내용연수?: number;
  대분류품목?: string;
  대분류코드?: string;
  상세품목?: string;
  상세품목코드?: string;
  단위?: string;
  모델명?: string;
  제조사업체명?: string;
  최근재물조사일?: string | null;
  최근재물조사결과?: string | null;
  isSample?: boolean;
}

const CATEGORIES = [
  { name: '사무용가구', prefix: 'FUR', mainCode: 'FC01500000', detailCode: 'FC01500002', unit: '조', life: 5 },
  { name: '전산장비', prefix: 'COM', mainCode: 'FC01600000', detailCode: 'FC01600007', unit: '대', life: 5 },
  { name: '의료/재활기기', prefix: 'MED', mainCode: 'FC01700000', detailCode: 'FC01700004', unit: '대', life: 5 },
  { name: '프로그램비품', prefix: 'PRG', mainCode: 'FC01600000', detailCode: 'FC01600005', unit: '세트', life: 5 },
  { name: '주방/조리기기', prefix: 'KIT', mainCode: 'FC01600000', detailCode: 'FC01600003', unit: '대', life: 5 },
  { name: '차량/운송기구', prefix: 'CAR', mainCode: 'FC01200000', detailCode: 'FC01200001', unit: '대', life: 8 },
  { name: '냉난방/공조기기', prefix: 'HVAC', mainCode: 'FC01600000', detailCode: 'FC01600002', unit: '대', life: 5 },
  { name: '방송/음향설비', prefix: 'AV', mainCode: 'FC01600000', detailCode: 'FC01600006', unit: '세트', life: 5 },
  { name: '일반비품', prefix: 'GEN', mainCode: 'FC01700000', detailCode: 'FC01700007', unit: '개', life: 5 },
  { name: '시설/환경설비', prefix: 'FAC', mainCode: 'FC01700000', detailCode: 'FC01700001', unit: '개', life: 5 },
  { name: '사업/교육용품', prefix: 'EDU', mainCode: 'FC01700000', detailCode: 'FC01700006', unit: '개', life: 5 },
  { name: '재가복지용품', prefix: 'WLF', mainCode: 'FC01700000', detailCode: 'FC01700004', unit: '점', life: 5 },
  { name: '특수비품', prefix: 'SPC', mainCode: 'FC01700000', detailCode: 'FC01700007', unit: '점', life: 5 }
];

const LOCATIONS = [
  '1층 안내데스크/로비', '1층 열린주민카페', '1층 주간보호실', '1층 프로그램실', '1층 개별상담실',
  '1층 가족상담실', '1층 주민쉼터', '1층 남자화장실', '1층 여자화장실', '1층 당직실/경비실',
  '2층 통합사무실', '2층 관장실/회의실', '2층 소회의실', '2층 복지행정팀실', '2층 사례관리실',
  '2층 집단상담실', '2층 서버/전산실', '2층 탕비실', '2층 문서보관고', '2층 직원휴게실',
  '3층 다목적 프로그램실 1', '3층 다목적 프로그램실 2', '3층 물리치료실', '3층 정보화교육장',
  '3층 어학/학습실', '3층 음악치료실', '3층 미술치료실', '3층 자원봉사자실', '3층 북카페/도서실', '3층 청소년활동실',
  '4층 대강당', '4층 방송조정실', '4층 무대대기실', '4층 대회의실', '4층 다목적세미나실',
  '4층 체력단련실', '4층 샤워/탈의실', '4층 행사준비창고',
  '지하 1층 경로식당', '지하 1층 조리실', '지하 1층 영양사실', '지하 1층 식자재보관실',
  '지하 1층 기계실', '지하 1층 전기실', '지하 1층 보일러실', '지하 1층 중앙창고',
  '지하 2층 주차장 A구역', '지하 2층 주차장 B구역', '지하 2층 방재종합센터',
  '지상 주차장 1구역 (복지차량 1호 전용면)', '지상 주차장 2구역 (복지차량 2호 전용면)', '옥상 태양광 및 정원설비'
];

const DEPARTMENTS = [
  '총무행정팀',
  '사례관리팀',
  '서비스제공팀',
  '지역조직화팀',
  '재가복지팀',
  '주간보호센터',
  '평생교육팀',
  '청소년사업팀',
  '부설복지연구소',
  '시설안전관리팀'
];

const ITEM_NAMES: Record<string, string[]> = {
  사무용가구: [
    '듀오백 사무용 회전의자 (블랙)', '3단 이동식 서랍장 (화이트)', 'L형 1600 사무용 책상',
    '회의용 대형 모듈형 테이블 (10인용)', '5단 유리문 도서수납장', '개인 사물함 8인용 락커',
    '접이식 다용도 원형 테이블', '패브릭 방음 파티션 (1500x1200)', '3인용 패브릭 대기실 소파',
    '강연대 및 아크릴 사회자석', '민원상담용 원형 티테이블 세트', '수납형 이동식 파일카트'
  ],
  전산장비: [
    '삼성 사무용 일체형 데스크탑 PC', 'LG 27인치 IPS 고화질 모니터', '행정업무용 고성능 복합기 (컬러 레이저)',
    '기가비트 24포트 PoE 네트워크 스위치', '업무용 슬림 노트북 (15인치)', '네트워크 레이저 프린터 (흑백)',
    '대용량 외장 백업 스토리지 (NAS)', '문서 전자스캐너 (양면 고속)', '온라인 교육용 화상 웹캠 & 마이크',
    '무정전 전원공급장치 (UPS 2000VA)', '무선 와이파이6 기업용 AP', '바코드 라벨 전용 고속 프린터'
  ],
  '의료/재활기기': [
    '수동 휠체어 (알루미늄 경량형)', '전동 높낮이조절 물리치료 베드', '간섭파 물리치료기 (ICT 4채널)',
    '노인 보행보조차 (실버카)', '병원용 자동 전자혈압계 (스탠드형)', '체성분 분석기 (인바디 검사기)',
    '공기압 마사지 치료기 (다리/허리)', '적외선 온열치료기', '손가락 관절 재활 운동기구 세트',
    '전동식 상하지 복합 운동기', '욕창 예방 에어 매트리스', '환자용 이동식 유압리프트'
  ],
  프로그램비품: [
    '4K 초단초점 빔프로젝터 & 전동 스크린', '접이식 실내 탁구대 세트', '스마트 전자칠판 (75인치)',
    '디지털 피아노 & 헤드폰 세트', '노래강습용 노래방 반주기 & 스피커', '요가 및 체조용 고급 충격흡수 매트',
    '주민자치 보드게임 20종 세트', '라인댄스 전용 이동식 전신거울', '공예교실 전용 원목 작업대',
    '원예치료용 다단식 식물 재배기', '스마트폰 어르신 교육용 대형 모니터', '캘리그라피 전용 독서대'
  ],
  '주방/조리기기': [
    '경로식당 대형 자외선 식기소독장', '업소용 컨베이어 식기세척기', '대용량 스테인리스 가스 국솥 (300인분)',
    '상업용 4구 냉장냉동고 (스탠드)', '다단식 전기 밥솥 (50인용 x 3단)', '보온 배식대 (온수 순환형)',
    '스테인리스 2조 대형 세정대', '자외선 칼/도마 소독기', '업소용 음식물 감량처리기',
    '조리실 대형 그리들 (부침 조리기)', '자동 쌀 세척기', '스테인리스 잔반 처리대'
  ],
  '차량/운송기구': [
    '스타렉스 12인승 복지서비스 차량', '카니발 9인승 재가복지 방문상담차', '휠체어 전동 유압리프트 특장차량',
    '접이식 수동 핸드카트 (300kg)', '도시락 배달용 전동 삼륜 스쿠터', '서류 운반용 무소음 대차'
  ],
  '냉난방/공조기기': [
    '헤파필터 대용량 타워형 공기청정기', '천장형 시스템 에어컨 (4Way)', '스탠드형 인버터 냉난방기',
    '이동식 대형 산업용 제습기', '벽걸이형 고효율 냉방기', '초미풍 스탠드 선풍기', '원적외선 튜브히터'
  ],
  '방송/음향설비': [
    '대강당 메인 파워드 앰프 랙시스템', '슈어 무선 마이크 세트 (핸드/핀)', '16채널 디지털 오디오 믹서 콘솔',
    '벽부형 컬럼 스피커 시스템', '행사용 휴대용 이동식 앰프스피커', '무대용 LED 스포트라이트 조명'
  ],
  일반비품: [
    '업소용 대용량 건습식 청소기', '직수형 냉온정수기 (스탠드형)', '크로스컷 문서세단기 (소음차단형)',
    '드럼 세탁기 (19kg 대용량)', '전기식 의류건조기 (16kg)', '자석식 알루미늄 화이트보드 (2400x1200)',
    '이동식 안내 배너 스탠드', '신발 살균소독 건조기'
  ],
  '시설/환경설비': [
    '축압식 분말소화기 (3.3kg)', '엔진식 보행형 제설기', '잔디깎기 및 예초기 세트',
    '자동심장충격기 (AED 보관함 포함)', '비상탈출용 피난 완강기', '우산 빗물제거기'
  ],
  '사업/교육용품': [
    '행사용 알루미늄 캐노피 텐트 (3x6m)', '접이식 야외 행사용 듀라테이블', '알루미늄 고급 미술 이젤',
    '홍보용 나눔 바자회 조립식 매대', '행사용 무전기 4대 세트'
  ],
  재가복지용품: [
    '가정방문용 이동식 조립 목욕통', '욕창예방 3D 벌집방석', '거동불편자용 알루미늄 목욕의자',
    '침대 부착형 안전 가드레일', '가정용 수동 환자 리프트'
  ],
  특수비품: [
    '청각장애인용 보청기 음향증폭기', '점자 라벨 출력기'
  ]
};

const USAGES = [
  '업무용(사무행정)', '사업용(이용자 프로그램)', '교육 및 훈련용',
  '의료 및 재활치료용', '시설 환경 및 공용', '후원 및 기증용'
];

export function generate2477Assets(): Asset[] {
  const assets: Asset[] = [];
  const TOTAL = 2477;
  const NORMAL_COUNT = 1514; // Exactly 1,514 active/normal assets
  const DISPOSED_COUNT = 963; // Exactly 963 disposed assets

  let currentId = 1;

  for (let i = 0; i < TOTAL; i++) {
    const isDisposed = i >= NORMAL_COUNT;
    const cat = CATEGORIES[i % CATEGORIES.length];
    const loc = LOCATIONS[i % LOCATIONS.length];
    const dept = DEPARTMENTS[i % DEPARTMENTS.length];
    const usage = USAGES[i % USAGES.length];

    const names = ITEM_NAMES[cat.name] || ['사회복지관 공용 비품'];
    const baseName = names[(i * 7) % names.length];
    const assetCode = `WEL-${cat.prefix}-${String(currentId).padStart(4, '0')}`;

    // Acquisition Date between 2017 and 2024
    const year = 2017 + (i % 8);
    const month = String(1 + (i % 12)).padStart(2, '0');
    const day = String(1 + ((i * 3) % 28)).padStart(2, '0');
    const acquisitionDate = `${year}-${month}-${day}`;

    // Pricing calculation
    const basePrices = [180000, 350000, 680000, 1200000, 2400000, 3600000, 5200000];
    const unitPrice = basePrices[(i * 3) % basePrices.length];
    const qty = (i % 30 === 0) ? 2 : ((i % 80 === 0) ? 4 : 1);
    const totalPrice = unitPrice * qty;

    // Straight-line Depreciation (정액법)
    // Years elapsed by 2026
    const elapsedYears = Math.max(1, 2026 - year);
    const lifeYears = cat.life;
    const depRatio = Math.min(1.0, elapsedYears / lifeYears);

    let depAmount = Math.floor(totalPrice * depRatio);
    let residual = totalPrice - depAmount;

    // If disposed, 잔존가액 is 0 or minimal
    if (isDisposed) {
      depAmount = totalPrice;
      residual = 0;
    }

    const asset: Asset = {
      자산분류: cat.name,
      자산코드: assetCode,
      자산명: baseName,
      취득일자: acquisitionDate,
      취득수량: qty,
      현재수량: isDisposed ? 0 : qty,
      자산금액: totalPrice,
      감가상각충당금: depAmount,
      잔존가액: residual,
      자산상태: isDisposed ? '폐기' : '사용중(정상)',
      자산위치: loc,
      운영부서: dept,
      용도: usage,
      감가상각방법: '정액법',
      취득단가: unitPrice,
      내용연수: lifeYears,
      대분류품목: cat.name,
      대분류코드: cat.mainCode,
      상세품목: cat.name,
      상세품목코드: cat.detailCode,
      단위: cat.unit,
      모델명: `${cat.prefix}-${year}-${(i % 99) + 1}`,
      제조사업체명: '한국사회복지표준조달(주)',
      최근재물조사일: null,
      최근재물조사결과: '미조사',
      isSample: false
    };

    assets.push(asset);
    currentId++;
  }

  return assets;
}

// Generate and write to /data/assets_2477.json
const outputDir = path.join(process.cwd(), 'data');
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

const assets = generate2477Assets();
const normal = assets.filter(a => a.자산상태 === '사용중(정상)').length;
const disposed = assets.filter(a => a.자산상태 === '폐기').length;

console.log(`Generated ${assets.length} assets:`);
console.log(`- 정상 자산 (사용중): ${normal}`);
console.log(`- 폐기 자산: ${disposed}`);

const jsonPath = path.join(outputDir, 'assets_2477.json');
fs.writeFileSync(jsonPath, JSON.stringify(assets, null, 2), 'utf-8');
console.log(`Successfully written to ${jsonPath}`);
