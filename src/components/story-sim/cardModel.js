import { HERE_TEXT, KEEP_TEXT, dialPhrase, nameWith } from "./copy";

/** [스토리 시뮬레이터] 카드로 조립의 상태·문장 규칙(화면 부품과 분리 — fast refresh). aichat docs/73 B-2. */
/** 재료를 못 가져왔을 때의 정적 카드 (docs/73 B-2 "실패하면 정적 카드(특별 무대·다이얼·관계 건너뛰기)만으로 연다"). */
export const STATIC_MATERIALS = Object.freeze({
  enabled: true,
  activeSim: null,
  heroine: null,
  hereLabel: null,
  dials: [],
  storyPlaces: [],
  specialStages: [{ id: "island", text: "무인도에 표류했는데", placeName: "무인도 해변", hasArt: true }],
  relationSkips: [
    { id: "LOVERS", text: "우리가 이미 연인이라면" },
    { id: "STRANGERS", text: "오늘 처음 만난 사이라면" },
  ],
  questions: [],
  llmMaterials: false,
});

export const initialCard = (mat) => ({
  slot: "where",
  where: { kind: "HERE", text: HERE_TEXT },
  twist: { kind: "NONE" },
  axisIdx: null,
  dialValue: 0,
  question: mat?.questions?.[0] ? { text: mat.questions[0].text, answers: mat.questions[0].answers || null, custom: false } : null,
});

/** 다른 점의 실제 값 — 다이얼이 지금 값 근처면 NONE으로 되돌린다(docs/73 D-1 "이해도" 행). */
export function cardTwist(card, dials, name) {
  const t = card.twist;
  if (t.kind === "DIAL") {
    const dial = dials[card.axisIdx];
    const text = dial ? dialPhrase(dial, card.dialValue, name) : null;
    if (!text) return { kind: "NONE", text: KEEP_TEXT };
    return { kind: "DIAL", text, axis: dial.axis, value: card.dialValue };
  }
  if (t.kind === "NONE") return { kind: "NONE", text: KEEP_TEXT };
  return t;
}

/** 화면에 보이는 문장(서버가 premiseText를 따로 만든다 — 이건 미리보기). */
export function cardSentence(card, dials, name) {
  const w = card.where?.text || "";
  const tw = cardTwist(card, dials, name).text;
  const with_ = nameWith(name);
  return `${with_ ? `${with_} ` : ""}${w} ${tw}${card.question?.text ? ` — ${card.question.text}` : ""}`;
}

export const isCanonCard = (card, dials, name) => card.where?.kind === "HERE" && cardTwist(card, dials, name).kind === "NONE";
