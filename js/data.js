/**
 * 한국 100대 명산 탐험 — 데이터 로딩·정규화 및 상수(SEASONS, GEAR, PHOTOS)
 */

import { autoThemes } from "./logic.js";

export const SEASONS = [
  {
    id: "spring",
    name: "봄 (3~5월)",
    subtitle: "해빙기 낙석·일교차 대비",
    summary:
      "산 아래는 포근해도 능선과 음지는 눈·얼음이 남아 있어 미끄러움과 급격한 체온 저하에 주의해야 합니다.",
    tips: [
      "큰 일교차에 맞춰 얇은 겹쳐 입기(레이어링)와 방풍 재킷을 준비합니다.",
      "해빙기 급경사·암릉 구간은 낙석과 진흙 미끄러움에 유의하며 스틱을 활용합니다.",
      "산불 조심 기간(봄철 통제 구간)을 산행 전 국립공원공단·지자체 안내에서 확인합니다.",
    ],
    gear: ["방풍 재킷", "얇은 보온 미드레이어", "등산 스틱", "경량 체인젠(초봄 고산)"],
  },
  {
    id: "summer",
    name: "여름 (6~8월)",
    subtitle: "열사병·소나기·낙뢰·계곡 급류 대비",
    summary:
      "고온다습한 환경에서는 탈수와 열탈진이 빠르게 오며, 국지성 호우 시 계곡 수위가 순식간에 불어납니다.",
    tips: [
      "이른 새벽 출발해 한낮 능선 노출을 줄이고, 물과 전해질(염분)을 충분히 보충합니다.",
      "천둥·번개 예보 시 즉시 능선·정상·독립 수목에서 벗어나 낮은 안전 지대로 하산합니다.",
      "호우 특보나 계곡 수위 상승 시 절대 물길을 건너지 않고 지정 대피로로 이동합니다.",
    ],
    gear: ["식수 2L 이상·전해질", "방수 레인재킷·배낭커버", "속건성 의류·모자", "벌레 기피제·여분 양말"],
  },
  {
    id: "autumn",
    name: "가을 (9~11월)",
    subtitle: "빠른 일몰·낙엽 미끄러움·저체온증 대비",
    summary:
      "단풍철 탐방객 증가로 병목 구간에서 하산이 늦어지기 쉬우며, 일몰 후 기온이 급강하합니다.",
    tips: [
      "일몰 시각을 미리 확인하고 최소 2시간 전에 하산을 완료하도록 일정을 잡습니다.",
      "낙엽 아래 젖은 돌·나무뿌리가 숨겨져 있으므로 하산 시 보폭을 줄입니다.",
      "10월 말~11월 고산 정상은 영하권으로 떨어질 수 있어 경량 패딩과 장갑을 챙깁니다.",
    ],
    gear: ["헤드랜턴·여분 배터리(필수)", "경량 보온 패딩", "장갑·버프", "발목 지지 등산화"],
  },
  {
    id: "winter",
    name: "겨울 (12~2월)",
    subtitle: "체감온도 급강하·결빙·동상 대비",
    summary:
      "강풍과 낮은 기온이 겹치면 체감온도가 −20 °C 이하로 내려가며, 적설 시 체력 소모가 평소의 2배 이상 커집니다.",
    tips: [
      "땀이 식으며 저체온증이 오지 않도록 땀을 덜 흘리는 페이스를 유지하고 휴식 시 즉시 보온 의류를 걸칩니다.",
      "빙판길에 들어가기 전 미리 아이젠을 착용하고, 스마트폰 배터리는 체온 가까이 보관합니다.",
      "일몰이 빠르므로 하산 마감 시간과 구간별 입산 통제 시간을 엄격히 지킵니다.",
    ],
    gear: ["아이젠·스패츠", "우모(다운) 재킷·방풍 쉘", "방한모·바라클라바·방한장갑", "보온병(따뜻한 물)·비상 담요"],
  },
];

export const GEAR = {
  // 기본 준비물 9개
  base: [
    { id: "boots", label: "발목 지지 등산화", group: "기본" },
    { id: "shell", label: "방풍·방수 재킷", group: "기본" },
    { id: "midlayer", label: "보온 미드레이어(플리스 등)", group: "기본" },
    { id: "water", label: "식수 1.5 L 이상", group: "기본" },
    { id: "food", label: "행동식 및 비상식량", group: "기본" },
    { id: "headlamp", label: "헤드랜턴 및 여분 배터리", group: "기본" },
    { id: "firstaid", label: "구급약품·비상 보온 담요", group: "기본" },
    { id: "powerbank", label: "보조배터리·오프라인 지도", group: "기본" },
    { id: "poles", label: "등산 스틱 및 장갑", group: "기본" },
  ],
  // 상급 코스 추가 2개
  advanced: [
    { id: "whistle", label: "예비 보온 의류 및 비상 호루라기", group: "상급 추가" },
    { id: "knee", label: "무릎 보호대 및 여분 양말", group: "상급 추가" },
  ],
  // 설산·상고대 테마 추가 2개
  snow: [
    { id: "crampons", label: "아이젠(체인젠) 및 스패츠", group: "설산 추가" },
    { id: "thermos", label: "보온병 및 방한모·바라클라바", group: "설산 추가" },
  ],
};

export const HERO_MOUNTAIN_IDS = ["hallasan", "jirisan", "seoraksan"];

