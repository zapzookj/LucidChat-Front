import { useRef, useState } from "react";
import { BookOpen, PenLine, Sparkles } from "lucide-react";
import { Notice } from "../../design/ui";
import { HERE_TEXT, KEEP_TEXT, LIMIT, dialStartValue, nameWith } from "./copy";
import { cardTwist, isCanonCard } from "./cardModel";
import { FOCUS, IfHead, SimButton, SimTabs } from "./parts";
import DialControl from "./DialControl";
import StoryKind from "./StoryKind";

/**
 * [스토리 시뮬레이터] 카드로 조립 — 세 칸 문장(어디서 / 다른 점 / 궁금한 것). 정본 aichat docs/73 B-2 · 목업 ②.
 * 이번 범위에서 뺀 것(§H-2 "미룬다"): 섞기 · 떡밥 카드 · 기억 뒤집기 카드.
 */
const SLOTS = [
  { id: "where", label: "어디서" },
  { id: "twist", label: "다른 점" },
  { id: "q", label: "궁금한 것" },
];

export default function ComposeCard({ value: card, onChange, mat, loading, failed, name }) {
  const dials = mat?.dials || [];
  const set = (patch) => onChange({ ...card, ...patch });
  const paneRef = useRef(null);
  const twist = cardTwist(card, dials, name);
  const canon = isCanonCard(card, dials, name);
  const with_ = nameWith(name);

  const pickSlot = (id) => {
    set({ slot: id });
    // 칸을 누르면 카드 판이 보이게 (크리틱: 판이 화면 아래에 있어 바뀌는 게 안 보였다)
    requestAnimationFrame(() => paneRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  };

  return (
    <div className="space-y-3">
      {/* 문장 상자 */}
      <div className="p-3 rounded-lc-2 border border-lc-teal/30 bg-lc-teal/5 font-lc-serif text-[16.5px] leading-normal">
        <p className="flex items-center min-h-lc-tap"><IfHead />&nbsp;{with_}</p>
        {SLOTS.map((s) => {
          const text = s.id === "where" ? card.where?.text : s.id === "twist" ? twist.text : card.question?.text || "정하지 않고 (최대 8턴까지)";
          const on = card.slot === s.id;
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={on}
              aria-label={`${s.label} 칸: ${text}. 눌러서 바꾸기`}
              onClick={() => pickSlot(s.id)}
              className={
                `flex items-baseline gap-2.5 w-full min-h-lc-tap mt-1.5 px-3 py-2 rounded-[11px] border text-left transition-colors duration-150 ${FOCUS} ` +
                (on ? "border-solid border-lc-teal bg-lc-teal/15" : "border-dashed border-lc-teal/50 bg-lc-teal/5 hover:bg-lc-teal/10")
              }
            >
              <span className={`flex-none w-[58px] font-sans text-[12.5px] font-bold ${on ? "text-lc-teal" : "text-lc-tx2"}`}>{s.label}</span>
              <span className={card.question || s.id !== "q" ? "text-lc-tx0" : "text-lc-tx1"}>{text}</span>
            </button>
          );
        })}
        <div className="mt-2.5 font-sans">
          <StoryKind canon={canon} why={`‘${HERE_TEXT}’ + ‘${KEEP_TEXT}’일 때만 있었던 일로 남길 수 있어요.`} />
        </div>
      </div>

      <div ref={paneRef} className="scroll-mt-2">
        <SimTabs items={SLOTS} value={card.slot} onChange={(id) => set({ slot: id })} label="바꿀 칸" idPrefix="sim-slot" />
      </div>

      <div id="sim-slot-panel" role="tabpanel" aria-labelledby={`sim-slot-tab-${card.slot}`} className="space-y-1">
        {failed ? (
          <Notice tone="info" title="이야기에서 재료를 못 가져왔어요">기본 카드로 열었어요. 잠시 뒤 다시 열면 채워질 수 있어요.</Notice>
        ) : null}

        {card.slot === "where" ? (
          <>
            <Group icon={BookOpen}>우리 이야기에서</Group>
            <Cards>
              <Card
                on={card.where.kind === "HERE"}
                onClick={() => set({ where: { kind: "HERE", text: HERE_TEXT } })}
                title="바로 지금, 이 자리"
                caption={`${mat?.hereLabel ? `${mat.hereLabel} · ` : ""}있었던 일이 될 수 있어요`}
              />
              {loading ? <Skeleton n={2} /> : (mat?.storyPlaces || []).map((p) => (
                <Card
                  key={`${p.text}-${p.placeName}`}
                  on={card.where.kind === "STORY_PLACE" && card.where.text === p.text}
                  onClick={() => set({ where: { kind: "STORY_PLACE", text: p.text, placeName: p.placeName } })}
                  title={p.text}
                  caption={p.caption}
                />
              ))}
            </Cards>
            <Group icon={Sparkles}>전혀 다른 곳</Group>
            <Cards>
              {(mat?.specialStages || []).map((s) => (
                <Card
                  key={s.id}
                  on={card.where.kind === "SPECIAL" && card.where.specialId === s.id}
                  onClick={() => set({ where: { kind: "SPECIAL", text: s.text, placeName: s.placeName, specialId: s.id } })}
                  title={s.text}
                  caption="특별 무대"
                />
              ))}
            </Cards>
            <WriteOne
              placeholder="예: 정전된 기차 안에서"
              active={card.where.kind === "CUSTOM" ? card.where.text : ""}
              onPut={(t) => set({ where: { kind: "CUSTOM", text: t } })}
            />
          </>
        ) : null}

        {card.slot === "twist" ? (
          <>
            <Cards>
              <Card wide on={twist.kind === "NONE"} onClick={() => set({ twist: { kind: "NONE" } })} title={KEEP_TEXT} caption="지금 마음 그대로" />
            </Cards>
            {dials.length > 0 ? (
              <div className="mt-2">
                <DialControl
                  dials={dials}
                  axisIdx={card.twist.kind === "DIAL" ? card.axisIdx : null}
                  value={card.dialValue}
                  onAxis={(i) => set({ twist: { kind: "DIAL" }, axisIdx: i, dialValue: card.twist.kind === "DIAL" && card.axisIdx === i ? card.dialValue : dialStartValue(dials[i].current) })}
                  onValue={(v) => set({ dialValue: v })}
                  name={name}
                />
              </div>
            ) : null}
            {(mat?.relationSkips || []).length ? <Group>관계를 건너뛴다면</Group> : null}
            <Cards>
              {(mat?.relationSkips || []).map((r) => (
                <Card
                  key={r.id}
                  on={card.twist.kind === "RELATION" && card.twist.relation === r.id}
                  onClick={() => set({ twist: { kind: "RELATION", relation: r.id, text: r.text } })}
                  title={r.text}
                />
              ))}
            </Cards>
            <WriteOne
              placeholder={`예: ${name || "그 애"}가 기억을 잃었다면`}
              active={card.twist.kind === "CUSTOM" ? card.twist.text : ""}
              onPut={(t) => set({ twist: { kind: "CUSTOM", text: t } })}
            />
          </>
        ) : null}

        {card.slot === "q" ? (
          <>
            <p className="px-0.5 pb-1 text-lc-meta text-lc-tx2">이야기는 이 물음의 답이 나오면 끝나요. 시작 전에 답을 걸어 볼 수도 있어요.</p>
            <Cards>
              {loading ? <Skeleton n={2} wide /> : (mat?.questions || []).map((q) => (
                <Card
                  key={q.text}
                  wide
                  on={!!card.question && !card.question.custom && card.question.text === q.text}
                  onClick={() => set({ question: { text: q.text, answers: q.answers || null, custom: false } })}
                  title={q.text}
                  caption={q.answers?.length ? `답 걸기 가능 · ${q.answers.join(" / ")}` : null}
                />
              ))}
              <Card wide on={!card.question} onClick={() => set({ question: null })} title="정하지 않기" caption="최대 8턴까지 흘러가요" />
            </Cards>
            <WriteOne
              placeholder="예: 누가 먼저 손을 잡을까?"
              active={card.question?.custom ? card.question.text : ""}
              onPut={(t) => set({ question: { text: t, answers: null, custom: true } })}
            />
          </>
        ) : null}
      </div>
    </div>
  );
}

