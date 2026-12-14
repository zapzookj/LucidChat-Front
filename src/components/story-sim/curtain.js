import { CURTAIN, EASE_CSS } from "./motion";

/**
 * [스토리 시뮬레이터] 들어가고 나올 때의 막 (docs/73 B-6 ①·나올 때 전환).
 *
 * 가정 방과 본편 방은 주소가 달라 화면이 통째로 새로 뜬다(App의 방 열쇠). React 안에 막을 두면
 * 화면이 바뀌는 순간 같이 사라져 로딩 화면이 비친다. 그래서 document.body에 직접 붙인다 —
 * 막을 친 화면이 내리고, 새 화면이 다 뜬 뒤 releaseCurtain()으로 걷는다.
 * 새 화면이 끝내 걷지 않아도 CURTAIN.safety 뒤에는 스스로 걷힌다(갇히지 않게).
 *
 * 움직임 줄이기: 글자를 하나씩 찍지 않고 한 번에 보인다. 머무는 시간은 줄이지 않는다(읽는 시간).
 */
const TONE = {
  sim: "var(--lc-teal, #9cced4)",
  dream: "var(--lc-thought, #c9a6ff)",
  plain: "var(--lc-tx1, #c3c6d6)",
  canon: "var(--lc-tx0, #f5f3fc)",
};

let host = null;
let safetyTimer = null;

const reduced = () => {
  try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
};

function build(tone) {
  const el = document.createElement("div");
  el.setAttribute("data-sim-curtain", "");
  el.setAttribute("role", "status");
  el.setAttribute("aria-live", "polite");
  Object.assign(el.style, {
    position: "fixed", inset: "0", zIndex: "2147483000", display: "grid", placeItems: "center",
    padding: "32px", textAlign: "center", background: "#070b10", opacity: "0",
    transition: `opacity ${CURTAIN.fade}ms ${EASE_CSS.standard}`, color: TONE[tone] || TONE.sim,
  });
  el.innerHTML =
    '<div style="max-width:520px">' +
    '<div data-a style="font-family:var(--lc-font-serif,serif);font-style:italic;font-weight:700;font-size:30px;letter-spacing:.02em;min-height:1.4em"></div>' +
    '<div data-r style="height:1px;width:0;margin:14px auto 0;background:currentColor;opacity:.5;transition:width 900ms ' + EASE_CSS.out + '"></div>' +
    '<div data-b style="font-family:var(--lc-font-serif,serif);font-size:17px;line-height:1.9;color:var(--lc-tx0,#f5f3fc);margin-top:14px;min-height:3.8em;word-break:keep-all"></div>' +
    "</div>" +
    '<button type="button" data-skip style="position:absolute;right:16px;bottom:max(16px,env(safe-area-inset-bottom));min-height:44px;padding:0 14px;border-radius:999px;border:1px solid var(--lc-line,rgba(210,195,250,.16));background:transparent;color:var(--lc-tx1,#c3c6d6);font-size:13.5px;cursor:pointer">건너뛰기</button>';
  return el;
}

function remove(el) {
  if (el && el.parentNode) el.parentNode.removeChild(el);
}

/**
 * 막을 치고 글을 찍는다. 다 찍고 머문 뒤 resolve — 막은 덮인 채로 남는다(releaseCurtain으로 걷는다).
 * @param {{tone?: 'sim'|'dream'|'plain'|'canon', head: string, body?: string}} opts
 */
export function playCurtain({ tone = "sim", head, body = "" }) {
  releaseCurtain(true);
  const el = build(tone);
  document.body.appendChild(el);
  host = el;
  const a = el.querySelector("[data-a]");
  const r = el.querySelector("[data-r]");
  const b = el.querySelector("[data-b]");
  const skipBtn = el.querySelector("[data-skip]");
  const instant = reduced();
  let skipped = false;
  const pending = new Set();
  const wait = (ms) => new Promise((res) => {
    if (skipped) { res(); return; }
    const done = () => { clearTimeout(t); pending.delete(done); res(); };
    const t = setTimeout(done, ms);
    pending.add(done);
  });
  const type = async (node, text, per) => {
    if (instant || skipped) { node.textContent = text; return; }
    for (let i = 1; i <= text.length; i += 1) {
      if (skipped) break;
      node.textContent = text.slice(0, i);
      await wait(per);
    }
    node.textContent = text;
  };
  skipBtn.addEventListener("click", () => {
    skipped = true;
    a.textContent = head;
    b.textContent = body;
    [...pending].forEach((done) => done());
  });

  return (async () => {
    // 다음 프레임에 덮는다 — 붙이자마자 바꾸면 전이가 안 걸린다
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    el.style.opacity = "1";
    try { skipBtn.focus({ preventScroll: true }); } catch { /* ignore */ }
    await wait(CURTAIN.fade);
    await type(a, head, CURTAIN.headChar);
    r.style.width = "120px";
    if (body) {
      await wait(CURTAIN.gap);
      await type(b, body, CURTAIN.bodyChar);
    }
    await wait(CURTAIN.hold);
    skipBtn.style.visibility = "hidden";
    clearTimeout(safetyTimer);
    safetyTimer = setTimeout(() => releaseCurtain(), CURTAIN.safety);
  })();
}

/** 막을 걷는다. 친 막이 없으면 아무것도 하지 않는다. */
export function releaseCurtain(immediate = false) {
  clearTimeout(safetyTimer);
  safetyTimer = null;
  const el = host;
  host = null;
  if (!el) return;
  if (immediate) { remove(el); return; }
  el.style.opacity = "0";
  el.style.pointerEvents = "none";
  setTimeout(() => remove(el), CURTAIN.fade + 40);
}

/** 막이 쳐져 있는가 (새 화면이 걷을지 판단할 때). */
export const isCurtainUp = () => !!host;
