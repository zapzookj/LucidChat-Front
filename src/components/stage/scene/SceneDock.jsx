import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Images } from "lucide-react";
import { JobCard } from "../ui";
import { TRANSITION, riseIn } from "../motion";

/**
 * [채팅 무대 7단계] 씬 일러 작업 카드 자리 — 그리는 중 · 완성 · 실패 · 다시 열기.
 *
 * 받는 것은 useSceneIllustrations가 내는 값 그대로(stage)다. 요청 · 확인 · 보관은 훅이 한다.
 * 완성돼도 무대를 덮지 않는다(결정 O ③ — "씬 일러가 완성되면 알림 카드를 눌러야 열린다").
 * 그래서 페이지는 훅을 { autoReveal: false }로 부른다.
 *
 * 카드가 뜨는 때
 *   - 그리는 중: 요청을 보냈거나 서버가 그리고 있을 때. 진행률은 없다(서버는 끝났는지만 알려 준다 — docs/70 L-6).
 *   - 완성: "이 화면에서" 그리던 것이 끝났고 그림이 열려 있지 않을 때. 누르면 썸네일 자리에서 커지며 열린다.
 *   - 실패: "이 화면에서" 그리던 것이 실패했을 때. 누르면 닫힌다. 다시 들어온 방의 옛 실패는 띄우지 않는다.
 * 보관된 그림이 있는데 닫혀 있으면 "그림 보기 N" 알약이 선다(완성 카드가 떠 있을 때만 빠진다 — 카드가 같은 일을 한다).
 *
 * onOpen(rect): 완성 카드를 눌렀을 때. rect는 썸네일의 화면 좌표(커지는 움직임의 출발점). 알약은 rect 없이 부른다.
 */
export default function SceneDock({ stage, mobile = false, hidden = false, onOpen }) {
  // 결말은 "서버가 실제로 그리기 시작한 것"만 본다. 요청이 거절되면(이미 그리는 중 · 에너지 모자람) 그리기가 시작되지 않으므로
  // 완성도 실패도 아니다 — 그때는 훅의 안내 글(requestError)만 뜬다.
  const generating = !!stage?.generating;
  const working = generating || !!stage?.requesting;
  const failedNow = !!stage?.failed;
  const total = stage?.total ?? 0;
  const shown = !!stage?.active && !!stage?.visible;

  // 이 화면에서 지켜본 작업과 그 결말(result: null | "done" | "failed").
  // 그리기 시작할 때의 장수를 기억해 두었다가, 끝났을 때 늘었으면 완성 · 실패 표시가 있으면 실패로 본다.
  const [watch, setWatch] = useState({ generating: false, total: 0, result: null });
  let next = watch;
  if (generating && !watch.generating) next = { generating: true, total, result: null };
  else if (!generating && watch.generating) next = { generating: false, total, result: failedNow ? "failed" : total > watch.total ? "done" : null };
  else if (!generating && watch.total !== total) next = { ...watch, total };
  // 그림이 열렸으면(카드로든 지난 대화로든) 완성 알림은 할 일을 다했다.
  if (shown && next.result === "done") next = { ...next, result: null };
  if (next !== watch) setWatch(next);
  const result = next.result;
  const setResult = (r) => setWatch((w) => ({ ...w, result: r }));

  const cardRef = useRef(null);
  if (!stage || hidden) return null;

  const status = working ? "working" : result;
  const latest = stage.historyScenes?.[stage.historyScenes.length - 1]?.imageUrl || null;
  const open = () => {
    const thumb = cardRef.current?.querySelector("[data-thumb]") || cardRef.current;
    const r = thumb?.getBoundingClientRect?.();
    setResult(null);
    onOpen?.(r ? { left: r.left, top: r.top, width: r.width, height: r.height } : null);
  };

  return (
    <div
      data-stage="scene-dock"
      className={`absolute z-10 flex flex-col gap-2 pointer-events-none ${mobile ? "left-3 top-[66px] items-start" : "right-5 top-[76px] items-end"}`}
    >
      <AnimatePresence>
        {stage.requestError ? (
          <motion.p
            key="err"
            role="alert"
            {...riseIn()}
            exit={{ opacity: 0, transition: TRANSITION.quick }}
            className="pointer-events-auto max-w-[260px] rounded-st-2 border border-stage-danger/60 bg-stage-ink/90 px-3 py-2 text-st-meta text-stage-tx0"
          >
            {stage.requestError}
          </motion.p>
        ) : null}
        {status ? (
          <span key="card" ref={cardRef} className="pointer-events-auto">
            <JobCard
              status={status}
              title={status === "working" ? "그리는 중" : status === "done" ? "그림이 완성됐어요" : "그림을 그리지 못했어요"}
              detail={status === "working" ? "조금 걸려요 · 대화는 계속하셔도 돼요" : status === "done" ? "눌러서 보기" : "에너지는 돌려드렸어요 · 눌러서 닫기"}
              thumbUrl={status === "done" ? latest : undefined}
              onOpen={open}
              onRetry={() => setResult(null)}
            />
          </span>
        ) : null}
        {stage.active && !stage.visible && status !== "done" ? (
          <motion.button
            key="reopen"
            type="button"
            {...riseIn()}
            exit={{ opacity: 0, transition: TRANSITION.quick }}
            onClick={() => onOpen?.(null)}
            aria-label={`그린 그림 ${total}장 보기`}
            className="pointer-events-auto min-h-st-tap inline-flex items-center gap-1.5 rounded-full border border-stage-line-strong bg-stage-ink/80 px-3.5 text-st-chip text-stage-tx0 transition-colors hover:bg-stage-surface2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-accent"
          >
            <Images size={15} aria-hidden="true" />
            그림 보기
            <small className="text-st-meta font-bold text-stage-teal tabular-nums">{total}</small>
          </motion.button>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
