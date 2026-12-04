/**
 * 한국 100대 명산 탐험 — 순수 UI 렌더링 컴포넌트 (state -> HTML)
 * 모든 외부/사용자 문자열은 esc()로 이스케이프 후 삽입합니다.
 */

import {
  esc,
  tempAt,
  windChill,
  profile,
  ridgePath,
  formatDuration,
  formatElev,
  getGearChecklist,
  localDateISO,
  THEME_OPTIONS,
} from "./logic.js";
import {
  SEASONS,
  GEAR,
  SIM_PRESETS,
  LAPSE_OPTIONS,
} from "./data.js";

/**
 * 인라인 SVG 스프라이트 아이콘 마크업을 반환합니다.
 * @param {string} name
 * @param {string} [cls=""]
 */
export function icon(name, cls = "") {
  return `<svg class="icon ${cls}" aria-hidden="true" focusable="false"><use href="#icon-${esc(name)}"></use></svg>`;
}

/**
 * 난이도 배지 클래스를 반환합니다.
 * @param {string | null} difficulty
 */
function difficultyClass(difficulty) {
  if (difficulty === "초급") return "badge-diff-easy";
  if (difficulty === "중급") return "badge-diff-mid";
  if (difficulty === "상급") return "badge-diff-hard";
  return "badge-diff-none";
}

/**
 * 고도 기반 다층 SVG 능선 일러스트를 생성합니다 (사진 없는 산 & onerror 대체용).
 * @param {object} m
 * @param {{compact?: boolean}} [opts]
 */
export function renderRidgeIllustration(m, opts = {}) {
  const compact = Boolean(opts.compact);
  const w = 400;
  const h = 300;
  const gradId = `sky-${esc(m.id)}-${compact ? "c" : "f"}`;
  const d0 = ridgePath(m.elev, `${m.id}-0`, w, h, 0);
  const d1 = ridgePath(m.elev, `${m.id}-1`, w, h, 1);
  const d2 = ridgePath(m.elev, `${m.id}-2`, w, h, 2);

  return `
    <div class="ridge-fallback" role="img" aria-label="${esc(m.name)} 고도 기반 개략 능선 일러스트">
      <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" class="ridge-svg">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#143225"/>
            <stop offset="55%" stop-color="#1E4634"/>
            <stop offset="100%" stop-color="#0F241B"/>
          </linearGradient>
        </defs>
        <rect width="${w}" height="${h}" fill="url(#${gradId})"/>
        <circle cx="322" cy="56" r="22" fill="#F97316" fill-opacity="0.22"/>
        <circle cx="322" cy="56" r="11" fill="#F97316" fill-opacity="0.45"/>
        <path d="${d0}" fill="#2A5B44" fill-opacity="0.65"/>
        <path d="${d1}" fill="#1B3B2B" fill-opacity="0.85"/>
        <path d="${d2}" fill="#0E2118" fill-opacity="0.96"/>
      </svg>
      <span class="illus-tag">개략 능선 일러스트</span>
    </div>
  `;
}

/**
 * 히어로 섹션 5레이어 SVG 능선 패럴랙스 배경을 렌더링합니다.
 */
export function renderHeroRidges() {
  const w = 1440;
  const h = 640;
  const configs = [
    { elev: 1947, seed: "hero-0", speed: 0.05, fill: "var(--hero-layer-1)", layer: 0 },
    { elev: 1708, seed: "hero-1", speed: 0.1, fill: "var(--hero-layer-2)", layer: 1 },
    { elev: 1567, seed: "hero-2", speed: 0.16, fill: "var(--hero-layer-3)", layer: 2 },
    { elev: 1288, seed: "hero-3", speed: 0.22, fill: "var(--hero-layer-4)", layer: 3 },
    { elev: 836, seed: "hero-4", speed: 0.28, fill: "var(--hero-layer-5)", layer: 4 },
  ];

  return configs
    .map((cfg, idx) => {
      const d = ridgePath(cfg.elev, cfg.seed, w, h, idx * 0.72);
      return `
        <svg class="hero-ridge-layer" data-parallax-speed="${cfg.speed}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
          <path d="${d}" fill="${cfg.fill}"></path>
        </svg>
      `;
    })
    .join("");
}

/**
 * 히어로 우측 글래스 기상·요약 위젯을 렌더링합니다.
 * @param {object} state
 * @param {Map<string, object>} byId
 */
