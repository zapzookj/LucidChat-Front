import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { useLocation, useNavigate } from "react-router-dom";
import { fetchHelperSession, reportHelperAnswer, resetHelperSession, trackHelperEvent } from "../../api/HelperApi";
import { consumeOpenHelperFlag } from "../../utils/postLogin";
import HelperDock from "./HelperDock";
import HelperLoop from "./HelperLoop";
import HelperPanel from "./HelperPanel";
import useHelperStream from "./useHelperStream";
import {
  BUBBLE_SEEN_KEY, COPY, GUEST_GATE, HELPER_ENABLED, HELPER_NAME, TAB_PATH,
} from "./helperConfig";

/**
 * 로비 도우미 '노아' 오케스트레이터 — LobbyShell에 한 번 마운트된다 (aichat docs/69 §9 FE).
 *
 * 렌더 조건: VITE_HELPER_ENABLED==='true' AND (게스트 OR GET /helper/session의 available===true).
 * 게스트는 도크·정적 말풍선만 보이고(API 호출 없음), 누르면 GuestLoginGate 변형 → 로그인 후
 * postLogin의 openHelper 액션으로 패널이 열린 채 돌아온다(S9 → S1).
 *
 * 셸 배선(props): open/onOpenChange(패널 열림 — 셸 소유, SupportPanel QnA 링크도 연다) ·
 *   overlayOpen(프로필·스토어·게이트·설정·문의 패널이 열려 있으면 도크 숨김) · startChat · openProfile ·
 *   openStore · openSupport · requireLogin · enterRoom · onAvailability(회원 세션 가용 여부 통지)
 */

const markBubbleSeen = () => { try { localStorage.setItem(BUBBLE_SEEN_KEY, "1"); } catch { /* noop */ } };
const readBubbleSeen = () => { try { return localStorage.getItem(BUBBLE_SEEN_KEY) === "1"; } catch { return true; } };

