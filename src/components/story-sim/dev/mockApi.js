/**
 * [스토리 시뮬레이터] 개발용 가짜 서버 — /__design/sim 미리보기에서만 쓴다(DEV 빌드 전용 라우트).
 * 응답 모양은 aichat docs/73 §H-3 예시를 그대로 옮겼다. 실서버 캡처가 아니다 — 통합 시 실응답으로 다시 확인할 것.
 */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export const MOCK_MATERIALS = {
  enabled: true,
  activeSim: null,
  canonAvailableToday: true,
  heroine: { id: 12, name: "아이리" },
  hereLabel: "저택 거실 · 3일차 밤",
  dials: [
    { axis: "DEPENDENCE", label: "의존", current: 18 },
    { axis: "TRUST", label: "신뢰", current: 64 },
  ],
  storyPlaces: [{ text: "비 오는 정원에서", placeName: "정원", caption: "2일차, 우산을 씌워 준 곳" }],
  specialStages: [{ id: "island", text: "무인도에 표류했는데", placeName: "무인도 해변", hasArt: true }],
  relationSkips: [
    { id: "LOVERS", text: "우리가 이미 연인이라면" },
    { id: "STRANGERS", text: "오늘 처음 만난 사이라면" },
  ],
  questions: [{ text: "먼저 약한 소리를 하는 건 누구일까?", answers: ["아이리", "나", "둘 다 아니다"] }],
  llmMaterials: true,
};

export const mockView = (over = {}) => ({
  simId: 5,
  parentRoomId: 101,
  simRoomId: 230,
  status: "ACTIVE",
  inputMode: "CARD",
  playMode: "DIRECT",
  standInTone: "USUAL",
  premiseText: "만약에, 아이리와 무인도에 표류했는데 아이리가 나에게만 의지할 수밖에 없다면",
  question: "먼저 약한 소리를 하는 건 누구일까?",
  bet: "아이리",
  turn: 3,
  maxTurns: 8,
  act: 2,
  closing: false,
  needsOpening: false,
  canonEligible: false,
  canonBlockedReason: "다른 무대에서 시작한 이야기예요",
  placeName: "무인도 해변",
  specialId: "island",
  imagined: false,
  dial: { label: "의존", from: 18, to: 90 },
  result: null,
  createdAt: "2026-12-15T12:00:00",
  endedAt: null,
  ...over,
});

export const MOCK_RESULT = {
  title: "모래 위의 약속",
  answer: "아이리였다",
  evidence: "\"…가지 마세요.\"",
  betHit: true,
  dreamLine: "꿈에서 주인님과 낯선 바닷가에 …",
  statMoves: [{ label: "신뢰", from: 40, to: 46 }],
};

/** scenario: "ok" | "disabled" | "fail" | "active" | "empty" */
export function createMockApi(scenario = "ok", delay = 600) {
  const fail = () => { const e = new Error("mock"); e.response = { status: 500, data: { code: "INTERNAL", message: "가짜 실패" } }; throw e; };
  return {
    async materials() {
      await wait(delay);
      if (scenario === "disabled") return { enabled: false };
      if (scenario === "fail") fail();
      if (scenario === "active") return { ...MOCK_MATERIALS, activeSim: mockView() };
      return MOCK_MATERIALS;
    },
    async start(_roomId, body) {
      await wait(delay);
      if (scenario === "fail") fail();
      const free = body?.inputMode === "FREE";
      return mockView({
        inputMode: body?.inputMode,
        playMode: body?.playMode,
        premiseText: free ? `만약에, ${body.freeText}` : mockView().premiseText,
        turn: 0,
        needsOpening: true,
      });
    },
    async get() { await wait(delay); return mockView(); },
    async standIn() { await wait(delay); return { line: "괜찮아, 내가 옆에 있을게." }; },
    async check() { await wait(delay); return mockView({ closing: true }); },
    async end() { await wait(delay); return mockView({ status: "ENDED", result: MOCK_RESULT }); },
    async resolve(_simId, how) {
      await wait(delay);
      return mockView({ status: how === "DISCARD" ? "DISCARDED" : how, result: MOCK_RESULT });
    },
    async list() {
      await wait(delay);
      if (scenario === "fail") fail();
      if (scenario === "empty") return [];
      return [
        mockView({ simId: 7, status: "ACTIVE", turn: 2, result: null }),
        mockView({ simId: 6, status: "CANON", inputMode: "FREE", premiseText: "만약에, 아이리가 먼저 고백했다면", result: { ...MOCK_RESULT, title: "먼저 꺼낸 말" } }),
        mockView({ simId: 5, status: "DREAM", turn: 8, result: MOCK_RESULT }),
        mockView({ simId: 4, status: "DISCARDED", turn: 5, result: null }),
      ];
    },
  };
}