export function renderHeroWidget(state, byId) {
  const heroIds = ["hallasan", "jirisan", "seoraksan"];
  const activeId = state.heroTab || "hallasan";
  const m = byId.get(activeId);
  if (!m) return "";

  const weather = state.heroWeather?.[activeId];
  const fallbackTemp = tempAt(15, 0, m.elev, 0.6);

  let weatherBlock = "";
  if (!weather || weather.status === "loading") {
    weatherBlock = `
      <div class="hero-weather-status">
        <span class="status-pill status-loading">기상 조회 중…</span>
        <p class="hero-weather-fallback">실시간 정상 기온을 불러오고 있습니다.</p>
      </div>
    `;
  } else if (weather.status === "ok") {
    const wc = windChill(weather.temp, weather.windMs);
    weatherBlock = `
      <div class="hero-weather-status">
        <span class="status-pill status-live">${icon("check-circle", "icon-xs")} 실시간</span>
        <span class="hero-weather-time mono">기준 ${esc(weather.timeLabel)}</span>
      </div>
      <div class="hero-metrics-grid">
        <div class="hero-metric">
          <span class="hero-metric-label">고도 (산림청)</span>
          <strong class="hero-metric-value mono">${esc(formatElev(m.elev))}</strong>
        </div>
        <div class="hero-metric">
          <span class="hero-metric-label">정상 기온</span>
          <strong class="hero-metric-value mono">${weather.temp.toFixed(1)} °C</strong>
        </div>
        <div class="hero-metric">
          <span class="hero-metric-label">풍속 / 난이도</span>
          <strong class="hero-metric-value mono">${weather.windMs.toFixed(1)} m/s · ${esc(m.difficulty || "-")}</strong>
        </div>
      </div>
      ${
        wc !== null
          ? `<p class="hero-weather-note">체감온도(JAG/TI) 약 <span class="mono">${wc.toFixed(1)} °C</span> · Open-Meteo 기준</p>`
          : `<p class="hero-weather-note">고도 보정 실시간 예보 · Open-Meteo 기준</p>`
      }
    `;
  } else {
    weatherBlock = `
      <div class="hero-weather-status">
        <span class="status-pill status-offline">${icon("alert", "icon-xs")} 실시간 연결 안 됨</span>
      </div>
      <div class="hero-metrics-grid">
        <div class="hero-metric">
          <span class="hero-metric-label">고도 (산림청)</span>
          <strong class="hero-metric-value mono">${esc(formatElev(m.elev))}</strong>
        </div>
        <div class="hero-metric">
          <span class="hero-metric-label">정상 개략 기온</span>
          <strong class="hero-metric-value mono">약 ${fallbackTemp.toFixed(1)} °C</strong>
        </div>
        <div class="hero-metric">
          <span class="hero-metric-label">난이도</span>
          <strong class="hero-metric-value">${esc(m.difficulty || "-")}</strong>
        </div>
      </div>
      <p class="hero-weather-note">해발 0 m 15 °C 가정 시 정상 약 <span class="mono">${fallbackTemp.toFixed(1)} °C</span> (0.6 °C/100 m 개략값)</p>
    `;
  }

  return `
    <div class="hero-tabs" role="tablist" aria-label="대표 명산 기상 요약">
      ${heroIds
        .map((id) => {
          const item = byId.get(id);
          if (!item) return "";
          const selected = id === activeId;
          return `
            <button
              type="button"
              role="tab"
              class="hero-tab ${selected ? "is-active" : ""}"
              aria-selected="${selected ? "true" : "false"}"
              data-hero-tab="${esc(id)}"
            >${esc(item.name)}</button>
          `;
        })
        .join("")}
    </div>
    <div class="hero-widget-body" role="tabpanel">
      <div class="hero-widget-head">
        <div>
          <p class="hero-widget-peak">${esc(m.peak || m.name)}</p>
          <p class="hero-widget-addr">${esc(m.region)} · ${esc(m.route || m.address)}</p>
        </div>
        <button type="button" class="btn-ghost-sm" data-open-drawer="${esc(m.id)}">상세 보기</button>
      </div>
      ${weatherBlock}
    </div>
  `;
}

/**
 * 완등 기록(Trail Log) 요약 섹션을 렌더링합니다.
 * @param {object} state
 * @param {Array<object>} mountains
 * @param {Map<string, object>} byId
 */
