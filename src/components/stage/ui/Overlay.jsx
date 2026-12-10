import { Children, Fragment, useId, useRef } from "react";
import { motion, AnimatePresence, useDragControls } from "framer-motion";
import { X } from "lucide-react";
import useOverlayFocus from "../../mobile/useOverlayFocus";
import useDeviceProfile from "../../../hooks/useDeviceProfile";
import { TRANSITION, STAGGER, DUR, EASE, useStageMotion } from "../motion";
import IconButton from "./IconButton";

/**
 * [채팅 무대 0단계] 오버레이 — 모바일은 바텀 시트, 데스크톱은 옆 패널.
 *
 * 관계 보기 · 프로필 · 지난 대화 · 메뉴가 전부 이 하나를 쓴다.
 * 운영은 패널마다 슬라이드 값이 달랐다(트윈 0.3s / 스프링 280·26 / 280·30 / 320·34).
 * 여기서는 열림 SPRING.sheet, 닫힘 TRANSITION.sheetClose 하나로 통일한다.
 *
 * 포커스 가두기·Esc·겹친 오버레이 처리는 기존 useOverlayFocus를 그대로 쓴다.
 * 자식에 <Overlay.Item>을 쓰면 55ms 간격으로 차례로 올라온다(직계 자식일 때만).
 *
 * 층: 지금은 기존 시트와 같은 z-50이다. 무대 뿌리가 생기는 4단계에서
 * "무대 안 z-st-sheet / body 포털" 중 하나로 정한다(docs/70 M-7).
 *
 * Props: open, onClose, title, side("right"|"left" — 데스크톱), headerExtra, footer,
 *        widthClass(데스크톱 폭), forceMode("sheet"|"panel" — 미리보기용),
 *        onBodyScroll(본문 스크롤 — 지난 대화의 "위로 올리면 더 불러오기")
 */
export default function Overlay({
  open,
  onClose,
  title,
  side = "right",
  headerExtra,
  footer,
  children,
  widthClass = "w-[min(440px,92vw)]",
  forceMode,
  onBodyScroll,
  className = "",
}) {
  const { reduce } = useStageMotion();
  const profile = useDeviceProfile();
  const mobile = forceMode ? forceMode === "sheet" : !!profile?.isMobile;
  const panelRef = useRef(null);
  const dragControls = useDragControls();
  const titleId = useId();
  const canDrag = mobile && !reduce;
  useOverlayFocus(open, panelRef, onClose);

  const off = mobile ? { y: "100%" } : { x: side === "left" ? "-100%" : "100%" };
  const on = mobile ? { y: 0 } : { x: 0 };

  return (
    <AnimatePresence>
      {open ? (
        <div
          key="stage-overlay"
          className={`fixed inset-0 z-50 flex ${mobile ? "items-end justify-center" : side === "left" ? "justify-start" : "justify-end"}`}
        >
          <motion.div
            className="absolute inset-0 bg-[rgba(6,8,14,0.6)]"
            onClick={onClose}
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: DUR.sheet } }}
            transition={{ duration: DUR.quick }}
          />
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            aria-label={title ? undefined : "상세 보기"}
            initial={reduce ? { opacity: 0 } : off}
            animate={reduce ? { opacity: 1 } : on}
            exit={reduce ? { opacity: 0 } : { ...off, transition: TRANSITION.sheetClose }}
            transition={reduce ? { duration: 0.12 } : TRANSITION.sheetOpen}
            drag={canDrag ? "y" : false}
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.4 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 110 || info.velocity.y > 700) onClose?.();
            }}
            style={mobile ? { paddingBottom: "env(safe-area-inset-bottom)" } : { paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
            className={
              "relative flex flex-col outline-none border border-stage-line-strong " +
              "bg-gradient-to-b from-[#20263d] to-[#171c2e] text-stage-tx0 shadow-[0_-18px_60px_rgba(0,0,0,0.5)] " +
              (mobile
                ? "w-full max-w-lg max-h-[86dvh] rounded-t-st-3 border-b-0 "
                : `h-full ${widthClass} ${side === "left" ? "border-l-0 rounded-r-st-3" : "border-r-0 rounded-l-st-3"} `) +
              className
            }
          >
            {canDrag ? (
              <div
                className="flex-none grid place-items-center pt-2.5 pb-1 cursor-grab touch-none"
                onPointerDown={(e) => dragControls.start(e)}
                aria-hidden="true"
              >
                <span className="w-10 h-1 rounded-full bg-white/25" />
              </div>
            ) : null}
            <header className="flex-none flex items-center gap-2.5 pl-[18px] pr-2 pt-2 pb-2">
              <h2 id={titleId} className="flex-1 min-w-0 truncate text-st-title">{title}</h2>
              {headerExtra}
              <IconButton icon={X} label="닫기" tone="solid" onClick={onClose} />
            </header>
            <div onScroll={onBodyScroll} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 pb-5 custom-scrollbar">
              {flatten(children).map((child, i) =>
                child && child.type === OverlayItem ? <OverlayItem {...child.props} index={i} key={child.key ?? i} /> : child,
              )}
            </div>
            {footer ? <div className="flex-none px-3.5 pt-2.5 pb-3.5 border-t border-stage-line">{footer}</div> : null}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

/** 조건부로 묶은 <>…</> 안의 Item도 차례를 받도록 Fragment를 편다. */
function flatten(children) {
  return Children.toArray(children).flatMap((c) => (c && c.type === Fragment ? flatten(c.props.children) : [c]));
}

/** 시트 안에서 차례로 올라오는 한 덩어리. */
function OverlayItem({ index = 0, className = "", children }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.48, ease: EASE.out, delay: 0.12 + Math.min(index, 10) * STAGGER.list }}
    >
      {children}
    </motion.div>
  );
}
Overlay.Item = OverlayItem;
