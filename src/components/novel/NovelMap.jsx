import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { novelApi, novelError } from "../../api/novelApi";
import { Busy, Icon, Sheet, SheetTitle, Toast } from "./NovelUi";
import { BookSheet, DoorSheet, LogSheet } from "./NovelSheets";
import NovelEnter from "./NovelEnter";
import MapWorld from "./MapWorld";
import MapScene, { Lost } from "./MapScene";
import MapMaker from "./MapMaker";
import { Head } from "./MapCard";
import { headSlot, layout, road } from "./mapLayout";
import { createCamera } from "./mapCamera";
import { useMobile } from "./useMobile";
import { dropNote, placeSmall, readNote, smallImg, useImages, useProbe } from "./novelKit";
import "./novel.css";
import "./map.css";

/**
 * [이야기 · docs/76 13절] 타임라인 맵 — 지도를 움직이며 흐름을 보고, 장면을 눌러 들어가고, 문을 지나 다음 장으로 간다.
 *
 * 시간은 앞으로만 간다. 뒤의 장면에 들어가면 앞의 장면은 지나간다. 같은 때에 겹친 장면은 하나만 고른다.
 * 상태(다녀옴·지나감·들어갈 수 있음)는 서버가 정한다. 아직 안 열린 장의 내용은 서버가 보내지 않는다.
 *
 * 열어 둔 것은 방문 기록(loc.state)에 둔다 — 휴대폰의 뒤로 가기로 닫힌다.
 *   at: 장면 화면 / gate: 누구로 들어갈지 고르는 화면 / sel: 돌아왔을 때 볼 장면 / done: 방금 남긴 장면
 */
export default function NovelMap() {
  const { id } = useParams();
  const nav = useNavigate();
  const [v, setV] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => novelApi.get(id).then((n) => { setV(n); setErr(""); })
    .catch((e) => setErr(e?.response?.status === 404 ? "이야기를 찾을 수 없어요." : novelError(e))), [id]);
  useEffect(() => { load(); }, [load]);
  // 만드는 중에는 진행 상황을 계속 묻는다
  const making = v?.status === "MAKING";
  useEffect(() => {
    if (!making) return undefined;
    const t = setInterval(load, 2500);
    return () => clearInterval(t);
  }, [making, load]);

  if (v?.status === "READY") return <Ready key={id} id={id} v={v} setV={setV} />;
  const back = () => nav("/novel");
  if (err) return <Hold title={err} back={back}><button type="button" className="btn p" onClick={load}>다시 불러오기</button></Hold>;
  if (v?.status === "FAILED") {
    const again = async () => { setBusy(true); try { setV(await novelApi.retry(id)); } catch (e) { setErr(novelError(e)); } finally { setBusy(false); } };
    return <Hold title="이야기를 쓰다가 멈췄어요" back={back}><button type="button" className="btn p" disabled={busy} onClick={again}>다시 쓰기</button></Hold>;
  }
  return <Hold door={!!v} name={v?.title} back={back} title={!v ? <Busy /> : v.made ? "1장을 쓰고 있어요" : "이야기의 뼈대를 세우고 있어요"} text={v ? "몇 분 걸려요. 나갔다 와도 돼요." : ""} />;
}

/** 기다리는 화면 — 문틈으로 빛이 새어 나온다. */
function Hold({ door, name, title, text, back, children }) {
  const ph = useMobile();
  return (
    <div className={`nm ${ph ? "ph" : ""}`}>
      <div className="hold">
        {door && <div className="gate" aria-hidden="true"><span className="glow" /><span className="door"><span className="arch"><span className="view" /><span className="leaf l" /><span className="leaf r" /></span></span></div>}
        <div role="status"><h2>{title}</h2>{text && <p style={{ marginTop: 8 }}>{text}</p>}</div>
        {children && <div className="act">{children}</div>}
      </div>
      <div className="bar" style={{ zIndex: 13 }}><button type="button" className="ib" aria-label="이야기 목록으로 나가기" onClick={back}><Icon k="back" /></button><div className="ttl"><b>{name}</b></div></div>
    </div>
  );
}

