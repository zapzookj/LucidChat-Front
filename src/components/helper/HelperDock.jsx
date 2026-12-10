import { useEffect, useRef, useState } from "react";
import { motion as Motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Sparkles, X } from "lucide-react";
import HelperLoop from "./HelperLoop";
import { BUBBLE_GUEST_TEXT, BUBBLE_MEMBER, HELPER_NAME, HELPER_ROLE } from "./helperConfig";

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
      transition={{ duration: 0.2 }}
    >
      <AnimatePresence>
        {showBubble && (
          <Motion.div
            className="relative max-w-[240px] rounded-2xl rounded-br-[4px] border border-white/[0.12] bg-lobby-surface2 py-2.5 pl-[13px] pr-8 text-[13px] leading-[1.55] text-lobby-tx0 shadow-[0_8px_24px_rgba(0,0,0,.35)]"
            initial={reduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <button
              type="button"
              onClick={onDismissBubble}
              className="absolute right-0.5 top-0.5 flex h-8 w-8 items-center justify-center rounded-full text-lobby-tx2 hover:text-lobby-tx0"
              aria-label="안내 말풍선 닫기"
            >
              <X size={13} />
            </button>
            <button type="button" onClick={() => onOpen("bubble")} className="block text-left">
              안녕하세요, {HELPER_ROLE} <b className="font-semibold text-lobby-accent">{HELPER_NAME}</b>예요.{" "}
              {guest ? BUBBLE_GUEST_TEXT : BUBBLE_MEMBER.text}
            </button>
            {!guest && (
              <span className="mt-2 flex flex-wrap gap-[5px]">
                {BUBBLE_MEMBER.chips.map((c) => (
                  <button
                    key={c.text}
                    type="button"
                    onClick={() => onBubbleChip(c)}
                    className="inline-flex min-h-8 items-center gap-1 whitespace-nowrap rounded-full border border-lobby-accent/30 bg-lobby-accent/[0.08] px-[11px] text-[12.5px] text-lobby-tx0 hover:bg-lobby-accent/[0.16]"
                  >
                    {c.featured && <Sparkles size={12} className="text-lobby-accent" aria-hidden="true" />}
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
        className="relative h-14 w-14 flex-none rounded-full border-[1.5px] border-[#d2c3fa]/60 shadow-[0_8px_28px_rgba(7,15,33,.55),0_0_0_4px_rgba(210,195,250,.10)] transition-transform duration-150 hover:-translate-y-0.5 md:h-16 md:w-16"
      >
        <HelperLoop variant="dock" className="absolute inset-0 rounded-full" />
        <span className="absolute bottom-[3px] right-[3px] h-3 w-3 rounded-full border-2 border-lobby-bg bg-emerald-400" aria-hidden="true" />
      </button>
    </Motion.div>
  );
}
