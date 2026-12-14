import { motion } from "framer-motion";
import { BookOpen, ChevronLeft, Eye, FastForward, Flag, Pause, Play, RefreshCw, ShoppingBag } from "lucide-react";
import { Notice } from "../../design/ui";
import { LOOP, useStageMotion } from "./motion";
import { FOCUS, SimButton } from "./parts";

/**
 * [스토리 시뮬레이터] 가정 방의 입력 자리에 놓이는 것들. 정본 aichat docs/73 B-4 · 목업 ④.
 *   WatchBar      지켜보기 — 멈춤/이어 보기 · 내가 말할게 (입력창 대신)
 *   LetButton     직접 하기 — 입력창 앞의 "맡기기"
 *   StandInPick   직접 하기 — 대역이 하려던 말 "대역이라면: …"(버리지 않는다)
 *   ReplayBar     끝난 외전 다시 읽기 — 보내기 없음
 *   EndedBar      끝났는데 남기는 방법을 안 고른 상태
 *   SimTrouble    한 턴 실패 · 에너지 부족 · 첫 장면 실패 — 같은 자리에서 다시 시도 / 여기까지
 */
const WATCH_TEXT = {
  running: "이야기가 흘러가는 중",
  reading: "이야기가 흘러가는 중",
  holding: "잠깐 머무는 중",
  fetching: "대역이 할 말을 고르는 중",
  sending: "대역이 말하는 중",
  paused: "멈춰 있어요",
  hidden: "화면을 떠나 멈췄어요",
};

export function WatchBar({ phase, paused, onPauseToggle, onTakeOver, onSkip }) {
  const { reduce } = useStageMotion();
  const text = paused ? WATCH_TEXT.paused : WATCH_TEXT[phase] || WATCH_TEXT.running;
  const canSkip = !paused && phase === "holding";
  const status = (
    <>
      <span aria-hidden="true" className="flex gap-[3px]">
        {[0, 1, 2].map((i) => (
          <motion.i
            key={i}
            className="block w-[5px] h-[5px] rounded-full bg-lc-teal"
            animate={paused || reduce ? { opacity: 0.6 } : { opacity: [0.35, 1, 0.35] }}
            transition={paused || reduce ? undefined : { duration: LOOP.dot, repeat: Infinity, delay: i * 0.18 }}
          />
        ))}
      </span>
      <span className="truncate">{text}</span>
      {canSkip ? <FastForward size={14} aria-hidden="true" className="flex-none" /> : null}
    </>
  );
  return (
    <div data-sim="watchbar" className="flex items-center gap-2 min-h-[56px] pl-1.5 pr-1.5 rounded-lc-2 border border-lc-teal/40 bg-[rgba(10,24,30,0.72)] backdrop-blur-md">
      {canSkip ? (
        <button type="button" onClick={onSkip} aria-label="잠깐 머무는 중 — 눌러서 바로 넘기기" title="눌러서 넘기기" className={`flex-1 min-w-0 flex items-center gap-2 min-h-lc-tap px-2 rounded-lc-1 text-left text-[13.5px] text-lc-tx1 hover:text-lc-tx0 ${FOCUS}`}>
          {status}
        </button>
      ) : (
        <p role="status" className="flex-1 min-w-0 flex items-center gap-2 px-2 text-[13.5px] text-lc-tx1">{status}</p>
      )}
      <button
        type="button"
        onClick={onPauseToggle}
        aria-label={paused ? "이어서 보기" : "잠깐 멈추기"}
        aria-pressed={paused}
        title={paused ? "이어서 보기" : "잠깐 멈추기"}
        className={`flex-none grid place-items-center w-11 h-11 rounded-[11px] border border-lc-line text-lc-tx0 hover:bg-white/5 ${FOCUS}`}
      >
        {paused ? <Play size={17} aria-hidden="true" /> : <Pause size={17} aria-hidden="true" />}
      </button>
      <SimButton onClick={onTakeOver} className="rounded-[11px] px-3 text-[13.5px]">내가 말할게</SimButton>
    </div>
  );
}