const calm = () => window.matchMedia("(prefers-reduced-motion:reduce)").matches;
const wait = (t) => new Promise((r) => { setTimeout(r, calm() ? 0 : t); });

/** 받은 이야기에서 화면이 물어볼 것들. 순수 계산. */
function model(v) {
  const castOf = (k) => v.cast.find((c) => c.key === k), placeOf = (k) => v.places.find((p) => p.key === k);
  const eps = v.chapters.flatMap((c) => c.episodes.map((e) => ({ ...e, no: c.no })));
  const chapters = v.chapters.map((c) => ({ ...c, episodes: eps.filter((e) => e.no === c.no) }));
  const seen = new Set(eps.flatMap((e) => e.who)), went = new Set(eps.filter((e) => !e.spot).map((e) => e.place));
  return {
    v, castOf, placeOf, eps, chapters, open: v.open, total: v.total,
    ch: (no) => chapters[no - 1],
    ep: (k) => eps.find((e) => e.key === k),
    whereOf: (e) => e.spot || placeOf(e.place)?.name || "",
    awayOf: (k) => v.away.find((a) => a.who === k)?.why || (v.away.some((a) => a.who === k) ? "지금은 만날 수 없어요" : ""),
    /** 지금까지 이야기에 나온 사람. also는 이미 고른 사람 */
    met: (also) => v.cast.filter((c) => seen.has(c.key) || also.includes(c.key)),
    /** 지금까지 가 본 곳. also는 제안이 고른 곳 */
    been: (also) => v.places.filter((p) => p.open && (went.has(p.key) || p.key === also)),
  };
}

