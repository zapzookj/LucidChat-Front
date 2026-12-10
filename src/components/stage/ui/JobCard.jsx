import { motion } from "framer-motion";
import { AlertCircle } from "lucide-react";
import { SPRING, EASE, DUR, useStageMotion } from "../motion";

/**
 * [채팅 무대 0단계] 작업 카드 — 오래 걸리는 작업(씬 일러 등)의 대기 · 완성 · 실패.
 *
 * status: "working" | "done" | "failed"
 * progress: 0~1 또는 null. 서버가 진행률을 주지 않으면 null로 두고 막대를 흘려보낸다
 *           (운영 씬 일러는 완료 여부만 확인한다 — docs/70 L-6).
 * 완성되면 눌러서 연다(onOpen). 완성돼도 무대를 스스로 덮지 않는다(결정 O ③).
 *
 * 상태가 바뀌어도 같은 요소를 유지한다(다시 마운트하면 등장 모션이 되풀이된다).
 * 그래서 바깥은 늘 div이고, 누를 수 있을 때만 안쪽 버튼이 카드 전체를 덮는다.
 * 상태 글은 늘 있는 role="status" 영역이 읽어 준다.
 * 등장·퇴장 모션을 쓰려면 부모가 <AnimatePresence>로 감싸고 key를 상태와 무관하게 둔다.
 */
export default function JobCard({ status = "working", title, detail, thumbUrl, progress = null, onOpen, onRetry, className = "" }) {
  const { reduce } = useStageMotion();
  const done = status === "done";
  const failed = status === "failed";
  const action = done ? onOpen : failed ? onRetry : undefined;
  const border = done ? "border-stage-teal" : failed ? "border-stage-danger/60" : "border-stage-line-strong";

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.8, y: 8 }}
      animate={{ opacity: 1, scale: done && !reduce ? [1, 1.07, 1] : 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ ...SPRING.pop, scale: done ? { duration: 0.7, ease: EASE.out } : SPRING.pop }}
      whileTap={action ? { scale: 0.96 } : undefined}
      className={`relative flex items-center gap-2.5 py-2 pl-2 pr-3 rounded-st-2 border text-left bg-stage-ink/85 shadow-[0_12px_34px_rgba(0,0,0,0.45)] ${border} ${className}`}
    >
      <span
        className="relative flex-none w-16 h-10 rounded-[9px] overflow-hidden bg-stage-surface2 bg-cover bg-center grid place-items-center"
        style={thumbUrl ? { backgroundImage: `url("${thumbUrl}")` } : undefined}
        aria-hidden="true"
        data-thumb=""
      >
        {failed ? <AlertCircle size={18} className="text-stage-danger" /> : null}
        {status === "working" && !reduce ? (
          <motion.span
            className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/30 to-transparent"
            initial={{ x: "-120%" }}
            animate={{ x: "260%" }}
            transition={{ duration: 1.5, ease: "linear", repeat: Infinity }}
          />
        ) : null}
      </span>
      <span className="min-w-0">
        <span role={failed ? "alert" : "status"} className="block">
          <b className="block text-st-chip font-bold text-stage-tx0">{title}</b>
          {detail ? <small className="block text-st-meta text-stage-tx1">{detail}</small> : null}
        </span>
        {status === "working" ? (
          <span
            className="mt-1.5 block h-[3px] w-[118px] rounded-sm overflow-hidden bg-white/10"
            role={progress != null ? "progressbar" : undefined}
            aria-valuemin={progress != null ? 0 : undefined}
            aria-valuemax={progress != null ? 100 : undefined}
            aria-valuenow={progress != null ? Math.round(Math.max(0, Math.min(1, progress)) * 100) : undefined}
            aria-label={progress != null ? title : undefined}
            aria-hidden={progress != null ? undefined : "true"}
          >
            {progress != null ? (
              <motion.span
                className="block h-full origin-left rounded-sm bg-gradient-to-r from-stage-accent to-stage-teal"
                initial={false}
                animate={{ scaleX: Math.max(0, Math.min(1, progress)) }}
                transition={{ duration: 0.9, ease: "linear" }}
              />
            ) : reduce ? null : (
              <motion.span
                className="block h-full w-1/3 rounded-sm bg-gradient-to-r from-stage-accent to-stage-teal"
                initial={{ x: "-100%" }}
                animate={{ x: "320%" }}
                transition={{ duration: DUR.hold, ease: "easeInOut", repeat: Infinity }}
              />
            )}
          </span>
        ) : null}
      </span>
      {action ? (
        <button
          type="button"
          onClick={action}
          aria-label={[title, detail].filter(Boolean).join(" — ")}
          className="absolute inset-0 rounded-st-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-accent"
        />
      ) : null}
    </motion.div>
  );
}
