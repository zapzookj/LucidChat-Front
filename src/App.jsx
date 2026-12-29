import { lazy, Suspense, useEffect } from "react";
import { MotionConfig } from "framer-motion";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from "react-router-dom";
import { initPortOne } from "./utils/portone";   // [C-2.j] 결제 초기화 단일 지점
import { AuthProvider, useAuth } from "./context/AuthContext";
import LoginPage from "./pages/LoginPage";
import OAuthSuccessPage from "./pages/OAuthSuccessPage";
import VerifyCallbackPage from "./pages/VerifyCallbackPage";
import PaymentCallbackPage from "./pages/PaymentCallbackPage";   // [P0] PortOne 모바일 결제 복귀
// [Studio v1] UGC 캐릭터 생성 스튜디오
// [World Builder v1] UGC 세계관 빌더
// [블록 A R2] 플랫폼형 로비 — 셸(탭 4: 홈/스토리/스튜디오/보관함) + 탭 콘텐츠 + 첫 만남 온보딩
import LobbyShell from "./pages/lobby/LobbyShell";
import HomeTab from "./pages/lobby/HomeTab";
import StoryTab from "./pages/lobby/StoryTab";
import ArchiveTab from "./pages/lobby/ArchiveTab";
import FirstMeetPage from "./pages/lobby/FirstMeetPage";
import { savePendingAction } from "./utils/postLogin";
import { isLobby2Enabled, isPlaygroundTabEnabled } from "./pages/lobby2/flags";
import RouteErrorBoundary from "./components/RouteErrorBoundary";
import { isSimEnabled } from "./components/story-sim/flags";
import { isNovelEnabled } from "./components/novel/flags";

// [채팅 무대 1단계] 로비 밖 화면은 들어갈 때 불러온다 (aichat docs/70 M-4).
//   채팅 두 화면은 로비가 뜬 뒤 한가할 때 미리 받아 두어, 방에 들어갈 때 빈 화면이 끼지 않게 한다.
const loadChatPage = () => import("./pages/ChatPage");
const loadChatPageV2 = () => import("./pages/ChatPageV2");
const ChatPage = lazy(loadChatPage);
const ChatPageV2 = lazy(loadChatPageV2);

// [스토리 시뮬레이터] ?sim=1 일 때만 — 본편 방 ↔ 가정 방을 오갈 때 화면을 새로 띄운다(두 방의 상태가 섞이지 않게).
//   꺼져 있으면 열쇠가 없어 종전과 같다 (aichat docs/73 §H).
function ChatPageV2Route() {
  const { roomId } = useParams();
  return <ChatPageV2 key={isSimEnabled() ? roomId : undefined} />;
}
const TheaterPortalPage = lazy(() => import("./pages/TheaterPortalPage"));
const TheaterPlayPage = lazy(() => import("./pages/TheaterPlayPage"));
const TheaterIntermissionPage = lazy(() => import("./pages/TheaterIntermissionPage"));
const TheaterEndingCredits = lazy(() => import("./pages/TheaterEndingCredits"));
const TheaterArchivePage = lazy(() => import("./pages/TheaterArchivePage"));
const StudioPage = lazy(() => import("./pages/StudioPage"));
const StudioWorldPage = lazy(() => import("./pages/StudioWorldPage"));

// [이야기] 소설 한 편에 끼어드는 스토리 타임라인 — 스위치(?novel=1, 기본 꺼짐) 뒤 (aichat docs/76).
const NOVEL = isNovelEnabled();
const NovelShelf = lazy(() => import("./components/novel/NovelShelf"));
const NovelCreate = lazy(() => import("./components/novel/NovelCreate"));
const NovelMap = lazy(() => import("./components/novel/NovelMap"));
const NovelPlay = lazy(() => import("./components/novel/NovelPlay"));
/** 이야기·장면이 바뀌면 화면을 새로 띄운다 — 앞 이야기의 상태가 섞이지 않게. */
function NovelMapRoute() { const { id } = useParams(); return <NovelMap key={id} />; }
function NovelPlayRoute() { const { sid } = useParams(); return <NovelPlay key={sid} />; }

