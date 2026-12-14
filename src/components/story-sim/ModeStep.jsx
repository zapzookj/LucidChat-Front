import { Eye, PenLine } from "lucide-react";
import { FOCUS, IfHead, SimSegment } from "./parts";

/**
 * [스토리 시뮬레이터] 어떻게 함께할까요 — 직접 하기 / 지켜보기 · 대역의 태도 · 답 걸기 · 비용.
 * 정본 aichat docs/73 B-4 · 목업 ③. 캐릭터 쪽은 두 방식 모두 본편과 같은 엔진이 쓴다.
 *
 * 대역 견본 한 줄(B-4 "견본 한 줄을 미리 보여 준다")은 서버 호출 없이는 내 말투가 아니다 —
 * 지어낸 견본이 "내 말투"로 읽히지 않게, 태도마다 무엇이 달라지는지만 적는다.
 */
const MODES = [
  { id: "DIRECT", icon: PenLine, title: "직접 하기", desc: "내 말은 내가 써요. 본편과 똑같이 대화해요." },
  { id: "WATCH", icon: Eye, title: "지켜보기", desc: "내 역할은 대역이 맡아요. 끼어들고 싶을 때 끼어들어요." },
];
const TONES = [
  { id: "USUAL", label: "평소의 나", hint: "본편에서 내가 쓴 말투 그대로 말해요." },
  { id: "BOLD", label: "더 대담하게", hint: "같은 말투로, 한 걸음 먼저 다가가요." },
  { id: "CAREFUL", label: "더 조심스럽게", hint: "같은 말투로, 말을 아끼고 살펴요." },
];

export default function ModeStep({ premise, value, onChange, answers, question, sendCost }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const tone = TONES.find((t) => t.id === value.tone) || TONES[0];
  return (
    <div className="space-y-4">
      <p className="p-3 rounded-lc-1 border border-lc-teal/25 bg-lc-teal/5 font-lc-serif text-[15px] leading-relaxed text-lc-tx0">
        <IfHead /> {premise}
      </p>

      <div role="group" aria-label="진행 방식" className="grid grid-cols-2 gap-2.5">
        {MODES.map((m) => {
          const on = value.play === m.id;
          const Icon = m.icon;
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={on}
              onClick={() => set({ play: m.id })}
              className={
                `flex flex-col items-start gap-1.5 min-h-[140px] p-3.5 rounded-lc-2 border text-left transition-colors duration-150 ${FOCUS} ` +
                (on ? "border-lc-teal bg-lc-teal/10" : "border-lc-line bg-lc-surface/70 hover:bg-lc-surface2")
              }
            >
              <span className={`grid place-items-center w-10 h-10 rounded-lc-1 ${on ? "bg-lc-teal text-lc-ink" : "bg-white/5 text-lc-tx0"}`}>
                <Icon size={20} aria-hidden="true" />
              </span>
              <b className="text-[16px] font-extrabold text-lc-tx0">{m.title}</b>
              <span className="text-lc-chip font-normal leading-normal text-lc-tx1">{m.desc}</span>
            </button>
          );
        })}
      </div>

      {value.play === "WATCH" ? (
        <div className="p-3 rounded-lc-2 border border-lc-line bg-lc-ink/35">
          <p className="text-lc-ui font-bold text-lc-tx0">대역의 태도</p>
          <p className="mt-0.5 mb-2.5 text-lc-meta text-lc-tx1">대역은 내 대신 내 역할을 하는 인물이에요. 본편에서 내가 쓴 말투와 페르소나를 따라 해요.</p>
          <SimSegment items={TONES} value={value.tone} onChange={(id) => set({ tone: id })} label="대역의 태도" />
          <p className="mt-2 text-lc-meta text-lc-tx1">{tone.hint}</p>
        </div>
      ) : null}

      {answers?.length ? (
        <div className="p-3 rounded-lc-2 border border-lc-teal/30 bg-lc-teal/5">
          <p className="text-lc-ui font-bold text-lc-tx0">답을 걸어 볼까요</p>
          <p className="mt-0.5 mb-2.5 text-lc-meta text-lc-tx1">{question} — 안 걸어도 돼요.</p>
          <SimSegment
            items={answers.map((a) => ({ id: a, label: a }))}
            value={value.bet}
            onChange={(id) => set({ bet: id })}
            label="내 예상"
            allowNone
          />
        </div>
      ) : null}

      <p className="text-lc-meta text-lc-tx2">진행 중에도 직접 ↔ 지켜보기를 언제든 바꿀 수 있어요. 이 이야기는 본편과 따로 흘러가고, 끝난 뒤에 남길지 정해요.</p>
      <p className="flex flex-wrap justify-center gap-x-2.5 text-lc-meta text-lc-tx1">
        <span>턴마다 본편과 같은 <b className="text-lc-warn">⚡{sendCost}</b></span>
        <span>· 지켜보기도 같아요</span>
        <span>· 최대 8턴</span>
      </p>
    </div>
  );
}
