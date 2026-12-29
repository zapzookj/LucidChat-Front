import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { novelApi, novelError, novelTurn } from "../../api/novelApi";
import { Busy, Icon, Sheet, SheetTitle, Stage, Toast } from "./NovelUi";
import { By, Ring } from "./NovelWho";
import { useMobile } from "./useMobile";
import { LogLines } from "./NovelSheets";
import { WEIGHTS, asCast, beatName, byName, byText, placeDim, placeImg, shortName, toPages, useImages } from "./novelKit";

const LucidStore = lazy(() => import("../LucidStore"));
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const calm = () => window.matchMedia("(prefers-reduced-motion:reduce)").matches;

/**
 * [이야기 · docs/76] 장면 — 지문과 대사가 한 쪽씩 넘어가고, 다 읽으면 선택지와 입력칸이 열린다.
 * 한 턴은 화면이 떠나도 서버가 끝까지 저장한다. 그래서 연결이 끊기면 다시 보내지 않고, 저장된 것을 먼저 읽는다.
 */
export default function NovelPlay() {
  const { id, sid } = useParams();
  const nav = useNavigate();
  const mobile = useMobile();
  const { user, refreshUser } = useAuth();
  useImages();
  const [v, setV] = useState(null);
  const [s, setS] = useState(null);
  const [err, setErr] = useState("");
  const [live, setLive] = useState(null); // { said, beats, done } — 지금 받고 있는 턴
  const [holding, setHolding] = useState(false); // 앞서 보낸 턴이 서버에서 끝나기를 기다리는 중
  const [page, setPage] = useState(0);
  const [text, setText] = useState("");
  const [sheet, setSheetRaw] = useState(null);
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState(false);
  const [store, setStore] = useState(false);
  const alive = useRef(true);
  const running = useRef(false);
  const boxRef = useRef(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const say = (t) => setToast({ text: t });
  const setSheet = (x) => { if (x) setToast(null); setSheetRaw(x); };

  /** 저장된 장면을 읽는다. 턴이 아직 돌고 있으면 끝날 때까지 기다린다. */
  const settle = useCallback(async () => {
    let sc = await novelApi.scene(sid);
    for (let i = 0; sc.busy && i < 60 && alive.current; i++) {
      setHolding(true);
      await wait(1500);
      sc = await novelApi.scene(sid);
    }
    if (alive.current) setHolding(false);
    return sc;
  }, [sid]);

  const run = useCallback(async (said, count, turn) => {
    if (running.current) return;
    running.current = true;
    setLive({ said, beats: [], done: false });
    setPage(0);
    setToast(null);
    try {
      const done = await novelTurn(sid, said, turn, (b) => alive.current && setLive((l) => l && { ...l, beats: [...l.beats, b] }));
      if (!alive.current) return;
      setLive((l) => l && { ...l, done: true });
      setS((p) => ({ ...p, turn: done.turn, settled: done.settled, choices: done.choices, result: null }));
    } catch (e) {
      if (!alive.current) return;
      setLive(null);
      const sc = await settle().catch(() => null);
      if (!alive.current) return;
      if (sc) setS(sc);
      if (sc && sc.messages.length > count) { // 끊겼지만 저장은 됐다(또는 다른 창에서 이어졌다)
        const mine = sc.messages.filter((m) => m.role === "me").pop()?.text === said;
        if (said && !mine) { setText(said); say(novelError(e)); }
        setPage(0);
        return;
      }
      if (!said) { setErr(novelError(e, "장면을 열지 못했어요.")); return; }
      setText(said);
      if (e?.status === 402) setSheet({ k: "energy" });
      else say(novelError(e, "이야기를 잇지 못했어요. 한 번 더 보내 주세요."));
    } finally {
      running.current = false;
    }
  }, [sid, settle]);

  const open = useCallback(async () => {
    setErr("");
    try {
      const n = await novelApi.get(id);
      const first = await novelApi.scene(sid);
      if (!alive.current || running.current) return;
      setV(n);
      setS(first);
      const sc = first.busy ? await settle() : first;
      if (!alive.current || running.current) return;
      setS(sc);
      // 이미 남긴 장면은 다시 열지 않는다(브라우저 뒤로 가기)
      if (sc.kept) nav(`/novel/${id}`, { replace: true, state: { sel: sc.kind === "SIDE" ? `s:${sc.id}` : sc.episodeKey } });
      else if (!sc.messages.length) run("", 0, 0);
    } catch (e) {
      if (alive.current) setErr(e?.response?.status === 404 ? "지워진 장면이에요." : novelError(e, "장면을 불러오지 못했어요."));
    }
  }, [id, sid, nav, run, settle]);
  // 읽어 온 뒤에만 상태를 바꾼다
  useEffect(() => { Promise.resolve().then(open); }, [open]);

  const lastAi = s?.messages.length ? s.messages[s.messages.length - 1] : null;
  const pages = useMemo(() => (live ? toPages(live.beats, live.done) : toPages(lastAi?.beats, true)), [live, lastAi]);
  const at = live ? page : Math.max(page, pages.length - 1); // 다시 들어온 장면은 마지막 쪽부터
  const cur = pages[at];
  const typer = useTyper(`${s?.messages.length}-${at}-${cur ? 1 : 0}`, cur?.sp || "");
  const ended = !live || live.done;
  const last = ended && at >= pages.length - 1;
  const ready = last && !typer.on && !holding && !!cur;

  const key = s ? (s.kind === "SIDE" ? `s:${s.id}` : s.episodeKey) : null;
  const leave = () => nav(`/novel/${id}`, { state: { sel: key, paused: true } });
  const act = async (fn) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); } catch (e) { if (alive.current) { setSheet(null); say(novelError(e)); } } finally { if (alive.current) setBusy(false); }
  };
  const finish = () => act(async () => {
    setSheet({ k: "ending" });
    const r = await novelApi.finish(sid);
    if (!alive.current) return;
    setS((p) => ({ ...p, result: r.result }));
    setSheet({ k: "end" });
  });
  const keep = (next) => act(async () => { await novelApi.keep(sid); if (alive.current) nav(`/novel/${id}`, { replace: true, state: { sel: key, done: key, next } }); });
  const drop = () => act(async () => { await novelApi.drop(sid); if (alive.current) nav(`/novel/${id}`, { replace: true, state: { sel: s.kind === "SIDE" ? `g:${s.chapter}` : key } }); });

  if (!s || !v) {
    return (
      <Stage view="play" top={<><button type="button" className="pill" onClick={() => nav(`/novel/${id}`)}><Icon k="back" />지도</button><div className="head" /></>}>
        <div className="play"><div className="talk"><div className="box">
          {err ? <><span className="na only">{err}</span><button type="button" className="btn s" style={{ marginTop: 10 }} onClick={open}>다시 해 보기</button></> : <Busy />}
        </div></div></div>
      </Stage>
    );
  }

  const full = s.turn >= s.maxTurns;
  // 받아 둔 턴까지 합친 기록
  const log = [...s.messages, ...(live ? [...(live.said ? [{ role: "me", text: live.said }] : []), { role: "ai", beats: live.beats }] : [])];
  const send = (t) => {
    const x = t.trim();
    if (!x || !ready || full) return;
    setText("");
    setS((p) => ({ ...p, messages: log }));
    if (document.activeElement?.id !== "nv-say") boxRef.current?.focus({ preventScroll: true });
    run(x, log.length, s.turn);
  };
  const cast = v.cast.find((c) => c.key === (cur?.who || (cur?.sp ? "" : s.who)));
  const place = v.places.find((p) => p.key === s.place);
  const kept = s.kind === "EPISODE" ? v.chapters[s.chapter - 1]?.episodes.find((e) => e.keptId && e.keptId !== s.id) : null;
  const tap = () => { if (typer.on) typer.finish(); else if (!last && at < pages.length - 1) setPage(at + 1); };
  const settled = s.settled && ready;
  const by = s.by, mineKey = asCast(by) ? by.key.slice(2) : null;
  const ep = s.kind === "EPISODE" ? v.chapters[s.chapter - 1]?.episodes.find((e) => e.key === s.episodeKey) : null;
  // 그림이 없는 인물들은 글자 도장으로 자리를 보인다. 그림이 있으면 말하는 사람을 크게 세운다
  const others = (ep ? ep.who : [s.who]).filter((k) => k && k !== mineKey).map((k) => v.cast.find((c) => c.key === k)).filter(Boolean);
  const ring = !!by && others.length > 0 && others.every((c) => !c.img);

  return (
    <>
      <Stage view="play" bg={placeImg(place, s.time, 1920)} dim={placeDim(place, s.time)} time={s.time} cast={ring ? undefined : cast} castName={!ring && cur?.sp ? cur.name : ""} emo={cur?.emo} sheetOpen={!!sheet}
        top={<>
          <button type="button" className="pill" aria-label="지도로 돌아가기" onClick={() => (log.length ? setSheet({ k: "exit" }) : leave())}><Icon k="back" />{!mobile && "지도"}</button>
          <div className="head"><b>{s.title}</b><small>{s.kind === "SIDE" ? `${s.chapter}장과 ${s.chapter + 1}장 사이` : `${s.chapter}장`} · {place?.name}</small></div>
          {by && <button type="button" className="role" onClick={() => setSheet({ k: "who" })}>{mineKey || s.kind === "SIDE" ? byName(by) : mobile ? WEIGHTS[by.weight] : byText(by)}</button>}
          <button type="button" className="pill" onClick={() => setSheet({ k: "log" })}>지난 대화</button>
        </>}>
        {ring && <Ring me={{ name: by.name, cast: mineKey ? v.cast.find((c) => c.key === mineKey) : null }} others={others} weight={by.weight} on={cur?.who} mobile={mobile} play />}
        <div className="play"><div className="talk">
          {s.tag && <div className={`nowtag ${settled ? "moved" : ""}`}>{settled ? "이 자리의 일이 정해졌어요" : s.tag}</div>}
          {err ? <div className="box"><span className="na only">{err}</span><button type="button" className="btn s" style={{ marginTop: 10 }} onClick={open}>다시 해 보기</button></div> : (
            <button type="button" className="box" ref={boxRef} aria-label={typer.on ? "대사 끝까지 보기" : last ? "마지막 대사" : "다음"} onClick={tap}>
              {live?.said && at === 0 && <span className="mine" style={cur ? { marginBottom: 8 } : undefined}>{live.said}</span>}
              {(!cur || holding) && <Busy />}
              {cur?.na && <span className={`na ${cur.sp ? "" : "only"}`}>{cur.na}</span>}
              {cur?.sp && <><span className="nm">{beatName(cur)}</span><span className="sp">{cur.sp.slice(0, typer.n)}<span style={{ opacity: 0 }}>{cur.sp.slice(typer.n)}</span></span></>}
              {!typer.on && !last && cur && <span className="more">{at < pages.length - 1 ? "다음" : <Busy />}</span>}
            </button>
          )}
          <p className="sr" role="status">{cur ? `${cur.na || ""} ${cur.sp ? `${beatName(cur)}: ${cur.sp}` : ""}` : ""}</p>
          <div className="ch">
            {ready && !err && <>
              {(s.settled || full) && <button type="button" className="btn p" disabled={busy} onClick={finish}>여기서 장면 끝내기</button>}
              {!full && s.choices.map((c, i) => <button type="button" className="btn s" key={i} onClick={() => send(c)}>{c}</button>)}
            </>}
          </div>
          <form className="inp" onSubmit={(e) => { e.preventDefault(); send(text); }}>
            <label className="sr" htmlFor="nv-say">직접 입력</label>
            <input id="nv-say" maxLength={500} autoComplete="off" value={text} disabled={full} onChange={(e) => setText(e.target.value)}
              placeholder={full ? "이 장면은 여기까지예요" : by?.weight === "EXTRA" ? "지켜보거나, 작게 움직여 보세요" : "직접 말하거나 행동을 적어 보세요"} />
            <button type="submit" aria-label="보내기" disabled={!ready || full || !text.trim()}><Icon k="send" /></button>
          </form>
        </div></div>
      </Stage>

      {sheet?.k === "log" && <Sheet onClose={() => setSheet(null)}><SheetTitle>지난 대화</SheetTitle><LogLines messages={log} meName={byName(by) || v.me.name} /><div className="foot"><button type="button" className="btn s" onClick={() => setSheet(null)}>닫기</button></div></Sheet>}
      {sheet?.k === "who" && <WhoSheet by={by} side={s.kind === "SIDE"} ask={ep ? () => novelApi.hint(id, { episodeKey: ep.key, as: by.key }) : null} onClose={() => setSheet(null)} />}
      {sheet?.k === "ending" && <Sheet><SheetTitle>장면을 정리하고 있어요<Busy /></SheetTitle><p className="lead">이 일로 무엇이 달라졌는지 살펴보는 중이에요.</p></Sheet>}
      {sheet?.k === "end" && s.result && <EndSheet v={v} s={s} kept={kept} full={full} busy={busy} onKeep={keep} onMore={() => setSheet(null)} onDrop={drop} />}
      {sheet?.k === "exit" && (
        <Sheet onClose={() => setSheet(null)}>
          <SheetTitle>지도로 돌아갈까요?</SheetTitle>
          <div className="opts">
            {s.turn > 0 && <button type="button" className="opt rec" disabled={busy || !ended} onClick={finish}><b>여기까지로 끝내기</b><span>지금까지의 일로 장면을 마무리해요.</span></button>}
            <button type="button" className="opt" onClick={leave}><b>잠깐 나가기</b><span>나중에 이 자리에서 이어서 할 수 있어요.</span></button>
            <button type="button" className="opt" disabled={busy || !ended} onClick={drop}><b>{kept ? "그만두기" : "없던 일로 하기"}</b><span>{kept ? `이번 대화는 남지 않아요. ‘${kept.title}’ 기록은 그대로예요.` : "이번 대화를 지우고 나가요. 되돌릴 수 없어요."}</span></button>
          </div>
          <div className="foot"><button type="button" className="btn g" onClick={() => setSheet(null)}>계속하기</button></div>
        </Sheet>
      )}
      {sheet?.k === "energy" && (
        <Sheet onClose={() => setSheet(null)}>
          <SheetTitle>에너지가 모자라요</SheetTitle>
          <p className="lead">말을 건넬 때마다 에너지를 {v.turnEnergy}씩 써요. 적은 말은 입력칸에 그대로 있어요.</p>
          <div className="foot"><button type="button" className="btn p" onClick={() => { setSheet(null); setStore(true); }}>에너지 충전하기</button><button type="button" className="btn g" onClick={() => setSheet(null)}>나중에</button></div>
        </Sheet>
      )}
      {store && <Suspense fallback={null}><LucidStore isOpen onClose={() => setStore(false)} initialTab="energy" userInfo={user} characters={[]} onPaymentComplete={() => { setStore(false); refreshUser?.(); }} /></Suspense>}
      <Toast toast={toast} onDone={() => setToast(null)} />
    </>
  );
}

