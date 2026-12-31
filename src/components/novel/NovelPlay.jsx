import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Flag } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { novelApi, novelError, novelTurn } from "../../api/novelApi";
import useDeviceProfile from "../../hooks/useDeviceProfile";
import { NORMAL_AXES } from "../../utils/relationNarrative";
import BackgroundDisplay from "../BackgroundDisplay";
import CharacterDisplay from "../CharacterDisplay";
import EntryPreparation from "../experience/EntryPreparation";
import { StageTint, useEmotionPerformance } from "../stage/cast";
import { StageDialogue } from "../stage/dialogue";
import { HeroinePanel, HistoryPanel, RelationPanel, heroineHex } from "../stage/panels";
import { MenuSheet, TopBar } from "../stage/system";
import { Button } from "../stage/ui";
import { stageFootVariant } from "../stage/flags";
import { Busy, Sheet, SheetTitle, Toast } from "./NovelUi";
import { By, Ring } from "./NovelWho";
import { WEIGHTS, asCast, beatName, byName, byText, faceImg, jo, leaveNote, placeDim, placeImg, shortName, standing, toPages, useImages, useProbe } from "./novelKit";

const LucidStore = lazy(() => import("../LucidStore"));
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const LEAD = [];

/**
 * [이야기 · docs/76] 장면 — 화면은 스토리 모드의 무대 부품(components/stage)이고, 여기서는 장면 끝내기 · 남기기처럼 작품에만 있는 것을 얹는다.
 * 지문과 대사가 한 쪽씩 넘어가고, 다 읽으면 선택지와 입력칸이 열린다.
 * 한 턴은 화면이 떠나도 서버가 끝까지 저장한다. 그래서 연결이 끊기면 다시 보내지 않고, 저장된 것을 먼저 읽는다.
 */
