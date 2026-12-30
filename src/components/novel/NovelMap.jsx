import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { novelApi, novelError } from "../../api/novelApi";
import { Busy, Face, Icon, Sheet, SheetTitle, Stage, Toast } from "./NovelUi";
import { useMobile } from "./useMobile";
import { AddSheet, BookSheet, DoorSheet, LogSheet } from "./NovelSheets";
import NovelEnter from "./NovelEnter";
import { By } from "./NovelWho";
import { TIMES, asCast, byText, jo, placeDim, placeImg, shortName, useImages, useProbe } from "./novelKit";

/**
 * [이야기 · docs/76] 지도 — 장이 순서대로 놓이고, 열린 장에서 장면 하나를 고른다.
 * 들어가기(NovelEnter)는 주소를 바꾸지 않고 방문 기록에만 쌓는다(loc.state.gate) — 뒤로 가기를 누르면 지도로 돌아온다.
 * v.original: 원작의 '나'로만 읽는 이야기. 누구로 들어갈지 고르지 않고 예전처럼 들어갈 자리(doors)를 고른다.
 *
 * 고른 칸(sel): 에피소드 key "c2e1" | 장 사이 소식 "g:2" | 넣은 장면 "s:{sceneId}"
 * 아직 안 열린 장의 내용은 서버가 보내지 않는다. 화면은 받은 것만 그린다.
 */