/** 대사를 한 글자씩. id가 바뀌면 처음부터 다시 친다. */
function useTyper(id, full) {
  const [st, setSt] = useState({ id: null, n: 0 });
  if (st.id !== id) setSt({ id, n: calm() ? full.length : 0 });
  const n = st.id === id ? st.n : 0;
  const on = n < full.length;
  useEffect(() => {
    if (!on) return undefined;
    const t = setInterval(() => setSt((p) => (p.id === id ? { id, n: p.n + 1 } : p)), 24);
    return () => clearInterval(t);
  }, [id, on]);
  return { n, on, finish: () => setSt({ id, n: full.length }) };
}

const TELL = { MAIN: "내 선택으로 결과가 갈려요.", SUB: "곁에서 거들어요. 크게 흔들면 결과가 바뀌어요.", EXTRA: "지켜봐요. 무엇을 해도 결과는 그대로예요." };

function WhoSheet({ by, side, ask, onClose }) {
  const cast = asCast(by);
  const [own, setOwn] = useState(() => { const [want, secret] = cast ? (by.reason || "").split(" ¦ ") : []; return secret ? { want, secret } : null; });
  const [fail, setFail] = useState(false);
  const need = cast && !own && !fail && !!ask;
  // 들어올 때 다 떠올리지 못했으면 여기서 마저
  useEffect(() => {
    if (!need) return undefined;
    let on = true;
    ask().then((h) => on && setOwn(h)).catch(() => on && setFail(true));
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [need]);
  return (
    <Sheet onClose={onClose}>
      <SheetTitle>나는 {byName(by)}</SheetTitle>
      {by.line && <p className="lead">{by.line}</p>}
      {!side && <div className="trace"><small>{WEIGHTS[by.weight]}</small>{TELL[by.weight]}</div>}
      {cast ? <div className="trace me1"><small>{byName(by)}만 아는 것</small>{own ? <>{own.want}<br />{own.secret}</> : fail ? <button type="button" className="again" onClick={() => setFail(false)}>다시 불러오기</button> : <>떠올리는 중<Busy /></>}</div>
        : by.reason && <div className="trace me1"><small>여기 있는 이유</small>{by.reason}</div>}
      <div className="foot"><button type="button" className="btn s" onClick={onClose}>닫기</button></div>
    </Sheet>
  );
}

function EndSheet({ v, s, kept, full, busy, onKeep, onMore, onDrop }) {
  const r = s.result, side = s.kind === "SIDE";
  const nameOf = (k) => shortName(v.cast.find((c) => c.key === k)?.name);
  if (s.by) {
    const slow = r.moved || v.ripple;
    const last = v.open >= v.total;
    return (
      <Sheet onClose={full ? undefined : onMore}>
        <SheetTitle>{s.title}</SheetTitle>
        <p className="who2"><By by={s.by} side={side} /></p>
        <p className="res">{r.sum}</p>
        {!side && <div className="trace"><small>{r.moved ? "달라진 일" : "결과는 그대로예요"}</small>{r.moved ? `${asCast(s.by) ? "원래 이야기에서는" : "내가 없었다면"}: ${r.without}` : "큰 흐름은 원래 이야기대로 이어져요."}</div>}
        {r.left && <div className="trace me1"><small>남은 것</small>{r.left}</div>}
        {!side && !last && slow && <p className="lead">{r.moved ? "다음 장을 여기에 맞춰 다시 써요. 2분쯤 걸려요." : "앞에서 달라진 일이 이어져서 다음 장을 다시 써요. 2분쯤 걸려요."}</p>}
        {kept && <p className="warn">남기면 앞서 마친 ‘{kept.title}’의 기록과 사람들의 기억이 바뀌어요.</p>}
        <div className="foot">
          {side ? <button type="button" className="btn p" disabled={busy} onClick={() => onKeep(false)}>이야기에 남기기</button> : (
            <>
              <button type="button" className="btn p" disabled={busy} onClick={() => onKeep(true)}>{last ? "남기고 이야기 마치기" : "남기고 다음 장 열기"}</button>
              <button type="button" className="btn s" disabled={busy} onClick={() => onKeep(false)}>남기고 지도 보기</button>
            </>)}
        </div>
        <div className="foot low">
          {!full && <button type="button" className="btn g" onClick={onMore}>조금 더 있기</button>}
          <button type="button" className="btn g" disabled={busy} onClick={onDrop}>없던 일로 하기</button>
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet onClose={full ? undefined : onMore}>
      <p className="when"><b>{side ? "내가 넣은 장면" : v.chapters[s.chapter - 1].date}</b><span>{s.title}</span></p>
      <SheetTitle className="sr">장면을 마쳤어요</SheetTitle>
      <p className="res">{r.sum}</p>
      {!side && <div className="chg"><span>{r.moved ? `${v.original ? "원래 이야기에서는" : "내가 없었다면"}: ${r.without}` : "큰 흐름은 바뀌지 않았어요. 그래도 그 자리에 있었던 일은 남아요."}</span></div>}
      {r.people.length > 0 && <div className="chg">{r.people.map((p) => <span key={p.who}><b>{nameOf(p.who)}</b> {p.text}</span>)}</div>}
      {kept && <p className="warn">남기면 ‘{kept.title}’ 기록은 지워져요.</p>}
      <div className="foot">
        <button type="button" className="btn p" disabled={busy} onClick={() => onKeep(false)}>이야기에 남기기</button>
        {!full && <button type="button" className="btn s" onClick={onMore}>조금 더 있기</button>}
      </div>
      <button type="button" className="btn g" disabled={busy} onClick={onDrop}>없던 일로 하기</button>
    </Sheet>
  );
}
