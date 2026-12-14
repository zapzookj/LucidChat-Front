/**
 * [스토리 시뮬레이터 「만약에…」] 숨은 입구 — 기본 꺼짐. (aichat docs/73 §H-4)
 *
 * 주소에 ?sim=1 을 한 번 붙이면 이 브라우저에 기억된다(localStorage — 탭을 닫아도 남는다).
 * ?sim=0 으로 끈다. 꺼져 있으면 이 기능의 화면은 하나도 보이지 않고 sim API도 부르지 않는다.
 *
 * 다른 스위치(lc.stage · lc.lobby)는 sessionStorage다. 이것만 localStorage인 이유:
 * docs/73 §H-4 원문 — "주소에 `?sim=1`을 한 번 붙이면 그 브라우저에 기억된다(`?sim=0`으로 끔)."
 */
const KEY = "lc.sim";

export function isSimEnabled() {
  try {
    const q = new URLSearchParams(window.location.search).get("sim");
    if (q === "1" || q === "0") window.localStorage.setItem(KEY, q);
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