export default function NovelMap() {
  const { id } = useParams();
  const nav = useNavigate();
  const loc = useLocation();
  const [v, setV] = useState(null);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState(() => loc.state?.sel || null);
  const [fx, setFx] = useState(() => (loc.state?.done ? { done: loc.state.done } : {}));
  const [sheet, setSheetRaw] = useState(null);
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState(false);
  // 창이 열리면 앞에 떠 있던 알림은 치운다
  const setSheet = useCallback((x) => { if (x) setToast(null); setSheetRaw(x); }, []);

  const load = useCallback(() => novelApi.get(id).then((n) => { setV(n); setErr(""); return n; })
    .catch((e) => { setErr(e?.response?.status === 404 ? "이야기를 찾을 수 없어요." : novelError(e)); return null; }), [id]);
  useEffect(() => { load(); }, [load]);

  // 만드는 중에는 진행 상황을 계속 묻는다
  const making = v?.status === "MAKING";
  useEffect(() => {
    if (!making) return undefined;
    const t = setInterval(load, 2500);
    return () => clearInterval(t);
  }, [making, load]);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  // 이 이야기를 처음 펼쳤을 때 한 번 — 규칙을 알려 준다
  const fresh = v?.status === "READY" && v.open === 1 && v.chapters[0].episodes.every((e) => !e.keptId && !e.playingId);
  useEffect(() => {
    if (!fresh || seen(id)) return;
    setTimeout(() => {
      if (!alive.current || seen(id)) return;
      markSeen(id);
      setFx({ unveil: 1 });
      setToast({ text: `한 장에서는 한 장면에만 들어갈 수 있어요. 나머지는 원래 이야기대로 흘러가고, 결과는 다음 장에서 알게 돼요.`, act: "알겠어요" });
    }, 0);
  }, [fresh, id]);

  const say = (text, act, fn) => setToast({ text, act, fn });
  const fail = (e) => say(novelError(e));
  const act = async (fn) => {
    if (busy) return null;
    setBusy(true);
    try { return await fn(); } catch (e) { fail(e); return null; } finally { setBusy(false); }
  };

  const m = useMemo(() => (v?.status === "READY" ? model(v) : null), [v]);
  useImages();
  useProbe(m ? v.chapters.flatMap((c) => [...c.episodes.map((e) => placeImg(m.placeOf(e.place), e.time, 320)), ...c.sides.map((s) => placeImg(m.placeOf(s.place), s.time, 160))]) : []);
  const cur = m ? (m.has(sel) ? sel : m.home) : null;

  // 장면을 남기고 돌아왔을 때 한 번
  const returned = useRef(loc.state?.done || (loc.state?.paused ? "paused" : null));
  const goOn = useRef(!!loc.state?.next); // 장면을 남기면서 다음 장까지 열기로 했다
  useEffect(() => {
    if (!m || !returned.current) return;
    const done = returned.current;
    returned.current = null;
    window.history.replaceState({ ...window.history.state, usr: null }, "");
    if (goOn.current) { setTimeout(() => alive.current && openNext(), 0); return; }
    if (done === "paused") { setTimeout(() => alive.current && say("하던 곳을 저장했어요."), 300); return; }
    const side = done.startsWith("s:");
    const last = m.open >= m.total;
    const text = side ? `${shortName(m.side(+done.slice(2))?.name)}의 기억에 남았어요.`
      : last ? "마지막 장의 장면을 마쳤어요."
        : v.rewrite.status === "NONE" ? "큰 흐름은 그대로예요." : "이 일로 다음 장이 달라져요.";
    setTimeout(() => {
      if (!alive.current) return;
      if (side) say(text); else say(text, last ? "이야기 마치기" : `${m.open + 1}장 열기`, () => setSheet({ k: "next" }));
    }, 700);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m]);

  // 들어가기 화면에서 돌아오면 초점을 그 장면 카드로
  const wasIn = useRef(null);
  const gateKey = loc.state?.gate || null;
  useEffect(() => {
    if (wasIn.current && !gateKey) document.querySelector(`.nv [data-s="${wasIn.current}"]`)?.focus({ preventScroll: true });
    wasIn.current = gateKey;
  }, [gateKey]);

  /* ── 다음 장 ── */
  const openNext = async () => {
    const from = m.open;
    const gone = m.ch(from).episodes.filter((e) => !e.keptId);
    setSheet({ k: "writing" });
    try {
      let n = await novelApi.next(id, from);
      while (n.open === from && n.rewrite.status === "RUNNING") {
        setV(n); // 기다리는 동안의 문구가 '다시 쓰는 중'으로 바뀌게
        await new Promise((r) => setTimeout(r, 2500));
        if (!alive.current) return; // 나중에 다시 오기 — 장은 돌아와서 직접 연다
        n = await novelApi.get(id);
        if (!alive.current) return;
        if (n.rewrite.status === "READY") n = await novelApi.next(id, from);
      }
      if (!alive.current) return;
      if (n.open === from) { setV(n); setSheet({ k: "failed" }); return; }
      setV(n);
      const nm = model(n);
      if (n.finished) { setSel(null); setSheet({ k: "book" }); return; }
      const past = n.chapters[from - 1].episodes.filter((e) => gone.some((g) => g.key === e.key));
      const changed = nm.ch(nm.open).episodes.filter((e) => e.differs);
      const show = () => {
        setSheet(null);
        setSel((changed[0] || nm.ch(nm.open).episodes[0]).key);
        setFx({ unveil: nm.open });
        setTimeout(() => say(changed.length ? `${nm.open}장이 열렸어요. 내가 한 일로 장면 ${changed.length}개가 달라졌어요.`
          : `${nm.open}장이 열렸어요. 장면에 들어가기 전이라면 앞 장과의 사이에 장면을 넣을 수 있어요.`), 1100);
      };
      setSel(nm.ch(nm.open).episodes[0].key);
      if (past.length) setSheet({ k: "past", no: from, date: nm.ch(from).date, past, show });
      else show();
    } catch (e) { setSheet(null); fail(e); }
  };

  /* ── 장면 들어가기 ── */
  const play = (sid) => nav(`/novel/${id}/scene/${sid}`);
  const startEpisode = (key, door) => act(async () => play((await novelApi.startScene(id, { episodeKey: key, door })).id));
  const startAs = (body) => act(async () => nav(`/novel/${id}/scene/${(await novelApi.startScene(id, body)).id}`, { replace: true }));
  /** 주인공으로 바로 들어간다. 다른 사람으로 들어가겠다고 했거나(who) 주인공이 정해지지 않은 이야기면 누구로 들어갈지 고르러 간다. */
  const go = (e, who) => {
    if (v.original) return setSheet({ k: "doors", e });
    setSheet(null);
    setToast(null);
    setSel(e.key);
    if (v.me?.hero && !who) return startEpisode(e.key);
    return nav(loc.pathname, { state: { gate: e.key } });
  };
  const startSide = (body) => act(async () => play((await novelApi.startScene(id, body)).id));
  const drop = (sid, to) => act(async () => { setV(await novelApi.drop(sid)); setSheet(null); setSel(to); });
  const rewind = (no, copy) => act(async () => {
    const n = await novelApi.rewind(id, no, copy);
    setV(n);
    setSheet(null);
    setSel(n.chapters[no - 1].episodes[0].key);
    setFx({ unveil: no });
    say(copy ? "지금까지의 이야기를 목록에 보관했어요." : `${no}장부터 다시 시작해요.`);
  });
  const enter = (e, who) => {
    if (e.playingId) return play(e.playingId);
    const kept = m.kept(m.open), other = m.playing(m.open);
    if (kept && kept.key !== e.key) return setSheet({ k: "move", e, kept, other, who });
    return other ? setSheet({ k: "switch", e, other, who }) : go(e, who);
  };

  const back = <button type="button" className="ib" aria-label="이야기 목록으로 나가기" onClick={() => nav("/novel")}><Icon k="back" /></button>;

  if (!v || v.status !== "READY") {
    return (
      <>
        <Stage view="map" top={<>{back}<div className="head"><b>{v?.title || ""}</b></div></>}>
          {err ? <Notice title={err} act="다시 불러오기" fn={() => { setErr(""); load(); }} />
            : v?.status === "FAILED" ? <Notice title="이야기를 쓰다가 멈췄어요" text="적어 둔 스토리 라인은 그대로 있어요." act="다시 쓰기" busy={busy} fn={() => act(async () => setV(await novelApi.retry(id)))} />
              : v ? <Making v={v} /> : <div className="panel"><p className="pre" role="status">불러오는 중<Busy /></p></div>}
        </Stage>
        <Toast toast={toast} onDone={() => setToast(null)} />
      </>
    );
  }

  const gate = !v.original && gateKey ? m.ep(gateKey) : null;
  if (gate && gate.no === m.open && !gate.playingId) {
    return (
      <>
        <NovelEnter key={gate.key} v={v} m={m} e={gate} busy={busy} onBack={() => nav(-1)} onStart={startAs} />
        <Toast toast={toast} onDone={() => setToast(null)} />
      </>
    );
  }
  const st = m.stage(cur);
  if (sheet?.k === "writing" && v.rewrite.status !== "NONE") {
    return (
      <Stage view="wait" {...st} cast={undefined} top={<><div className="head"><b>{v.title}</b><small>{m.open + 1}장 여는 중</small></div></>}>
        <div className="waiting" role="status">
          <h2 tabIndex={-1}>다음 장을 다시 쓰고 있어요</h2>
          {m.kept(m.open) && <p>{m.kept(m.open).sum}</p>}
          <div className="rail" />
          <p className="s">2분쯤 걸려요. 나갔다 와도 돼요.</p>
          <button type="button" className="btn g" onClick={() => nav("/novel")}>나중에 다시 오기</button>
        </div>
      </Stage>
    );
  }
  return (
    <>
      <Stage view="map" {...st} sheetOpen={!!sheet} top={<Top v={v} m={m} back={back} onPeople={() => setSheet({ k: "people" })} onBook={() => setSheet({ k: "book" })} />}>
        <Strip m={m} sel={cur} fx={fx} onPick={(k) => { setToast(null); setFx({}); setSel(k); }} onNext={() => setSheet({ k: "next" })} onAdd={() => setSheet({ k: "add" })} />
        <p className="sr" role="status">{m.label(cur)}</p>
        <div className="panel" key={cur}>
          <Panel m={m} k={cur} busy={busy} onEnter={enter} onNext={() => setSheet({ k: "next" })} onAdd={() => setSheet({ k: "add" })}
            onLog={(sid) => setSheet({ k: "log", sid })} onEdit={(e) => setSheet({ k: "edit", e })} onRewind={(no) => setSheet({ k: "rewind", no })}
            onPlay={play} onRemoveSide={(s) => setSheet({ k: "unside", s })} />
        </div>
        <aside className="world" aria-label="그 무렵 사람들"><People m={m} k={cur} title /></aside>
      </Stage>

      {sheet?.k === "people" && <Sheet onClose={() => setSheet(null)}><SheetTitle>{m.when(cur)}</SheetTitle><div className="wl" style={{ marginTop: 10 }}><People m={m} k={cur} /></div><Foot><button type="button" className="btn s" onClick={() => setSheet(null)}>닫기</button></Foot></Sheet>}
      {sheet?.k === "book" && <BookSheet v={v} m={m} onClose={() => setSheet(null)} />}
      {sheet?.k === "log" && <LogSheet v={v} sceneId={sheet.sid} onClose={() => setSheet(null)} />}
      {sheet?.k === "add" && <AddSheet v={v} busy={busy} onClose={() => setSheet(null)} onStart={startSide} />}
      {sheet?.k === "doors" && <DoorSheet m={m} energy={v.turnEnergy} e={sheet.e} busy={busy} onClose={() => setSheet(null)} onPick={(i) => startEpisode(sheet.e.key, i)} />}
      {sheet?.k === "next" && <NextSheet m={m} onClose={() => setSheet(null)} onGo={openNext} />}
      {sheet?.k === "writing" && <Sheet><SheetTitle>{m.open >= m.total ? "이야기를 마치는 중이에요" : `${m.open + 1}장을 여는 중이에요`}<Busy /></SheetTitle><p className="lead">잠깐이면 돼요.</p><Foot><button type="button" className="btn g" onClick={() => nav("/novel")}>나중에 다시 오기</button></Foot></Sheet>}
      {sheet?.k === "failed" && <Sheet onClose={() => setSheet(null)}><SheetTitle>다음 장을 쓰다가 멈췄어요</SheetTitle><p className="lead">지금까지의 기록은 그대로예요.</p><Foot><button type="button" className="btn p" onClick={openNext}>다시 해 보기</button><button type="button" className="btn g" onClick={() => setSheet(null)}>지도로 돌아가기</button></Foot></Sheet>}
      {sheet?.k === "past" && (
        <Sheet onClose={sheet.show}>
          <p className="when"><b>{sheet.date}</b><span>{sheet.no}장이 지나갔어요</span></p>
          <SheetTitle>원래 이야기대로 흘러간 일</SheetTitle>
          {sheet.past.map((e) => <div className="bk" key={e.key}><h3>{e.title}</h3><p>{e.def}</p></div>)}
          <Foot><button type="button" className="btn p" onClick={sheet.show}>{m.open}장 보기</button></Foot>
        </Sheet>
      )}
      {sheet?.k === "move" && (
        <Sheet onClose={() => setSheet(null)}>
          <SheetTitle>‘{sheet.e.title}’{jo(sheet.e.title, "으로", "로", true)} 바꿀까요?</SheetTitle>
          <p className="lead">한 장에서는 한 장면에만 들어갈 수 있어요. 새로 마치면 <b style={{ color: "var(--lc-tx0)" }}>‘{sheet.kept.title}’의 기록{v.original ? "은" : "과 사람들의 기억은"} 지워지고</b>, 그 일은 원래 이야기대로 흘러가요. 마치기 전에는 그대로 있어요.{sheet.other && sheet.other.key !== sheet.e.key && ` ‘${sheet.other.title}’에서 하던 장면도 지워져요.`}</p>
          <div className="chg"><span><b>지워질 기록</b><br />{sheet.kept.sum}</span></div>
          <Foot><button type="button" className="btn p" disabled={busy} onClick={() => go(sheet.e, sheet.who)}>바꾸기</button><button type="button" className="btn g" onClick={() => setSheet(null)}>그대로 두기</button></Foot>
        </Sheet>
      )}
      {sheet?.k === "switch" && (
        <Sheet onClose={() => setSheet(null)}>
          <SheetTitle>하던 장면을 두고 바꿀까요?</SheetTitle>
          <p className="lead">‘{sheet.other.title}’에서 하던 장면이 아직 끝나지 않았어요. 다른 장면에 들어가면 그 대화는 지워져요.</p>
          <Foot><button type="button" className="btn p" onClick={() => play(sheet.other.playingId)}>하던 장면 이어서 하기</button><button type="button" className="btn s" disabled={busy} onClick={() => go(sheet.e, sheet.who)}>지우고 바꾸기</button><button type="button" className="btn g" onClick={() => setSheet(null)}>그만두기</button></Foot>
        </Sheet>
      )}
      {sheet?.k === "edit" && (
        <Sheet onClose={() => setSheet(null)}>
          <SheetTitle>이 기록을 어떻게 할까요?</SheetTitle>
          <div className="opts">
            <button type="button" className="opt" onClick={() => { const other = m.playing(m.open); if (sheet.e.playingId) play(sheet.e.playingId); else if (other) setSheet({ k: "switch", e: sheet.e, other }); else go(sheet.e); }}><b>{sheet.e.playingId ? "다시 하던 장면 이어서 하기" : v.me?.hero ? `${v.me.name}${jo(v.me.name, "으로", "로", true)} 다시 들어가기` : "다시 들어가기"}</b><span>새로 마치면 지금 기록{v.original ? "이" : "과 사람들의 기억이"} 바뀌어요. 마치기 전에는 그대로 있어요.</span></button>
            {v.me?.hero && !sheet.e.playingId && <button type="button" className="opt" onClick={() => { const other = m.playing(m.open); if (other) setSheet({ k: "switch", e: sheet.e, other, who: true }); else go(sheet.e, true); }}><b>다른 사람으로 다시 들어가기</b><span>내 다른 페르소나나 이 장면의 등장인물로 들어가요.</span></button>}
            <button type="button" className="opt" disabled={busy} onClick={() => drop(sheet.e.keptId, sheet.e.key)}><b>기록 지우기</b><span>이 장의 장면에 아직 들어가지 않은 때로 돌아가요. 되돌릴 수 없어요.</span></button>
          </div>
          <Foot><button type="button" className="btn g" onClick={() => setSheet(null)}>그만두기</button></Foot>
        </Sheet>
      )}
      {sheet?.k === "unside" && (
        <Sheet onClose={() => setSheet(null)}>
          <SheetTitle>이 장면을 뺄까요?</SheetTitle><p className="lead">대화가 지워지고 되돌릴 수 없어요.</p>
          <Foot><button type="button" className="btn p" disabled={busy} onClick={() => drop(sheet.s.sceneId, `g:${m.open - 1}`)}>빼기</button><button type="button" className="btn g" onClick={() => setSheet(null)}>그만두기</button></Foot>
        </Sheet>
      )}
      {sheet?.k === "rewind" && <RewindSheet m={m} no={sheet.no} busy={busy} onClose={() => setSheet(null)} onGo={rewind} />}
      <Toast toast={toast} onDone={() => setToast(null)} />
    </>
  );
}

