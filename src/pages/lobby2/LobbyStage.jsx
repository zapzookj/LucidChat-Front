import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion as Motion } from "framer-motion";
import { ArrowUpRight, Play } from "lucide-react";
import { Button } from "../../design/ui";
import { DUR, EASE, TRANSITION, useLcMotion } from "../../design/motion";
import LcImage from "../../design/LcImage";
import { imageSrc, isConstrainedNetwork, isImageReady, preloadImage, preloadWhenIdle } from "../../design/image";
import { getCharacterPresentation } from "../../utils/characterPresentation";
import { formatRelativeTime } from "../lobby/lobbyShared";
import { DifficultyChip, GlassChip, ModeChip } from "./lobby2Ui";
import { castBackdrop, rise } from "./lobby2Kit";

/**
 * [로비 개편 R3] 홈의 무대 한 칸 — 종전의 '이어하기 배너'와 '소개 캐릭터'를 합쳤다(결정 P-1).
 *
 * 자리(slot): 회원에게 이어 할 방이 있으면 첫 자리가 그 방이고, 나머지는 추천 캐릭터다. 오른쪽 아래 얼굴 단추로 바꾼다.
 * 데이터는 종전 그대로다 — 방 목록이 주는 것은 썸네일·이름·모드·시간뿐이라(배경 그림 없음),
 * 이어하기 자리의 배경은 추가 호출 없이 고른다(결정 P-7): 추천 목록에 있는 캐릭터면 그 배경 →
 * 극장이면 세계관 그림 → 둘 다 없으면 썸네일을 흐리게 깐다.
 *
 * 그림 지연 가리기:
 *  - 이름·칩·단추는 그림을 기다리지 않고 바로 나온다(누를 수 있다).
 *  - 캐릭터 그림은 다 받은 뒤에만 나타난다. 자리를 바꿀 때는 새 그림을 다 받을 때까지 지금 그림을 그대로 둔다.
 *  - 배경 그림은 무거워서 캐릭터를 기다리게 하지 않는다 — 준비되면 뒤에서 스며든다. 느린 망에서는 받지 않는다.
 */

const SWAP_WAIT_MS = 4000; // 새 그림을 이 이상 기다리지 않는다 — 넘으면 글부터 바꾸고 그림은 오는 대로

function buildSlots({ items, room, worlds, lookup }) {
  const slots = [];
  if (room) {
    const theater = room.type === "THEATER";
    const match = theater ? null : (lookup || items || []).find((c) => String(c.characterId) === String(room.characterId));
    const thumb = theater ? room.leadHeroineThumbnailUrl : room.characterThumbnailUrl;
    const art = getCharacterPresentation(match || { thumbnailUrl: thumb, ugc: !match });
    // 스토리(V2) 방은 서버가 캐릭터 칸에 세계관 이름·그림을 넣어 준다(RoomSummaryResponse) — 캐릭터가 아니라 장면으로 세운다
    const storyWorld = !theater && !match ? (worlds || []).find((w) => w.displayName === room.characterName) : null;
    const world = theater ? (worlds || []).find((w) => w.worldId === room.worldId || w.displayName === room.worldDisplayName) : storyWorld;
    slots.push({
      key: `room-${room.type}-${room.roomId}`,
      kind: "continue",
      room,
      name: theater ? (room.worldDisplayName || "극장") : room.characterName,
      mode: theater ? "THEATER" : (room.chatMode === "STORY" ? "STORY" : "SANDBOX"),
      thumb,
      art,
      scene: Boolean(storyWorld), // 세울 캐릭터 그림이 없다 — 배경만
      background: (theater || storyWorld) ? (world?.heroImageUrl || world?.thumbnailUrl || "") : art.backgroundUrl,
    });
  }
  for (const c of items || []) {
    if (slots.length >= (room ? 5 : 4)) break; // 소개 캐릭터는 종전처럼 4명 — 이어하기 자리는 그 앞에 하나 더
    if (room && room.type !== "THEATER" && String(c.characterId) === String(room.characterId)) continue;
    const art = getCharacterPresentation(c);
    slots.push({ key: `c-${c.characterId}`, kind: "meet", item: c, name: c.name, thumb: c.thumbnailUrl || c.defaultImageUrl, art, background: art.backgroundUrl });
  }
  return slots;
}

