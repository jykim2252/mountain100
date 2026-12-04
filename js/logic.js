/**
 * 한국 100대 명산 탐험 — 순수 로직 모듈 (DOM/부수효과 없음)
 */

export const THEME_OPTIONS = [
  "일출 명소",
  "암릉 산행",
  "설산·상고대",
  "단풍",
  "계곡",
];

const THEME_RULES = [
  { theme: "일출 명소", pattern: /일출|해돋이|해맞이/ },
  { theme: "암릉 산행", pattern: /암릉|기암|바위|암봉|기봉/ },
  { theme: "설산·상고대", pattern: /상고대|설경|눈꽃|설산/ },
  { theme: "단풍", pattern: /단풍/ },
  { theme: "계곡", pattern: /계곡|폭포/ },
];

/**
 * 외부 텍스트를 HTML에 안전하게 삽입하기 위해 이스케이프합니다.
 * @param {unknown} value
 * @returns {string}
 */
export function esc(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * 고도 기온 감률 계산: T = T0 - (h - h0) / 100 * lapse
 * @param {number} t0 출발지 기온 (°C)
 * @param {number} h0 출발 고도 (m)
 * @param {number} h 목표 고도 (m)
 * @param {number} [lapse=0.6] 감률 (°C / 100m)
 * @returns {number}
 */
export function tempAt(t0, h0, h, lapse = 0.6) {
  return t0 - ((h - h0) / 100) * lapse;
}

/**
 * JAG/TI 체감온도 계산 (T <= 10 °C 및 V >= 4.8 km/h일 때만 유효, 그 외 null)
 * @param {number} tempC 기온 (°C)
 * @param {number} windMs 풍속 (m/s)
 * @returns {number | null}
 */
export function windChill(tempC, windMs) {
  const vKmh = windMs * 3.6;
  if (tempC > 10 || vKmh < 4.8) return null;
  const vPow = Math.pow(vKmh, 0.16);
  return 13.12 + 0.6215 * tempC - 11.37 * vPow + 0.3965 * tempC * vPow;
}

/**
 * 산림청 선정 사유 텍스트에서 키워드 기반으로 테마를 자동 분류합니다.
 * @param {string} reasonText
 * @returns {string[]}
 */
export function autoThemes(reasonText) {
  if (!reasonText || typeof reasonText !== "string") return [];
  const matched = [];
  for (const rule of THEME_RULES) {
    if (rule.pattern.test(reasonText)) {
      matched.push(rule.theme);
    }
  }
  return matched;
}

/**
 * 필터 조건에 맞는 산 목록을 반환합니다.
 * @param {Array<object>} list
 * @param {object} [filters]
 * @param {Record<string, {completed?: boolean}>} [trailLog]
 * @returns {Array<object>}
 */
export function filterMountains(list, filters = {}, trailLog = {}) {
  const {
    region = "전체",
    elevBand = "전체",
    difficulty = "전체",
    theme = "전체",
    query = "",
    completed = "전체",
  } = filters;

  const q = String(query || "").trim().toLowerCase();

  return list.filter((m) => {
    if (region && region !== "전체") {
      const regionMatch =
        m.region === region ||
        (Array.isArray(m.regions) && m.regions.includes(region));
      if (!regionMatch) return false;
    }

    if (elevBand && elevBand !== "전체") {
      const e = Number(m.elev);
      if (elevBand === "1500+" && !(e >= 1500)) return false;
      if (elevBand === "1000-1499" && !(e >= 1000 && e < 1500)) return false;
      if (elevBand === "500-999" && !(e >= 500 && e < 1000)) return false;
      if (elevBand === "<500" && !(e < 500)) return false;
    }

    if (difficulty && difficulty !== "전체") {
      const mDiff = m.difficulty || "코스 정보 없음";
      if (mDiff !== difficulty) return false;
    }

    if (theme && theme !== "전체") {
      if (!Array.isArray(m.themes) || !m.themes.includes(theme)) return false;
    }

    if (q) {
      const haystack = [m.name, m.region, m.address, m.peak, m.route]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    if (completed && completed !== "전체") {
      const isDone = Boolean(trailLog && m.id && trailLog[m.id]?.completed);
      if (completed === "완등" && !isDone) return false;
      if (completed === "미완등" && isDone) return false;
    }

    return true;
  });
}

export const filter = filterMountains;

/**
 * 산 목록을 지정 기준으로 정렬한 새 배열을 반환합니다.
 * @param {Array<object>} list
 * @param {string} [sortBy="elev-desc"]
 * @returns {Array<object>}
 */
export function sortMountains(list, sortBy = "elev-desc") {
  const copy = [...list];
  if (sortBy === "elev-asc") {
    return copy.sort(
      (a, b) => a.elev - b.elev || a.name.localeCompare(b.name, "ko")
    );
  }
  if (sortBy === "name-asc") {
    return copy.sort((a, b) => a.name.localeCompare(b.name, "ko"));
  }
  if (sortBy === "region-asc") {
    return copy.sort(
      (a, b) =>
        a.region.localeCompare(b.region, "ko") ||
        b.elev - a.elev ||
        a.name.localeCompare(b.name, "ko")
    );
  }
  // 기본값: 높이 내림차순
  return copy.sort(
    (a, b) => b.elev - a.elev || a.name.localeCompare(b.name, "ko")
  );
}

export const sort = sortMountains;

/**
 * 문자열에서 결정론적 해시 정수를 생성합니다.
 * @param {string} str
 * @returns {number}
 */
export function hashSeed(str) {
  let h = 2166136261;
  const s = String(str || "mountain");
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * 보강 코스 데이터를 바탕으로 개략 고도 프로필 포인트 배열을 생성합니다.
 * 첫 점 (0, 출발 고도), 끝 점 (거리, 코스 종점/정상 고도), 모든 점 <= 정상 고도를 보장합니다.
 * @param {object} mountain
 * @returns {Array<{km: number, elev: number}>}
 */
export function profile(mountain) {
  const dist = Number(mountain.distanceKm);
  const start = Number(mountain.startElev);
  const peakElev = Number(mountain.courseElev ?? mountain.elev);
  const end = Number(mountain.endElev ?? peakElev);
  const ceiling = Math.min(peakElev, Math.max(start, end));

  if (!Number.isFinite(dist) || dist <= 0 || !Number.isFinite(start) || !Number.isFinite(end)) {
    return [];
  }

  const steps = 14;
  const seed = hashSeed(mountain.id || mountain.name);
  const phase = ((seed % 100) / 100) * Math.PI;
  const amp = Math.max(0, end - start) * 0.05;
  const points = [];

  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const km = Number((dist * t).toFixed(2));
    if (i === 0) {
      points.push({ km: 0, elev: start });
      continue;
    }
    if (i === steps) {
      points.push({ km: dist, elev: end });
      continue;
    }
    // 완만한 초반 -> 가파른 중후반 + 약간의 능선 굴곡(개략 곡선)
    const smooth = Math.pow(t, 1.15);
    const wave = Math.sin(t * Math.PI * 2.5 + phase) * Math.sin(t * Math.PI) * amp;
    const raw = start + (end - start) * smooth + wave;
    const clamped = Math.min(ceiling, Math.max(start, Math.round(raw)));
    points.push({ km, elev: clamped });
  }

  return points;
}

/**
 * 고도(elev)와 시드를 기반으로 SVG 능선 path 문자열(d)을 생성합니다.
 * @param {number} elev 고도(m)
 * @param {string|number} [seed=1] 결정론적 시드
 * @param {number} [width=400] SVG 폭
 * @param {number} [height=260] SVG 높이
 * @param {number} [layerIndex=0] 레이어 인덱스(0=가장 뒤, 클수록 앞)
 * @returns {string}
 */
export function ridgePath(elev, seed = 1, width = 400, height = 260, layerIndex = 0) {
  const numericSeed = typeof seed === "number" ? seed : hashSeed(seed);
  const normElev = Math.min(1, Math.max(0.22, Number(elev || 800) / 2000));
  const segments = 16;
  const baseLine = height * (0.48 + layerIndex * 0.11);
  const peakAmp = height * (0.34 * normElev) * (1 - layerIndex * 0.14);
  const peakCenter = 0.28 + ((numericSeed + layerIndex * 37) % 45) / 100;

  const pts = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const x = Number((t * width).toFixed(1));
    // 주봉 가우시안 실루엣 + 보조 능선 파형
    const distFromPeak = (t - peakCenter) / (0.26 + layerIndex * 0.05);
    const mainPeak = Math.exp(-distFromPeak * distFromPeak) * peakAmp;
    const secondary =
      Math.sin(t * Math.PI * (3.2 + (numericSeed % 3)) + layerIndex * 1.4 + (numericSeed % 7)) *
      (peakAmp * 0.22);
    const micro =
      Math.cos(t * Math.PI * 7.5 + numericSeed * 0.13 + layerIndex) *
      (peakAmp * 0.08);
    const y = Math.min(
      height - 6,
      Math.max(14, baseLine - mainPeak - secondary - micro)
    );
    pts.push([x, Number(y.toFixed(1))]);
  }

  let d = `M 0 ${height} L ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i += 1) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const cx = Number(((x0 + x1) / 2).toFixed(1));
    const cy = Number(((y0 + y1) / 2).toFixed(1));
    d += ` Q ${x0} ${y0} ${cx} ${cy}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last[0]} ${last[1]} L ${width} ${height} Z`;
  return d;
}

/**
 * 시간(h)을 한국어 표기로 변환합니다. 1시간 미만은 분 단위로 표시합니다(예: 0.4 -> 24분).
 * @param {number} hours
 * @returns {string}
 */
export function formatDuration(hours) {
  if (!Number.isFinite(hours) || hours <= 0) return "-";
  if (hours < 1) {
    return `${Math.round(hours * 60)}분`;
  }
  const wholeH = Math.floor(hours);
  const mins = Math.round((hours - wholeH) * 60);
  if (mins === 0) return `${wholeH}시간`;
  return `${wholeH}시간 ${mins}분`;
}

/**
 * 고도 수치를 천 단위 쉼표와 함께 포맷합니다.
 * @param {number} elev
 * @returns {string}
 */
export function formatElev(elev) {
  if (!Number.isFinite(elev)) return "-";
  const rounded = Number.isInteger(elev) ? elev : Number(elev.toFixed(1));
  return `${rounded.toLocaleString("ko-KR")} m`;
}

/**
 * 산별 준비물 체크리스트 항목 목록을 계산합니다.
 * 기본 9개 + 상급 2개 + 설산·상고대 테마 2개.
 * @param {object} mountain
 * @param {{base: Array<object>, advanced: Array<object>, snow: Array<object>}} gearConfig
 * @returns {Array<object>}
 */
export function getGearChecklist(mountain, gearConfig) {
  const list = [...gearConfig.base];
  if (mountain.difficulty === "상급") {
    list.push(...gearConfig.advanced);
  }
  if (Array.isArray(mountain.themes) && mountain.themes.includes("설산·상고대")) {
    list.push(...gearConfig.snow);
  }
  return list;
}

/**
 * 로컬 타임존 기준 오늘 날짜 문자열(YYYY-MM-DD)을 반환합니다.
 * @param {Date} [now=new Date()]
 * @returns {string}
 */
export function localDateISO(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * 완등 기록 가져오기 JSON 텍스트를 검증·정규화합니다.
 * @param {string} rawText
 * @param {Set<string>} validIds
 * @returns {{ok: boolean, records: Record<string, {completed: boolean, date: string, memo: string}>, count: number, error?: string}}
 */
export function validateTrailLogImport(rawText, validIds) {
  if (!rawText || !rawText.trim()) {
    return { ok: false, records: {}, count: 0, error: "붙여넣은 JSON 내용이 비어 있습니다." };
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, records: {}, count: 0, error: "올바른 JSON 형식이 아닙니다." };
  }

  const source =
    parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed.records && typeof parsed.records === "object"
        ? parsed.records
        : parsed
      : null;

  if (!source) {
    return { ok: false, records: {}, count: 0, error: "JSON 최상위 구조가 객체여야 합니다." };
  }

  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  const records = {};
  let count = 0;

  for (const [id, entry] of Object.entries(source)) {
    if (validIds && validIds.size > 0 && !validIds.has(id)) continue;
    if (!entry || typeof entry !== "object") continue;
    const completed = Boolean(entry.completed);
    if (!completed) continue;
    const date =
      typeof entry.date === "string" && dateRe.test(entry.date)
        ? entry.date
        : localDateISO();
    const memo =
      typeof entry.memo === "string" ? entry.memo.trim().slice(0, 200) : "";
    records[id] = { completed: true, date, memo };
    count += 1;
  }

  if (count === 0) {
    return {
      ok: false,
      records: {},
      count: 0,
      error: "유효한 완등 기록 항목을 찾지 못했습니다.",
    };
  }

  return { ok: true, records, count };
}
