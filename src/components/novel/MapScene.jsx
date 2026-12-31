import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isImageReady, preloadImage } from "../../design/image";
import { Icon } from "./NovelUi";
import { Head } from "./MapCard";
import { headSlot } from "./mapLayout";
import { TIMES, asCast, byText, markBroken, placeDim, placeImg, placeSmall, smallImg, spriteImg, useImages } from "./novelKit";

/** [이야기 · docs/76 13절] 장면 화면 — 지도의 카드가 그대로 커진다. */
const calm = () => window.matchMedia("(prefers-reduced-motion:reduce)").matches;
const url = (u) => (u ? { backgroundImage: `url("${u}")` } : undefined);
const inset = (r, q) => `inset(${r.map((v) => `${Math.max(0, v)}px`).join(" ")} round ${q}px)`;

/** 작은 그림을 먼저 보이고, 원본을 다 받으면 바꾼다. keep이면 원본을 못 받아도 작은 그림을 그대로 쓴다. */
function useSharp(small, big, keep) {
  const [ok, setOk] = useState("");
  useEffect(() => {
    let live = true;
    if (big) preloadImage(big).then((y) => { if (!live) return; if (y) setOk(big); else if (!keep) markBroken(big); });
    return () => { live = false; };
  }, [big, keep]);
  return big && (ok === big || isImageReady(big)) ? big : small;
}

/** 이제 갈 수 없게 되는 장면들. 빛이 꺼지듯 흑백으로 바뀐다. now를 주면 그 너머에 지금 들어갈 장면을 세운다. */
export function Lost({ m, list, now }) {
  if (!list.length) return null;
  const pic = (e) => url(placeSmall(m.placeOf(e.place), e.time)), lead = (e) => m.castOf(e.lead) || m.castOf(e.who[0]);
  return (
    <div className={`lost ${now ? "road" : ""}`} role="group" aria-label="이제 갈 수 없게 되는 장면">
      {list.map((e, i) => (
        <span className="th" key={e.key} style={{ "--i": i }}><span className="tp"><i style={pic(e)} /><i className="gy" style={pic(e)} /><Head cast={lead(e)} /></span>{e.title}</span>
      ))}
      {now && <span className="th now" aria-hidden="true"><span className="tp"><i style={pic(now)} /><Head cast={lead(now)} /></span></span>}
    </div>
  );
}

/**
 * @param org     원래 이야기 쪽부터 보인다
 * @param openAt  () => 카드가 있던 자리(없으면 그냥 나타난다)
 * @param closeAt () => 돌아갈 자리
 */