const TIP = "lc.novel.tip";
const seen = (id) => { try { return (window.localStorage.getItem(TIP) || "").split(",").includes(String(id)); } catch { return true; } };
const markSeen = (id) => { try { window.localStorage.setItem(TIP, [...(window.localStorage.getItem(TIP) || "").split(",").filter(Boolean).slice(-30), id].join(",")); } catch { /* 저장 못 하면 다음에 다시 보인다 */ } };

const Foot = ({ children }) => <div className="foot">{children}</div>;

/** 받은 이야기에서 화면이 물어볼 것들. 순수 계산. */
function model(v) {
  const open = v.open, total = v.total;
  const castOf = (k) => v.cast.find((c) => c.key === k);
  const placeOf = (k) => v.places.find((p) => p.key === k);
  const ch = (no) => v.chapters[no - 1];
  const eps = v.chapters.flatMap((c) => c.episodes.map((e) => ({ ...e, no: c.no, date: c.date, closed: c.no < open })));
  const ep = (k) => eps.find((e) => e.key === k);
  const sides = v.chapters.flatMap((c) => c.sides.map((s) => ({ ...s, no: c.no, name: castOf(s.who)?.name || "" })));
  const side = (sid) => sides.find((s) => s.sceneId === sid);
  const kept = (no) => eps.find((e) => e.no === no && e.keptId);
  const playing = (no) => eps.find((e) => e.no === no && e.playingId);
  const last = ch(Math.min(open, total));
  const home = (kept(last.no) || eps.find((e) => e.no === last.no && e.playingId) || last.episodes[0]).key;
  const has = (k) => !!k && (k.startsWith("g:") ? +k.slice(2) < Math.min(open, total) : k.startsWith("s:") ? !!side(+k.slice(2)) : !!ep(k));
  /** 고른 칸을 읽어 주는 말 */
  const label = (k) => (k.startsWith("g:") ? `${+k.slice(2)}장과 ${+k.slice(2) + 1}장 사이의 소식` : k.startsWith("s:") ? `내가 넣은 장면, ${side(+k.slice(2)).name}` : `${ep(k).no}장, ${ep(k).title}`);
  /** 이 칸을 골랐을 때 보여 줄 근황 */
  const people = (k) => {
    if (k.startsWith("g:")) return ch(+k.slice(2)).people;
    if (k.startsWith("s:")) return ch(side(+k.slice(2)).no).people;
    const e = ep(k);
    return ch(e.no).people;
  };
  const when = (k) => {
    if (k.startsWith("g:")) return `${ch(+k.slice(2)).date} 뒤 사람들`;
    if (k.startsWith("s:")) return `${ch(side(+k.slice(2)).no).date} 뒤 사람들`;
    const e = ep(k);
    if (e.closed) return `${e.date} 뒤 사람들`;
    if (kept(e.no)) return "방금 일이 있고 나서";
    return e.no > 1 ? `${ch(e.no - 1).date} 뒤 사람들` : "이야기가 시작될 때 사람들";
  };
  const stage = (k) => {
    if (k.startsWith("g:")) { const e = ch(+k.slice(2)).episodes[0]; return { bg: placeImg(placeOf(e.place), e.time, 1280), dim: placeDim(placeOf(e.place), e.time), time: e.time }; }
    if (k.startsWith("s:")) { const s = side(+k.slice(2)); return { bg: placeImg(placeOf(s.place), s.time, 1280), dim: placeDim(placeOf(s.place), s.time), time: s.time, cast: castOf(s.who), emo: "relax" }; }
    const e = ep(k);
    return { bg: placeImg(placeOf(e.place), e.time, 1280), dim: placeDim(placeOf(e.place), e.time), time: e.time, cast: castOf(e.lead), emo: e.emo };
  };
  return { v, open, total, ch, eps, ep, side, sides, kept, playing, castOf, placeOf, home, has, label, people, when, stage, canAdd: v.canAdd };
}

