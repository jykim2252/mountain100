import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  tempAt,
  windChill,
  filterMountains,
  sortMountains,
  autoThemes,
  profile,
  ridgePath,
  esc,
  formatDuration,
  validateTrailLogImport,
} from "../js/logic.js";
import { renderHeroWidget } from "../js/components.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const COURSES = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../data/courses.json"), "utf8")
).items;

test("tempAt: 설악산 감률 0.6 및 0.65 계산 정확도", () => {
  const t06 = tempAt(12, 420, 1708, 0.6);
  const t065 = tempAt(12, 420, 1708, 0.65);
  assert.ok(Math.abs(t06 - 4.27) < 0.01, `expected ~4.27, got ${t06}`);
  assert.ok(Math.abs(t065 - 3.63) < 0.01, `expected ~3.63, got ${t065}`);
});

test("windChill: 적용 조건(T<=10, V>=4.8km/h) 및 JAG/TI 공식 검증", () => {
  assert.equal(windChill(5, 1), null, "1 m/s(3.6 km/h)은 체감온도 미적용");
  assert.equal(windChill(15, 10), null, "15 °C는 체감온도 미적용");
  const wc = windChill(-5, 5);
  assert.ok(wc !== null, "windChill(-5, 5)는 숫자여야 합니다");
  assert.ok(Math.abs(wc - -11.2) <= 0.1, `expected -11.2 (±0.1), got ${wc}`);
});

test("filterMountains: 보강 표 14곳 기준 조건별 필터 검증", () => {
  const beginner = filterMountains(COURSES, { difficulty: "초급" });
  assert.deepEqual(
    beginner.map((m) => m.name),
    ["덕유산", "주왕산", "관악산"]
  );

  const sunrise = filterMountains(COURSES, { theme: "일출 명소" });
  assert.deepEqual(
    sunrise.map((m) => m.name),
    ["지리산", "설악산", "태백산", "북한산"]
  );

  const midRock = filterMountains(COURSES, {
    difficulty: "중급",
    theme: "암릉 산행",
  });
  assert.deepEqual(
    midRock.map((m) => m.name),
    ["무등산", "속리산", "북한산", "월출산"]
  );

  const advAutumn = filterMountains(COURSES, {
    difficulty: "상급",
    theme: "단풍",
  });
  assert.deepEqual(
    advAutumn.map((m) => m.name),
    ["지리산", "설악산", "치악산"]
  );
});

test("autoThemes: 산림청 선정 사유 키워드 자동 분류", () => {
  const themes = autoThemes("기암괴석과 단풍이 아름답다");
  assert.ok(themes.includes("암릉 산행"), "암릉 산행 포함 필요");
  assert.ok(themes.includes("단풍"), "단풍 포함 필요");

  const multi = autoThemes("겨울 상고대와 일출, 시원한 폭포가 유명하다");
  assert.deepEqual(multi, ["일출 명소", "설산·상고대", "계곡"]);
});

test("profile: 시작점(0, 출발고도), 끝점(거리, 종점/정상고도), 모든 점 <= 정상고도", () => {
  for (const m of COURSES) {
    const pts = profile(m);
    assert.ok(pts.length >= 3, `${m.name}: 프로필 포인트가 3개 이상이어야 합니다`);
    assert.equal(pts[0].km, 0, `${m.name}: 첫 점 km=0`);
    assert.equal(pts[0].elev, m.startElev, `${m.name}: 첫 점은 출발 고도`);

    const expectedEnd = m.endElev ?? m.elev;
    const last = pts[pts.length - 1];
    assert.equal(last.km, m.distanceKm, `${m.name}: 끝 점은 코스 거리`);
    assert.equal(last.elev, expectedEnd, `${m.name}: 끝 점은 종점/정상 고도`);

    for (const p of pts) {
      assert.ok(
        p.elev <= m.elev,
        `${m.name}: 모든 점(${p.elev})은 정상 고도(${m.elev}) 이하여야 합니다`
      );
    }
  }
});

test("esc: HTML 특수문자 이스케이프", () => {
  assert.equal(esc('<a href="x">'), "&lt;a href=&quot;x&quot;&gt;");
  assert.equal(esc("A & B 'C'"), "A &amp; B &#39;C&#39;");
  assert.equal(esc(null), "");
});

test("보조 유틸: formatDuration, sortMountains, ridgePath, validateTrailLogImport", () => {
  assert.equal(formatDuration(0.4), "24분");
  assert.equal(formatDuration(1.5), "1시간 30분");
  assert.equal(formatDuration(4), "4시간");

  const sorted = sortMountains(COURSES, "elev-desc");
  assert.equal(sorted[0].name, "한라산");
  assert.equal(sorted[sorted.length - 1].name, "관악산");

  const d = ridgePath(1708, "seoraksan", 400, 240, 0);
  assert.ok(d.startsWith("M 0 240") && d.endsWith("Z"));

  const imported = validateTrailLogImport(
    JSON.stringify({ seoraksan: { completed: true, date: "2026-05-01", memo: "대청봉 완등" } }),
    new Set(["seoraksan", "hallasan"])
  );
  assert.equal(imported.ok, true);
  assert.equal(imported.count, 1);
  assert.equal(imported.records.seoraksan.memo, "대청봉 완등");
});

test("오프라인 폴백 렌더링: 실시간 연결 안 됨 및 0.6 °C/100m 개략 기온 표시", () => {
  const hallasan = {
    id: "hallasan",
    name: "한라산",
    peak: "정상(백록담 남벽 일대)",
    region: "제주",
    route: "성판악 탐방로 → 진달래밭 → 정상",
    elev: 1947.3,
    difficulty: "상급",
  };
  const html = renderHeroWidget(
    { heroTab: "hallasan", heroWeather: { hallasan: { status: "offline" } } },
    new Map([["hallasan", hallasan]])
  );
  assert.ok(html.includes("실시간 연결 안 됨"), "오프라인 배지 문구 필요");
  assert.ok(html.includes("해발 0 m 15 °C 가정 시 정상 약"), "폴백 기온 안내 문구 필요");
  assert.ok(html.includes("3.3 °C"), "한라산 1947.3m 개략 기온 약 3.3 °C 포함 필요");
});
