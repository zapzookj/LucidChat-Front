/**
 * [이야기 · aichat docs/76] 숨은 입구 — 기본 꺼짐.
 *
 * 주소에 ?novel=1 을 한 번 붙이면 이 브라우저에 기억된다(localStorage). ?novel=0 으로 끈다.
 * 꺼져 있으면 라우트도 입구 카드도 없다. 서버는 따로 novel.enabled 로 막는다(꺼지면 404).
 */
const KEY = "lc.novel";

export function isNovelEnabled() {
  try {
    const q = new URLSearchParams(window.location.search).get("novel");
    if (q === "1" || q === "0") window.localStorage.setItem(KEY, q);
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
