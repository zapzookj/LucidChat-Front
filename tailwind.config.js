import plugin from "tailwindcss/plugin";
import { COLOR, TYPE, RADIUS, TAP, SHADOW, GLASS, FONT, cssVariables } from "./src/design/tokens.js";

// [공용 디자인 토큰] src/design/tokens.js 가 단일 출처다 (정본: aichat docs/71).
//   lc-*  = 공용 이름. 새 화면(로비·플레이그라운드 …)은 이것만 쓴다.
//   stage-* · st-* = 채팅 무대가 쓰는 옛 이름. 같은 객체를 가리키므로 값이 갈라질 수 없다.
const prefixed = (prefix, map) => Object.fromEntries(Object.entries(map).map(([k, v]) => [`${prefix}-${k}`, v]));

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  /**
   * [Phase 5.5-Theater-Polish · Phase I]
   *
   * 모드별 색상이 동적 클래스("from-mode-theater-from", "border-mode-theater-accent" 등)
   * 로 합성될 가능성이 있어 safelist로 보호. 기존 색상 클래스에 영향 없음.
   */
  safelist: [
    // mode-theater 그라디언트 (Doorway · Portal · Hub 배너에서 동적으로 사용)
    "from-mode-theater-from", "to-mode-theater-to", "via-mode-theater-via",
    "border-mode-theater-accent", "text-mode-theater-text",
    "shadow-mode-theater",
    // mode-story (기존 amber DNA를 토큰화)
    "from-mode-story-from", "to-mode-story-to",
    "border-mode-story-accent", "text-mode-story-text",
    // mode-sandbox (기존 cyan DNA를 토큰화)
    "from-mode-sandbox-from", "to-mode-sandbox-to",
    "border-mode-sandbox-accent", "text-mode-sandbox-text",
    // [Phase III · B-2] Intermission 스탯 바 — STAT_META의 정적 barClass/textClass 보장.
    // 정적 매핑이라 보통 추출되지만, 다른 동적 경로 진입 가능성 대비 안전망.
    "from-pink-500", "to-pink-400", "text-pink-200",
    "from-cyan-500", "to-cyan-400", "text-cyan-200",
    "from-orange-500", "to-orange-400", "text-orange-200",
    "from-indigo-500", "to-indigo-400", "text-indigo-200",
    "from-rose-500", "to-rose-400", "text-rose-200",
    // ActivityCard pillClass — bg / border 조합
    "bg-pink-500/20", "border-pink-400/30",
    "bg-cyan-500/20", "border-cyan-400/30",
    "bg-orange-500/20", "border-orange-400/30",
    "bg-indigo-500/20", "border-indigo-400/30",
    "bg-rose-500/20", "border-rose-400/30",
    // [Phase III · B-3] EndingCredits — 4종 엔딩 톤 보장
    "text-amber-300", "text-amber-200", "from-amber-500/12", "to-amber-500/5", "border-amber-400/35",
    "text-slate-300", "text-slate-200", "from-slate-500/12", "to-slate-500/5", "border-slate-400/35",
    "text-red-300",   "text-red-200",   "from-red-500/12",   "to-red-500/5",   "border-red-400/35",
    "text-indigo-300","text-indigo-200","from-indigo-500/12","to-indigo-500/5","border-indigo-400/35",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Pretendard"', '"Noto Sans KR"', 'sans-serif'],
        "lc-serif": FONT.serif.split(",").map((f) => f.trim()),
      },
      // [블록 A R2] 로비 디자인 토큰 — 정본: aichat docs/15_assets/lobby_redesign_mockup.html
      //   타입 스케일(데스크톱): 26/22/19/17/15/12.5/11 · 간격 리듬: 4 8 12 16 24 32 48 64
      //   대비 규칙: lobby-tx2는 12.5px 이상 전용, 그 미만 보조 텍스트는 lobby-tx1.
      fontSize: {
        "lb-hero":  ["36px",  { lineHeight: "1.35", fontWeight: "600" }],
        "lb-page":  ["30px",  { lineHeight: "1.35", fontWeight: "600" }],
        "lb-title": ["22px",  { lineHeight: "1.4",  fontWeight: "600" }],
        "lb-sec":   ["22px",  { lineHeight: "1.4",  fontWeight: "600" }],
        "lb-card":  ["16px",  { lineHeight: "1.5" }],
        "lb-meta":  ["13px",  { lineHeight: "1.65" }],
        "lb-badge": ["12px",  { lineHeight: "1.4" }],
        // [채팅 무대 0단계] 정본: aichat docs/70 E-1 · 목업 70_assets/chat_stage_mockup_r2.html
        //   12px 미만 금지. st-meta(12.5)는 stage-tx2를 쓸 수 있는 최소 크기다.
        //   값은 src/design/tokens.js TYPE (speech·name·narr·ui·chip·meta·title).
        ...prefixed("st", TYPE),
        ...prefixed("lc", TYPE),
      },
      // [채팅 무대 0단계] 층 순서는 숫자를 직접 쓰지 않고 이름으로 고정한다 (docs/70 E-1).
      zIndex: {
        "st-backdrop": "0",
        "st-cast": "1",
        "st-direction": "2",
        "st-scrim": "3",
        "st-dialogue": "5",
        "st-system": "6",
        "st-veil": "8",
        "st-sheet": "9",
        "st-show": "12",
      },
      borderRadius: { ...prefixed("st", RADIUS), ...prefixed("lc", RADIUS) },
      minHeight: { "st-tap": TAP, "lc-tap": TAP },
      minWidth: { "st-tap": TAP, "lc-tap": TAP },
      boxShadow: prefixed("lc", SHADOW),
      backdropBlur: { lc: GLASS.blur },
      colors: {
        lobby: {
          bg: "#141827",
          surface: "#20263b",
          surface2: "#2a3149",
          accent: "#d2c3fa",
          teal: "#9cced4",
          tx0: "#f5f3fc",
          tx1: "#b9bdd0",
          tx2: "#969db8",
          easy: "#34d399",
          normal: "#60a5fa",
          hard: "#fb923c",
          extreme: "#f87171",
        },
        // [채팅 무대 0단계] 로비 팔레트를 뿌리로 쓴다. 그림 위라 면을 줄이고 먹색 스크림을 쓴다.
        //   값은 src/design/tokens.js COLOR. stage = 옛 이름, lc = 공용 이름(유리 면·가림막 포함).
        stage: COLOR,
        lc: { ...COLOR, glass: GLASS.bg, veil: GLASS.veil },
        mode: {
          story: {
            from: "#fbbf24",     // amber-400
            to:   "#7c3aed",     // violet-600 (저녁의 책장 조명 → 보랏빛 노을)
            accent: "rgba(251,191,36,0.6)",
            text: "#fde68a",     // amber-200
          },
          sandbox: {
            from: "#22d3ee",     // cyan-400
            to:   "#1d4ed8",     // blue-700
            accent: "rgba(34,211,238,0.6)",
            text: "#a5f3fc",     // cyan-200
          },
          theater: {
            from: "#818cf8",     // indigo-400 (스포트라이트)
            via:  "#a78bfa",     // violet-400 (커튼)
            to:   "#3b0764",     // purple-950 (객석 어둠)
            accent: "rgba(167,139,250,0.55)",
            text: "#c7d2fe",     // indigo-200
          },
        },
      },
      animation: {
        'fade-in': 'fadeIn 0.5s ease-out',
        'bounce-slow': 'bounce 3s infinite',
        // [Phase I] Theater Doorway 전용 — 커튼 외곽 살짝 펄스
        'curtain-breath': 'curtainBreath 6s ease-in-out infinite',
        // [Phase I] 극장 간판 글자 흐릿한 빛
        'marquee-shimmer': 'marqueeShimmer 3.5s ease-in-out infinite',
        // [공용] 그림이 오기 전 자리 표시 — 빛이 한 번씩 지나간다
        'lc-sheen': 'lcSheen 1.6s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        lcSheen: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(100%)' },
        },
        curtainBreath: {
          '0%, 100%': { transform: 'scaleX(1)' },
          '50%': { transform: 'scaleX(1.012)' },
        },
        marqueeShimmer: {
          '0%, 100%': { textShadow: '0 0 12px rgba(199,210,254,0.35), 0 0 24px rgba(167,139,250,0.20)' },
          '50%':      { textShadow: '0 0 18px rgba(199,210,254,0.55), 0 0 36px rgba(167,139,250,0.35)' },
        },
      },
    },
  },
  plugins: [
    // 같은 토큰을 CSS 변수로도 내보낸다 — 손으로 쓴 CSS·인라인 style이 var(--lc-*)로 읽는다.
    plugin(({ addBase }) => addBase({ ":root": cssVariables() })),
  ],
}