export default function LobbyStage({ items, lookup, room, worlds, guest, onOpenProfile, onContinue }) {
  const { reduce } = useLcMotion();
  const slots = useMemo(() => buildSlots({ items, room, worlds, lookup }), [items, room, worlds, lookup]);
  const [pickedKey, setPickedKey] = useState(null);   // 사용자가 고른 자리(글은 바로 바뀐다)
  const [heldKey, setHeldKey] = useState(null);       // 새 그림을 받는 동안 무대에 그대로 서 있는 자리
  const [arrivedKey, setArrivedKey] = useState(null); // 그림을 다 받은(또는 더 기다리지 않기로 한) 자리
  const picked = slots.find((s) => s.key === pickedKey) || slots[0] || null;
  const [constrained] = useState(isConstrainedNetwork);

  const spriteOf = (s) => (s?.scene ? "" : imageSrc(s?.thumb, 640));
  const pickedSprite = spriteOf(picked);
  const pickedReady = !picked || !pickedSprite || isImageReady(pickedSprite) || arrivedKey === picked.key;
  const held = slots.find((s) => s.key === heldKey) || null;
  // 무대에 실제로 서 있는 자리 — 고른 자리의 그림이 준비되기 전에는 지금 것을 그대로 둔다
  const visual = pickedReady ? picked : (held || picked);
  const visualKey = visual?.key ?? null;

  const pick = (key) => {
    if (key === picked?.key) return;
    setHeldKey(visualKey);
    setPickedKey(key);
  };

  // 고른 자리의 캐릭터 그림을 다 받으면 무대의 그림을 바꾼다
  useEffect(() => {
    if (!picked || pickedReady) return undefined;
    let alive = true;
    const go = () => { if (alive) setArrivedKey(picked.key); };
    const t = window.setTimeout(go, SWAP_WAIT_MS);
    preloadImage(pickedSprite).then(go);
    return () => { alive = false; window.clearTimeout(t); };
  }, [picked, pickedReady, pickedSprite]);

  // 한가할 때 나머지 자리의 캐릭터 그림을 미리 받아 둔다(배경은 무거워서 미리 받지 않는다)
  useEffect(() => {
    if (!visualKey) return undefined;
    return preloadWhenIdle(slots.filter((s) => s.key !== visualKey && !s.scene).map((s) => imageSrc(s.thumb, 640)));
  }, [visualKey, slots]);

  if (!picked) return null;
  const art = picked.art;
  const waiting = visual.key !== picked.key; // 새 그림을 받는 중
  const sprite = spriteOf(visual);
  const background = !constrained && visual.background ? imageSrc(visual.background, 1280) : "";
  const blurFallback = !background && visual.kind === "continue" && !visual.scene ? imageSrc(visual.thumb, 640) : "";
  const isContinue = picked.kind === "continue";

  return (
    <Motion.section
      {...rise(1)}
      aria-label={isContinue ? "이어서 대화하기" : "만나볼 캐릭터"}
      className="relative isolate mt-4 h-[540px] overflow-hidden overflow-clip rounded-[20px] border border-lc-line bg-lc-ink shadow-lc-pop sm:mt-5 sm:h-[452px] sm:rounded-lc-3"
      style={castBackdrop(visual.art)}
    >
      {/* 배경 — 준비되면 스며든다 */}
      <AnimatePresence initial={false}>
        <Motion.div
          key={`bg-${visual.key}`}
          className="absolute inset-0"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : DUR.cross, ease: EASE.standard }}
        >
          {background && <LcImage src={background} sheen={false} position="center 42%" dim={0.9} />}
          {blurFallback && <LcImage src={blurFallback} sheen={false} position="center 20%" dim={0.5} imgStyle={{ filter: "blur(34px) saturate(1.2)", transform: "scale(1.5)" }} />}
        </Motion.div>
      </AnimatePresence>
      <div className="pointer-events-none absolute inset-0" aria-hidden="true" style={{ background: `radial-gradient(60% 70% at 72% 30%, ${visual.art.glow}55, transparent 70%)` }} />

      {/* 캐릭터 */}
      <AnimatePresence initial={false}>
        <Motion.div
          key={`sp-${visual.key}`}
          className="absolute inset-x-0 bottom-[-6%] top-[3%] sm:bottom-[-42%] sm:left-auto sm:right-[2%] sm:top-[5%] sm:w-[46%]"
          initial={reduce ? { opacity: 0 } : { opacity: 0, x: 18 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, transition: TRANSITION.quick }}
          transition={{ duration: reduce ? 0 : DUR.cross, ease: EASE.out }}
        >
          <LcImage src={sprite} fit="contain" position="50% 0%" priority sheen={false} />
        </Motion.div>
      </AnimatePresence>

      {/* 글이 읽히게 하는 먹색 스크림 */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-lc-ink via-lc-ink/80 via-[34%] to-transparent to-[70%] sm:bg-gradient-to-r sm:from-lc-ink/95 sm:via-lc-ink/60 sm:via-[42%] sm:to-transparent sm:to-[72%]" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-1/3 bg-gradient-to-t from-lc-ink/80 to-transparent sm:block" aria-hidden="true" />

      {/* 이름표와 단추 — 그림을 기다리지 않는다 */}
      <div className="absolute inset-x-[18px] bottom-[84px] sm:inset-x-auto sm:bottom-[34px] sm:left-10 sm:w-[min(520px,52%)]">
        <AnimatePresence mode="wait" initial={false}>
          <Motion.div
            key={picked.key}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: DUR.press } }}
            transition={TRANSITION.line}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {isContinue ? (
                <>
                  <GlassChip className="text-lc-teal">이어서 대화하기</GlassChip>
                  <ModeChip mode={picked.mode} />
                  <GlassChip>{formatRelativeTime(picked.room.lastActiveAt)}</GlassChip>
                </>
              ) : (
                <>
                  <GlassChip className="text-lc-accent">{guest ? "지금 만나볼 수 있어요" : "새로 만나기"}</GlassChip>
                  {(picked.item.ugc || art.worldLabel) && <GlassChip>{picked.item.ugc ? "창작 캐릭터" : art.worldLabel}</GlassChip>}
                  <DifficultyChip difficulty={picked.item.difficulty} />
                </>
              )}
            </div>
            <h2 className="mt-2.5 flex items-center gap-3 text-[31px] font-extrabold leading-[1.1] tracking-tight text-lc-tx0 sm:mt-3 sm:text-lc-hero">
              <span className="h-7 w-[5px] flex-none rounded-full sm:h-10 sm:w-1.5" style={{ background: art.accent }} aria-hidden="true" />
              <span className="truncate" aria-live="polite">{picked.name}</span>
            </h2>
            {!isContinue && picked.item.tagline && (
              <p className="mt-1.5 line-clamp-2 break-keep font-lc-serif text-[15.5px] leading-relaxed text-lc-tx0 sm:mt-2.5 sm:text-[18px]">{picked.item.tagline}</p>
            )}
            <div className="mt-3.5 flex items-center gap-2 sm:mt-5">
              {isContinue ? (
                <Button variant="primary" className="min-h-[48px] flex-1 px-5 text-[15px] sm:min-h-[52px] sm:flex-none sm:text-[15.5px]" onClick={() => onContinue(picked.room)}>
                  이어하기 <ArrowUpRight size={17} aria-hidden="true" />
                </Button>
              ) : (
                <Button variant="primary" className="min-h-[48px] flex-1 px-5 text-[15px] sm:min-h-[52px] sm:flex-none sm:text-[15.5px]" onClick={() => onOpenProfile(picked.item.characterId)}>
                  <span className="truncate">{picked.name} 프로필 보기</span> <ArrowUpRight size={17} aria-hidden="true" className="flex-none" />
                </Button>
              )}
            </div>
            {guest && <p className="mt-2.5 text-lc-meta text-lc-tx1">자유롭게 둘러보고, 대화를 시작할 때 로그인하세요.</p>}
          </Motion.div>
        </AnimatePresence>
      </div>

      {/* 무대에 세울 캐릭터 고르기 */}
      {slots.length > 1 && (
        <div role="group" aria-label="무대에 세울 캐릭터" className="absolute inset-x-[14px] bottom-[14px] flex justify-center gap-1.5 rounded-full border border-lc-line bg-lc-ink/60 p-1.5 backdrop-blur-lc sm:inset-x-auto sm:bottom-6 sm:right-6">
          {slots.map((s) => {
            const on = s.key === picked.key;
            const face = imageSrc(s.thumb, 160);
            return (
              <Motion.button
                key={s.key}
                type="button"
                onClick={() => pick(s.key)}
                aria-pressed={on}
                aria-label={`${s.name}${s.kind === "continue" ? " — 이어하기" : ""}`}
                title={s.name}
                whileTap={{ scale: 0.92 }}
                className={
                  "relative h-11 w-11 flex-none overflow-hidden rounded-full border-2 transition-[border-color,opacity] duration-200 " +
                  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent " +
                  (on ? "opacity-100" : "border-transparent opacity-60 hover:opacity-100")
                }
                style={{ ...castBackdrop(s.art), borderColor: on ? s.art.accent : undefined }}
              >
                <LcImage src={face} sheen={false} position={s.art.objectPosition} imgStyle={{ transform: "scale(1.7)", transformOrigin: "50% 12%" }} fallback={<span className="absolute inset-0 grid place-items-center text-sm font-bold text-white/80">{s.name?.[0] ?? "·"}</span>} />
                {s.kind === "continue" && (
                  <span className="absolute bottom-0 right-0 grid h-4 w-4 place-items-center rounded-full bg-lc-teal text-lc-ink" aria-hidden="true"><Play size={8} fill="currentColor" /></span>
                )}
                {on && waiting && <span className="absolute inset-0 animate-pulse rounded-full bg-lc-ink/45 motion-reduce:animate-none" aria-hidden="true" />}
              </Motion.button>
            );
          })}
        </div>
      )}
    </Motion.section>
  );
}

/** 무대 자리 표시 — 회원의 이어 할 방을 확인하는 동안(무엇을 세울지 아직 모른다). */
export function LobbyStageSkeleton() {
  return (
    <div className="relative mt-4 h-[540px] overflow-hidden rounded-[20px] border border-lc-line bg-lc-surface/60 sm:mt-5 sm:h-[452px] sm:rounded-lc-3" aria-hidden="true">
      <span className="absolute inset-0 overflow-hidden">
        <span className="absolute inset-y-0 -inset-x-1/2 animate-lc-sheen bg-gradient-to-r from-transparent via-white/[0.06] to-transparent motion-reduce:animate-none" />
      </span>
      <div className="absolute inset-x-[18px] bottom-[84px] space-y-3 sm:inset-x-auto sm:bottom-[34px] sm:left-10 sm:w-[340px]">
        <div className="h-6 w-40 rounded-full bg-white/[0.07]" />
        <div className="h-10 w-56 rounded bg-white/[0.09]" />
        <div className="h-12 w-36 rounded-lc-1 bg-white/[0.08]" />
      </div>
    </div>
  );
}