// [로비 개편 R3] 새 로비 — 스위치(?lobby=1, 기본 꺼짐) 뒤. 켰을 때만 조각을 받는다(aichat docs/71).
const LOBBY2 = isLobby2Enabled();
const LOBBY2_PLAYGROUND = LOBBY2 && isPlaygroundTabEnabled();
const LobbyShell2 = lazy(() => import("./pages/lobby2/LobbyShell2"));
const HomeTab2 = lazy(() => import("./pages/lobby2/HomeTab2"));
const StoryTab2 = lazy(() => import("./pages/lobby2/StoryTab2"));
const ArchiveTab2 = lazy(() => import("./pages/lobby2/ArchiveTab2"));
const PlaygroundTab = lazy(() => import("./pages/lobby2/PlaygroundTab"));
/** 새 로비의 탭 안쪽을 받는 동안 — 셸(상단·탭)은 그대로 두고 안쪽만 비워 둔다. */
const TabFallback = () => <div className="min-h-[60vh]" aria-hidden="true" />;

/** 화면 조각을 받는 동안 보이는 바탕 — 로비·무대와 같은 먹색이라 깜빡이지 않는다. */
const RouteFallback = () => <div className="fixed inset-0 bg-lobby-bg" aria-hidden="true" />;

const DesignReviewPage = import.meta.env.DEV ? lazy(() => import("./dev/DesignReviewPage")) : null;
const ChatDesignPreview = import.meta.env.DEV ? lazy(() => import("./dev/ChatDesignPreview")) : null;
const TtsPreview = import.meta.env.DEV ? lazy(() => import("./dev/TtsPreview")) : null;
const SecondaryDesignPreview = import.meta.env.DEV ? lazy(() => import("./dev/SecondaryDesignPreview")) : null;
const StagePreview = import.meta.env.DEV ? lazy(() => import("./dev/StagePreview")) : null;
const LobbyOverlaysPreview = import.meta.env.DEV ? lazy(() => import("./dev/LobbyOverlaysPreview")) : null;
const SimPreview = import.meta.env.DEV ? lazy(() => import("./components/story-sim/dev/SimPreview")) : null; // [스토리 시뮬레이터] 개발 전용

/**
 * 보호 라우트 — 비로그인 시 /login으로 보내되, 원래 목적지를 저장해
 * 로그인 후 딥링크 복원(postLogin.resolvePostLoginPath)이 이어받게 한다.
 */
const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return null;
  if (!user) {
    savePendingAction({ type: "route", path: location.pathname + location.search });
    return <Navigate to="/login" replace />;
  }
  return children;
};

/**
 * [블록 A] 라우팅 재구성 — 플랫폼형 로비 (docs/14 §B, A′ + 셸 임베드 2안 확정)
 *
 *  - LobbyShell = 상주 레이아웃(탭 4: 정거장/세계관/스튜디오/보관함). 모바일 하단 탭바.
 *  - /, /worlds 는 게스트 브라우징 허용(탐색 공개) — 행동 시 로그인 게이트.
 *  - /studio, /archive 는 로그인 필수지만 셸 안에서 렌더(탭바 상주 — 2안).
 *  - /first-meet = 빈손 신규 전용 '첫 만남' 온보딩.
 *  - 인게임 라우트(chat/theater)는 종전과 동일하게 보호.
 */
