import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { motion as Motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  Zap, Plus, X, LogOut, LogIn, Volume2, VolumeX,
  Home, BookOpen, Gamepad2, Palette, Archive as ArchiveIcon,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import api from "../../api/axios";
import useDeviceProfile from "../../hooks/useDeviceProfile";
import LucidStore from "../../components/LucidStore";
import HelpButton from "../../components/HelpButton";
import { savePendingAction } from "../../utils/postLogin";
import { assetUrl } from "../../utils/assetUrl";
import { getPrefGender, hasAnsweredPref, setPrefGender } from "../../utils/preference";
import useOverlayFocus from "../../components/mobile/useOverlayFocus";
import CharacterProfileView from "../../components/CharacterProfileView";
import SupportPanel from "../../components/SupportPanel";
import HelperRoot from "../../components/helper/HelperRoot";
import { HANDOFF_SUBJECT, HELPER_ENABLED } from "../../components/helper/helperConfig";
import { trackHelperEvent } from "../../api/HelperApi";
import { sfx } from "../../utils/sfx";
import { josaWaGwa } from "../../utils/josa";
import { Button, IconButton, Switch } from "../../design/ui";
import { SPRING, TRANSITION, DUR, EASE } from "../../design/motion";
import LoginGate2 from "./LoginGate2";
import { isPlaygroundTabEnabled } from "./flags";

/**
 * [로비 개편 R3] 새 로비 셸 — 디자인 정본: aichat docs/71_assets/lobby_redesign_mockup_r3.html
 *
 * 로직은 종전 셸(pages/lobby/LobbyShell.jsx)을 그대로 옮겼다 — 게스트 게이트 규칙(둘러보기는 열림, 행동할 때만 로그인 안내),
 * BGM 옵트인, 방 진입 페이드, postLogin 복원, 상점·프로필·도우미·문의 패널 배선, Outlet 컨텍스트까지 같다.
 * 바뀐 것은 겉(먹색 바탕·유리 상단·미끄러지는 탭 표시줄·에너지 알약·설정 창·로그인 안내 창)과
 * 플레이그라운드 탭 자리(스위치, 기본 꺼짐)다. 두 셸은 flags.js의 스위치로 갈린다.
 *
 * ⚠ 종전 셸을 고치면 이 파일도 같이 고친다(기본값을 바꿔 종전 셸을 걷어낼 때까지).
 */

const BASE_TABS = [
  { key: "home",    path: "/",        label: "홈",       Icon: Home,        guestOk: true },
  { key: "story",   path: "/story",   label: "스토리",   Icon: BookOpen,    guestOk: true },
  { key: "play",    path: "/playground", label: "플레이그라운드", short: "플레이", Icon: Gamepad2, guestOk: true },
  { key: "studio",  path: "/studio",  label: "스튜디오", Icon: Palette,     guestOk: false },
  { key: "archive", path: "/archive", label: "보관함",   Icon: ArchiveIcon, guestOk: false },
];
const PLAYGROUND_ON = isPlaygroundTabEnabled();
const TABS = BASE_TABS.filter((t) => t.key !== "play" || PLAYGROUND_ON);

const BGM_OPT_KEY = "lucid:lobbyBgm"; // "on"만 재생 — 기본 꺼짐(옵트인)

export default function LobbyShell2() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, refreshUser } = useAuth();
  const { isMobile } = useDeviceProfile();
  const guest = !user;
  const reduceMotion = useReducedMotion();
  const entryTimer = useRef(null);
  const fadeTimer = useRef(null);
  useEffect(() => () => { clearTimeout(entryTimer.current); clearInterval(fadeTimer.current); }, []);
  // 탭 배치는 라이브 뷰포트 폭 기준 — useDeviceProfile.width는 프로필 변경 시에만
  // 리렌더되어 1024px 경계 리사이즈를 놓친다(R1 크리틱 확정 결함). 직접 추적.
  const [vw, setVw] = useState(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => setVw(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const showTopTabs = vw >= 768;
  const showBottomBar = vw < 768;

  const [userInfo, setUserInfo] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showStore, setShowStore] = useState(false);
  const [storeInitialTab, setStoreInitialTab] = useState("energy");
  const [storeCharacters, setStoreCharacters] = useState([]);
  const [entering, setEntering] = useState(false);
  const [gate, setGate] = useState(null); // GuestLoginGate — { action, title, message } | null
  const [bgmOn, setBgmOn] = useState(() => localStorage.getItem(BGM_OPT_KEY) === "on");
  const bgmRef = useRef(null);
  // [docs/69] 프로필 오버레이(HomeTab에서 끌어올림) — 도우미 OPEN_PROFILE·도크 숨김 판정 공용
  const [profile, setProfile] = useState(null); // { characterId, name } | null
  const startingRef = useRef(false);
  // [docs/69] 로비 도우미 — 패널 열림·회원 세션 가용·도우미발 문의 패널·헤더 도움말 패널 열림
  const [helperOpen, setHelperOpen] = useState(false);
  const [helperAvailable, setHelperAvailable] = useState(false);
  const [helperSupport, setHelperSupport] = useState(null); // { tab, draft } | null
  const [helpPanelOpen, setHelpPanelOpen] = useState(false);
  const mainRef = useRef(null);

  const activeTab = useMemo(() => {
    const found = [...TABS].sort((a, b) => b.path.length - a.path.length)
      .find((t) => (t.path === "/" ? location.pathname === "/" : location.pathname.startsWith(t.path)));
    return found?.key ?? "home";
  }, [location.pathname]);

  // ── 유저 정보 (멤버만) ──
  const refreshUserInfo = useCallback(async () => {
    if (guest) return;
    try { setUserInfo((await api.get("/users/me")).data); } catch { /* 표시용 — 비차단 */ }
  }, [guest]);
  useEffect(() => { refreshUserInfo(); }, [refreshUserInfo]);

  // ── 로비 BGM — 옵트인일 때만 로드/재생 ──
  useEffect(() => {
    if (!bgmOn) {
      if (bgmRef.current) { bgmRef.current.pause(); bgmRef.current = null; }
      return;
    }
    const audio = new Audio(assetUrl("/sounds/bgm_lobby.mp3"));
    audio.loop = true;
    audio.volume = 0.25;
    bgmRef.current = audio;
    const tryPlay = () => bgmRef.current?.play().catch(() => {});
    const onInteraction = () => { tryPlay(); window.removeEventListener("click", onInteraction); window.removeEventListener("keydown", onInteraction); };
    window.addEventListener("click", onInteraction);
    window.addEventListener("keydown", onInteraction);
    tryPlay();
    return () => {
      window.removeEventListener("click", onInteraction);
      window.removeEventListener("keydown", onInteraction);
      audio.pause();
      if (bgmRef.current === audio) bgmRef.current = null;
    };
  }, [bgmOn]);

  const toggleBgm = () => {
    setBgmOn((prev) => {
      const next = !prev;
      localStorage.setItem(BGM_OPT_KEY, next ? "on" : "off");
      return next;
    });
  };

  const fadeBgmOut = useCallback(() => {
    clearInterval(fadeTimer.current);
    if (!bgmRef.current) return;
    fadeTimer.current = setInterval(() => {
      if (bgmRef.current && bgmRef.current.volume > 0.02) {
        bgmRef.current.volume = Math.max(0, bgmRef.current.volume - 0.03);
      } else {
        clearInterval(fadeTimer.current);
        bgmRef.current?.pause();
      }
    }, 50);
  }, []);

  // ── 방 진입 연출 (페이드 아웃 → 이동) ──
  const enterRoom = useCallback((path) => {
    clearTimeout(entryTimer.current);
    fadeBgmOut();
    setEntering(true);
    entryTimer.current = setTimeout(() => navigate(path), reduceMotion ? 80 : 260);
  }, [fadeBgmOut, navigate, reduceMotion]);

  // ── 게스트 행동 게이트 ──
  const requireLogin = useCallback((gateSpec) => setGate(gateSpec || { action: null }), []);

  // ── 상점 (멤버 전용 — 에너지 필 클릭으로 진입) ──
  const openStore = useCallback(async (tab = "energy") => {
    if (guest) {
      setGate({ action: { type: "route", path: location.pathname }, title: "로그인이 필요해요", message: "충전과 구독은 로그인 후 이용할 수 있어요." });
      return;
    }
    setStoreInitialTab(tab);
    setShowStore(true);
    if (storeCharacters.length === 0) {
      try { setStoreCharacters((await api.get("/lobby/characters")).data); } catch { /* 시크릿 탭만 영향 */ }
    }
  }, [guest, location.pathname, storeCharacters.length]);

  // ── 프로필 오버레이 / 대화 시작 (HomeTab에서 끌어올림 — 동작 동일) ──
  const openProfile = useCallback((characterId, opts) => {
    setProfile(characterId ? { characterId, name: opts?.name ?? null } : null);
  }, []);

  /** 결정적 순간: 대화 시작(SANDBOX 직행). 게스트는 startChat 복원 게이트. HomeTab·도우미 카드 공용. */
  const startSandboxChat = useCallback(async (characterId, name) => {
    setProfile(null);
    if (guest) {
      const j = name ? josaWaGwa(name) : null;
      requireLogin({
        action: { type: "startChat", characterId, characterName: name ?? undefined },
        title: j ? `${name}${j}의 첫 만남` : "이 캐릭터와의 첫 만남",
        message: "이 캐릭터와 대화하려면 로그인이 필요해요. 로그인하면 바로 대화가 시작돼요.",
      });
      return;
    }
    if (startingRef.current) return;
    startingRef.current = true;
    try {
      const res = await api.post("/lobby/rooms", { characterId, chatMode: "SANDBOX" });
      localStorage.setItem("roomId", res.data.roomId);
      sfx.chime?.();
      enterRoom(`/chat/${res.data.roomId}`);
    } catch (e) {
      alert(e.response?.data?.message || "입장에 실패했습니다.");
      startingRef.current = false;
    }
  }, [guest, requireLogin, enterRoom]);

  // ── 도우미 ↔ 문의 패널 (D-4 공존 + 연결) ──
  const openHelperSupport = useCallback(({ tab, draft, category }) => {
    const meta = HANDOFF_SUBJECT[category] || HANDOFF_SUBJECT.OTHER;
    setHelperSupport({
      tab,
      draft: tab === "inquiry" && draft ? { body: draft, subject: meta.subject, type: meta.type, hint: Boolean(meta.hint) } : null,
    });
  }, []);
  const askHelper = useCallback(() => {
    setHelperSupport(null);
    setHelperOpen(true);
    trackHelperEvent("helper_open", "helper_open_support_qna");
  }, []);

  const handleTab = (tab) => {
    if (activeTab === tab.key) return; // 동일 URL 히스토리 중복 push 방지
    if (guest && !tab.guestOk) {
      setGate({
        action: { type: "route", path: tab.path },
        title: tab.key === "studio" ? "스튜디오는 로그인 후 열려요" : "보관함은 로그인 후 열려요",
        message: tab.key === "studio"
          ? "나만의 캐릭터를 만들려면 로그인이 필요해요."
          : "나눈 대화와 수집한 순간들이 여기에 모여요.",
      });
      return;
    }
    navigate(tab.path);
  };

  const handleLogout = () => {
    bgmRef.current?.pause();
    setShowSettings(false);
    logout();
    navigate("/login");
  };

  const displayEnergy = userInfo?.energy ?? user?.energy ?? 0;
  const displayNickname = userInfo?.nickname ?? user?.nickname ?? "";

  const outletContext = useMemo(() => ({
    guest, user, userInfo, refreshUserInfo, refreshUser,
    requireLogin, openStore, enterRoom, isMobile, openProfile, startSandboxChat,
  }), [guest, user, userInfo, refreshUserInfo, refreshUser, requireLogin, openStore, enterRoom, isMobile, openProfile, startSandboxChat]);

  // 도크는 셸 오버레이가 열려 있으면 숨긴다(탭 지역 시트 — 스토리 생성·극장 등 — 는 z-50 이상 백드롭이 덮는다)
  const overlayOpen = Boolean(gate || showStore || showSettings || profile || helperSupport || helpPanelOpen || entering);

  return (
    <div className="relative h-full w-full select-none overflow-hidden bg-lc-ink text-lc-tx0">
      {/* 바탕 — 먹색 위로 옅은 빛 두 점. 그림 자산 없이 성립한다 */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true" style={{ background: "radial-gradient(900px 520px at 78% -8%, rgba(210,195,250,0.16), transparent 62%), radial-gradient(700px 420px at 4% 18%, rgba(156,206,212,0.07), transparent 60%), linear-gradient(180deg, #141827 0%, #0c0f1a 46%)" }} />

      {/* ═══ 입장 페이드아웃 ═══ */}
      <AnimatePresence>
        {entering && <Motion.div className="fixed inset-0 z-[100] bg-lc-ink" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduceMotion ? .08 : .26 }} />}
      </AnimatePresence>

      <div className="relative z-10 flex h-full flex-col">
        {/* ── 상단 바 — 로고 · 탭(≥768) · 에너지/도움말/설정 ── */}
        <header className="relative z-20 flex-none border-b border-lc-line bg-lc-ink/70 backdrop-blur-lc">
          <div className="relative mx-auto flex h-[60px] w-full max-w-[1264px] items-center justify-between gap-3 px-4 sm:h-[68px] sm:px-8 lg:px-10">
            <button onClick={() => navigate("/")} aria-label="홈으로" className="flex min-h-lc-tap flex-none items-center gap-2.5 rounded-lc-1 text-[13px] font-extrabold tracking-[.08em] text-lc-tx0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent sm:text-[14px]">
              <span className="relative h-6 w-[18px] flex-none rounded-t-full border-2 border-lc-accent" aria-hidden="true"><span className="absolute inset-x-[3px] bottom-0 top-[5px] rounded-t-full bg-lc-accent/30" /></span>
              LUCID CHAT
            </button>

            {showTopTabs && (
              <nav
                // 가운데 고정은 ≥1024만 — 768~1023은 일반 흐름(오른쪽 묶음과 겹치지 않게)
                className={vw >= 1024 ? "absolute left-1/2 flex -translate-x-1/2 items-center" : "flex min-w-0 items-center"}
                aria-label="주 메뉴"
              >
                {TABS.map((t) => {
                  const on = activeTab === t.key;
                  return (
                    <button
                      key={t.key}
                      onClick={() => handleTab(t)}
                      aria-current={on ? "page" : undefined}
                      className={`relative min-h-lc-tap whitespace-nowrap rounded-lc-1 px-3.5 text-[14.5px] transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-lc-accent lg:px-[18px] ${on ? "font-extrabold text-lc-tx0" : "font-semibold text-lc-tx1 hover:text-lc-tx0"}`}
                    >
                      {vw < 1024 && t.short ? t.short : t.label}
                      {on && <Motion.span layoutId="lobby-tab-ink" transition={SPRING.sheet} className="absolute inset-x-3.5 bottom-[3px] h-[3px] rounded-full bg-lc-accent lg:inset-x-[18px]" aria-hidden="true" />}
                    </button>
                  );
                })}
              </nav>
            )}

            <div className="flex min-w-0 flex-shrink items-center gap-2">
              {!guest && (
                <button
                  onClick={() => openStore("energy")}
                  aria-label={`에너지 ${displayEnergy} — 충전하기`}
                  className="flex min-h-lc-tap flex-none items-center gap-1.5 rounded-full border border-lc-line-strong bg-lc-surface/70 pl-3 pr-1.5 transition-colors duration-150 hover:bg-lc-surface2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent"
                >
                  <Zap size={15} className="text-lc-warn" fill="currentColor" aria-hidden="true" />
                  <span className="text-[14.5px] font-extrabold tabular-nums text-lc-tx0">{displayEnergy}</span>
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-lc-warn/20 text-lc-warn" aria-hidden="true"><Plus size={14} strokeWidth={2.4} /></span>
                </button>
              )}
              {!guest && (
                <HelpButton
                  onAskHelper={HELPER_ENABLED && helperAvailable ? askHelper : null}
                  onOpenChange={setHelpPanelOpen}
                />
              )}
              {!guest && (
                <button
                  onClick={() => setShowSettings(true)}
                  aria-label="설정"
                  title={displayNickname}
                  className="grid h-11 w-11 flex-none place-items-center rounded-full border border-lc-line-strong bg-lc-surface2 text-[14.5px] font-extrabold text-lc-tx0 transition-colors hover:bg-lc-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent"
                >
                  {displayNickname?.[0] ?? "·"}
                </button>
              )}
              {guest && (
                <Button onClick={() => setGate({ action: { type: "route", path: location.pathname }, title: "다시 오신 걸 환영해요", message: "로그인하면 나눈 이야기가 이어져요." })}>
                  로그인
                </Button>
              )}
              {guest && (
                <Button variant="primary" className="hidden sm:inline-flex" onClick={() => setGate({ action: { type: "route", path: location.pathname }, title: "당신의 이야기를 시작해요", message: "소셜 계정으로 간편하게 시작할 수 있어요." })}>
                  시작하기
                </Button>
              )}
            </div>
          </div>
        </header>

        {/* ── 탭 콘텐츠 — 들어올 때만 페이드 ── */}
        <main ref={mainRef} className={`custom-scrollbar flex-1 overflow-y-auto ${showBottomBar ? "pb-[calc(76px+env(safe-area-inset-bottom))]" : "pb-8"}`}>
          <Motion.div
            key={activeTab}
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: DUR.line, ease: EASE.out }}
            className="min-h-full pb-6"
          >
            <Outlet context={outletContext} />
          </Motion.div>
        </main>

        {/* ── 하단 탭바 (<768) ── */}
        {showBottomBar && (
          <nav className="fixed inset-x-0 bottom-0 z-30 flex items-stretch gap-0.5 border-t border-lc-line bg-lc-ink/90 px-2 pb-[calc(8px+env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-lc" aria-label="주 메뉴">
            {TABS.map((t) => {
              const on = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  onClick={() => handleTab(t)}
                  aria-current={on ? "page" : undefined}
                  aria-label={t.label}
                  className={`relative flex min-h-[50px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lc-1 transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-lc-accent ${on ? "text-lc-tx0" : "text-lc-tx2"}`}
                >
                  {on && <Motion.span layoutId="lobby-bottom-ink" transition={SPRING.sheet} className="absolute top-0 h-[3px] w-7 rounded-full bg-lc-accent" aria-hidden="true" />}
                  <t.Icon size={20} strokeWidth={on ? 2.2 : 1.8} className={on ? "text-lc-accent" : ""} aria-hidden="true" />
                  <span className={`max-w-full truncate text-[12px] leading-tight ${on ? "font-extrabold" : "font-semibold text-lc-tx1"}`}>{t.short || t.label}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>

      {/* ═══ 로비 도우미 '노아' — 도크(전 탭) + 패널 (docs/69, VITE_HELPER_ENABLED) ═══ */}
      <HelperRoot
        guest={guest}
        activeTab={activeTab}
        bottomBar={showBottomBar}
        scrollRef={mainRef}
        overlayOpen={overlayOpen}
        open={helperOpen}
        onOpenChange={setHelperOpen}
        onAvailability={setHelperAvailable}
        startChat={startSandboxChat}
        openProfile={openProfile}
        openStore={openStore}
        openSupport={openHelperSupport}
        requireLogin={requireLogin}
        enterRoom={enterRoom}
      />

      {/* ═══ 프로필 오버레이 → 대화 시작 (HomeTab·도우미 공용) ═══ */}
      <CharacterProfileView
        characterId={profile?.characterId ?? null}
        variant="card"
        open={Boolean(profile)}
        onClose={() => setProfile(null)}
        onStartChat={(id) => startSandboxChat(id, profile?.name ?? null)}
      />

      {/* ═══ 도우미발 문의 패널 — 초안 채운 문의하기 탭 / QnA (헤더 HelpButton과 별개 인스턴스) ═══ */}
      {!guest && (
        <SupportPanel
          open={Boolean(helperSupport)}
          onClose={() => setHelperSupport(null)}
          initialTab={helperSupport?.tab || "qna"}
          initialDraft={helperSupport?.draft || null}
          onAskHelper={HELPER_ENABLED && helperAvailable ? askHelper : null}
        />
      )}

      {/* ═══ 오버레이 ═══ */}
      <AnimatePresence>
        {gate && <LoginGate2 gate={gate} onClose={() => setGate(null)} />}
      </AnimatePresence>

      {!guest && (
        <LucidStore
          isOpen={showStore}
          onClose={() => setShowStore(false)}
          initialTab={storeInitialTab}
          userInfo={userInfo}
          characters={storeCharacters}
          onPaymentComplete={async () => {
            setShowStore(false);
            if (refreshUser) { try { await refreshUser(); } catch { /* 아래 폴백 */ } }
            refreshUserInfo();
          }}
        />
      )}

      <AnimatePresence>
        {showSettings && (
          <SettingsModal
            guest={guest}
            onClose={() => setShowSettings(false)}
            onLogout={handleLogout}
            onLogin={() => {
              // 설정발 로그인은 '현재 위치 복귀'가 의도 — 신선한 route 액션으로
              // 덮어써 이전 게이트/보호경로가 남긴 묵은 startChat·목적지 소비를 차단.
              setShowSettings(false);
              savePendingAction({ type: "route", path: location.pathname });
              navigate("/login");
            }}
            bgmOn={bgmOn}
            onToggleBgm={toggleBgm}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

// ── 설정 창 — 배경음악 옵트인 + 선호 캐릭터 + 로그아웃/로그인 (동작은 종전과 같다) ──
function SettingsModal({ guest, onClose, onLogout, onLogin, bgmOn, onToggleBgm }) {
  const panelRef = useRef(null);
  useOverlayFocus(true, panelRef, onClose);
  const [pref, setPref] = useState(() => (hasAnsweredPref() ? (getPrefGender() ?? "ALL") : null));
  const pickPref = (v) => { setPrefGender(v); setPref(v); };
  const PREFS = [
    { v: "FEMALE", label: "여성" },
    { v: "MALE",   label: "남성" },
    { v: "ALL",    label: "모두" },
  ];
  const ROW = "flex items-center justify-between gap-3 rounded-lc-1 border border-lc-line bg-lc-surface/60 px-3.5 py-2";

  return (
    <Motion.div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:px-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: TRANSITION.quick }}>
      <button type="button" tabIndex={-1} aria-label="설정 닫기" className="absolute inset-0 bg-lc-veil backdrop-blur-sm" onClick={onClose} />
      <Motion.div
        ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="lobby-settings-title" tabIndex={-1}
        className="relative z-10 max-h-[90dvh] w-full overflow-y-auto rounded-t-lc-3 border border-lc-line-strong bg-gradient-to-b from-lc-sheet-top to-lc-sheet-bottom p-5 pb-[calc(20px+env(safe-area-inset-bottom))] shadow-lc-modal outline-none sm:max-w-sm sm:rounded-lc-3 sm:p-6"
        initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 14, transition: TRANSITION.sheetClose }}
        transition={SPRING.sheet}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 id="lobby-settings-title" className="text-[20px] font-extrabold tracking-tight text-lc-tx0">설정</h3>
          <IconButton icon={X} label="닫기" tone="solid" onClick={onClose} />
        </div>

        <div className={ROW}>
          <span className="flex min-w-0 items-center gap-3 text-lc-ui text-lc-tx0">
            {bgmOn ? <Volume2 size={18} aria-hidden="true" className="flex-none text-lc-accent" /> : <VolumeX size={18} aria-hidden="true" className="flex-none text-lc-tx1" />}
            <span>로비 배경음악<small className="block text-lc-meta text-lc-tx1">기본은 꺼져 있어요</small></span>
          </span>
          <Switch checked={bgmOn} onChange={onToggleBgm} label="로비 배경음악" />
        </div>

        {!guest && (
          <div className="mt-2.5 rounded-lc-1 border border-lc-line bg-lc-surface/60 p-3.5">
            <p className="text-lc-ui text-lc-tx0">선호 캐릭터</p>
            <p className="text-lc-meta text-lc-tx1">추천 순서에 반영돼요</p>
            <div className="mt-2.5 flex gap-1.5">
              {PREFS.map(({ v, label }) => (
                <button
                  key={v}
                  onClick={() => pickPref(v)}
                  aria-pressed={pref === v}
                  className={`min-h-lc-tap flex-1 rounded-lc-1 border text-lc-ui font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent ${
                    pref === v ? "border-transparent bg-lc-accent text-lc-accent-ink" : "border-lc-line bg-transparent text-lc-tx1 hover:text-lc-tx0"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {guest
          ? <Button block icon={LogIn} className="mt-2.5 justify-start" onClick={onLogin}>로그인</Button>
          : <Button block variant="danger" icon={LogOut} className="mt-2.5 justify-start" onClick={onLogout}>로그아웃</Button>}
      </Motion.div>
    </Motion.div>
  );
}
