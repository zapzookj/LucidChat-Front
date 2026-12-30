import { useEffect, useRef, useState } from "react";
import { isImageReady, preloadImage } from "../../design/image";
import { faceImg, markBroken, spriteImg } from "./novelKit";
import { useMobile } from "./useMobile";
import "./novel.css";

/** [이야기 · docs/76] 무대·시트·알림·아이콘. 모양은 novel.css. */
const PATHS = {
  back: <path d="M15 5l-7 7 7 7" />,
  next: <path d="M9 5l7 7-7 7" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  plus: <path d="M12 6v12M6 12h12" />,
  pen: <><path d="M4 20l1-4L16 5l3 3L8 19l-4 1z" /><path d="M14 7l3 3" /></>,
  map: <path d="M9 4L3 6.5v13L9 17l6 3 6-2.5v-13L15 7 9 4zM9 4v13M15 7v13" />,
  pin: <><path d="M12 21s7-6.2 7-11.5a7 7 0 00-14 0C5 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.4" /></>,
  zin: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L21 21M10.5 7.8v5.4M7.8 10.5h5.4" /></>,
  zout: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L21 21M7.8 10.5h5.4" /></>,
  bolt: <path d="M13 3L5 13.5h6L10 21l8-10.5h-6L13 3z" />,
  book: <><path d="M5 5h11a3 3 0 013 3v11H8a3 3 0 01-3-3z" /><path d="M9 9h6" /></>,
  send: <path d="M5 12h13M13 6l6 6-6 6" />,
  people: <><circle cx="9" cy="9" r="3" /><path d="M3.5 19c.6-3.4 2.6-5 5.5-5s4.9 1.6 5.5 5M15.5 6.5a3 3 0 010 5.5M17 14.5c2 .6 3.1 2.1 3.5 4.5" /></>,
};
export const Icon = ({ k }) => <svg viewBox="0 0 24 24" aria-hidden="true">{PATHS[k]}</svg>;
export const Busy = () => <span className="busy" aria-hidden="true"><i /><i /><i /></span>;

export function Face({ cast, name }) {
  const src = faceImg(cast);
  return (
    <span className={`fc ${src ? "pic" : ""}`} aria-hidden="true" style={src ? { backgroundImage: `url("${src}")` } : undefined}>
      {src ? "" : cast?.seal || (name || cast?.name || "·")[0]}
    </span>
  );
}


/** 두 장을 번갈아 쓰는 교차 — 다음 그림을 다 받은 뒤에만 바꾼다. owner(인물)가 바뀌면 받는 동안 앞 그림을 남기지 않는다. */
function useCross(url, owner) {
  const shown = useRef(owner);
  const [s, set] = useState({ on: 0, u: ["", ""] });
  useEffect(() => {
    let live = true;
    const show = (u) => live && set((p) => (p.u[p.on] === u ? p : { on: 1 - p.on, u: p.on ? [u, p.u[1]] : [p.u[0], u] }));
    if (!url || (shown.current !== owner && !isImageReady(url))) Promise.resolve().then(() => show(""));
    shown.current = owner;
    if (url) preloadImage(url).then((ok) => { if (ok) show(url); else markBroken(url); });
    return () => { live = false; };
  }, [url, owner]);
  return s;
}

/**
 * 화면 하나 = 배경 + 인물(그림이 없으면 글자 도장) + 위 줄 + 내용.
 * view: map | play | write
 */