export function renderTrailLogPanel(state, mountains, byId) {
  const trailLog = state.trailLog || {};
  const completedEntries = Object.entries(trailLog)
    .filter(([id, rec]) => rec && rec.completed && byId.has(id))
    .map(([id, rec]) => ({ id, mountain: byId.get(id), ...rec }));

  const total = mountains.length;
  const doneCount = completedEntries.length;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  // 지역별 완등 수 집계
  const regionMap = new Map();
  for (const entry of completedEntries) {
    const reg = entry.mountain.region;
    regionMap.set(reg, (regionMap.get(reg) || 0) + 1);
  }
  const regionList = [...regionMap.entries()].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko")
  );

  // 최근 완등 5건 (날짜 내림차순)
  const recentFive = [...completedEntries]
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))
    .slice(0, 5);

  const ioOpen = Boolean(state.trailIoOpen);

  return `
    <div class="trail-panel">
      <div class="trail-panel-top">
        <div class="trail-progress-wrap">
          <div class="trail-title-row">
            <h2 class="trail-heading">${icon("check-circle", "icon-mint")} 완등 기록 <span class="trail-sub">(Trail Log)</span></h2>
            <p class="trail-counter mono" id="trail-progress-text">완등 ${doneCount} / ${total}</p>
          </div>
          <div
            class="progress-track"
            role="progressbar"
            aria-label="100대 명산 완등 진행률"
            aria-valuenow="${doneCount}"
            aria-valuemin="0"
            aria-valuemax="${total}"
          >
            <div class="progress-fill" style="width: ${pct}%"></div>
          </div>
        </div>
        <div class="trail-actions">
          <button type="button" class="btn-outline" data-trail-action="toggle-export">
            ${icon("download", "icon-sm")} 기록 내보내기
          </button>
          <button type="button" class="btn-outline" data-trail-action="toggle-import">
            ${icon("upload", "icon-sm")} 기록 가져오기
          </button>
          ${
            doneCount > 0
              ? `<button type="button" class="btn-outline btn-danger-outline" data-trail-action="clear-all">기록 초기화</button>`
              : ""
          }
        </div>
      </div>

      <div class="trail-grid">
        <div class="trail-box">
          <h3 class="trail-box-title">지역별 완등</h3>
          ${
            regionList.length > 0
              ? `<ul class="region-chips">${regionList
                  .map(
                    ([reg, cnt]) =>
                      `<li><span class="region-chip">${esc(reg)} <strong class="mono">${cnt}</strong></span></li>`
                  )
                  .join("")}</ul>`
              : `<p class="muted-text">아직 완등 기록이 없습니다. 아래 명산 카드를 열어 첫 완등을 기록해 보세요.</p>`
          }
        </div>
        <div class="trail-box">
          <h3 class="trail-box-title">최근 완등 5건</h3>
          ${
            recentFive.length > 0
              ? `<ul class="recent-list">${recentFive
                  .map(
                    (item) => `
                  <li class="recent-item">
                    <button type="button" class="recent-btn" data-open-drawer="${esc(item.id)}">
                      <span class="recent-name">${esc(item.mountain.name)}</span>
                      <span class="recent-date mono">${esc(item.date || "-")}</span>
                    </button>
                    ${item.memo ? `<p class="recent-memo">${esc(item.memo)}</p>` : ""}
                  </li>`
                  )
                  .join("")}</ul>`
              : `<p class="muted-text">완등 날짜와 200자 메모가 브라우저에 안전하게 저장됩니다.</p>`
          }
        </div>
      </div>

      ${
        ioOpen
          ? `
        <div class="trail-io-panel" id="trail-io-panel">
          <div class="trail-io-head">
            <label for="trail-io-textarea" class="trail-io-label">
              ${state.trailIoMode === "export" ? "완등 기록 내보내기 (JSON)" : "완등 기록 가져오기 (JSON 붙여넣기 → 검증 후 병합)"}
            </label>
            <button type="button" class="btn-icon-sm" data-trail-action="close-io" aria-label="내보내기·가져오기 닫기">
              ${icon("x", "icon-sm")}
            </button>
          </div>
          <textarea
            id="trail-io-textarea"
            class="trail-io-textarea mono"
            rows="6"
            placeholder='{"seoraksan": {"completed": true, "date": "2026-05-01", "memo": "대청봉 완등"}}'
            ${state.trailIoMode === "export" ? "readonly" : ""}
          >${esc(state.trailIoText || "")}</textarea>
          <div class="trail-io-footer">
            <div class="trail-io-btns">
              ${
                state.trailIoMode === "export"
                  ? `<button type="button" class="btn-primary-sm" data-trail-action="copy-json">${icon("copy", "icon-sm")} JSON 복사</button>`
                  : `<button type="button" class="btn-primary-sm" data-trail-action="import-json">${icon("upload", "icon-sm")} 검증 후 병합</button>`
              }
            </div>
            <p class="trail-io-msg" aria-live="polite">${esc(state.trailIoMessage || "")}</p>
          </div>
        </div>
      `
          : ""
      }
    </div>
  `;
}

/**
 * 100대 명산 필터 바를 렌더링합니다.
 * @param {object} filters
 * @param {string} sortBy
 * @param {string[]} regions
 */
export function renderFilterOptions(regions, selectedRegion) {
  return [
    `<option value="전체"${selectedRegion === "전체" ? " selected" : ""}>전체 시·도</option>`,
    ...regions.map(
      (r) =>
        `<option value="${esc(r)}"${selectedRegion === r ? " selected" : ""}>${esc(r)}</option>`
    ),
  ].join("");
}

/**
 * 명산 카드 1장을 렌더링합니다.
 * @param {object} m
 * @param {boolean} isCompleted
 */
export function renderMountainCard(m, isCompleted) {
  const hasImg = Boolean(m.image && m.image.src);
  const diffLabel = m.difficulty || "코스 정보 없음";
  const themeTags = (m.themes || [])
    .slice(0, 3)
    .map((t) => `<span class="tag-chip">${esc(t)}</span>`)
    .join("");

  return `
    <article class="mountain-card ${isCompleted ? "is-completed" : ""}">
      <button
        type="button"
        class="card-trigger"
        data-open-drawer="${esc(m.id)}"
        aria-label="${esc(m.name)} (${esc(m.region)}, ${esc(formatElev(m.elev))}) 상세 보기"
      >
        <div class="card-media">
          ${
            hasImg
              ? `<img
                  src="${esc(m.image.src)}"
                  alt="${esc(m.name)} 전경"
                  width="${Number(m.image.width) || 800}"
                  height="${Number(m.image.height) || 600}"
                  loading="lazy"
                  decoding="async"
                  class="card-img"
                  data-fallback-mountain="${esc(m.id)}"
                />`
              : renderRidgeIllustration(m, { compact: true })
          }
          <div class="card-media-scrim">
            <div class="card-media-top">
              ${
                isCompleted
                  ? `<span class="badge-done">${icon("check", "icon-xs")} 완등</span>`
                  : `<span></span>`
              }
              <span class="badge-diff ${difficultyClass(m.difficulty)}">${esc(diffLabel)}</span>
            </div>
            <div class="card-media-bottom">
              <span class="card-elev mono">${esc(formatElev(m.elev))}</span>
              ${
                hasImg
                  ? `<span class="card-credit-mini">사진: ${esc(m.image.artist)} · ${esc(m.image.license)}</span>`
                  : ""
              }
            </div>
          </div>
        </div>

        <div class="card-body">
          <div class="card-head">
            <h3 class="card-title">${esc(m.name)}</h3>
            <span class="card-region">${esc(m.region)}</span>
          </div>
          <p class="card-addr">${esc(m.address)}</p>
          <div class="card-tags">
            ${themeTags || `<span class="tag-chip tag-muted">100대 명산</span>`}
            ${
              m.themeSource === "reason" && m.themes.length > 0
                ? `<span class="tag-source-note">선정 사유 기반</span>`
                : ""
            }
          </div>
        </div>
      </button>
    </article>
  `;
}

