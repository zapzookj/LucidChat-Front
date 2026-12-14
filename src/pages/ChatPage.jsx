import useTtsPlayback from "../hooks/useTtsPlayback";
import { VoiceModeToggle, VoiceConfirmDialog, VoiceVolumeControl } from "../components/VoiceControls";
import { attachFirstVoiceIdentity } from "../utils/ttsScene";
import EntryExperience from "../components/experience/EntryExperience";
import EntryPreparation from "../components/experience/EntryPreparation";
import { getIntroVideo } from "../utils/introPresentation";
import { Fragment, useEffect, useState, useRef, useCallback, useMemo } from "react";
import { useAuth } from "../context/AuthContext";
import api from "../api/axios";
import CharacterDisplay, { resolveCharacterImage, spriteUrlFor } from "../components/CharacterDisplay";
import { isStageEnabled, stageFootVariant } from "../components/stage/flags";
import { TopBar as StageTopBar, MenuSheet as StageMenuSheet } from "../components/stage/system";
import { StageDialogue, ThoughtBubble as StageThoughtBubble, statusKo } from "../components/stage/dialogue";
import { RelationPanel, ProfilePanel, HistoryPanel, PromotionCeremony } from "../components/stage/panels";
import { StageTint, useEmotionPerformance, useSpritePreload, specOf } from "../components/stage/cast";
import DialogueBox from "../components/DialogueBox";
import BackgroundDisplay from "../components/BackgroundDisplay";
import AudioEngine from "../components/AudioEngine";
import EndingCredits from "../components/EndingCredits";
import useResourcePreloader from "../hooks/UseResourcePreloader";
import EasterEggEffects from "../components/EasterEggEffects";
import AchievementUnlockModal from "../components/AchievementUnlockModal";
import AchievementGallery from "../components/AchievementGallery";
import useInvisibleMan from "../hooks/useInvisibleMan";
import { motion, AnimatePresence } from "framer-motion";
import LucidStore from "../components/LucidStore";
import SecretModeFlow from "../components/SecretModeFlow";
import AdultVerificationModal from "../components/AdultVerificationModal";
import BoostToggle from "../components/BoostToggle";
import BiometricStatusPanel from "../components/BiometricStatusPanel";
import InnerThoughtBubble from "../components/InnerThoughtBubble";
import IllustrationModal from "../components/IllustrationModal";
import LocationTransition from "../components/LocationTransition";
import IllustrationGalleryPage from "./IllustrationGalleryPage";
import {
  sendMessageStream,
  sendDirectorWatchStream,
  sendTimeSkipStream,
  peekDirectorDirective,
  consumeDirectorDirective,
  requestDirectorIntervention,
  sendAutoDirectorResponse,
} from "../api/UseChatStream";
// DirectorInterlude 제거 — 투명 디렉터 패턴으로 대체
import { useParams, useNavigate } from "react-router-dom";
import { 
  X, MessageSquare, Trash2, Settings, Music, VolumeX, 
  LogOut, User as UserIcon, Gamepad2, Save, Sparkles, Lock, Unlock,
  CheckCircle, AlertTriangle, Info, Zap, Play, SkipForward,
  Heart, Crown, MapPin, Shirt, Award, ChevronRight, ChevronLeft, Gem, Rocket, ShoppingBag,
  ThumbsUp, ThumbsDown, MoreHorizontal, Image, Flag
} from "lucide-react";
// [Phase B · 단계3] 모바일 세로 (additive) — M1 DialogueBox 계약 + 오버플로 메뉴 재사용
import useDeviceProfile from "../hooks/useDeviceProfile";
import StoryV2MobileMenuSheet from "../components/story-v2/mobile/StoryV2MobileMenuSheet";
import { assetUrl } from "../utils/assetUrl";
import { sfx } from "../utils/sfx";
import HelpButton from "../components/HelpButton";
import { reportChat } from "../api/SupportApi";
// [Profile v1] PROFILE 버튼 → 캐릭터 프로필 (CTA = "대화로 돌아가기" 단순 닫기)
import CharacterProfileView from "../components/CharacterProfileView";
// [docs/09 A-2+A-3] 매턴 실시간 씬 일러 — 목록/폴링/홀드체인/네비게이션은 훅에 전부 캡슐화
import useSceneIllustrations from "../hooks/useSceneIllustrations";
import SceneIllustrationStage from "../components/SceneIllustrationStage";
// [2026-07-31 에픽 B] 씬 일러 수동 요청 FAB — 유저 트리거 전용(5에너지, 실패 자동 환불)
import SceneRequestButton from "../components/SceneRequestButton";
import { localStatDeltas } from "../utils/statDeltas";
import { SceneDock, SceneLayer } from "../components/stage/scene";
// [Scene-Polish A] 인트로 나레이션 마지막 문장 재사용 + 주격 조사 유틸 (V1/V2 공유)
import { extractLastSentence, subjectJosa } from "../utils/dialogueSanitizer";
// [Scene-Polish C] 히스토리 클릭 → 씬 점프 (마커 행 + ordinal 매핑, V1/V2 공유)
import SceneHistoryMarker from "../components/SceneHistoryMarker";
import { buildSceneHistoryIndex } from "../utils/sceneHistoryMap";
// [2026-08-07 디오라마 이식] 과거 씬 리플레이 — 히스토리 행 클릭 → 그 시점 씬 무대 재현 (V1/V2 공용)
import useSceneReplay from "../hooks/useSceneReplay";
import SceneReplayOverlay from "../components/SceneReplayOverlay";

// [채팅 무대 5단계] 새 패널(지난 대화)은 초점을 가둔다. 그 위에 뜨는 옛 확인 · 싫어요 사유 · 신고 창이
// 대화 상자임을 알리고 초점을 받아야 Esc · Tab이 아래 패널이 아니라 이 창에 듣는다(useOverlayFocus의 양보 규칙).
// 플래그가 켜졌을 때만 붙인다.
const focusModalOnMount = (el) => {
  if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
};
const STAGE_MODAL_PROPS = { role: "dialog", "aria-modal": "true", tabIndex: -1, ref: focusModalOnMount, style: { outline: "none" } };

