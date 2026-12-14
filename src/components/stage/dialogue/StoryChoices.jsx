import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Clock, FastForward, MapPin } from "lucide-react";
import { DUR, EASE, STAGGER, TRANSITION, pressable, useStageMotion } from "../motion";

/**
 * [채팅 무대 6단계] 스토리의 선택지와 행동 칩 — 입력창 바로 위에 놓인다.
 *
 * 정본: aichat docs/70 (M-13), 목업 chat_stage_mockup_r2.html choices
 * 운영(DialogueBox)은 "디렉터의 제안 (3)" 버튼을 눌러야 선택지가 펼쳐졌다. 여기서는 바로 보인다 —
 * 선택지는 이 순간의 주된 할 일이라 한 번 더 누르게 하지 않는다. 가리고 싶으면 접을 수 있다.
 *
 * - options: 서버가 준 말 선택지(문자열). 고르면 그 말이 그대로 보내진다(직접 써서 보내도 된다).
 * - actions: 장면이 한 매듭 지어졌을 때만 뜨는 행동 — 다음 장면 / 시간 보내기 / 장소 이동.
 *   무엇을 부르는지는 운영과 같다: onAction("NEXT_SCENE" | "TIME_ADVANCE" | "MOVE").
 *   에너지가 모자라도 누를 수 있다(운영과 같다 — 장소 이동은 창만 열고, 나머지는 서버가 모자람을 알려 준다).
 *   선택지를 고른 직후에는 잠긴다(고른 말이 나가기 전에 다른 요청이 끼어들지 않게).
 * - extra: 행동 칩 줄 끝에 붙는 것(이 장면 그리기). 줄을 하나 더 만들지 않으려고 여기에 받는다.
 * - turnCue: 사건 장면 뒤 "이제 당신 차례"임을 알리는 한 줄.
 *
 * 고른 선택지는 체크로 바뀌고 나머지는 흐려진 뒤(DUR.quick) 보내진다. 모션 줄이기에서는 바로 보낸다.
 */
const ACTIONS = [
  { type: "NEXT_SCENE", label: "다음 장면", icon: FastForward },
  { type: "TIME_ADVANCE", label: "시간 보내기", icon: Clock },
  { type: "MOVE", label: "장소 이동", icon: MapPin },
];

// [스토리 시뮬레이터] lead = 행동 칩 줄 맨 앞(「만약에…」 칩), hiddenActions = 가정 방에서 숨기는 행동(장소 이동·시간 보내기).
//   둘 다 ?sim=1 일 때만 채워진다 — 비어 있으면 종전과 같다 (aichat docs/73 §H).
export default function StoryChoices({ options = [], onSelect, actions = false, onAction, disabled = false, actionsDisabled = false, turnCue = false, extra = null, lead = null, hiddenActions = null }) {
  const { reduce } = useStageMotion();
  const sig = options.join("\u0001");
  const [st, setSt] = useState({ sig, picked: -1, folded: false });
  if (st.sig !== sig) setSt({ sig, picked: -1, folded: false });
  const picked = st.sig === sig ? st.picked : -1;
  const folded = st.sig === sig ? st.folded : false;

  // 고른 뒤 보내기까지의 짧은 틈. 그 사이 선택지가 바뀌거나 화면이 내려가면 보내지 않는다.
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), [sig]);

  const pick = (opt, i) => {
    if (disabled || picked >= 0) return;
    if (reduce) {
      onSelect?.(opt);
      return;
    }
    setSt({ sig, picked: i, folded: false });
    timer.current = setTimeout(() => onSelect?.(opt), DUR.quick * 1000);
  };

  if (options.length === 0 && !actions && !turnCue && !extra) return null;

  return (
    <div data-stage="story-choices" className="space-y-2">
      {turnCue ? (
        <p className="flex items-center gap-3 text-st-meta font-bold text-stage-tx1 select-none">
          <i aria-hidden="true" className="h-px flex-1 bg-gradient-to-r from-transparent to-stage-line-strong" />
          당신 차례예요 · 어떻게 할까요?
          <i aria-hidden="true" className="h-px flex-1 bg-gradient-to-l from-transparent to-stage-line-strong" />
        </p>
      ) : null}

      {options.length > 0 ? (
        <div>
          <button
            type="button"
            aria-expanded={!folded}
            onClick={() => setSt({ sig, picked, folded: !folded })}
            className="flex items-center gap-1 min-h-st-tap -my-2 px-1 text-st-meta font-bold text-stage-warn focus-visible:outline focus-visible:outline-2 focus-visible:outline-stage-accent rounded-st-1"
          >
            이렇게 말해 볼까요 <span className="text-stage-tx2 font-normal">{options.length}</span>
            <ChevronDown size={14} aria-hidden="true" className={`transition-transform ${folded ? "-rotate-90" : ""}`} />
          </button>
          <AnimatePresence initial={false}>
            {!folded ? (
              <motion.ul
                key="list"
                className="space-y-1.5 overflow-hidden"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={TRANSITION.quick}
              >
                {options.map((opt, i) => {
                  const mine = picked === i;
                  const gone = picked >= 0 && !mine;
                  return (
                    <motion.li
                      key={`${opt}-${i}`}
                      initial={reduce ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: gone ? 0.25 : 1, y: 0 }}
                      transition={{ duration: DUR.quick, ease: EASE.out, delay: picked >= 0 ? 0 : i * STAGGER.choice }}
                    >
                      <motion.button
                        type="button"
                        disabled={disabled || picked >= 0}
                        onClick={() => pick(opt, i)}
                        {...pressable(disabled || picked >= 0)}
                        className={
                          "w-full min-h-st-tap flex items-center gap-3 rounded-st-2 border px-3 py-2.5 text-left text-st-ui leading-snug transition-colors " +
                          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-stage-accent " +
                          (mine
                            ? "border-stage-warn bg-stage-warn/20 text-stage-tx0"
                            : "border-stage-warn/35 bg-lc-glass text-stage-tx0 hover:bg-stage-warn/10 disabled:hover:bg-lc-glass")
                        }
                      >
                        <i aria-hidden="true" className="flex-none grid place-items-center w-6 h-6 rounded-full border border-stage-warn/50 text-st-meta not-italic font-bold text-stage-warn">
                          {mine ? <Check size={14} /> : i + 1}
                        </i>
                        <span className="min-w-0 flex-1">{opt}</span>
                      </motion.button>
                    </motion.li>
                  );
                })}
              </motion.ul>
            ) : null}
          </AnimatePresence>
        </div>
      ) : null}

      {actions || extra ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label="이야기 진행">
          {actions ? lead : null}
          {(actions ? ACTIONS.filter((a) => !hiddenActions?.includes(a.type)) : []).map(({ type, label, icon: Icon }) => (
            <motion.button
              key={type}
              type="button"
              disabled={actionsDisabled || picked >= 0}
              onClick={() => onAction?.(type)}
              {...pressable(actionsDisabled || picked >= 0)}
              className="min-h-st-tap inline-flex items-center gap-1.5 rounded-full border border-stage-line-strong bg-lc-glass px-3.5 text-st-chip text-stage-tx0 transition-colors hover:bg-stage-surface2 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stage-accent"
            >
              <Icon size={15} aria-hidden="true" className="text-stage-tx1" />
              {label}
            </motion.button>
          ))}
          {extra}
        </div>
      ) : null}
    </div>
  );
}
