import { useCallback, useEffect, useRef, useState } from "react";
import { simApi, simError, simErrorText, simOpeningPath } from "./api";
import { EXIT_LINE, premiseBody } from "./copy";
import { playCurtain, releaseCurtain, isCurtainUp } from "./curtain";
import { WATCH_KICK, watchHold } from "./motion";
import { IfChip, SimTag } from "./SimChip";
import { SimBackdrop, SimBand, SimFrame } from "./SimStage";
import { EndedBar, LetButton, ReplayBar, SimTrouble, StandInPick, WatchBar } from "./SimBars";
import ComposeSheet from "./ComposeSheet";
import ArchiveSheet from "./ArchiveSheet";
import EndSheet from "./EndSheet";

/**
 * [스토리 시뮬레이터 「만약에…」] 스토리 채팅 화면(ChatPageV2)에 붙는 조종부. 정본 aichat docs/73 §H.
 *
 * 페이지는 이 훅 하나를 부르고, 돌려받은 조각을 정해진 자리에 끼운다(전부 null이면 아무것도 바뀌지 않는다).
 *   dialogue  → StageDialogue의 `sim` prop (칩 · 가정 속 표지 · 입력 자리 대체)
 *   backdrop  → 배경 위, 캐릭터 아래
 *   chrome    → 가정 프레임 · 가정 띠
 *   sheets    → 상황 만들기 · 외전 보관함 · 끝 카드
 *   onBack    → 상단 바 뒤로(가정 방이면 본편 방으로)
 *
 * 꺼져 있으면(on=false) 상태만 만들고 아무 API도 부르지 않으며 모든 조각이 null이다.
 *
 * 서버와의 약속(§H-3) 밖에서 정한 것 — 통합할 때 맞춰 볼 것:
 *   · 방 상세 응답의 `simulation` 필드로 가정 방을 안다(없으면 본편 방).
 *   · 턴이 끝날 때마다 GET /sims/{id}, 4턴째부터 물음이 있으면 대신 POST check.
 *   · 끝: turn ≥ maxTurns, 또는 closing=true였던 다음 턴이 끝났을 때, 또는 스트림이 409(SIM_FINISHED).
 *   · 직접 ↔ 지켜보기 전환은 화면 안에서만 한다(서버에 알리는 호출이 계약에 없다).
 */
