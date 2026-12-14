/**
 * [로비 개편 R3] 새 로비 스위치 — 기본 꺼짐. (aichat docs/71 · 결정 P-6)
 * 주소에 ?lobby=1 을 한 번 붙이면 이 탭에서 새 로비로 보고, ?lobby=0 으로 종전 로비로 돌아간다.
 * 종원 확인 뒤 DEFAULT_ON 을 true 로 바꿔 배포한다. 되돌릴 때도 이 값 하나다.
 */
const KEY = "lc.lobby";
const DEFAULT_ON = true; // 2026-12-14 종원 확정 — 회원 화면 확인 뒤 켬. 끄기: ?lobby=0

function readSwitch(param, key, fallback) {
  try {
    const q = new URLSearchParams(window.location.search).get(param);
    if (q === "1" || q === "0") window.sessionStorage.setItem(key, q);
    const saved = window.sessionStorage.getItem(key);
    return saved === null ? fallback : saved === "1";
  } catch {
    return fallback;
  }
}

export function isLobby2Enabled() {
  return readSwitch("lobby", KEY, DEFAULT_ON);
}

/**
 * 플레이그라운드 탭 노출 — 기본 꺼짐. (결정 P-4)
 * 새 로비 안에서만 뜻이 있다. ?playground=1 로 이 탭에서 켜 본다.
 * 스테이지 목록을 잇는 것은 플레이그라운드 세션의 몫이다 — 여기는 탭 자리와 "준비 중" 화면까지.
 */
const PG_KEY = "lc.playground";
const PG_DEFAULT_ON = import.meta.env.VITE_PLAYGROUND_TAB === "1";

export function isPlaygroundTabEnabled() {
  return readSwitch("playground", PG_KEY, PG_DEFAULT_ON);
}
