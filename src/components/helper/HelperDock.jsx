import { useEffect, useRef, useState } from "react";
import { motion as Motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Sparkles, X } from "lucide-react";
import HelperLoop from "./HelperLoop";
import { BUBBLE_GUEST_TEXT, BUBBLE_MEMBER, HELPER_NAME, HELPER_ROLE } from "./helperConfig";
import { TRANSITION } from "../../design/motion";

// [로비 개편 R3] 새 로비 말씨 — lc-* 토큰만 (정본: aichat docs/71_assets/lobby_redesign_mockup_r3.html '노아')
const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent";
const CHIP_BASE = `inline-flex min-h-lc-tap items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-lc-chip transition-colors duration-150 ${FOCUS}`;
const CHIP_FEATURED = `${CHIP_BASE} border-transparent bg-lc-accent text-lc-accent-ink hover:bg-white`;
const CHIP_IDLE = `${CHIP_BASE} border-lc-line-strong bg-lc-surface/70 text-lc-tx0 hover:bg-lc-surface2`;

/**
 * 플로팅 도크 — 전 탭 상주 진입점(D-3) + 첫 방문 말풍선 (aichat docs/69 · 목업 '닫힘' 상태).
 *
 * 위치: 하단 탭바가 있는 <768은 `calc(76px + env(safe-area-inset-bottom) + 8px)`(main이 비워 두는 76px 위),
 *       그 이상은 24px. 아래로 스크롤하는 동안은 반투명(카드 모서리 가림 완화 — §9-3).
 * ⚠ 모바일 실기기에서 실제로 얼마나 가리는지는 **미측정**(사람 게이트).
 *
 * Props: guest · bottomBar(탭바 유무) · showBubble · onOpen(source) · onDismissBubble ·
 *        onBubbleChip(chip) · scrollRef(로비 main 스크롤 컨테이너) · buttonRef
 */
export default function HelperDock({ guest, bottomBar, showBubble, onOpen, onDismissBubble, onBubbleChip, scrollRef, buttonRef }) {
  const reduceMotion = useReducedMotion();
  const [dimmed, setDimmed] = useState(false);
  const lastY = useRef(0);
  const settle = useRef(null);

  useEffect(() => {
    const el = scrollRef?.current;
    if (!el) return undefined;
    lastY.current = el.scrollTop;
    const onScroll = () => {
      const y = el.scrollTop;
      if (y > lastY.current + 4) setDimmed(true);
      else if (y < lastY.current - 4) setDimmed(false);
      lastY.current = y;
      clearTimeout(settle.current);
      settle.current = setTimeout(() => setDimmed(false), 700);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => { el.removeEventListener("scroll", onScroll); clearTimeout(settle.current); };
  }, [scrollRef]);

  const pos = bottomBar
    ? "right-4 bottom-[calc(76px+env(safe-area-inset-bottom)+8px)]"
    : "right-6 bottom-6";

  return (
    <Motion.div
      className={`fixed z-[44] flex items-end gap-2.5 ${pos}`}
      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: dimmed ? 0.45 : 1, y: 0 }}
      exit={{ opacity: 0, y: 12 }}
      transition={TRANSITION.quick}
    >
      <AnimatePresence>
        {showBubble && (
          <Motion.div
            className="relative max-w-[240px] rounded-lc-2 rounded-br-[4px] border border-lc-line-strong bg-lc-glass py-2.5 pl-3.5 pr-11 text-lc-ui text-lc-tx0 shadow-lc-pop backdrop-blur-lc"
            initial={reduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={TRANSITION.quick}
          >
            <button
              type="button"
              onClick={onDismissBubble}
              className={`absolute right-0 top-0 grid h-11 w-11 place-items-center rounded-full text-lc-tx2 transition-colors hover:text-lc-tx0 ${FOCUS}`}
              aria-label="안내 말풍선 닫기"
            >
              <X size={14} />
            </button>
            <button type="button" onClick={() => onOpen("bubble")} className={`block rounded-lc-1 text-left ${FOCUS}`}>
              안녕하세요, {HELPER_ROLE} <b className="font-bold text-lc-accent">{HELPER_NAME}</b>예요.{" "}
              {guest ? BUBBLE_GUEST_TEXT : BUBBLE_MEMBER.text}
            </button>
            {!guest && (
              <span className="mt-2 flex flex-wrap gap-1.5">
                {BUBBLE_MEMBER.chips.map((c) => (
                  <button
                    key={c.text}
                    type="button"
                    onClick={() => onBubbleChip(c)}
                    className={c.featured ? CHIP_FEATURED : CHIP_IDLE}
                  >
                    {c.featured && <Sparkles size={13} aria-hidden="true" />}
                    {c.text}
                  </button>
                ))}
              </span>
            )}
          </Motion.div>
        )}
      </AnimatePresence>

      <button
        ref={buttonRef}
        type="button"
        onClick={() => onOpen("dock")}
        aria-label={`${HELPER_ROLE} ${HELPER_NAME}에게 물어보기`}
        aria-haspopup="dialog"
        className={`relative h-14 w-14 flex-none rounded-full border-2 border-lc-line-strong bg-lc-surface2 shadow-lc-pop transition-transform duration-150 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 md:h-16 md:w-16 ${FOCUS}`}
      >
        <HelperLoop variant="dock" className="absolute inset-0 rounded-full" />
        <span className="absolute bottom-[2px] right-[2px] h-3 w-3 rounded-full border-2 border-lc-ink bg-emerald-400" aria-hidden="true" />
      </button>
    </Motion.div>
  );
}