/**
 * 100대 명산 카드 목록 영역(빈 상태 및 더 보기 버튼 포함)을 렌더링합니다.
 */
export function renderMountainGrid(filtered, visibleCount, trailLog) {
  if (filtered.length === 0) {
    return `
      <div class="empty-state" role="status">
        ${icon("compass", "icon-lg")}
        <h3>조건에 맞는 명산이 없습니다</h3>
        <p>선택한 필터 조합에 해당하는 산이 없습니다. 조건을 완화하거나 초기화해 보세요.</p>
        <button type="button" class="btn-primary" id="btn-empty-reset">필터 초기화</button>
      </div>
    `;
  }

  const slice = filtered.slice(0, visibleCount);
  const remaining = filtered.length - slice.length;

  return `
    <div class="mountain-grid">
      ${slice
        .map((m) => renderMountainCard(m, Boolean(trailLog?.[m.id]?.completed)))
        .join("")}
    </div>
    ${
      remaining > 0
        ? `
      <div class="load-more-wrap">
        <button type="button" class="btn-outline btn-load-more" id="btn-load-more">
          더 보기 <span class="mono">(+${Math.min(24, remaining)} / ${remaining}곳 남음)</span>
        </button>
      </div>
    `
        : ""
    }
  `;
}

/**
 * 드로어 내부 고도 프로필 SVG를 컨테이너 폭에 맞춰 생성합니다.
 * @param {object} m
 * @param {number} [containerWidth=460]
 */