export default function MapScene({ v, m, L, e, org: org0, busy, inert, closing, openAt, closeAt, onGone, act }) {
  useImages();
  const ref = useRef(null), head = useRef(null);
  const [org, setOrg] = useState(!!org0);
  const n = L.nodes[e.key], ch = m.ch(e.no), on = e.state === "on", place = m.placeOf(e.place), radius = e.size === "C" ? 99 : 16;
  const lead = m.castOf(e.lead) || m.castOf(e.who[0]);
  const bg = useSharp(placeSmall(place, e.time), placeImg(place, e.time, 1920), true);
  const face = useSharp(spriteImg(lead) ? smallImg(lead.img, 640) : "", spriteImg(lead, e.emo));

  useLayoutEffect(() => {
    const r = openAt();
    head.current?.focus({ preventScroll: true });
    if (r && !calm()) ref.current.animate([{ clipPath: inset(r, radius) }, { clipPath: "inset(0px 0px 0px 0px round 0px)" }], { duration: 560, easing: "cubic-bezier(.3,.7,.1,1)" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useLayoutEffect(() => {
    if (!closing) return undefined;
    const r = closeAt();
    if (!r || calm() || document.hidden) { onGone(); return undefined; }
    const to = inset(r, radius);
    const a = ref.current.animate([{ clipPath: "inset(0px 0px 0px 0px round 0px)", opacity: 1 }, { clipPath: to, opacity: 1, offset: 0.86 }, { clipPath: to, opacity: 0 }], { duration: 520, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" });
    a.onfinish = onGone;
    return () => { a.onfinish = null; a.cancel(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing]);

  // 원래 이야기를 볼 수 있는가 — 내가 바꾼 곳, 앞에서 바꾼 일로 달라진 곳
  const hasOrg = (e.moved && !e.mine && !!e.def) || (!!e.org?.title && (on || !!e.org.def));
  const side = hasOrg && org, o = side && e.org?.title ? e.org : null;
  const told = on ? "" : side ? (e.moved ? e.def : e.org.def) : e.sum || e.def || "그 일은 일어나지 않았어요.";
  const slots = L.chs[n.no - 1].slots, hs = headSlot(slots);
  const lost = on ? slots.filter((_, i) => i <= n.i && i > hs).flat().filter((x) => x.key !== e.key) : [];
  const lastDone = !on && e.keptId && e.no === v.open && n.i === hs;
  const other = e.by && (asCast(e.by) || !v.me?.hero || e.by.name !== v.me.name);
  const seg = (k, t) => <button type="button" aria-pressed={side === k} onClick={() => setOrg(k)}>{t}</button>;

  return (
    <section ref={ref} className={`full ${on ? "" : "long"} ${e.size === "A" && on ? "key" : ""} ${side || e.state === "gone" ? "org" : ""}`} role="dialog" aria-modal="true" aria-labelledby="nm-title" inert={inert || closing}>
      <div className={`bg ${placeDim(place, e.time) ? "dim" : ""}`} style={url(bg)} />
      {face ? <img className="cast" alt="" src={face} /> : <Head cast={lead} className="seal" />}
      <div className="scrim" />
      <div className="bar"><button type="button" className="ib" aria-label="지도로 돌아가기" onClick={act.close}><Icon k="back" /></button><div className="ttl"><b>{e.no}장 {ch.name}</b><small>{ch.date}</small></div></div>
      <div className="txt">
        <p className="when"><b>{o ? m.placeOf(o.place)?.name || m.whereOf(e) : m.whereOf(e)}</b>{!e.mine && ` · ${TIMES[e.time] || ""}`}</p>
        <h2 id="nm-title" tabIndex={-1} ref={head}>{o ? o.title : e.title}</h2>
        {(o ? o.pre : e.pre) && <p className="pre" tabIndex={on ? 0 : undefined}>{o ? o.pre : e.pre}</p>}
        {hasOrg && <div className="seg" role="group" aria-label="어느 쪽 이야기를 볼까요">{seg(false, "바뀐 이야기")}{seg(true, "원래 이야기")}</div>}
        {!on && <div className="res"><p>{told}</p>{!side && e.left && <p className="as">{e.left}</p>}</div>}
        {other && <p className="as">{byText(e.by)}</p>}
        <div className="who">{(o ? o.who : e.who).map((k) => <span key={k}><Head cast={m.castOf(k)} />{m.castOf(k)?.name}</span>)}</div>
        <Lost m={m} list={lost} now={e} />
        <div className="act">
          {on && <button type="button" className="btn p" disabled={busy} onClick={() => act.enter(e)}>{e.playingId ? "이어서 하기" : "들어가기"}{v.turnEnergy > 0 && <span className="cost" title="말할 때마다 쓰는 에너지"><Icon k="bolt" /><span className="sr">말할 때마다 에너지 </span>{v.turnEnergy}</span>}</button>}
          {on && e.mine && <><button type="button" className="btn s" onClick={() => act.edit(e)}>고치기</button><button type="button" className="btn s" disabled={busy} onClick={() => act.remove(e)}>지우기</button></>}
          {on && v.me?.hero && !e.playingId && <button type="button" className="btn q" disabled={busy} onClick={() => act.other(e)}>다른 사람으로 들어가기</button>}
          {e.keptId && <button type="button" className="btn s" onClick={() => act.log(e)}>대화 다시 보기</button>}
          {lastDone && <button type="button" className="btn q" onClick={() => act.undo(e)}>없던 일로 하기</button>}
          {e.no < v.open && <button type="button" className="btn q" onClick={() => act.rewind(e.no)}>{e.no}장부터 다시 쓰기</button>}
        </div>
      </div>
    </section>
  );
}
