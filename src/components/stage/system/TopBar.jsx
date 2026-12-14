import { useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Menu, MessageSquare, Zap } from "lucide-react";
import { DUR, EASE, pressable, useStageMotion } from "../motion";
import { IconButton } from "../ui";

/**
 * [채팅 무대 3단계] 상단 바 — 무대 시스템 층(L4)의 맨 윗줄.
 *
 * 왼쪽: 로비로 · 지금 누구와(어디에) 있는지. 오른쪽: 에너지 · 지난 대화(넓은 화면만) · 메뉴.
 * 종전의 이름 없는 원형 아이콘 7개(상점·보이스·부스트·음악·설정·기록·도움말)는 메뉴 하나로 들어간다.
 * 정본: aichat docs/70 M-4 3단계 · 목업 70_assets/chat_stage_mockup_r2.html (.top)
 *
 * 줄 자체는 눌리지 않는다(pointer-events-none) — 버튼만 눌린다. 무대 그림을 가리지 않는다.
 *
 * Props
 *   onBack                     로비로
 *   title, subtitle, avatarUrl 가운데 알약. onOpenWho가 없으면 눌리지 않는 표시가 된다
 *   whoLabel                   알약의 화면 읽기용 이름 (예: "아이리 프로필 보기")
 *   whoOpen                    알약이 여는 패널이 지금 열려 있는지. 열려 있을 때 누르면 닫힌 채로 둔다
 *                              (그 패널들은 바깥을 누르면 스스로 닫힌다 — 다시 열어 버리면 깜빡인다)
 *   energy, onOpenEnergy       에너지 수치 · 누르면 충전(상점). paidEnergy가 있으면 "충전분 N"을 이름에 읽어 준다
 *   onOpenHistory              지난 대화 (모바일에서는 메뉴 안에만 둔다)
 *   onOpenMenu, menuDot        메뉴 · 점 표시(시크릿 켜짐 등)
 */
const GLASS = "bg-stage-ink/55 border border-stage-line backdrop-blur-md";
const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-accent";

export default function TopBar({
  onBack,
  title,
  subtitle,
  avatarUrl,
  onOpenWho,
  whoLabel,
  whoOpen,
  energy,
  paidEnergy = 0,
  onOpenEnergy,
  onOpenHistory,
  onOpenMenu,
  menuDot = false,
  mobile = false,
  className = "",
  backLabel = "로비로", // [스토리 시뮬레이터] 가정 방에서는 "본편으로"(aichat docs/73 §H)
}) {
  const { reduce } = useStageMotion();
  const whoWasOpen = useRef(false);
  const who = (
    <>
      {avatarUrl ? (
        <span
          aria-hidden="true"
          className="flex-none w-9 h-9 rounded-full bg-stage-surface2 bg-no-repeat ring-1 ring-stage-line-strong"
          style={{ backgroundImage: `url("${avatarUrl}")`, backgroundSize: "230%", backgroundPosition: "50% 12%" }}
        />
      ) : null}
      <span className={`flex flex-col items-start min-w-0 leading-tight ${avatarUrl ? "" : "pl-2.5"}`}>
        <b className="max-w-full truncate text-[14.5px] font-bold text-stage-tx0">{title}</b>
        {subtitle ? <small className="max-w-full truncate text-st-meta text-stage-tx1">{subtitle}</small> : null}
      </span>
      {onOpenWho ? <ChevronRight size={14} aria-hidden="true" className="flex-none opacity-60" /> : null}
    </>
  );
  const whoBox = `pointer-events-auto flex items-center gap-2 min-h-st-tap min-w-0 py-1 pl-1 pr-3 rounded-full text-left ${GLASS}`;

  return (
    <div
      data-stage="topbar"
      className={`absolute inset-x-0 top-0 z-40 flex items-center gap-2 px-3 md:px-5 pointer-events-none ${className}`}
      style={{ paddingTop: "max(env(safe-area-inset-top), 12px)" }}
    >
      <IconButton icon={ChevronLeft} label={backLabel} onClick={onBack} className="pointer-events-auto backdrop-blur-md" />
      {title ? (
        onOpenWho ? (
          <motion.button
            type="button"
            {...pressable(false)}
            onPointerDown={() => { whoWasOpen.current = !!whoOpen; }}
            onClick={() => { if (!whoWasOpen.current) onOpenWho(); whoWasOpen.current = false; }}
            aria-expanded={whoOpen == null ? undefined : !!whoOpen}
            aria-label={whoLabel || title}
            title={whoLabel}
            className={`${whoBox} ${FOCUS}`}>
            {who}
          </motion.button>
        ) : (
          <div className={whoBox}>{who}</div>
        )
      ) : null}
      <span className="flex-1" />
      {energy != null ? (
        <motion.button
          type="button"
          {...pressable(false)}
          onClick={onOpenEnergy}
          aria-label={`에너지 ${energy}${paidEnergy > 0 ? ` (충전분 ${paidEnergy} 포함)` : ""} · 충전하기`}
          title={paidEnergy > 0 ? `에너지 ${energy} · 그중 충전분 ${paidEnergy}` : "에너지 충전"}
          className={`pointer-events-auto flex-none flex items-center gap-1 min-h-st-tap px-3 rounded-full font-bold text-st-ui text-stage-warn ${GLASS} ${FOCUS}`}
        >
          <Zap size={15} fill="currentColor" strokeWidth={0} aria-hidden="true" />
          <span className="relative inline-grid overflow-hidden tabular-nums" aria-hidden="true">
            <AnimatePresence initial={false} mode="popLayout">
              <motion.span
                key={energy}
                className="col-start-1 row-start-1"
                initial={reduce ? false : { y: "70%", opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={reduce ? { opacity: 0 } : { y: "-70%", opacity: 0 }}
                transition={{ duration: DUR.quick, ease: EASE.out }}
              >
                {energy}
              </motion.span>
            </AnimatePresence>
          </span>
        </motion.button>
      ) : null}
      {onOpenHistory && !mobile ? (
        <IconButton icon={MessageSquare} label="지난 대화" onClick={onOpenHistory} className="pointer-events-auto backdrop-blur-md" />
      ) : null}
      <IconButton icon={Menu} label={menuDot ? "메뉴 (시크릿 모드 켜짐)" : "메뉴"} onClick={onOpenMenu} className="pointer-events-auto backdrop-blur-md">
        {menuDot ? <span aria-hidden="true" className="absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-stage-danger ring-2 ring-stage-ink" /> : null}
      </IconButton>
    </div>
  );
}