export default function useStorySim({
  on,
  api = simApi,
  roomId,
  v2Room,
  isLoading,
  isTyping,
  awaitingFinalResult,
  sceneQueueLength,
  messages,
  energy,
  sendCost,
  mobile,
  navigate,
  showToast,
  errorRef,
  // 페이지 함수 — 매 렌더 새로 만들어지는 것도 있어 최신 값을 ref로 쥔다
  send,
  nextScene,
  opening,
  openStore,
  openHistory,
}) {
  const simulation = on ? v2Room?.simulation || null : null;
  const isSimRoom = !!simulation;
  const isMainRoom = on && !!v2Room && !simulation;
  const simId = simulation?.simId ?? null;
  const heroineName = v2Room?.heroines?.[0]?.name || "";
  const busy = !!(isTyping || awaitingFinalResult);

  const fns = useRef({});
  const latest = useRef({});
  useEffect(() => {
    fns.current = { send, nextScene, opening, openStore, openHistory, navigate, showToast };
    latest.current = { messages, energy, sendCost, busy };
  });

  // ── 가정 상태 (서버 SimView — 방 상세에서 받은 것을 내 호출 결과로 덮는다) ──
  const [viewSt, setViewSt] = useState({ id: null, v: null });
  const view = isSimRoom ? (viewSt.id === simId && viewSt.v ? viewSt.v : simulation) : null;
  const viewRef = useRef(view);
  useEffect(() => { viewRef.current = view; });
  const setView = useCallback((v) => { if (v && v.simId != null) setViewSt({ id: v.simId, v }); }, []);

  const [modeSt, setModeSt] = useState({ id: null, mode: null });
  const mode = isSimRoom ? (modeSt.id === simId && modeSt.mode ? modeSt.mode : view?.playMode || "DIRECT") : null;
  const setMode = useCallback((m) => setModeSt({ id: simId, mode: m }), [simId]);

  const [paused, setPaused] = useState(false);
  const [phase, setPhase] = useState("running"); // running | holding | fetching | sending
  const [trouble, setTrouble] = useState(null); // { kind: turn|energy|opening|end, message }
  const [pendingLine, setPendingLine] = useState(null); // 대역이 하려던 말
  const [standInSent, setStandInSent] = useState(null); // 방금 대역이 보낸 말 (내 말 옆 "대역" 표지)
  const [postTurn, setPostTurn] = useState(false);
  const [ending, setEnding] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const [lineDone, setLineDone] = useState(null); // 지금 장면 글이 다 찍혔으면 그 글, 아니면 null
  const [kick, setKick] = useState(false);

  // ── 본편 방 상태 ──
  const [chipHidden, setChipHidden] = useState(false);
  const [compose, setCompose] = useState({ open: false, seq: 0 });
  const [archiveOpen, setArchiveOpen] = useState(false);

  // ── 막 걷기: 새 화면이 다 뜨면 ──
  useEffect(() => {
    if (!on || isLoading) return;
    if (isCurtainUp()) releaseCurtain();
  }, [on, isLoading]);

  // ━━━━━━━━━━━━━━━━━━━━ 끝내기 ━━━━━━━━━━━━━━━━━━━━
  const endingRef = useRef(false);
  const doEnd = useCallback(async () => {
    const v = viewRef.current;
    if (!v || endingRef.current) return;
    endingRef.current = true;
    setEnding(true);
    setPendingLine(null);
    try {
      const next = await api.end(v.simId);
      setView(next);
      setTrouble(null);
      setEndOpen(true);
    } catch (err) {
      // 이미 끝난 가정일 수 있다 — 상태를 다시 보고 판단한다
      try {
        const now = await api.get(v.simId);
        if (now?.status && now.status !== "ACTIVE") { setView(now); setEndOpen(true); return; }
      } catch { /* 아래로 */ }
      setTrouble({ kind: "end", message: simErrorText(simError(err), "잠시 뒤 다시 시도해 주세요.") });
    } finally {
      endingRef.current = false;
      setEnding(false);
    }
  }, [api, setView]);

  // ━━━━━━━━━━━━━━━━━━━━ 턴이 끝날 때마다 ━━━━━━━━━━━━━━━━━━━━
  // 대역이 보낸 한 턴의 결과를 가린다: 시작했는가(sawBusy) · 내 말이 남았는가(실패하면 페이지가 걷어 낸다)
  const track = useRef({ phase: "idle", before: 0, sawBusy: false, line: null });
  const userCount = () => (latest.current.messages || []).filter((m) => m.role === "USER").length;

  const prevBusy = useRef(false);
  useEffect(() => {
    if (!isSimRoom) return;
    const was = prevBusy.current;
    prevBusy.current = busy;
    if (busy && track.current.phase === "sending") track.current.sawBusy = true;
    if (busy && !was && track.current.phase !== "sending") {
      // 내가 직접 보냈다 — 대역의 남은 제안은 거둔다
      setPendingLine(null);
      setStandInSent(null);
    }
    if (!was || busy) return;

    // 한 턴이 끝났다
    if (track.current.phase === "sending") {
      const ok = userCount() > track.current.before;
      const line = track.current.line;
      track.current = { phase: "idle", before: 0, sawBusy: false, line: null };
      setPhase("running");
      if (!ok) {
        setPendingLine(line); // 다시 시도하면 같은 말로
        setStandInSent(null);
        setTrouble((t) => t || { kind: "turn", message: null });
      }
    }
    const v = viewRef.current;
    if (!v || v.status !== "ACTIVE") return;
    const prevTurn = v.turn ?? 0;
    const prevClosing = !!v.closing;
    setPostTurn(true);
    (async () => {
      try {
        let next = await api.get(v.simId);
        const advanced = (next?.turn ?? 0) > prevTurn;
        if (next?.status === "ACTIVE" && advanced && next.turn >= 4 && next.question && !next.closing) {
          next = await api.check(v.simId);
        }
        setView(next);
        if (next?.status === "ENDED") { setEndOpen(true); return; }
        if (next?.status === "ACTIVE" && advanced && (next.turn >= (next.maxTurns ?? 8) || prevClosing)) {
          await doEnd();
        }
      } catch {
        /* 상태 새로고침 실패는 진행을 막지 않는다 — 다음 턴에서 다시 본다 */
      } finally {
        setPostTurn(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- busy 전이만 본다
  }, [busy, isSimRoom]);

  // 스트림 오류 가로채기 — 페이지의 handleV2StreamError가 맨 앞에서 부른다
  useEffect(() => {
    if (!errorRef) return undefined;
    errorRef.current = (err) => {
      const v = viewRef.current;
      if (!isSimRoom || !v) return false;
      if (err?.errorCode === "SIM_FINISHED" || err?.status === 409) {
        track.current = { phase: "idle", before: 0, sawBusy: false, line: null };
        setPhase("running");
        void doEnd();
        return true; // "오류" 토스트를 띄우지 않는다 — 끝 카드로 간다
      }
      if (err?.errorCode === "INSUFFICIENT_ENERGY" || err?.status === 402) {
        setTrouble({ kind: "energy" });
        return false; // 충전 창은 페이지가 평소대로 연다
      }
      return false;
    };
    return () => { errorRef.current = null; };
  }, [errorRef, isSimRoom, doEnd]);

  // ━━━━━━━━━━━━━━━━━━━━ 첫 장면 ━━━━━━━━━━━━━━━━━━━━
  const openingFired = useRef(null);
  const [openingRetry, setOpeningRetry] = useState(0);
  useEffect(() => {
    if (!isSimRoom || isLoading || !view || view.status !== "ACTIVE" || !view.needsOpening) return;
    if (openingFired.current === view.simId || busy) return;
    const sid = view.simId;
    openingFired.current = sid;
    Promise.resolve(fns.current.opening?.(v2Room?.heroines, {
      path: simOpeningPath(sid),
      onFail: () => setTrouble({ kind: "opening", message: "연결을 확인하고 다시 시도해 주세요. 에너지는 쓰지 않았어요." }),
    })).then((r) => {
      // 페이지 가드에 걸려 건너뛰었으면(false) 다음 기회에 다시 연다 — 빈 무대로 멈추지 않게
      if (r === false && openingFired.current === sid) {
        openingFired.current = null;
        if (openingRetry < 3) setTimeout(() => setOpeningRetry((n) => n + 1), 800);
        else setTrouble({ kind: "opening", message: "첫 장면을 열지 못했어요. 다시 시도해 주세요." });
      }
    });
  }, [isSimRoom, isLoading, view, busy, v2Room?.heroines, openingRetry]);

  // 에너지가 다시 차면 멈춘 자리에서 이어 간다(지켜보기는 바로 다음 차례로)
  useEffect(() => {
    if (trouble?.kind === "energy" && typeof energy === "number" && typeof sendCost === "number" && energy >= sendCost) {
      setTrouble(null);
      setKick(true);
    }
  }, [trouble, energy, sendCost]);

  // 들어왔는데 이미 다 쓴 가정 / 끝났는데 안 고른 가정
  const entryChecked = useRef(null);
  useEffect(() => {
    if (!isSimRoom || isLoading || !view || entryChecked.current === view.simId) return;
    entryChecked.current = view.simId;
    if (view.status === "ENDED") setEndOpen(true);
    else if (view.status === "ACTIVE" && (view.turn ?? 0) >= (view.maxTurns ?? 8) && !busy) void doEnd();
  }, [isSimRoom, isLoading, view, busy, doEnd]);

  // ━━━━━━━━━━━━━━━━━━━━ 지켜보기 ━━━━━━━━━━━━━━━━━━━━
  // 화면을 떠나면 멈춘다 — 서버가 혼자 끝까지 달리지 않게(docs/73 B-4)
  useEffect(() => {
    if (!isSimRoom) return undefined;
    const onVis = () => { if (document.hidden) setPaused(true); };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [isSimRoom]);

  const skipRef = useRef(null);
  const pendingRef = useRef(pendingLine);
  useEffect(() => { pendingRef.current = pendingLine; });
  // 대역 한 줄 받기 — 같은 줄을 두 번 부르지 않게 진행 중인 요청을 하나만 둔다
  const prefetch = useRef({ simId: null, promise: null });
  const inflight = useRef(false); // 받기·보내기가 진행 중

  const fetchLine = useCallback((sid) => {
    if (prefetch.current.simId === sid && prefetch.current.promise) return prefetch.current.promise;
    const promise = api.standIn(sid, viewRef.current?.standInTone || undefined)
      .then((res) => String(res?.line || "").trim())
      .finally(() => { if (prefetch.current.promise === promise) prefetch.current = { simId: null, promise: null }; });
    prefetch.current = { simId: sid, promise };
    return promise;
  }, [api]);

  const sendStandIn = useCallback(async (sid) => {
    if (inflight.current) return;
    inflight.current = true;
    let line = pendingRef.current;
    if (!line) {
      setPhase("fetching");
      try {
        line = await fetchLine(sid);
      } catch (err) {
        inflight.current = false;
        setPhase("running");
        setTrouble({ kind: "turn", message: `대역이 할 말을 고르지 못했어요. ${simErrorText(simError(err), "")}`.trim() });
        return;
      }
      if (!line) { inflight.current = false; setPhase("running"); setTrouble({ kind: "turn", message: "대역이 할 말을 고르지 못했어요." }); return; }
    }
    const { energy: en, sendCost: cost } = latest.current;
    if (typeof en === "number" && typeof cost === "number" && en < cost) {
      inflight.current = false;
      setPendingLine(line);
      setPhase("running");
      setTrouble({ kind: "energy" });
      return;
    }
    setPendingLine(null);
    setStandInSent(line);
    setPhase("sending");
    track.current = { phase: "sending", before: userCount(), sawBusy: false, line };
    try {
      await fns.current.send?.(line);
    } finally {
      inflight.current = false;
    }
    // 보내기가 시작도 못 했으면(페이지 가드에 걸림) 루프를 세운다 — 오류에서 다시 돌지 않는다
    setTimeout(() => {
      if (track.current.phase === "sending" && !track.current.sawBusy) {
        track.current = { phase: "idle", before: 0, sawBusy: false, line: null };
        setPhase("running");
        setPendingLine(line);
        setStandInSent(null);
        setTrouble({ kind: "turn", message: "대역의 말을 보내지 못했어요." });
      }
    }, 400);
  }, [fetchLine]);

  const watching = isSimRoom && mode === "WATCH" && view?.status === "ACTIVE";
  useEffect(() => {
    if (!watching || paused || trouble || busy || postTurn || ending || endOpen) return undefined;
    if (track.current.phase === "sending" || inflight.current) return undefined;
    if (view?.needsOpening && openingFired.current !== view.simId) return undefined;
    if (lineDone === null) return undefined;
    if ((view?.turn ?? 0) >= (view?.maxTurns ?? 8)) return undefined;

    const wait = kick ? WATCH_KICK : watchHold(lineDone);
    const sid = view.simId;
    const queued = sceneQueueLength > 0;
    // 마지막 장면이면 머무는 동안 대역의 다음 한 줄을 미리 받아 둔다(B-4 — 미리 만드는 것은 대역의 한 줄뿐).
    // 받아 둔 줄은 "내가 말할게"를 눌러도 버리지 않고 "대역이라면"으로 남는다.
    let alive = true;
    if (!queued && !pendingRef.current) {
      fetchLine(sid).then(
        (line) => { if (alive && line && !pendingRef.current) setPendingLine(line); },
        () => { /* 보낼 때 다시 받는다 — 거기서 실패하면 멈춘다 */ },
      );
    }
    const fire = () => {
      clearTimeout(timer);
      skipRef.current = null;
      setKick(false);
      if (queued) { setPhase("running"); fns.current.nextScene?.(); return; }
      void sendStandIn(sid);
    };
    const timer = setTimeout(fire, wait);
    skipRef.current = fire;
    setPhase("holding");
    return () => {
      alive = false;
      clearTimeout(timer);
      if (skipRef.current === fire) skipRef.current = null;
      setPhase((p) => (p === "holding" ? "running" : p));
    };
  }, [watching, paused, trouble, busy, postTurn, ending, endOpen, lineDone, sceneQueueLength, kick, view?.turn, view?.maxTurns, view?.needsOpening, view?.simId, sendStandIn, fetchLine]);

  // ━━━━━━━━━━━━━━━━━━━━ 남기기 ━━━━━━━━━━━━━━━━━━━━
  const resolve = useCallback(async (how) => {
    const v = viewRef.current;
    if (!v) return { error: "이야기를 찾지 못했어요." };
    let next;
    try {
      next = await api.resolve(v.simId, how);
    } catch (err) {
      return { error: simErrorText(simError(err), "잠시 뒤 다시 시도해 주세요.") };
    }
    const line = EXIT_LINE[how] || EXIT_LINE.DISCARD;
    await playCurtain({ tone: line.tone, head: line.head, body: line.body });
    setEndOpen(false);
    fns.current.navigate?.(`/v2/chat/${next?.parentRoomId || v.parentRoomId}`, { replace: true });
    return {};
  }, [api]);

  // ━━━━━━━━━━━━━━━━━━━━ 본편 방: 열기 ━━━━━━━━━━━━━━━━━━━━
  const goSimRoom = useCallback((v) => {
    if (!v?.simRoomId) return;
    fns.current.navigate?.(`/v2/chat/${v.simRoomId}`);
  }, []);

  const onStarted = useCallback(async (v, premise) => {
    setCompose((c) => ({ ...c, open: false }));
    await playCurtain({ tone: "sim", head: "만약에,", body: premiseBody(v?.premiseText) || premise });
    goSimRoom(v);
  }, [goSimRoom]);

  const onDisabled = useCallback(() => {
    setCompose((c) => ({ ...c, open: false }));
    setChipHidden(true);
    fns.current.showToast?.("지금은 「만약에」를 열 수 없어요.", "info");
  }, []);

  // ━━━━━━━━━━━━━━━━━━━━ 조각 ━━━━━━━━━━━━━━━━━━━━
  const takeOver = useCallback(() => {
    skipRef.current = null;
    setMode("DIRECT");
    setPaused(false);
    setPhase("running");
    fns.current.showToast?.("다음 내 차례부터 직접 말해요", "info");
  }, [setMode]);

  const letGo = useCallback(() => {
    setMode("WATCH");
    setPaused(false);
    setKick(true);
  }, [setMode]);

  const retry = useCallback(() => {
    if (!trouble) return;
    if (trouble.kind === "opening") { window.location.reload(); return; }
    if (trouble.kind === "end") { setTrouble(null); void doEnd(); return; }
    setTrouble(null);
    setKick(true);
  }, [trouble, doEnd]);

  const parentRoomId = view?.parentRoomId;
  const goParent = useCallback(() => {
    if (parentRoomId) fns.current.navigate?.(`/v2/chat/${parentRoomId}`);
  }, [parentRoomId]);

  const onLineDone = useCallback((text) => setLineDone(text), []);

  const status = view?.status;
  const replay = isSimRoom && ["CANON", "DREAM", "DISCARDED"].includes(status);
  const ended = isSimRoom && status === "ENDED";
  const active = isSimRoom && status === "ACTIVE";
  const closing = active && !!view?.closing;

  const troubleNode = trouble && isSimRoom ? (
    <SimTrouble
      kind={trouble.kind}
      message={trouble.message}
      busy={ending}
      onRetry={trouble.kind === "energy" ? null : retry}
      onEnd={active ? doEnd : null}
      onStore={trouble.kind === "energy" ? () => fns.current.openStore?.("energy") : null}
    />
  ) : null;

  const dialogue = (() => {
    if (!on) return null;
    if (isMainRoom) {
      return chipHidden ? null : { lead: <IfChip onClick={() => setCompose((c) => ({ open: true, seq: c.seq + 1 }))} /> };
    }
    if (!isSimRoom) return null;
    const base = { hideActions: ["TIME_ADVANCE", "MOVE"], nameTag: <SimTag />, userTagFor: standInSent, onLineDone };
    if (replay) return { ...base, bar: <ReplayBar onHistory={() => fns.current.openHistory?.()} onBack={goParent} /> };
    if (ended) return { ...base, bar: <EndedBar onOpen={() => setEndOpen(true)} /> };
    if (mode === "WATCH") {
      return {
        ...base,
        bar: (
          <div className="space-y-2">
            {troubleNode}
            <WatchBar
              phase={phase}
              paused={paused}
              onPauseToggle={() => { setPaused((p) => !p); if (paused) setKick(true); }}
              onTakeOver={takeOver}
              onSkip={() => skipRef.current?.()}
            />
          </div>
        ),
      };
    }
    return {
      ...base,
      above: (
        <>
          {troubleNode}
          {!busy ? <StandInPick line={pendingLine} disabled={busy} onPick={(t) => { setPendingLine(null); void fns.current.send?.(t); }} /> : null}
        </>
      ),
      composerLead: <LetButton onClick={letGo} disabled={busy || ending} mobile={mobile} />,
    };
  })();

  const backdrop = isSimRoom ? <SimBackdrop view={view} dayPart={v2Room?.currentDayPart} /> : null;

  const chrome = isSimRoom ? (
    <>
      <SimFrame />
      <SimBand view={view} onEnd={active ? doEnd : null} endDisabled={busy || ending} replay={replay} closing={closing} />
    </>
  ) : null;

  const sheets = !on ? null : isMainRoom ? (
    <>
      <ComposeSheet
        key={compose.seq}
        open={compose.open}
        onClose={() => setCompose((c) => ({ ...c, open: false }))}
        roomId={roomId}
        api={api}
        heroineName={heroineName}
        sendCost={sendCost}
        onStarted={onStarted}
        onResume={(v) => { setCompose((c) => ({ ...c, open: false })); goSimRoom(v); }}
        onDisabled={onDisabled}
        onOpenArchive={() => { setCompose((c) => ({ ...c, open: false })); setArchiveOpen(true); }}
      />
      <ArchiveSheet
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        roomId={roomId}
        api={api}
        onOpenSim={(v) => { setArchiveOpen(false); goSimRoom(v); }}
      />
    </>
  ) : isSimRoom ? (
    <EndSheet key={view?.simId} open={endOpen && (ended || !!view?.result)} onClose={() => setEndOpen(false)} view={view} heroineName={heroineName} onResolve={resolve} />
  ) : null;

  return {
    isSimRoom,
    dialogue,
    backdrop,
    chrome,
    sheets,
    onBack: isSimRoom && parentRoomId ? goParent : undefined,
    backLabel: isSimRoom && parentRoomId ? "본편으로" : undefined,
  };
}