function App() {
  // [C-2.j · docs/19 §F] PortOne 초기화를 **앱 부트스트랩 단일 지점**으로 이관.
  //   종전에는 폐기 예정 PaymentModal 안에만 IMP.init이 있어, 그 모달을 지우는 순간
  //   결제 초기화가 코드베이스에서 소멸했다. 살아 있는 LucidStore는 init 없이
  //   request_pay만 부르고 있었다 — 즉 어느 쪽도 단독으로는 결제가 성립하지 않았다.
  //   SDK(index.html의 iamport.js)가 늦게 뜨는 경우를 위해 결제 직전에도 방어적으로 재시도한다.
  useEffect(() => { initPortOne(); }, []);

  // [채팅 무대 1단계] 배포로 조각 파일 이름이 바뀌어 못 받으면 한 번만 새로 고친다(탭당 1회).
  useEffect(() => {
    const onPreloadError = (event) => {
      try {
        if (window.sessionStorage.getItem("lc.chunk-reload")) return;
        window.sessionStorage.setItem("lc.chunk-reload", "1");
      } catch { return; }
      event.preventDefault();
      window.location.reload();
    };
    window.addEventListener("vite:preloadError", onPreloadError);
    return () => window.removeEventListener("vite:preloadError", onPreloadError);
  }, []);

  // [채팅 무대 1단계] 채팅 화면 조각 미리 받기 — 첫 화면을 그린 뒤 한가할 때.
  useEffect(() => {
    const warm = () => {
      if (navigator.connection?.saveData) return; // 데이터 절약 모드에서는 미리 받지 않는다
      loadChatPage().catch(() => {});
      loadChatPageV2().catch(() => {});
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(warm, { timeout: 4000 });
      return () => window.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(warm, 2500);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <MotionConfig reducedMotion="user"><BrowserRouter>
      <AuthProvider>
        <RouteErrorBoundary>
        <Suspense fallback={<RouteFallback />}>
        <Routes>
          {import.meta.env.DEV && <Route path="/__design" element={<Suspense fallback={null}><DesignReviewPage /></Suspense>} />}
          {import.meta.env.DEV && <Route path="/__design/chat" element={<Suspense fallback={null}><ChatDesignPreview /></Suspense>} />}
          {import.meta.env.DEV && <Route path="/__design/tts" element={<Suspense fallback={null}><TtsPreview /></Suspense>} />}
          {import.meta.env.DEV && <Route path="/__design/secondary" element={<Suspense fallback={null}><SecondaryDesignPreview /></Suspense>} />}
          {import.meta.env.DEV && <Route path="/__design/stage" element={<Suspense fallback={null}><StagePreview /></Suspense>} />}
          {import.meta.env.DEV && <Route path="/__design/overlays" element={<Suspense fallback={null}><LobbyOverlaysPreview /></Suspense>} />}
          {import.meta.env.DEV && <Route path="/__design/sim" element={<Suspense fallback={null}><SimPreview /></Suspense>} />}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/oauth2/success" element={<OAuthSuccessPage />} />
          {/* [C-1.5 / D-30] 성인인증 팝업 콜백 브리지.
              백엔드 GET|POST /api/v1/verify/callback 이 검증 후 이 라우트로 302 시킨다.
              **반드시 로그인 가드 밖 + catch-all(:*) 앞**에 둘 것 —
              라우트가 없던 탓에 팝업이 catch-all에 걸려 홈으로 튕겼고, 그래서
              AdultVerificationModal의 postMessage 수신부가 도달 불가 코드였다. */}
          <Route path="/verify/callback" element={<VerifyCallbackPage />} />
          {/* [적대적 리뷰 P0 · C-2 후속] PortOne **모바일** 결제 복귀 수신.
              모바일은 팝업이 아니라 전체 페이지 리다이렉트라 SPA가 언마운트되고
              request_pay 콜백이 실행되지 않는다 → /payments/confirm이 영영 안 불려
              '돈은 빠지고 재화 미지급'이 된다. m_redirect_url이 이 라우트를 가리킨다.
              catch-all 앞에 두어야 하고, 로그인 가드 밖에 둔다(복귀 시점의 세션 상태를
              가정하지 않는다 — confirm은 axios 인터셉터가 토큰을 붙여 처리한다). */}
          <Route path="/payment/callback" element={<PaymentCallbackPage />} />

          {/* ═══ 플랫폼형 로비 셸 — 게스트 진입 허용 ═══ */}
          <Route element={LOBBY2 ? <LobbyShell2 /> : <LobbyShell />}>
            <Route path="/" element={LOBBY2 ? <Suspense fallback={<TabFallback />}><HomeTab2 /></Suspense> : <HomeTab />} />
            {/* [R2] 세계관 탭 → '스토리' 개명 (기능형 라벨 확정) — 구 경로는 리다이렉트 */}
            <Route path="/story" element={LOBBY2 ? <Suspense fallback={<TabFallback />}><StoryTab2 /></Suspense> : <StoryTab />} />
            {/* [로비 개편 R3] 플레이그라운드 탭 자리 — 새 로비 + 탭 스위치가 둘 다 켜졌을 때만 */}
            {LOBBY2_PLAYGROUND && <Route path="/playground" element={<Suspense fallback={<TabFallback />}><PlaygroundTab /></Suspense>} />}
            <Route path="/worlds" element={<Navigate to="/story" replace />} />
            <Route
              path="/archive"
              element={
                <ProtectedRoute>
                  {LOBBY2 ? <Suspense fallback={<TabFallback />}><ArchiveTab2 /></Suspense> : <ArchiveTab />}
                </ProtectedRoute>
              }
            />
            {/* [Studio v1] UGC 스튜디오 — 셸 임베드(탭바 상주, URL 유지) */}
            <Route
              path="/studio"
              element={
                <ProtectedRoute>
                  {/* 셸(탭바)은 그대로 두고 탭 안만 기다린다 */}
                  <Suspense fallback={<div className="min-h-[60vh]" aria-hidden="true" />}><StudioPage embedded /></Suspense>
                </ProtectedRoute>
              }
            />
          </Route>

          {/* [블록 A] 빈손 신규 온보딩 — 풀스크린 (셸 밖) */}
          <Route
            path="/first-meet"
            element={
              <ProtectedRoute>
                <FirstMeetPage />
              </ProtectedRoute>
            }
          />

          {/* [이야기] 셸 밖 전체 화면 */}
          {NOVEL && <Route path="/novel" element={<ProtectedRoute><NovelShelf /></ProtectedRoute>} />}
          {NOVEL && <Route path="/novel/new" element={<ProtectedRoute><NovelCreate /></ProtectedRoute>} />}
          {NOVEL && <Route path="/novel/:id" element={<ProtectedRoute><NovelMapRoute /></ProtectedRoute>} />}
          {NOVEL && <Route path="/novel/:id/scene/:sid" element={<ProtectedRoute><NovelPlayRoute /></ProtectedRoute>} />}

          {/* [World Builder v1] UGC 세계관 빌더 — 풀스크린 위저드 (셸 밖) */}
          <Route
            path="/studio/world"
            element={
              <ProtectedRoute>
                <StudioWorldPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/theater"
            element={
              <ProtectedRoute>
                <TheaterPortalPage />
              </ProtectedRoute>
            }
          />
          {/* [Phase 5.5 UX Polish · R4] 아카이브 — 보관된 극 + 엔딩 도달한 극 */}
          <Route
            path="/theater/archive"
            element={
              <ProtectedRoute>
                <TheaterArchivePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/theater/:roomId"
            element={
              <ProtectedRoute>
                <TheaterPlayPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/theater/:roomId/intermission"
            element={
              <ProtectedRoute>
                <TheaterIntermissionPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/theater/:roomId/ending"
            element={
              <ProtectedRoute>
                <TheaterEndingCredits />
              </ProtectedRoute>
            }
          />
          <Route
            path="/chat/:roomId"
            element={
              <ProtectedRoute>
                <ChatPage />
              </ProtectedRoute>
            }
          />
          {/* [Story V2] V2 디렉터 시점 World 탐험 */}
          <Route
            path="/v2/chat/:roomId"
            element={
              <ProtectedRoute>
                <ChatPageV2Route />
              </ProtectedRoute>
            }
          />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
        </RouteErrorBoundary>
      </AuthProvider>
    </BrowserRouter></MotionConfig>
  );
}

export default App;
