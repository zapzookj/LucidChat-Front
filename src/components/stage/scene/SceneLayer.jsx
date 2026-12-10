import { useEffect, useLayoutEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { IconButton } from "../ui";
import { DUR, EASE, EASE_CSS, TRANSITION, useStageMotion } from "../motion";

/**
 * [채팅 무대 7단계] 씬 일러 표시 — 그림 한 장을 무대 위쪽에 걸어 보여 준다.
 *
 * 받는 것은 useSceneIllustrations가 내는 값 그대로(stage)다. 종전 SceneIllustrationStage의 일을 한다.
 * 달라진 것
 *   - 그림이 무대를 통째로 덮지 않는다. 같은 그림을 흐리게 깔고, 그 위에 원래 비율(16:9) 그대로 건다.
 *     (세로 화면에서 위아래가 검게 비던 것을 흐린 그림이 채운다.)
 *   - 작업 카드에서 열면 썸네일 자리에서 커지며 열리고 빛이 한 번 훑는다(origin). 다른 길로 열면 그냥 떠오른다.
 *   - 조작은 그림 아래 한 줄: 이전 · 몇 번째 · 다음 · 최신으로 · 대화로 돌아가기. Esc로도 닫힌다.
 * 그리는 중 · 완성 · 다시 열기는 SceneDock이 맡는다. 여기는 열려 있을 때만 그린다.
 *
 * origin: 커지는 움직임의 출발점(화면 좌표 {left, top, width, height}) 또는 null. 닫히면 onOriginUsed로 비우라고 알린다.
 */
export default function SceneLayer({ stage, mobile = false, origin = null, onOriginUsed }) {
  const { reduce } = useStageMotion();
  const open = !!stage && stage.active && stage.visible !== false;
  const picRef = useRef(null);
  const grew = useRef(false);

  // 썸네일 자리에서 커진다. 그림 상자가 자리 잡은 뒤 그 차이만큼 당겨 놓고 제자리로 보낸다.
  useLayoutEffect(() => {
    if (!open) { grew.current = false; return; }
    if (grew.current) return;
    grew.current = true;
    const el = picRef.current;
    if (!origin || reduce || !el?.animate) return;
    const to = el.getBoundingClientRect();
    if (to.width > 0 && to.height > 0) {
      el.animate(
        [
          {
            transformOrigin: "0 0",
            transform: `translate(${origin.left - to.left}px, ${origin.top - to.top}px) scale(${origin.width / to.width}, ${origin.height / to.height})`,
            borderRadius: "40px",
          },
          { transformOrigin: "0 0", transform: "none", borderRadius: mobile ? "0px" : "14px" },
        ],
        { duration: 560, easing: EASE_CSS.out },
      );
    }
  }, [open, origin, reduce, mobile]);
  // 닫히면 출발점을 비운다(다음에 다른 길로 열 때 다시 커지지 않게).
  useEffect(() => {
    if (!open && origin) onOriginUsed?.();
  }, [open, origin, onOriginUsed]);

  const hide = stage?.hide;
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      // 위에 뜬 창(패널 · 확인 창)이 있으면 그쪽 Esc가 먼저다.
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if ([...document.querySelectorAll('[role="dialog"]')].some((d) => d.getClientRects().length > 0)) return;
      hide?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, hide]);

  if (!stage) return null;
  const { imageUrl, index, total, canPrev, canNext, goPrev, goNext, goLatest, isViewingPast } = stage;
  const sweep = !!origin && !reduce;

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="scene"
          data-stage="scene-layer"
          role="group"
          aria-label="그린 그림"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: TRANSITION.quick }}
          transition={{ duration: reduce ? 0 : 0.5, ease: EASE.out }}
          className="absolute inset-0 overflow-hidden select-none bg-stage-ink"
          style={{ containerType: "size" }}
        >
          {/* 흐린 바탕 — 같은 그림 */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: imageUrl ? `url("${imageUrl}")` : undefined, filter: "blur(26px) brightness(0.5)", transform: "scale(1.15)" }}
          />

          {/* 모바일은 상단 바 바로 아래에 건다 — 조작 줄이 대사창에 가려지지 않게 위로 붙인다 */}
          <div
            className="absolute inset-x-0 flex flex-col items-center gap-3"
            style={{ top: mobile ? "calc(env(safe-area-inset-top, 0px) + 68px)" : 84 }}
          >
            <div
              ref={picRef}
              className={`relative overflow-hidden bg-stage-surface2 shadow-[0_20px_60px_rgba(0,0,0,0.6)] ${mobile ? "w-full" : "rounded-[14px]"}`}
              style={{ aspectRatio: "16 / 9", width: mobile ? "100%" : "min(60cqw, calc(52cqh * 16 / 9))" }}
            >
              <AnimatePresence initial={false}>
                <motion.img
                  key={imageUrl}
                  src={imageUrl}
                  alt={`그린 그림 ${index + 1}번째`}
                  draggable={false}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduce ? 0 : DUR.cross, ease: EASE.standard }}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              </AnimatePresence>
              {sweep ? (
                <motion.span
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{ background: "linear-gradient(110deg, transparent 35%, rgba(255,255,255,0.55) 50%, transparent 65%)" }}
                  initial={{ x: "-120%" }}
                  animate={{ x: "120%" }}
                  transition={{ duration: 0.9, delay: 0.26, ease: EASE.out }}
                />
              ) : null}
            </div>

            {/* 조작 한 줄 */}
            <div className="flex items-center justify-center gap-2 px-3">
              {total > 1 ? (
                <>
                  <IconButton icon={ChevronLeft} label="이전 그림" disabled={!canPrev} onClick={goPrev} />
                  <span className="min-w-[52px] text-center text-st-chip font-bold tabular-nums text-stage-tx0" aria-live="polite">
                    {index + 1} / {total}
                  </span>
                  <IconButton icon={ChevronRight} label="다음 그림" disabled={!canNext} onClick={goNext} />
                </>
              ) : null}
              {isViewingPast ? (
                <button
                  type="button"
                  onClick={goLatest}
                  className="min-h-st-tap rounded-full border border-stage-warn/60 bg-stage-ink/80 px-3.5 text-st-chip font-bold text-stage-warn transition-colors hover:bg-stage-surface2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-accent"
                >
                  {mobile ? "최신" : "최신 그림으로"}
                </button>
              ) : null}
              {mobile && total > 1 ? (
                <IconButton icon={X} label="대화로 돌아가기" onClick={hide} />
              ) : (
                <button
                  type="button"
                  onClick={hide}
                  className="min-h-st-tap inline-flex items-center gap-1.5 rounded-full border border-stage-line-strong bg-stage-ink/80 px-3.5 text-st-chip text-stage-tx0 transition-colors hover:bg-stage-surface2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-accent"
                >
                  <X size={15} aria-hidden="true" />
                  대화로 돌아가기
                </button>
              )}
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
