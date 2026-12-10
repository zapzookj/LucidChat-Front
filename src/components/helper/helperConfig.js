/**
 * 로비 도우미 '노아' — 설정·정적 카피 (aichat docs/69 · decisions_confirmed §O).
 *
 * 이 파일만 바꾸면 아트(영상 루프)를 끼울 수 있게 한 곳에 모았다.
 * 정적 카피는 LLM을 부르지 않는 자리(첫 인사·도크 말풍선·게스트 게이트)에만 쓴다 — S1·S9.
 */

/** FE 노브 — 'true'일 때만 렌더. 회원은 추가로 GET /helper/session의 available===true가 필요하다. */
export const HELPER_ENABLED = import.meta.env.VITE_HELPER_ENABLED === "true";

export const HELPER_NAME = "노아";
export const HELPER_ROLE = "로비 안내원";
export const HELPER_ROLE_LINE = "로비 안내원 · 캐릭터 찾기와 이용 안내";
export const HELPER_INPUT_MAX = 200; // 서버 maxInputChars와 같은 값
export const HELPER_SEND_GAP_MS = 3000; // 서버 레이트리밋(1회/3초)과 같은 값

/** 감정 키 5종 = 영상 루프 제작 단위 (docs/69 §7-1). */
export const HELPER_EMOTIONS = ["IDLE", "THINKING", "JOY", "TROUBLED", "GUIDE"];

/**
 * 아트 — 감정별 알파 팩 루프(2026-12-11 제작 세션 전달, 종원 판정 "고칠 곳은 딱히 없어 보인다").
 *
 * 형식: H.264 MP4 720×1928, 위 절반 = 색(미리 곱해짐) · 아래 절반 = 알파 → HelperLoop가 WebGL로 합성.
 * 포스터: 720×964 투명 WebP(원본 PNG를 품질 88로 변환 — 정지 대체: 감속 모션·WebGL 불가·재생 실패 시).
 * 파일 이름: `<FILE>_st.mp4` · `<FILE>_poster.webp`. IDLE 상태는 NEUTRAL 파일이다.
 *
 * 위치(종원 "적당한 위치에 둬라" → 2026-12-11 결정): **FE `public/helper/noa/`** — 앱과 같은 출처로 서빙된다.
 * R2 CDN(assets.lucid-chat.com)은 CORS 헤더가 없어(실측) WebGL 텍스처로 못 쓴다 — 거기 두면 늘 포스터로 내려간다.
 * 그래서 `assetUrl()`(상대 경로에 CDN 주소를 붙인다)을 **거치지 않는다**. FE 배포와 함께 나가므로 별도 업로드 없음.
 * `VITE_HELPER_ART_BASE`로 덮을 수 있다(예: CORS를 연 CDN 폴더 절대 URL). "off"면 아트 끔 → 실루엣 자리표시자.
 */
const ART_BASE = (import.meta.env.VITE_HELPER_ART_BASE || "/helper/noa").replace(/\/+$/, "");
const ART_FILE = { IDLE: "NEUTRAL", THINKING: "THINKING", JOY: "JOY", TROUBLED: "TROUBLED", GUIDE: "GUIDE" };
const artFor = (k) => (ART_BASE && ART_BASE !== "off"
  ? { video: `${ART_BASE}/${ART_FILE[k]}_st.mp4`, poster: `${ART_BASE}/${ART_FILE[k]}_poster.webp` }
  : null);
export const HELPER_ART = {
  IDLE: artFor("IDLE"),
  THINKING: artFor("THINKING"),
  JOY: artFor("JOY"),
  TROUBLED: artFor("TROUBLED"),
  GUIDE: artFor("GUIDE"),
};

/** 감정 전환 크로스페이드 길이 — 종원 확인 0.5초(docs/69 §7-2 개정; 초안의 200ms 대체). */
export const HELPER_CROSSFADE_MS = 500;

/** 대기·서버 미지정 시 기본 감정 */
export const DEFAULT_EMOTION = "IDLE";

// ── S1 첫 인사(정적 — LLM 미호출·횟수 차감 없음) ──
export const GREETING_LINES = [
  `안녕하세요! 저는 이 로비의 안내원 ${HELPER_NAME}예요. 어떤 이야기를 찾고 계세요?`,
  "분위기나 취향을 말해 주시면 맞는 캐릭터를 찾아 드리고, 이용 방법도 알려 드려요.",
];

