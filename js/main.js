/**
 * 한국 100대 명산 탐험 — 앱 부트스트랩, 이벤트·효과 제어
 */

import {
  filterMountains,
  sortMountains,
  getGearChecklist,
  localDateISO,
  validateTrailLogImport,
} from "./logic.js";
import { createStore, readStorage, writeStorage, STORAGE_KEYS } from "./store.js";
import { loadAppData, GEAR, SIM_PRESETS } from "./data.js";
import {
  renderHeroRidges,
  renderHeroWidget,
  renderTrailLogPanel,
  renderFilterOptions,
  renderMountainGrid,
  renderDrawerContent,
  renderElevationProfileSvg,
  renderSimulatorOutput,
  renderSimPresets,
  renderLapseOptions,
  renderSeasonsAccordion,
  renderGalleryGrid,
  renderLightboxContent,
  renderFooterCredits,
  renderRidgeIllustration,
} from "./components.js";

const DEFAULT_FILTERS = {
  region: "전체",
  elevBand: "전체",
  difficulty: "전체",
  theme: "전체",
  query: "",
  completed: "전체",
};

const DEFAULT_SIM = {
  presetId: "seoraksan",
  startElev: 420,
  startTemp: 12,
  targetElev: 1708,
  windMs: 6,
  lapse: 0.6,
};

