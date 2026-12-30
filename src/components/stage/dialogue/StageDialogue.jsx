import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import { Brush, ChevronDown, ChevronRight, HelpCircle, Loader2, Rocket, Send, ShoppingBag, Sparkles } from "lucide-react";
import { sanitizeScene } from "../../../utils/dialogueSanitizer";
import { sfx } from "../../../utils/sfx";
import { derivePulse, deltaSumOfChanges } from "../../../utils/relationNarrative";
import { scenePresentationKey } from "../../../utils/ttsScene";
import { VoiceListenButton } from "../../VoiceControls";
import { DUR, EASE, LOOP, SPRING, TRANSITION, TYPE_MS, pressable, useStageMotion } from "../motion";
import { Button, Chip, Notice } from "../ui";
import GainLane from "./GainLane";
import useTypedText from "./useTypedText";
import StoryChoices from "./StoryChoices";

/**
 * [채팅 무대 4단계] 대화 층(L3) — 자유 채팅.
 *
 * 운영 DialogueBox가 하던 일을 같은 약속(props)으로 받아 새 모습으로 그린다.
 * 상태·서버 호출은 페이지가 그대로 쥔다. 여기는 표시와 입력만 한다.
 * 정본: aichat docs/70 M-4 4단계 · 목업 70_assets/chat_stage_mockup_r2.html (.dlg)
 *
 * 위에서 아래로: 관계 변화 칩 → 내가 보낸 말 → 이름 줄(이름 · 대사/속마음 탭 · 듣기 · 부스트 · 심박 알약)
 *               → 본문(지문 · 대사 / 대기 문구) → 안내 카드 → 입력창
 *
 * DialogueBox에 없던 props
 *   lastUserText   방금 내가 보낸 말 (없으면 그리지 않는다)
 *   nameColor      이름표 옆 막대 색 — 지금 감정의 색
 *   statusLabel    관계 단계 이름 ("지인" 등). 심박 알약 뒤에 붙는다
 *   statusHint     심박 알약이 여는 것의 이름 (기본 "관계 보기", 스토리는 "인물 관계 보기")
 *
 * [6단계] 스토리(storyV2Mode)에서는 입력창 위에 선택지 · 행동 칩(StoryChoices)이 놓이고,
 * 사건 장면 뒤에도 입력창이 남는다(운영과 같다 — 사건이 상황을 던지고 유저가 받아친다).
 */
const MAX_LEN = 200;
const WAIT_LINES = ["당신의 말을 듣고 있어요", "어떻게 답할지 고르는 중이에요", "말을 다듬고 있어요"];