export default function HelperRoot({
  guest, activeTab, bottomBar, scrollRef, overlayOpen, open, onOpenChange, onAvailability,
  startChat, openProfile, openStore, openSupport, requireLogin, enterRoom,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const helper = useHelperStream();
  const { hydrate, send, flashNotice } = helper;
  const [available, setAvailable] = useState(false);
  const [bubbleSeen, setBubbleSeen] = useState(readBubbleSeen);
  const dockBtnRef = useRef(null);
  const refocusDock = useRef(false);

  // 패널이 한 번이라도 열리면 첫 방문 말풍선은 끝(렌더 중 상태 보정 — 이펙트 setState 회피)
  if (open && !bubbleSeen) setBubbleSeen(true);
  useEffect(() => { if (bubbleSeen) markBubbleSeen(); }, [bubbleSeen]);

  // ── 회원: 세션(가용 여부·남은 횟수·최근 30개) ──
  useEffect(() => {
    if (!HELPER_ENABLED || guest) return undefined;
    let alive = true;
    fetchHelperSession()
      .then((s) => {
        if (!alive) return;
        const ok = s?.available === true;
        setAvailable(ok);
        onAvailability?.(ok);
        const wantsOpen = consumeOpenHelperFlag(); // 로그인 복귀(S9→S1) — 불가면 조용히 버린다
        if (!ok) return;
        hydrate(s);
        trackHelperEvent("helper_dock_impression");
        if (!readBubbleSeen()) trackHelperEvent("helper_bubble_shown");
        if (wantsOpen) { onOpenChange(true); trackHelperEvent("helper_open", "helper_open_post_login"); }
      })
      .catch(() => {
        if (!alive) return;
        setAvailable(false);
        onAvailability?.(false);
      });
    return () => { alive = false; };
    // 세션은 로비 진입·로그인 상태 전환 때만 읽는다(탭 이동마다 다시 읽지 않음)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guest, hydrate]);

  // 닫힌 뒤 도크로 포커스 복귀(유저가 닫았을 때만 — 행동으로 닫힌 경우 그 목적지에 둔다)
  useEffect(() => {
    if (!open && refocusDock.current) {
      refocusDock.current = false;
      dockBtnRef.current?.focus({ preventScroll: true });
    }
  }, [open]);

  const close = useCallback(() => { refocusDock.current = true; onOpenChange(false); }, [onOpenChange]);
  const collapseIfMobile = useCallback(() => { if (bottomBar) onOpenChange(false); }, [bottomBar, onOpenChange]);

  const context = TAB_PATH[activeTab] ? activeTab : "home";
  const sendMessage = useCallback((text, intent = null) => send(text, { intent, context }), [send, context]);

  // ── 도크 ──
  const openFrom = useCallback((source) => {
    if (guest) {
      setBubbleSeen(true);
      requireLogin({
        action: { type: "openHelper", path: location.pathname },
        title: GUEST_GATE.title,
        message: GUEST_GATE.message,
        bullets: GUEST_GATE.bullets,
        hero: <HelperLoop emotion="GUIDE" variant="gate" className="h-[170px] w-full" />,
      });
      return;
    }
    onOpenChange(true);
    trackHelperEvent("helper_open", `helper_open_${source}`);
  }, [guest, location.pathname, onOpenChange, requireLogin]);

  const dismissBubble = () => { setBubbleSeen(true); if (!guest) trackHelperEvent("helper_bubble_dismissed"); };
  const bubbleChip = (chip) => {
    openFrom("bubble");
    if (guest) return;
    trackHelperEvent("helper_bubble_chip_click");
    sendMessage(chip.send || chip.text);
  };

  // ── 패널 안 행동 ──
  const handleAction = useCallback((a) => {
    const from = a.from || "actions";
    switch (a.kind) {
      case "START_CHAT":
        trackHelperEvent(from === "card" ? "helper_card_click" : "helper_action_click", from === "card" ? "helper_card_start_chat" : "helper_action_start_chat");
        startChat(a.characterId, a.name);
        break;
      case "OPEN_PROFILE":
        trackHelperEvent(from === "card" ? "helper_card_click" : "helper_action_click", from === "card" ? "helper_card_profile" : "helper_action_open_profile");
        collapseIfMobile(); // 모바일: 시트가 위 오버레이의 포커스·Esc를 가로채지 않게 접는다
        openProfile(a.characterId, { name: a.name });
        break;
      case "OPEN_STORY_CREATE":
        trackHelperEvent(from === "world" ? "helper_world_click" : "helper_action_click", "helper_action_open_story_create");
        collapseIfMobile();
        navigate("/story", { state: { createWorldId: a.worldId } });
        break;
      case "CONTINUE_STORY":
        trackHelperEvent("helper_world_click", "helper_world_continue");
        if (a.roomId) { localStorage.setItem("roomId", a.roomId); enterRoom(`/v2/chat/${a.roomId}`); }
        break;
      case "OPEN_TAB":
        trackHelperEvent("helper_action_click", "helper_action_open_tab");
        collapseIfMobile();
        navigate(TAB_PATH[a.tab] || "/");
        break;
      case "OPEN_STORE":
        trackHelperEvent("helper_action_click", "helper_action_open_store");
        collapseIfMobile();
        openStore(a.tab === "pass" ? "pass" : "energy");
        break;
      case "OPEN_SUPPORT":
        trackHelperEvent(
          from === "handoff" ? "helper_handoff_click" : "helper_action_click",
          from === "handoff" ? (a.tab === "inquiry" ? "helper_handoff_open_support" : "helper_handoff_faq") : "helper_action_open_support",
        );
        collapseIfMobile();
        openSupport({ tab: a.tab === "inquiry" ? "inquiry" : "qna", draft: a.draft || null, category: a.category || null });
        break;
      default:
        break;
    }
  }, [collapseIfMobile, enterRoom, navigate, openProfile, openStore, openSupport, startChat]);

  const pickChip = useCallback((chip) => {
    if (chip.kind === "support") {
      trackHelperEvent("helper_chip_click", "helper_greeting_support");
      collapseIfMobile();
      openSupport({ tab: "inquiry", draft: null, category: null });
      return;
    }
    trackHelperEvent("helper_chip_click", chip.kind === "send" ? "helper_greeting_chip_click" : "helper_quickreply_click");
    sendMessage(chip.text, chip.intent || null);
  }, [collapseIfMobile, openSupport, sendMessage]);

  const reset = useCallback(() => {
    trackHelperEvent("helper_reset");
    resetHelperSession().then(hydrate).catch(() => flashNotice(COPY.unavailable));
  }, [flashNotice, hydrate]);

  const report = useCallback(async (message, reason) => {
    await reportHelperAnswer({ messageId: message.id, text: message.text, reason, speaker: HELPER_NAME });
    trackHelperEvent("helper_report");
  }, []);

  if (!HELPER_ENABLED) return null;
  const memberReady = !guest && available;
  const showDock = (guest || memberReady) && !open && !overlayOpen;

  return (
    <>
      <AnimatePresence>
        {showDock && (
          <HelperDock
            key="helper-dock"
            guest={guest}
            bottomBar={bottomBar}
            showBubble={!bubbleSeen}
            onOpen={openFrom}
            onDismissBubble={dismissBubble}
            onBubbleChip={bubbleChip}
            scrollRef={scrollRef}
            buttonRef={dockBtnRef}
          />
        )}
      </AnimatePresence>
      {memberReady && (
        <HelperPanel
          open={open}
          mobile={bottomBar}
          // 위에 스토어처럼 Esc를 안 받는 오버레이가 떠 있으면 포커스가 패널에 남아 Esc가 노아를 닫는다 — 막는다
          // (2026-12-10 브라우저 실측). 오버레이가 있을 땐 패널의 닫기 버튼도 가려져 있어 다른 경로는 없다.
          onClose={() => { if (!overlayOpen) close(); }}
          helper={helper}
          onReset={reset}
          onSend={sendMessage}
          onPickChip={pickChip}
          onAction={handleAction}
          onReport={report}
          onOpenSupport={() => { collapseIfMobile(); openSupport({ tab: "qna", draft: null, category: null }); }}
          onBrowse={() => { collapseIfMobile(); navigate("/"); }}
        />
      )}
    </>
  );
}
