/**
 * 한국 100대 명산 탐험 — 경량 상태 저장소 및 안전한 localStorage 유틸
 */

export const STORAGE_KEYS = {
  THEME: "mountain100:theme",
  GEAR: "mountain100:gear",
  TRAIL_LOG: "mountain100:trailLog",
};

/**
 * localStorage에서 JSON 값을 안전하게 읽습니다.
 * @template T
 * @param {string} key
 * @param {T} fallback
 * @returns {T}
 */
export function readStorage(key, fallback) {
  try {
    if (typeof window === "undefined" || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

/**
 * localStorage에 JSON 값을 안전하게 저장합니다.
 * @param {string} key
 * @param {unknown} value
 * @returns {boolean}
 */
export function writeStorage(key, value) {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/**
 * 간단한 발행-구독(Pub/Sub) 상태 저장소를 생성합니다.
 * @template T
 * @param {T} initialState
 */
export function createStore(initialState) {
  const clone = (obj) =>
    typeof structuredClone === "function"
      ? structuredClone(obj)
      : JSON.parse(JSON.stringify(obj));

  const snapshot = clone(initialState);
  let state = clone(initialState);
  const listeners = new Set();

  return {
    /** 현재 상태를 반환합니다. */
    get() {
      return state;
    },

    /**
     * 상태를 부분 병합하거나 업데이터 함수로 갱신합니다.
     * @param {Partial<T> | ((prev: T) => Partial<T>)} patchOrUpdater
     */
    set(patchOrUpdater) {
      const prev = state;
      const patch =
        typeof patchOrUpdater === "function"
          ? patchOrUpdater(prev)
          : patchOrUpdater;
      if (!patch || typeof patch !== "object") return state;
      state = { ...prev, ...patch };
      for (const fn of listeners) {
        fn(state, prev);
      }
      return state;
    },

    /**
     * 상태 변경 구독을 등록하고 해제 함수를 반환합니다.
     * @param {(next: T, prev: T) => void} listener
     */
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /** 상태를 초기 스냅샷으로 되돌립니다. */
    reset() {
      const prev = state;
      state = clone(snapshot);
      for (const fn of listeners) {
        fn(state, prev);
      }
      return state;
    },
  };
}