export default function NovelPlay() {
  const { id, sid } = useParams();
  const nav = useNavigate();
  const inside = !!useLocation().state?.in;
  const mobile = useDeviceProfile().isMobile;
  const { user, refreshUser } = useAuth();
  useImages();
  const [v, setV] = useState(null);
  const [s, setS] = useState(null);
  const [err, setErr] = useState("");
  const [live, setLive] = useState(null); // { said, beats, done, gains } — 지금 받고 있는 턴
  const [holding, setHolding] = useState(false); // 앞서 보낸 턴이 서버에서 끝나기를 기다리는 중
  const [page, setPage] = useState(0);
  const [draft, setDraft] = useState(null); // 보내지 못한 말
  const [typed, setTyped] = useState(null); // 다 찍힌 글. 찍는 중이면 null
  const [panel, setPanel] = useState(null); // menu | log | people | 인물 key
  const [seenRel, setSeenRel] = useState(null); // 닫히는 동안에도 보던 인물을 남긴다
  const [sheet, setSheetRaw] = useState(null);
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState(false);
  const [store, setStore] = useState(false);
  const alive = useRef(true);
  const running = useRef(false);
  const logEnd = useRef(null);
  const fresh = useRef(refreshUser);
  useEffect(() => { fresh.current = refreshUser; }, [refreshUser]);
  useEffect(() => { fresh.current?.(); }, []); // 에너지는 다른 화면에서 이미 썼을 수 있다
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  /** 지도로 — 지도에서 들어왔으면 한 칸 되돌아간다. note = 어느 장면이었나 { sel | done } */
  const toMap = useCallback((note) => { leaveNote(id, note); if (inside) nav(-1); else nav(`/novel/${id}`, { replace: true }); }, [id, inside, nav]);
  const say = (t) => setToast({ text: t });
  const setSheet = (x) => { if (x) setToast(null); setSheetRaw(x); };

  /** 저장된 장면을 읽는다. 턴이 아직 돌고 있으면 끝날 때까지 기다린다. */
  const settle = useCallback(async () => {
    try {
      let sc = await novelApi.scene(sid);
      for (let i = 0; sc.busy && i < 60 && alive.current; i++) {
        setHolding(true);
        await wait(1500);
        sc = await novelApi.scene(sid);
      }
      return sc;
    } finally {
      if (alive.current) setHolding(false);
    }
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
      setLive((l) => l && { ...l, done: true, gains: done.gains });
      setS((p) => ({ ...p, turn: done.turn, settled: done.settled, choices: done.choices, bonds: done.bonds, result: null }));
      if (said) fresh.current?.();
    } catch (e) {
      if (!alive.current) return;
      setLive(null);
      const sc = await settle().catch(() => null);
      if (!alive.current) return;
      if (sc) setS(sc);
      if (sc && sc.messages.length > count) { // 끊겼지만 저장은 됐다(또는 다른 창에서 이어졌다)
        const mine = sc.messages.filter((m) => m.role === "me").pop()?.text === said;
        if (said && !mine) { setDraft({ text: said }); say(novelError(e)); }
        setPage(0);
        return;
      }
      if (!said) { setErr(novelError(e, "장면을 열지 못했어요.")); return; }
      setDraft({ text: said });
      fresh.current?.();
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
      if (sc.kept) toMap({ sel: sc.kind === "SIDE" ? `s${sc.id}` : sc.episodeKey });
      else if (!sc.messages.length) run("", 0, 0);
    } catch (e) {
      if (alive.current) setErr(e?.response?.status === 404 ? "지워진 장면이에요." : novelError(e, "장면을 불러오지 못했어요."));
    }
  }, [id, sid, toMap, run, settle]);
  // 읽어 온 뒤에만 상태를 바꾼다
  useEffect(() => { Promise.resolve().then(open); }, [open]);

  const lastAi = s?.messages.length ? s.messages[s.messages.length - 1] : null;
  const pages = useMemo(() => (live ? toPages(live.beats, live.done) : toPages(lastAi?.beats, true)), [live, lastAi]);
  const at = live ? page : Math.max(page, pages.length - 1); // 다시 들어온 장면은 마지막 쪽부터
  const cur = pages[at];
  const ended = !live || live.done;
  const last = ended && at >= pages.length - 1;
  // 쪽이 그대로면 같은 객체여야 글자를 처음부터 다시 찍지 않는다
  const nth = `${s?.messages.length}-${at}`, sp = cur?.sp || "", na = cur?.na || "";
  const scene = useMemo(() => (sp || na ? { nth, isEvent: !sp, dialogue: sp, narration: na } : null), [nth, sp, na]);
  const free = last && !holding && !!cur; // 말을 건넬 수 있다. 글자가 아직 찍히는 중이어도 된다
  const ready = free && typed !== null;

  const key = s ? (s.kind === "SIDE" ? `s${s.id}` : s.episodeKey) : null;
  const leave = () => toMap({ sel: key });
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
  const keep = () => act(async () => { await novelApi.keep(sid); if (alive.current) toMap({ done: key }); });
  const drop = () => act(async () => { await novelApi.drop(sid); if (alive.current) toMap({ sel: key }); });

  const castOf = (k) => v?.cast.find((c) => c.key === k);
  // 받아 둔 턴까지 합친 기록
  const log = useMemo(() => [...(s?.messages || []), ...(live ? [...(live.said ? [{ role: "me", text: live.said }] : []), { role: "ai", beats: live.beats, bonds: live.gains }] : [])], [s, live]);
  const by = s?.by, mineKey = asCast(by) ? by.key.slice(2) : null;
  const ep = s?.kind === "EPISODE" ? v?.chapters[s.chapter - 1]?.episodes.find((e) => e.key === s.episodeKey) : null;
  const others = !v || !s ? LEAD : (ep ? ep.who : [s.who]).filter((k) => k && k !== mineKey).map(castOf).filter(Boolean);
  // 말하는 사람. 지문만 있는 쪽과 기다리는 동안에는 앞서 말한 등장인물이 남는다(아직 읽지 않은 쪽의 사람은 보지 않는다)
  const spoke = cur?.sp ? cur : pages.slice(0, at).findLast((p) => p.sp && p.who) || (s?.messages || []).flatMap((m) => (m === lastAi && !live ? [] : m.beats || [])).findLast((b) => b.k === "s" && b.who);
  const speaker = spoke ? castOf(spoke.who) : castOf(s?.who === mineKey ? null : s?.who) || others[0];
  const speakerName = spoke ? beatName(spoke) : shortName(speaker?.name);
  const emo = (cur?.sp ? cur.emo : spoke?.emo) || "neutral";
  const sprite = standing(speaker, emo);
  const bg = v && s ? placeImg(v.places.find((p) => p.key === s.place), s.time, 1920) : "";
  // 곧 나올 표정까지 받아 보고, 없는 그림은 평온으로 대신한다
  useProbe([bg, sprite?.url, ...pages.slice(at + 1, at + 4).map((p) => p.who && standing(castOf(p.who), p.emo)?.url)]);
  const perf = useEmotionPerformance({ emotion: emo.toUpperCase(), mode: sprite ? "full" : "off" });
  // 이 턴에 움직인 사이. 끝까지 읽었을 때 보인다
  const gains = live?.gains;
  const changes = useMemo(() => (last && gains?.length ? gains.flatMap((g) => NORMAL_AXES.filter((a) => g[a.key]).map((a) => ({ key: a.key, value: g[a.key], name: shortName(v?.cast.find((c) => c.key === g.who)?.name) }))) : null), [last, gains, v]);

  // 지난 대화는 방금 한 말부터 보인다
  useEffect(() => { if (panel === "log") logEnd.current?.scrollIntoView(); }, [panel]);
  // 보내고 나면 입력칸이 사라져 초점이 갈 곳을 잃는다. 읽을 차례면 '다음'으로, 말할 차례면 입력칸으로 돌려준다
  useEffect(() => {
    if (mobile || document.activeElement !== document.body) return;
    document.querySelector("[data-stage=dialogue-next], [data-stage=dialogue-body] input")?.focus({ preventScroll: true });
  }, [mobile, at, typed, ended, pages.length]);

  if (!s || !v || err) return <EntryPreparation error={err} onRetry={open} onLeave={() => nav(`/novel/${id}`, { replace: true })} leaveLabel="지도로" />;

  const full = s.turn >= s.maxTurns;
  const send = (t) => {
    const x = t.trim();
    if (!x || !free || full || running.current) { if (x) setDraft({ text: x }); return; }
    setS((p) => ({ ...p, messages: log }));
    run(x, log.length, s.turn);
  };
  const place = v.places.find((p) => p.key === s.place);
  const settled = s.settled && ready && s.turn > 0; // 한마디도 안 한 장면은 끝낼 수 없다
  // 그림이 없는 인물들은 글자 도장으로 자리를 보인다. 그림이 있으면 말하는 사람을 크게 세운다
  const ring = !!by && others.length > 0 && others.every((c) => !c.img);
  const seal = !ring && !sprite && (cur?.sp || speaker) && (speaker?.seal || speakerName?.[0]);

  // 사이 — 이 장면의 사람들 먼저, 그다음 이미 사이가 있는 사람들
  const bondOf = (k) => s.bonds?.find((x) => x.who === k);
  const people = !s.bonds ? [] : [...others, ...s.bonds.map((x) => castOf(x.who)).filter((c) => c && !others.includes(c))]
    .map((c) => ({ characterId: c.key, name: shortName(c.name), profileImageUrl: faceImg(c), dynamicRelationTag: bondOf(c.key)?.tag, stats: bondOf(c.key) || {} }));
  const isPerson = people.some((p) => p.characterId === panel);
  if (isPerson && seenRel !== panel) setSeenRel(panel);
  const rel = people.find((p) => p.characterId === (isPerson ? panel : seenRel));
  // 방금 턴이 움직이기 전의 값 — '이만큼 올랐어요'가 화면의 칩과 같은 턴을 말한다
  const step = log.findLast((m) => m.role === "ai")?.bonds?.find((g) => g.who === rel?.characterId);
  const before = rel && Object.fromEntries(NORMAL_AXES.map((a) => [a.key, (rel.stats[a.key] || 0) - (step?.[a.key] || 0)]));
  const mine = !!by && (mineKey || !v.me?.hero) && byText(by);

  // 아직 읽지 않은 쪽은 지난 대화에도 없다
  const history = log.flatMap((m, i) => {
    if (m.role === "me") return [{ role: "USER", cleanContent: m.text }];
    const now = i === log.length - 1 && !last;
    const l = (now ? pages.slice(0, at + 1) : toPages(m.beats, true)).map((p) => (p.sp ? { role: p.who ? "ASSISTANT" : "NPC", speaker: beatName(p), who: p.who, cleanContent: p.na ? `*${p.na}*\n${p.sp}` : p.sp } : { role: "SYSTEM", cleanContent: p.na }));
    const d = (m.bonds || []).map((g) => ({ characterName: shortName(castOf(g.who)?.name), changes: Object.fromEntries(NORMAL_AXES.map((a) => [a.key, g[a.key]])) }));
    if (d.length && l.length && !now) l[l.length - 1].statDeltas = d;
    return l;
  });
  const finishButton = <Button variant="primary" block icon={Flag} disabled={busy} onClick={finish}>여기서 장면 끝내기</Button>;

  return (
    <>
      <div className="fixed inset-0 font-sans overflow-hidden bg-gray-900" inert={!!sheet}>
        <div className="absolute inset-0" style={placeDim(place, s.time) ? { filter: "brightness(.6) saturate(.75)" } : undefined}>
          <BackgroundDisplay worldId="novel" dynamicBackgroundUrl={bg} enableKenBurns />
        </div>
        <StageTint perf={perf} />
        <div className="absolute inset-0 z-0">
          <CharacterDisplay emotion={sprite?.emotion} outfit={sprite?.outfit} defaultOutfit={sprite?.outfit} characterSlug={sprite?.characterSlug ?? null} defaultImageUrl={sprite?.defaultImageUrl}
            portrait={mobile} stageFx stagePerf={perf} stageFoot={stageFootVariant()} />
        </div>
        {(ring || seal) && (
          <div className={`nv v-play ${mobile ? "vp-m" : "vp-d"}`} style={{ background: "none", pointerEvents: "none" }}>
            {ring ? <Ring me={{ name: by.name, cast: castOf(mineKey) }} others={others} weight={by.weight} on={cur?.who} mobile={mobile} play /> : <div className="sealbig" aria-hidden="true">{seal}</div>}
          </div>
        )}

        <StageDialogue
          mobile={mobile}
          storyV2Mode
          chatMode="STORY"
          characterName={speakerName}
          speaker={speakerName}
          speakerIsNpc={!speaker}
          nameColor={people.length ? heroineHex(speaker?.key, people) : undefined}
          scene={scene}
          isTyping={!cur || holding}
          awaitingFinalResult={!ended && !!cur}
          hasNextScene={at < pages.length - 1}
          onNextScene={() => { if (at < pages.length - 1) setPage(at + 1); }}
          lastUserText={log.findLast((m) => m.role === "me")?.text || ""}
          emotion={emo}
          statChanges={changes}
          statusLabel={bondOf(speaker?.key)?.tag || ""}
          onOpenStatusPanel={people.length ? () => setPanel(people.some((p) => p.characterId === speaker?.key) ? speaker.key : "people") : undefined}
          dialogueOptions={last && cur ? s.choices : []}
          onSelectDialogueOption={send}
          onSend={send}
          energy={user?.energy ?? Infinity}
          isSubscriber={!!user?.subscriptionTier}
          turnCost={v.turnEnergy}
          onOpenStore={() => setStore(true)}
          maxLen={500}
          draft={draft}
          placeholder={by?.weight === "EXTRA" ? "지켜보거나, 작게 움직여 보세요" : "직접 말하거나 행동을 적어 보세요"}
          sim={{ onLineDone: setTyped, waitText: "이야기를 이어 쓰고 있어요", above: settled && !full ? finishButton : null, bar: full && ready ? finishButton : null }}
        />

        <p role="status" className="sr-only">{ended || sp || na ? [na, sp && `${speakerName}: ${sp}`].filter(Boolean).join(" ") : ""}</p>

        <TopBar
          mobile={mobile}
          backLabel="지도로"
          onBack={() => (log.length ? setSheet({ k: "exit" }) : leave())}
          title={s.title}
          subtitle={[s.kind === "SIDE" ? `${s.chapter}장과 ${s.chapter + 1}장 사이` : `${s.chapter}장`, s.spot || place?.name, mine].filter(Boolean).join(" · ")}
          whoLabel={by ? `${s.title} — ${shortName(by.name)}` : undefined}
          onOpenWho={by ? () => setSheet({ k: "who" }) : undefined}
          energy={user?.energy}
          paidEnergy={user?.paidEnergy}
          onOpenEnergy={() => setStore(true)}
          onOpenHistory={() => setPanel("log")}
          onOpenMenu={() => setPanel("menu")}
        />
        <MenuSheet
          open={panel === "menu"}
          onClose={() => setPanel(null)}
          nav={{ onRelation: people.length ? () => setPanel("people") : undefined, relationTitle: "인물 관계", relationHint: `${by ? shortName(by.name) : "나"}${by ? jo(shortName(by.name), "을", "를") : "를"} 어떻게 여기는지`, onHistory: () => setPanel("log") }}
          store={{ energy: user?.energy, freeEnergy: user?.freeEnergy, paidEnergy: user?.paidEnergy, onOpen: () => setStore(true) }}
        />
        <HistoryPanel open={panel === "log"} onClose={() => setPanel(null)} messages={history} endRef={logEnd} accentOf={(m) => heroineHex(m.who, people)} />
        <HeroinePanel open={panel === "people"} onClose={() => setPanel(null)} heroines={people} currentSpeakerCharacterId={speaker?.key ?? null} onSelect={(h) => setPanel(h.characterId)} />
        <RelationPanel open={isPerson} onClose={() => setPanel(null)} loadSecretStatus={false} characterId={rel?.characterId} characterName={rel?.name} avatarUrl={rel?.profileImageUrl}
          stats={rel?.stats} relationTag={rel?.dynamicRelationTag || ""} before={before} emotion={rel?.characterId === speaker?.key ? emo : "neutral"} />
      </div>

      {sheet?.k === "who" && <WhoSheet by={by} side={s.kind === "SIDE"} ask={ep ? () => novelApi.hint(id, { episodeKey: ep.key, as: by.key }) : null} onClose={() => setSheet(null)} />}
      {sheet?.k === "ending" && <Sheet><SheetTitle>장면을 정리하고 있어요<Busy /></SheetTitle><p className="lead">이 일로 무엇이 달라졌는지 살펴보는 중이에요.</p></Sheet>}
      {sheet?.k === "end" && s.result && <EndSheet v={v} s={s} full={full} busy={busy} onKeep={keep} onMore={() => setSheet(null)} onDrop={drop} />}
      {sheet?.k === "exit" && (
        <Sheet onClose={() => setSheet(null)}>
          <SheetTitle>지도로 돌아갈까요?</SheetTitle>
          <div className="opts">
            {s.turn > 0 && <button type="button" className="opt rec" disabled={busy || !ended} onClick={finish}><b>여기까지로 끝내기</b><span>지금까지의 일로 장면을 마무리해요.</span></button>}
            <button type="button" className="opt" onClick={leave}><b>잠깐 나가기</b><span>나중에 이 자리에서 이어서 할 수 있어요.</span></button>
            <button type="button" className="opt" disabled={busy || !ended} onClick={drop}><b>없던 일로 하기</b><span>이번 대화를 지우고 나가요. 되돌릴 수 없어요.</span></button>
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

function EndSheet({ v, s, full, busy, onKeep, onMore, onDrop }) {
  const r = s.result, side = s.kind === "SIDE";
  const nameOf = (k) => shortName(v.cast.find((c) => c.key === k)?.name);
  if (s.by) {
    return (
      <Sheet onClose={full ? undefined : onMore}>
        <SheetTitle>{s.title}</SheetTitle>
        <p className="who2"><By by={s.by} side={side} /></p>
        <p className="res">{r.sum}</p>
        {!side && r.moved && r.without && <div className="trace"><small>{asCast(s.by) ? "원래 이야기에서는" : `${shortName(s.by.name)}${jo(shortName(s.by.name), "이", "가")} 없었다면`}</small>{r.without}</div>}
        {r.left && <div className="trace me1"><small>남은 것</small>{r.left}</div>}
        <div className="foot">
          <button type="button" className="btn p" disabled={busy} onClick={onKeep}>이야기에 남기기</button>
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
      {!side && r.moved && r.without && <div className="chg"><span>{v.original ? "원래 이야기에서는" : "내가 없었다면"}: {r.without}</span></div>}
      {r.people.length > 0 && <div className="chg">{r.people.map((p) => <span key={p.who}><b>{nameOf(p.who)}</b> {p.text}</span>)}</div>}
      <div className="foot">
        <button type="button" className="btn p" disabled={busy} onClick={onKeep}>이야기에 남기기</button>
        {!full && <button type="button" className="btn s" onClick={onMore}>조금 더 있기</button>}
      </div>
      <button type="button" className="btn g" disabled={busy} onClick={onDrop}>없던 일로 하기</button>
    </Sheet>
  );
}