function Top({ v, m, back, onPeople, onBook }) {
  const mobile = useMobile();
  return (
    <>
      {back}
      <div className="head"><b>{v.title}</b><small>{v.finished ? "완결" : `${m.open}장 읽는 중`}{(v.original || v.me?.hero) && ` · 나는 ${v.me?.name}`}</small></div>
      <button type="button" className="pill onlym" onClick={onPeople}>{!mobile && <Icon k="people" />}인물</button>
      <button type="button" className="pill" onClick={onBook}>{mobile ? "줄거리" : <><Icon k="book" />지금까지의 이야기</>}</button>
    </>
  );
}

function People({ m, k, title }) {
  return (
    <>
      {title && <h3>{m.when(k)}</h3>}
      {m.people(k).map((p) => {
        const c = m.castOf(p.who);
        return (
          <div className="pp" key={p.who}>
            <Face cast={c} />
            <div><b>{shortName(c?.name)}</b>{p.changed && <span className="ch">내가 바꿈</span>}<p>{p.text}</p>{c?.tie && <p className="tie">처음의 사이: {c.tie}</p>}</div>
          </div>
        );
      })}
    </>
  );
}

function Making({ v }) {
  return (
    <>
      <div className="panel">
        <p className="when">{v.title}</p>
        <h2>{v.made ? "이야기를 끝까지 쓰고 있어요" : "이야기의 설계도를 그리고 있어요"}</h2>
        <p className="pre" role="status">{v.made ? `${v.made} / ${v.total}장` : `결말까지 ${v.total}장의 사건을 정하는 중`}<Busy /></p>
        <p className="here">다 쓰면 1장부터 열려요. 10분쯤 걸리니 나갔다 와도 돼요.</p>
      </div>
      <div className="strip"><div className="track">
        {Array.from({ length: v.total }, (_, i) => (
          <div key={i} style={{ display: "flex" }}>
            {i > 0 && <div className="gap">{i < v.made && <i className="rail" />}</div>}
            {i < v.made ? <Fog no={i + 1} cls="arrive" /> : <div className="chp"><div className="cards" style={{ width: 92 }} /></div>}
          </div>
        ))}
      </div></div>
    </>
  );
}