function Group({ icon: Icon, children }) {
  return (
    <p className="flex items-center gap-1.5 pt-3 pb-1.5 px-0.5 text-lc-meta font-bold text-lc-tx2">
      {Icon ? <Icon size={14} aria-hidden="true" /> : null}{children}
    </p>
  );
}

function Cards({ children }) {
  return <div className="grid grid-cols-2 gap-2">{children}</div>;
}

function Card({ on, onClick, title, caption, wide = false }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={
        `flex flex-col gap-0.5 min-h-[64px] px-3 py-2.5 rounded-lc-1 border text-left text-lc-ui font-semibold leading-snug transition-colors duration-150 ${FOCUS} ` +
        (wide ? "col-span-2 " : "") +
        (on ? "border-lc-teal bg-lc-teal/15 text-lc-tx0" : "border-lc-line bg-lc-surface/70 text-lc-tx0 hover:border-lc-line-strong hover:bg-lc-surface2")
      }
    >
      <span>{title}</span>
      {caption ? <small className="text-lc-meta font-normal text-lc-tx2">{caption}</small> : null}
    </button>
  );
}

function Skeleton({ n = 2, wide = false }) {
  return Array.from({ length: n }, (_, i) => (
    <span key={i} aria-hidden="true" className={`min-h-[64px] rounded-lc-1 border border-lc-line bg-lc-surface/50 animate-pulse motion-reduce:animate-none ${wide ? "col-span-2" : ""}`} />
  ));
}

/** 한 구절 직접 쓰기 (40자). Enter 또는 "문장에 넣기". */
function WriteOne({ placeholder, active, onPut }) {
  const [text, setText] = useState(active || "");
  const put = () => {
    const t = text.replace(/\s+/g, " ").trim();
    if (t) onPut(t);
  };
  return (
    <div className="pt-3">
      <p className="flex items-center gap-1.5 pb-1.5 px-0.5 text-lc-meta font-bold text-lc-tx2">
        <PenLine size={14} aria-hidden="true" />직접 쓰기 <span className="font-normal">· 한 구절이면 돼요</span>
      </p>
      <div className="flex gap-2">
        <div className="relative flex-1 min-w-0">
          <input
            type="text"
            value={text}
            maxLength={LIMIT.phrase}
            onChange={(e) => setText(e.target.value.slice(0, LIMIT.phrase))}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); put(); } }}
            placeholder={placeholder}
            aria-label="직접 쓰기"
            className={`w-full h-[46px] pl-3 pr-14 rounded-lc-1 border bg-lc-ink/50 text-[16px] text-lc-tx0 placeholder:text-lc-tx2 outline-none focus:border-lc-teal ${active && active === text ? "border-lc-teal" : "border-lc-line-strong"}`}
          />
          <span aria-hidden="true" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[12.5px] tabular-nums text-lc-tx2">{text.length}/{LIMIT.phrase}</span>
        </div>
        <SimButton variant="secondary" onClick={put} disabled={!text.trim()}>문장에 넣기</SimButton>
      </div>
    </div>
  );
}