export function renderElevationProfileSvg(m, containerWidth = 460) {
  const pts = profile(m);
  if (pts.length < 2) return "";

  const w = Math.max(280, Math.round(containerWidth));
  const h = 190;
  const pad = { top: 24, right: 20, bottom: 32, left: 46 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const maxKm = pts[pts.length - 1].km || 1;
  const minElev = Math.max(0, Math.floor((Math.min(...pts.map((p) => p.elev)) - 100) / 100) * 100);
  const maxElev = Math.ceil((Math.max(m.elev, ...pts.map((p) => p.elev)) + 80) / 100) * 100;
  const elevSpan = Math.max(100, maxElev - minElev);

  const sx = (km) => pad.left + (km / maxKm) * plotW;
  const sy = (elev) => pad.top + plotH - ((elev - minElev) / elevSpan) * plotH;

  const linePoints = pts.map((p) => `${sx(p.km).toFixed(1)},${sy(p.elev).toFixed(1)}`).join(" ");
  const areaPath =
    `M ${sx(pts[0].km).toFixed(1)} ${(pad.top + plotH).toFixed(1)} ` +
    pts.map((p) => `L ${sx(p.km).toFixed(1)} ${sy(p.elev).toFixed(1)}`).join(" ") +
    ` L ${sx(pts[pts.length - 1].km).toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`;

  const yTicks = [minElev, Math.round((minElev + maxElev) / 2), maxElev];
  const startPt = pts[0];
  const endPt = pts[pts.length - 1];

  return `
    <svg class="profile-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(m.name)} 개략 고도 프로필 그래프">
      <defs>
        <linearGradient id="prof-grad-${esc(m.id)}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#10B981" stop-opacity="0.38"/>
          <stop offset="100%" stop-color="#10B981" stop-opacity="0.03"/>
        </linearGradient>
      </defs>
      ${yTicks
        .map((val) => {
          const y = sy(val).toFixed(1);
          return `
            <line x1="${pad.left}" y1="${y}" x2="${w - pad.right}" y2="${y}" class="chart-grid-line"/>
            <text x="${pad.left - 8}" y="${Number(y) + 4}" text-anchor="end" class="chart-axis-text mono">${val}m</text>
          `;
        })
        .join("")}
      <path d="${areaPath}" fill="url(#prof-grad-${esc(m.id)})"/>
      <polyline points="${linePoints}" fill="none" stroke="#10B981" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${sx(startPt.km).toFixed(1)}" cy="${sy(startPt.elev).toFixed(1)}" r="4.5" fill="#F97316"/>
      <circle cx="${sx(endPt.km).toFixed(1)}" cy="${sy(endPt.elev).toFixed(1)}" r="5" fill="#10B981"/>
      <text x="${sx(startPt.km).toFixed(1)}" y="${h - 10}" text-anchor="start" class="chart-axis-text mono">0 km (${startPt.elev}m)</text>
      <text x="${sx(endPt.km).toFixed(1)}" y="${h - 10}" text-anchor="end" class="chart-axis-text mono">${endPt.km} km (${endPt.elev}m)</text>
    </svg>
  `;
}

/**
 * 산 상세 우측 드로어(<dialog>) 내부 콘텐츠를 렌더링합니다.
 */
export function renderDrawerContent(m, state) {
  if (!m) return "";

  const hasImg = Boolean(m.image && m.image.src);
  const logEntry = state.trailLog?.[m.id] || {
    completed: false,
    date: localDateISO(),
    memo: "",
  };
  const checkedGear = new Set(state.gearChecked?.[m.id] || []);
  const checklist = m.hasCourse ? getGearChecklist(m, GEAR) : [];
  const checkedCount = checklist.filter((g) => checkedGear.has(g.id)).length;
  const gearPct = checklist.length > 0 ? Math.round((checkedCount / checklist.length) * 100) : 0;

  return `
    <div class="drawer-header">
      <div class="drawer-title-group">
        <span class="drawer-region-pill">${esc(m.region)}</span>
        <h2 id="drawer-title" class="drawer-title">${esc(m.name)}</h2>
      </div>
      <button type="button" class="btn-icon" data-close-drawer aria-label="상세 드로어 닫기">
        ${icon("x")}
      </button>
    </div>

    <div class="drawer-body">
      <figure class="drawer-figure">
        <div class="drawer-media">
          ${
            hasImg
              ? `<img
                  src="${esc(m.image.src)}"
                  alt="${esc(m.name)} 대표 사진"
                  width="${Number(m.image.width) || 800}"
                  height="${Number(m.image.height) || 600}"
                  decoding="async"
                  class="drawer-img"
                  data-fallback-mountain="${esc(m.id)}"
                />`
              : renderRidgeIllustration(m)
          }
        </div>
        ${
          hasImg
            ? `
          <figcaption class="drawer-credit">
            사진: <strong>${esc(m.image.artist)}</strong> /
            <a href="${esc(m.image.licenseUrl)}" target="_blank" rel="noopener noreferrer">${esc(m.image.license)}</a> /
            <a href="${esc(m.image.page)}" target="_blank" rel="noopener noreferrer">위키미디어 공용</a>
          </figcaption>
        `
            : `<figcaption class="drawer-credit">위키미디어 공용 실사 사진 미확보로 고도 기반 개략 능선 일러스트를 표시합니다.</figcaption>`
        }
      </figure>

      <div class="drawer-summary">
        <div class="drawer-elev-row">
          <span class="drawer-elev mono">${esc(formatElev(m.elev))}</span>
          <span class="badge-diff ${difficultyClass(m.difficulty)}">${esc(m.difficulty || "코스 정보 없음")}</span>
        </div>
        <p class="drawer-address">${icon("map-pin", "icon-sm")} ${esc(m.address)}</p>
        <div class="drawer-tags">
          ${(m.themes || []).map((t) => `<span class="tag-chip">${esc(t)}</span>`).join("")}
          ${
            m.themeSource === "reason" && m.themes.length > 0
              ? `<span class="tag-source-note">선정 사유 기반</span>`
              : ""
          }
        </div>
        <div class="drawer-ext-links">
          <a href="${esc(m.wikiUrl)}" target="_blank" rel="noopener noreferrer" class="ext-link-btn">
            위키백과 (${esc(m.wikiTitle)}) ${icon("external", "icon-xs")}
          </a>
          <a href="${esc(m.detailUrl)}" target="_blank" rel="noopener noreferrer" class="ext-link-btn">
            산림청 상세 페이지 ${icon("external", "icon-xs")}
          </a>
        </div>
      </div>

      <section class="drawer-section">
        <h3 class="drawer-sec-title">산림청 선정 사유 · 특징</h3>
        <p class="drawer-reason">${esc(m.reason || "산림청 선정 사유 원문이 제공되지 않았습니다.")}</p>
      </section>

      <section class="drawer-section drawer-trail-sec">
        <h3 class="drawer-sec-title">${icon("check-circle", "icon-sm icon-mint")} 나의 완등 기록</h3>
        <div class="trail-form">
          <label class="trail-check-label">
            <input
              type="checkbox"
              id="drawer-completed"
              data-trail-field="completed"
              data-mountain-id="${esc(m.id)}"
              ${logEntry.completed ? "checked" : ""}
            />
            <span>이 산을 완등했습니다</span>
          </label>
          <div class="trail-form-row">
            <label for="drawer-date" class="field-label">완등 날짜</label>
            <input
              type="date"
              id="drawer-date"
              class="input-control mono"
              data-trail-field="date"
              data-mountain-id="${esc(m.id)}"
              value="${esc(logEntry.date || localDateISO())}"
            />
          </div>
          <div class="trail-form-row">
            <div class="memo-label-row">
              <label for="drawer-memo" class="field-label">산행 메모</label>
              <span class="memo-count mono" id="drawer-memo-count">${(logEntry.memo || "").length} / 200</span>
            </div>
            <textarea
              id="drawer-memo"
              class="input-control"
              rows="3"
              maxlength="200"
              placeholder="날씨, 소요 시간, 인상 깊었던 풍경 등을 200자 이내로 남겨보세요."
              data-trail-field="memo"
              data-mountain-id="${esc(m.id)}"
            >${esc(logEntry.memo || "")}</textarea>
          </div>
        </div>
      </section>

      ${
        m.hasCourse
          ? `
        <section class="drawer-section">
          <h3 class="drawer-sec-title">${icon("route", "icon-sm")} 대표 코스 및 핵심 수치</h3>
          <p class="drawer-route-path"><strong>대표 코스(편도):</strong> ${esc(m.route)}</p>
          ${m.peak ? `<p class="drawer-peak-note">정상/종점: ${esc(m.peak)}</p>` : ""}
          ${m.note ? `<p class="drawer-caution">${icon("alert", "icon-sm")} ${esc(m.note)}</p>` : ""}

          <dl class="stat-grid-6">
            <div class="stat-cell">
              <dt>정상 고도</dt>
              <dd class="mono">${esc(formatElev(m.elev))}</dd>
            </div>
            <div class="stat-cell">
              <dt>편도 거리 (개략)</dt>
              <dd class="mono">${m.distanceKm} km</dd>
            </div>
            <div class="stat-cell">
              <dt>편도 시간 (개략)</dt>
              <dd class="mono">${esc(formatDuration(m.durationH))}</dd>
            </div>
            <div class="stat-cell">
              <dt>누적 상승 (개략)</dt>
              <dd class="mono">+${m.ascentApprox.toLocaleString("ko-KR")} m</dd>
            </div>
            <div class="stat-cell">
              <dt>출발 고도 (개략)</dt>
              <dd class="mono">${m.startElev.toLocaleString("ko-KR")} m</dd>
            </div>
            <div class="stat-cell">
              <dt>난이도</dt>
              <dd>${esc(m.difficulty)}</dd>
            </div>
          </dl>
        </section>

        <section class="drawer-section">
          <div class="sec-head-inline">
            <h3 class="drawer-sec-title">고도 프로필 (개략 곡선)</h3>
            ${
              m.id === "mudeungsan"
                ? `<span class="sec-sub-note">종점 서석대 1,100 m 기준</span>`
                : `<span class="sec-sub-note">출발 ${m.startElev} m → 정상 ${m.endElev} m</span>`
            }
          </div>
          <div class="profile-chart-box" id="drawer-profile-container" data-mountain-id="${esc(m.id)}">
            ${renderElevationProfileSvg(m, 440)}
          </div>
        </section>

        <section class="drawer-section">
          <div class="sec-head-inline">
            <h3 class="drawer-sec-title">산행 준비물 체크리스트</h3>
            <span class="gear-progress mono" id="gear-progress-text">${checkedCount}/${checklist.length}</span>
          </div>
          <div class="progress-track progress-sm" role="progressbar" aria-valuenow="${checkedCount}" aria-valuemin="0" aria-valuemax="${checklist.length}">
            <div class="progress-fill" id="gear-progress-bar" style="width: ${gearPct}%"></div>
          </div>
          <ul class="gear-list">
            ${checklist
              .map(
                (item) => `
              <li class="gear-item">
                <label class="gear-label">
                  <input
                    type="checkbox"
                    data-gear-id="${esc(item.id)}"
                    data-mountain-id="${esc(m.id)}"
                    ${checkedGear.has(item.id) ? "checked" : ""}
                  />
                  <span>${esc(item.label)}</span>
                  ${
                    item.group !== "기본"
                      ? `<span class="gear-group-tag">${esc(item.group)}</span>`
                      : ""
                  }
                </label>
              </li>
            `
              )
              .join("")}
          </ul>
        </section>
      `
          : `
        <section class="drawer-section">
          <div class="no-course-box">
            <h3>코스 정보 없음</h3>
            <p>코스 정보 없음: 국립공원공단·지자체 탐방로 안내를 확인하세요.</p>
            <a href="#seasons-guide" class="btn-outline-sm" data-jump-seasons>계절별 안전 수칙·장비 보기</a>
          </div>
        </section>
      `
      }
    </div>
  `;
}

/**
 * 고도·기상 시뮬레이터 결과(수치, 공식, 경고, 고도-기온 SVG 그래프)를 렌더링합니다.
 * @param {object} sim
 */
export function renderSimulatorOutput(sim) {
  const { startElev, startTemp, targetElev, windMs, lapse } = sim;
  const targetTemp = tempAt(startTemp, startElev, targetElev, lapse);
  const wc = windChill(targetTemp, windMs);
  const effectiveCold = wc !== null ? Math.min(targetTemp, wc) : targetTemp;

  let alertHtml = "";
  if (effectiveCold <= -10) {
    alertHtml = `
      <div class="sim-alert sim-alert-danger" role="alert">
        ${icon("alert", "icon-sm")}
        <span><strong>극한 한파 경고 (−10 °C 이하):</strong> 저체온증 및 동상 위험이 매우 높습니다. 방풍·우모 보온 의류와 안면 보호 장비를 갖추세요.</span>
      </div>
    `;
  } else if (effectiveCold <= 0) {
    alertHtml = `
      <div class="sim-alert sim-alert-warn" role="alert">
        ${icon("alert", "icon-sm")}
        <span><strong>결빙·영하 주의 (0 °C 이하):</strong> 정상부 결빙 및 상고대 가능성이 높습니다. 아이젠과 보온 장비를 준비하세요.</span>
      </div>
    `;
  } else {
    alertHtml = `
      <div class="sim-alert sim-alert-safe" role="status">
        ${icon("check-circle", "icon-sm")}
        <span><strong>영상 구간:</strong> 다만 능선 강풍과 일몰 후 급격한 기온 하강에 대비해 방풍 재킷을 휴대하세요.</span>
      </div>
    `;
  }

  // 고도-기온 SVG 그래프 (0m ~ 2,000m)
  const w = 520;
  const h = 220;
  const pad = { top: 20, right: 24, bottom: 34, left: 48 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const tAt0 = tempAt(startTemp, startElev, 0, lapse);
  const tAt2000 = tempAt(startTemp, startElev, 2000, lapse);
  const minT = Math.floor((Math.min(tAt0, tAt2000, -12, targetTemp) - 3) / 5) * 5;
  const maxT = Math.ceil((Math.max(tAt0, tAt2000, 12, targetTemp) + 3) / 5) * 5;
  const spanT = Math.max(10, maxT - minT);

  const sx = (elev) => pad.left + (elev / 2000) * plotW;
  const sy = (temp) => pad.top + plotH - ((temp - minT) / spanT) * plotH;

  const yZero = sy(0);
  const yMinus10 = sy(-10);

  return `
    <div class="sim-readout-grid">
      <div class="sim-kpi sim-kpi-main">
        <span class="sim-kpi-label">목표 고도(${targetElev.toLocaleString("ko-KR")} m) 예상 기온</span>
        <strong class="sim-kpi-value mono" id="sim-target-temp">${targetTemp.toFixed(1)} °C</strong>
      </div>
      <div class="sim-kpi">
        <span class="sim-kpi-label">체감온도 (JAG/TI)</span>
        <strong class="sim-kpi-value mono" id="sim-wind-chill">${wc !== null ? `${wc.toFixed(1)} °C` : "미적용"}</strong>
        <span class="sim-kpi-hint">
          ${wc !== null ? `풍속 ${windMs.toFixed(1)} m/s (${(windMs * 3.6).toFixed(1)} km/h)` : "T ≤ 10 °C 및 V ≥ 4.8 km/h 시 산출"}
        </span>
      </div>
    </div>

    <div class="sim-formula-box" id="sim-formula">
      <span class="sim-formula-label">계산식</span>
      <code class="mono">${startTemp.toFixed(1)} − (${targetElev.toLocaleString("ko-KR")} − ${startElev.toLocaleString("ko-KR")}) ÷ 100 × ${lapse} = ${targetTemp.toFixed(1)} °C</code>
    </div>

    ${alertHtml}

    <div class="sim-chart-wrap">
      <svg class="sim-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="고도별 예상 기온 변화 그래프">
        ${[0, 500, 1000, 1500, 2000]
          .map((e) => {
            const x = sx(e).toFixed(1);
            return `
              <line x1="${x}" y1="${pad.top}" x2="${x}" y2="${pad.top + plotH}" class="chart-grid-line"/>
              <text x="${x}" y="${h - 10}" text-anchor="middle" class="chart-axis-text mono">${e}m</text>
            `;
          })
          .join("")}

        ${
          yZero >= pad.top && yZero <= pad.top + plotH
            ? `<line x1="${pad.left}" y1="${yZero.toFixed(1)}" x2="${w - pad.right}" y2="${yZero.toFixed(1)}" class="chart-ref-zero"/>
               <text x="${pad.left - 8}" y="${(yZero + 4).toFixed(1)}" text-anchor="end" class="chart-axis-text mono">0°C</text>`
            : ""
        }
        ${
          yMinus10 >= pad.top && yMinus10 <= pad.top + plotH
            ? `<line x1="${pad.left}" y1="${yMinus10.toFixed(1)}" x2="${w - pad.right}" y2="${yMinus10.toFixed(1)}" class="chart-ref-danger"/>
               <text x="${pad.left - 8}" y="${(yMinus10 + 4).toFixed(1)}" text-anchor="end" class="chart-axis-text mono">-10°C</text>`
            : ""
        }
        <text x="${pad.left - 8}" y="${pad.top + 4}" text-anchor="end" class="chart-axis-text mono">${maxT}°C</text>
        <text x="${pad.left - 8}" y="${pad.top + plotH}" text-anchor="end" class="chart-axis-text mono">${minT}°C</text>

        <line
          x1="${sx(0).toFixed(1)}" y1="${sy(tAt0).toFixed(1)}"
          x2="${sx(2000).toFixed(1)}" y2="${sy(tAt2000).toFixed(1)}"
          stroke="#10B981" stroke-width="2.5" stroke-linecap="round"
        />
        <circle cx="${sx(startElev).toFixed(1)}" cy="${sy(startTemp).toFixed(1)}" r="5" fill="#F97316"/>
        <circle cx="${sx(targetElev).toFixed(1)}" cy="${sy(targetTemp).toFixed(1)}" r="6" fill="#10B981" stroke="var(--bg-surface)" stroke-width="2"/>
        <text x="${Math.min(w - 60, Math.max(pad.left + 20, sx(targetElev))).toFixed(1)}" y="${Math.max(pad.top + 14, sy(targetTemp) - 10).toFixed(1)}" text-anchor="middle" class="chart-point-label mono">${targetTemp.toFixed(1)}°C</text>
      </svg>
      <p class="sim-disclaimer">
        ※ 위 계산은 선형 기온 감률 기반 <strong>개략값</strong>입니다. 새벽 분지 냉기 침강 등으로 인한 <strong>기온역전</strong> 현상이나 강한 능선 바람이 있을 때 실제 기온은 계산값과 크게 다를 수 있습니다.
      </p>
    </div>
  `;
}

/**
 * 시뮬레이터 프리셋 버튼과 감률 옵션을 렌더링합니다.
 */
export function renderSimPresets(activePresetId) {
  return SIM_PRESETS.map(
    (p) => `
    <button
      type="button"
      class="preset-btn ${activePresetId === p.id ? "is-active" : ""}"
      data-sim-preset="${esc(p.id)}"
    >
      <span class="preset-name">${esc(p.name)}</span>
      <span class="preset-sub mono">${esc(p.routeHint)}</span>
    </button>
  `
  ).join("");
}

export function renderLapseOptions(selectedValue) {
  return LAPSE_OPTIONS.map(
    (opt) =>
      `<option value="${opt.value}"${Number(selectedValue) === opt.value ? " selected" : ""}>${esc(opt.label)}</option>`
  ).join("");
}

/**
 * 계절별 안전 수칙·장비 아코디언 4개를 렌더링합니다.
 */
export function renderSeasonsAccordion() {
  return SEASONS.map(
    (s, idx) => `
    <details class="season-accordion" ${idx === 0 ? "open" : ""}>
      <summary class="season-summary">
        <div>
          <span class="season-name">${esc(s.name)}</span>
          <span class="season-sub">${esc(s.subtitle)}</span>
        </div>
        ${icon("chevron-down", "icon-sm season-chevron")}
      </summary>
      <div class="season-content">
        <p class="season-desc">${esc(s.summary)}</p>
        <ul class="season-tips">
          ${s.tips.map((tip) => `<li>${esc(tip)}</li>`).join("")}
        </ul>
        <div class="season-gear-row">
          <span class="season-gear-label">필수·권장 장비:</span>
          <div class="season-gear-tags">
            ${s.gear.map((g) => `<span class="tag-chip">${esc(g)}</span>`).join("")}
          </div>
        </div>
      </div>
    </details>
  `
  ).join("");
}

/**
 * Bento Grid 갤러리(12칸)를 렌더링합니다.
 * @param {Array<{id: string, tag: string, span: string, mountain: object}>} gallery
 */
export function renderGalleryGrid(gallery) {
  return gallery
    .map((item, idx) => {
      const m = item.mountain;
      const hasImg = Boolean(m.image && m.image.src);
      return `
        <button
          type="button"
          class="bento-tile bento-${esc(item.span)}"
          data-open-lightbox="${idx}"
          aria-label="${esc(m.name)} 사진 크게 보기 (${idx + 1}/${gallery.length})"
        >
          ${
            hasImg
              ? `<img
                  src="${esc(m.image.src)}"
                  alt="${esc(m.name)} 풍경"
                  width="${Number(m.image.width) || 800}"
                  height="${Number(m.image.height) || 600}"
                  loading="lazy"
                  decoding="async"
                  class="bento-img"
                  data-fallback-mountain="${esc(m.id)}"
                />`
              : renderRidgeIllustration(m, { compact: true })
          }
          <div class="bento-scrim">
            <span class="bento-tag">${esc(item.tag)}</span>
            <strong class="bento-name">${esc(m.name)}</strong>
            <span class="bento-meta mono">${esc(formatElev(m.elev))}${hasImg ? ` · ${esc(m.image.license)}` : " · 일러스트"}</span>
          </div>
        </button>
      `;
    })
    .join("");
}

/**
 * 라이트박스(<dialog>) 내부 콘텐츠를 렌더링합니다.
 */
export function renderLightboxContent(gallery, index) {
  const item = gallery[index];
  if (!item) return "";
  const m = item.mountain;
  const hasImg = Boolean(m.image && m.image.src);

  return `
    <div class="lightbox-topbar">
      <span class="lightbox-counter mono">${index + 1} / ${gallery.length}</span>
      <button type="button" class="btn-icon lightbox-close" data-close-lightbox aria-label="라이트박스 닫기">
        ${icon("x")}
      </button>
    </div>
    <div class="lightbox-stage">
      <button type="button" class="lightbox-nav lightbox-prev" data-lightbox-step="-1" aria-label="이전 사진">
        ${icon("chevron-left")}
      </button>
      <div class="lightbox-media">
        ${
          hasImg
            ? `<img
                src="${esc(m.image.src)}"
                alt="${esc(m.name)} 확대 사진"
                width="${Number(m.image.width) || 800}"
                height="${Number(m.image.height) || 600}"
                decoding="async"
                class="lightbox-img"
                data-fallback-mountain="${esc(m.id)}"
              />`
            : renderRidgeIllustration(m)
        }
      </div>
      <button type="button" class="lightbox-nav lightbox-next" data-lightbox-step="1" aria-label="다음 사진">
        ${icon("chevron-right")}
      </button>
    </div>
    <div class="lightbox-caption">
      <div class="lightbox-caption-head">
        <strong>${esc(m.name)}</strong>
        <span class="mono">${esc(formatElev(m.elev))}</span>
        <span>· ${esc(m.region)}</span>
      </div>
      ${
        hasImg
          ? `
        <p class="lightbox-credit">
          사진: ${esc(m.image.artist)} /
          <a href="${esc(m.image.licenseUrl)}" target="_blank" rel="noopener noreferrer">${esc(m.image.license)}</a> /
          <a href="${esc(m.image.page)}" target="_blank" rel="noopener noreferrer">위키미디어 공용</a>
        </p>
      `
          : `<p class="lightbox-credit">고도 기반 개략 능선 일러스트</p>`
      }
    </div>
  `;
}

/**
 * 푸터 전체 이미지 크레딧 목록을 렌더링합니다.
 */
export function renderFooterCredits(credits) {
  return credits
    .map(
      (c) => `
    <tr>
      <td>${esc(c.name)}</td>
      <td>${esc(c.artist)}</td>
      <td><a href="${esc(c.licenseUrl)}" target="_blank" rel="noopener noreferrer">${esc(c.license)}</a></td>
      <td><a href="${esc(c.page)}" target="_blank" rel="noopener noreferrer">원본 페이지</a></td>
    </tr>
  `
    )
    .join("");
}

export { THEME_OPTIONS };
