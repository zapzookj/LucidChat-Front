import { motion } from "framer-motion";
import { AlertCircle, BatteryWarning, Info, CheckCircle2, X } from "lucide-react";
import { riseIn } from "../motion";
import IconButton from "./IconButton";

/**
 * [채팅 무대 0단계] 안내 카드 — 오류·에너지 부족·안내·완료.
 *
 * 무슨 일인지(title) / 그래서 어떻게 됐는지(children) / 다음에 할 일(actions)을 담는다.
 * 캐릭터가 가짜 대사로 오류를 말하던 것을 대체한다(docs/70 D-3).
 * 오류·에너지는 role="alert", 나머지는 role="status".
 * 등장·퇴장 모션을 쓰려면 부모가 <AnimatePresence>로 감싼다.
 */
const TONE = {
  error: { icon: AlertCircle, box: "bg-[rgba(60,26,36,0.92)] border-stage-danger/50", ink: "text-stage-danger", role: "alert" },
  energy: { icon: BatteryWarning, box: "bg-[rgba(58,44,22,0.92)] border-stage-warn/50", ink: "text-stage-warn", role: "alert" },
  info: { icon: Info, box: "bg-stage-surface/90 border-stage-line-strong", ink: "text-stage-accent", role: "status" },
  done: { icon: CheckCircle2, box: "bg-[rgba(20,48,50,0.92)] border-stage-teal/50", ink: "text-stage-teal", role: "status" },
};

export default function Notice({ tone = "info", title, children, actions, onClose, className = "" }) {
  const t = TONE[tone] || TONE.info;
  const Icon = t.icon;
  return (
    <motion.div {...riseIn()} role={t.role} className={`flex gap-3 p-3.5 rounded-st-2 border ${t.box} ${className}`}>
      <Icon size={19} strokeWidth={1.9} aria-hidden="true" className={`flex-none mt-0.5 ${t.ink}`} />
      <div className="min-w-0 flex-1">
        {title ? <p className="text-st-ui font-bold text-stage-tx0">{title}</p> : null}
        {children ? <div className="mt-0.5 text-st-chip font-normal leading-relaxed text-stage-tx1">{children}</div> : null}
        {actions ? <div className="mt-2.5 flex flex-wrap gap-2">{actions}</div> : null}
      </div>
      {onClose ? <IconButton icon={X} label="안내 닫기" tone="solid" onClick={onClose} className="-mr-2 -mt-2 border-transparent bg-transparent" /> : null}
    </motion.div>
  );
}