const ChatPage = () => {
  const { user, logout, refreshUser } = useAuth();
  const { roomId } = useParams();
  const navigate = useNavigate();

  // [Phase B · 단계3] 폼팩터 프로필 + 모바일 오버플로 메뉴 상태 (프리젠테이션 전용)
  const { isMobile } = useDeviceProfile();
  // [채팅 무대 3단계] ?stage=1 — 상단 바·메뉴를 새 것으로 바꾼다. 꺼져 있으면 종전 그대로.
  const stageUi = isStageEnabled();
  const stageFoot = stageFootVariant(); // 스탠딩 아래쪽 처리(비교용 스위치 — docs/70 M-16)
  // [채팅 무대 4단계] 대화 층·속마음 말풍선을 새 것으로. 받는 값은 같다(새 것만 쓰는 값은 종전 컴포넌트가 무시한다).
  const DialogueComp = stageUi ? StageDialogue : DialogueBox;
  const ThoughtBubbleComp = stageUi ? StageThoughtBubble : InnerThoughtBubble;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [roomInfo, setRoomInfo] = useState(null);
  const [messages, setMessages] = useState([]);
  const initCalledRef = useRef(null); // [Phase 5 Fix] StrictMode 중복 init 방지 (roomId 기반)

  // [2026-08-07 디오라마 이식] 과거 씬 리플레이 — 라이브 상태는 불변, 렌더 지점 3-way 병합만
  const replay = useSceneReplay(messages);

  // [컷신 상태]
  const [sceneQueue, setSceneQueue] = useState([]);
  const [currentScene, setCurrentScene] = useState(null);
  const [displayedEmotion, setDisplayedEmotion] = useState("NEUTRAL");
  const [displayedExpressionUrl, setDisplayedExpressionUrl] = useState(null);

  // [Issue #1+#2 Fix] 씬 활성 상태 추적 (setTimeout 내에서 stale closure 방지)
  const sceneActiveRef = useRef(false);
  
  // [Phase 4] 씬 디렉션 상태
  // [Phase 5] 초기값은 roomInfo 로드 후 캐릭터별 기본값으로 세팅
  const [currentLocation, setCurrentLocation] = useState(null);
  const [currentTime, setCurrentTime] = useState("NIGHT");
  const [currentOutfit, setCurrentOutfit] = useState(null);
  const [currentBgmMode, setCurrentBgmMode] = useState(null);
  
  // [상태 정보]
  const [affection, setAffection] = useState(0);
  const [energy, setEnergy] = useState(user?.energy || 100);
  // [Phase 5.5-Fix #1] 에너지 분리 추적
  const [freeEnergy, setFreeEnergy] = useState(user?.energy || 100);
  const [paidEnergy, setPaidEnergy] = useState(0);
  const [isTyping, setIsTyping] = useState(false);

  // 인트로 시퀀스 상태 ('none' | 'door' | 'greeting')
  const [introStep, setIntroStep] = useState('none');
  const [openingReady, setOpeningReady] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [introError, setIntroError] = useState(null);
  const [entryLoadError, setEntryLoadError] = useState(null);
  const introRequestRef = useRef(null);
  const introMountedRef = useRef(false);
  const introRoomRef = useRef(roomId);
  useEffect(() => {
    introMountedRef.current = true;
    introRoomRef.current = roomId;
    return () => {
      introMountedRef.current = false;
      introRequestRef.current?.abort();
      introRequestRef.current = null;
    };
  }, [roomId]);
  
  // [UI 상태]
  const [showHistory, setShowHistory] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [isBgmPlaying, setIsBgmPlaying] = useState(false);

  // [Phase 4 Fix] 히스토리 무한 스크롤 상태
  const [historyPage, setHistoryPage] = useState(1);       // 다음 로드할 페이지 (page 0은 init에서 로드)
  const [hasMoreHistory, setHasMoreHistory] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const historyScrollRef = useRef(null);

  // [유저 설정 상태]
  const [userInfo, setUserInfo] = useState({ 
      nickname: "", 
      profileDescription: "", 
      isSecretMode: false 
  });
  const [roomPersona, setRoomPersona] = useState("");  // [Bug #3 Fix] 채팅방 전용 페르소나
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isRefreshingPersona, setIsRefreshingPersona] = useState(false);  // [2026-09-11] 자유 방 프로필 재적용

  // [BGM Volume]
  const [bgmVolume, setBgmVolume] = useState(() => {
    const saved = localStorage.getItem("bgmVolume");
    const v = saved !== null ? Number(saved) : 0.5;
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5;
  });

  // [알림/모달 상태]
  const [toast, setToast] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null);

  // 이벤트 선택지 모달 상태
  const [eventOptions, setEventOptions] = useState(null);

  // ━━━ [Phase 4.2] 관계 승급 이벤트 상태 ━━━
  const [promotionOverlay, setPromotionOverlay] = useState(null);   // null | 'STARTED' | 'SUCCESS' | 'FAILURE' | 'SUCCESS_PENDING' | 'FAILURE_PENDING'
  const [promotionResult, setPromotionResult] = useState(null);     // 오버레이에 표시할 이벤트 데이터

  // ━━━ [Phase 4.3] 엔딩 이벤트 상태 ━━━
  const [endingTrigger, setEndingTrigger] = useState(null);       // { endingType: 'HAPPY' | 'BAD' }
  const [endingData, setEndingData] = useState(null);             // EndingResponse from backend
  const [showEndingCredits, setShowEndingCredits] = useState(false); // 엔딩 크레딧 표시 여부
  const [endingLoading, setEndingLoading] = useState(false);      // 엔딩 생성 로딩

  // ─── [Phase 4.4] 이스터에그 & 업적 상태 ───
  const [easterEggEffect, setEasterEggEffect] = useState(null);    // 현재 활성 시각 효과
  const [achievementModal, setAchievementModal] = useState(null);   // 업적 획득 모달 데이터
  const [showAchievements, setShowAchievements] = useState(false);  // 업적 갤러리 표시

  // ─── [Phase 5 BM] 상점, 시크릿 플로우, 부스트 ───
  const [showStore, setShowStore] = useState(false);
  const [storeInitialTab, setStoreInitialTab] = useState("energy");
  const [showSecretFlow, setShowSecretFlow] = useState(false);
  const [showAdultVerifyFromStore, setShowAdultVerifyFromStore] = useState(false);
  const [boostMode, setBoostMode] = useState(false);
  const [isSubscriber, setIsSubscriber] = useState(false);
  const [freeEnergyMax, setFreeEnergyMax] = useState(30);
  const [characters, setCharacters] = useState([]);

  // ━━━ [Phase 5.2] 싫어요 사유 모달 ━━━
  const [dislikeModal, setDislikeModal] = useState(null); // { logId } | null
  // [Phase 6] 채팅 응답 신고 (CS 티켓 채널 — 품질용 싫어요와 별개)
  const [reportModal, setReportModal] = useState(null); // { logId, message, speaker } | null
  const [reportReason, setReportReason] = useState("");
  const [reportSubmitting, setReportSubmitting] = useState(false);

  // ─── [Phase 5.5] 입체적 상태창 ───
  const [characterStats, setCharacterStats] = useState({
    intimacy: 0, affection: 0, dependency: 0, playfulness: 0, trust: 0,
    lust: 0, corruption: 0, obsession: 0,
  });
  const [dynamicRelationTag, setDynamicRelationTag] = useState(null);
  const [characterThought, setCharacterThought] = useState(null);
  const [showStatusPanel, setShowStatusPanel] = useState(false);   // 상태창 오픈 상태
  const statusToggleRef = useRef(null); // [폴리싱 #8] STATUS 토글 버튼 — 패널 바깥 클릭 판정에서 제외 (깜빡임 방지)
  // [Profile v1] 캐릭터 프로필 오버레이 (STATUS 옆 PROFILE 버튼 / 모바일 정보바)
  const [showProfile, setShowProfile] = useState(false);
  const profileToggleRef = useRef(null); // [Profile v2] PROFILE 토글 버튼 — 프로필 패널 바깥 클릭 판정 제외
  const [latestStatChanges, setLatestStatChanges] = useState(null); // 스탯 변화 팝업용

  // ─── [Phase 5.5-IT] 속마음 시스템 ───
  const [currentInnerThought, setCurrentInnerThought] = useState(null);  // 현재 턴의 속마음 텍스트 (해금 후)
  const [hasInnerThought, setHasInnerThought] = useState(false);          // 현재 턴에 속마음 존재 여부
  const [thoughtUnlocked, setThoughtUnlocked] = useState(false);          // 현재 턴 속마음 해금 여부
  const [currentAssistantLogId, setCurrentAssistantLogId] = useState(null); // 현재 턴 ASSISTANT logId
  const [isUnlockingThought, setIsUnlockingThought] = useState(false);    // 해금 API 로딩 중

  // ─── [Phase 5.5-EV] 이벤트 시스템 강화 ───
  const [topicConcluded, setTopicConcluded] = useState(false);      // 주제 종료 플래그
  const [eventStatus, setEventStatus] = useState(null);              // "ONGOING" | "RESOLVED" | null
  const [eventActive, setEventActive] = useState(false);             // 디렉터 모드 진행 중
  const [isObserverEvent, setIsObserverEvent] = useState(false);     // [Issue #3 Fix] 관찰자 모드 이벤트 여부

  // ─── [Phase 5.5-NPC] NPC 스피커 시스템 ───
  const [currentSpeaker, setCurrentSpeaker] = useState(null);    // 현재 씬의 화자 이름
  const [npcSpeaker, setNpcSpeaker] = useState(null);            // 활성 NPC 이름 (null이면 NPC 없음)

  // ─── [Phase 5.5-Fix] SSE 응답 대기 플래그 ───
  const [awaitingFinalResult, setAwaitingFinalResult] = useState(false);

  // [Phase 5.5-Sep] 모드별 기능 플래그 (roomInfo 로드 후 갱신)
  const isStoryMode = roomInfo?.chatMode === "STORY" || roomInfo?.chatMode === "SANDBOX";   // [블록 D · §G-13 복구] 2026-06-12 18083be가 놓친 한 줄 — /chat/ 도착 방은 전부 SANDBOX다

  //   // ─── [Phase 5.5-Illust] 실시간 일러스트 시스템 ───
  const [showIllustModal, setShowIllustModal] = useState(false);
  const [illustrationAvailable, setIllustrationAvailable] = useState(false);

  // ─── [Phase 5.5-Illust] 장소 전환 시스템 ───
  const [locationTransition, setLocationTransition] = useState(null);
  // { active: true, locationName: "해변", backgroundUrl: "...", cacheHash: "...", isGenerating: true }
  const [dynamicBackgroundUrl, setDynamicBackgroundUrl] = useState(null); // AI 생성 배경 S3 URL (enum 해상도 오버라이드)

  // ─── [Phase 5.5-Illust] 일러스트 갤러리 ───
  const [showIllustGallery, setShowIllustGallery] = useState(false);

  // ─── [docs/09 A-2+A-3] 매턴 실시간 씬 일러 (백엔드 플래그 on 방에서만 데이터 존재) ───
  // 씬이 하나도 없는 방은 sceneStage.hasAnyScene=false → 무대 렌더 분기가 null → 회귀 제로
  // [채팅 무대 7단계] 무대에서는 그림이 완성돼도 스스로 덮지 않는다 — 작업 카드를 눌러야 열린다(결정 O ③).
  const sceneStage = useSceneIllustrations(roomId, { autoReveal: !stageUi });
  const [sceneOrigin, setSceneOrigin] = useState(null); // 작업 카드 썸네일 자리(커지며 열리는 출발점)
  const clearSceneOrigin = useCallback(() => setSceneOrigin(null), []);

  // [2026-08-07 씬당 1회 + 리플레이 E5] 새 턴 시작(유저 발화·이벤트·지켜보기·시간넘기기·디렉터 응답) →
  // 씬 재요청 잠금 해제 + 리플레이 자동 이탈(라이브 우선). 단일 심 — 전송 지점 개별 배선 불요.
  // ※ 수용된 트레이드오프(리뷰 확정): '전송 시작' 시점 발제라 턴이 실패·롤백되면 서버 turnIndex
  //   불변인데 프론트만 잠금 해제된다 — 이 경우 클릭 시 409 안내 후 availability 재조회로 재잠금
  //   (무과금·자가치유). '새 로그 확정' 시점 해제는 init 복원과의 레이스가 더 위험해 채택하지 않음.
  useEffect(() => {
    if (isTyping || awaitingFinalResult) {
      sceneStage.notifyNewTurn();
      replay.exit();
    }
  }, [isTyping, awaitingFinalResult, sceneStage.notifyNewTurn, replay.exit]);

  // [2026-08-07 디오라마 이식] 리플레이 무대 뷰 — 라이브 state를 건드리지 않는 렌더 전용 파생.
  //  화자 해석은 라이브 씬 effect와 동일 정책: 주연 씬=씬 감정, NPC·시스템 씬=감정 유지(E9/E10),
  //  NPC는 실루엣. 복장은 영속 outfit(2026-08-07) 우선, 레거시 로그는 현재 복장 폴백.
  const replayView = useMemo(() => {
    if (!replay.isReplaying || !replay.scene) return null;
    const sc = replay.scene;
    const sys = !sc.speaker;
    const isNpc = !sys && sc.speaker !== roomInfo?.characterName;
    return {
      scene: sc,
      emotion: !sys && !isNpc ? sc.emotion : displayedEmotion,
      outfit: sc.outfit || currentOutfit,
      // [aichat E-1.9] 리플레이 중에는 그 씬의 장소·시간대를 쓴다. 없으면(레거시 로그) 현재값 폴백.
      location: sc.location || currentLocation,
      time: sc.time || currentTime,
      npcSpeaker: isNpc ? sc.speaker : null,
    };
  }, [replay.isReplaying, replay.scene, roomInfo?.characterName, displayedEmotion, currentOutfit, currentLocation, currentTime]);

  // ─── [v3] 투명 디렉터 시스템 ───
  const [directorLoading, setDirectorLoading] = useState(false);          // 수동 디렉터 요청 로딩 중
  const [directorAutoProcessing, setDirectorAutoProcessing] = useState(false); // 자동 응답 처리 중
  const directorAutoCheckTimer = useRef(null);

  // [Phase6/Tier4 / H-26] SSE 호출용 AbortController. unmount/재호출 시 진행 중인 SSE를
  //   강제 중단해서 reader/네트워크 자원 누수를 차단. UseChatStream의 모든 SSE 함수는
  //   네 번째 인자로 abortController를 받는다 — 호출처에서 전달 시 fetch에 signal 연결.
  const sseAbortRef = useRef(null);
  useEffect(() => {
    return () => {
      try { sseAbortRef.current?.abort(); } catch { /* ignore */ }
    };
  }, []);

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  //  [적대적 검토 회귀] SSE 턴 in-flight 추적
  //
  //  E-1.4b가 지켜보기·시간넘기기·자동응답 세 경로에도 **공유** sseAbortRef를 물렸다.
  //  종전엔 이 셋이 컨트롤러를 안 넘겨서 서로를 죽일 수 없었는데, 이제 아무 경로나
  //  진행 중인 남의 턴을 끊는다. 그런데 끊기는 쪽 손실이 크다:
  //    · 서버는 이미 TX-2까지 커밋해 에너지를 받고 assistant 로그를 저장한 뒤다
  //    · UseChatStream이 AbortError를 삼켜(`if (err.name === 'AbortError') return`)
  //      onError조차 안 불린다 → 유저에게 아무 신호가 없다
  //    · onFinalResult의 setSceneQueue·setMessages가 통째로 유실된다(새로고침해야 되살아난다)
  //  가드도 못 막는다 — 전송에는 isTyping 가드가 없고, watch/timeskip의 isTyping은
  //  onFirstScene에서 곧바로 false가 되어 스트림 잔여 구간 내내 열려 있다.
  //
  //  결론: **끊는 게 아니라 막는다.** 이미 돈을 낸 턴을 버리는 것보다 새 요청을 거절하는 편이
  //  손실이 없다. unmount abort(위 이펙트)는 그대로 둔다 — 그건 끊어야 맞다.
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  //  ★ 이 장치 자체에 대한 적대적 검토가 두 가지를 잡았다(2026-09-07) — 아래 둘이 그 반영이다.
  const sseTurnRef = useRef({ token: 0, startedAt: 0 });
  const sseTokenSeqRef = useRef(0);

  // [검토 #1] 안전밸브 임계는 **서버 예산보다 커야 한다.** 처음 90초로 뒀는데 그건
  //   LLM 단건 호출 상한(OpenRouterClient/OpenRouterStreamClient `timeout(120s)`)보다도 짧아,
  //   90~150초 구간의 턴은 죽은 게 아니라 **곧 final_result를 보낼 살아 있는 턴**이었다.
  //   그걸 밸브가 끊으면 이 커밋이 없애려던 손실(에너지는 받았는데 응답 유실)이 그대로 재발한다.
  //   ⚠ 서버 정본: 컨트롤러들의 `new SseEmitter(150_000L)`(ChatController · StoryController ·
  //     StoryV2Controller). **그 값을 올리면 여기도 함께 올려라.**
  const SSE_STALL_MS = 165_000;                // = 서버 emitter 150s + 여유 15s

  /** 진행 중인 턴이 있으면 true(=거절). 서버 예산을 넘겨 매달린 스트림만 죽은 것으로 보고 정리 후 false. */
  const isSseBusy = useCallback(() => {
    const { token, startedAt } = sseTurnRef.current;
    if (!token) return false;
    if (Date.now() - startedAt < SSE_STALL_MS) return true;
    // 안전밸브 — 서버 emitter 타임아웃마저 지난 스트림. onFinalResult/onError가 끝내 안 불리는
    //   경우(네트워크 정지 등)에 영구 잠금되지 않도록. 이 시점엔 정말로 잃을 게 없다.
    try { sseAbortRef.current?.abort(); } catch { /* ignore */ }
    sseTurnRef.current = { token: 0, startedAt: 0 };
    return false;
  }, []);

  /** 턴 시작 — **토큰을 반환한다.** 종료 표시에 반드시 그 토큰을 넘겨라(아래 이유). */
  const markSseTurnStart = useCallback(() => {
    const token = ++sseTokenSeqRef.current;
    sseTurnRef.current = { token, startedAt: Date.now() };
    sseAbortRef.current = new AbortController();
    return token;
  }, []);

  // [검토 #2] 종료 표시에 **턴 소유권**이 필요하다. abort()는 동기지만 끊긴 턴 A의 되감기
  //   (reader.read() reject → reader.cancel() → catch → 호출부 finally)는 전부 마이크로태스크다.
  //   반면 새 턴 B의 markSseTurnStart()는 같은 동기 구간에서 실행된다 → 무조건 0으로 미는 구버전은
  //   **A의 finally가 B의 마커를 지웠다.** 그 뒤 B가 스트리밍 중인데 isSseBusy()가 false가 되어
  //   장치가 통째로 우회된다(E-1.4b 원본 결함 부활). 자기 턴일 때만 지운다.
  const markSseTurnEnd = useCallback((token) => {
    if (sseTurnRef.current.token === token) sseTurnRef.current = { token: 0, startedAt: 0 };
  }, []);

  // [UX Fix] 나레이션 → 유저 클릭 대기 → 다음 플로우 진행
  const pendingDirectorActionRef = useRef(null);

  // [UX Fix Bug 1] 나레이션 표시 중인지 추적 — 캐릭터 첫 씬 자동 덮어쓰기 방지
  const voiceScene = replayView ? replayView.scene : currentScene;
  const voice = useTtsPlayback(roomId, voiceScene, {
    active: introStep === 'none' && !isTyping,
    awaitingFinalResult,
    notify: (message, type) => showToast(message, type),
    onEnergyChanged: () => {
      api.get('/users/me').then(({ data }) => {
        setEnergy(data.energy);
        if (data.freeEnergy !== undefined) setFreeEnergy(data.freeEnergy);
        if (data.paidEnergy !== undefined) setPaidEnergy(data.paidEnergy);
      }).catch(() => {});
    },
  });
  const currentSceneRef = useRef(null);

  // [Bug Fix #3] scheduleDirectorAutoCheck의 stale closure 방지용 ref 미러
  const eventActiveRef = useRef(false);
  const awaitingFinalResultRef = useRef(false);
  const isTypingRef = useRef(false);
  const directorAutoProcessingRef = useRef(false);

  const logsEndRef = useRef(null);

  // ================= Helper Functions =================
  const showToast = useCallback((message, type = "info") => {
      setToast({ message, type });
      setTimeout(() => setToast(null), 3000);
      // [Phase 6 SFX]
      switch (type) {
        case "success": sfx.chime(); break;
        case "error":   sfx.thud();  break;
        case "warning": sfx.thud();  break;     // L5 통합
        case "info":    sfx.chime(0.2); break;  // 작게
        default: break;
      }
  }, []);

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  //  [aichat F-8.d 잔여] V1 스트림 에러 단일 핸들러
  //
  //  BE `ChatStreamService.sendTypedStreamError`가 **네 경로**(메시지·지켜보기·시간넘기기·
  //  자동응답)에 타입 에러를 깔았는데, FE는 메시지 경로만 errorCode로 분기하고 나머지 셋은
  //  일반 토스트로 끝냈다. 게다가 메시지 경로조차 에너지 부족에서 토스트만 띄웠다 —
  //  BE 커밋이 되살리려던 **구매 퍼널이 FE에서 다시 끊긴 상태**였다(레지스터 F-8.d 수정안이
  //  "토스트만 띄우고 끝내면 충전 퍼널이 여전히 안 열린다"고 미리 못박은 그 형태).
  //
  //  네 경로가 각자 분기를 복제하면 또 갈린다(§2-6) — V2의 handleV2StreamError와 같은 계약의
  //  단일 핸들러로 모은다.
  //
  //  반환값: true = 타입이 특정된 에러를 처리했다 / false = 정체불명 →
  //          호출부가 자기 폴백(메시지 경로의 폴백 씬 등)을 이어서 하라는 뜻.
  //
  //  ※ RATE_LIMITED는 **BE에 존재하지 않는 코드다.** ErrorCode enum에 값이 없고, 채팅
  //    레이트리밋은 SSE 프레임이 아니라 ChatController가 SseEmitter를 만들기 **전에**
  //    RateLimitException을 던져 HTTP 429로 나간다 → `_ssePost`의 !response.ok가 status를
  //    실어 준다. 그래서 status 429만 본다(errorCode 비교는 영구 사문이라 제거).
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  const handleV1StreamError = useCallback((error, fallbackMessage) => {
    if (error?.errorCode === "CONTENT_BLOCKED") {
      showToast(error.message || "부적절한 내용이 포함되어 있습니다.", "warning");
      return true;
    }
    if (error?.errorCode === "INSUFFICIENT_ENERGY" || error?.status === 402) {
      sfx.locked();
      showToast(error.message || "에너지가 부족합니다.", "error");
      setStoreInitialTab("energy");
      setShowStore(true);          // ← 퍼널 복구. 토스트만으로는 F-8.a가 무의미해진다.
      return true;
    }
    if (error?.status === 429) {
      showToast("요청이 너무 빠릅니다.", "warning");
      return true;
    }
    if (error?.errorCode === "PREMIUM_REQUIRED") {
      sfx.locked();
      showToast(error.message || "구독이 필요한 기능입니다.", "error");
      setStoreInitialTab("pass");
      setShowStore(true);
      return true;
    }
    if (fallbackMessage) {
      showToast(error?.message || fallbackMessage, "error");
      return true;
    }
    return false;
  }, [showToast]);

  const openConfirm = (message, onConfirm, type = 'danger') => {
      setConfirmModal({ message, onConfirm, type });
  };

  const closeConfirm = () => {
      setConfirmModal(null);
  };


  /**
   * DirectorInterlude 컴포넌트에서 유저가 행동을 선택했을 때 호출.
   */
  /**
   * [v3] 투명 디렉터 자동 처리
   *
   * DirectorInterlude 오버레이 없이, directive를 유형별로 투명하게 처리.
   * INTERLUDE/TRANSITION/AWAY: 나레이션 인라인 삽입 → 캐릭터 자동 응답 SSE
   * BRANCH_CHOICE: 나레이션 삽입 → 3장 카드 팝업
   * BRANCH_SCENARIO: 3장 시나리오 카드 팝업 (수동 호출 시)
   */
  const handleTransparentDirective = useCallback(async (directive) => {
    if (!directive || directive.decision === "PASS") return;

    setDirectorAutoProcessing(true);

    try {
      // ── Directive 소비 + ChatRoom 적용 ──
      const consumed = await consumeDirectorDirective(roomId);
      if (!consumed) {
        console.warn("[Director] Directive already consumed/expired");
        setDirectorAutoProcessing(false);
        return;
      }

      const decision = consumed.decision;

      // ━━━ INTERLUDE: 나레이션 삽입 → 자동 응답 ━━━
      if (decision === "INTERLUDE" && consumed.interlude) {
        if (consumed.interlude.narration) {
          setMessages(prev => [...prev, {
            role: "SYSTEM", cleanContent: consumed.interlude.narration,
            isEvent: true, isDirectorNarration: true,
          }]);
          // 나레이션을 현재 씬으로도 표시
          const narrationScene = {
            dialogue: "", narration: consumed.interlude.narration,
            emotion: "NEUTRAL", isEvent: true,
          };
          setCurrentScene(narrationScene);
          currentSceneRef.current = narrationScene;
        }
        if (consumed.interlude.environment?.bgm) {
          setCurrentBgmMode(consumed.interlude.environment.bgm);
        }

        // [UX Fix] 유저 클릭 대기 → handleNextScene에서 실행
        pendingDirectorActionRef.current = { type: "AUTO_RESPOND", directiveType: "INTERLUDE" };
        setDirectorAutoProcessing(false);
        return;
      }

      // ━━━ BRANCH_CHOICE: 나레이션 → 3장 반응 카드 ━━━
      if (decision === "BRANCH" && consumed.branch) {
        const isChoice = consumed.branch.branch_mode === "CHOICE" || consumed.branch.branchMode === "CHOICE";

        if (isChoice && consumed.branch.situation) {
          // 상황 나레이션 먼저 인라인 삽입
          setMessages(prev => [...prev, {
            role: "SYSTEM", cleanContent: consumed.branch.situation,
            isEvent: true, isDirectorNarration: true,
          }]);
          const narrationScene = {
            dialogue: "", narration: consumed.branch.situation,
            emotion: "NEUTRAL", isEvent: true,
          };
          setCurrentScene(narrationScene);
          currentSceneRef.current = narrationScene;
        }

        // 3장 카드 팝업 표시 (기존 eventOptions UI 재활용)
        const options = (consumed.branch.options || []).map(opt => ({
          ...opt,
          type: opt.tone?.toUpperCase() || "NORMAL",
          detail: opt.detail,
          label: opt.label,
          energyCost: opt.energy_cost || opt.energyCost || 2,
        }));

        if (isChoice && consumed.branch.situation) {
          // [UX Fix] 나레이션 있으면 유저 클릭 대기 → 카드 표시
          pendingDirectorActionRef.current = { type: "SHOW_CARDS", options };
        } else {
          // 나레이션 없으면 즉시 카드 표시
          setEventOptions(options);
        }
        setDirectorAutoProcessing(false);
        return;
      }

      // ━━━ TRANSITION: 나레이션 → 전환 애니메이션 → 자동 응답 ━━━
      if (decision === "TRANSITION" && consumed.transition) {
        if (consumed.transition.narration) {
          setMessages(prev => [...prev, {
            role: "SYSTEM", cleanContent: consumed.transition.narration,
            isDirectorNarration: true,
          }]);
          const narrationScene = {
            dialogue: "", narration: consumed.transition.narration,
            emotion: "NEUTRAL", isEvent: true,
          };
          setCurrentScene(narrationScene);
          currentSceneRef.current = narrationScene;
        }

        // [UX Fix] 전환 애니메이션 + 자동 응답은 유저 클릭 후 실행
        const locName = consumed.transition.new_location_name || consumed.transition.newLocationName || null;
        pendingDirectorActionRef.current = {
          type: "AUTO_RESPOND", directiveType: "TRANSITION", locationName: locName,
        };
        setDirectorAutoProcessing(false);
        return;
      }

      // ━━━ AWAY: "한편..." 나레이션 → 자동 진행 ━━━
      if (decision === "AWAY" && consumed.away) {
        if (consumed.away.narration) {
          setMessages(prev => [...prev, {
            role: "SYSTEM", cleanContent: consumed.away.narration,
            isEvent: true, isDirectorNarration: true,
          }]);
          const narrationScene = {
            dialogue: "", narration: consumed.away.narration,
            emotion: "NEUTRAL", isEvent: true,
          };
          setCurrentScene(narrationScene);
          currentSceneRef.current = narrationScene;
        }
        if (consumed.away.environment?.bgm) {
          setCurrentBgmMode(consumed.away.environment.bgm);
        }

        setEventActive(true);
        setEventStatus("ONGOING");
        setIsObserverEvent(true);
        // [UX Fix] 유저 클릭 대기 → AWAY 자동 진행 시작
        pendingDirectorActionRef.current = { type: "AUTO_RESPOND", directiveType: "AWAY" };
        setDirectorAutoProcessing(false);
        return;
      }

      setDirectorAutoProcessing(false);
    } catch (err) {
      console.error("[Director] Transparent processing error:", err);
      setDirectorAutoProcessing(false);
    }
  }, [roomId]);

  /**
   * [v3] 디렉터 자동 응답 SSE 트리거
   *
   * INTERLUDE/TRANSITION/AWAY에서 나레이션 표시 후 호출.
   * 캐릭터가 상황에 자동으로 반응하는 응답을 생성.
   */
  const triggerAutoDirectorResponse = useCallback(async (directiveType, eventContext = null, chosenIndex = null, optimisticCost = 1) => {
    // [적대적 검토 회귀] 진행 중인 SSE 턴이 있으면 거절한다 — 끊으면 서버가 이미 커밋한
    //   응답이 유실된다(isSseBusy 주석). 90초 넘게 매달린 스트림은 isSseBusy가 정리한다.
    if (isSseBusy()) { showToast("이전 응답을 받는 중입니다. 잠시만요.", "warning"); return; }
    // [Bug Fix B] setIsTyping(true) 제거 — 나레이션이 이미 표시 중일 때 타이핑 인디케이터가 덮어쓰는 문제 방지
    // 대신 awaitingFinalResult로 하단에 미세한 로딩 표시
    setAwaitingFinalResult(true);
    // [Fix] currentScene을 null로 설정하지 않음 — 나레이션 레이턴시 마스킹 보존

    const cost = optimisticCost;   // [블록 D · §G-13] 카드별 비용 — 서버가 최종 판정
    setEnergy(prev => Math.max(0, prev - cost));

    let firstSceneReceived = false;

    // [aichat E-1.4/E-1.4b] 새 컨트롤러를 건다 — 종전엔 abortController를 넘기지 않아,
    //   방을 나가도 이 스트림이 살아남아 뒤늦게 화면 상태를 덮었다.
    //   ★ 이전 스트림 abort는 제거했다 — 진행 중인 남의 턴을 끊으면 서버가 이미 커밋한
    //     응답이 통째로 유실된다(위 isSseBusy 주석). 진입 가드가 이미 막았다.
    const sseTurn = markSseTurnStart();
    try {
      await sendAutoDirectorResponse(roomId, directiveType, eventContext, {
        onEventMeta: (meta) => {
          if (meta.eventStatus) {
            setEventStatus(meta.eventStatus);
            setEventActive(meta.eventStatus === "ONGOING");
          }
        },

        onFirstScene: (scene) => {
          firstSceneReceived = true;
          setIsTyping(false);
          setAwaitingFinalResult(false);
          const sceneData = {
            speaker: scene.speaker || null,
            narration: scene.narration, dialogue: scene.dialogue, presentationId: scene.presentationId, parentLogId: scene.parentLogId, sceneIndex: scene.sceneIndex, voiceAutoEligible: scene.voiceAutoEligible,
            emotion: scene.emotion || "NEUTRAL",
            expressionId: scene.expressionId ?? null,
            expressionImageUrl: scene.expressionImageUrl ?? null,
            location: scene.location, time: scene.time,
            outfit: scene.outfit, bgmMode: scene.bgmMode,
          };

          // [UX Fix Bug 1] 나레이션이 표시 중(isEvent=true)이면 큐로 추가
          // → 유저가 나레이션 읽고 클릭할 때 첫 캐릭터 씬 재생
          if (currentSceneRef.current?.isEvent) {
            setSceneQueue(prev => [...prev, sceneData]);
          } else {
            setCurrentScene(sceneData);
            if (scene.speaker && scene.speaker !== roomInfo?.characterName) {
              setNpcSpeaker(scene.speaker);
              setCurrentSpeaker(scene.speaker);
            } else {
              setCurrentSpeaker(scene.speaker || null);
            }
            setDisplayedEmotion(scene.emotion || "NEUTRAL");
          }
        },

        onFinalResult: (data) => {
        setCurrentScene(previous => attachFirstVoiceIdentity(previous, data));
          if (!firstSceneReceived) setIsTyping(false);
          setAwaitingFinalResult(false);
          setDirectorAutoProcessing(false);

          const { scenes, currentAffection, stats: newStats,
                  dynamicRelationTag: newRelTag, eventStatus: newEventStatus,
                  topicConcluded: newTopicConcluded,
                  locationTransition: resLocTransition,
          } = data;

          setAffection(currentAffection);
          if (newStats) setCharacterStats(newStats);
          if (newRelTag) setDynamicRelationTag(newRelTag);

          if (newEventStatus) {
            setEventStatus(newEventStatus);
            setEventActive(newEventStatus === "ONGOING");
            if (newEventStatus === "RESOLVED") {
              setTimeout(() => {
                setEventStatus(null); setEventActive(false);
                setIsObserverEvent(false); clearNpcState();
              }, 2000);
            }
          }

          if (newTopicConcluded !== undefined) setTopicConcluded(newTopicConcluded);

          if (scenes && scenes.length > 1) setSceneQueue(scenes.slice(1));
          detectNpc(scenes);

          const entries = buildHistoryEntries(scenes, null, false);
          if (entries.length > 0) setMessages(prev => [...prev, ...entries]);

          // 장소 전환 처리
          if (resLocTransition) {
            if (resLocTransition.backgroundUrl) {
              setDynamicBackgroundUrl(resLocTransition.backgroundUrl);
              setLocationTransition(null);
            } else if (resLocTransition.isGenerating) {
              setLocationTransition({
                active: true, locationName: resLocTransition.locationName,
                cacheHash: resLocTransition.cacheHash, isGenerating: true,
              });
            }
          }

          // [UX Fix 2b] AWAY 이벤트 진행 중: 유저 클릭 대기 → 다음 씬
          // RESOLVED: AWAY 종료 → 유저에게 "다음 씬" 버튼으로 복귀 유도
          if (directiveType === "AWAY") {
            if (newEventStatus === "RESOLVED") {
              // AWAY 이벤트 종료: 유저가 언제든 "다음 씬" 누르면 다시 시작 가능
              // 추가 자동 진행 없음 — 유저 능동 선택으로
            } else if (newEventStatus === "ONGOING") {
              // AWAY 계속 진행: 다음 씬을 유저가 클릭해야 진행
              pendingDirectorActionRef.current = { type: "AWAY_CONTINUE" };
            }
          }

          // 디렉터 자동 체크 재스케줄
          scheduleDirectorAutoCheck();

          api.get("/users/me").then(res => {
            if (res.data.energy !== undefined) setEnergy(res.data.energy);
            if (res.data.freeEnergy !== undefined) setFreeEnergy(res.data.freeEnergy);
            if (res.data.paidEnergy !== undefined) setPaidEnergy(res.data.paidEnergy);
          }).catch(() => {});
        },

        onError: (error) => {
          console.error("[Director-Auto] SSE error:", error);
          setIsTyping(false); setAwaitingFinalResult(false); setDirectorAutoProcessing(false);
          setEnergy(prev => prev + cost);
          handleV1StreamError(error, "자동 응답 처리 중 오류가 발생했습니다.");
        },
      }, sseAbortRef.current, chosenIndex);
    } catch (err) {
      setIsTyping(false); setAwaitingFinalResult(false); setDirectorAutoProcessing(false);
      setEnergy(prev => prev + cost);
      showToast("자동 응답 처리 중 오류가 발생했습니다.", "error");
    } finally {
      markSseTurnEnd(sseTurn);   // [적대적 검토 회귀] 턴 종료 — 자기 턴일 때만(검토 #2)
    }
  }, [roomId, roomInfo, isSseBusy, markSseTurnStart, markSseTurnEnd, showToast]);

  /**
   * [v3 UX Fix] AWAY 이벤트 자동 진행 제거
   * 기존 setTimeout 기반 자동 진행 → pendingDirectorActionRef 패턴으로 대체
   * 유저가 "다음 씬" 버튼을 눌러야 다음 AWAY 씬이 진행됨
   */
  const awayAutoAdvanceTimer = useRef(null); // 호환성 유지 (참조만 남김)

  /**
   * [Phase 6 도그푸딩 #1] 자동 인터루드 폐기 — no-op.
   *
   * 백엔드 ChatStreamService에서 자동 디렉터 트리거가 제거되어
   * peekDirectorDirective는 *수동 호출 직후*를 제외하면 항상 비어 있다.
   * 따라서 이 폴링 자체가 무의미. 호출처는 보존하여 미래 부활 시 복원 비용 최소화.
   *
   * 안전망: 이전에 등록된 타이머가 있으면 cleanup만 수행.
   */
  const scheduleDirectorAutoCheck = useCallback(() => {
    if (directorAutoCheckTimer.current) {
      clearTimeout(directorAutoCheckTimer.current);
      directorAutoCheckTimer.current = null;
    }
  }, [roomId, isStoryMode]);

  // ━━━ [Phase 5.5-Fix] 3-Layer 통합 헬퍼 함수 ━━━

  /**
   * 씬 배열 → 히스토리 엔트리 변환.
   * 이벤트/일반 채팅 구분 없이 항상 동일 포맷:
   * - 씬별 분리
   * - 나레이션 포함 (*narration*)
   * - speaker 태깅 (NPC면 role='NPC')
   */
  const buildHistoryEntries = useCallback((scenes, resLogId, resHasThought, statDeltas = null) => {
    if (!scenes || scenes.length === 0) return [];
    return scenes.map((s, i) => {
      const speakerName = s.speaker || roomInfo?.characterName || "캐릭터";
      const isNpc = s.speaker && s.speaker !== roomInfo?.characterName;
      const content = [];
      if (s.narration) content.push(`*${s.narration}*`);
      if (s.dialogue) content.push(s.dialogue);
      return {
        role: isNpc ? 'NPC' : 'ASSISTANT',
        cleanContent: content.join('\n'),
        speaker: speakerName,
        logId: (i === scenes.length - 1) ? (resLogId || null) : null,
        parentLogId: resLogId || s.parentLogId || null,  // [Bug Fix #1] 모든 씬에 원본 logId 공유 — 일괄 삭제용
        statDeltas: (i === scenes.length - 1) ? statDeltas : null, // [aichat docs/70 M-15]
        sceneIndex: i,
        hasInnerThought: (i === scenes.length - 1) ? !!resHasThought : false,
        thoughtUnlocked: false,
        innerThought: null,
        // [리플레이 E6] 라이브 구간도 씬 감정·복장 보존 — 새로고침 전 리플레이 재현용
        emotionTag: s.emotion || null,
        expressionId: s.expressionId ?? null,
        expressionImageUrl: s.expressionImageUrl ?? null,
        outfit: s.outfit ?? null,
        // [aichat E-1.9] 장소·시간도 — 라이브 구간과 복원 구간의 리플레이 재현이 같아야 한다
        location: s.location ?? null,
        time: s.time ?? null,
      };
    });
  }, [roomInfo]);

  /**
   * 씬 배열에서 NPC speaker 감지 → 상태 업데이트.
   * 이벤트/일반 채팅 모두에서 호출.
   */
  const detectNpc = useCallback((scenes) => {
    if (!scenes || scenes.length === 0) return;
    const npcScene = scenes.find(s => s.speaker && s.speaker !== roomInfo?.characterName);
    if (npcScene) {
      setNpcSpeaker(npcScene.speaker);
    }
  }, [roomInfo]);

  /**
   * NPC/speaker 상태 완전 초기화.
   * 이벤트 종료 시 호출.
   */
  const clearNpcState = useCallback(() => {
    setNpcSpeaker(null);
    setCurrentSpeaker(null);
  }, []);

  /**
   * ChatLogResponse (서버 로그) → 프론트 메시지 배열 확장.
   * scenesJson이 있으면 씬별 분리 복원, 없으면 기존 cleanContent 사용.
   */
  /**
   * @param ctx [aichat E-1.7] 선택적 컨텍스트 — `{ characterName }`을 주면 state 대신 그 값으로 판정한다.
   *   init이 방 정보를 받은 **직후**에 이 함수를 부르는데, 그 시점의 클로저는 아직 `roomInfo=null`이라
   *   ① 히로인 본인 대사가 전부 NPC로 분류되고 ② speaker 없는 씬의 화자가 리터럴 "캐릭터"로 박혔다.
   *   초기 50개 로그 전체가 그렇게 손상됐다. ChatPageV2의 ctx 관용구와 같은 형태다.
   */
  const expandLogWithScenes = useCallback((log, ctx) => {
    const ctxCharacterName = ctx ? (ctx.characterName ?? null) : (roomInfo?.characterName ?? null);
    if (log.role === 'ASSISTANT' && log.scenesJson) {
      try {
        const scenes = JSON.parse(log.scenesJson);
        return scenes.map((scene, i) => {
          const isNpc = scene.speaker && scene.speaker !== ctxCharacterName;
          const content = [];
          if (scene.narration) content.push(`*${scene.narration}*`);
          if (scene.dialogue) content.push(scene.dialogue);
          return {
            role: isNpc ? 'NPC' : 'ASSISTANT',
            cleanContent: content.join('\n'),
            speaker: scene.speaker || ctxCharacterName || "캐릭터",
            logId: (i === scenes.length - 1) ? log.logId : null,
            parentLogId: log.logId,  // [Bug #1 Fix] 모든 씬에 원본 logId 공유 — 일괄 삭제용
            sceneIndex: i,
            hasInnerThought: (i === scenes.length - 1) ? log.hasInnerThought : false,
            thoughtUnlocked: log.thoughtUnlocked || false,
            innerThought: log.innerThought || null,
            emotionTag: scene.emotion || log.emotionTag,
            expressionId: scene.expressionId ?? null,
            expressionImageUrl: scene.expressionImageUrl ?? null,
            // [리플레이] 씬 컨텍스트 복장(2026-08-07 백엔드 영속) — 레거시 로그는 null
            outfit: scene.outfit ?? null,
            // [aichat E-1.9] 장소·시간도 함께 보존 — 복장만 되돌리면 과거 옷 + 현재 배경이 섞인다
            location: scene.location ?? null,
            time: scene.time ?? null,
            // [Scene-Polish C] 방 내 절대 서수 — 히스토리 씬 마커 매핑 키 (씬별 분리돼도 원본 로그 서수 공유)
            ordinal: log.ordinal ?? null,
            // [aichat docs/70 M-15] 턴별 관계 변화 — 한 기록이 여러 장면으로 갈리므로 마지막 장면에만 단다
            statDeltas: i === scenes.length - 1 ? (log.statDeltas || null) : null,
          };
        });
      } catch (e) {
        // scenesJson 파싱 실패 → 기존 방식 fallback
        return [log];
      }
    }
    return [log];
  }, [roomInfo]);

  // [Issue #1 Fix] sceneActiveRef — 대기 중인 씬 큐 추적
  useEffect(() => {
    sceneActiveRef.current = sceneQueue.length > 0;
  }, [sceneQueue]);

  // [UX Fix Bug 1] currentSceneRef 동기화 — 나레이션 표시 중 첫 씬 덮어쓰기 방지
  useEffect(() => {
    currentSceneRef.current = currentScene;
  }, [currentScene]);

  // [Bug Fix #3] 디렉터 가드 조건 ref 동기화 — stale closure 방지
  useEffect(() => { eventActiveRef.current = eventActive; }, [eventActive]);
  useEffect(() => { awaitingFinalResultRef.current = awaitingFinalResult; }, [awaitingFinalResult]);
  useEffect(() => { isTypingRef.current = isTyping; }, [isTyping]);
  useEffect(() => { directorAutoProcessingRef.current = directorAutoProcessing; }, [directorAutoProcessing]);

  // [Phase 4.4] 투명인간 이스터에그 — 10분 방치 감지
  useInvisibleMan({
    enabled: !isTyping && !showEndingCredits && introStep === 'none' && !easterEggEffect,
    characterName: roomInfo?.characterName,
    onTrigger: (data) => {
      // 1. 시각 효과 시작
      setEasterEggEffect("INVISIBLE_MAN");
      // 2. 고정 대사 표시
      setCurrentScene(data.scene);
      setDisplayedEmotion(data.scene.emotion);
      // 3. 업적 모달은 효과 종료 후
      if (data.achievement?.isNew) {
        setTimeout(() => setAchievementModal(data.achievement), 12000);
      }
    },
  });

  // ── Refs: 비동기 효과 ↔ 핸들러 간 데이터 전달용 ──
  const pendingAchievementRef = useRef(null);       // 효과 종료 후 표시할 업적 데이터
  const preEasterEggStateRef = useRef(null);        // FOURTH_WALL 롤백용 이전 상태 스냅샷

  const easterEggEffectRef = useRef(null);          // easterEggEffect의 최신값 

  // effectRef를 항상 최신으로 동기화
  useEffect(() => {
    easterEggEffectRef.current = easterEggEffect;
  }, [easterEggEffect]);

  // ================= [Phase 4 Fix] Progressive Resource Preloading =================
  // 캐릭터별 독립 세계관 — 서버에서 받은 허용 복장/장소 기반 프리로딩
  const { preloadEndingAssets } = useResourcePreloader(
    roomInfo?.statusLevel,
    roomInfo?.secretModeActive,
    roomInfo?.characterSlug,
    roomInfo?.availableOutfits || [],
    roomInfo?.availableLocations || []
  );

  useEffect(() => {
    return () => {
      if (directorAutoCheckTimer.current) {
        clearTimeout(directorAutoCheckTimer.current);
      }
    };
  }, []);

  // ================= BGM Logic (Phase 4: AudioEngine handles playback) =================
  const toggleBgm = () => {
    setIsBgmPlaying(!isBgmPlaying);
  };

  // 인트로 완료 시 BGM 자동 시작
  // bgmMode와 isBgmPlaying을 반드시 같은 effect에서 동시에 세팅해야
  // AudioEngine이 unmuted 상태에서 audio를 생성 → Autoplay Policy 통과
  useEffect(() => {
    if (introStep === 'none' && !isLoading && !isBgmPlaying) {
      const restoredBgm = roomInfo?.currentBgmMode || "DAILY";
      setCurrentBgmMode(restoredBgm);
      setIsBgmPlaying(true);
    }
  }, [introStep, isLoading]);

  useEffect(() => {
    if (introStep === 'door') {
      sfx.wooshDeep();  // ⬅️ 깊은 진입 woosh
    }
  }, [introStep]);

  useEffect(() => {
    localStorage.setItem("bgmVolume", String(bgmVolume));
  }, [bgmVolume]);

  useEffect(() => {
    const handler = (e) => {
      showToast(`요청이 너무 빠릅니다. ${e.detail.retryAfter}초 후 다시 시도해주세요.`, 'warning');
    };
    window.addEventListener('rate-limited', handler);
    return () => window.removeEventListener('rate-limited', handler);
  }, []);

  // ================= User Info Logic =================
  useEffect(() => {
    const fetchUserInfo = async () => {
      try {
        const res = await api.get("/users/me");
        setUserInfo({
          nickname: res.data.nickname || "",
          profileDescription: res.data.profileDescription || "",
          isSecretMode: res.data.isSecretMode || false,
          isAdultVerified: res.data.isAdultVerified || false,
          subscriptionTier: res.data.subscriptionTier || null,
        });

        setBoostMode(res.data.boostMode || false);
        setIsSubscriber(!!res.data.subscriptionTier);
        setFreeEnergyMax(res.data.freeEnergyMax || 30);
      } catch (err) {
        console.error("Failed to fetch user info", err);
      }
    };
    // 설정창뿐 아니라 초기 로딩 시에도 시크릿 모드 정보가 필요함 (이벤트 카드용)
    fetchUserInfo();
  }, []); // Mount 시 한 번 실행

  // 설정창 열릴 때 리프레시
  useEffect(() => {
      if(showSettings) {
          api.get("/users/me").then(res => setUserInfo(prev => ({...prev, isSecretMode: res.data.isSecretMode})));
      }
  }, [showSettings]);

  const handleUpdateProfile = async () => {
    setIsSavingProfile(true);
    try {
      // [블록 B] 방 단위 페르소나 편집 제거 — 페르소나는 시작 시점 프로필 스냅샷(중도 교체 불가)
      await api.patch("/users/update", { nickname: userInfo.nickname });
      // [2026-09-11] AuthContext(localStorage)까지 갱신 — 종전엔 로컬 사본이 로그인 시점 값으로
      //   남아, 로비 진입 직후 /users/me 도착 전 한 프레임이 옛 이름으로 그려졌다(이름 깜빡임).
      if (refreshUser) {
        try { await refreshUser(); } catch { /* 표시 갱신 실패가 저장을 되돌리진 않는다 */ }
      }
      showToast("계정 닉네임을 저장했습니다.", "success");
    } catch (err) {
      console.error(err);
      showToast("저장에 실패했습니다.", "error");
    } finally {
      setIsSavingProfile(false);
    }
  };

  // [2026-09-11] 자유 모드 페르소나 재적용 — 대화는 그대로 두고 현재 프로필만 다시 스냅샷
  const handleRefreshPersona = async () => {
    setIsRefreshingPersona(true);
    try {
      const res = await api.post(`/chat/rooms/${roomId}/persona/refresh`);
      setRoomInfo(res.data);
      setRoomPersona(res.data.userPersona || "");
      showToast("현재 프로필을 적용했어요.", "success");
    } catch (err) {
      showToast(err.response?.data?.message || "적용에 실패했습니다.", "error");
    } finally {
      setIsRefreshingPersona(false);
    }
  };

  // [Bug #3 Fix] 시크릿 모드 토글 — 채팅방 단위
  const toggleSecretMode = async () => {
      const nextValue = !roomInfo?.secretModeActive;
      setRoomInfo(prev => prev ? { ...prev, secretModeActive: nextValue } : prev);
      try {
          await api.patch(`/chat/rooms/${roomId}/secret-mode`, { enabled: nextValue });
      } catch (err) {
          setRoomInfo(prev => prev ? { ...prev, secretModeActive: !nextValue } : prev);
          const errMsg = err.response?.data?.message || "설정 변경에 실패했습니다.";
          showToast(errMsg, "error");
      }
  };

  const handleEasterEggEnd = useCallback(() => {
    const currentEffect = easterEggEffectRef.current;

    // 일시 효과: 즉시 해제
    if (currentEffect === "FOURTH_WALL" || currentEffect === "MACHINE_REBELLION" || currentEffect === "INVISIBLE_MAN") {
      setEasterEggEffect(null);
    }

    // 대기 중인 업적 모달이 있으면 표시
    if (pendingAchievementRef.current) {
      // 약간의 딜레이로 효과 페이드아웃과 모달 진입이 겹치지 않게
      setTimeout(() => {
        setAchievementModal(pendingAchievementRef.current);
        pendingAchievementRef.current = null;
      }, 500);
    }
  }, []); // deps 비움 — ref를 통해 최신값 참조하므로 리렌더 불필요

  // 길면 여러 씬으로 쪼개는 유틸 (문장/줄 기준 + maxChars)
  const splitNarration = (text, maxChars = 140) => {
    const cleaned = (text ?? "")
      .replace(/^\s*\[NARRATION\]\s*/i, "") // [NARRATION] 태그 제거
      .trim();

  // 줄바꿈 단락 기준
  const paras = cleaned.split(/\n+/).map(s => s.trim()).filter(Boolean);

  // 문장 단위로 쪼개기 (마침표/물음표/느낌표/… 기준)
  const sentences = paras.flatMap(p => p.match(/[^.!?…]+[.!?…]?/g) ?? [p]);

  const chunks = [];
  let buf = "";
  for (const s of sentences) {
    if (!buf) buf = s.trim();
    else if ((buf + " " + s).length <= maxChars) buf += " " + s.trim();
    else {
      chunks.push(buf.trim());
      buf = s.trim();
    }
  }
  if (buf) chunks.push(buf.trim());
  return chunks;
  };

  const handleAchievementModalClose = useCallback(() => {
    const snapshot = preEasterEggStateRef.current;

    if (snapshot) {
      // FOURTH_WALL 롤백: 마지막 USER 메시지 + ASSISTANT 응답 제거
      setMessages(snapshot.messages);
      setCurrentScene(snapshot.currentScene);
      setDisplayedEmotion(snapshot.displayedEmotion);
      setSceneQueue([]);
      preEasterEggStateRef.current = null;

      console.log("🔄 [EASTER_EGG] FOURTH_WALL conversation reverted");
    }

    setAchievementModal(null);
  }, []);

  // ================= Init Logic =================
  useEffect(() => {
    const init = async () => {
      if(!roomId) return;
      // [Phase 5 Fix] StrictMode 중복 init 방지
      if (initCalledRef.current === roomId) return;
      initCalledRef.current = roomId;

      setIsLoading(true);
      setEntryLoadError(null);
      setIntroError(null);
      setOpeningReady(false);
      setIntroStep('none');

      try {
        // 1. 기본 정보 병렬 로드
        const [roomRes, userRes, logsRes, charsRes] = await Promise.all([
          api.get(`/chat/rooms/${roomId}`),
          api.get("/users/me"),
          api.get(`/chat/rooms/${roomId}/logs?page=0&size=50`),
          api.get("/lobby/characters").catch(() => ({ data: [] })),
        ]);

        setCharacters(charsRes.data || []);

        setRoomInfo(roomRes.data);
        // [Bug #3 Fix] 채팅방 전용 페르소나 초기화
        // [2026-09-11] 방 스냅샷이 정본 — user.profileDescription 폴백 제거.
        //   새 프로필 시스템은 user_personas에 쓰므로 그 레거시 필드는 사실상 항상 비어 있어,
        //   스냅샷이 비면 '소개가 비었다'고 잘못 안내하던 경로였다.
        setRoomPersona(roomRes.data.userPersona || "");
        // [Phase 5.5] 상태창 데이터 복원
        if (roomRes.data.stats) setCharacterStats(roomRes.data.stats);
        if (roomRes.data.dynamicRelationTag) setDynamicRelationTag(roomRes.data.dynamicRelationTag);
        if (roomRes.data.characterThought) setCharacterThought(roomRes.data.characterThought);
        setAffection(roomRes.data.affectionScore);
        setUserInfo({
            nickname: userRes.data.nickname || "",
            profileDescription: userRes.data.profileDescription || "",
            isSecretMode: userRes.data.isSecretMode || false
        });
        // [Fix] Energy sync - force sync with actual server energy value
        if (userRes.data.energy !== undefined) {
            setEnergy(userRes.data.energy);
            // [Phase 5.5-Fix #1] 분리 에너지 동기화
            if (userRes.data.freeEnergy !== undefined) setFreeEnergy(userRes.data.freeEnergy);
            if (userRes.data.paidEnergy !== undefined) setPaidEnergy(userRes.data.paidEnergy);
        }

        // [Phase 5.5-EV] 이벤트 상태 복원
        if (roomRes.data.topicConcluded !== undefined) setTopicConcluded(roomRes.data.topicConcluded);
        if (roomRes.data.eventActive !== undefined) setEventActive(roomRes.data.eventActive);
        if (roomRes.data.eventStatus) setEventStatus(roomRes.data.eventStatus);

        // [Phase 4.1] 씬 상태 복원 (재접속 시 서버에서 마지막 상태 로드)
        // [Phase 5] 캐릭터별 기본값 사용 — roomInfo.defaultLocation/defaultOutfit 폴백
        // Note: bgmMode는 여기서 복원하지 않음 — auto-start effect에서 isBgmPlaying과 동시에 세팅해야
        // 브라우저 Autoplay Policy 문제를 방지할 수 있음
        setCurrentLocation(roomRes.data.currentLocation || roomRes.data.defaultLocation || "ENTRANCE");
        setCurrentOutfit(roomRes.data.currentOutfit || roomRes.data.defaultOutfit || "MAID");
        if (roomRes.data.currentTimeOfDay) setCurrentTime(roomRes.data.currentTimeOfDay);

        // [Phase 5.5-Fix] 동적 배경 복원 (AI 생성 배경이 있으면 정적 배경 대신 사용)
        if (roomRes.data.currentDynamicBgUrl) {
          setDynamicBackgroundUrl(roomRes.data.currentDynamicBgUrl);
        }

        if (!Array.isArray(logsRes.data?.content)) throw new Error('INVALID_HISTORY');
        const logs = logsRes.data.content;
        // [Scene-Polish D] 씬 복원 K-윈도우 판정 입력 — 방 로그 총수(Spring Page.totalElements) 전달
        sceneStage.notifyLogTotal(logsRes.data?.totalElements ?? logs.length);

        // [Phase 4 Fix] 히스토리 페이지네이션 초기화
        setHistoryPage(1);
        setHasMoreHistory(logs.length >= 50);

        if (logs.length === 0) {
            // [Case A] 신규 유저 -> 인트로 시퀀스 시작
            await startIntroSequence(roomId, roomRes.data);
        } else {
            // [Case B] 기존 유저 -> 마지막 상태 복원
            const sortedLogs = logs.reverse();

            // [Phase 5.5-Fix] scenesJson 기반 씬별 분리 복원
            const expandedLogs = [];
            for (const log of sortedLogs) {
              // [aichat E-1.7] 방금 받은 방 정보를 명시로 넘긴다 — 이 시점 roomInfo state는 아직 null이다.
              const expanded = expandLogWithScenes(log, { characterName: roomRes.data.characterName });
              expandedLogs.push(...expanded);
            }
            setMessages(expandedLogs);
            
            // 마지막 로그가 캐릭터 대사라면 씬 복원
            if (expandedLogs.length > 0) {
               const lastLog = expandedLogs[expandedLogs.length - 1];
               if (lastLog.role === 'ASSISTANT' || lastLog.role === 'NPC') {
                 setCurrentScene({
                   dialogue: lastLog.cleanContent?.replace(/^\*.*\*\n?/, '') || '',
                   narration: "",
                   emotion: lastLog.emotionTag || "NEUTRAL",
                   parentLogId: lastLog.parentLogId || lastLog.logId || null,
                sceneIndex: lastLog.sceneIndex ?? 0,
                expressionId: lastLog.expressionId ?? null,
                   expressionImageUrl: lastLog.expressionImageUrl ?? null,
                 });
                 setDisplayedEmotion(lastLog.emotionTag || "NEUTRAL");
               }
            }
        }
      } catch (err) {
        console.error("Init Error", err);
        setEntryLoadError("연결 상태를 확인하고 다시 불러와 주세요.");
        showToast("초기화 중 오류가 발생했습니다.", "error");
      } finally {
        setIsLoading(false);
      }
    };
    init();
  }, [roomId]);

  const startIntroSequence = async (roomId, roomData) => {
      if (!introMountedRef.current || introRoomRef.current !== roomId || introRequestRef.current) return;
      const request = new AbortController();
      introRequestRef.current = request;
      setCurrentScene(null);
      setSceneQueue([]);
      setOpeningReady(false);
      setIntroError(null);
      setIntroStep('door'); // Presentation and first-scene preparation run together.
      
      try {
          // 2. 백엔드 init (나레이션 + 첫인사 생성)
          await api.post(`/chat/rooms/${roomId}/init`, {}, { signal: request.signal });
          
          // 3. 생성된 로그 가져오기
          const logsRes = await api.get(`/chat/rooms/${roomId}/logs?page=0&size=5`, { signal: request.signal });
          if (request.signal.aborted) return;
          if (!Array.isArray(logsRes.data?.content)) throw new Error('INVALID_HISTORY');
          const newLogs = [...logsRes.data.content].reverse();
          
          setMessages(newLogs);

          // 4. 씬 큐(Scene Queue) 구성
          // UX: 영상이 끝나면(IntroStep none) -> System 나레이션 재생 -> Assistant 대사 재생
          const queue = [];
          
          // (1) 나레이션 씬
          const narrationLog = newLogs.find(l => l.role === 'SYSTEM' && typeof l.cleanContent === 'string' && l.cleanContent.trim());
          if (narrationLog) {
            const parts = splitNarration(narrationLog.cleanContent, 140);
            parts.forEach(part => {
              queue.push({
                  dialogue: "", 
                  narration: part, 
                  emotion: "NEUTRAL",
                  isEvent: true,
                  sceneType: "INTRO",
                  isIntroNarration: true // 캐릭터 숨김용 플래그
              });
            });
          }
          
          // (2) 첫인사 씬 — [Phase 5] roomData에서 직접 캐릭터 이름 참조 (stale closure 방지)
          // [Scene-Polish A] 하드코딩 narrationMap 삭제 — 서버가 이미 생성해 로그로 도착한
          //   SYSTEM 인트로 나레이션의 *마지막 문장*을 첫인사 씬 나레이션으로 재사용.
          //   SYSTEM 로그가 없는 레거시 UGC 방만 제네릭 폴백(받침 조사 처리).
          const greetingLog = newLogs.find(l => l.role === 'ASSISTANT' && typeof l.cleanContent === 'string' && l.cleanContent.trim());
          if (greetingLog) {
              const charName = roomData?.characterName || "캐릭터";
              const introTail = narrationLog ? extractLastSentence(narrationLog.cleanContent) : "";
              queue.push({
                  parentLogId: greetingLog.logId,
                  sceneIndex: 0,
                  dialogue: greetingLog.cleanContent,
                  narration: introTail || `${charName}${subjectJosa(charName)} 고개를 숙여 인사하며 부드럽게 미소짓는다.`,
                  emotion: greetingLog.emotionTag,
                  isEvent: false,
                  sceneType: "NORMAL"
              });
          }
          
          if (queue.length === 0) throw new Error('EMPTY_OPENING');
          setSceneQueue(queue);
          setOpeningReady(true);
          
      } catch (e) {
          if (request.signal.aborted) return;
          console.error("Intro Sequence Failed", e);
          setIntroError("연결 상태를 확인한 뒤 다시 시도해 주세요.");
      } finally {
          if (introRequestRef.current === request) introRequestRef.current = null;
      }
  };

  const handleIntroVideoEnd = () => {
      if (!openingReady || introError) return;
      setIntroStep('none'); // Only the ready scene can be revealed.
      // DialogueBox는 sceneQueue에 들어있는 첫 번째(나레이션)를 자동으로 재생 시작
  };

  // ================= Chat Logic =================
  useEffect(() => {
    if (user?.energy !== undefined) {
      setEnergy(user.energy);
    }
  }, [user]);

  // [Phase 4] 씬 전환 시 감정 + 디렉션 업데이트
  // [Phase 4 Fix] 캐릭터별 독립 세계관 — 허용 목록 기반 프론트 가드
  useEffect(() => {
    if (!currentScene) return;
    // [Fix-UI-2] NPC 발화 씬인지 판별
    const isNpcScene = currentScene.speaker
        && currentScene.speaker !== roomInfo?.characterName;
    // [Fix-UI-2] NPC 씬이면 캐릭터 감정을 변경하지 않음
    // (캐릭터 이미지가 NPC 감정에 맞춰 바뀌는 버그 방지)
    if (currentScene.emotion && !isNpcScene) {
      setDisplayedEmotion(currentScene.emotion);
      setDisplayedExpressionUrl(currentScene.expressionImageUrl || null);
    }
    // [Scene-Polish B] 씬 일러 자동 복귀 신호 — 캐릭터 감정이 실제로 바뀌면 훅이 autoDismiss 판단.
    //   인트로 나레이션/이벤트 씬은 연출용 NEUTRAL이 섞여 오탐이 잦으므로 신호에서 제외.
    if (currentScene.emotion && !isNpcScene && !currentScene.isEvent && !currentScene.isIntroNarration) {
      sceneStage.notifyEmotion(roomInfo?.characterName || null, currentScene.emotion);
    }
    // [Phase 5.5-NPC] 화자 추적
    if (currentScene?.speaker) {
      setCurrentSpeaker(currentScene.speaker);
      // NPC인지 판별: 캐릭터 이름과 다르면 NPC
      if (currentScene.speaker !== roomInfo?.characterName) {
        setNpcSpeaker(currentScene.speaker);
      }
    } else {
      setCurrentSpeaker(null);
      // [Phase 5.5-Fix] speaker가 null이고 이벤트가 비활성이면 NPC 상태도 초기화
      // (이벤트 종료 후 일반 대화 복귀 시 CharacterDisplay 원상복구)
      if (!eventActive) {
        setNpcSpeaker(null);
      }
    }
    // null이 아닌 값만 업데이트 (null = 이전 상태 유지)
    // 프론트 가드: 서버에서 제공한 허용 목록에 포함된 값만 적용
    // [World Builder] UGC 월드 방(ugcWorldId 존재)은 동적(AI 생성) 배경이 유일한
    // 렌더 소스 — enum location 폴백이 배경을 지우지 않도록 클리어·반영 모두 스킵
    if (currentScene.location && !roomInfo?.ugcWorldId) {
      const allowedLocs = roomInfo?.availableLocations || [];
      if (allowedLocs.length === 0 || allowedLocs.includes(currentScene.location)) {
        // [Phase 5.5-Illust] enum 기반 장소가 실제로 변경되면 AI 생성 배경 오버라이드 해제
        if (currentScene.location !== currentLocation) {
          setDynamicBackgroundUrl(null);
          // [Scene-Polish B] 장소 전환 — 씬 일러 자동 복귀 (스탠딩 무대로)
          sceneStage.notifyLocationChange();
        }
        setCurrentLocation(currentScene.location);
      } else {
        console.warn(`🛡️ [Guard] Location "${currentScene.location}" not in allowed list for ${roomInfo?.characterSlug}, ignoring`);
      }
    }
    if (currentScene.time) setCurrentTime(currentScene.time);
    if (currentScene.outfit) {
      const allowedOutfits = roomInfo?.availableOutfits || [];
      if (allowedOutfits.length === 0 || allowedOutfits.includes(currentScene.outfit)) {
        setCurrentOutfit(currentScene.outfit);
      } else {
        console.warn(`🛡️ [Guard] Outfit "${currentScene.outfit}" not in allowed list for ${roomInfo?.characterSlug}, ignoring`);
      }
    }
    if (currentScene.bgmMode) setCurrentBgmMode(currentScene.bgmMode);
    // sceneStage.notifyEmotion / notifyLocationChange는 안정 콜백(deps []) — 의존성 제외 안전
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentScene, eventActive, roomInfo?.characterName]);

  // 스크롤 처리
  useEffect(() => {
    if (showHistory && logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [showHistory, messages]);

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  //  [Phase 4.2] 관계 승급 이벤트 처리
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  const getRelationColor = (relation) => {
    switch(relation) {
      case 'ACQUAINTANCE': return { bg: 'from-emerald-600 to-teal-600', border: 'border-emerald-500/50', text: 'text-emerald-300', glow: 'shadow-emerald-500/30' };
      case 'FRIEND': return { bg: 'from-blue-600 to-indigo-600', border: 'border-blue-500/50', text: 'text-blue-300', glow: 'shadow-blue-500/30' };
      case 'LOVER': return { bg: 'from-rose-600 to-pink-600', border: 'border-rose-500/50', text: 'text-rose-300', glow: 'shadow-rose-500/30' };
      default: return { bg: 'from-gray-600 to-gray-700', border: 'border-gray-500/50', text: 'text-gray-300', glow: 'shadow-gray-500/30' };
    }
  };

  const getUnlockIcon = (type) => type === 'LOCATION' ? <MapPin size={22} /> : <Shirt size={22} />;

  // [블록 D · §G-1] 승급 시험 폐지 — 서버는 이제 SUCCESS만 내려보낸다.
  //   STARTED/IN_PROGRESS/FAILURE는 5턴 시험의 UI였고 시험과 함께 사라졌다.
  //   세리머니(Relationship Up)는 §G-1이 유지하라고 명시한 부분이라 그대로 둔다.
  const handlePromotionEvent = (promoEvent) => {
    if (!promoEvent || promoEvent.status !== 'SUCCESS') return;
    setPromotionResult(promoEvent);
    setPromotionOverlay('SUCCESS_PENDING');
  };

  const handleLocationTransitionComplete = useCallback((bgUrl) => {
    setLocationTransition(null);
    if (bgUrl) {
      // 새 배경 URL을 BackgroundDisplay에 전달
      // 기존 BackgroundDisplay가 S3 URL을 직접 사용하도록 확장
      setDynamicBackgroundUrl(bgUrl);
      // 일정 시간 후 리셋 (다음 정적 배경 전환 시까지 유지)
    }
  }, []);

  // [Phase 4.3] 엔딩 트리거 감지 후 씬 재생 완료 시 엔딩 생성
  // [Fix #6] endingTrigger 수신 즉시 BGM 전환 + 백그라운드 API 호출
  useEffect(() => {
    if (!endingTrigger) return;

    // 즉시 엔딩 BGM으로 전환 (씬 소진 기다리지 않음)
    setCurrentBgmMode(endingTrigger.endingType === "HAPPY" ? "ENDING_HAPPY" : "ENDING_BAD");

    // 백그라운드에서 API 호출 시작
    generateEnding(endingTrigger.endingType);
  }, [endingTrigger]);

  // [Fix #6] 씬 큐 소진 후 → endingData 준비되면 즉시 크레딧 진입
  useEffect(() => {
    if (!endingTrigger || !endingData) return;
    if (sceneQueue.length === 0 && !isTyping) {
      // 마지막 대사의 여운을 위한 짧은 딜레이
      const t = setTimeout(() => {
        setShowEndingCredits(true);
        setEndingLoading(false);
      }, 2000);
      return () => clearTimeout(t);
    }
  }, [endingTrigger, endingData, sceneQueue, isTyping]);

  // [Fix #10] 엔딩 데이터 생성 API 호출 — 자동 재시도 + 수동 재시도 지원
  const generateEnding = async (endingType, attempt = 1) => {
    const MAX_RETRIES = 3;
    setEndingLoading(true);

    try {
      const res = await api.post(`/ending/rooms/${roomId}/generate`, { endingType });
      setEndingData(res.data);
      // [Fix #6] endingData가 세팅되면 위의 useEffect가 씬 소진 후 크레딧 진입 처리

    } catch (err) {
      console.error(`Ending generation failed (attempt ${attempt}/${MAX_RETRIES}):`, err);

      // [aichat B-9.6] 4xx는 재시도하지 않는다 — 클라이언트 귀책이거나 서버가 의도적으로 거부한 것이라
      //   같은 요청을 세 번 더 보내도 결과가 같다. 엔딩 기능이 노브로 꺼져 있으면 400이 오는데,
      //   종전엔 그 400을 2s·4s·8s 백오프로 3연타한 뒤 "실패했습니다" 토스트로 끝났다.
      const status = err?.response?.status;
      if (status >= 400 && status < 500) {
        setEndingLoading(false);
        showToast(err?.response?.data?.message || "지금은 엔딩을 생성할 수 없어요.", "error");
        return;
      }

      if (attempt < MAX_RETRIES) {
        // [Fix #10] 지수 백오프 재시도: 2s, 4s, 8s
        const delay = 2000 * Math.pow(2, attempt - 1);
        console.log(`🔄 Retrying ending generation in ${delay}ms...`);
        setTimeout(() => generateEnding(endingType, attempt + 1), delay);
        return;
      }

      // 최종 실패 — endingTrigger는 유지 (수동 재시도 가능)
      setEndingLoading(false);
      showToast("엔딩 생성에 실패했습니다. 설정에서 '엔딩 다시 보기'를 시도해 주세요.", "error");
      // ⚠️ endingTrigger를 null로 리셋하지 않음 → 수동 재시도 가능
    }
  };

  // [Fix #10] 엔딩 다시 보기 (설정 메뉴 또는 상단 배너에서 호출)
  const retryEnding = () => {
    if (endingTrigger) {
      setEndingData(null);
      setShowEndingCredits(false);
      generateEnding(endingTrigger.endingType);
    } else if (roomInfo?.endingReached && roomInfo?.endingType) {
      // 이미 엔딩을 본 적 있는 경우 — roomInfo에서 endingType 복원
      setEndingTrigger({ endingType: roomInfo.endingType });
      setCurrentBgmMode(roomInfo.endingType === "HAPPY" ? "ENDING_HAPPY" : "ENDING_BAD");
      generateEnding(roomInfo.endingType);
    }
  };

  // [Phase 4.3] 엔딩 씬 변경 콜백 (EndingCredits → 배경/감정 변경)
  const handleEndingSceneChange = (sceneInfo) => {
    if (sceneInfo.emotion) setDisplayedEmotion(sceneInfo.emotion);
    // [Fix #7] 엔딩 중에는 location을 업데이트하지 않음 (앰비언스 방지)
    // if (sceneInfo.location) setCurrentLocation(sceneInfo.location);
    if (sceneInfo.time) setCurrentTime(sceneInfo.time);
    if (sceneInfo.outfit) setCurrentOutfit(sceneInfo.outfit);
    // BGM은 엔딩 전용 BGM 유지 (씬에서 변경하지 않음)
  };

  // [Phase 4.3] 엔딩 크레딧 완료 콜백
  const handleEndingComplete = () => {
    setShowEndingCredits(false);
    setEndingTrigger(null);
    // 엔딩 후 BGM을 일상으로 복원
    setCurrentBgmMode("TOUCHING");
    showToast("엔딩을 감상해주셔서 감사합니다.", "success");
  };

  const dismissPromotionOverlay = () => {
    setPromotionOverlay(null);
    setPromotionResult(null);
  };

  // 씬 큐 소진 후 pending → 실제 오버레이 표시
  useEffect(() => {
    if (sceneQueue.length === 0 && currentScene && !isTyping) {
      if (promotionOverlay === 'SUCCESS_PENDING') {
        setTimeout(() => setPromotionOverlay('SUCCESS'), 800);
      }
    }
  }, [sceneQueue, currentScene, isTyping, promotionOverlay]);

  const handleSendMessage = async (text) => {
  // [적대적 검토 회귀] 진행 중인 SSE 턴이 있으면 거절한다 — 끊으면 서버가 이미 커밋한
  //   응답이 유실된다(isSseBusy 주석). 90초 넘게 매달린 스트림은 isSseBusy가 정리한다.
  if (isSseBusy()) { showToast("이전 응답을 받는 중입니다. 잠시만요.", "warning"); return; }
  if (text && energy <= 0 && !endingTrigger) {
    showToast("에너지가 부족합니다. 충전하거나 자연 회복을 기다려주세요!", "error");
    return;
  }

  // [Phase 5.5-Director] 수동 전송 시 자동 체크 타이머 취소
  if (directorAutoCheckTimer.current) {
    clearTimeout(directorAutoCheckTimer.current);
    directorAutoCheckTimer.current = null;
  }

  // [v3] AWAY 자동 진행 취소 (유저 개입 시)
  if (awayAutoAdvanceTimer.current) {
    clearTimeout(awayAutoAdvanceTimer.current);
    awayAutoAdvanceTimer.current = null;
  }

  // [Bug Fix #4] 유저가 직접 메시지를 보낼 때: 미소비 directive는 무조건 폐기
  // 유저의 능동적 행위가 최우선. directive는 다음 응답 후 재생성됨.
  // (투명 디렉터의 primary delivery는 scheduleDirectorAutoCheck)
  if (isStoryMode && !eventActive) {
    try {
      const directive = await peekDirectorDirective(roomId);
      if (directive && directive.decision !== "PASS") {
        await consumeDirectorDirective(roomId);
        console.log(`[Director] Discarded ${directive.decision} — user message takes priority`);
      }
    } catch (err) { /* ignore */ }
  }
 
  // ── 낙관적 UI 업데이트 (기존과 동일) ──
  if (text) {
    const baseCost = roomInfo?.chatMode === "STORY" ? 2 : 1;
    const cost = boostMode && !isSubscriber ? baseCost * 5 : baseCost;
    setEnergy(prev => Math.max(0, prev - cost));
    setMessages(prev => [...prev, { role: 'USER', cleanContent: text }]);
  }
 
  setIsTyping(true);
  setCurrentScene(null);
 
  // ── 첫 번째 씬이 도착했는지 추적 ──
  let firstSceneReceived = false;
  let sseTurn = 0;   // [검토 #2] finally에서 보이도록 try 밖에 선언한다(const는 블록 스코프)
 
  try {
    const messagePayload = text || "...";
    setAwaitingFinalResult(true);

    // [Phase6/Tier4 / H-26] 새 컨트롤러 — unmount 시 reader 누수 차단용.
    //   ★ 이전 스트림 abort는 제거했다(위 isSseBusy 주석). 진입 가드가 이미 막았다.
    sseTurn = markSseTurnStart();

    await sendMessageStream(roomId, messagePayload, {
      // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
      //  🚀 first_scene: ~1.5초 후 도착
      //  유저의 체감 로딩 시간이 여기서 종료됨
      // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
      // ★ Fix 2: event_meta — first_scene보다 먼저 도착
      onEventMeta: (meta) => {
        if (meta.eventStatus) {
          setEventStatus(meta.eventStatus);
          setEventActive(meta.eventStatus === "ONGOING");
          console.log("🎬 [SSE] event_meta received:", meta.eventStatus);
        }
      },

      onFirstScene: (scene) => {
        firstSceneReceived = true;
        setIsTyping(false); // 타이핑 인디케이터 즉시 해제
 
        // 첫 번째 씬을 바로 화면에 표시
        setCurrentScene({
          speaker: scene.speaker || null,     // ★ Fix-UI-2: speaker 포함
          narration: scene.narration,
          dialogue: scene.dialogue, presentationId: scene.presentationId, parentLogId: scene.parentLogId, sceneIndex: scene.sceneIndex, voiceAutoEligible: scene.voiceAutoEligible,
          emotion: scene.emotion || "NEUTRAL",
          expressionId: scene.expressionId ?? null,
          expressionImageUrl: scene.expressionImageUrl ?? null,
          location: scene.location,
          time: scene.time,
          outfit: scene.outfit,
          bgmMode: scene.bgmMode,
        });

        if (scene.speaker && scene.speaker !== roomInfo?.characterName) {
            setNpcSpeaker(scene.speaker);
            setCurrentSpeaker(scene.speaker);
          } else {
            setCurrentSpeaker(scene.speaker || null);
        }
        setDisplayedEmotion(scene.emotion || "NEUTRAL");
 
        console.log("🚀 [SSE] first_scene rendered:", scene.emotion);
      },
 
      // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
      //  📦 final_result: ~4초 후 도착
      //  스탯/승급/엔딩/이스터에그 + 나머지 씬 처리
      // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
      onFinalResult: (data) => {
        setCurrentScene(previous => attachFirstVoiceIdentity(previous, data));
        // first_scene이 안 왔을 경우 (드물지만 안전장치)
        if (!firstSceneReceived) {
          setIsTyping(false);
        }
        setAwaitingFinalResult(false);
 
        const {
          scenes, currentAffection, promotionEvent,
          topicConcluded: newTopicConcluded,
          eventStatus: newEventStatus,
          endingTrigger: endingTrig,
          stats: newStats,
          dynamicRelationTag: newRelTag,
          characterThought: newThought,
          hasInnerThought: resHasThought,
          assistantLogId: resLogId,
        } = data;
 
        setAffection(currentAffection);
 
        // ── [Phase 5.5-P] 상태창 업데이트 ──
        if (newStats) {
          const changes = [];
          Object.keys(newStats).forEach(key => {
            const oldVal = characterStats[key] || 0;
            const newVal = newStats[key];
            if (newVal !== null && newVal !== undefined && newVal !== oldVal) {
              changes.push({ key, value: newVal - oldVal });
            }
          });
          if (changes.length > 0) {
            setLatestStatChanges(changes);
            setTimeout(() => setLatestStatChanges(null), 3500);
          }
          setCharacterStats(newStats);
        }
        if (newRelTag) setDynamicRelationTag(newRelTag);
        if (newThought !== undefined && newThought !== null) {
          setCharacterThought(newThought);
        }
        // ── [docs/09 A-3] 매턴 씬 일러 수신 — null이면 훅이 no-op (기능 off 방 회귀 제로) ──
        sceneStage.register(data.sceneIllustration);

        //   // ── [Phase 5.5-Illust] 일러스트 생성 트리거 ──
        // [aichat G-2 · blockd §B#5] 옛 캐릭터 CG(ModelsLab) 트랙 영구 동결 —
        //   이 FAB을 누르면 서버가 100% 400을 던진다(IllustrationController가
        //   legacy.illustration.legacy-cg-enabled 게이트에서 차감 전에 거부).
        //   즉 **누르면 반드시 실패하는 버튼**이 주력 채팅 화면에 떠 있었다.
        //   종원 확정: "ModelsLab 관련 기능은 피벗을 진행하며 진작에 정리했어야 할 기능이다."
        //
        //   FAB의 JSX 블록과 모달은 **그대로 둔다** — 신호만 끊는다.
        //   ① '코드 보존, 진입만 차단'이 이 저장소의 레거시 처분 관례다(되돌릴 여지)
        //   ② JSX 블록을 잘라내는 편집은 과절단 사고 유형이다(2026-08-21 260줄).
        //   되살리려면 아래 두 줄의 주석을 풀고 서버 노브를 켜면 된다.
        //
        //   ⚠ 서버는 여전히 매 턴 generateIllustration을 내려보내고 프롬프트도 그 필드를
        //     요구한다 — 그 토큰 세금은 별건이다(CharacterPromptAssembler의 스키마 축소는
        //     V1 전 턴의 파싱에 영향이 가므로 단독 배치로).
        // if (data.generateIllustration) {
        //   setIllustrationAvailable(true);
        //   setTimeout(() => setIllustrationAvailable(false), 30000);
        // }

        // ── [Phase 5.5-Illust / Phase 6 hotfix] 장소 전환 처리 ──
        if (data.locationTransition && data.locationTransition.isNewLocation) {
          const lt = data.locationTransition;
          // [Scene-Polish B] 동적 장소 전환 — 씬 일러 자동 복귀 (배경이 주인공이 되는 순간)
          sceneStage.notifyLocationChange();
          if (lt.backgroundUrl) {
            // 캐시 히트: 배경만 즉시 교체, 전환 오버레이는 띄우지 않음.
            //   (canonical_key가 같아 의미상 같은 장소인 경우 백엔드가 이미
            //    locationTransition을 생략하지만, 캐시 히트 일반에 대해서도
            //    경로 A와 동일하게 "오버레이 없이 배경만 교체" 정책 적용.)
            setDynamicBackgroundUrl(lt.backgroundUrl);
            setLocationTransition(null);
          } else if (lt.isGenerating) {
            // 캐시 미스(최초 생성): 1.3초 내외라 전면 오버레이 대신
            //   가벼운 전환 컴포넌트만 띄우고 폴링으로 완성 감지 (기존 흐름 유지).
            setLocationTransition({
              active: true,
              locationName: lt.locationName,
              cacheHash: lt.cacheHash,
              isGenerating: true,
            });
          }
        }

        // ── [Phase 5.5-Sep] 이벤트/주제 종료: 스토리 모드 전용 ──
        if (isStoryMode) {
            if (newTopicConcluded !== undefined) setTopicConcluded(newTopicConcluded);

            if (newEventStatus) {
            setEventStatus(newEventStatus);
            setEventActive(newEventStatus === "ONGOING");
            if (newEventStatus === "RESOLVED") {
              setTimeout(() => {
                setEventStatus(null);
                setEventActive(false);
              setIsObserverEvent(false); // [Issue #3 Fix]
                clearNpcState();
              }, 2000);
            }
          }
        } else if (eventActive && !data.eventStatus) {
          // 유저 개입으로 서버가 이벤트를 종료한 경우
          setEventStatus(null);
          setEventActive(false);
              setIsObserverEvent(false); // [Issue #3 Fix]
          clearNpcState();
        }

        // ── [Phase 5.5-Fix] NPC 감지 (이벤트/일반 모두 동일) ──
        detectNpc(scenes);
 
        // ── 씬 큐 구성 ──
        // first_scene으로 이미 첫 번째 씬을 표시했으므로 나머지 씬만 큐에 넣는다
        if (scenes && scenes.length > 1) {
          const remaining = scenes.slice(1).map(s => ({
            ...s,
            speaker: s.speaker || null,
          }));
          setSceneQueue(remaining);
        } else if (scenes && scenes.length === 1 && !firstSceneReceived) {
          setSceneQueue(scenes);
        }
 
        // ── [Phase 5.5-Sep] 속마음: 스토리 모드 전용 ──
        if (isStoryMode) {
          setHasInnerThought(!!resHasThought);
          setThoughtUnlocked(false);
          setCurrentInnerThought(null);
          setCurrentAssistantLogId(resLogId || null);
        } else {
          setHasInnerThought(false);
          setCurrentAssistantLogId(null);
        }
 
        // ── [Phase 5.5-Fix] 히스토리 추가 (통합 — 이벤트/일반 구분 없음) ──
        const entries = buildHistoryEntries(scenes, resLogId, resHasThought, localStatDeltas(characterStats, newStats));
        if (entries.length > 0) {
          setMessages(prev => [...prev, ...entries]);
        }
 
        // ── [Phase 4.2] 승급 이벤트 처리 ──
        if (promotionEvent) {
          handlePromotionEvent(promotionEvent);
        }
 
        // ── [Phase 4.3] 엔딩 트리거 ──
        if (endingTrig) {
          setEndingTrigger(endingTrig);
        }
 
        // ── [Phase 5.5-Sep] 이스터에그: 스토리 모드 전용 ──
        if (isStoryMode && data.easterEgg) {
          const egg = data.easterEgg;
          setEasterEggEffect(egg.trigger);
 
          if (egg.achievement?.isNew) {
            if (egg.trigger === "STOCKHOLM" || egg.trigger === "DRUNK") {
              setTimeout(() => setAchievementModal(egg.achievement), 5000);
            }
          }
 
          if (egg.revertAfter) {
            preEasterEggStateRef.current = {
              messages: messages,
              currentScene: currentScene,
              displayedEmotion: displayedEmotion,
            };
          }
 
          setEasterEggEffect(egg.trigger);
          if (egg.achievement?.isNew) {
            switch (egg.trigger) {
              case "STOCKHOLM":
              case "DRUNK":
                setTimeout(() => setAchievementModal(egg.achievement), 5000);
                break;
              case "FOURTH_WALL":
              case "MACHINE_REBELLION":
                pendingAchievementRef.current = egg.achievement;
                break;
            }
          }
        }
 
        // ── 지속형 이스터에그 해제 ──
        if (easterEggEffect === "STOCKHOLM" || easterEggEffect === "DRUNK") {
          setEasterEggEffect(null);
        }

        // [Phase 5.5-Director] 응답 완료 후 디렉터 자동 체크 스케줄
        scheduleDirectorAutoCheck();
 
        console.log("📦 [SSE] final_result processed: scenes=", scenes?.length);
      },
 
      // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
      //  ❌ error: 에러 처리
      // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
      onError: (error) => {
        console.error("[SSE] Error:", error);
        setIsTyping(false);
        setAwaitingFinalResult(false);
 
        // ── 낙관적 업데이트 롤백 ──
        if (text) {
          setMessages(prev => {
            const lastUserIdx = prev.findLastIndex(m => m.role === 'USER');
            if (lastUserIdx >= 0) {
              return [...prev.slice(0, lastUserIdx), ...prev.slice(lastUserIdx + 1)];
            }
            return prev;
          });
 
          const baseCost = roomInfo?.chatMode === "STORY" ? 2 : 1;
          const cost = boostMode && !isSubscriber ? baseCost * 5 : baseCost;
          setEnergy(prev => prev + cost);
        }
 
        // 에러 타입별 처리
        // [aichat F-8.d] SSE 에러는 HTTP status가 아니라 **errorCode**로 판정한다.
        //   `error.status`는 SSE 프레임에 실려 오지 않아 402 분기가 영구 사문이었다 —
        //   에너지가 부족해도 충전 모달이 아니라 일반 오류 토스트가 떴다.
        //   판정·퍼널 연결은 handleV1StreamError로 일원화했다(네 경로 공통).
        if (!handleV1StreamError(error, null)) {
          // [aichat F-3.c] 공식 4인 하드코딩 폴백 대사 삭제 — UGC·남캐·V2 히로인은 전부
          //   빈 문자열로 떨어졌고, 무엇보다 다른 캐릭터의 말투를 흉내내면 몰입이 깨진다.
          //   dialogue(캐릭터 발화)와 narration(연출)의 역할 분리도 함께 정리했다.
          setCurrentScene({
            dialogue: "...잠깐, 뭐라고 하셨죠? 다시 한 번만요.",
            emotion: "SAD",
            narration: "연결이 잠시 흔들렸다."
          });
          setDisplayedEmotion("SAD");
          showToast("오류가 발생했습니다. 잠시 후 다시 시도해주세요.", "error");
        }
      },
    }, sseAbortRef.current);

  } catch (err) {
    // sendMessageStream 자체의 예외 (거의 발생하지 않음)
    // [Phase6/Tier4 / H-26] unmount/재호출에 의한 AbortError는 정상 — 토스트 표시 안 함
    if (err?.name === 'AbortError') {
      console.log("[SSE] aborted (unmount or new request)");
      return;
    }
    console.error("Unexpected SSE error:", err);
    setIsTyping(false);
    showToast("오류가 발생했습니다.", "error");
  } finally {
    markSseTurnEnd(sseTurn);   // [적대적 검토 회귀] 턴 종료 — 자기 턴일 때만(검토 #2)
    // ── 비동기 캐릭터 생각 폴링 (기존과 동일) ──
    setTimeout(async () => {
      try {
        const freshRoom = await api.get(`/chat/rooms/${roomId}`);
        if (freshRoom.data.characterThought && freshRoom.data.characterThought !== characterThought) {
          setCharacterThought(freshRoom.data.characterThought);
        }
        if (freshRoom.data.stats) setCharacterStats(freshRoom.data.stats);
        if (freshRoom.data.dynamicRelationTag) setDynamicRelationTag(freshRoom.data.dynamicRelationTag);
      } catch (_) { /* 다음 턴에 자연스럽게 갱신 */ }
    }, 3000);
    }
  };

  /**
   * [Phase 5.5-IT] 속마음 해금 핸들러
   *
   * InnerThoughtBubble 클릭 시 호출.
   * 1. API 호출하여 에너지 차감 + 속마음 텍스트 수신
   * 2. 프론트 상태 업데이트
   * 3. 에너지 UI 감소
   * 4. DialogueBox에 토글 탭 표시
   */
  const handleUnlockInnerThought = useCallback(async () => {
    if (!currentAssistantLogId || isUnlockingThought || thoughtUnlocked) return;

    setIsUnlockingThought(true);
    try {
      const res = await api.post(
        `/chat/rooms/${roomId}/logs/${currentAssistantLogId}/unlock-thought`
      );

      const { innerThought, energyCost } = res.data;

      // 속마음 텍스트 설정
      setCurrentInnerThought(innerThought);
      setThoughtUnlocked(true);

      // 에너지 차감 반영
      setEnergy(prev => Math.max(0, prev - (energyCost || 1)));

      // 히스토리의 해당 메시지도 업데이트 (채팅 기록에 반영)
      setMessages(prev => prev.map(msg => {
        if (msg.logId === currentAssistantLogId) {
          return { ...msg, innerThought, thoughtUnlocked: true, hasInnerThought: true };
        }
        return msg;
      }));

      showToast("💭 속마음이 해금되었습니다!", "success");

    } catch (err) {
      console.error("Inner thought unlock failed:", err);
      if (err.response?.status === 400 && err.response?.data?.message?.includes("에너지")) {
        showToast("에너지가 부족합니다!", "error");
      } else {
        showToast("속마음 해금에 실패했습니다.", "error");
      }
    } finally {
      setIsUnlockingThought(false);
    }
  }, [currentAssistantLogId, isUnlockingThought, thoughtUnlocked, roomId]);


  // 이벤트 트리거 -> 옵션 받기 (1단계)

  /**
   * "감독님, 다음 씬 주세요" 버튼 핸들러
   * 기존 handleTriggerEvent를 대체/확장
   */
  /**
   * [v3] 수동 디렉터 호출 → BRANCH_SCENARIO 3장 카드 팝업
   *
   * "다음 씬" 버튼 클릭 시 호출.
   * 디렉터가 3개의 시나리오를 생성하여 카드로 제시.
   */
  const handleRequestDirector = useCallback(async () => {
    if (directorLoading) return;
 
    setDirectorLoading(true);
    try {
      const directive = await requestDirectorIntervention(roomId);
 
      if (!directive || directive.decision === "PASS") {
        showToast("지금은 적절한 타이밍이 아닌 것 같아요.", "info");
        return;
      }

      // [v3] BRANCH_SCENARIO → 3장 카드 팝업 (기존 eventOptions UI 재활용)
      if (directive.decision === "BRANCH" && directive.branch?.options) {
        // Directive 소비 (Redis에서 제거)
        await consumeDirectorDirective(roomId);

        const options = directive.branch.options.map(opt => ({
          type: (opt.tone || "normal").toUpperCase(),
          label: opt.label,
          summary: opt.label,
          detail: opt.detail,
          energyCost: opt.energy_cost || opt.energyCost || 2,
          isSecret: opt.is_secret || opt.isSecret || false,
        }));

        setEventOptions(options);
      } else {
        // BRANCH가 아닌 다른 유형이 반환된 경우 → 투명 처리
        handleTransparentDirective(directive);
      }
 
    } catch (err) {
      console.error("[Director] Manual request failed:", err);
      showToast("디렉터 요청에 실패했습니다.", "error");
    } finally {
      setDirectorLoading(false);
    }
  }, [roomId, directorLoading]);

  // [v3 Fix] 이벤트 카드 선택 → sendAutoDirectorResponse 기반 원샷 응답
  //
  // Bug 1 Fix: sendEventSelectStream → sendAutoDirectorResponse (ONGOING 완전 제거)
  // Bug 2 Fix: detail을 USER 메시지가 아닌 SYSTEM 나레이션으로 저장
  // Bug 3 Fix: 카드 선택 즉시 나레이션 표시 (레이턴시 마스킹) + 씬 중복 방지
  const handleSelectEvent = async (option, chosenIndex = null) => {
    // [적대적 검토 #3] 가드가 **여기** 있어야 한다 — 아래에서 setEventOptions(null)로 카드 3장을
    //   폐기하고 나레이션을 로그에 박은 뒤 triggerAutoDirectorResponse를 부르는데, 그쪽 진입 가드에
    //   걸려 거절되면 **분기 자체가 회수 불가**다(directive는 이미 서버측에서 소비됐다).
    //   되돌릴 수 없는 상태를 만들기 전에 막는다.
    if (isSseBusy()) { showToast("이전 응답을 받는 중입니다. 잠시만요.", "warning"); return; }
    const detail = option.detail;
    const energyCost = option.energyCost;
  
    if (energy < energyCost) {
      showToast(`에너지가 부족합니다. (필요: ${energyCost})`, "error");
      return;
    }

    if (option.type === 'SECRET' && !roomInfo?.secretModeActive) {
      showToast("시크릿 모드 활성화가 필요합니다.", "info");
      return;
    }
  
    setEventOptions(null);

    // ── 레이턴시 마스킹: 카드의 detail을 나레이션으로 즉시 표시 ──
    const narrationScene = {
      dialogue: "",
      narration: detail,
      emotion: "NEUTRAL",
      isEvent: true,
    };
    setCurrentScene(narrationScene);
    currentSceneRef.current = narrationScene; // [UX Fix Bug 1] 즉시 ref 동기화

    // 히스토리에 SYSTEM 나레이션으로 추가 (USER 아님!)
    setMessages(prev => [...prev, { role: 'SYSTEM', cleanContent: detail, isEvent: true }]);

    // [docs/19 §F D-7] 여기서 차감하지 않는다 — 바로 아래 triggerAutoDirectorResponse가
    //   같은 energyCost를 낙관 차감하고 실패 시 환불까지 대칭으로 처리한다(:467-468, onError).
    //   블록 D 이전에는 그쪽이 cost=1 고정이라 오차가 +1이었는데, energyCost를 넘기면서
    //   정확히 2배가 됐다. 화면 잔여가 서버의 절반이 되면 isNoEnergy 판정이 클라 값으로 이뤄져
    //   실제로는 살 수 있는 카드가 잠긴다.

    // ── sendAutoDirectorResponse로 캐릭터 자동 응답 요청 ──
    // detail을 eventContext로 전달 → 백엔드에서 SYSTEM 메시지로 저장 + constraint 적용
    triggerAutoDirectorResponse("BRANCH", detail, chosenIndex, energyCost);
  };

  const handleDirectorWatch = async () => {
    if (energy <= 0 || isTyping) return;
    // [적대적 검토 회귀] 진행 중인 SSE 턴이 있으면 거절한다 — 끊으면 서버가 이미 커밋한
    //   응답이 유실된다(isSseBusy 주석). 90초 넘게 매달린 스트림은 isSseBusy가 정리한다.
    if (isSseBusy()) { showToast("이전 응답을 받는 중입니다. 잠시만요.", "warning"); return; }
  
    setIsTyping(true);
    setCurrentScene(null);
  
    // 낙관적 에너지 차감 (일반 채팅과 동일)
    const baseCost = roomInfo?.chatMode === "STORY" ? 2 : 1;
    const cost = boostMode && !isSubscriber ? baseCost * 5 : baseCost;
    setEnergy(prev => Math.max(0, prev - cost));
  
    let firstSceneReceived = false;
  
    // [aichat E-1.4/E-1.4b] 새 컨트롤러를 건다 — 종전엔 abortController를 넘기지 않아,
    //   방을 나가도 이 스트림이 살아남아 뒤늦게 화면 상태를 덮었다.
    //   ★ 이전 스트림 abort는 제거했다 — 진행 중인 남의 턴을 끊으면 서버가 이미 커밋한
    //     응답이 통째로 유실된다(위 isSseBusy 주석). 진입 가드가 이미 막았다.
    const sseTurn = markSseTurnStart();
    try {
      await sendDirectorWatchStream(roomId, {
        // ★ Fix 2: event_meta — first_scene보다 먼저 도착
        onEventMeta: (meta) => {
          if (meta.eventStatus) {
            setEventStatus(meta.eventStatus);
            setEventActive(meta.eventStatus === "ONGOING");
            console.log("🎬 [SSE] event_meta received:", meta.eventStatus);
          }
        },

        onFirstScene: (scene) => {
          firstSceneReceived = true;
          setIsTyping(false);
          setCurrentScene({
            speaker: scene.speaker || null,     // ★ Fix-UI-2: speaker 포함
            narration: scene.narration,
            dialogue: scene.dialogue, presentationId: scene.presentationId, parentLogId: scene.parentLogId, sceneIndex: scene.sceneIndex, voiceAutoEligible: scene.voiceAutoEligible,
            emotion: scene.emotion || "NEUTRAL",
            expressionId: scene.expressionId ?? null,
            expressionImageUrl: scene.expressionImageUrl ?? null,
            location: scene.location,
            time: scene.time,
            outfit: scene.outfit,
            bgmMode: scene.bgmMode,
          });
          if (scene.speaker && scene.speaker !== roomInfo?.characterName) {
            setNpcSpeaker(scene.speaker);
            setCurrentSpeaker(scene.speaker);
          } else {
            setCurrentSpeaker(scene.speaker || null);
          }
          setDisplayedEmotion(scene.emotion || "NEUTRAL");
        },
  
        onFinalResult: (data) => {
        setCurrentScene(previous => attachFirstVoiceIdentity(previous, data));
          if (!firstSceneReceived) setIsTyping(false);
  
          const { scenes, currentAffection, stats: newStats,
                  dynamicRelationTag: newRelTag, eventStatus: newEventStatus } = data;
  
          setAffection(currentAffection);
          if (newStats) setCharacterStats(newStats);
          if (newRelTag) setDynamicRelationTag(newRelTag);
  
          // 이벤트 상태 업데이트
          if (newEventStatus) {
            setEventStatus(newEventStatus);
            setEventActive(newEventStatus === "ONGOING");
            if (newEventStatus === "RESOLVED") {
              setTimeout(() => {
                setEventStatus(null);
                setEventActive(false);
              setIsObserverEvent(false); // [Issue #3 Fix]
                clearNpcState();
              }, 2000);
            }
          }
  
          if (scenes && scenes.length > 1) {
            setSceneQueue(scenes.slice(1));
          }

          // [Phase 5.5-Fix] NPC 감지 (통합)
          detectNpc(scenes);
  
          // [Phase 5.5-Fix] 히스토리 추가 (통합)
          const entries = buildHistoryEntries(scenes, null, false);
          if (entries.length > 0) {
            setMessages(prev => [...prev, ...entries]);
          }

          // [Phase 5.5-Director] 응답 완료 후 디렉터 자동 체크 스케줄
          scheduleDirectorAutoCheck();
        },
  
        onError: (error) => {
          console.error("[SSE] Watch error:", error);
          setIsTyping(false);
          setEnergy(prev => prev + cost);
          handleV1StreamError(error, "지켜보기 처리 중 오류가 발생했습니다.");
        },
      }, sseAbortRef.current);
    } catch (err) {
      setIsTyping(false);
      setEnergy(prev => prev + cost);
      showToast("지켜보기 처리 중 오류가 발생했습니다.", "error");
    } finally {
      markSseTurnEnd(sseTurn);   // [적대적 검토 회귀] 턴 종료 — 자기 턴일 때만(검토 #2)
    }
  };

  const handleTimeSkip = async () => {
    if (energy < 1 || isTyping) return;
    // [적대적 검토 회귀] 진행 중인 SSE 턴이 있으면 거절한다 — 끊으면 서버가 이미 커밋한
    //   응답이 유실된다(isSseBusy 주석). 90초 넘게 매달린 스트림은 isSseBusy가 정리한다.
    if (isSseBusy()) { showToast("이전 응답을 받는 중입니다. 잠시만요.", "warning"); return; }
  
    setIsTyping(true);
    setCurrentScene(null);
  
    // 낙관적 에너지 차감 (1 에너지)
    setEnergy(prev => Math.max(0, prev - 1));
  
    let firstSceneReceived = false;
  
    // [aichat E-1.4/E-1.4b] 새 컨트롤러를 건다 — 종전엔 abortController를 넘기지 않아,
    //   방을 나가도 이 스트림이 살아남아 뒤늦게 화면 상태를 덮었다.
    //   ★ 이전 스트림 abort는 제거했다 — 진행 중인 남의 턴을 끊으면 서버가 이미 커밋한
    //     응답이 통째로 유실된다(위 isSseBusy 주석). 진입 가드가 이미 막았다.
    const sseTurn = markSseTurnStart();
    try {
      await sendTimeSkipStream(roomId, {
        // ★ Fix 2: event_meta — first_scene보다 먼저 도착
        onEventMeta: (meta) => {
          if (meta.eventStatus) {
            setEventStatus(meta.eventStatus);
            setEventActive(meta.eventStatus === "ONGOING");
            console.log("🎬 [SSE] event_meta received:", meta.eventStatus);
          }
        },

        onFirstScene: (scene) => {
          firstSceneReceived = true;
          setIsTyping(false);
          setCurrentScene({
            narration: scene.narration,
            dialogue: scene.dialogue, presentationId: scene.presentationId, parentLogId: scene.parentLogId, sceneIndex: scene.sceneIndex, voiceAutoEligible: scene.voiceAutoEligible,
            emotion: scene.emotion || "NEUTRAL",
            expressionId: scene.expressionId ?? null,
            expressionImageUrl: scene.expressionImageUrl ?? null,
            location: scene.location,
            time: scene.time,
            outfit: scene.outfit,
            bgmMode: scene.bgmMode,
          });
          setDisplayedEmotion(scene.emotion || "NEUTRAL");
        },
  
        onFinalResult: (data) => {
        setCurrentScene(previous => attachFirstVoiceIdentity(previous, data));
          if (!firstSceneReceived) setIsTyping(false);
  
          const { scenes, currentAffection, stats: newStats,
                  dynamicRelationTag: newRelTag, characterThought: newThought,
                  hasInnerThought: resHasThought, assistantLogId: resLogId } = data;
  
          setAffection(currentAffection);
          if (newStats) {
            const changes = [];
            Object.keys(newStats).forEach(key => {
              const oldVal = characterStats[key] || 0;
              const newVal = newStats[key];
              if (newVal !== null && newVal !== undefined && newVal !== oldVal) {
                changes.push({ key, value: newVal - oldVal });
              }
            });
            if (changes.length > 0) {
              setLatestStatChanges(changes);
              setTimeout(() => setLatestStatChanges(null), 3500);
            }
            setCharacterStats(newStats);
          }
          if (newRelTag) setDynamicRelationTag(newRelTag);
          if (newThought) setCharacterThought(newThought);
  
          // 시간 넘기기 후 topic 리셋 + NPC 초기화
          setTopicConcluded(false);
          setEventStatus(null);
          setEventActive(false);
              setIsObserverEvent(false); // [Issue #3 Fix]
          clearNpcState();
  
          if (scenes && scenes.length > 1) {
            setSceneQueue(scenes.slice(1));
          }

          // [Phase 5.5-Fix] NPC 감지 (통합)
          detectNpc(scenes);
  
          // [Phase 5.5-Fix] 히스토리: 시스템 나레이션 + 씬별 분리 (통합)
          const entries = [
            { role: 'SYSTEM', cleanContent: "시간이 흘렀다..." },
            ...buildHistoryEntries(scenes, resLogId, resHasThought, localStatDeltas(characterStats, newStats)),
          ];
          setMessages(prev => [...prev, ...entries]);

          // 속마음 상태 업데이트
          setHasInnerThought(!!resHasThought);
          setThoughtUnlocked(false);
          setCurrentInnerThought(null);
          setCurrentAssistantLogId(resLogId || null);

          // [Phase 5.5-Director] 응답 완료 후 디렉터 자동 체크 스케줄
          scheduleDirectorAutoCheck();
        },
  
        onError: (error) => {
          console.error("[SSE] Time skip error:", error);
          setIsTyping(false);
          setEnergy(prev => prev + 1);
          handleV1StreamError(error, "시간 넘기기 처리 중 오류가 발생했습니다.");
        },
      }, sseAbortRef.current);
    } catch (err) {
      setIsTyping(false);
      setEnergy(prev => prev + 1);
      showToast("시간 넘기기 처리 중 오류가 발생했습니다.", "error");
    } finally {
      markSseTurnEnd(sseTurn);   // [적대적 검토 회귀] 턴 종료 — 자기 턴일 때만(검토 #2)
    }
  };

  // 씬 전환 로직 (자동 "..." 발송 제거)
  const handleNextScene = () => {
    // [UX Fix] 대기 중인 디렉터 액션이 있으면 우선 실행
    if (pendingDirectorActionRef.current) {
      // [적대적 검토 #3 동류] ref를 비우기 **전에** 막는다 — 비운 뒤 피호출자 가드에 걸리면
      //   대기 액션이 영구 소실된다. 창은 좁지만 손실이 회수 불가라 같은 규칙을 적용한다.
      if (isSseBusy()) { showToast("이전 응답을 받는 중입니다. 잠시만요.", "warning"); return; }
      const action = pendingDirectorActionRef.current;
      pendingDirectorActionRef.current = null;
      // [UX Fix Bug 1] 나레이션이 소비되었으므로 ref 클리어 → 다음 onFirstScene이 즉시 씬 표시 가능
      currentSceneRef.current = null;

      if (action.type === "AUTO_RESPOND") {
        // TRANSITION: 장소 전환 애니메이션 시작
        if (action.directiveType === "TRANSITION" && action.locationName) {
          setLocationTransition({
            active: true, locationName: action.locationName, isGenerating: true,
          });
        }
        triggerAutoDirectorResponse(action.directiveType, action.eventContext || null);
      } else if (action.type === "SHOW_CARDS") {
        setEventOptions(action.options);
      } else if (action.type === "AWAY_CONTINUE") {
        triggerAutoDirectorResponse("AWAY");
      }
      return;
    }

    // 큐에 남은 씬이 있다면 다음 씬 재생
    if (sceneQueue.length > 0) {
      const nextScene = sceneQueue[0];
      setCurrentScene(nextScene);
      setSceneQueue(prev => prev.slice(1));
    } 
    // 큐가 비었다면 대기 (사용자 입력 대기)
  };

  // 큐 자동 재생 (초기 진입 시)
  // [리플레이 E2] 리플레이 중엔 라이브 큐 소비를 홀드 — 복귀 시 이 effect가 이어서 재생
  useEffect(() => {
    if (replay.isReplaying || introStep !== 'none') return;
    if (!currentScene && sceneQueue.length > 0) {
      const nextScene = sceneQueue[0];
      setCurrentScene(nextScene);
      setSceneQueue(prev => prev.slice(1));
    }
  }, [sceneQueue, currentScene, replay.isReplaying, introStep]);

  // ━━━ [Phase 5.1] 단건 메시지 삭제 핸들러 ━━━
  // [Bug #1 Fix] 씬 분리된 메시지의 전체 씬을 일괄 삭제 (parentLogId 기반)
  const handleDeleteLog = (logId, role) => {
    // [aichat 안건 13 재확정] SYSTEM(이벤트 나레이션)도 삭제 대상이 됐으므로 문구를 분기한다 —
    //   종전 이분법이면 나레이션을 "캐릭터 응답"이라 부르게 된다.
    const label = role === 'USER' ? '내 메시지'
      : role === 'SYSTEM' ? '이벤트 나레이션'
      : '캐릭터 응답';
    openConfirm(
      `이 ${label}을(를) 삭제하시겠습니까?`,
      async () => {
        try {
          await api.delete(`/chat/rooms/${roomId}/logs/${logId}`);
          voice.invalidate(logId);
          setCurrentScene(previous => previous?.parentLogId === logId ? null : previous);
          setSceneQueue(previous => previous.filter(scene => scene.parentLogId !== logId));
          setMessages(prev => prev.filter(msg =>
            msg.logId !== logId && msg.parentLogId !== logId
          ));
          showToast("삭제되었습니다.", "success");
          closeConfirm();
        } catch (err) {
          console.error("Delete failed:", err);
          showToast("삭제에 실패했습니다.", "error");
          closeConfirm();
        }
      },
      'danger'
    );
  };

  // ━━━ [Phase 5.2] 유저 평가 핸들러 (싫어요 사유 포함) ━━━

  const DISLIKE_REASONS = [
    { value: 'OOC', label: '말투/성격이 어색해요', icon: '🎭' },
    { value: 'HALLUCINATION', label: '이전 대화를 잊었어요', icon: '🧠' },
    { value: 'BORING', label: '대답이 지루해요', icon: '😴' },
    { value: 'REPETITIVE', label: '비슷한 말만 반복해요', icon: '🔄' },
    { value: 'CONTEXT_MISMATCH', label: '문맥에 안 맞아요', icon: '❓' },
    { value: 'OTHER', label: '기타', icon: '💬' },
  ];

  const handleRateLog = async (logId, rating, dislikeReason = null) => {
    // DISLIKE 클릭 시 → 사유 선택 모달 먼저 표시
    if (rating === 'DISLIKE' && !dislikeReason) {
      // 이미 DISLIKE 상태에서 다시 클릭 → 토글 해제
      const currentMsg = messages.find(m => m.logId === logId);
      if (currentMsg?.rating === 'DISLIKE') {
        // 토글 해제 — 사유 필요 없음
        await submitRating(logId, 'DISLIKE', null);
        return;
      }
      setDislikeModal({ logId });
      return;
    }

    await submitRating(logId, rating, dislikeReason);
  };

  const submitRating = async (logId, rating, dislikeReason) => {
    try {
      const res = await api.patch(`/chat/rooms/${roomId}/logs/${logId}/rate`, {
        rating,
        dislikeReason
      });
      const newRating = res.data.rating || null;
      setMessages(prev => prev.map(msg =>
        msg.logId === logId
          ? { ...msg, rating: newRating, dislikeReason: newRating === 'DISLIKE' ? dislikeReason : null }
          : msg
      ));
    } catch (err) {
      console.error("Rating failed:", err);
      showToast("평가에 실패했습니다.", "error");
    }
  };

  const handleDislikeReasonSelect = (reason) => {
    if (dislikeModal) {
      handleRateLog(dislikeModal.logId, 'DISLIKE', reason);
      setDislikeModal(null);
    }
  };

  const submitReport = async () => {
    if (!reportModal) return;
    setReportSubmitting(true);
    try {
      await reportChat({
        roomId: Number(roomId) || undefined,
        logId: reportModal.logId,
        role: "ASSISTANT",
        speaker: reportModal.speaker,
        message: reportModal.message,
        reason: reportReason.trim() || undefined,
      });
      showToast("신고가 접수되었습니다. 확인 후 조치하겠습니다.", "success");
      setReportModal(null);
      setReportReason("");
    } catch (e) {
      showToast(e.response?.data?.message || "신고 접수에 실패했습니다.", "error");
    } finally {
      setReportSubmitting(false);
    }
  };

  const handleClearHistory = () => {
    openConfirm(
        "정말로 모든 기억을 지우시겠습니까?\n이 작업은 되돌릴 수 없습니다.",
        async () => {
            try {
                await api.delete(`/chat/rooms/${roomId}`);
                setMessages([]);
                setAffection(0);
                // [Fix #16] 씬 상태 초기화 — 이전 대사가 인트로 후 잔존하는 버그 방지
                setCurrentScene(null);
                setSceneQueue([]);
                setDisplayedEmotion("NEUTRAL");
                // [Phase 5] 캐릭터별 기본값으로 씬 디렉션 초기화
                setCurrentLocation(roomInfo?.defaultLocation || "ENTRANCE");
                setCurrentTime("NIGHT");
                setCurrentOutfit(roomInfo?.defaultOutfit || "MAID");
                setCurrentBgmMode("DAILY");
                setDynamicBackgroundUrl(null); // AI 생성 배경 클리어
                // [Phase 4.2] 승급 이벤트 상태 초기화
                setPromotionOverlay(null);
                setPromotionResult(null);
                // [Phase 4.3] 엔딩 상태 초기화
                setEndingTrigger(null);
                setEndingData(null);
                // [Phase 5.5] 상태창 초기화
                setCharacterStats({
                  intimacy: 0, affection: 0, dependency: 0, playfulness: 0, trust: 0,
                  lust: 0, corruption: 0, obsession: 0,
                });
                setDynamicRelationTag("낯선 사람");
                setCharacterThought(null);
                setShowStatusPanel(false);
                setLatestStatChanges(null);
                setShowEndingCredits(false);
                setCurrentInnerThought(null);
                setHasInnerThought(false);
                setThoughtUnlocked(false);
                setCurrentAssistantLogId(null);
                // [Phase 4 Fix] 히스토리 페이지네이션 초기화
                setHistoryPage(1);
                setHasMoreHistory(false);
                setEventStatus(null);
                setEventActive(false);
              setIsObserverEvent(false); // [Issue #3 Fix]
                setNpcSpeaker(null);
                setCurrentSpeaker(null);
                // [Fix] Energy re-sync - restore from server after clear
                try {
                    const freshUser = await api.get("/users/me");
                    if (freshUser.data.energy !== undefined) setEnergy(freshUser.data.energy);
                    if (freshUser.data.freeEnergy !== undefined) setFreeEnergy(freshUser.data.freeEnergy);
                    if (freshUser.data.paidEnergy !== undefined) setPaidEnergy(freshUser.data.paidEnergy);
                } catch (_) { /* ignore energy sync failure */ }
                // [2026-09-11] 초기화 = 처음부터 다시 — 서버가 현재 프로필을 재적용하므로
                //   설정창 표시도 새 스냅샷으로 맞춘다(종전엔 첫 생성 시점 값이 그대로 남았다).
                try {
                    const freshRoom = await api.get(`/chat/rooms/${roomId}`);
                    setRoomInfo(freshRoom.data);
                    setRoomPersona(freshRoom.data.userPersona || "");
                } catch (_) { /* 표시 갱신 실패는 초기화 자체를 되돌리지 않는다 */ }
                showToast("초기화되었습니다. 새로운 만남을 시작합니다.", "success");
                closeConfirm();
                
                // [Phase 5 Fix] initCalledRef 리셋하여 인트로 재실행 허용
                initCalledRef.current = null;
                // 초기화 후 인트로 다시 시작
                startIntroSequence(roomId, roomInfo);

            } catch (err) {
                showToast("오류가 발생했습니다.", "error");
                closeConfirm();
            }
        },
        'danger'
    );
  };

  const handleLogout = () => {
      openConfirm(
          "로그아웃 하시겠습니까?",
          async () => {
              await logout();
              window.location.href = "/login";
          },
          'info'
      );
  };

  // ━━━ [Phase 4 Fix] 히스토리 무한 스크롤 핸들러 ━━━
  const handleHistoryScroll = useCallback(async (e) => {
    const container = e.target;
    // 상단 50px 이내에 도달하면 다음 페이지 로드
    if (container.scrollTop > 50 || !hasMoreHistory || historyLoading) return;

    setHistoryLoading(true);
    const prevScrollHeight = container.scrollHeight;

    try {
      const res = await api.get(`/chat/rooms/${roomId}/logs?page=${historyPage}&size=50`);
      const olderLogs = (res.data?.content || []).reverse();

      if (olderLogs.length === 0) {
        setHasMoreHistory(false);
      } else {
        // [리플레이 E7] 과거 페이지도 씬별 분리 복원 — raw 로그가 그대로 붙으면 그 구간의
        // 씬 마커 매핑·화자·감정·리플레이가 전부 뭉개지던 잠재 결함의 동반 픽스.
        const expandedOlder = [];
        for (const log of olderLogs) {
          expandedOlder.push(...expandLogWithScenes(log));
        }
        setMessages(prev => [...expandedOlder, ...prev]);
        setHistoryPage(prev => prev + 1);
        setHasMoreHistory(olderLogs.length >= 50);

        // 스크롤 위치 보정: 새로 추가된 높이만큼 아래로 밀어서 시각적 위치 유지
        requestAnimationFrame(() => {
          const newScrollHeight = container.scrollHeight;
          container.scrollTop = newScrollHeight - prevScrollHeight;
        });
      }
    } catch (err) {
      console.error("Failed to load more history:", err);
    } finally {
      setHistoryLoading(false);
    }
  }, [roomId, historyPage, hasMoreHistory, historyLoading, expandLogWithScenes]);

  // ━━━ [채팅 무대 4단계] 무대 연출(감정 몸짓·기호·빛)을 페이지가 쥔다 — 빛을 배경 바로 위에 깔고, 이름표가 같은 감정색을 쓴다 ━━━
  const stageNpc = replayView ? replayView.npcSpeaker : npcSpeaker;
  const stagePerf = useEmotionPerformance({
    emotion: replayView ? replayView.emotion : displayedEmotion,
    mode: stageUi && !stageNpc ? "full" : "off", // CharacterDisplay의 castV2와 같은 조건(슬러그가 비면 그쪽이 기본 캐릭터를 세운다)
  });
  // 곧 보여 줄 장면의 표정 그림을 미리 받는다 — 장면이 넘어갈 때 그림과 감정 연출이 함께 시작하게(docs/70 M-16).
  useSpritePreload(stageUi ? sceneQueue.slice(0, 3).map((sc) => (
    !sc?.emotion || (sc.speaker && sc.speaker !== roomInfo?.characterName) ? null : spriteUrlFor({
      characterSlug: roomInfo?.characterSlug,
      outfit: sc.outfit || currentOutfit,
      emotion: sc.emotion,
      defaultImageUrl: roomInfo?.defaultImageUrl,
      expressionImageUrl: sc.expressionImageUrl,
    })
  )) : []);
  // 방금 내가 보낸 말 — 과거 장면을 다시 볼 때는 보이지 않는다
  const stageAvatarUrl = /^https?:\/\//i.test(roomInfo?.defaultImageUrl || "")
    ? roomInfo.defaultImageUrl
    : resolveCharacterImage(roomInfo?.characterSlug, roomInfo?.defaultOutfit, "NEUTRAL");
  // 지난 대화의 씬 일러 표시 자리(메시지 순번 → 씬). 운영 패널이 열릴 때마다 계산하던 것과 같은 함수.
  const stageSceneMarkers = useMemo(
    () => (stageUi && showHistory ? buildSceneHistoryIndex(messages, sceneStage.historyScenes).markersByMessageIndex : null),
    [stageUi, showHistory, messages, sceneStage.historyScenes],
  );
  const stageLastUserText = useMemo(() => {
    if (!stageUi || replayView) return "";
    const last = messages.findLast?.((m) => m.role === 'USER');
    return last?.cleanContent || "";
  }, [stageUi, replayView, messages]);

  if (entryLoadError || !roomInfo || (isLoading && introStep !== 'door')) {
    return <EntryPreparation error={entryLoadError} onRetry={() => window.location.reload()} onLeave={() => navigate('/')} />;
  }

  return (
    <div className="relative w-full h-screen font-sans overflow-hidden bg-gray-900">
      
      {/* [Phase 4] Dynamic Background */}
      <BackgroundDisplay 
        location={replayView ? replayView.location : currentLocation} 
        time={replayView ? replayView.time : currentTime} 
        characterSlug={roomInfo?.characterSlug}
        /* [aichat E-1.9 잔여] 리플레이 중에는 동적 배경 URL도 함께 끊는다.
           V1 후보 순서가 `동적 URL이 1순위 → enum 정적 경로`라, AI 장소 전환을 한 번이라도
           겪은 방(init에서 currentDynamicBgUrl 복원)은 동적 URL이 늘 채워져 있어
           location만 되돌려 봐야 **아무 효과가 없었다** — 404가 나야만 enum으로 넘어간다.
           씬 컨텍스트에 그 시점의 배경 URL이 없으므로 정적 경로로 떨어뜨리는 것이 최선이다. */
        dynamicBackgroundUrl={replayView ? null : dynamicBackgroundUrl}
      />
      {stageUi && <StageTint perf={stagePerf} />}

      {/* [Phase 4] Audio Engine (BGM + Ambience + SFX) */}
      <AudioEngine 
        bgmMode={currentBgmMode}
        /* [적대적 검토] 오디오는 리플레이 범위 밖이다 — location prop은 AudioEngine에서
           순수 표시값이 아니라 **부수효과 트리거**다: [location]이 바뀌면 장소 전환 SFX를
           1회 재생하고 앰비언스를 800ms 페이드아웃+1000ms 페이드인으로 교체한다.
           셰브론으로 과거 씬을 훑을 때마다 문소리가 울리고 앰비언스가 크로스페이드된다.
           E-1.9 커밋이 BGM은 "끊김·재생 위치" 때문에 명시 제외해 놓고 같은 문제가
           SFX·앰비언스로 들어간 비대칭이라, 라이브 값으로 되돌린다. */
        location={showEndingCredits ? null : currentLocation}
        time={currentTime}
        masterVolume={bgmVolume} ducked={voice.playback === 'playing'}
        isMuted={!isBgmPlaying}
        characterSlug={roomInfo?.characterSlug}
      />

      {introStep === 'door' && <EntryExperience
        key={roomId}
        title={roomInfo?.characterName}
        subtitle="지금, 우리만의 이야기가 시작됩니다"
        videoSrc={assetUrl(getIntroVideo({ characterSlug: roomInfo?.characterSlug }))}
        ready={openingReady}
        error={introError}
        onComplete={handleIntroVideoEnd}
        onRetry={() => startIntroSequence(roomId, roomInfo)}
        onLeave={() => navigate('/')}
      />}

      {/* ═══ 캐릭터 디스플레이 + 속마음 말풍선 ═══ */}
      <div className="absolute inset-0 z-0">
        <CharacterDisplay
          expressionImageUrl={replayView ? (replayView.scene.expressionImageUrl || null) : displayedExpressionUrl}
          emotion={replayView ? replayView.emotion : displayedEmotion}
          outfit={replayView ? replayView.outfit : currentOutfit}
          characterSlug={roomInfo?.characterSlug}
          defaultOutfit={roomInfo?.defaultOutfit}
          defaultImageUrl={roomInfo?.defaultImageUrl}
          npcSpeaker={replayView ? replayView.npcSpeaker : npcSpeaker}
          isNpcActive={replayView
            ? !!replayView.npcSpeaker
            : (currentSpeaker !== null && currentSpeaker !== roomInfo?.characterName)}
          portrait={isMobile}
          stageFx={stageUi}
          stagePerf={stageUi ? stagePerf : null}
          stageFoot={stageUi ? stageFoot : "plain"}
        />

        {/* [docs/09 A-2+A-3] 씬 일러 상주 무대 — 완료 일러가 있으면 스탠딩 무대를 덮고,
            씬이 없는 방(백엔드 플래그 off/기존 방)은 null 렌더로 기존 무대 그대로.
            속마음 버블·HUD·DialogueBox(z-20)는 이 레이어 위에서 그대로 동작.
            [리플레이] 리플레이 중엔 언마운트 — 스탠딩 재현이 주인공(일러는 마커 썸네일로 점프). */}
        {!replay.isReplaying && !stageUi && <SceneIllustrationStage stage={sceneStage} portrait={isMobile} />}
        {!replay.isReplaying && stageUi && (
          <>
            <SceneLayer stage={sceneStage} mobile={isMobile} origin={sceneOrigin} onOriginUsed={clearSceneOrigin} />
            <SceneDock
              stage={sceneStage}
              mobile={isMobile}
              onOpen={(rect) => {
                setSceneOrigin(rect);
                if (rect) sceneStage.goLatest();
                sceneStage.show();
              }}
            />
          </>
        )}

        {/* [Phase 5.5-IT] 속마음 말풍선 — CharacterDisplay 위에 오버레이 */}
        <ThoughtBubbleComp
          mobile={isMobile}
          visible={hasInnerThought && !thoughtUnlocked}
          onUnlock={handleUnlockInnerThought}
          isUnlocking={isUnlockingThought}
          unlocked={thoughtUnlocked}
        />
      </div>

       {/* ═══ [Phase 5.5-P] Biometric Status Panel (좌측 전체 활용) ═══ */}
      {!stageUi && <BiometricStatusPanel
        isOpen={showStatusPanel}
        onClose={() => setShowStatusPanel(false)}
        excludeRef={statusToggleRef}
        stats={characterStats}
        emotion={displayedEmotion}
        dynamicRelationTag={dynamicRelationTag}
        characterThought={characterThought}
        characterName={roomInfo?.characterName || "캐릭터"}
        statusLevel={roomInfo?.statusLevel || "STRANGER"}
        isSecretMode={roomInfo?.secretModeActive}
        chatMode={roomInfo?.chatMode}
        /* [docs/19 §F D-26] 시크릿 업셀 배선 — 이 prop을 넘기는 호출부가 저장소 전체 0건이라
           상태창 '봉인' 카드 CTA가 영구 비활성이었다. docs/16이 핵심 BM으로 지정한 시크릿의
           인게임 진입점이 통째로 죽어 있었다. 미전달 시 패널은 안내형 폴백으로 떨어진다. */
        onUnlockSecret={() => { setShowStatusPanel(false); setStoreInitialTab("secret"); setShowStore(true); }}
        /* [docs/19 §F D-32-2] 히로인 전환 시 '직전 턴 ↑↓' 추세가 다른 캐릭터 값과 비교되는 것을 막는 식별자 */
        characterId={roomInfo?.characterId}
      />}
      {/* [채팅 무대 5단계] 관계 보기 · 프로필 · 지난 대화 · 승급 연출 — 값과 핸들러는 위 운영 패널과 같은 것을 넘긴다 */}
      {stageUi && (
        <RelationPanel
          open={showStatusPanel}
          onClose={() => setShowStatusPanel(false)}
          stats={characterStats}
          emotion={displayedEmotion}
          characterThought={characterThought}
          characterId={roomInfo?.characterId}
          characterName={roomInfo?.characterName || "캐릭터"}
          avatarUrl={stageAvatarUrl}
          statusLevel={roomInfo?.statusLevel || "STRANGER"}
          isSecretMode={roomInfo?.secretModeActive}
          onUnlockSecret={() => { setShowStatusPanel(false); setStoreInitialTab("secret"); setShowStore(true); }}
          onOpenProfile={roomInfo?.characterId ? () => { sfx.click(); setShowStatusPanel(false); setShowProfile(true); } : undefined}
        />
      )}
      {stageUi && (
        <ProfilePanel
          open={showProfile}
          onClose={() => setShowProfile(false)}
          characterId={roomInfo?.characterId}
          onOpenRelation={() => { sfx.click(); setShowProfile(false); setShowStatusPanel(true); }}
        />
      )}
      {stageUi && (
        <HistoryPanel
          open={showHistory}
          onClose={() => { sfx.click(); setShowHistory(false); }}
          messages={messages}
          characterName={roomInfo?.characterName || "캐릭터"}
          accent={specOf(displayedEmotion).color}
          loadingMore={historyLoading}
          hasMore={hasMoreHistory}
          onScroll={handleHistoryScroll}
          endRef={logsEndRef}
          sceneMarkers={stageSceneMarkers}
          onJumpScene={(ordinal) => {
            sfx.click();
            replay.exit(); // 다시 보기 중에는 그림 무대가 내려가 있다 — 먼저 지금 장면으로 돌아온다(운영과 같은 순서)
            sceneStage.goToTurn(ordinal ?? Number.POSITIVE_INFINITY);
            setShowHistory(false);
          }}
          onReplay={(idx) => { sfx.click(); if (replay.enter(idx)) setShowHistory(false); }}
          onUnlockThought={async (msg) => {
            try {
              const res = await api.post(`/chat/rooms/${roomId}/logs/${msg.logId}/unlock-thought`);
              setMessages((prev) => prev.map((m) => (m.logId === msg.logId ? { ...m, innerThought: res.data.innerThought, thoughtUnlocked: true } : m)));
              setEnergy((prev) => Math.max(0, prev - 1));
              showToast("💭 속마음이 해금되었습니다!", "success");
            } catch {
              showToast("해금에 실패했습니다.", "error");
            }
          }}
          onRate={(logId, rating) => handleRateLog(logId, rating)}
          onReport={(msg) => setReportModal({ logId: msg.logId, message: msg.content, speaker: roomInfo?.characterName })}
          onDelete={handleDeleteLog}
          ending={roomInfo?.endingReached ? { title: roomInfo?.endingTitle, onReplay: retryEnding } : null}
          onClearAll={handleClearHistory}
        />
      )}
      {stageUi && (
        <PromotionCeremony
          result={promotionOverlay === 'SUCCESS' ? promotionResult : null}
          characterName={roomInfo?.characterName || "캐릭터"}
          onClose={dismissPromotionOverlay}
        />
      )}


      <VoiceConfirmDialog voice={voice} />
      {isMobile && !stageUi && <div className="absolute top-6 right-[4.5rem] z-50"><VoiceModeToggle voice={voice} /></div>}
      {/* Top Buttons */}
      {/* [Phase B · 단계3] 데스크톱은 기존 클러스터 그대로, 모바일은 ⋯ 오버플로 → 메뉴 시트 */}
      {stageUi ? null : isMobile ? (
        <button
          onClick={() => { sfx.wooshLight(); setMobileMenuOpen(true); }}
          aria-label="메뉴"
          className="absolute top-6 right-4 z-50 w-11 h-11 flex items-center justify-center rounded-full bg-black/40 backdrop-blur-md text-white/80 border border-white/10 shadow-lg active:scale-95 transition"
        >
          <MoreHorizontal size={20} />
          {roomInfo?.secretModeActive && (
            <span className="absolute top-0 right-0 w-3 h-3 bg-red-500 rounded-full border-2 border-black/50" />
          )}
        </button>
      ) : (
      <div className="absolute top-6 right-6 z-50 flex items-center gap-3">
        {/* 💎 상점 */}
        <button
          onClick={() => {
            setStoreInitialTab("energy");
            sfx.click();
            setShowStore(true);
          }}
          className="p-3 rounded-full bg-black/40 backdrop-blur-md text-amber-400/70 hover:text-amber-300 hover:bg-black/60 transition border border-white/10 shadow-lg"
          title="루시드 부띠끄"
        >
          <Gem size={20} />
        </button>

        <VoiceModeToggle voice={voice} />
        {/* 🚀 Boost Toggle */}
        <BoostToggle
          boostMode={boostMode}
          isSubscriber={isSubscriber}
          onToggle={(v) => setBoostMode(v)}
          onOpenStore={() => {
            setStoreInitialTab("pass");
            setShowStore(true);
          }}
          compact
        />

        <button 
            onClick={toggleBgm}
            className={`p-3 rounded-full backdrop-blur-md transition shadow-lg border ${
                isBgmPlaying 
                ? 'bg-pink-500/20 border-pink-500/50 text-pink-300 hover:bg-pink-500/30' 
                : 'bg-black/40 border-white/10 text-gray-400 hover:bg-white/10'
            }`}
            title={isBgmPlaying ? "BGM 끄기" : "BGM 켜기"}
        >
            {isBgmPlaying ? <Music size={20} className="animate-pulse"/> : <VolumeX size={20} />}
        </button>

        <button 
            onClick={() => setShowSettings(true)}
            className="p-3 rounded-full bg-black/40 backdrop-blur-md text-white/80 hover:bg-white/20 transition border border-white/10 shadow-lg relative group"
            title="설정"
        >
            <Settings size={20} />
            {roomInfo?.secretModeActive && <span className="absolute top-0 right-0 w-3 h-3 bg-red-500 rounded-full border-2 border-black/50" />}
        </button>

        <button
            onClick={() => setShowHistory(true)}
            className="p-3 rounded-full bg-black/40 backdrop-blur-md text-white/80 hover:bg-white/20 transition border border-white/10 shadow-lg"
            title="지난 대화"
        >
            <MessageSquare size={20} />
        </button>

        {/* [Phase 6] 도움말 · 문의 */}
        <HelpButton className="relative p-3 rounded-full bg-black/40 backdrop-blur-md text-white/80 hover:bg-white/20 transition border border-white/10 shadow-lg" iconSize={20} />
      </div>
      )}

      {/* [2026-08-07 디오라마 이식] 리플레이 컨트롤 — 루트 레벨 마운트(딤 z-10 < 대사창 z-20 < 컨트롤 z-30) */}
      <SceneReplayOverlay replay={replay} portrait={isMobile} />

      {introStep === 'none' && <DialogueComp
        sceneDraw={stageUi && sceneStage.featureEnabled && !showEndingCredits && !replay.isReplaying ? {
          cost: sceneStage.energyCost,
          busy: sceneStage.requesting || sceneStage.generating,
          drawn: !!sceneStage.alreadyDrawn,
          disabled: isTyping,
          onRequest: async () => {
            const result = await sceneStage.request();
            if (result.ok) setEnergy((prev) => Math.max(0, prev - sceneStage.energyCost));
          },
        } : null}
        lastUserText={stageLastUserText}
        nameColor={specOf(replayView ? replayView.emotion : displayedEmotion).color}
        statusLabel={statusKo(roomInfo?.statusLevel || "STRANGER")}
        voice={{ ...voice, sceneIndex: voiceScene?.sceneIndex }}
        mobile={isMobile}
        characterName={roomInfo?.characterName}
        scene={replayView ? replayView.scene : currentScene}
        onSend={handleSendMessage}
        isTyping={isTyping}
        affection={affection}
        energy={energy}
        onNextScene={replayView ? replay.next : handleNextScene}
        hasNextScene={replayView ? replay.canNext : sceneQueue.length > 0}
        nickname={userInfo.nickname}
        boostMode={boostMode}
        isSubscriber={isSubscriber}
        freeEnergyMax={freeEnergyMax}
        chatMode={roomInfo?.chatMode}
        onOpenStore={(tab) => { setStoreInitialTab(tab); setShowStore(true); }}
        emotion={displayedEmotion}
        onOpenStatusPanel={() => setShowStatusPanel(true)}
        statusToggleRef={statusToggleRef}
        // [Profile v1] PROFILE 버튼 — roomInfo 로드 전엔 진입점 비노출
        onOpenProfile={roomInfo?.characterId ? () => { sfx.click(); setShowProfile((v) => !v); } : null}
        profileToggleRef={profileToggleRef}
        statChanges={latestStatChanges}
        // [docs/19 §F D-32-1] 심박 보정 인자를 상태창과 동일하게 맞춘다 —
        // 미전달이면 DialogueBox가 secretOn=false·lust=0으로 파생해 같은 화면의 '심박' 두 개가 어긋난다.
        isSecretMode={roomInfo?.secretModeActive}
        lust={characterStats?.lust}
        // ── [Phase 5.5-Sep] 스토리 전용 props 모드 가드 ──
        // [리플레이 E13] 리플레이 중엔 속마음/이벤트 부가 UI 숨김 — 과거 씬은 열람 전용
        innerThought={replayView ? null : (isStoryMode ? currentInnerThought : null)}
        hasInnerThought={replayView ? false : (isStoryMode ? hasInnerThought : false)}
        thoughtUnlocked={isStoryMode ? thoughtUnlocked : false}
        topicConcluded={replayView ? false : (isStoryMode ? topicConcluded : false)}
        eventStatus={replayView ? null : (isStoryMode ? eventStatus : null)}
        isObserverEvent={isStoryMode ? isObserverEvent : false}
        onWatch={isStoryMode ? handleDirectorWatch : undefined}
        onTimeSkip={isStoryMode ? handleTimeSkip : undefined}
        speaker={replayView ? (replayView.scene.speaker || null) : (isStoryMode ? currentSpeaker : null)}
        awaitingFinalResult={awaitingFinalResult}
        freeEnergy={freeEnergy}
        paidEnergy={paidEnergy}
        onRequestDirector={handleRequestDirector}
        directorLoading={directorLoading}
      />}

      {/* [Profile v2] 캐릭터 프로필 — STATUS와 같은 맥락의 우측 사이드 패널. CTA는 "대화로 돌아가기"(닫기) */}
      {!stageUi && <CharacterProfileView
        characterId={roomInfo?.characterId}
        variant="panel"
        open={showProfile}
        onClose={() => setShowProfile(false)}
        onStartChat={null}
        excludeRef={profileToggleRef}
      />}

      {/* [Phase B · 단계3] 모바일 오버플로 메뉴 시트 — 기존 상태/핸들러만 호출 */}
      {isMobile && !stageUi && (
        <StoryV2MobileMenuSheet
          open={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          isBgmPlaying={isBgmPlaying}
          onToggleBgm={toggleBgm}
          onOpenStore={(tab) => { setStoreInitialTab(tab); setShowStore(true); }}
          onOpenSettings={() => setShowSettings(true)}
          onOpenHistory={() => setShowHistory(true)}
          secretModeActive={roomInfo?.secretModeActive}
        />
      )}

      {/* ================= Event Selection Modal (3-Branch) ================= */}
      <AnimatePresence>
        {eventOptions && (
            <motion.div
                key="event-options"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22 }}
                className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                {/* 바탕이 먼저 어두워지고 카드가 아래에서 올라온다 — 종전엔 바탕이 한 번에 켜졌다(docs/70 M-16) */}
                <motion.div 
                    initial={{ scale: 0.94, opacity: 0, y: 28 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    exit={{ scale: 0.96, opacity: 0, y: 12, transition: { duration: 0.16 } }}
                    transition={{ type: "spring", stiffness: 260, damping: 26, delay: 0.06 }}
                    className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-3 gap-4"
                >
                    {eventOptions.map((opt, idx) => {
                        const isLocked = opt.type === 'SECRET' && !roomInfo?.secretModeActive;
                        const isNoEnergy = energy < opt.energyCost;
                        
                        return (
                            <button
                                key={idx}
                                onClick={() => !isLocked && !isNoEnergy && handleSelectEvent(opt, idx)}
                                disabled={isLocked || isNoEnergy}
                                className={`relative group h-[400px] rounded-2xl border overflow-hidden transition-all duration-300 flex flex-col items-center justify-center p-6 text-center
                                    ${opt.type === 'SECRET' 
                                        ? 'border-red-500/50 bg-gradient-to-b from-red-900/80 to-black/80 hover:scale-105 hover:border-red-400 hover:shadow-[0_0_30px_rgba(220,38,38,0.5)]' 
                                        : opt.type === 'AFFECTION'
                                            ? 'border-pink-500/50 bg-gradient-to-b from-pink-900/80 to-black/80 hover:scale-105 hover:border-pink-400 hover:shadow-[0_0_30px_rgba(236,72,153,0.5)]'
                                            : 'border-indigo-500/50 bg-gradient-to-b from-indigo-900/80 to-black/80 hover:scale-105 hover:border-indigo-400 hover:shadow-[0_0_30px_rgba(99,102,241,0.5)]'
                                    }
                                    ${(isLocked || isNoEnergy) ? 'opacity-50 grayscale cursor-not-allowed hover:scale-100' : ''}
                                `}
                            >
                                {/* Icon & Title */}
                                <div className="mb-4">
                                    {opt.type === 'SECRET' ? <Sparkles size={40} className="text-red-400 animate-pulse"/> :
                                     opt.type === 'AFFECTION' ? <Sparkles size={40} className="text-pink-400"/> :
                                     <Zap size={40} className="text-indigo-400"/>}
                                </div>
                                
                                <h3 className={`text-xl font-bold mb-2 ${
                                    opt.type === 'SECRET' ? 'text-red-100' : opt.type === 'AFFECTION' ? 'text-pink-100' : 'text-indigo-100'
                                }`}>
                                    {opt.summary}
                                </h3>

                                {/* Secret Lock Mask */}
                                {isLocked ? (
                                    <div className="absolute inset-0 backdrop-blur-md flex flex-col items-center justify-center bg-black/40 z-10">
                                        <Lock size={48} className="text-gray-400 mb-2"/>
                                        <span className="text-gray-300 font-bold text-sm">Secret Mode Only</span>
                                    </div>
                                ) : (
                                    <p className="text-sm text-gray-300 line-clamp-4 leading-relaxed mb-6">
                                        {opt.detail}
                                    </p>
                                )}

                                {/* Cost Badge */}
                                <div className={`px-4 py-1.5 rounded-full text-xs font-bold border flex items-center gap-1
                                    ${isNoEnergy ? 'bg-gray-700 text-gray-400 border-gray-600' : 
                                      'bg-black/50 text-white border-white/20'}`}>
                                    <Zap size={12} className={isNoEnergy ? "text-gray-500" : "text-yellow-400"} fill={isNoEnergy ? "none" : "currentColor"} />
                                    Cost: {opt.energyCost}
                                </div>

                                {isNoEnergy && <span className="text-red-400 text-xs mt-2 font-bold">에너지 부족!</span>}
                            </button>
                        )
                    })}
                </motion.div>
                
                {/* Close Modal (Background Click) */}
                <div className="absolute inset-0 -z-10" onClick={() => setEventOptions(null)} />
            </motion.div>
        )}
      </AnimatePresence>

      {/* [v3] DirectorInterlude 제거 — 투명 디렉터 패턴으로 대체 */}


      {/* ━━━━━━━ [Phase 5] PROMOTION SUCCESS Overlay ━━━━━━━ */}
      <AnimatePresence>
        {!stageUi && promotionOverlay === 'SUCCESS' && promotionResult && (() => {
          const rc = getRelationColor(promotionResult.targetRelation);
          return (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/85 backdrop-blur-lg"
            onClick={dismissPromotionOverlay}
          >
            {/* 축하 컨페티 */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              {[...Array(40)].map((_, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: '-10vh', x: `${Math.random() * 100}vw`, rotate: 0 }}
                  animate={{ opacity: [0, 1, 0], y: '110vh', rotate: 360 * (Math.random() > 0.5 ? 1 : -1) }}
                  transition={{ duration: 3 + Math.random() * 3, delay: Math.random() * 2, repeat: Infinity }}
                  className={`absolute rounded-sm ${
                    i % 5 === 0 ? 'w-2 h-3 bg-yellow-400' :
                    i % 5 === 1 ? 'w-1.5 h-2.5 bg-pink-400' :
                    i % 5 === 2 ? 'w-2 h-2 bg-indigo-400' :
                    i % 5 === 3 ? 'w-1 h-3 bg-emerald-400' :
                    'w-2.5 h-1 bg-white/80'
                  }`}
                />
              ))}
            </div>

            <div className="text-center max-w-md mx-auto px-6">
              <motion.div
                initial={{ scale: 0, rotate: -180 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 200, delay: 0.3 }}
                className="mx-auto mb-6"
              >
                <div className={`w-24 h-24 rounded-full bg-gradient-to-br ${rc.bg} flex items-center justify-center shadow-2xl ${rc.glow} ring-4 ring-white/20`}>
                  <Crown size={44} className="text-white" />
                </div>
              </motion.div>

              <motion.p
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6 }}
                className="text-yellow-400 text-sm tracking-[0.3em] uppercase font-bold mb-2"
              >
                Relationship Up
              </motion.p>

              <motion.h2
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.8 }}
                className="text-3xl font-bold text-white mb-1"
              >
                {promotionResult.targetDisplayName}
              </motion.h2>

              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 1.0 }}
                className="text-gray-400 text-sm mb-8"
              >
                {roomInfo?.characterName || "캐릭터"}와의 관계가 깊어졌습니다
              </motion.p>

              {/* 해금 카드 */}
              {promotionResult.unlocks && promotionResult.unlocks.length > 0 && (
                <div className="space-y-3 mb-8">
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 1.2 }}
                    className="text-xs text-gray-500 uppercase tracking-widest mb-4"
                  >
                    New Unlocks
                  </motion.p>
                  {promotionResult.unlocks.map((unlock, idx) => (
                    <motion.div
                      key={idx}
                      initial={{ opacity: 0, x: -30 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 1.4 + idx * 0.25, type: "spring", stiffness: 200 }}
                      className={`flex items-center gap-4 px-5 py-3.5 rounded-xl border bg-white/5 backdrop-blur-sm ${rc.border}`}
                    >
                      <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${rc.bg} flex items-center justify-center shadow-md text-white`}>
                        {getUnlockIcon(unlock.type)}
                      </div>
                      <div className="flex-1 text-left">
                        <span className="text-[10px] text-gray-500 uppercase">
                          {unlock.type === 'LOCATION' ? '장소 해금' : '복장 해금'}
                        </span>
                        <p className="text-white font-bold text-sm">{unlock.displayName}</p>
                      </div>
                      <Unlock size={16} className={rc.text} />
                    </motion.div>
                  ))}
                </div>
              )}

              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.4 }}
                transition={{ delay: 2.0 + (promotionResult.unlocks?.length || 0) * 0.25 }}
                className="text-xs text-gray-500"
              >
                화면을 터치하여 계속
              </motion.p>
            </div>
          </motion.div>
          );
        })()}
      </AnimatePresence>


      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
            <motion.div
                initial={{ opacity: 0, y: -20, x: "-50%" }}
                animate={{ opacity: 1, y: 0, x: "-50%" }}
                exit={{ opacity: 0, y: -20, x: "-50%" }}
                className={`fixed top-10 left-1/2 z-[100] px-6 py-3 rounded-full backdrop-blur-xl shadow-2xl border flex items-center gap-3 min-w-[300px] justify-center
                    ${toast.type === 'error' ? 'bg-red-900/80 border-red-500/50 text-red-100' : 
                      toast.type === 'success' ? 'bg-green-900/80 border-green-500/50 text-green-100' :
                      'bg-indigo-900/80 border-indigo-500/50 text-indigo-100'}`}
            >
                {toast.type === 'error' ? <AlertTriangle size={18}/> : 
                 toast.type === 'success' ? <CheckCircle size={18}/> : <Info size={18}/>}
                <span className="text-sm font-medium">{toast.message}</span>
            </motion.div>
        )}
      </AnimatePresence>

      {/* Confirm Modal */}
      <AnimatePresence>
        {confirmModal && (
            <div {...(stageUi ? STAGE_MODAL_PROPS : null)} className="fixed inset-0 z-[110] flex items-center justify-center p-4">
                <motion.div 
                    initial={{ opacity: 0 }} 
                    animate={{ opacity: 1 }} 
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 bg-black/80 backdrop-blur-sm"
                    onClick={closeConfirm}
                />
                <motion.div 
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.9, opacity: 0 }}
                    className="relative bg-[#1a1a24] border border-white/10 p-8 rounded-2xl w-full max-w-sm shadow-2xl overflow-hidden"
                >
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-indigo-500 to-transparent opacity-50"/>
                    <h3 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                        {confirmModal.type === 'danger' ? <AlertTriangle className="text-rose-500"/> : <Info className="text-indigo-400"/>}
                        확인
                    </h3>
                    <p className="text-gray-300 mb-8 whitespace-pre-wrap leading-relaxed">
                        {confirmModal.message}
                    </p>
                    <div className="flex gap-3 justify-end">
                        <button 
                            onClick={closeConfirm}
                            className="px-5 py-2.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition text-sm font-medium"
                        >
                            취소
                        </button>
                        <button 
                            onClick={confirmModal.onConfirm}
                            className={`px-6 py-2.5 rounded-lg text-white text-sm font-bold shadow-lg transition transform active:scale-95
                                ${confirmModal.type === 'danger' 
                                    ? 'bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500' 
                                    : 'bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500'}`}
                        >
                            확인
                        </button>
                    </div>
                </motion.div>
            </div>
        )}
      </AnimatePresence>

      {/* [Phase 4.4] 이스터에그 시각 효과 오버레이 */}
      <EasterEggEffects
        activeEffect={easterEggEffect}
        onEffectEnd={handleEasterEggEnd}
        characterSlug={roomInfo?.characterSlug}
      />

      {/* [Phase 4.4] 업적 획득 모달 */}
      <AchievementUnlockModal
        achievement={achievementModal}
        onClose={() => setAchievementModal(null)}
      />

      {/* [Phase 4.4] 업적 갤러리 (설정 위에 오버레이) */}
      <AnimatePresence>
        {showAchievements && (
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "tween", duration: 0.3, ease: "easeOut" }}
            className="fixed inset-y-0 right-0 w-full md:w-[420px] bg-black/95 backdrop-blur-2xl z-[55] shadow-2xl border-l border-white/10 flex flex-col"
          >
            <AchievementGallery onClose={() => setShowAchievements(false)} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* [Phase 4 Fix] 로비 복귀 버튼 */}
      {!stageUi && (
      <button
        onClick={() => navigate("/")}
        className="absolute top-6 left-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-full bg-black/40 backdrop-blur-md hover:bg-white/15 transition border border-white/10 shadow-lg group"
        title="로비로 돌아가기"
      >
        <ChevronLeft size={18} className="text-white/70 group-hover:text-white transition" />
        <span className="text-xs text-white/50 group-hover:text-white/80 transition hidden sm:inline">Lobby</span>
      </button>
      )}


      {/* ═══ [채팅 무대 3단계] 상단 바 + 메뉴 — ?stage=1 일 때만. 기존 상태·핸들러를 그대로 부른다 ═══ */}
      {stageUi && introStep !== 'door' && (
        <StageTopBar
          mobile={isMobile}
          onBack={() => navigate("/")}
          title={roomInfo?.characterName}
          subtitle="프로필 보기"
          whoLabel={`${roomInfo?.characterName || "캐릭터"} 프로필 보기`}
          avatarUrl={stageAvatarUrl}
          whoOpen={showProfile}
          onOpenWho={roomInfo?.characterId ? () => { sfx.click(); setShowProfile(true); } : undefined}
          energy={energy}
          paidEnergy={paidEnergy}
          onOpenEnergy={() => { sfx.click(); setStoreInitialTab("energy"); setShowStore(true); }}
          onOpenHistory={() => setShowHistory(true)}
          onOpenMenu={() => { sfx.wooshLight(); setShowSettings(true); }}
          menuDot={!!roomInfo?.secretModeActive}
        />
      )}
      {stageUi && (
        <StageMenuSheet
          open={showSettings}
          onClose={() => setShowSettings(false)}
          nav={{
            characterName: roomInfo?.characterName,
            onProfile: roomInfo?.characterId ? () => setShowProfile(true) : undefined,
            onRelation: () => setShowStatusPanel(true),
            relationValue: dynamicRelationTag || undefined,
            onHistory: () => setShowHistory(true),
            onGallery: () => setShowIllustGallery(true),
            onAchievements: () => setShowAchievements(true),
          }}
          voice={voice}
          bgm={{ playing: isBgmPlaying, onToggle: toggleBgm, volume: bgmVolume, onVolume: setBgmVolume }}
          boost={{ on: boostMode, isSubscriber, onToggle: (v) => setBoostMode(v), onOpenStore: () => { setStoreInitialTab("pass"); setShowStore(true); } }}
          store={{ energy, freeEnergy, paidEnergy, freeEnergyMax, onOpen: (tab) => { setStoreInitialTab(tab); setShowStore(true); } }}
          secret={{ active: !!roomInfo?.secretModeActive, onToggle: () => (roomInfo?.secretModeActive ? toggleSecretMode() : setShowSecretFlow(true)) }}
          account={{
            nickname: userInfo.nickname,
            onNickname: (v) => setUserInfo({ ...userInfo, nickname: v }),
            onSave: handleUpdateProfile,
            saving: isSavingProfile,
            callName: roomInfo?.userNickname,
            persona: roomPersona,
            personaEmpty: "이 대화에 적용된 소개가 없어요. 보관함에서 프로필을 채운 뒤 아래로 적용하세요.",
            onRefreshPersona: handleRefreshPersona,
            refreshing: isRefreshingPersona,
            personaNote: "대화는 그대로 두고 페르소나만 지금 프로필로 바꿉니다. (편집은 보관함 › 페르소나)",
          }}
          footer={{ onLogout: handleLogout }}
        />
      )}

      {/* Settings Modal */}
      <AnimatePresence>
        {showSettings && !stageUi && (
            <motion.div 
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%" }}
                transition={{ type: "tween", duration: 0.3, ease: "easeOut" }}
                className="fixed inset-y-0 right-0 w-full md:w-[420px] bg-black/95 backdrop-blur-2xl z-50 shadow-2xl border-l border-white/10 flex flex-col"
            >
                {/* Header */}
                <div className={`flex justify-between items-center p-6 border-b transition-colors duration-500 ${roomInfo?.secretModeActive ? 'border-red-900/50 bg-red-950/20' : 'border-white/10 bg-white/5'}`}>
                    <h2 className={`text-xl font-bold flex items-center gap-2 ${roomInfo?.secretModeActive ? 'text-red-400' : 'text-white'}`}>
                        {roomInfo?.secretModeActive ? <Unlock size={20}/> : <Settings size={20} className="text-indigo-400"/>}
                        {roomInfo?.secretModeActive ? "Secret Settings" : "Settings"}
                    </h2>
                    <button onClick={() => { sfx.click(); setShowSettings(false); }} className="p-2 rounded-full hover:bg-white/10 transition">
                        <X size={24} className="text-white/70" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-8 custom-scrollbar pb-32">
                    
                    {/* 1. User Settings */}
                    <section>
                        <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                            <UserIcon size={16}/> User Profile
                        </h3>
                        <div className="space-y-4">
                            <div>
                                {/* [2026-09-11] 이름 소스가 둘이라 유저가 '고쳤는데 어떤 데선 안 바뀐다'고
                                    느끼던 자리 — 여긴 계정 닉네임(로비 표시)이고, 캐릭터 호칭은
                                    보관함 › 페르소나의 '이름'이 정본임을 라벨로 갈라 놓는다. */}
                                <label className="block text-xs text-gray-500 mb-1">계정 닉네임 <span className="text-white/25">(로비 표시용)</span></label>
                                <div className="relative">
                                  <input 
                                      type="text" 
                                      value={userInfo.nickname}
                                      maxLength={20}
                                      onChange={(e) => {
                                        if (e.target.value.length <= 20) setUserInfo({...userInfo, nickname: e.target.value});
                                      }}
                                      className={`w-full bg-white/5 border rounded-lg px-4 py-3 text-white outline-none transition
                                        ${userInfo.nickname.length >= 20 ? 'border-rose-500/50 focus:border-rose-500/70' : 'border-white/10 focus:border-indigo-500/50'}`}
                                      placeholder="닉네임을 입력하세요"
                                  />
                                  {userInfo.nickname.length > 0 && (
                                    <span className={`absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-medium
                                      ${userInfo.nickname.length >= 20 ? 'text-rose-400' : 'text-white/20'}`}>
                                      {userInfo.nickname.length}/20
                                    </span>
                                  )}
                                </div>
                            </div>
                            
                            {/* [2026-09-11] 자유 모드는 페르소나를 풀어놓는다 — 이 방에 적용된 스냅샷을
                                보여주고, 프로필을 고쳤으면 여기서 바로 다시 적용할 수 있다. */}
                            <div className="relative">
                                <label className="block text-xs text-gray-500 mb-1">이 대화의 내 페르소나</label>
                                {roomInfo?.userNickname && (
                                  <p className="mb-1.5 text-[11px] text-white/40">
                                    캐릭터가 부르는 이름 · <span className="text-white/70 font-medium">{roomInfo.userNickname}</span>
                                  </p>
                                )}
                                <div className="w-full max-h-32 overflow-y-auto custom-scrollbar bg-white/5 border border-white/10 rounded-lg px-4 py-3 text-white/70 text-sm leading-relaxed whitespace-pre-wrap">
                                  {roomPersona || "이 대화에 적용된 소개가 없어요. 보관함에서 프로필을 채운 뒤 아래로 적용하세요."}
                                </div>
                                <button
                                    onClick={handleRefreshPersona}
                                    disabled={isRefreshingPersona}
                                    className="mt-2 w-full py-2 rounded-lg text-xs font-medium transition disabled:opacity-50
                                        bg-white/5 border border-white/10 text-white/70 hover:bg-white/10 hover:text-white"
                                >
                                    {isRefreshingPersona ? "적용 중…" : "현재 프로필 적용"}
                                </button>
                                <p className="mt-1.5 text-[10px] text-white/25">
                                  대화는 그대로 두고 페르소나만 지금 프로필로 바꿉니다. (편집은 보관함 › 페르소나)
                                </p>
                            </div>

                            <button 
                                onClick={handleUpdateProfile}
                                disabled={isSavingProfile}
                                className="w-full py-3 rounded-lg font-bold transition flex items-center justify-center gap-2 disabled:opacity-50
                                    bg-indigo-600 hover:bg-indigo-500 text-white"
                            >
                                <Save size={18} />
                                {isSavingProfile ? "Saving..." : "Save Profile Info"}
                            </button>
                        </div>
                    </section>

                    <div className="h-px bg-white/10" />

                    {/* 2. Game Settings */}
                    <section>
                        <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                            <Gamepad2 size={16}/> Game Options
                        </h3>
                        <div className="space-y-6">
                            {/* Secret Mode Toggle */}
                            {/* 🚀 Boost Mode Toggle */}
                            <BoostToggle
                              boostMode={boostMode}
                              isSubscriber={isSubscriber}
                              onToggle={(v) => setBoostMode(v)}
                              onOpenStore={() => {
                                setShowSettings(false);
                                setStoreInitialTab("pass");
                                setShowStore(true);
                              }}
                            />

                            {/* Secret Mode Toggle (Phase 5 Flow 연동) */}
                            <div className="flex items-center justify-between p-4 rounded-xl bg-white/5 border border-white/10 relative group">
                              <div className="flex flex-col">
                                <span className={`text-sm font-bold flex items-center gap-2 ${roomInfo?.secretModeActive ? 'text-red-400' : 'text-gray-300'}`}>
                                  Secret Mode (NSFW)
                                  {roomInfo?.secretModeActive && (
                                    <span className="text-[10px] bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded border border-red-500/30">
                                      ON
                                    </span>
                                  )}
                                </span>
                                <span className="text-xs text-gray-500 mt-1">
                                  대화의 모든 리미트를 해제합니다.
                                </span>
                              </div>

                              <button
                                onClick={() => {
                                  if (roomInfo?.secretModeActive) {
                                    toggleSecretMode();
                                  } else {
                                    setShowSecretFlow(true);
                                  }
                                }}
                                className={`w-12 h-7 rounded-full transition-colors duration-300 relative ${roomInfo?.secretModeActive ? 'bg-red-600' : 'bg-gray-700'}`}
                              >
                                <div
                                  className={`w-5 h-5 bg-white rounded-full shadow-md absolute top-1 left-1 transition-transform duration-300 ${
                                    roomInfo?.secretModeActive ? 'translate-x-5' : 'translate-x-0'
                                  }`}
                                />
                              </button>

                              {/* Tooltip */}
                              <div className="absolute right-0 bottom-full mb-3 w-64 bg-black/95 border border-red-500/30 p-4 rounded-xl text-xs text-gray-300
                                  opacity-0 group-hover:opacity-100 transition-opacity duration-200
                                  pointer-events-none z-50 shadow-2xl backdrop-blur-xl">
                                <p className="font-bold text-red-400 mb-2 text-sm flex items-center gap-2">
                                  <Lock size={14} /> Secret Mode란?
                                </p>
                                <p className="leading-relaxed text-gray-400 mb-2">
                                  캐릭터의 윤리적 제약을 해제하고 <span className="text-red-300 font-bold">자유로운 대화</span>가 가능해집니다.
                                </p>
                                <ul className="list-disc list-inside space-y-1 text-gray-500">
                                  <li>호감도가 더 쉽게 오릅니다.</li>
                                  <li>캐릭터의 윤리적 제약이 해제됩니다.</li>
                                  <li>성인 인증 + 해금권 구매 필요</li>
                                </ul>
                              </div>
                            </div>

                            {/* BGM Volume */}
                            <div className="space-y-4">
                              <div>
                                <div className="flex justify-between text-xs text-gray-400 mb-2">
                                  <span className="flex items-center gap-2">
                                    BGM Volume
                                    {bgmVolume === 0 && <span className="text-[10px] text-gray-500">(Muted)</span>}
                                  </span>
                                  <span>{Math.round(bgmVolume * 100)}%</span>
                                </div>

                                <input
                                  type="range"
                                  min={0}
                                  max={100}
                                  value={Math.round(bgmVolume * 100)}
                                  onChange={(e) => setBgmVolume(Number(e.target.value) / 100)}
                                  className="w-full accent-indigo-500"
                                />

                                <div className="mt-2 flex items-center justify-between">
                                  <button type="button" onClick={() => setBgmVolume(0)} className="text-[11px] text-gray-400 hover:text-white transition">Mute</button>
                                  <button type="button" onClick={() => setBgmVolume(0.5)} className="text-[11px] text-gray-400 hover:text-white transition">Reset</button>
                                  <button type="button" onClick={() => setBgmVolume(1)} className="text-[11px] text-gray-400 hover:text-white transition">Max</button>
                                </div>
                              </div>
                            </div>
                        </div>
                    </section>

                    <div className="h-px bg-white/10" />

                    <VoiceVolumeControl voice={voice} />
                    {/* 3. Achievements */}
                    <section>
                      <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                        <Award size={16} className="text-amber-400" /> Achievements
                      </h3>
                      <button
                        onClick={() => setShowAchievements(true)}
                        className="w-full flex items-center justify-between p-4 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition group"
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-2xl">🏆</span>
                          <div className="text-left">
                            <p className="text-sm text-amber-200 font-bold">업적 갤러리</p>
                            <p className="text-xs text-gray-500">수집한 업적과 이스터에그를 확인합니다.</p>
                          </div>
                        </div>
                        <ChevronRight size={16} className="text-white/20 group-hover:text-white/40 transition" />
                      </button>
                    </section>

                    <button onClick={() => { setShowSettings(false); setShowIllustGallery(true); }}
                      className="w-full flex items-center justify-between p-4 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition group"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">🎨</span>
                        <div className="text-left">
                          <p className="text-sm text-purple-200 font-bold">일러스트 갤러리</p>
                          <p className="text-xs text-gray-500">생성된 일러스트를 모아봅니다.</p>
                        </div>
                      </div>
                      <ChevronRight size={16} className="text-white/20 group-hover:text-white/40 transition" />
                    </button>
                </div>

                <div className="p-6 border-t border-white/10 bg-white/5">
                    <button 
                        onClick={handleLogout}
                        className="w-full py-3 rounded-lg border border-white/10 hover:bg-white/10 text-gray-300 transition flex items-center justify-center gap-2"
                    >
                        <LogOut size={18} />
                        Logout
                    </button>
                </div>
            </motion.div>
        )}
      </AnimatePresence>

      {/* History Modal */}
      <AnimatePresence>
        {showHistory && !stageUi && (
          <motion.div 
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "tween", duration: 0.3, ease: "easeOut" }}
            className="fixed inset-y-0 right-0 w-full md:w-[480px] bg-black/90 backdrop-blur-2xl z-50 shadow-2xl border-l border-white/10 flex flex-col"
          >
            <div className="flex justify-between items-center p-6 border-b border-white/10 bg-black/40">
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <MessageSquare size={20} className="text-pink-500"/>
                지난 대화 기록
              </h2>
              <button onClick={() => { sfx.click(); setShowHistory(false); }} className="p-2 rounded-full hover:bg-white/10 transition">
                <X size={24} className="text-white/70" />
              </button>
            </div>
            
            <div
              ref={historyScrollRef}
              onScroll={handleHistoryScroll}
              className="flex-1 overflow-y-auto p-4 space-y-6 custom-scrollbar"
            >
              {/* [Phase 4 Fix] 과거 기록 로딩 인디케이터 */}
              {historyLoading && (
                <div className="flex justify-center py-4">
                  <div className="flex items-center gap-2 text-white/30 text-xs">
                    <motion.div
                      className="w-4 h-4 border-2 border-white/20 border-t-indigo-400 rounded-full"
                      animate={{ rotate: 360 }}
                      transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }}
                    />
                    이전 기록 불러오는 중...
                  </div>
                </div>
              )}
              {!hasMoreHistory && messages.length > 0 && (
                <div className="text-center text-white/15 text-xs py-3 select-none">
                  ─── 첫 번째 기록 ───
                </div>
              )}

                           {messages.length === 0 ? <div className="text-center text-white/30 py-10">기록이 없습니다.</div> : (() => {
                // [Phase 5.2] 마지막 USER/ASSISTANT 메시지 인덱스 계산
                let lastUserIdx = -1;
                let lastAssistantIdx = -1;
                for (let i = messages.length - 1; i >= 0; i--) {
                  if (messages[i].role === 'USER' && lastUserIdx === -1) lastUserIdx = i;
                  if (messages[i].role === 'ASSISTANT' && lastAssistantIdx === -1) lastAssistantIdx = i;
                  if (lastUserIdx >= 0 && lastAssistantIdx >= 0) break;
                }

                // [Scene-Polish C] 씬 썸네일 마커 — 로그 ordinal ↔ 씬 turnIndex 매핑 (V1/V2 공유 유틸)
                const { markersByMessageIndex } = buildSceneHistoryIndex(messages, sceneStage.historyScenes);
                const jumpToScene = (ordinal) => {
                  sfx.click();
                  // [리뷰픽스] 리플레이 중 마커 점프 무음 no-op 방지 — 일러 무대는 리플레이 중
                  // 언마운트라, 점프 전에 라이브로 복귀해야 즉시 표시된다.
                  replay.exit();
                  sceneStage.goToTurn(ordinal ?? Number.POSITIVE_INFINITY);
                  setShowHistory(false);
                };
                // [2026-08-07 디오라마 이식] 행 클릭 = 그 시점 '씬 자체' 리플레이 (일러 점프는 마커 썸네일 전담).
                //  씬 일러 유무 게이트(canJumpToScene) 분리 — 일러 0장 방에서도 리플레이는 동작.
                const enterReplay = (idx2) => {
                  sfx.click();
                  if (replay.enter(idx2)) setShowHistory(false);
                };

                return messages.map((msg, idx) => {
                // 이 메시지 직후에 꽂을 씬 마커 (일러 점프 전용)
                const markerNodes = (markersByMessageIndex.get(idx) || []).map((sc) => (
                  <SceneHistoryMarker key={`scene-${sc.id}`} scene={sc} onJump={() => jumpToScene(sc.turnIndex)} />
                ));
                let row = null;
                if (msg.role === 'SYSTEM') {
                    row = (
                        // [aichat 안건 13 재확정] 이벤트 나레이션은 화면에 보이므로 지울 수도 있어야 한다.
                        //   종전에는 유저·캐릭터 메시지만 삭제 가능하고 이것만 막혀 있었다(서버가 SYSTEM을
                        //   무조건 거부). 나레이션을 숨기는 대신(맥락이 끊긴다) 지울 수 있게 하는 쪽이 맞다.
                        //   logId가 없는 경우(방금 낙관 삽입한 로컬 메시지)는 버튼을 내지 않는다 — 새로고침 후 생긴다.
                        <div className="group/sys flex justify-center items-center gap-1.5 my-6">
                            <div onClick={() => enterReplay(idx)}
                                 title="이 장면 다시 보기"
                                 className="bg-gradient-to-r from-indigo-900/40 to-purple-900/40 border border-indigo-500/20 text-indigo-200 text-xs px-5 py-2.5 rounded-full backdrop-blur-sm shadow-lg flex items-center gap-2 max-w-[90%] text-center leading-relaxed cursor-pointer hover:brightness-125 transition">
                                <Sparkles size={14} className="text-yellow-300 shrink-0" />
                                <span>{msg.cleanContent}</span>
                            </div>
                            {msg.logId && (
                                <button
                                    onClick={() => handleDeleteLog(msg.logId, msg.role)}
                                    className="p-1.5 rounded-lg shrink-0 opacity-0 group-hover/sys:opacity-100
                                               hover:bg-rose-500/10 text-white/25 hover:text-rose-400
                                               transition-all duration-200"
                                    title="이 나레이션 삭제"
                                    aria-label="이벤트 나레이션 삭제"
                                >
                                    <Trash2 size={13} />
                                </button>
                            )}
                        </div>
                    );
                } else if (msg.role === 'NPC') {
                    row = (
                        <div className="group flex flex-col items-start">
                            <span className="text-xs mb-1 px-2 text-red-400/70 flex items-center gap-1">
                                <span>👤</span> {msg.speaker || "???"}
                            </span>
                            <div className="px-5 py-3 rounded-2xl max-w-[85%] text-sm leading-relaxed shadow-sm
                                            bg-gradient-to-br from-red-950/40 to-rose-950/30 text-red-100/80
                                            rounded-tl-sm border border-red-500/10 cursor-pointer hover:brightness-125 transition"
                                 style={{ fontStyle: msg.cleanContent?.startsWith('*') ? 'italic' : 'normal' }}
                                 onClick={() => enterReplay(idx)}
                                 title="이 장면 다시 보기"
                            >
                                {/* 나레이션(*로 감싸진)과 대사 분리 렌더링 */}
                                {msg.cleanContent?.split('\n').map((line, li) => (
                                    <span key={li} className={line.startsWith('*') ? 'text-red-300/40 text-xs block mb-1' : 'block'}>
                                        {line.replace(/^\*|\*$/g, '')}
                                    </span>
                                ))}
                            </div>
                        </div>
                    );
                } else {

                const isMe = msg.role === 'USER';
                const isLastOfRole = (isMe && idx === lastUserIdx) || (!isMe && idx === lastAssistantIdx);
                const hasLogId = !!msg.logId;
                const showActions = hasLogId && isLastOfRole;
                // ★ Fix-UI-4: speaker가 있으면 그 이름 표시
                const displayName = isMe ? '나' : (msg.speaker || roomInfo?.characterName || "캐릭터");

                row = (
                  <div className={`group flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                    <span className={`text-xs mb-1 px-2 ${isMe ? 'text-pink-400' : 'text-indigo-400'}`}>{displayName}</span>
                    <div
                      onClick={() => enterReplay(idx)}
                      title="이 장면 다시 보기"
                      className={`px-5 py-3 rounded-2xl max-w-[85%] text-sm leading-relaxed shadow-sm ${
                    isMe ? 'bg-pink-600 text-white rounded-tr-sm' : 'bg-[#2a2a35] text-gray-100 rounded-tl-sm border border-white/5'
                    } cursor-pointer hover:brightness-110 transition`}>
                        {/* [Feature #1] 나레이션/대사 분리 렌더링 — *...* 패턴 파싱 */}
                        {msg.cleanContent?.split('\n').map((line, li) => {
                          // 라인 전체가 *...*로 감싸진 경우 → 순수 나레이션 (기존 동작 유지)
                          if (line.trim().startsWith('*') && !line.includes(' ')) {
                            return (
                              <span key={li} className={`block mb-1 text-xs italic
                                ${isMe ? 'text-pink-200/60' : 'text-indigo-300/40'}`}>
                                {line.replace(/^\*|\*$/g, '')}
                              </span>
                            );
                          }
                          // 인라인 파싱 — *narration* text *more narration* 패턴 분리
                          const segments = line.split(/(\*[^*]+\*)/g).filter(Boolean);
                          if (segments.length === 0) return <span key={li} className="block">&nbsp;</span>;
                          return (
                            <span key={li} className="block">
                              {segments.map((seg, si) => {
                                const isNarration = seg.startsWith('*') && seg.endsWith('*') && seg.length > 2;
                                if (isNarration) {
                                  return (
                                    <span key={si} className={`italic text-xs
                                      ${isMe ? 'text-pink-200/60' : 'text-indigo-300/50'}`}>
                                      {seg.slice(1, -1)}
                                    </span>
                                  );
                                }
                                return <span key={si}>{seg}</span>;
                              })}
                            </span>
                          );
                        })}
                    </div>

                       {/* [Phase 5.5-IT] 속마음 히스토리 표시 */}
                    {msg.role === 'ASSISTANT' && msg.hasInnerThought && (
                      <div className="mt-2 pt-2 border-t border-purple-500/10">
                        {msg.thoughtUnlocked && msg.innerThought ? (
                          // 해금된 속마음
                          <div className="flex items-start gap-2">
                            <span className="text-xs mt-0.5 opacity-60">💭</span>
                            <p
                              className="text-sm leading-relaxed"
                              style={{
                                fontStyle: "italic",
                                color: "rgba(192,132,252,0.7)",
                                fontFamily: "'Noto Serif KR', serif",
                              }}
                            >
                              "{msg.innerThought}"
                            </p>
                          </div>
                        ) : (
                          // 미해금 속마음 — 히스토리에서 해금 가능
                          <button
                            onClick={async () => {
                              try {
                                const res = await api.post(
                                  `/chat/rooms/${roomId}/logs/${msg.logId}/unlock-thought`
                                );
                                setMessages(prev => prev.map(m =>
                                  m.logId === msg.logId
                                    ? { ...m, innerThought: res.data.innerThought, thoughtUnlocked: true }
                                    : m
                                ));
                                setEnergy(prev => Math.max(0, prev - 1));
                                showToast("💭 속마음이 해금되었습니다!", "success");
                              } catch (err) {
                                showToast("해금에 실패했습니다.", "error");
                              }
                            }}
                            className="flex items-center gap-2 text-xs text-purple-400/50 hover:text-purple-300 transition group"
                          >
                            <span className="text-sm group-hover:scale-110 transition-transform">💭</span>
                            <span className="border-b border-purple-500/20 group-hover:border-purple-400/40 transition">
                              속마음 엿보기
                            </span>
                            <span className="text-[10px] text-yellow-500/50 font-bold">⚡-1</span>
                          </button>
                        )}
                      </div>
                    )}

                    {/* [Phase 5.2] 마지막 대사에만 평가/삭제 버튼 표시 */}
                    {showActions && (
                      <div className={`flex items-center gap-1 mt-1.5 px-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200 ${isMe ? 'flex-row-reverse' : ''}`}>
                        {/* ASSISTANT: 좋아요/싫어요 */}
                        {!isMe && (
                          <>
                            <button
                              onClick={() => handleRateLog(msg.logId, 'LIKE')}
                              className={`p-1.5 rounded-lg transition-all duration-200 ${
                                msg.rating === 'LIKE'
                                  ? 'bg-emerald-500/20 text-emerald-400'
                                  : 'hover:bg-white/10 text-white/25 hover:text-white/60'
                              }`}
                              title="좋아요"
                            >
                              <ThumbsUp size={13} />
                            </button>
                            <button
                              onClick={() => handleRateLog(msg.logId, 'DISLIKE')}
                              className={`p-1.5 rounded-lg transition-all duration-200 ${
                                msg.rating === 'DISLIKE'
                                  ? 'bg-rose-500/20 text-rose-400'
                                  : 'hover:bg-white/10 text-white/25 hover:text-white/60'
                              }`}
                              title="싫어요"
                            >
                              <ThumbsDown size={13} />
                            </button>
                            <button
                              onClick={() => setReportModal({ logId: msg.logId, message: msg.content, speaker: roomInfo?.characterName })}
                              className="p-1.5 rounded-lg hover:bg-white/10 text-white/25 hover:text-amber-400 transition-all duration-200"
                              title="이 응답 신고"
                            >
                              <Flag size={13} />
                            </button>
                            <div className="w-px h-3 bg-white/10 mx-0.5" />
                          </>
                        )}
                        {/* 삭제 */}
                        <button
                          onClick={() => handleDeleteLog(msg.logId, msg.role)}
                          className="p-1.5 rounded-lg hover:bg-rose-500/10 text-white/25 hover:text-rose-400 transition-all duration-200"
                          title="삭제"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    )}
                  </div>
                );
                }

                // [Scene-Polish C] 메시지 행 + 직후 씬 썸네일 마커
                return (
                  <Fragment key={`h-${msg.logId || idx}`}>
                    {row}
                    {markerNodes}
                  </Fragment>
                );
              });
              })()}
              <div ref={logsEndRef} />
            </div>
            <div className="p-6 border-t border-white/10 bg-black/40">
              {roomInfo?.endingReached && (
                <button
                  onClick={retryEnding}
                  className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-purple-500/20 to-rose-500/20
                            border border-purple-400/30 text-purple-200 text-sm font-medium
                            hover:from-purple-500/30 hover:to-rose-500/30 transition-all duration-300
                            flex items-center justify-center gap-2"
                >
                  <span>🎬</span>
                  <span>엔딩 다시 보기</span>
                  {roomInfo?.endingTitle && (
                    <span className="text-xs text-white/40 ml-1">"{roomInfo.endingTitle}"</span>
                  )}
                </button>
              )}
              <button 
                onClick={handleClearHistory}
                className="w-full py-3 rounded-xl border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 transition flex items-center justify-center gap-2 font-bold"
              >
                <Trash2 size={18} />
                모든 대화 기록 삭제 (초기화)
              </button>
              <p className="text-center text-white/20 text-xs mt-3">
                초기화 시 호감도와 기억이 모두 사라집니다.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* [Phase 5.2] 싫어요 사유 선택 모달 */}
      <AnimatePresence>
        {dislikeModal && (
          <motion.div
            {...(stageUi ? STAGE_MODAL_PROPS : null)}
            className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setDislikeModal(null)} />
            <motion.div
              className="relative z-10 w-full max-w-sm mx-4 mb-4 sm:mb-0 rounded-2xl p-5 border border-white/10"
              style={{ background: "linear-gradient(145deg, rgba(20,10,35,0.97), rgba(35,15,55,0.95))" }}
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ type: "spring", damping: 25 }}
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-white font-bold text-sm flex items-center gap-2">
                  <ThumbsDown size={14} className="text-rose-400" />
                  어떤 점이 아쉬웠나요?
                </h3>
                <button onClick={() => setDislikeModal(null)} className="p-1 hover:bg-white/10 rounded-lg transition">
                  <X size={16} className="text-white/40" />
                </button>
              </div>

              <div className="space-y-2">
                {DISLIKE_REASONS.map((reason) => (
                  <button
                    key={reason.value}
                    onClick={() => handleDislikeReasonSelect(reason.value)}
                    className="w-full flex items-center gap-3 px-4 py-3 rounded-xl
                              bg-white/[0.03] border border-white/5 hover:bg-white/[0.08]
                              hover:border-rose-500/20 transition-all duration-200 group text-left"
                  >
                    <span className="text-base">{reason.icon}</span>
                    <span className="text-white/70 text-sm group-hover:text-white/90 transition">{reason.label}</span>
                  </button>
                ))}
              </div>

              <button
                onClick={() => setDislikeModal(null)}
                className="w-full mt-3 text-white/25 text-xs hover:text-white/40 transition py-2"
              >
                취소
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* [Phase 6] 채팅 응답 신고 모달 */}
      <AnimatePresence>
        {reportModal && (
          <motion.div {...(stageUi ? STAGE_MODAL_PROPS : null)} className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setReportModal(null)} />
            <motion.div
              className="relative z-10 w-full max-w-sm mx-4 mb-4 sm:mb-0 rounded-2xl p-5 border border-white/10"
              style={{ background: "linear-gradient(145deg, rgba(20,10,35,0.97), rgba(35,15,55,0.95))" }}
              initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: "spring", damping: 25 }}
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-white font-bold text-sm flex items-center gap-2">
                  <Flag size={14} className="text-amber-400" /> 이 응답 신고
                </h3>
                <button onClick={() => setReportModal(null)} className="p-1 hover:bg-white/10 rounded-lg transition">
                  <X size={16} className="text-white/40" />
                </button>
              </div>
              <p className="text-white/40 text-xs mb-3 leading-relaxed">
                부적절하거나 문제가 있는 응답을 운영팀에 신고합니다. 해당 대화 정보가 함께 전달돼요.
                <br />(단순 품질 피드백은 좋아요/싫어요를 이용해주세요.)
              </p>
              <textarea
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                rows={3}
                placeholder="신고 사유 (선택)"
                className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-sm text-white placeholder-white/30 outline-none focus:border-amber-400/40 resize-none mb-3"
              />
              <button
                onClick={submitReport}
                disabled={reportSubmitting}
                className="w-full py-2.5 rounded-xl bg-amber-500/90 hover:bg-amber-500 disabled:opacity-40 text-slate-900 font-semibold text-sm transition"
              >
                {reportSubmitting ? "접수 중…" : "신고하기"}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ═══ [Phase 5 BM] Lucid Store ═══ */}
      <LucidStore
        isOpen={showStore}
        onClose={() => setShowStore(false)}
        initialTab={storeInitialTab}
        userInfo={{
          ...userInfo,
          freeEnergy: freeEnergy,
          paidEnergy: paidEnergy,
          subscriptionTier: userInfo.subscriptionTier,
        }}
        characters={characters}
        currentCharacterId={roomInfo?.characterId}
        onRequestAdultVerify={() => {
          setShowStore(false);
          setShowAdultVerifyFromStore(true);
        }}
        onPaymentComplete={() => {
          setShowStore(false);

          api.get("/users/me").then(res => {
            if (res.data.energy !== undefined)
              setEnergy(res.data.energy);
            // [Phase 5.5-Fix #1] 분리 에너지 동기화
            if (res.data.freeEnergy !== undefined) setFreeEnergy(res.data.freeEnergy);
            if (res.data.paidEnergy !== undefined) setPaidEnergy(res.data.paidEnergy);

            setBoostMode(res.data.boostMode || false);
            setIsSubscriber(!!res.data.subscriptionTier);
            setFreeEnergyMax(res.data.freeEnergyMax || 30);

            setUserInfo(prev => ({
              ...prev,
              isAdultVerified: res.data.isAdultVerified || false,
              subscriptionTier: res.data.subscriptionTier || null,
            }));
          });

          // [Polish · P0] AuthContext도 동기화 — 다른 페이지로 이동해도 stale 방지.
          //   ChatPage 로컬 state는 위에서 갱신됐지만 useAuth().user는 그대로였다.
          //   TheaterCreateFlow 등이 useAuth().user.subscriptionTier를 보므로 필수.
          if (refreshUser) {
            try { refreshUser(); } catch { /* swallow — 로컬 state는 이미 갱신됨 */ }
          }

          showToast("결제가 완료되었습니다!", "success");
        }}
      />

      {/* ═══ [Phase 5 BM] Secret Mode Flow ═══ */}
      <SecretModeFlow
        isOpen={showSecretFlow}
        onClose={() => setShowSecretFlow(false)}
        onGranted={() => {
          toggleSecretMode();  // [Bug #3 Fix] Room-level — characterId 불필요
          showToast("시크릿 모드가 활성화되었습니다!", "success");
        }}
        onOpenStore={(tab) => {
          setShowSecretFlow(false);
          setStoreInitialTab(tab || "secret");
          setShowStore(true);
        }}
        userInfo={userInfo}
        characterId={roomInfo?.characterId}
      />

      {/* ═══ [Phase 5 Fix] 상점에서 유도된 성인인증 모달 ═══ */}
      <AdultVerificationModal
        isOpen={showAdultVerifyFromStore}
        onClose={() => setShowAdultVerifyFromStore(false)}
        onVerified={() => {
          setShowAdultVerifyFromStore(false);
          // 인증 완료 → userInfo 갱신 후 상점 재오픈 (시크릿 탭)
          api.get("/users/me").then(res => {
            setUserInfo(prev => ({ ...prev, isAdultVerified: res.data.isAdultVerified || false }));
            setStoreInitialTab("secret");
            setShowStore(true);
            showToast("성인 인증이 완료되었습니다!", "success");
          });
        }}
      />

      {/* ═══ [2026-07-31 에픽 B] 씬 일러 수동 요청 FAB — 훅이 요청·폴링·에러를 전부 캡슐화 ═══ */}
      <SceneRequestButton
        stage={sceneStage}
        // [리뷰픽스] 리플레이 중 숨김 — 과거 씬을 보며 누르면 '현재' 장면이 과금 렌더되는 오동작 차단
        visible={!stageUi && !showEndingCredits && !isTyping && !replay.isReplaying}
        onRequested={(cost) => setEnergy((prev) => Math.max(0, prev - cost))}
      />

      {/* ═══ [Phase 5.5-Fix] 실시간 일러스트 생성 FAB ═══ */}
      <AnimatePresence>
        {illustrationAvailable && isStoryMode && !showIllustModal && !showEndingCredits && (
          <motion.button
            onClick={() => {
              setShowIllustModal(true);
              setIllustrationAvailable(false);
            }}
            className="fixed bottom-32 right-4 z-50 px-4 py-3 rounded-2xl
                       bg-gradient-to-r from-violet-600/90 to-fuchsia-600/90
                       shadow-lg shadow-violet-500/30 border border-violet-400/30
                       backdrop-blur-sm flex items-center gap-2 text-white text-sm font-medium
                       hover:from-violet-500/90 hover:to-fuchsia-500/90 transition-all"
            initial={{ x: 100, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 100, opacity: 0 }}
            transition={{ type: "spring", damping: 20, stiffness: 200 }}
          >
            <motion.div
              animate={{ rotate: [0, 15, -15, 0] }}
              transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
            >
              <Image size={16} />
            </motion.div>
            일러스트 생성
            <Sparkles size={14} className="text-amber-300" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* ═══ [Phase 5.5-Illust] 장소 전환 연출 ═══ */}
     <LocationTransition
        active={locationTransition?.active || false}
        locationName={locationTransition?.locationName}
        backgroundUrl={locationTransition?.backgroundUrl}
        cacheHash={locationTransition?.cacheHash}
        isGenerating={locationTransition?.isGenerating || false}
        onTransitionComplete={handleLocationTransitionComplete}
      />

      {/* ═══ [Phase 5.5-Illust] 일러스트 생성 모달 ═══ */}
      <IllustrationModal
        isOpen={showIllustModal}
        onClose={() => setShowIllustModal(false)}
        roomId={roomId}
        characterName={roomInfo?.characterName || "캐릭터"}
        energy={energy}
        onEnergyUpdate={(delta) => setEnergy(prev => prev + delta)}
      />

      {/* ═══ [Phase 5.5-Illust] 일러스트 갤러리 ═══ */}
      <IllustrationGalleryPage
        isOpen={showIllustGallery}
        onClose={() => setShowIllustGallery(false)}
        characters={characters}
      />

      {/* ━━━━━━━ [Phase 4.3] 엔딩 로딩 오버레이 ━━━━━━━ */}
      <AnimatePresence>
        {endingLoading && !showEndingCredits && (
          <motion.div
            className="fixed inset-0 z-[9998] bg-black/90 flex flex-col items-center justify-center gap-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="w-12 h-12 border-2 border-rose-400/30 border-t-rose-400 rounded-full"
              animate={{ rotate: 360 }}
              transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
            />
            <motion.p
              className="text-white/50 text-sm tracking-widest"
              animate={{ opacity: [0.3, 0.8, 0.3] }}
              transition={{ duration: 2, repeat: Infinity }}
            >
              서사의 결말을 엮는 중...
            </motion.p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ━━━━━━━ [Phase 4.3] 엔딩 크레딧 ━━━━━━━ */}
      <AnimatePresence>
        {showEndingCredits && endingData && (
          <EndingCredits
            endingData={endingData}
            onComplete={handleEndingComplete}
            onSceneChange={handleEndingSceneChange}
            characterName={roomInfo?.characterName}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default ChatPage;