function getInitialTheme() {
  const saved = readStorage(STORAGE_KEYS.THEME, null);
  if (saved === "dark" || saved === "light") return saved;
  if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

async function init() {
  const store = createStore({
    theme: getInitialTheme(),
    heroTab: "hallasan",
    heroWeather: {},
    filters: { ...DEFAULT_FILTERS },
    sortBy: "elev-desc",
    visibleCount: 24,
    activeDrawerId: null,
    activeLightboxIndex: null,
    gearChecked: readStorage(STORAGE_KEYS.GEAR, {}),
    trailLog: readStorage(STORAGE_KEYS.TRAIL_LOG, {}),
    trailIoOpen: false,
    trailIoMode: "export",
    trailIoText: "",
    trailIoMessage: "",
    sim: { ...DEFAULT_SIM },
  });

  // 초기 테마 즉시 적용
  applyTheme(store.get().theme);

  // 정적 SVG 배경 및 아코디언 먼저 마운트
  const heroBg = document.getElementById("hero-ridges-bg");
  if (heroBg) heroBg.innerHTML = renderHeroRidges();

  const seasonsRoot = document.getElementById("seasons-accordion-root");
  if (seasonsRoot) seasonsRoot.innerHTML = renderSeasonsAccordion();

  let appData;
  try {
    appData = await loadAppData();
  } catch {
    const gridRoot = document.getElementById("mountain-grid-root");
    if (gridRoot) {
      gridRoot.innerHTML = `
        <div class="empty-state" role="alert">
          <h3>데이터를 불러올 수 없습니다</h3>
          <p>로컬 HTTP 서버(<code>py -m http.server 8000</code>) 환경에서 열어 주세요.</p>
        </div>
      `;
    }
    return;
  }

  const validIds = new Set(appData.mountains.map((m) => m.id));

  // 깨진 이미지 발생 시 즉시 SVG 능선 일러스트로 대체 (AC6)
  document.addEventListener(
    "error",
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLImageElement)) return;
      const mid = target.dataset.fallbackMountain;
      if (!mid) return;
      const m = appData.byId.get(mid);
      if (!m) return;
      const isCompact =
        target.classList.contains("card-img") ||
        target.classList.contains("bento-img");
      const wrap = document.createElement("div");
      wrap.innerHTML = renderRidgeIllustration(m, { compact: isCompact });
      const fallback = wrap.firstElementChild;
      if (fallback && target.parentNode) {
        target.replaceWith(fallback);
      }
    },
    true
  );

  // DOM 참조
  const heroWidgetRoot = document.getElementById("hero-widget-root");
  const trailLogRoot = document.getElementById("trail-log-root");
  const regionSelect = document.getElementById("filter-region");
  const elevSelect = document.getElementById("filter-elev");
  const diffSelect = document.getElementById("filter-difficulty");
  const themeSelect = document.getElementById("filter-theme");
  const compSelect = document.getElementById("filter-completed");
  const sortSelect = document.getElementById("filter-sort");
  const queryInput = document.getElementById("filter-query");
  const resultCountEl = document.getElementById("result-count");
  const gridRoot = document.getElementById("mountain-grid-root");
  const drawerEl = document.getElementById("mountain-drawer");
  const drawerContent = document.getElementById("drawer-content");
  const simPresetsRoot = document.getElementById("sim-presets-root");
  const simLapseSelect = document.getElementById("sim-lapse");
  const simOutputRoot = document.getElementById("sim-output-root");
  const galleryRoot = document.getElementById("gallery-grid-root");
  const lightboxEl = document.getElementById("lightbox-dialog");
  const lightboxContent = document.getElementById("lightbox-content");
  const footerCreditsBody = document.getElementById("footer-credits-tbody");
  const footerCreditsCount = document.getElementById("footer-credits-count");

  let lastDrawerTrigger = null;
  let lastLightboxTrigger = null;
  let profileResizeObserver = null;

  // 초기 옵션 채우기
  if (regionSelect) {
    regionSelect.innerHTML = renderFilterOptions(appData.regions, "전체");
  }
  if (simLapseSelect) {
    simLapseSelect.innerHTML = renderLapseOptions(store.get().sim.lapse);
  }
  if (galleryRoot) {
    galleryRoot.innerHTML = renderGalleryGrid(appData.gallery);
  }
  if (footerCreditsBody) {
    footerCreditsBody.innerHTML = renderFooterCredits(appData.credits);
  }
  if (footerCreditsCount) {
    footerCreditsCount.textContent = `${appData.credits.length}건`;
  }

  // 렌더링 함수들
  function renderHero() {
    if (heroWidgetRoot) {
      heroWidgetRoot.innerHTML = renderHeroWidget(store.get(), appData.byId);
    }
  }

  function renderTrailLog() {
    if (trailLogRoot) {
      trailLogRoot.innerHTML = renderTrailLogPanel(
        store.get(),
        appData.mountains,
        appData.byId
      );
    }
  }

  function renderExplore() {
    const s = store.get();
    const filtered = filterMountains(appData.mountains, s.filters, s.trailLog);
    const sorted = sortMountains(filtered, s.sortBy);
    if (resultCountEl) {
      resultCountEl.textContent = `${appData.mountains.length}곳 중 ${sorted.length}곳`;
    }
    if (gridRoot) {
      gridRoot.innerHTML = renderMountainGrid(sorted, s.visibleCount, s.trailLog);
    }
  }

  function syncSimInputs() {
    const sim = store.get().sim;
    const bindings = [
      ["sim-start-elev", "sim-start-elev-val", sim.startElev, `${sim.startElev.toLocaleString("ko-KR")} m`],
      ["sim-start-temp", "sim-start-temp-val", sim.startTemp, `${sim.startTemp.toFixed(1)} °C`],
      ["sim-target-elev", "sim-target-elev-val", sim.targetElev, `${sim.targetElev.toLocaleString("ko-KR")} m`],
      ["sim-wind", "sim-wind-val", sim.windMs, `${sim.windMs.toFixed(1)} m/s`],
    ];
    for (const [inputId, valId, rawVal, formatted] of bindings) {
      const inp = document.getElementById(inputId);
      const out = document.getElementById(valId);
      if (inp && Number(inp.value) !== Number(rawVal)) inp.value = String(rawVal);
      if (out) out.textContent = formatted;
    }
    if (simLapseSelect && Number(simLapseSelect.value) !== Number(sim.lapse)) {
      simLapseSelect.value = String(sim.lapse);
    }
    if (simPresetsRoot) {
      simPresetsRoot.innerHTML = renderSimPresets(sim.presetId);
    }
    if (simOutputRoot) {
      simOutputRoot.innerHTML = renderSimulatorOutput(sim);
    }
  }

  // Open-Meteo 실시간 정상 기상 조회 (5초 타임아웃, 오프라인 안전 폴백)
  async function fetchHeroWeather(mountainId) {
    const m = appData.byId.get(mountainId);
    if (!m || !Number.isFinite(m.lat) || !Number.isFinite(m.lon)) return;

    const existing = store.get().heroWeather[mountainId];
    if (existing && (existing.status === "ok" || existing.status === "loading")) {
      return;
    }

    store.set((prev) => ({
      heroWeather: {
        ...prev.heroWeather,
        [mountainId]: { status: "loading" },
      },
    }));
    renderHero();

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      store.set((prev) => ({
        heroWeather: {
          ...prev.heroWeather,
          [mountainId]: { status: "offline" },
        },
      }));
      renderHero();
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const url =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${encodeURIComponent(m.lat)}` +
      `&longitude=${encodeURIComponent(m.lon)}` +
      `&elevation=${encodeURIComponent(Math.round(m.elev))}` +
      `&current=temperature_2m,wind_speed_10m` +
      `&wind_speed_unit=ms&timezone=Asia%2FSeoul`;

    try {
      const resp = await fetch(url, { signal: controller.signal });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      const cur = json.current;
      if (!cur || typeof cur.temperature_2m !== "number") {
        throw new Error("Invalid weather payload");
      }
      const timeStr = typeof cur.time === "string" ? cur.time.replace("T", " ") : "";
      store.set((prev) => ({
        heroWeather: {
          ...prev.heroWeather,
          [mountainId]: {
            status: "ok",
            temp: cur.temperature_2m,
            windMs: typeof cur.wind_speed_10m === "number" ? cur.wind_speed_10m : 0,
            timeLabel: timeStr || "방금",
          },
        },
      }));
    } catch {
      store.set((prev) => ({
        heroWeather: {
          ...prev.heroWeather,
          [mountainId]: { status: "offline" },
        },
      }));
    } finally {
      window.clearTimeout(timer);
      renderHero();
    }
  }

  // 드로어 열기 / 닫기 + ResizeObserver 고도 프로필 반응형
  function openDrawer(mountainId, triggerEl) {
    const m = appData.byId.get(mountainId);
    if (!m || !drawerEl || !drawerContent) return;

    lastDrawerTrigger = triggerEl || document.activeElement;
    store.set({ activeDrawerId: mountainId });
    drawerContent.innerHTML = renderDrawerContent(m, store.get());

    if (!drawerEl.open) {
      drawerEl.showModal();
    }

    // 고도 프로필 ResizeObserver 연결
    if (profileResizeObserver) {
      profileResizeObserver.disconnect();
      profileResizeObserver = null;
    }
    const profileBox = document.getElementById("drawer-profile-container");
    if (profileBox && m.hasCourse && typeof ResizeObserver !== "undefined") {
      let lastWidth = Math.round(profileBox.clientWidth);
      let rafId = 0;
      profileResizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const width = Math.round(entry.contentRect.width);
          if (width > 120 && Math.abs(width - lastWidth) >= 2) {
            lastWidth = width;
            window.cancelAnimationFrame(rafId);
            rafId = window.requestAnimationFrame(() => {
              if (profileBox.isConnected) {
                profileBox.innerHTML = renderElevationProfileSvg(m, width);
              }
            });
          }
        }
      });
      profileResizeObserver.observe(profileBox);
    }

    const closeBtn = drawerContent.querySelector("[data-close-drawer]");
    if (closeBtn instanceof HTMLElement) {
      closeBtn.focus();
    }
  }

  function closeDrawer() {
    if (drawerEl && drawerEl.open) {
      drawerEl.close();
    }
  }

  if (drawerEl) {
    drawerEl.addEventListener("close", () => {
      if (profileResizeObserver) {
        profileResizeObserver.disconnect();
        profileResizeObserver = null;
      }
      store.set({ activeDrawerId: null });
      if (lastDrawerTrigger && typeof lastDrawerTrigger.focus === "function" && lastDrawerTrigger.isConnected) {
        lastDrawerTrigger.focus();
      }
      lastDrawerTrigger = null;
    });

    drawerEl.addEventListener("click", (e) => {
      // 바깥(backdrop) 클릭 시 닫기
      if (e.target === drawerEl) {
        closeDrawer();
      }
    });
  }

  // 라이트박스 열기 / 이동 / 닫기 (AC10)
  function openLightbox(index, triggerEl) {
    if (!lightboxEl || !lightboxContent || appData.gallery.length === 0) return;
    const len = appData.gallery.length;
    const safeIndex = ((index % len) + len) % len;
    if (triggerEl) lastLightboxTrigger = triggerEl;
    store.set({ activeLightboxIndex: safeIndex });
    lightboxContent.innerHTML = renderLightboxContent(appData.gallery, safeIndex);
    if (!lightboxEl.open) {
      lightboxEl.showModal();
    }
  }

  function stepLightbox(delta) {
    const cur = store.get().activeLightboxIndex;
    if (cur === null) return;
    openLightbox(cur + delta, null);
  }

  if (lightboxEl) {
    lightboxEl.addEventListener("close", () => {
      store.set({ activeLightboxIndex: null });
      if (
        lastLightboxTrigger &&
        typeof lastLightboxTrigger.focus === "function" &&
        lastLightboxTrigger.isConnected
      ) {
        lastLightboxTrigger.focus();
      }
      lastLightboxTrigger = null;
    });
    lightboxEl.addEventListener("click", (e) => {
      if (e.target === lightboxEl) {
        lightboxEl.close();
      }
    });
  }

  document.addEventListener("keydown", (e) => {
    if (lightboxEl && lightboxEl.open) {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepLightbox(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        stepLightbox(1);
      }
    }
  });

  // 필터 초기화 헬퍼
  function resetFilters() {
    store.set({ filters: { ...DEFAULT_FILTERS }, visibleCount: 24 });
    if (regionSelect) regionSelect.value = "전체";
    if (elevSelect) elevSelect.value = "전체";
    if (diffSelect) diffSelect.value = "전체";
    if (themeSelect) themeSelect.value = "전체";
    if (compSelect) compSelect.value = "전체";
    if (queryInput) queryInput.value = "";
    renderExplore();
  }

  // 검색 150ms 디바운스
  let searchTimer = null;
  if (queryInput) {
    queryInput.addEventListener("input", () => {
      window.clearTimeout(searchTimer);
      searchTimer = window.setTimeout(() => {
        store.set((prev) => ({
          filters: { ...prev.filters, query: queryInput.value },
          visibleCount: 24,
        }));
        renderExplore();
      }, 150);
    });
  }

  // 셀렉트 필터 및 정렬 바인딩
  const selectBindings = [
    [regionSelect, "region"],
    [elevSelect, "elevBand"],
    [diffSelect, "difficulty"],
    [themeSelect, "theme"],
    [compSelect, "completed"],
  ];
  for (const [el, key] of selectBindings) {
    if (!el) continue;
    el.addEventListener("change", () => {
      store.set((prev) => ({
        filters: { ...prev.filters, [key]: el.value },
        visibleCount: 24,
      }));
      renderExplore();
    });
  }
  if (sortSelect) {
    sortSelect.addEventListener("change", () => {
      store.set({ sortBy: sortSelect.value, visibleCount: 24 });
      renderExplore();
    });
  }

  const toolbarResetBtn = document.getElementById("btn-filter-reset");
  if (toolbarResetBtn) {
    toolbarResetBtn.addEventListener("click", resetFilters);
  }

  // 시뮬레이터 입력 바인딩
  const simInputs = [
    ["sim-start-elev", "startElev"],
    ["sim-start-temp", "startTemp"],
    ["sim-target-elev", "targetElev"],
    ["sim-wind", "windMs"],
  ];
  for (const [id, field] of simInputs) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.addEventListener("input", () => {
      store.set((prev) => ({
        sim: { ...prev.sim, presetId: null, [field]: Number(el.value) },
      }));
      syncSimInputs();
    });
  }
  if (simLapseSelect) {
    simLapseSelect.addEventListener("change", () => {
      store.set((prev) => ({
        sim: { ...prev.sim, lapse: Number(simLapseSelect.value) },
      }));
      syncSimInputs();
    });
  }

  // 드로어 내부 완등 기록 & 준비물 체크리스트 이벤트
  if (drawerContent) {
    drawerContent.addEventListener("change", (e) => {
      const target = e.target;
      if (!(target instanceof HTMLInputElement)) return;

      // 준비물 체크리스트
      if (target.dataset.gearId && target.dataset.mountainId) {
        const mid = target.dataset.mountainId;
        const gid = target.dataset.gearId;
        const m = appData.byId.get(mid);
        if (!m) return;

        const prevChecked = new Set(store.get().gearChecked[mid] || []);
        if (target.checked) prevChecked.add(gid);
        else prevChecked.delete(gid);

        const nextGear = {
          ...store.get().gearChecked,
          [mid]: [...prevChecked],
        };
        store.set({ gearChecked: nextGear });
        writeStorage(STORAGE_KEYS.GEAR, nextGear);

        const total = getGearChecklist(m, GEAR).length;
        const done = [...prevChecked].filter((id) =>
          getGearChecklist(m, GEAR).some((g) => g.id === id)
        ).length;
        const progText = document.getElementById("gear-progress-text");
        const progBar = document.getElementById("gear-progress-bar");
        if (progText) progText.textContent = `${done}/${total}`;
        if (progBar) progBar.style.width = `${total > 0 ? Math.round((done / total) * 100) : 0}%`;
        return;
      }

      // 완등 체크박스 / 날짜
      if (target.dataset.trailField && target.dataset.mountainId) {
        saveDrawerTrailLog(target.dataset.mountainId);
      }
    });

    drawerContent.addEventListener("input", (e) => {
      const target = e.target;
      if (
        target instanceof HTMLTextAreaElement &&
        target.dataset.trailField === "memo" &&
        target.dataset.mountainId
      ) {
        const countEl = document.getElementById("drawer-memo-count");
        if (countEl) countEl.textContent = `${target.value.length} / 200`;
        const compEl = document.getElementById("drawer-completed");
        if (compEl instanceof HTMLInputElement && compEl.checked) {
          saveDrawerTrailLog(target.dataset.mountainId);
        }
      }
    });
  }

  function saveDrawerTrailLog(mountainId) {
    const compEl = document.getElementById("drawer-completed");
    const dateEl = document.getElementById("drawer-date");
    const memoEl = document.getElementById("drawer-memo");
    if (!(compEl instanceof HTMLInputElement)) return;

    const nextLog = { ...store.get().trailLog };
    if (compEl.checked) {
      const dateVal =
        dateEl instanceof HTMLInputElement && dateEl.value
          ? dateEl.value
          : localDateISO();
      if (dateEl instanceof HTMLInputElement && !dateEl.value) {
        dateEl.value = dateVal;
      }
      const memoVal =
        memoEl instanceof HTMLTextAreaElement ? memoEl.value.slice(0, 200) : "";
      nextLog[mountainId] = {
        completed: true,
        date: dateVal,
        memo: memoVal,
      };
    } else {
      delete nextLog[mountainId];
    }

    store.set({ trailLog: nextLog });
    writeStorage(STORAGE_KEYS.TRAIL_LOG, nextLog);
    renderTrailLog();
    renderExplore();
  }

  // 전역 클릭 위임
  document.addEventListener("click", async (e) => {
    const el = e.target instanceof Element ? e.target.closest("[data-open-drawer], [data-close-drawer], [data-hero-tab], [data-sim-preset], [data-open-lightbox], [data-close-lightbox], [data-lightbox-step], [data-trail-action], [data-jump-seasons], #btn-load-more, #btn-empty-reset") : null;
    if (!el) return;

    if (el.hasAttribute("data-open-drawer")) {
      const mid = el.getAttribute("data-open-drawer");
      if (mid) openDrawer(mid, el);
      return;
    }

    if (el.hasAttribute("data-close-drawer")) {
      closeDrawer();
      return;
    }

    if (el.hasAttribute("data-jump-seasons")) {
      closeDrawer();
      return;
    }

    if (el.hasAttribute("data-hero-tab")) {
      const tabId = el.getAttribute("data-hero-tab");
      if (tabId) {
        store.set({ heroTab: tabId });
        renderHero();
        fetchHeroWeather(tabId);
      }
      return;
    }

    if (el.hasAttribute("data-sim-preset")) {
      const pid = el.getAttribute("data-sim-preset");
      const preset = SIM_PRESETS.find((p) => p.id === pid);
      if (preset) {
        store.set((prev) => ({
          sim: {
            ...prev.sim,
            presetId: preset.id,
            startElev: preset.startElev,
            targetElev: preset.targetElev,
            startTemp: preset.startTemp,
            windMs: preset.windMs,
          },
        }));
        syncSimInputs();
      }
      return;
    }

    if (el.hasAttribute("data-open-lightbox")) {
      const idx = Number(el.getAttribute("data-open-lightbox"));
      openLightbox(idx, el);
      return;
    }

    if (el.hasAttribute("data-close-lightbox")) {
      if (lightboxEl && lightboxEl.open) lightboxEl.close();
      return;
    }

    if (el.hasAttribute("data-lightbox-step")) {
      const step = Number(el.getAttribute("data-lightbox-step"));
      stepLightbox(step);
      return;
    }

    if (el.id === "btn-load-more") {
      store.set((prev) => ({ visibleCount: prev.visibleCount + 24 }));
      renderExplore();
      return;
    }

    if (el.id === "btn-empty-reset") {
      resetFilters();
      return;
    }

    if (el.hasAttribute("data-trail-action")) {
      const action = el.getAttribute("data-trail-action");
      if (action === "toggle-export") {
        const jsonText = JSON.stringify(store.get().trailLog, null, 2);
        store.set({
          trailIoOpen: true,
          trailIoMode: "export",
          trailIoText: jsonText,
          trailIoMessage: `총 ${Object.keys(store.get().trailLog).length}건의 완등 기록을 JSON으로 준비했습니다.`,
        });
        renderTrailLog();
      } else if (action === "toggle-import") {
        store.set({
          trailIoOpen: true,
          trailIoMode: "import",
          trailIoText: "",
          trailIoMessage: "",
        });
        renderTrailLog();
        const ta = document.getElementById("trail-io-textarea");
        if (ta instanceof HTMLElement) ta.focus();
      } else if (action === "close-io") {
        store.set({ trailIoOpen: false, trailIoMessage: "" });
        renderTrailLog();
      } else if (action === "copy-json") {
        const ta = document.getElementById("trail-io-textarea");
        const text = ta instanceof HTMLTextAreaElement ? ta.value : store.get().trailIoText;
        let copied = false;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
            copied = true;
          }
        } catch {
          copied = false;
        }
        if (!copied && ta instanceof HTMLTextAreaElement) {
          ta.select();
          try {
            copied = document.execCommand("copy");
          } catch {
            copied = false;
          }
        }
        store.set({
          trailIoMessage: copied
            ? "클립보드에 복사했습니다."
            : "자동 복사가 차단되었습니다. 텍스트 영역을 직접 선택해 복사해 주세요.",
        });
        renderTrailLog();
      } else if (action === "import-json") {
        const ta = document.getElementById("trail-io-textarea");
        const raw = ta instanceof HTMLTextAreaElement ? ta.value : "";
        const res = validateTrailLogImport(raw, validIds);
        if (!res.ok) {
          store.set({
            trailIoText: raw,
            trailIoMessage: res.error || "가져오기에 실패했습니다.",
          });
          renderTrailLog();
          return;
        }
        const merged = { ...store.get().trailLog, ...res.records };
        store.set({
          trailLog: merged,
          trailIoText: raw,
          trailIoMessage: `${res.count}건의 완등 기록을 검증 후 병합했습니다.`,
        });
        writeStorage(STORAGE_KEYS.TRAIL_LOG, merged);
        renderTrailLog();
        renderExplore();
      } else if (action === "clear-all") {
        store.set({
          trailLog: {},
          trailIoMessage: "저장된 완등 기록을 초기화했습니다.",
        });
        writeStorage(STORAGE_KEYS.TRAIL_LOG, {});
        renderTrailLog();
        renderExplore();
      }
    }
  });

  // 다크 모드 토글
  const themeToggleBtn = document.getElementById("btn-theme-toggle");
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener("click", () => {
      const next = store.get().theme === "dark" ? "light" : "dark";
      store.set({ theme: next });
      writeStorage(STORAGE_KEYS.THEME, next);
      applyTheme(next);
    });
  }

  // 모바일 햄버거 메뉴 (760px 이하)
  const navToggleBtn = document.getElementById("btn-nav-toggle");
  const navMenu = document.getElementById("primary-nav");
  if (navToggleBtn && navMenu) {
    const closeNav = () => {
      navMenu.classList.remove("is-open");
      navToggleBtn.setAttribute("aria-expanded", "false");
    };
    navToggleBtn.addEventListener("click", () => {
      const open = navMenu.classList.toggle("is-open");
      navToggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    navMenu.addEventListener("click", (e) => {
      if (e.target instanceof Element && e.target.closest("a")) {
        closeNav();
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && navMenu.classList.contains("is-open")) {
        closeNav();
        navToggleBtn.focus();
      }
    });
  }

  // 온라인/오프라인 상태 변화 감지 (AC13)
  window.addEventListener("offline", () => {
    const active = store.get().heroTab;
    store.set((prev) => ({
      heroWeather: { ...prev.heroWeather, [active]: { status: "offline" } },
    }));
    renderHero();
  });
  window.addEventListener("online", () => {
    const active = store.get().heroTab;
    store.set((prev) => {
      const copy = { ...prev.heroWeather };
      delete copy[active];
      return { heroWeather: copy };
    });
    fetchHeroWeather(active);
  });

  // 패럴랙스 (rAF + passive + transform만 + reduced-motion 존중)
  setupParallax();

  // 초기 전체 렌더링 및 첫 탭 기상 조회
  renderHero();
  renderTrailLog();
  renderExplore();
  syncSimInputs();
  fetchHeroWeather(store.get().heroTab);
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const btn = document.getElementById("btn-theme-toggle");
  if (btn) {
    const isDark = theme === "dark";
    btn.setAttribute("aria-pressed", isDark ? "true" : "false");
    btn.setAttribute("aria-label", isDark ? "라이트 모드로 전환" : "다크 모드로 전환");
    const label = btn.querySelector(".theme-label");
    if (label) label.textContent = isDark ? "라이트" : "다크";
  }
}

function setupParallax() {
  const prefersReduced =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const layers = [...document.querySelectorAll(".hero-ridge-layer")];
  if (prefersReduced || layers.length === 0) return;

  let ticking = false;
  const update = () => {
    ticking = false;
    const scrollY = window.scrollY;
    if (scrollY > 900) return;
    for (const layer of layers) {
      const speed = Number(layer.getAttribute("data-parallax-speed") || 0);
      const offset = Math.round(scrollY * speed);
      layer.style.transform = `translate3d(0, ${offset}px, 0)`;
    }
  };

  window.addEventListener(
    "scroll",
    () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    },
    { passive: true }
  );
}

init();