export default function StageDialogue({
  characterName,
  scene: rawScene,
  onSend,
  isTyping,
  affection,
  energy,
  onNextScene,
  hasNextScene,
  nickname,
  boostMode = false,
  isSubscriber = false,
  chatMode = "SANDBOX",
  onOpenStore,
  sceneDraw = null, // 이 장면 그리기: { cost, busy, drawn, disabled, onRequest } 또는 null(기능 꺼짐 · 숨김)
  emotion = null,
  pulse: pulseProp = null,
  isSecretMode = false,
  lust = 0,
  onOpenStatusPanel,
  statusToggleRef = null,
  statChanges = null,
  innerThought = null,
  thoughtUnlocked = false,
  topicConcluded = false,
  eventStatus = null,
  speaker = null,
  voice = null,
  awaitingFinalResult = false,
  onRequestDirector,
  directorLoading = false,
  mobile = false,
  lastUserText = "",
  nameColor = "#d2c3fa",
  statusLabel = "",
  statusHint = "관계 보기",
  speakerIsNpc, // 페이지가 알려 주면 그대로 쓴다. 스토리는 장면마다 말하는 인물이 바뀌어 이름 비교로는 가릴 수 없다
  storyV2Mode = false,
  dialogueOptions = [],
  onSelectDialogueOption,
  showStoryActions = false,
  onStoryAction,
  // [스토리 시뮬레이터] ?sim=1 일 때만 채워진다(aichat docs/73 §H). null이면 이 화면은 종전과 같다.
  //   { lead, hideActions, nameTag, userTagFor, above, composerLead, bar, onLineDone, waitText }
  sim = null,
  // [이야기 · docs/76 13장] 작품의 장면이 채운다. 비어 있으면 종전과 같다.
  turnCost = null, // 한 번 보내는 데 드는 에너지
  maxLen = MAX_LEN,
  placeholder = null,
  draft = null, // { text } — 보내지 못한 말을 입력칸에 되돌려 준다. 새 객체가 올 때 한 번만 넣는다
}) {
  const { reduce } = useStageMotion();
  const [input, setInput] = useState("");
  const [tabSt, setTabSt] = useState({ key: null, tab: "line" });
  const [help, setHelp] = useState(false);
  const [drafted, setDrafted] = useState(draft);
  if (draft !== drafted) { setDrafted(draft); if (draft) setInput(draft.text); }
  const pulseCtl = useAnimationControls();

  const knownNames = useMemo(() => [characterName, nickname].filter(Boolean), [characterName, nickname]);
  const scene = useMemo(() => sanitizeScene(rawScene, knownNames), [rawScene, knownNames]);

  const isEvent = !!scene?.isEvent;
  const key = scenePresentationKey(scene) || rawScene;
  const fullLine = isEvent ? scene?.narration || "" : scene?.dialogue || "";
  const voicePending = Boolean(voice?.presentationPending && !isEvent);
  const directorOngoing = eventStatus === "ONGOING";
  const storyLike = chatMode === "STORY" || chatMode === "SANDBOX";
  const isNpc = speakerIsNpc ?? (!!speaker && speaker !== characterName);
  const speakerName = speaker || characterName;
  // 이 장면 그리기. 그리는 중 · 이미 그림 · 에너지 모자람이면 눌리지 않고, 왜인지는 글자로 말한다.
  const drawShort = !!sceneDraw && !sceneDraw.busy && !sceneDraw.drawn && energy < (sceneDraw.cost ?? 0);
  const drawChip = sceneDraw ? (
    <Chip
      icon={Brush}
      data-stage="scene-draw"
      cost={sceneDraw.busy || sceneDraw.drawn ? undefined : `에너지 ${sceneDraw.cost}`}
      disabled={!!sceneDraw.busy || !!sceneDraw.drawn || !!sceneDraw.disabled || drawShort}
      onClick={sceneDraw.onRequest || (() => {})}
      title={drawShort ? "에너지가 모자라요" : undefined}
    >
      {sceneDraw.busy ? "그리는 중…" : sceneDraw.drawn ? "이 장면은 그렸어요" : "이 장면 그리기"}
    </Chip>
  ) : null;
  const showTabs = storyLike && thoughtUnlocked && !!innerThought && !isEvent;

  // 새 장면이 오면 대사 탭으로 돌아간다
  const tab = showTabs && tabSt.key === key ? tabSt.tab : "line";
  const setTab = (t) => setTabSt({ key, tab: t });

  const line = useTypedText(fullLine, key, { speed: isEvent ? TYPE_MS.event : TYPE_MS.line, hold: voicePending, instant: reduce });
  const thought = useTypedText(tab === "thought" ? innerThought || "" : "", `${key}:${tab}`, { speed: TYPE_MS.thought, instant: reduce });

  // 에너지
  const base = chatMode === "STORY" ? 2 : 1;
  const cost = turnCost ?? (boostMode && !isSubscriber ? base * 5 : base);
  const noEnergy = energy <= 0 && cost > 0;
  const lowEnergy = energy > 0 && energy < cost;
  const blocked = noEnergy || lowEnergy;

  // 호감도 효과음 (운영과 같다)
  const prevAffection = useRef(affection);
  useEffect(() => {
    if (typeof affection !== "number") return;
    const prev = prevAffection.current;
    if (typeof prev === "number") {
      if (affection > prev) sfx.affection();
      else if (affection < prev) sfx.thud();
    }
    prevAffection.current = affection;
  }, [affection]);

  const pulse = useMemo(
    () => pulseProp || derivePulse(emotion, deltaSumOfChanges(statChanges), isSecretMode, lust),
    [pulseProp, emotion, statChanges, isSecretMode, lust],
  );

  // 대기 문구 — 차례로 바뀐다
  const waiting = isTyping && !voicePending;
  const [waitIdx, setWaitIdx] = useState(0);
  useEffect(() => {
    if (!waiting) return undefined;
    const t = setInterval(() => setWaitIdx((i) => Math.min(i + 1, WAIT_LINES.length - 1)), DUR.waitSwap * 1000);
    return () => { clearInterval(t); setWaitIdx(0); };
  }, [waiting]);
  // 스토리는 한 인물이 답하는 게 아니라 장면이 이어지는 것이라 문구를 따로 둔다(운영 "장면을 그리는 중…"의 자리. 씬 일러의 "그리는 중"과 겹치지 않게 바꿨다).
  const waitText = directorOngoing ? "상황이 펼쳐지고 있어요" : isEvent ? "다음 장면을 준비하고 있어요" : storyV2Mode ? "이야기를 이어 쓰고 있어요" : WAIT_LINES[waitIdx];

  const canAdvance = tab === "line" && !isTyping && !voicePending && (!line.done || hasNextScene || isEvent);
  const advance = () => {
    if (tab !== "line" || isTyping || voicePending) return;
    if (!line.done) line.finish();
    else if (hasNextScene || (isEvent && !sim?.waitText)) { sfx.pageTurn(); onNextScene?.(); }
  };
  const onBodyClick = (e) => {
    if (e.target.closest("button, input, select, textarea, a")) return;
    advance();
  };

  const submit = (e) => {
    e.preventDefault();
    if (!input.trim() || isTyping || hasNextScene || blocked) return;
    onSend(input);
    setInput("");
  };

  const trimmed = input.trimStart();
  const actionMode = trimmed.startsWith("*") && !trimmed.slice(1).includes("*");
  const canDirector = !!onRequestDirector && storyLike && topicConcluded && !directorOngoing && !awaitingFinalResult && !isTyping && energy >= 1;
  const showComposer = tab === "line" && !hasNextScene && !awaitingFinalResult && (!isEvent || storyV2Mode);
  // 스토리의 마지막 사건 장면에서는 "다음"이 갈 곳이 없다 — 입력창이 그 자리다.
  const showNext = canAdvance && !(storyV2Mode && isEvent && line.done && !hasNextScene);
  const empty = !scene?.dialogue && !scene?.narration && !isTyping;

  // [스토리 시뮬레이터] 지켜보기가 "글이 다 찍혔다"를 알아야 다음으로 넘어간다. bar가 있으면 입력창·선택지 자리를 대신한다.
  const simBar = sim?.bar ?? null;
  const simLineDone = sim?.onLineDone;
  const simLineText = line.done && !isTyping && !voicePending ? fullLine : null;
  useEffect(() => {
    if (simLineDone) simLineDone(simLineText);
  }, [simLineDone, simLineText]);

  return (
    <div
      data-stage="dialogue"
      className={`absolute inset-x-0 bottom-0 z-20 flex justify-center select-none pointer-events-none ${mobile ? "px-3.5 pb-3.5" : "px-4 pb-6"}`}
      style={{ paddingBottom: `max(env(safe-area-inset-bottom), ${mobile ? 14 : 24}px)` }}
    >
      {/* 그림 위에서도 글이 읽히게 아래를 어둡게 깐다 */}
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 -top-28 pointer-events-none bg-gradient-to-b from-transparent via-[rgba(12,15,26,0.74)] via-30% to-[rgba(12,15,26,0.95)]" />

      {/* 바깥 상자는 화면 폭 전체라 눌림을 받지 않는다 — 받으면 뒤의 씬 일러 조작을 가린다(docs/70 M-16). 눌림은 이 안쪽만 받는다. */}
      <motion.div
        data-stage="dialogue-body"
        className="relative w-full max-w-[780px] flex flex-col gap-2.5 pointer-events-auto"
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 26 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: DUR.enter, ease: EASE.out }}
      >
        <GainLane changes={statChanges} onSettled={() => { if (!reduce) pulseCtl.start({ scale: [1, 1.16, 1], transition: { duration: DUR.sheet, ease: EASE.overshoot, times: [0, 0.4, 1] } }); }} />

        {/* 내가 보낸 말 */}
        <AnimatePresence initial={false}>
          {lastUserText ? (
            <motion.p
              key={lastUserText}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 34, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, transition: TRANSITION.quick }}
              transition={{ duration: DUR.line, ease: EASE.out }}
              className="self-end max-w-[84%] px-3 py-2 rounded-[14px] rounded-br-[4px] border border-stage-line bg-[rgba(210,195,250,0.16)] text-st-ui text-stage-tx1 line-clamp-2"
            >
              {sim?.userTagFor && sim.userTagFor === lastUserText ? (
                <span className="mr-1.5 px-[7px] py-px rounded-full border border-lc-teal/45 text-st-meta font-bold text-lc-teal">대역</span>
              ) : null}
              <b className="mr-1.5 font-bold text-stage-accent">나</b>{lastUserText}
            </motion.p>
          ) : null}
        </AnimatePresence>

        {/* 이름 줄 */}
        {!isEvent ? (
          <div className={`flex items-center gap-x-2.5 gap-y-1.5 min-h-st-tap ${mobile ? "flex-wrap" : ""}`}>{/* 좁은 화면: 이름 · 심박이 첫 줄, 탭 · 듣기 · 부스트가 둘째 줄 */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={speakerName}
                initial={reduce ? { opacity: 0 } : { opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, transition: { duration: DUR.press } }}
                transition={{ duration: DUR.line, ease: EASE.out }}
                className={`flex items-center gap-2 min-w-0 text-[16px] font-extrabold text-stage-tx0 ${mobile ? "order-1 flex-1" : ""}`}
              >
                <span
                  aria-hidden="true"
                  className="flex-none w-1 h-5 rounded-sm transition-colors duration-500"
                  style={{ background: isNpc ? "#9aa0b8" : nameColor, boxShadow: `0 0 12px ${isNpc ? "transparent" : nameColor}` }}
                />
                <span className="truncate">{speakerName}</span>
                {sim?.nameTag ?? null}
              </motion.div>
            </AnimatePresence>

            {showTabs ? (
              <div role="group" aria-label="대사와 속마음" className={`flex flex-none gap-1 p-[3px] rounded-full border border-stage-line bg-stage-ink/60 whitespace-nowrap ${mobile ? "order-4" : ""}`}>
                {[["line", "대사"], ["thought", "속마음"]].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={tab === id}
                    onClick={() => { sfx.click(); setTab(id); }}
                    className={`min-h-st-tap px-3.5 rounded-full text-[13px] font-bold transition-colors duration-150 ${tab === id ? "bg-stage-thought text-[#2a1648]" : "text-stage-tx1 hover:text-stage-tx0"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : null}

            {mobile && (showTabs || voice || boostMode) ? <span aria-hidden="true" className="order-3 basis-full h-0" /> : null}
            {voice ? <span className={`flex ${mobile ? "order-5 ml-auto" : "ml-auto"}`}><VoiceListenButton voice={voice} /></span> : mobile ? null : <span className="ml-auto" />}

            {boostMode ? (
              <span className={`flex-none flex items-center gap-1 h-[30px] px-2.5 rounded-full border border-stage-teal/50 bg-stage-ink/60 text-st-meta font-bold text-stage-teal whitespace-nowrap ${mobile ? "order-6" : ""}`} title="에너지 부스트가 켜져 있어요">
                <Rocket size={13} aria-hidden="true" />부스트{isSubscriber ? "" : " ×5"}
              </span>
            ) : null}

            {onOpenStatusPanel ? <motion.button
              ref={statusToggleRef}
              type="button"
              animate={pulseCtl}
              {...pressable(false)}
              onClick={onOpenStatusPanel}
              aria-label={`${speakerName || characterName}의 심박 ${pulse.label}${statusLabel ? ` · ${statusLabel}` : ""} — ${statusHint}`}
              title="관계 보기"
              className={`flex-none flex items-center gap-2 min-h-st-tap pl-3 pr-2.5 rounded-full border whitespace-nowrap ${mobile ? "order-2" : ""}  bg-stage-ink/60 backdrop-blur-md text-st-chip font-bold text-stage-tx0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-accent`}
              style={{ borderColor: `color-mix(in srgb, ${pulse.color} 45%, transparent)` }}
            >
              <span aria-hidden="true" className="lucid-pulse-dot w-2.5 h-2.5 rounded-full" style={{ background: pulse.color, boxShadow: `0 0 10px ${pulse.color}`, animationDuration: `${pulse.beatSec}s` }} />
              {mobile ? null : <span className="font-semibold text-stage-tx2">심박</span>}
              <span>{pulse.label}</span>
              {statusLabel ? <span className={`pl-2 border-l border-stage-line font-semibold text-stage-tx1 truncate ${mobile ? "max-w-[9em]" : "max-w-[16em]"}`}>{statusLabel}</span> : null}
              <ChevronRight size={13} aria-hidden="true" className="opacity-60" />
            </motion.button> : null}
          </div>
        ) : null}

        {/* 본문 */}
        <div onClick={onBodyClick} className={`relative min-h-[96px] ${canAdvance ? "cursor-pointer" : ""}`}>
          {tab === "thought" ? (
            <div>
              <p className="mb-1.5 text-st-narr italic text-stage-tx1">{characterName}의 속마음</p>
              <p className="text-[17px] md:text-[18px] leading-[1.72] italic font-serif text-[#e3ccff] [text-shadow:0_0_18px_rgba(170,110,255,0.55)]">{thought.text}</p>
            </div>
          ) : voicePending ? (
            <p role="status" className="flex items-center min-h-[60px] text-[15px] text-stage-tx1">목소리를 준비하고 있어요…</p>
          ) : waiting ? (
            <div role="status" aria-label="답을 기다리는 중" className="flex items-center gap-2.5 min-h-[60px] text-[15px] text-stage-tx1">
              <span aria-hidden="true" className="flex gap-[5px]">
                {[0, 1, 2].map((i) => (
                  <motion.i
                    key={i}
                    className="block w-2 h-2 rounded-full"
                    style={{ background: nameColor }}
                    animate={reduce ? { opacity: 0.8 } : { y: [0, -6, 0], opacity: [0.45, 1, 0.45] }}
                    transition={reduce ? undefined : { duration: LOOP.dot, ease: "easeInOut", repeat: Infinity, delay: i * 0.14 }}
                  />
                ))}
              </span>
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  aria-hidden="true"
                  key={waitText}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8, filter: "blur(3px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, transition: { duration: DUR.press } }}
                  transition={{ duration: DUR.line, ease: EASE.out }}
                >
                  {waitText}…
                </motion.span>
              </AnimatePresence>
            </div>
          ) : (
            <motion.div
              key={typeof key === "string" ? key : fullLine}
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={TRANSITION.line}
              className={isEvent ? "py-3 text-center" : ""}
            >
              {isEvent ? <Sparkles size={22} aria-hidden="true" className="mx-auto mb-2 text-stage-warn" /> : null}
              {!isEvent && scene?.narration ? <p className="mb-1.5 text-st-narr italic text-stage-tx1">{scene.narration}</p> : null}
              <p
                data-dialogue-text
                className={
                  isEvent
                    ? "text-[18px] leading-[1.7] italic font-serif text-stage-tx0"
                    : "text-[17px] md:text-[18px] leading-[1.72] font-medium tracking-[-0.01em] text-stage-tx0 [text-shadow:0_1px_10px_rgba(0,0,0,0.6)]"
                }
              >
                {line.text}
              </p>
              {empty ? <p className="text-st-ui text-stage-tx1">첫마디를 건네 보세요.</p> : null}
            </motion.div>
          )}

          {showNext ? (
            <motion.button
              type="button"
              data-stage="dialogue-next"
              onClick={(e) => { e.stopPropagation(); advance(); }}
              {...pressable(false)}
              className="absolute right-0 -bottom-1 flex items-center gap-1 min-h-st-tap pl-3 pr-2 rounded-full text-st-chip font-bold text-stage-tx1 hover:text-stage-tx0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stage-accent"
            >
              {line.done ? "다음" : "한 번에 읽기"}
              <motion.span aria-hidden="true" animate={reduce ? undefined : { y: [0, 3, 0] }} transition={{ duration: 1.4, ease: "easeInOut", repeat: Infinity }}>
                <ChevronDown size={15} />
              </motion.span>
            </motion.button>
          ) : null}

          {tab === "line" && !hasNextScene && (!isEvent || sim?.waitText) && awaitingFinalResult && line.done ? (
            <p role="status" className={`mt-2 text-st-meta text-stage-tx2 ${isEvent ? "text-center" : ""}`}>{sim?.waitText || "마무리하는 중이에요"}…</p>
          ) : null}
        </div>

        {/* 이 장면 그리기 — 자유 채팅은 입력창 위 한 줄, 스토리는 행동 칩 줄 끝 */}
        {showComposer && sceneDraw && !storyV2Mode ? <div className="flex flex-wrap gap-2">{drawChip}</div> : null}

        {/* 스토리 — 선택지 · 행동 칩 */}
        {/* 글이 다 찍힌 뒤에 뜬다 — 읽기 전에 고르라고 내밀지 않는다 */}
        {showComposer && sim?.above ? sim.above : null}
        {showComposer && storyV2Mode && line.done && !simBar ? (
          <StoryChoices
            options={dialogueOptions}
            onSelect={onSelectDialogueOption}
            actions={showStoryActions}
            onAction={onStoryAction}
            disabled={isTyping || blocked}
            actionsDisabled={isTyping}
            turnCue={isEvent}
            extra={drawChip}
            lead={sim?.lead ?? null}
            hiddenActions={sim?.hideActions ?? null}
          />
        ) : null}

        {/* 안내 카드 — 에너지 */}
        <AnimatePresence>
          {showComposer && blocked && !simBar ? (
            <Notice
              key="energy"
              tone="energy"
              title={noEnergy ? "에너지가 다 떨어졌어요" : `에너지가 모자라요 (이번 말에 ${cost})`}
              actions={<Button variant="primary" icon={ShoppingBag} onClick={() => onOpenStore?.("energy")}>충전하기</Button>}
            >
              {isSubscriber ? "5분" : "10분"}마다 1씩 차올라요. 기다리지 않으려면 상점에서 충전할 수 있어요.
            </Notice>
          ) : null}
        </AnimatePresence>

        {/* 입력창 */}
        {showComposer && !simBar ? (
          <form onSubmit={submit} className="relative flex items-end gap-2">
            {sim?.composerLead ?? null}
            <AnimatePresence>
              {canDirector ? (
                <motion.button
                  key="director"
                  type="button"
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.6, opacity: 0, transition: TRANSITION.quick }}
                  transition={SPRING.pop}
                  whileHover={directorLoading ? undefined : { y: -1 }}
                  whileTap={directorLoading ? undefined : { scale: 0.94 }}
                  onClick={onRequestDirector}
                  disabled={directorLoading}
                  aria-busy={directorLoading || undefined}
                  data-stage="next-scene"
                  aria-label={directorLoading ? "다음 장면 준비 중" : "다음 장면으로 — 새 사건이나 장소 전환을 부탁해요"}
                  title="다음 장면으로"
                  className={`flex-none flex items-center gap-1.5 h-[50px] px-3.5 rounded-st-2 border text-st-chip font-bold text-stage-warn transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stage-accent ${
                    directorLoading
                      ? "cursor-wait border-stage-warn bg-stage-warn/20"
                      : "border-stage-warn/50 bg-stage-ink/70 hover:border-stage-warn hover:bg-stage-warn/15 active:bg-stage-warn/25"
                  }`}
                >
                  {/* 누른 뒤 사건 카드가 뜰 때까지 몇 초 걸린다 — 그동안 버튼이 "받았다"를 보여 준다(docs/70 M-16) */}
                  {directorLoading
                    ? <Loader2 size={17} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
                    : <Sparkles size={17} aria-hidden="true" />}
                  {mobile ? null : <span>{directorLoading ? "준비 중…" : "다음 장면"}</span>}
                </motion.button>
              ) : null}
            </AnimatePresence>

            <div className="relative flex-1 min-w-0">
              <input
                type="text"
                value={input}
                maxLength={maxLen}
                onChange={(e) => setInput(e.target.value.slice(0, maxLen))}
                disabled={isTyping || blocked}
                aria-label="대화 입력"
                placeholder={blocked ? "에너지가 모자라요" : placeholder || `${characterName || "캐릭터"}에게 말 걸기`}
                className={
                  "w-full h-[50px] pl-4 pr-12 rounded-st-2 border bg-lc-glass backdrop-blur-md text-[16px] text-stage-tx0 " +
                  "placeholder:text-stage-tx2 outline-none transition-colors duration-150 disabled:opacity-60 " +
                  (input.length >= maxLen ? "border-stage-danger/70 " : actionMode ? "border-stage-thought/60 italic text-[#d9c8ff] " : "border-stage-line-strong focus:border-stage-accent ")
                }
              />
              {input.length > 0 ? (
                <span aria-hidden="true" className={`absolute right-12 bottom-0.5 text-[12px] tabular-nums ${input.length >= maxLen ? "text-stage-danger" : "text-stage-tx2"}`}>{input.length}/{maxLen}</span>
              ) : null}
              <button
                type="button"
                onClick={() => setHelp((v) => !v)}
                aria-expanded={help}
                aria-label="상황 설명 입력 도움말"
                className="absolute right-0 top-0 grid place-items-center w-11 h-[50px] text-stage-tx2 hover:text-stage-tx0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stage-accent rounded-st-2"
              >
                <HelpCircle size={17} aria-hidden="true" />
              </button>
              <AnimatePresence>
                {help ? (
                  <motion.div
                    role="note"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, transition: { duration: DUR.press } }}
                    transition={TRANSITION.quick}
                    className="absolute right-0 bottom-full mb-2 w-[min(280px,80vw)] p-3 rounded-st-1 border border-stage-line-strong bg-stage-surface text-st-chip font-normal leading-relaxed text-stage-tx1 shadow-xl"
                  >
                    <b className="block mb-1 text-stage-tx0">상황 설명 넣기</b>
                    말 앞에 <span className="font-mono text-stage-thought">*</span>를 붙이면 행동이나 상황이 돼요.
                    <span className="block mt-1 text-stage-tx2">예: <span className="text-stage-thought">*</span>창밖을 보며<span className="text-stage-thought">*</span> 오늘 날씨 좋네요</span>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

            <motion.button
              type="submit"
              {...pressable(isTyping || !input.trim() || blocked)}
              disabled={isTyping || !input.trim() || blocked}
              aria-label={`보내기 · 에너지 ${cost}`}
              className="flex-none grid place-items-center w-[50px] h-[50px] rounded-st-2 bg-stage-accent text-stage-accent-ink disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-accent"
            >
              <Send size={20} aria-hidden="true" />
            </motion.button>
          </form>
        ) : null}
        {simBar}
      </motion.div>
    </div>
  );
}