/**
 * 첫 인사 칩 4개. kind "send"는 그 문장을 유저 메시지로 보낸다(1회 차감 — D-16).
 * "문의하고 싶어요"는 LLM을 거치지 않고 문의하기 탭을 바로 연다 — 초안 쓸 내용이 아직 없고
 * 차감 1회를 아낀다(목업과 다른 점, 보고서에 기록).
 */
export const GREETING_CHIPS = [
  { text: "취향 맞는 캐릭터 찾기", featured: true, kind: "send" },
  { text: "자유 대화랑 스토리 차이", kind: "send" },
  { text: "에너지가 뭐예요?", kind: "send" },
  { text: "문의하고 싶어요", kind: "support" },
];

// ── 도크 첫 방문 말풍선 ──
export const BUBBLE_SEEN_KEY = "lucid:helperBubbleSeen";
export const BUBBLE_MEMBER = {
  text: "어떤 캐릭터가 맞을지 모르겠으면 저한테 물어보세요!",
  chips: [
    { text: "취향 찾기", send: "취향에 맞는 캐릭터 찾아 줘", featured: true },
    { text: "처음이에요", send: "처음이에요" },
  ],
};
export const BUBBLE_GUEST_TEXT = "로그인하면 취향에 맞는 캐릭터를 같이 찾아 드릴게요!";

// ── S9 게스트 게이트 (GuestLoginGate 변형) ──
export const GUEST_GATE = {
  title: `${HELPER_NAME}와 이야기하려면 로그인이 필요해요`,
  message: `로그인하면 바로 이어서 ${HELPER_NAME}가 반겨 드려요. 둘러보기는 지금처럼 자유롭게 하셔도 돼요.`,
  bullets: [
    "취향을 말하면 맞는 캐릭터를 골라 드려요",
    "대화 모드·에너지 같은 이용 방법을 알려 드려요",
  ],
};

// ── 상태 카피 ──
export const COPY = {
  placeholder: `${HELPER_NAME}에게 물어보기…`,
  placeholderLocked: "내일 0시에 다시 열려요",
  placeholderDisabled: `지금은 ${HELPER_NAME}를 만날 수 없어요`,
  disclaimer: `${HELPER_NAME}는 AI예요. 결제·정책은 공식 안내와 운영팀 답변이 우선이에요.`,
  thinking: "생각하는 중…",
  slowDown: "잠깐만요, 앞의 말을 듣는 중이에요. 조금만 천천히 보내 주세요!",
  busy: "앞의 답을 아직 쓰고 있어요. 끝나면 다시 보내 주세요.",
  invalid: `${HELPER_INPUT_MAX}자 안으로 적어 주세요.`,
  unavailable: "앗, 지금 잠깐 자리를 비웠어요. 조금 뒤에 다시 불러 주세요!",
  disabled: `지금은 ${HELPER_NAME}를 만날 수 없어요. 캐릭터 대화와 문의는 그대로 이용할 수 있어요.`,
  limitTitle: "오늘은 여기까지예요. 내일 0시에 다시 이야기해요!",
  limitBody: "캐릭터와의 대화는 그대로 이용할 수 있어요. 결제·오류 문의는 운영팀 창구가 계속 열려 있어요.",
  limitSys: (limit) => `오늘 나눌 수 있는 이야기 ${limit}번을 다 썼어요`,
  handoffTitle: "운영팀 문의로 이어 드릴게요",
  handoffBody: "결제·환불·계정·오류는 운영팀이 직접 확인해요. 답이 오면 도움말 알림으로 알려 드려요.",
};

/** support_handoff category → SupportPanel 문의하기 초안(제목·유형). 본문은 서버 draft 그대로. */
export const HANDOFF_SUBJECT = {
  PAYMENT: { subject: "결제 문의", type: "INQUIRY", hint: true },
  REFUND: { subject: "환불 문의", type: "INQUIRY", hint: true },
  ACCOUNT: { subject: "계정 문의", type: "INQUIRY" },
  BUG: { subject: "오류 신고", type: "BUG" },
  REPORT: { subject: "신고", type: "INQUIRY" },
  OTHER: { subject: "문의", type: "INQUIRY" },
};

/** 셸 탭 키 → 경로 (OPEN_TAB) */
export const TAB_PATH = { home: "/", story: "/story", studio: "/studio", archive: "/archive" };