export function LetButton({ onClick, disabled, mobile }) {
  return (
    <SimButton
      variant="outline"
      icon={Eye}
      onClick={onClick}
      disabled={disabled}
      aria-label="맡기기 — 이 차례부터 대역이 이어 가요"
      title="맡기기 — 이 차례부터 대역이 이어 가요"
      className="h-[50px] rounded-lc-2 px-3.5 text-lc-chip"
    >
      {mobile ? null : "맡기기"}
    </SimButton>
  );
}

export function StandInPick({ line, onPick, disabled }) {
  if (!line) return null;
  return (
    <motion.button
      type="button"
      onClick={() => onPick(line)}
      disabled={disabled}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`w-full min-h-lc-tap flex items-center gap-2.5 px-3 py-2.5 rounded-lc-2 border border-lc-teal/45 bg-lc-glass backdrop-blur-md text-left text-lc-ui text-lc-tx0 hover:bg-lc-teal/10 disabled:opacity-40 ${FOCUS}`}
    >
      <small className="flex-none text-lc-meta font-bold text-lc-teal whitespace-nowrap">대역이라면</small>
      <span className="min-w-0 flex-1">{line}</span>
    </motion.button>
  );
}

export function ReplayBar({ onHistory, onBack }) {
  return (
    <div data-sim="replaybar" className="flex items-center gap-2 min-h-[56px] pl-3 pr-1.5 rounded-lc-2 border border-lc-teal/40 bg-[rgba(10,24,30,0.72)] backdrop-blur-md">
      <p className="flex-1 min-w-0 truncate text-[13.5px] text-lc-tx1"><b className="font-bold text-lc-teal">외전 · 다시 읽기</b> · 에너지를 쓰지 않아요</p>
      {onHistory ? <SimButton variant="secondary" icon={BookOpen} onClick={onHistory} className="rounded-[11px] px-3 text-[13.5px]">처음부터</SimButton> : null}
      <SimButton variant="outline" icon={ChevronLeft} onClick={onBack} className="rounded-[11px] px-3 text-[13.5px]">본편으로</SimButton>
    </div>
  );
}

export function EndedBar({ onOpen }) {
  return (
    <div className="flex items-center gap-2 min-h-[56px] pl-3 pr-1.5 rounded-lc-2 border border-lc-teal/40 bg-[rgba(10,24,30,0.72)] backdrop-blur-md">
      <p className="flex-1 min-w-0 truncate text-[13.5px] text-lc-tx1">이야기가 끝났어요</p>
      <SimButton onClick={onOpen} className="rounded-[11px] px-3 text-[13.5px]">남기는 방법 고르기</SimButton>
    </div>
  );
}

export function SimTrouble({ kind, message, onRetry, onEnd, onStore, busy = false }) {
  if (kind === "energy") {
    return (
      <Notice
        tone="energy"
        title="에너지가 모자라요"
        actions={<>
          {onEnd ? <SimButton variant="secondary" icon={Flag} onClick={onEnd} disabled={busy}>여기까지</SimButton> : null}
          {onStore ? <SimButton variant="secondary" icon={ShoppingBag} onClick={onStore}>충전하기</SimButton> : null}
        </>}
      >
        이야기는 여기서 멈춰 있어요. 채우면 이어서 볼 수 있어요.
      </Notice>
    );
  }
  return (
    <Notice
      tone="error"
      title={kind === "opening" ? "첫 장면을 쓰지 못했어요" : kind === "end" ? "이야기를 끝내지 못했어요" : "이번 장면을 쓰지 못했어요"}
      actions={<>
        {onRetry ? <SimButton variant="secondary" icon={RefreshCw} onClick={onRetry} disabled={busy}>다시 시도</SimButton> : null}
        {onEnd && kind !== "end" ? <SimButton variant="secondary" icon={Flag} onClick={onEnd} disabled={busy}>여기까지</SimButton> : null}
      </>}
    >
      {message || "자동 진행을 멈췄어요. 다시 시도하거나 여기서 끝낼 수 있어요."}
    </Notice>
  );
}