function Ready({ id, v, setV }) {
  const nav = useNavigate(), loc = useLocation(), ph = useMobile();
  useImages();
  const m = useMemo(() => model(v), [v]);
  const L = useMemo(() => layout(m.chapters, ph), [m, ph]);
  useProbe([...m.eps.map((e) => placeSmall(m.placeOf(e.place), e.time)), ...v.cast.map((c) => smallImg(c.img, 480))]);

  const [note] = useState(() => ({ ...loc.state, ...readNote(id) })); // 장면에서 막 돌아왔으면 어느 장면인지
  useEffect(() => dropNote(id), [id]);
  const [fresh, setFresh] = useState(() => {
    const key = note.done;
    return key && m.ep(key) ? { id: key, n0: road(L, { open: v.open, total: v.total, end: !!v.end, skip: key }).head } : {};
  });
  const [hov, setHov] = useState(null); // 가리키고 있는 장면 key | "gate"
  const [wide, setWide] = useState(false);
  const [gateState, setGate] = useState("");
  const [flash, setFlash] = useState(false);
  const [hold, setHold] = useState(null); // 다음 장을 쓰는 동안 { what, failed }
  const [ending, setEnding] = useState(false);
  const [sheet, setSheet] = useState(null);
  const [mk, setMk] = useState(null); // 장면 만들기 { after } | { old }
  const [mkErr, setMkErr] = useState("");
  const [undo, setUndo] = useState(null);
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState("");
  const draft = useRef(null);

  /* ── 장면 화면은 방문 기록을 따라 열리고 닫힌다 ── */
  const at = loc.state?.at && m.ep(loc.state.at) ? loc.state.at : null;
  const [seenAt, setSeenAt] = useState(at);
  const [view, setView] = useState(at ? { key: at, org: loc.state?.org } : null);
  if (at !== seenAt) {
    setSeenAt(at);
    setView(at ? { key: at, org: loc.state?.org } : (x) => x && { ...x, closing: true });
  }
  if (view && !m.ep(view.key)) setView(null); // 지운 장면은 닫히는 모습 없이 바로 사라진다
  // in = 바로 앞 칸이 이 지도다. 그러면 닫을 때 한 칸 되돌아간다
  const here = useRef(loc.state);
  useLayoutEffect(() => { here.current = loc.state; }, [loc.state]);
  const openScene = (key, org) => { setUndo(null); nav(loc.pathname, { state: { at: key, org, in: 1 } }); };
  const closeScene = useCallback(() => {
    if (!here.current?.at) return; // 기다리는 동안 이미 뒤로 갔다
    if (here.current.in) nav(-1); else nav(loc.pathname, { replace: true, state: null });
  }, [nav, loc.pathname]);
  // 만들기 창도 한 칸을 차지한다 — 뒤로 가면 창만 닫힌다
  const making = !!loc.state?.mk;
  const [wasMaking, setWasMaking] = useState(making);
  if (making !== wasMaking) { setWasMaking(making); if (!making) setMk(null); }
  useEffect(() => { if (here.current?.mk) nav(loc.pathname, { replace: true, state: { ...here.current, mk: 0 } }); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- 만들다가 새로 고쳤다
  const openMaker = (x) => { setMkErr(""); setUndo(null); setMk(x); nav(loc.pathname, { state: { ...loc.state, mk: 1 } }); };
  const closeMaker = () => { setMk(null); if (here.current?.mk) nav(-1); };

  /* ── 카메라 ── */
  const mapRef = useRef(null), worldRef = useRef(null), cam = useRef(null), geo = useRef(null), camBack = useRef(null);
  useLayoutEffect(() => { geo.current = { L, open: v.open, total: v.total, end: !!v.end }; if (cam.current) cam.current.paint(); }, [L, v.open, v.total, v.end]);
  const first = useRef(note);
  useLayoutEffect(() => {
    camBack.current = null; // 돌려 쥐면 자리가 모두 바뀐다
    const c = createCamera({ map: mapRef.current, world: worldRef.current, geo: () => geo.current, onWide: setWide });
    cam.current = c;
    const key = first.current?.done || first.current?.sel || first.current?.at || first.current?.gate, ok = geo.current.L.nodes[key];
    c.home(0, ok ? key : undefined);
    const fit = () => c.paint();
    window.addEventListener("resize", fit);
    return () => { window.removeEventListener("resize", fit); c.destroy(); cam.current = null; };
  }, [ph]);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const focusOn = (key) => mapRef.current?.querySelector(`[data-s="${key}"]`)?.focus({ preventScroll: true });

  // 장면을 남기고 돌아왔을 때 — 길이 자라난 뒤 지금 볼 곳으로
  useEffect(() => {
    const key = first.current?.done;
    if (!key || !geo.current.L.nodes[key]) return undefined;
    const t = setTimeout(() => { first.current = null; cam.current?.home(800, key); focusOn(key); }, calm() ? 0 : 600);
    return () => clearTimeout(t);
  }, []);

  const fail = (e) => setToast({ text: novelError(e) });
  const run = async (fn) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); } catch (e) { if (alive.current) fail(e); } finally { if (alive.current) setBusy(false); }
  };

  /* ── 다음 장: 문이 열리고, 그 안으로 들어가면 새 땅이 펼쳐진다 ── */
  const going = useRef(false);
  const go = async () => {
    if (going.current) return;
    going.current = true;
    setSheet(null);
    setHold(null);
    setUndo(null);
    setGate("go");
    const from = v.open, n0 = road(L, { open: v.open, total: v.total }).head, gate = L.chs[from - 1].gate;
    const stop = () => { going.current = false; setGate(""); };
    try {
      const asked = novelApi.next(id, from).then((n) => ({ n }), (e) => ({ e }));
      cam.current.fly({ x: gate.x, y: gate.y - 8, s: ph ? 3 : 3.2 }, 1000);
      await wait(800);
      const r = await asked;
      if (r.e) throw r.e;
      let n = r.n;
      for (let again = 0, miss = 0; n.open === from;) { // 먼저 써야 할 글이 있으면 다 쓸 때까지 기다린다
        if (!alive.current) return;
        const st = n.rewrite.status;
        if (st === "FAILED" || again > 6) { setHold({ failed: true }); setV(n); cam.current.home(0); stop(); return; }
        if (st === "RUNNING") {
          setHold({ what: n.rewrite.what });
          await new Promise((k) => { setTimeout(k, 2500); });
          if (!alive.current) return; // 나중에 다시 오기 — 장은 돌아와서 직접 연다
          try { n = await novelApi.get(id); miss = 0; } catch (e) { miss += 1; if (miss > 4) throw e; } // 오래 기다리는 동안 한두 번 끊기는 것은 넘긴다
        } else { again += 1; n = await novelApi.next(id, from); }
      }
      if (!alive.current) return;
      setFlash(true);
      await wait(430);
      if (!alive.current) return;
      const done = n;
      flushSync(() => { setHold(null); setGate(""); setV(done); setFresh(done.finished ? {} : { ch: done.open, n0 }); if (done.finished && done.end) setEnding(true); });
      const c = cam.current;
      c.home(0);
      if (!calm()) { c.cam.s *= 1.4; c.paint(); }
      setLive(done.finished ? "이야기가 끝났어요." : `${done.open}장, ${done.chapters[done.open - 1].name}`);
      setFlash(false);
      going.current = false;
      await c.home(1500);
      if (alive.current && !done.finished) focusOn(done.chapters[done.open - 1].episodes[0].key);
    } catch (e) {
      if (!alive.current) return;
      setFlash(false);
      setHold(null);
      stop();
      cam.current.home(500);
      fail(e);
    }
  };
  const gate = () => {
    if (v.open > v.total) { setEnding(true); return; }
    const slots = L.chs[v.open - 1].slots, hs = headSlot(slots), left = slots.filter((_, i) => i > hs).flat();
    if (left.length) setSheet({ k: "leave", left }); else go();
  };

  /* ── 장면 ── */
  const soon = useRef(0);
  useEffect(() => () => clearTimeout(soon.current), []);
  const pick = (key) => {
    clearTimeout(soon.current); // 두 번 눌러도 한 번만 연다
    if (mapRef.current.classList.contains("far")) { // 멀리서 누르면 먼저 다가간다
      const n = L.nodes[key];
      cam.current.fly({ x: ph ? L.chs[n.no - 1].base : n.x, y: n.y, s: ph ? cam.current.phoneScale() : 0.85 }, 900);
      return;
    }
    if (ph && !calm() && willOf(key).length) { setHov(key); soon.current = setTimeout(() => { openScene(key); setHov(null); }, 420); } else openScene(key);
  };
  const willOf = (k) => {
    if (!k || v.open > v.total) return [];
    const slots = L.chs[v.open - 1].slots, hs = headSlot(slots);
    if (k === "gate") return slots.filter((_, i) => i > hs).flat().map((e) => e.key);
    const n = L.nodes[k];
    if (!n || n.no !== v.open || n.i <= hs) return [];
    return slots.filter((_, i) => i > hs && i <= n.i).flat().map((e) => e.key).filter((x) => x !== k);
  };
  const point = (e) => { const b = e.target.closest?.("button"); if (e.type === "focus" && !b?.matches(":focus-visible")) return; setHov(b?.dataset.gate ? "gate" : b?.dataset.s || null); };

  const start = (body) => run(async () => { const s = await novelApi.startScene(id, body); nav(`/novel/${id}/scene/${s.id}`, { replace: true, state: { in: here.current?.in } }); });
  const enter = (e, other, sure) => {
    if (e.playingId) { nav(`/novel/${id}/scene/${e.playingId}`, { replace: true, state: { in: loc.state?.in } }); return; }
    const cur = m.eps.find((x) => x.no === v.open && x.playingId);
    if (cur && !sure) { setSheet({ k: "switch", e, cur, other }); return; }
    setSheet(null);
    if (v.original) setSheet({ k: "doors", e });
    else if (v.me?.hero && !other) start({ episodeKey: e.key });
    else nav(loc.pathname, { replace: true, state: { at: e.key, gate: e.key, in: loc.state?.in } });
  };

  /* ── 내 장면 ── */
  const bodyOf = (e) => ({ say: e.say || "", size: e.size, who: e.who, place: e.spot ? null : e.place, spot: e.spot, name: e.name || "" });
  const place = (n, no, animate = true, was = m.eps.map((e) => e.key)) => { // 방금 놓인 장면이 튀어나오게
    const had = new Set(was), key = n.chapters[no - 1].episodes.find((e) => e.mine && !had.has(e.key))?.key;
    flushSync(() => { setV(n); setFresh({ add: key }); });
    if (animate && key) cam.current.home(700, key);
    if (key) focusOn(key);
  };
  const save = async (body) => {
    if (busy) return;
    setBusy(true);
    setMkErr("");
    try {
      if (mk.old) { setV(await novelApi.editMade(id, mk.old.key, body)); closeMaker(); setLive("장면을 고쳤어요."); return; }
      const n = await novelApi.addMade(id, { ...body, after: mk.after });
      draft.current = null;
      closeMaker();
      place(n, v.open);
      setLive("장면을 넣었어요.");
    } catch (e) { setMkErr(novelError(e)); } finally { setBusy(false); }
  };
  const remove = (e) => run(async () => {
    const slots = L.chs[v.open - 1].slots, i = L.nodes[e.key].i, after = i ? slots[i - 1][0].key : null, no = v.open;
    const n = await novelApi.dropMade(id, e.key);
    setSheet(null);
    closeScene();
    setV(n);
    if (camBack.current) cam.current.fly(camBack.current, 500);
    setUndo({ fn: () => run(async () => { setUndo(null); place(await novelApi.addMade(id, { ...bodyOf(e), after }), no, false, n.chapters.flatMap((c) => c.episodes.map((x) => x.key))); }) });
  });
  useEffect(() => {
    if (!undo) return undefined;
    const t = setTimeout(() => setUndo(null), 7000);
    return () => clearTimeout(t);
  }, [undo]);

  const rewind = (no, copy) => run(async () => {
    const n = await novelApi.rewind(id, no, copy);
    setSheet(null);
    camBack.current = null; // 다시 연 장으로 간다. 보던 자리로 되돌리지 않는다
    closeScene();
    flushSync(() => { setV(n); setFresh({ ch: no }); });
    cam.current.home(900);
    if (copy) setToast({ text: "지금까지의 이야기를 목록에 보관했어요." });
  });
  const forget = (e) => run(async () => { const n = await novelApi.drop(e.keptId); setSheet(null); closeScene(); setV(n); setFresh({}); });

  const shown = view && m.ep(view.key);
  const entering = loc.state?.gate && !v.original ? m.ep(loc.state.gate) : null;
  const gateOpen = entering && entering.state === "on" && !entering.playingId ? entering : null;
  const covered = !!(shown || sheet || mk || hold || ending || gateOpen || gateState === "go");
  useEffect(() => {
    if (!shown || view.closing || sheet || mk || gateOpen) return undefined;
    const key = (e) => { if (e.key === "Escape") closeScene(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [shown, view, sheet, mk, gateOpen, closeScene]);

  const slotsNow = v.open <= v.total ? L.chs[v.open - 1].slots : [];
  const nearOf = () => { const i = mk.old ? Math.max(0, L.nodes[mk.old.key].i - 1) : Math.max(0, slotsNow.findIndex((s) => s.some((e) => e.key === mk.after))); return slotsNow[i][0]; };
  const lastBig = v.chapters[v.chapters.length - 1].episodes[0];

  return (
    <>
    <div className={`nm ${ph ? "ph" : ""}`}>
      <div className="map" ref={mapRef} tabIndex={0} role="group" aria-label="이야기 지도. 화살표 키로 움직이고 더하기, 빼기 키로 확대하고 줄여요" inert={covered}
        onPointerOver={point} onPointerLeave={() => setHov(null)} onFocus={point} onBlur={() => setHov(null)}>
        <div className="world" ref={worldRef}>
          <MapWorld v={v} m={m} L={L} fresh={fresh} will={willOf(hov)} gateState={gateState} onPick={pick} onOrg={(k) => openScene(k, true)}
            onAdd={(after) => openMaker({ after })} onGate={gate} />
        </div>
      </div>
      <div className="bar" inert={covered}>
        <button type="button" className="ib" aria-label="이야기 목록으로 나가기" onClick={() => nav("/novel")}><Icon k="back" /></button>
        <div className="ttl"><b>{v.title}</b><small>{v.finished ? "완결" : `${v.open}장`}</small></div>
        <button type="button" className="ib" aria-label="지금까지의 이야기와 사람들" onClick={() => setSheet({ k: "book" })}><Icon k="book" /></button>
      </div>
      <div className="hud" inert={covered}>
        <button type="button" className="ib zm" aria-label="줄이기" onClick={() => cam.current.zoomAt(1 / 1.3)}><Icon k="zout" /></button>
        <button type="button" className="ib zm" aria-label="확대하기" onClick={() => cam.current.zoomAt(1.3)}><Icon k="zin" /></button>
        <button type="button" className="pill" onClick={() => (wide ? cam.current.home() : cam.current.seeAll())}>{wide ? <><Icon k="pin" />{v.finished ? "마지막 장으로" : "지금 있는 곳"}</> : <><Icon k="map" />전체 보기</>}</button>
      </div>
      {undo && <div className="undo" role="status"><span>장면을 지웠어요</span><button type="button" onClick={undo.fn}>되돌리기</button></div>}

      {shown && (
        <MapScene key={shown.key} v={v} m={m} L={L} e={shown} org={view.org} busy={busy} inert={!!(sheet || mk || gateOpen)} closing={!!view.closing}
          openAt={() => {
            const c = cam.current;
            if (!c || !view) return null;
            const r = c.rectOf(shown), n = L.nodes[shown.key];
            camBack.current = { ...c.cam };
            c.fly({ x: n.x, y: n.y, s: c.cam.s * 1.25 }, 560);
            return r;
          }}
          closeAt={() => { const c = cam.current; if (!c || !camBack.current) return null; c.fly(camBack.current, 0); return c.rectOf(shown); }}
          onGone={() => queueMicrotask(() => { flushSync(() => setView(null)); focusOn(shown.key); })}
          act={{
            close: closeScene, enter: (e) => enter(e), other: (e) => enter(e, true), edit: (e) => (e.playingId ? setSheet({ k: "redo", e }) : openMaker({ old: e })), remove: (e) => (e.playingId ? setSheet({ k: "redo", e, del: true }) : remove(e)),
            log: (e) => setSheet({ k: "log", sid: e.keptId }), undo: (e) => setSheet({ k: "forget", e }), rewind: (no) => setSheet({ k: "rewind", no }),
          }} />
      )}
      {mk && <MapMaker v={v} m={m} ph={ph} old={mk.old} near={nearOf()} draft={draft.current?.no === v.open ? draft.current.x : null} busy={busy} error={mkErr}
        onDraft={(x) => { draft.current = { no: v.open, x }; }} onClose={closeMaker} onSave={save} />}
      {sheet?.k === "leave" && (
        <Ask title={v.open >= v.total ? "두고 결말로 갈까요?" : `두고 ${v.open + 1}장으로 갈까요?`} onClose={() => setSheet(null)} no="더 있기" yes={v.open >= v.total ? "결말로" : `${v.open + 1}장으로`} onYes={go}>
          <Lost m={m} list={sheet.left} />
        </Ask>
      )}
      {hold && (
        <div className="hold">
          <div className="gate" aria-hidden="true"><span className="glow" /><span className="door"><span className="arch"><span className="view" style={v.nextPlace ? { backgroundImage: `url("${placeSmall(m.placeOf(v.nextPlace), "day")}")` } : undefined} /><span className="leaf l" /><span className="leaf r" /></span></span></div>
          <div role="status"><h2>{hold.failed ? "쓰다가 멈췄어요" : hold.what === "END" ? "결말을 쓰고 있어요" : hold.what === "PART" ? `${Math.floor(v.open / 5) + 1}부를 쓰고 있어요` : `${v.open + 1}장을 쓰고 있어요`}</h2><p style={{ marginTop: 8 }}>{hold.failed ? "지금까지의 이야기는 그대로 있어요." : "몇 분 걸려요. 나갔다 와도 돼요."}</p></div>
          <div className="act">{hold.failed ? <><button type="button" className="btn p" onClick={go}>다시 해 보기</button><button type="button" className="btn s" onClick={() => setHold(null)}>지도로</button></> : <button type="button" className="btn s" onClick={() => nav("/novel")}>나중에 다시 오기</button>}</div>
        </div>
      )}
      {ending && v.end && <Ending m={m} v={v} bg={placeSmall(m.placeOf(lastBig.place), lastBig.time)} onClose={() => { setEnding(false); setTimeout(() => mapRef.current?.querySelector("[data-gate]")?.focus({ preventScroll: true }), 0); }} />}
      <div className={`flash ${flash ? "on" : ""}`} style={{ zIndex: 14 }} />
      <p className="sr" role="status">{live}</p>
    </div>

      {/* 여기부터는 .nv 부품이다. 지도와 이름이 겹치는 규칙(gate·btn·sheet)이 섞이지 않게 .nm 바깥에 둔다 */}
      {gateOpen && <div style={{ position: "fixed", inset: 0, zIndex: 15 }}><NovelEnter key={gateOpen.key} v={v} m={m} e={gateOpen} busy={busy} onBack={() => nav(loc.pathname, { replace: true, state: { at: gateOpen.key, in: loc.state?.in } })} onStart={start} /></div>}
      {sheet?.k === "book" && <BookSheet v={v} m={m} onClose={() => setSheet(null)} />}
      {sheet?.k === "log" && <LogSheet v={v} sceneId={sheet.sid} onClose={() => setSheet(null)} />}
      {sheet?.k === "doors" && <DoorSheet m={m} energy={v.turnEnergy} e={sheet.e} busy={busy} onClose={() => setSheet(null)} onPick={(i) => start({ episodeKey: sheet.e.key, door: i })} />}
      {sheet?.k === "switch" && (
        <Sheet onClose={() => setSheet(null)}>
          <SheetTitle>하던 장면을 두고 갈까요?</SheetTitle>
          <p className="lead">‘{sheet.cur.title}’에서 하던 대화는 지워져요.</p>
          <div className="foot"><button type="button" className="btn p" onClick={() => enter(sheet.cur)}>하던 장면 이어서 하기</button><button type="button" className="btn s" disabled={busy} onClick={() => enter(sheet.e, sheet.other, true)}>지우고 들어가기</button></div>
        </Sheet>
      )}
      {sheet?.k === "redo" && (
        <Sheet onClose={() => setSheet(null)}>
          <SheetTitle>{sheet.del ? "하던 장면을 지울까요?" : "하던 장면을 고칠까요?"}</SheetTitle>
          <p className="lead">여기서 나누던 대화가 지워져요. 되돌릴 수 없어요.</p>
          <div className="foot"><button type="button" className="btn p" disabled={busy} onClick={() => (sheet.del ? remove(sheet.e) : (setSheet(null), openMaker({ old: sheet.e })))}>{sheet.del ? "지우기" : "고치기"}</button><button type="button" className="btn g" onClick={() => setSheet(null)}>그대로 두기</button></div>
        </Sheet>
      )}
      {sheet?.k === "forget" && (
        <Sheet onClose={() => setSheet(null)}>
          <SheetTitle>이 장면을 없던 일로 할까요?</SheetTitle>
          <p className="lead">나눈 대화가 지워지고, 들어가기 전으로 돌아가요. 되돌릴 수 없어요.</p>
          <div className="foot"><button type="button" className="btn p" disabled={busy} onClick={() => forget(sheet.e)}>없던 일로 하기</button><button type="button" className="btn g" onClick={() => setSheet(null)}>그대로 두기</button></div>
        </Sheet>
      )}
      {sheet?.k === "rewind" && <RewindSheet v={v} no={sheet.no} busy={busy} onClose={() => setSheet(null)} onGo={rewind} />}
      <Toast toast={toast} onDone={() => setToast(null)} />
    </>
  );
}

/** 지도 위의 물음 — 지나가게 될 장면을 그림으로 보여 준다. */
function Ask({ title, yes, no, onYes, onClose, children }) {
  const ref = useRef(null), close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const from = document.activeElement, key = (e) => { if (e.key === "Escape") close.current(); };
    ref.current?.focus({ preventScroll: true });
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); if (from?.isConnected) from.focus({ preventScroll: true }); };
  }, []);
  return (
    <div className="veil" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="nm-ask"><h3 id="nm-ask" tabIndex={-1} ref={ref}>{title}</h3>{children}
        <div className="act"><button type="button" className="btn p" onClick={onYes}>{yes}</button><button type="button" className="btn s" onClick={onClose}>{no}</button></div></div>
    </div>
  );
}