export function Stage({ view, bg, dim, cast, castName, emo, time, top, sheetOpen, children }) {
  const mobile = useMobile();
  const back = useCross(bg);
  const sprite = useCross(cast?.img ? spriteImg(cast, emo) : "", cast?.key);
  const light = time === "night" ? "brightness(.84) saturate(.92)" : time === "sunset" ? "brightness(.95) sepia(.12)" : undefined;
  const seal = !cast?.img && (cast?.seal || castName?.[0]);
  return (
    <div className={`nv v-${view} ${mobile ? "vp-m" : "vp-d"} ${cast?.img ? "" : "quiet"}`}>
      {[0, 1].map((i) => (
        <div key={i} className={`bg ${back.on === i ? "" : "off"} ${back.u[i] ? "" : "none"} ${dim ? "dim" : ""}`} style={back.u[i] ? { backgroundImage: `url("${back.u[i]}")` } : undefined} />
      ))}
      <div className="cast" style={{ filter: light }}>
        {[0, 1].map((i) => sprite.u[i] && <img key={i} src={sprite.u[i]} alt="" className={sprite.on === i ? "" : "off"} />)}
      </div>
      {seal && <div className="sealbig" aria-hidden="true">{seal}</div>}
      <div className="scrim" />
      <div className="top" inert={sheetOpen}>{top}</div>
      <div inert={sheetOpen}>{children}</div>
    </div>
  );
}

// 창이 이어서 떠도, 맨 처음 창을 연 단추로 초점이 돌아가게 한다
let origin = null;
let opened = 0;

/** 아래(휴대폰)·가운데(데스크톱)에서 올라오는 창. 초점을 가두고 닫히면 돌려준다. onClose가 없으면 바깥을 눌러도 닫히지 않는다. */
export function Sheet({ onClose, children }) {
  const mobile = useMobile();
  const ref = useRef(null);
  const [on, setOn] = useState(false);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    if (!origin) origin = document.activeElement;
    opened += 1;
    const raf = requestAnimationFrame(() => setOn(true));
    const t = setTimeout(() => { setOn(true); ref.current?.querySelector("h2")?.focus({ preventScroll: true }); }, 40);
    const key = (e) => {
      if (e.key === "Escape") closeRef.current?.();
      if (e.key !== "Tab" || !ref.current) return;
      const f = [...ref.current.querySelectorAll("button:not(:disabled),textarea,input")];
      if (!f.length) return;
      const a = document.activeElement;
      if (e.shiftKey && (a === f[0] || a.tagName === "H2")) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    window.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
      window.removeEventListener("keydown", key);
      opened -= 1;
      setTimeout(() => {
        if (opened) return;
        const to = origin?.isConnected && origin !== document.body ? origin : document.querySelector('.nv [data-s][tabindex="0"]');
        origin = null;
        if (document.activeElement === document.body) to?.focus({ preventScroll: true });
      }, 0);
    };
  }, []);
  return (
    <div className={`nv ${mobile ? "vp-m" : "vp-d"}`} style={{ background: "none", zIndex: 40 }}>
      <div className={`veil ${on ? "on" : ""}`} onClick={() => onClose?.()} />
      <div className={`sheet ${on ? "on" : ""}`} role="dialog" aria-modal="true" aria-labelledby="nv-sheet-title" ref={ref}>{children}</div>
    </div>
  );
}
export const SheetTitle = ({ children, className }) => <h2 id="nv-sheet-title" tabIndex={-1} className={className}>{children}</h2>;

/** 알림 한 줄. toast = { text, act, fn, key } */
export function Toast({ toast, onDone }) {
  const mobile = useMobile();
  const [on, setOn] = useState(false);
  const doneRef = useRef(onDone);
  useEffect(() => { doneRef.current = onDone; });
  useEffect(() => {
    if (!toast) return undefined;
    const a = setTimeout(() => setOn(true), 20);
    const b = setTimeout(() => setOn(false), toast.act ? 9000 : 6000);
    const c = setTimeout(() => doneRef.current?.(), toast.act ? 9400 : 6400);
    return () => { clearTimeout(a); clearTimeout(b); clearTimeout(c); setOn(false); };
  }, [toast]);
  if (!toast) return null;
  return (
    <div className={`nv ${mobile ? "vp-m" : "vp-d"}`} style={{ background: "none", zIndex: 50, pointerEvents: "none" }}>
      <div className={`toast ${on ? "on" : ""}`} role="status">
        <span>{toast.text}</span>
        <button type="button" onClick={() => { onDone(); toast.fn?.(); }}>{toast.act || "닫기"}</button>
      </div>
    </div>
  );
}
