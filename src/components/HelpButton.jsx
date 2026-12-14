import { useState, useEffect, useCallback } from "react";
import { LifeBuoy } from "lucide-react";
import { sfx } from "../utils/sfx";
import { fetchUnreadCount } from "../api/SupportApi";
import SupportPanel from "./SupportPanel";

/**
 * 상단바 상시 도움말 버튼 (Phase 6).
 *
 * 공유 레이아웃이 없으므로 각 페이지 상단바에 배치한다. 미읽음 알림(티켓 답변 등) 배지를
 * 폴링으로 표시하고, 클릭 시 SupportPanel(도움말·문의)을 연다.
 *
 * @param {string} [className] 페이지별 버튼 스타일(미지정 시 로비 상단바 기본 스타일).
 * @param {number} [iconSize]
 * @param {() => void} [onAskHelper]   [docs/69] 로비 전용 — SupportPanel QnA 탭의 "노아에게 물어보기"
 * @param {(open:boolean) => void} [onOpenChange] [docs/69] 로비 전용 — 열림 동안 도우미 도크를 숨기려고
 */
export default function HelpButton({ className = "", iconSize = 14, onAskHelper = null, onOpenChange = null }) {
  const [open, setOpenState] = useState(false);
  const setOpen = (next) => { setOpenState(next); onOpenChange?.(next); };
  const [unread, setUnread] = useState(0);

  const poll = useCallback(async () => {
    try {
      setUnread(await fetchUnreadCount());
    } catch {
      /* 비로그인/네트워크 오류는 무시 */
    }
  }, []);

  useEffect(() => {
    poll();
    const t = setInterval(poll, 60000);
    return () => clearInterval(t);
  }, [poll]);

  const base =
    // [로비 개편 R3] 상단바 옆 설정 버튼과 같은 면·크기(44px) — lc-* 토큰
    "relative grid h-11 w-11 flex-none place-items-center rounded-full border border-lc-line-strong bg-lc-surface2 text-lc-tx1 transition-colors duration-150 hover:bg-lc-surface hover:text-lc-tx0 " +
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent";

  return (
    <>
      <button
        onClick={() => { sfx.click(); setOpen(true); }}
        onMouseEnter={() => sfx.hover()}
        className={className || base}
        aria-label="도움말 및 문의"
      >
        <LifeBuoy size={iconSize} />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full border border-lc-ink bg-lc-danger text-lc-ink text-[12px] font-bold leading-none tabular-nums">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      <SupportPanel
        open={open}
        onClose={() => { setOpen(false); poll(); }}
        onSeen={poll}
        initialTab={unread > 0 ? "notify" : "qna"}
        onAskHelper={onAskHelper}
      />
    </>
  );
}