export const SIM_PRESETS = [
  {
    id: "hallasan",
    name: "한라산",
    routeHint: "성판악 750 m → 정상 1,947 m",
    startElev: 750,
    targetElev: 1947,
    startTemp: 12,
    windMs: 6,
  },
  {
    id: "seoraksan",
    name: "설악산",
    routeHint: "오색 420 m → 대청봉 1,708 m",
    startElev: 420,
    targetElev: 1708,
    startTemp: 12,
    windMs: 6,
  },
  {
    id: "bukhansan",
    name: "북한산",
    routeHint: "탐방지원센터 250 m → 백운대 836 m",
    startElev: 250,
    targetElev: 836,
    startTemp: 12,
    windMs: 4,
  },
];

export const LAPSE_OPTIONS = [
  { value: 0.6, label: "0.6 °C/100m (등산 기본)" },
  { value: 0.65, label: "0.65 °C/100m (ISA 표준대기)" },
  { value: 0.98, label: "0.98 °C/100m (건조단열)" },
  { value: 0.5, label: "0.5 °C/100m (습윤단열)" },
];

// 갤러리 Bento Grid(12칸)용 대표 풍경·계절·권역 다양성 큐레이션 목록
export const PHOTOS = [
  { id: "seoraksan", tag: "강원 · 암릉·설산", span: "wide" },
  { id: "hallasan", tag: "제주 · 최고봉", span: "tall" },
  { id: "jirisan", tag: "영남·호남 · 일출", span: "normal" },
  { id: "naejangsan", tag: "전북 · 단풍 명산", span: "normal" },
  { id: "deogyusan-hyangjeokbong", tag: "전북 · 상고대", span: "normal" },
  { id: "bukhansan", tag: "수도권 · 화강암봉", span: "wide" },
  { id: "wolchulsan", tag: "전남 · 기암 암릉", span: "normal" },
  { id: "juwangsan", tag: "경북 · 협곡·폭포", span: "normal" },
  { id: "taebaeksan", tag: "강원 · 설경·천제단", span: "normal" },
  { id: "maisan", tag: "전북 · 암봉", span: "normal" },
  { id: "geumsan", tag: "경남 · 다도해 조망", span: "normal" },
  { id: "cheongryangsan", tag: "경북 · 기암절벽", span: "normal" },
];

/**
 * 로컬 data/*.json 파일을 모두 불러와 정규화된 100대 명산 모델을 반환합니다.
 */
export async function loadAppData() {
  const [mResp, cResp, iResp] = await Promise.all([
    fetch("./data/mountains100.json"),
    fetch("./data/courses.json"),
    fetch("./data/images.json"),
  ]);

  if (!mResp.ok || !cResp.ok || !iResp.ok) {
    throw new Error("로컬 데이터 JSON 파일을 불러오지 못했습니다.");
  }

  const [mJson, cJson, imagesMap] = await Promise.all([
    mResp.json(),
    cResp.json(),
    iResp.json(),
  ]);

  const coursesByName = new Map(cJson.items.map((c) => [c.name, c]));

  const mountains = mJson.items.map((raw) => {
    const baseName = raw.name.split("(")[0].trim();
    // 정확 이름 우선 매칭 -> 괄호 기본 이름 매칭 (단, '지리산(통영)'은 '지리산' 코스와 혼동 금지)
    let course = coursesByName.get(raw.name) || null;
    if (!course && raw.name !== "지리산(통영)") {
      course = coursesByName.get(baseName) || null;
    }

    const imgEntry = imagesMap[raw.id] || null;
    const wikiTitle = imgEntry?.wikiTitle || baseName;
    const wikiUrl = `https://ko.wikipedia.org/wiki/${encodeURIComponent(wikiTitle)}`;

    const themes = course ? [...course.themes] : autoThemes(raw.reason);
    const themeSource = course ? "curated" : "reason";

    const endElev = course ? (course.endElev ?? course.elev) : null;
    const ascentApprox = course
      ? Math.max(0, Math.round(endElev - course.startElev))
      : null;

    return {
      id: raw.id,
      name: raw.name,
      region: raw.region,
      address: raw.address,
      elev: raw.elev, // 1차 출처: 산림청 원문 높이
      reason: raw.reason || "",
      detailUrl: raw.detailUrl,
      wikiTitle,
      wikiUrl,
      image: imgEntry,
      hasCourse: Boolean(course),
      peak: course?.peak || null,
      courseElev: course?.elev ?? null,
      endElev,
      courseRegion: course?.region || null,
      difficulty: course?.difficulty || null,
      themes,
      themeSource,
      route: course?.route || null,
      distanceKm: course?.distanceKm ?? null,
      durationH: course?.durationH ?? null,
      startElev: course?.startElev ?? null,
      ascentApprox,
      lat: course?.lat ?? null,
      lon: course?.lon ?? null,
      note: course?.note || null,
    };
  });

  // 시·도 지역 목록 (건수 내림차순 또는 가나다순)
  const regionCounts = new Map();
  for (const m of mountains) {
    regionCounts.set(m.region, (regionCounts.get(m.region) || 0) + 1);
  }
  const regions = [...regionCounts.keys()].sort((a, b) => a.localeCompare(b, "ko"));

  // 갤러리 항목 조합
  const byId = new Map(mountains.map((m) => [m.id, m]));
  const gallery = PHOTOS.map((item) => {
    const m = byId.get(item.id);
    if (!m) return null;
    return {
      ...item,
      mountain: m,
    };
  }).filter(Boolean);

  // 전체 이미지 크레딧 목록 (푸터용)
  const credits = mountains
    .filter((m) => m.image)
    .map((m) => ({
      id: m.id,
      name: m.name,
      artist: m.image.artist,
      license: m.image.license,
      licenseUrl: m.image.licenseUrl,
      page: m.image.page,
    }));

  return {
    meta: {
      source: mJson.source,
      retrieved: mJson.retrieved,
      totalCount: mountains.length,
      imageCount: credits.length,
    },
    mountains,
    byId,
    regions,
    gallery,
    credits,
  };
}