const Notice = ({ title, text, act, fn, busy }) => (
  <div className="panel"><h2>{title}</h2>{text && <p className="pre">{text}</p>}<div className="act2"><button type="button" className="btn p" disabled={busy} onClick={fn}>{act}</button></div></div>
);
const Fog = ({ no, cls = "" }) => <div className={`chp fog ${cls}`}><div className="cards"><div className="fcard"><b>{no}장</b></div></div></div>;

/* ── 장 띠 ── */
function Strip({ m, sel, fx, onPick, onNext, onAdd }) {
  const ref = useRef(null);
  const [ends, setEnds] = useState({ more: false, l: true, r: true });
  const measure = useCallback(() => {
    const s = ref.current;
    if (s) setEnds({ more: s.scrollWidth > s.clientWidth + 4, l: s.scrollLeft < 4, r: s.scrollLeft > s.scrollWidth - s.clientWidth - 4 });
  }, []);
  const smooth = () => (window.matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth");

  // 고른 칸이 가운데로. 열린 장에서는 옆의 '다음 장'까지 보이게 장 전체를 맞춘다
  useEffect(() => {
    const s = ref.current;
    const e = s?.querySelector(`[data-s="${sel}"]`);
    if (!e) return;
    const w = s.clientWidth, x0 = s.getBoundingClientRect().left - s.scrollLeft;
    const p = e.closest(".chp");
    const box = p && p.offsetWidth + 160 < w ? p : e;
    s.scrollTo({ left: box.getBoundingClientRect().left - x0 + box.offsetWidth / 2 - w / 2 + (box === p ? 40 : 0), behavior: smooth() });
    measure();
  }, [sel, m, measure]);
  useEffect(() => { window.addEventListener("resize", measure); return () => window.removeEventListener("resize", measure); }, [measure]);

  const key = (ev) => {
    const dir = { ArrowRight: 1, ArrowLeft: -1 }[ev.key];
    if (!dir) return;
    ev.preventDefault();
    const all = [...ref.current.querySelectorAll("[data-s]")];
    const t = all[all.findIndex((b) => b.dataset.s === sel) + dir];
    if (t) { onPick(t.dataset.s); t.focus({ preventScroll: true }); }
  };
  const pickProps = (k, label) => ({
    type: "button", "data-s": k, tabIndex: sel === k ? 0 : -1, "aria-pressed": sel === k, "aria-label": label, onClick: () => onPick(k), onKeyDown: key,
  });

  const { open, total } = m;
  const cells = [];
  for (let no = 1; no <= total; no++) {
    if (no <= open) {
      const c = m.ch(no);
      cells.push(
        <section key={no} className={`chp ${no === open ? "open" : ""}`} aria-label={`${no}장 ${c.name}`}>
          <span className="act">{no}장 {c.name}</span>
          <span className="dt">{c.date}{no === open && c.episodes.length > 1 && <em>한 장면만 고를 수 있어요</em>}</span>
          <div className="cards">{c.episodes.map((e, i) => <Card key={e.key} m={m} e={e} i={i} no={no} sel={sel} fx={fx} pickProps={pickProps} />)}</div>
        </section>,
      );
    } else if (no === open + 1) cells.push(<NextCard key={no} label={`${no}장`} text="다음 장 열기" ready={!!m.kept(open)} onClick={onNext} />);
    else cells.push(<Fog key={no} no={no} />);
    if (no === total) break;
    if (no < open) {
      cells.push(
        <div className="gap" key={`g${no}`}><i className="rail lit" />
          <button className={`gb on ${sel === `g:${no}` ? "sel" : ""} ${fx.unveil === no + 1 ? "in" : ""}`} {...pickProps(`g:${no}`, `${no}장과 ${no + 1}장 사이의 소식`)}><i><Icon k="news" /></i></button>
          <span className="cap" aria-hidden="true">소식</span>
        </div>,
      );
      for (const s of m.ch(no).sides) {
        const c = m.castOf(s.who), k = `s:${s.sceneId}`;
        cells.push(
          <div className="sdw" key={k}><i className="rail lit" />
            <button className={`card sd ${sel === k ? "sel" : ""} ${fx.done === k ? "done1" : ""}`} style={bgOf(placeImg(m.placeOf(s.place), s.time, 160))} {...pickProps(k, `내가 넣은 장면, ${c?.name}${s.kept ? "" : ", 아직 안 끝냄"}`)}>
              <Face cast={c} /><span className="ti">{shortName(c?.name)}</span>
            </button>
          </div>,
        );
      }
      cells.push(no === open - 1 && m.canAdd
        ? <div className="gap add" key={`a${no}`}><i className="rail lit" /><button type="button" className="gb" aria-label={`${no}장과 ${no + 1}장 사이에 장면 넣기`} onClick={onAdd}><i><Icon k="plus" /></i></button><span className="cap" aria-hidden="true">장면 넣기</span></div>
        : <div className="gap thin" key={`t${no}`}><i className="rail lit" /></div>);
    } else cells.push(<div className="gap" key={`g${no}`}><i className="rail" /></div>);
  }
  if (open === total) cells.push(<div className="gap" key="ge"><i className="rail" /></div>, <NextCard key="end" label="끝" text="이야기 마치기" ready={!!m.kept(open)} onClick={onNext} />);

  return (
    <>
      <nav className={`strip ${ends.more ? "more" : ""}`} aria-label="이야기 지도, 왼쪽 오른쪽 화살표로 옮겨요" ref={ref} onScroll={measure}><div className="track">{cells}</div></nav>
      <button type="button" className="ib mv l" aria-label="앞쪽 보기" disabled={ends.l} onClick={() => ref.current.scrollBy({ left: -ref.current.clientWidth * 0.6, behavior: smooth() })}><Icon k="back" /></button>
      <button type="button" className="ib mv r" aria-label="뒤쪽 보기" disabled={ends.r} onClick={() => ref.current.scrollBy({ left: ref.current.clientWidth * 0.6, behavior: smooth() })}><Icon k="next" /></button>
    </>
  );
}

const bgOf = (u) => (u ? { backgroundImage: `url("${u}")` } : { background: "var(--lc-surface2)" });
const NextCard = ({ label, text, ready, onClick }) => (
  <div className="chp fog"><div className="cards"><button type="button" className={`fcard next ${ready ? "ready" : ""}`} onClick={onClick}><b>{label}</b><span>{text}</span></button></div></div>
);

function Card({ m, e, i, no, sel, fx, pickProps }) {
  const closed = no < m.open, done = !!e.keptId, past = closed && !done, un = fx.unveil === no;
  const by = done ? e.by : e.playingBy;
  const tag = done ? ["ok", <><Icon k="check" />들어감</>, by ? `${byText(by)}${jo(byText(by), "으로", "로", true)} 들어간 장면` : "들어간 장면"] : e.playingId ? ["", "하던 중", "하던 중"]
    : past ? ["", "지나감", "원래 이야기대로 지나간 장면"] : e.differs ? ["rw", "달라짐", "내가 한 일로 달라진 장면"] : null;
  return (
    <button className={`card ${sel === e.key ? "sel" : ""} ${past ? "past" : ""} ${fx.done === e.key ? "done1" : ""} ${un ? "flip" : ""}`}
      style={{ ...bgOf(placeImg(m.placeOf(e.place), e.time, 320)), ...(un ? { animationDelay: `${250 + i * 170}ms` } : null) }}
      {...pickProps(e.key, `${no}장, ${e.title}${tag ? `, ${tag[2]}` : ""}`)}>
      <span className="ti">{e.title}</span>{done && by ? <span className="by">{byText(by)}</span> : tag && <span className={`st ${tag[0]}`}>{tag[1]}</span>}
    </button>
  );
}

/* ── 고른 칸의 설명 ── */
function Panel({ m, k, busy, onEnter, onNext, onAdd, onLog, onEdit, onRewind, onPlay, onRemoveSide }) {
  if (k.startsWith("g:")) {
    const no = +k.slice(2), c = m.ch(no), here = no === m.open - 1;
    return (
      <>
        <p className="when"><b>{no}장과 {no + 1}장 사이</b><span>{c.date} – {m.ch(no + 1).date}</span></p>
        <h2>그사이 소식</h2>
        <div className="news">{c.news.map((n, i) => <div key={i}><b>{n.a}</b>{n.b}</div>)}</div>
        {here && m.canAdd && <div className="act2"><button type="button" className="btn s" onClick={onAdd}>이때 누군가를 만나러 가기</button></div>}
        {here && !m.canAdd && m.open <= m.total && <p className="here">{m.open}장의 장면에 이미 들어가서, 이 사이에는 장면을 더 넣을 수 없어요.</p>}
      </>
    );
  }
  if (k.startsWith("s:")) {
    const s = m.side(+k.slice(2)), can = m.canAdd && s.no === m.open - 1, n = shortName(s.name);
    return (
      <>
        <p className="when"><b>내가 넣은 장면</b><span>{m.placeOf(s.place)?.name} · {TIMES[s.time]}</span></p>
        <h2>{n}, 단둘이</h2>
        {s.by && <p className="who2"><By by={s.by} side /></p>}
        <p className="pre">{s.sum || s.wish || "아직 끝내지 않은 장면이에요."}</p>
        <p className="here">큰 흐름은 바꾸지 않지만, {n}의 기억에는 남아요.</p>
        <div className="act2">
          {s.kept ? <button type="button" className="btn p" onClick={() => onLog(s.sceneId)}>대화 다시 보기</button> : <button type="button" className="btn p" onClick={() => onPlay(s.sceneId)}>이어서 하기</button>}
          {can && <button type="button" className="btn s" onClick={() => onRemoveSide(s)}>장면 빼기</button>}
        </div>
      </>
    );
  }
  const e = m.ep(k), end = m.open >= m.total;
  const when = <p className="when"><b>{e.date}</b><span>{m.placeOf(e.place)?.name} · {TIMES[e.time]}</span></p>;
  const redo = <button type="button" className="btn s" onClick={() => onRewind(e.no)}>{e.no}장부터 다시 쓰기</button>;
  const next = m.open > m.total ? null : end ? "이야기 마치기" : "다음 장 열기";
  if (e.keptId) {
    return (
      <>
        {when}<h2>{e.title}</h2>{e.by && <p className="who2"><By by={e.by} /></p>}<p className="pre">{e.sum}</p>
        {e.by?.weight !== "EXTRA" && <div className="flow"><div className="k">{m.v.original || asCast(e.by) ? "원래 이야기에서는" : "내가 없었다면"}</div><p>{e.def}</p></div>}
        {e.left && <div className="flow mine"><div className="k">남은 것</div><p>{e.left}</p></div>}
        <div className="act2">
          {e.closed ? <><button type="button" className="btn p" onClick={() => onLog(e.keptId)}>대화 다시 보기</button>{redo}</>
            : <><button type="button" className="btn p" onClick={onNext}>{next}</button><button type="button" className="btn s" onClick={() => onLog(e.keptId)}>대화 다시 보기</button><button type="button" className="btn g" onClick={() => onEdit(e)}>고치기</button></>}
        </div>
      </>
    );
  }
  if (e.closed) {
    return (
      <>
        {when}<h2>{e.title}</h2>
        <div className="flow"><div className="k">원래 이야기대로 흘러간 일</div><p>{e.def}</p>{e.was && <p className="was">{e.was}</p>}</div>
        <div className="act2">{redo}</div>
      </>
    );
  }
  const kept = m.kept(e.no);
  const enter = e.playingId ? "이어서 하기" : kept ? "이 장면으로 바꾸기" : "이 장면에 들어가기";
  if (!m.v.original) {
    return (
      <>
        {when}<h2>{e.title}</h2><p className="pre">{e.pre} {e.hint}</p>
        {(e.question || e.was) && <div className="flow">{e.question && <><div className="k">이 장면에 걸린 일</div><p>{e.question}</p></>}{e.was && <p className="was">{e.was}</p>}</div>}
        {e.playingBy && <p className="here">{byText(e.playingBy)}{jo(byText(e.playingBy), "으로", "로", true)} 들어가 있어요.</p>}
        {kept && <p className="here">이 장에서는 ‘{kept.title}’에 들어갔어요.</p>}
        <div className="act2">
          {kept && <button type="button" className="btn p" onClick={onNext}>{next}</button>}
          <button type="button" className={`btn ${kept ? "s" : "p"}`} disabled={busy} onClick={() => onEnter(e)}>{enter}</button>
          {!kept && <button type="button" className="btn g" onClick={onNext}>{end ? next : "이 장은 지나가기"}</button>}
        </div>
        {m.v.me?.hero && !e.playingId && <>
          {m.sides.some((s) => !s.kept) && <p className="here">새 장면을 마치면, 앞에 넣어 두고 끝내지 않은 장면은 사라져요.</p>}
          {m.v.turnEnergy > 0 && <p className="here">첫 장면은 그냥 열려요. 그 뒤로는 말할 때마다 에너지를 {m.v.turnEnergy}씩 써요.</p>}
          <button type="button" className="aside" disabled={busy} onClick={() => onEnter(e, true)}>다른 사람으로 들어가기</button>
        </>}
      </>
    );
  }
  return (
    <>
      {when}<h2>{e.title}</h2><p className="pre">{e.pre}</p>
      {e.who.length > 0 && <div className="here">{e.who.map((w) => <Face key={w} cast={m.castOf(w)} />)}<span>{e.who.map((w) => shortName(m.castOf(w)?.name)).join(", ")}</span></div>}
      <div className="flow"><div className="k">이대로 두면</div><p>{e.hint}</p>{e.was && <p className="was">{e.was}</p>}</div>
      {kept && <p className="here">이 장에서는 ‘{kept.title}’에 들어갔어요.</p>}
      <div className="act2">
        <button type="button" className={`btn ${kept ? "s" : "p"}`} disabled={busy} onClick={() => onEnter(e)}>{enter}</button>
        {!kept && <button type="button" className="btn g" onClick={onNext}>{next}</button>}
      </div>
    </>
  );
}

function NextSheet({ m, onClose, onGo }) {
  const no = m.open, c = m.ch(no), end = no >= m.total, kept = m.kept(no), rest = c.episodes.filter((e) => !e.keptId).length;
  const paused = c.episodes.some((e) => e.playingId) || m.sides.some((s) => !s.kept);
  return (
    <Sheet onClose={onClose}>
      <SheetTitle>{end ? "이야기를 마칠까요?" : kept ? `${no + 1}장을 열까요?` : `${no}장을 지나갈까요?`}</SheetTitle>
      <p className="lead">{rest > 0 && `${kept ? "나머지" : "이 장의"} 장면 ${rest}개는 원래 이야기대로 흘러가요. 어떻게 됐는지는 넘긴 뒤에 알 수 있어요.`}{!end && ` 나중에 ${kept ? "고치려면" : "들어가려면"} ${no}장부터 다시 써야 해요.`}{paused && " 끝내지 않은 장면은 지워져요."}</p>
      <Foot><button type="button" className="btn p" onClick={onGo}>{end ? "이야기 마치기" : kept ? `${no + 1}장 열기` : "지나가기"}</button><button type="button" className="btn g" onClick={onClose}>아직 머물기</button></Foot>
    </Sheet>
  );
}

function RewindSheet({ m, no, busy, onClose, onGo }) {
  const n = Math.min(m.open, m.total) - no, sd = m.sides.filter((s) => s.no >= no).length;
  return (
    <Sheet onClose={onClose}>
      <SheetTitle>{no}장부터 다시 쓸까요?</SheetTitle>
      <p className="lead">{no}장이 처음 열렸을 때로 돌아가요.{n > 0 && ` 그 뒤에 연 장 ${n}개${sd ? `와 넣은 장면 ${sd}개` : ""}는 다시 닫혀요.`}</p>
      <div className="opts">
        <button type="button" className="opt rec" disabled={busy} onClick={() => onGo(no, true)}><b>지금 이야기를 남기고 다시 쓰기</b><span>지금까지의 이야기는 목록에 따로 보관해요.</span></button>
        <button type="button" className="opt" disabled={busy} onClick={() => onGo(no, false)}><b>지우고 다시 쓰기</b><span>{no}장부터의 기록이 사라져요. 되돌릴 수 없어요.</span></button>
      </div>
      <Foot><button type="button" className="btn g" onClick={onClose}>그만두기</button></Foot>
    </Sheet>
  );
}