function Ending({ v, m, bg, onClose }) {
  const ref = useRef(null), close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    const key = (e) => { if (e.key === "Escape") close.current(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <section className="fin" role="dialog" aria-modal="true" aria-labelledby="nm-fin">
      <div className="bg" style={bg ? { backgroundImage: `url("${bg}")` } : undefined} />
      <article>
        <h2 id="nm-fin" tabIndex={-1} ref={ref}>{v.end.title || v.title}</h2>
        {v.end.text.split(/\n+/).filter((t) => t.trim()).map((t, i) => <p key={i}>{t}</p>)}
        {v.end.people.length > 0 && <div className="ppl">{v.end.people.map((p) => <div key={p.who}><Head cast={m.castOf(p.who)} /><span><b>{m.castOf(p.who)?.name}</b>{p.text}</span></div>)}</div>}
        <button type="button" className="btn p" onClick={onClose}>지도로</button>
      </article>
    </section>
  );
}

function RewindSheet({ v, no, busy, onClose, onGo }) {
  const n = Math.min(v.open, v.total) - no;
  return (
    <Sheet onClose={onClose}>
      <SheetTitle>{no}장부터 다시 쓸까요?</SheetTitle>
      <p className="lead">{no}장이 처음 열렸을 때로 돌아가요.{n > 0 && ` 그 뒤에 연 장 ${n}개는 다시 닫혀요.`}</p>
      <div className="opts">
        <button type="button" className="opt rec" disabled={busy} onClick={() => onGo(no, true)}><b>지금 이야기를 남기고 다시 쓰기</b><span>지금까지의 이야기는 목록에 따로 보관해요.</span></button>
        <button type="button" className="opt" disabled={busy} onClick={() => onGo(no, false)}><b>지우고 다시 쓰기</b><span>{no}장부터의 기록이 사라져요. 되돌릴 수 없어요.</span></button>
      </div>
      <div className="foot"><button type="button" className="btn g" onClick={onClose}>그만두기</button></div>
    </Sheet>
  );
}
