import { useState, useEffect, useRef, useCallback } from "react";
import { motion as Motion, AnimatePresence } from "framer-motion";
import { ChevronLeft, ChevronDown, MessageCircle, User, X, MapPin } from "lucide-react";
import { fetchCharacterProfile } from "../api/ProfileApi";
import { sfx } from "../utils/sfx";
import { DIFFICULTY_META } from "../utils/difficultyMeta";
import { getCharacterPresentation } from "../utils/characterPresentation";
import { Button, IconButton } from "../design/ui";
import { TRANSITION, SPRING } from "../design/motion";
import LcImage from "../design/LcImage";
import { imageSrc } from "../design/image";
import { castBackdrop } from "../pages/lobby2/lobby2Kit";
import "../styles/aurora-secondary.css";

/**
 * [Profile v1] CharacterProfileView — 캐릭터 프로필 풀스크린 오버레이 (z-[100])
 *
 * variant 4종:
 *   - "immersive" (A안 「첫 만남」): defaultImageUrl 풀블리드 + 딥네이비 스크림,
 *     무드 칩 → 대형 이름 → 신상 2×2 그리드 → 세리프 티저 인용 → 앰버 CTA
 *   - "dossier"   (B안 「인물 기록」): CHARACTER FILE 문서 무드 — 모노 헤더,
 *     사각 초상 + 스탬프 칩 + 레코드 행 리스트 + 첫인사 발췌 인용
 *   - "card"      (로비 선택): 화면 중앙 글래스 모달 카드 — 풀스크린 아님.
 *     데스크톱 = 좌측 일러 패널(고정폭) + 우측 정보 칼럼, 모바일 = 컴팩트
 *     배너 스택. 딤 백드롭 클릭 닫기.
 *   - "panel"     (챗 인게임): BiometricStatusPanel(STATUS)과 같은 맥락의 우측
 *     사이드 카드 — 풀스크린이 아니라 fixed 글래스 패널(z-[65]), 컴팩트 일러
 *     배너 + 밀도형 신상 행. 바깥 mousedown 닫힘(excludeRef 제외).
 *
 * Props:
 *   characterId : number|string
 *   variant     : "immersive" | "dossier" | "panel" (기본 immersive)
 *   open        : boolean
 *   onClose     : () => void
 *   onStartChat : ((characterId) => void|Promise) | null
 *     — null이면 CTA가 "대화로 돌아가기"(단순 닫기)로 바뀐다 (ChatPage 진입점용)
 *   ctaLabel    : string|null — CTA 문구 오버라이드 (로비 선택 플로우 "이 캐릭터 선택하기" 등)
 *   excludeRef  : ref|null — panel 전용. 바깥 클릭 판정에서 제외할 토글 버튼
 *     (폴리싱 #8 — mousedown 닫힘 → click 재오픈 깜빡임 방지)
 *
 * 동작:
 *   - open 시 fetch (로딩 스피너) / 에러는 message 토스트 후 자동 닫기
 *   - ESC 닫기 + 배경 클릭 닫기(열림 250ms 가드 — BottomSheet 패턴)
 *   - 열림 sfx.wooshLight
 *   - CTA는 busyRef 재진입 락 (StudioCreateFlow/WorldCreateFlow 패턴)
 */

// [로비 개편 R3] 면·글자·색은 lc-* 토큰, 모션은 design/motion. 정본: aichat docs/71 (목업 r3 .pf)

// 난이도 점 색 — 새 로비 DifficultyChip과 같은 4색 (완성 문자열 유지)
const DIFF_DOT = { EASY: "bg-lobby-easy", NORMAL: "bg-lobby-normal", HARD: "bg-lobby-hard", EXTREME: "bg-lobby-extreme" };

// 그림 위·면 위 공통 칩 (눌리지 않는 표시용)
const CHIP_CLS =
  "inline-flex min-h-[26px] items-center gap-1.5 whitespace-nowrap rounded-full border border-lc-line bg-lc-ink/60 px-2.5 text-[12px] font-bold leading-none text-lc-tx1";

// 오류 토스트 (불러오기 실패 → 1.8초 뒤 닫힘)
const TOAST_CLS =
  "fixed bottom-8 left-1/2 z-[9999] max-w-[calc(100vw-32px)] px-5 py-3.5 rounded-lc-2 border border-lc-danger/40 bg-lc-surface/95 backdrop-blur-lc shadow-lc-pop text-lc-ui font-semibold text-lc-danger";

// 외형·복장 펼침 단추 (고스트 · 44px)
const MORE_CLS =
  "flex min-h-lc-tap items-center gap-1.5 rounded-lc-1 text-lc-chip text-lc-tx1 transition-colors hover:text-lc-tx0 " +
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent";

// [2026-08-05 난이도 배지 승격] 공략 난이도 색 배지 — 무드 칩 클러스터에서 분리,
// 이름/역할 라인 근처 독립 슬롯 노출 (종원 승인: "태그 사이에 묻혀 안 보인다").
// 무드 칩(rounded-full·/15 bg)과 형태·채도를 달리해 태그로 오독되지 않게 한다.
// meta 단일 소스: src/utils/difficultyMeta.js (필드 없으면 미노출)
// [R3] 색 면 배지 → 먹색 칩 + 색 점. 무드 칩(tx1·옅은 테두리)과는 점·강한 테두리·tx0 글자로 구별한다.
const DifficultyBadge = ({ difficulty, size = "sm", blur = false }) => {
  const meta = DIFFICULTY_META[difficulty];
  if (!meta) return null;
  const sizeCls = size === "lg" ? "min-h-[30px] px-3 text-[13px] gap-1.5" : "min-h-[26px] px-2.5 text-[12px] gap-1.5";
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border border-lc-line-strong bg-lc-ink/60 font-bold leading-none text-lc-tx0 ${sizeCls} ${
        blur ? "backdrop-blur-sm" : ""
      }`}
    >
      <span className={`h-1.5 w-1.5 flex-none rounded-full ${DIFF_DOT[difficulty]}`} aria-hidden="true" />
      <span className="font-semibold text-lc-tx1">공략</span>
      <span>{meta.label}</span>
      <span className="text-lc-tx1">{meta.stars}</span>
    </span>
  );
};
const MONO_STACK = "'JetBrains Mono','SFMono-Regular',Consolas,monospace";

/** nullable 신상 값 — null이면 "기록 없음" 회색 처리 */
const RecordValue = ({ value, className = "" }) =>
  value ? (
    <span className={className}>{value}</span>
  ) : (
    <span className="text-lc-tx2 font-normal">기록 없음</span>
  );

// ── 신상 2×2 그리드 카드 (immersive) ──
const VitalCard = ({ label, value }) => (
  <div className="rounded-lc-1 bg-lc-ink/40 border border-lc-line px-3 py-2.5">
    <div className="text-lc-meta text-lc-tx2 mb-1">{label}</div>
    <div className="text-lc-ui font-bold text-lc-tx0 leading-snug break-keep">
      <RecordValue value={value} />
    </div>
  </div>
);

// ── 레코드 행 (dossier) ──
const DossierRow = ({ label, value }) => (
  <div className="flex items-start justify-between gap-4 py-3 border-b border-lc-line">
    <span className="text-lc-meta text-lc-tx2 flex-shrink-0 pt-0.5">{label}</span>
    <span className="text-lc-ui text-lc-tx0 font-medium text-right leading-snug break-keep">
      <RecordValue value={value} />
    </span>
  </div>
);

// ── 밀도형 레코드 행 (panel·card — DossierRow보다 타이트) ──
const PanelRow = ({ label, value, last = false, wide = false }) => (
  <div
    className={`flex items-start justify-between gap-3 py-2.5 ${
      last ? "" : "border-b border-lc-line"
    }`}
  >
    <span className={`${wide ? "w-[92px]" : "w-[74px]"} text-lc-meta text-lc-tx2 flex-shrink-0 pt-0.5`}>{label}</span>
    <span className="flex-1 text-lc-ui text-lc-tx0 font-medium text-left leading-relaxed break-words break-keep min-w-0">
      <RecordValue value={value} />
    </span>
  </div>
);

export default function CharacterProfileView({
  characterId,
  variant = "immersive",
  open,
  onClose,
  onStartChat = null,
  ctaLabel: ctaLabelProp = null,
  excludeRef = null,
}) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorToast, setErrorToast] = useState(null);
  const [showLooks, setShowLooks] = useState(false); // immersive — 외형·복장 접이식
  const [ctaBusy, setCtaBusy] = useState(false);

  // [폴리싱 #8 패턴] 열림 직후 같은 클릭이 백드롭에 떨어져 곧바로 닫히는 사고 방지
  const openedAtRef = useRef(0);
  // CTA 재진입 락 — state 기반 busy는 리렌더 전 2번째 클릭이 통과한다
  const busyRef = useRef(false);
  const errorCloseTimerRef = useRef(null);
  const cardDialogRef = useRef(null);

  // Keep the discovery modal reachable with a keyboard, including while content loads.
  useEffect(() => {
    if (!open || variant !== "card") return undefined;
    const previous = document.activeElement;
    const frame = requestAnimationFrame(() => cardDialogRef.current?.focus());
    const trapFocus = (event) => {
      if (event.key !== "Tab") return;
      const dialog = cardDialogRef.current;
      if (!dialog) return;
      const activeDialog = document.activeElement?.closest?.('[aria-modal="true"]');
      if (activeDialog && activeDialog !== dialog) return;
      const targets = [...dialog.querySelectorAll('button:not([disabled]), a[href], [tabindex="0"]')];
      if (!targets.length) { event.preventDefault(); dialog.focus(); return; }
      const first = targets[0];
      const last = targets[targets.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    };
    document.addEventListener("keydown", trapFocus);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", trapFocus);
      if (previous?.isConnected) previous.focus?.();
    };
  }, [open, variant]);

  // ── open 시 fetch / close 시 리셋 ──
  useEffect(() => {
    if (!open) {
      setProfile(null);
      setErrorToast(null);
      setShowLooks(false);
      setCtaBusy(false);
      busyRef.current = false;
      clearTimeout(errorCloseTimerRef.current);
      return undefined;
    }
    openedAtRef.current = Date.now();
    sfx.wooshLight();

    let cancelled = false;
    setLoading(true);
    fetchCharacterProfile(characterId)
      .then((data) => {
        if (!cancelled) setProfile(data);
      })
      .catch((e) => {
        if (cancelled) return;
        sfx.thud();
        // 404 = 비공개/숨김 방어 — 서버 message 우선 노출 후 닫기
        setErrorToast(e?.response?.data?.message || "프로필을 불러오지 못했어요.");
        errorCloseTimerRef.current = setTimeout(() => onClose?.(), 1800);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, characterId]);

  useEffect(() => () => clearTimeout(errorCloseTimerRef.current), []);

  const handleClose = useCallback(() => {
    sfx.click();
    onClose?.();
  }, [onClose]);

  const handleBackdropClick = () => {
    if (Date.now() - openedAtRef.current < 250) return; // 열림 후 250ms 이내 클릭 무시
    onClose?.();
  };

  // ── ESC 닫기 ──
  useEffect(() => {
    if (!open) return undefined;
    const handler = (e) => {
      if (e.key !== "Escape") return;
      const activeDialog = document.activeElement?.closest?.('[aria-modal="true"]');
      if (variant === "card" && activeDialog && activeDialog !== cardDialogRef.current) return;
      onClose?.();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose, variant]);

  // ── panel 전용: 바깥 mousedown 닫힘 (BiometricStatusPanel과 동일 맥락) ──
  const panelRef = useRef(null);
  useEffect(() => {
    if (!open || variant !== "panel") return undefined;
    const handler = (e) => {
      if (Date.now() - openedAtRef.current < 250) return; // 열림 직후 같은 클릭 가드
      if (!panelRef.current || panelRef.current.contains(e.target)) return;
      if (excludeRef?.current?.contains(e.target)) return; // 토글 버튼 재클릭 = 깜빡임 방지
      onClose?.();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open, variant, onClose, excludeRef]);

  // ── CTA — onStartChat 없으면 단순 닫기("대화로 돌아가기") ──
  const ctaLabel = ctaLabelProp || (onStartChat ? "대화 시작하기" : "대화로 돌아가기");
  const handleCta = async () => {
    if (busyRef.current) return;
    sfx.click();
    if (!onStartChat) {
      onClose?.();
      return;
    }
    busyRef.current = true;
    setCtaBusy(true);
    try {
      await onStartChat(profile?.characterId ?? characterId);
    } finally {
      busyRef.current = false;
      setCtaBusy(false);
    }
  };

  const ageRole = profile
    ? [profile.age != null ? `${profile.age}세` : null, profile.role].filter(Boolean).join(" · ")
    : "";

  // ═══ "panel" — STATUS 상태창과 같은 맥락의 우측 사이드 카드 (풀스크린 아님) ═══
  if (variant === "panel") {
    return (
      <>
        <AnimatePresence>
          {open && (
            <Motion.div
              key="profile-panel"
              ref={panelRef}
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 30 }}
              transition={SPRING.sheet}
              className="fixed right-3 sm:right-5 z-[65] flex flex-col"
              style={{
                top: "72px",
                bottom: "72px",
                width: "min(330px, 42vw)",
                willChange: "transform, opacity",
                transform: "translateZ(0)",
              }}
            >
              <div className="h-full overflow-hidden rounded-lc-3 border border-lc-line bg-lc-glass backdrop-blur-lc shadow-lc-sheet flex flex-col">
                {loading && (
                  <div className="flex-1 flex items-center justify-center">
                    <span className="w-8 h-8 rounded-full border-2 border-lc-accent/20 border-t-lc-accent animate-spin motion-reduce:animate-[spin_2.8s_linear_infinite]" />
                  </div>
                )}

                {!loading && profile && (
                  <>
                    {/* 컴팩트 일러스트 배너 — 상단 크롭 + 하단 스크림 위 이름 */}
                    <div className="relative h-44 flex-shrink-0 overflow-hidden bg-lc-surface2">
                      <LcImage
                        src={imageSrc(profile.defaultImageUrl || profile.thumbnailUrl, 330)}
                        position="center top"
                        priority
                        fallback={<span className="flex h-full w-full items-center justify-center text-lc-tx2"><User size={40} strokeWidth={1.5} /></span>}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-lc-ink via-lc-ink/50 via-[30%] to-transparent to-[60%]" />
                      <span
                        className="absolute top-3.5 left-4 text-[12px] font-semibold text-lc-tx1 drop-shadow"
                        style={{ fontFamily: MONO_STACK, letterSpacing: "0.2em" }}
                      >
                        PROFILE
                      </span>
                      <IconButton
                        icon={X}
                        label="닫기"
                        onClick={handleClose}
                        onMouseEnter={() => sfx.hover()}
                        className="!absolute top-2 right-2"
                      />
                      <div className="absolute inset-x-0 bottom-0 px-4 pb-3">
                        <h2 className="text-[21px] font-extrabold leading-tight tracking-tight text-lc-tx0 drop-shadow">
                          {profile.name}
                        </h2>
                        {ageRole && <p className="text-lc-meta text-lc-tx1 mt-0.5">{ageRole}</p>}
                        {/* [2026-08-05 난이도 배지 승격] 이름 라인 하단 독립 슬롯 */}
                        {DIFFICULTY_META[profile.difficulty] && (
                          <div className="mt-1.5">
                            <DifficultyBadge difficulty={profile.difficulty} blur />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* 본문 — 내부 스크롤 (스크롤바 숨김, STATUS 패널 관례) */}
                    <div
                      className="profile-panel-scroll flex-1 overflow-y-auto px-4 pt-3 pb-2"
                      style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
                    >
                      <style>{`.profile-panel-scroll::-webkit-scrollbar { display: none; }`}</style>

                      {/* 무드 칩 + 세계관 배지 */}
                      {((profile.moodTags || []).length > 0 || profile.worldName) && (
                        <div className="flex flex-wrap items-center gap-1.5 mb-3.5">
                          {(profile.moodTags || []).map((tag) => (
                            <span key={tag} className={CHIP_CLS}>
                              {tag}
                            </span>
                          ))}
                          {profile.worldName && (
                            <span className={`${CHIP_CLS} !border-lc-teal/40 !text-lc-teal`}>
                              🌙 {profile.worldName}
                            </span>
                          )}
                        </div>
                      )}

                      {/* 신상 레코드 — 밀도형 행 */}
                      <div className="rounded-lc-2 bg-lc-ink/40 border border-lc-line px-3.5 py-0.5">
                        <PanelRow label="키" value={profile.height} />
                        <PanelRow label="좋아하는 것" value={profile.likes} />
                        <PanelRow label="싫어하는 것" value={profile.dislikes} />
                        <PanelRow label="취미" value={profile.hobby} last />
                      </div>

                      {/* introTeaser — 세리프 인용 */}
                      <blockquote className="mt-4 pl-3.5 border-l-[3px] border-lc-accent font-lc-serif leading-relaxed">
                        {(profile.profileQuote || profile.introTeaser) ? (
                          <span className="text-[15px] text-lc-tx0">{(profile.profileQuote || profile.introTeaser)}</span>
                        ) : (
                          <span className="text-lc-meta text-lc-tx2">기록 없음</span>
                        )}
                      </blockquote>

                      {profile.ugc && profile.creatorNickname && (
                        <p className="text-lc-meta text-lc-tx2 mt-3">
                          창작자 · {profile.creatorNickname}
                        </p>
                      )}

                      {/* 외형·복장 서술 — 고스트 링크 접이식 (immersive와 동일 패턴) */}
                      {(profile.appearance || profile.clothing) && (
                        <div className="mt-2 pb-1">
                          <button
                            type="button"
                            onClick={() => {
                              sfx.click();
                              setShowLooks((v) => !v);
                            }}
                            className={MORE_CLS}
                          >
                            {showLooks ? "외형 서술 접기" : "외형·복장 자세히 보기"}
                            <ChevronDown
                              size={15}
                              className={`transition-transform motion-reduce:transition-none ${showLooks ? "rotate-180" : ""}`}
                            />
                          </button>
                          <AnimatePresence>
                            {showLooks && (
                              <Motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={TRANSITION.quick}
                                className="overflow-hidden"
                              >
                                <div className="pt-1 space-y-3">
                                  {profile.appearance && (
                                    <div>
                                      <div className="text-lc-meta text-lc-tx2 mb-1">
                                        외형
                                      </div>
                                      <p className="text-lc-ui text-lc-tx1 leading-relaxed whitespace-pre-line break-keep">
                                        {profile.appearance}
                                      </p>
                                    </div>
                                  )}
                                  {profile.clothing && (
                                    <div>
                                      <div className="text-lc-meta text-lc-tx2 mb-1">
                                        복장
                                      </div>
                                      <p className="text-lc-ui text-lc-tx1 leading-relaxed whitespace-pre-line break-keep">
                                        {profile.clothing}
                                      </p>
                                    </div>
                                  )}
                                </div>
                              </Motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      )}
                    </div>

                    {/* 하단 CTA — 패널 고정 푸터 */}
                    <div className="flex-shrink-0 px-4 py-3 border-t border-lc-line">
                      <Button
                        variant="primary"
                        block
                        icon={MessageCircle}
                        disabled={ctaBusy}
                        onClick={handleCta}
                        onMouseEnter={() => sfx.hover()}
                      >
                        {ctaBusy ? "입장 중…" : ctaLabel}
                      </Button>
                    </div>
                  </>
                )}
              </div>
            </Motion.div>
          )}
        </AnimatePresence>

        {/* 에러 토스트 — 패널 트리 밖 (transform 조상 아래 fixed 좌표 붕괴 방지) */}
        <AnimatePresence>
          {errorToast && (
            <Motion.div
              key="profile-panel-toast"
              className={TOAST_CLS}
              initial={{ x: "-50%", y: 30, opacity: 0, scale: 0.9 }}
              animate={{ x: "-50%", y: 0, opacity: 1, scale: 1 }}
              exit={{ x: "-50%", y: 30, opacity: 0, scale: 0.9 }}
              transition={SPRING.pop}
            >
              {errorToast}
            </Motion.div>
          )}
        </AnimatePresence>
      </>
    );
  }

  // Discovery profile: place + portrait share one composed frame across desktop and mobile.
  if (variant === "card") {
    const presentation = getCharacterPresentation(profile || {});
    const portrait = profile?.defaultImageUrl || profile?.thumbnailUrl;
    const quote = profile?.profileQuote || profile?.introTeaser;
    return (
      <AnimatePresence>
        {open && (
          <Motion.div
            key="profile-card-overlay"
            className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={TRANSITION.quick}
          >
            <div className="absolute inset-0 bg-lc-veil backdrop-blur-sm" onClick={handleBackdropClick} aria-hidden="true" />
            {/* 모바일(<640px) = 아래에서 올라오는 시트, 데스크톱 = 가운데 창 (목업 r3 .pf) */}
            <Motion.section
              ref={cardDialogRef}
              role="dialog"
              aria-modal="true"
              aria-label={profile ? `${profile.name} 프로필` : "캐릭터 프로필"}
              tabIndex={-1}
              className={
                "relative w-full max-w-[940px] overflow-hidden flex flex-col sm:flex-row outline-none " +
                "h-[min(850px,calc(100dvh-24px))] max-h-[calc(100dvh-24px)] sm:h-[min(740px,calc(100dvh-48px))] sm:max-h-[min(820px,calc(100dvh-48px))] " +
                "rounded-t-lc-3 sm:rounded-lc-3 border border-b-0 sm:border-b border-lc-line-strong " +
                "bg-gradient-to-b from-lc-sheet-top to-lc-sheet-bottom shadow-lc-sheet sm:shadow-lc-modal"
              }
              initial={{ y: 28, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={SPRING.sheet}
            >
              <IconButton icon={X} label="프로필 닫기" onClick={handleClose} className="!absolute z-20 top-3 right-3" />
              {loading && (
                <div role="status" className="w-full min-h-[360px] flex flex-col items-center justify-center gap-5 text-lc-tx1">
                  <span className="w-9 h-9 rounded-full border-2 border-lc-accent/20 border-t-lc-accent animate-spin motion-reduce:animate-[spin_2.8s_linear_infinite]" />
                  <p className="text-lc-ui">캐릭터의 이야기를 불러오고 있어요</p>
                </div>
              )}
              {!loading && errorToast && (
                <div role="alert" className="w-full min-h-[280px] flex items-center justify-center p-10 text-center text-lc-ui text-lc-danger">{errorToast}</div>
              )}
              {!loading && profile && (
                <>
                  <div
                    className="relative isolate shrink-0 overflow-hidden h-[clamp(170px,26dvh,245px)] sm:h-auto sm:w-[44%]"
                    style={castBackdrop(presentation)}
                  >
                    {presentation.backgroundUrl && (
                      <LcImage src={imageSrc(presentation.backgroundUrl, 480)} sheen={false} dim={0.75} />
                    )}
                    <LcImage
                      src={imageSrc(portrait, 480)}
                      position={presentation.objectPosition || "center top"}
                      priority
                      fallback={<span className="flex h-full w-full items-center justify-center text-lc-accent/30"><User size={80} strokeWidth={1} /></span>}
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-lc-sheet-top/95 via-lc-ink/30 via-[38%] to-transparent sm:from-lc-ink/80 sm:via-transparent sm:via-[30%]" />
                    <span className={`${CHIP_CLS} absolute top-4 left-4 max-w-[calc(100%-88px)] truncate !text-lc-tx0 backdrop-blur-sm sm:top-5 sm:left-5`}>
                      {profile.ugc ? "창작 캐릭터" : (presentation.worldLabel || "캐릭터")}
                    </span>
                    {profile.worldName && (
                      <div className="absolute bottom-5 left-6 right-6 hidden sm:flex items-center gap-2 text-lc-ui text-lc-tx0">
                        <MapPin size={15} className="shrink-0 text-lc-teal" /><span className="truncate">{profile.worldName}</span>
                      </div>
                    )}
                  </div>
                  <div className="relative min-h-0 min-w-0 flex-1 flex flex-col">
                    <div className="min-h-0 flex-1 overflow-y-auto custom-scrollbar px-5 pt-5 pb-5 sm:px-8 sm:pt-9">
                      <span className={`${CHIP_CLS} !border-lc-line-strong !text-lc-accent`}>첫 인사를 나누기 전에</span>
                      <h2 className="mt-3 flex items-center gap-3 text-[27px] sm:text-[32px] font-extrabold leading-tight tracking-[-0.03em] text-lc-tx0 break-words pr-12 sm:pr-10">
                        <span className="h-[26px] w-[5px] flex-none rounded-full sm:h-[30px]" style={{ background: presentation.accent, boxShadow: `0 0 12px ${presentation.accent}` }} aria-hidden="true" />
                        <span className="min-w-0">{profile.name}</span>
                      </h2>
                      {ageRole && <p className="text-[14.5px] text-lc-tx1 leading-relaxed mt-1.5">{ageRole}</p>}
                      {DIFFICULTY_META[profile.difficulty] && (
                        <div className="mt-3.5"><DifficultyBadge difficulty={profile.difficulty} size="lg" /></div>
                      )}
                      {((profile.moodTags || []).length > 0 || profile.worldName) && (
                        <div className="flex flex-wrap gap-1.5 mt-3">
                          {(profile.moodTags || []).map((tag) => (
                            <span key={tag} className={CHIP_CLS}>{tag}</span>
                          ))}
                          {profile.worldName && <span className={`${CHIP_CLS} sm:hidden !border-lc-teal/40 !text-lc-teal`}>{profile.worldName}</span>}
                        </div>
                      )}
                      {quote && (
                        <blockquote
                          className="mt-5 rounded-lc-2 bg-lc-ink/45 border-l-[3px] px-4 py-3.5 font-lc-serif text-[16px] leading-[1.7] text-lc-tx0 whitespace-pre-line break-keep"
                          style={{ borderLeftColor: presentation.accent }}
                        >
                          {quote}
                        </blockquote>
                      )}
                      <div className="mt-5">
                        <h3 className="text-lc-meta font-semibold text-lc-tx2 mb-1.5">조금 더 알아보기</h3>
                        <div className="border-t border-lc-line">
                          <PanelRow label="키" value={profile.height} wide />
                          <PanelRow label="좋아하는 것" value={profile.likes} wide />
                          <PanelRow label="싫어하는 것" value={profile.dislikes} wide />
                          <PanelRow label="취미" value={profile.hobby} wide />
                        </div>
                      </div>
                      {(profile.appearance || profile.clothing) && (
                        <div className="mt-1">
                          <button type="button" aria-expanded={showLooks} aria-controls="profile-appearance" onClick={() => setShowLooks((v) => !v)}
                            className={`${MORE_CLS} w-full justify-between font-bold`}>
                            {showLooks ? "외형·복장 접기" : "외형·복장 자세히 보기"}
                            <ChevronDown size={16} className={`transition-transform motion-reduce:transition-none ${showLooks ? "rotate-180" : ""}`} />
                          </button>
                          {showLooks && (
                            <div id="profile-appearance" className="space-y-3 pb-2 text-lc-ui text-lc-tx1 leading-relaxed whitespace-pre-line break-keep">
                              {profile.appearance && <p><span className="block text-lc-meta text-lc-tx2 mb-1">외형</span>{profile.appearance}</p>}
                              {profile.clothing && <p><span className="block text-lc-meta text-lc-tx2 mb-1">복장</span>{profile.clothing}</p>}
                            </div>
                          )}
                        </div>
                      )}
                      {profile.ugc && profile.creatorNickname && <p className="text-lc-meta text-lc-tx2 mt-4">창작자 · {profile.creatorNickname}</p>}
                    </div>
                    <div className="shrink-0 px-5 sm:px-8 pt-3 pb-[calc(16px+env(safe-area-inset-bottom))] sm:pt-4 sm:pb-5 border-t border-lc-line bg-lc-sheet-bottom">
                      <Button variant="primary" block icon={MessageCircle} disabled={ctaBusy} onClick={handleCta} className="min-h-[52px] text-[15.5px]">
                        {ctaBusy ? "입장 중…" : ctaLabel}
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </Motion.section>
          </Motion.div>
        )}
      </AnimatePresence>
    );
  }

  return (
    <AnimatePresence>
      {open && (
        <Motion.div
          className="fixed inset-0 z-[100]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={TRANSITION.quick}
        >
          {/* ═══ 배경 레이어 ═══ */}
          <div
            className="absolute inset-0 bg-lc-ink"
            onClick={handleBackdropClick}
          />

          {/* ═══ 로딩 ═══ */}
          {loading && (
            <div className="absolute inset-0 z-10 flex items-center justify-center">
              <span className="w-10 h-10 rounded-full border-2 border-lc-accent/20 border-t-lc-accent animate-spin motion-reduce:animate-[spin_2.8s_linear_infinite]" />
            </div>
          )}

          {/* ═══ A안 「첫 만남」 — immersive ═══ */}
          {!loading && profile && variant === "immersive" && (
            <Motion.div
              className="absolute inset-0 z-10 overflow-y-auto custom-scrollbar"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={TRANSITION.line}
              // 콘텐츠 칼럼 바깥(빈 배경) 클릭 = 배경 클릭 닫기 (250ms 가드)
              onClick={(e) => { if (e.target === e.currentTarget) handleBackdropClick(); }}
            >
              {/* 풀블리드 배경 + 먹색 스크림 (위 40%부터 하단으로) */}
              <div className="fixed inset-0 pointer-events-none bg-lc-surface">
                <LcImage
                  src={imageSrc(profile.defaultImageUrl || profile.thumbnailUrl, 1280)}
                  priority
                  fallback={<span className="flex h-full w-full items-center justify-center text-lc-tx2"><User size={72} strokeWidth={1.5} /></span>}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-lc-ink via-lc-ink/80 via-[32%] to-transparent to-[60%]" />
              </div>

              {/* 상단바 — 뒤로가기 원형 버튼 */}
              <div className="sticky top-0 z-20 flex items-center px-4 sm:px-6 pt-4">
                <IconButton
                  icon={ChevronLeft}
                  label="뒤로가기"
                  onClick={handleClose}
                  onMouseEnter={() => sfx.hover()}
                  className="backdrop-blur-sm"
                />
              </div>

              {/* 하단 콘텐츠 — 상단 여백(일러스트 노출부) 클릭도 배경 클릭으로 취급 */}
              <div
                className="relative z-10 max-w-lg mx-auto px-5 sm:px-6 pt-[38vh] pb-8"
                onClick={(e) => { if (e.target === e.currentTarget) handleBackdropClick(); }}
              >
                {/* 무드 태그 칩 + 세계관 배지 */}
                <div className="flex flex-wrap items-center gap-1.5 mb-3">
                  {(profile.moodTags || []).map((tag) => (
                    <span key={tag} className={`${CHIP_CLS} backdrop-blur-sm`}>
                      {tag}
                    </span>
                  ))}
                  {profile.worldName && (
                    <span className={`${CHIP_CLS} backdrop-blur-sm !border-lc-teal/40 !text-lc-teal`}>
                      🌙 {profile.worldName}
                    </span>
                  )}
                </div>

                {/* 이름 (대형 800) + 나이·역할 */}
                <h1 className="text-[36px] sm:text-[44px] font-extrabold leading-[1.1] tracking-tight text-lc-tx0 drop-shadow-lg break-words">
                  {profile.name}
                </h1>
                {ageRole && <p className="text-[14.5px] text-lc-tx1 mt-2">{ageRole}</p>}
                {profile.ugc && profile.creatorNickname && (
                  <p className="text-lc-meta text-lc-tx2 mt-1">
                    창작자 · {profile.creatorNickname}
                  </p>
                )}
                {/* [2026-08-05 난이도 배지 승격] 이름/역할 라인 하단 독립 슬롯 (풀블리드 위 blur) */}
                {DIFFICULTY_META[profile.difficulty] && (
                  <div className="mt-2.5">
                    <DifficultyBadge difficulty={profile.difficulty} size="lg" blur />
                  </div>
                )}

                {/* 반투명 시트 */}
                <div className="mt-5 -mx-5 sm:-mx-6 rounded-t-lc-3 bg-lc-glass backdrop-blur-lc border-t border-lc-line px-5 sm:px-6 pt-5 pb-6">
                  {/* 신상 2×2 그리드 */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <VitalCard label="키 · Height" value={profile.height} />
                    <VitalCard label="취미 · Hobby" value={profile.hobby} />
                    <VitalCard label="좋아하는 것 · Likes" value={profile.likes} />
                    <VitalCard label="싫어하는 것 · Dislikes" value={profile.dislikes} />
                  </div>

                  {/* introTeaser — 세리프 인용 */}
                  <blockquote className="mt-5 pl-4 border-l-[3px] border-lc-accent font-lc-serif leading-relaxed">
                    {(profile.profileQuote || profile.introTeaser) ? (
                      <span className="text-[16px] text-lc-tx0">{(profile.profileQuote || profile.introTeaser)}</span>
                    ) : (
                      <span className="text-lc-ui text-lc-tx2">기록 없음</span>
                    )}
                  </blockquote>

                  {/* CTA */}
                  <Button
                    variant="primary"
                    block
                    icon={MessageCircle}
                    disabled={ctaBusy}
                    onClick={handleCta}
                    onMouseEnter={() => sfx.hover()}
                    className="mt-6 min-h-[52px] text-[15.5px]"
                  >
                    {ctaBusy ? "입장 중…" : ctaLabel}
                  </Button>

                  {/* 외형·복장 서술 — 고스트 링크 접이식 */}
                  {(profile.appearance || profile.clothing) && (
                    <div className="mt-2">
                      <button
                        type="button"
                        onClick={() => {
                          sfx.click();
                          setShowLooks((v) => !v);
                        }}
                        className={`${MORE_CLS} mx-auto px-3`}
                      >
                        {showLooks ? "외형 서술 접기" : "외형·복장 자세히 보기"}
                        <ChevronDown
                          size={15}
                          className={`transition-transform motion-reduce:transition-none ${showLooks ? "rotate-180" : ""}`}
                        />
                      </button>
                      <AnimatePresence>
                        {showLooks && (
                          <Motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={TRANSITION.quick}
                            className="overflow-hidden"
                          >
                            <div className="pt-2 space-y-3">
                              {profile.appearance && (
                                <div>
                                  <div className="text-lc-meta text-lc-tx2 mb-1">
                                    외형
                                  </div>
                                  <p className="text-lc-ui text-lc-tx1 leading-relaxed whitespace-pre-line break-keep">
                                    {profile.appearance}
                                  </p>
                                </div>
                              )}
                              {profile.clothing && (
                                <div>
                                  <div className="text-lc-meta text-lc-tx2 mb-1">
                                    복장
                                  </div>
                                  <p className="text-lc-ui text-lc-tx1 leading-relaxed whitespace-pre-line break-keep">
                                    {profile.clothing}
                                  </p>
                                </div>
                              )}
                            </div>
                          </Motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}
                </div>
              </div>
            </Motion.div>
          )}

          {/* ═══ B안 「인물 기록」 — dossier ═══ */}
          {!loading && profile && variant === "dossier" && (
            <Motion.div
              className="absolute inset-0 z-10 overflow-y-auto custom-scrollbar"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={TRANSITION.line}
            >
              <div
                className="min-h-full bg-lc-bg"
                // 문서 칼럼 바깥(빈 배경) 클릭 = 배경 클릭 닫기 (250ms 가드)
                onClick={(e) => { if (e.target === e.currentTarget) handleBackdropClick(); }}
              >
                <div className="max-w-xl mx-auto px-5 sm:px-6 py-6">
                  {/* 헤더행 — CHARACTER FILE / NO.XXX + 닫기 */}
                  <div className="flex items-center justify-between pb-3 border-b border-lc-line-strong">
                    <div
                      className="flex items-center gap-3 text-[12px] text-lc-tx2"
                      style={{ fontFamily: MONO_STACK, letterSpacing: "0.2em" }}
                    >
                      <span>CHARACTER FILE</span>
                      <span className="text-lc-tx2/50">/</span>
                      <span className="text-lc-accent">
                        NO.{String(profile.characterId ?? characterId).padStart(3, "0")}
                      </span>
                    </div>
                    <IconButton
                      icon={X}
                      label="닫기"
                      tone="solid"
                      onClick={handleClose}
                      onMouseEnter={() => sfx.hover()}
                    />
                  </div>

                  {/* 초상 + 이름 + slug */}
                  <div className="flex items-start gap-4 mt-5">
                    <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-lc-2 overflow-hidden border border-lc-line bg-lc-surface flex-shrink-0">
                      <LcImage
                        src={imageSrc(profile.thumbnailUrl || profile.defaultImageUrl, 160)}
                        priority
                        sheen={false}
                        fallback={<span className="flex h-full w-full items-center justify-center text-lc-tx2"><User size={30} strokeWidth={1.5} /></span>}
                      />
                    </div>
                    <div className="min-w-0 pt-1">
                      <h1 className="text-lc-h1 text-lc-tx0 tracking-tight break-words">
                        {profile.name}
                      </h1>
                      {profile.slug && (
                        <p
                          className="text-lc-meta text-lc-tx2 lowercase mt-1"
                          style={{ letterSpacing: "0.2em" }}
                        >
                          {profile.slug}
                        </p>
                      )}
                      {/* 무드 태그 — 스탬프 칩 (살짝 기울임) */}
                      {(profile.moodTags || []).length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-3">
                          {profile.moodTags.map((tag, i) => (
                            <span
                              key={tag}
                              className="inline-block text-[12px] font-bold px-2 py-0.5 rounded-md border-[1.5px] border-lc-accent/50 text-lc-accent uppercase"
                              style={{ transform: `rotate(${i % 2 === 0 ? -2 : 1.5}deg)` }}
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 레코드 행 리스트 */}
                  <div className="mt-6">
                    <DossierRow
                      label="나이"
                      value={profile.age != null ? `${profile.age}세` : null}
                    />
                    <DossierRow label="역할" value={profile.role} />
                    {/* [2026-08-05 난이도 배지 승격] 텍스트 행 → 색 배지 (없으면 "기록 없음" 유지) */}
                    <DossierRow
                      label="공략 난이도"
                      value={
                        DIFFICULTY_META[profile.difficulty] ? (
                          <DifficultyBadge difficulty={profile.difficulty} />
                        ) : null
                      }
                    />
                    <DossierRow label="키" value={profile.height} />
                    <DossierRow label="좋아하는 것" value={profile.likes} />
                    <DossierRow label="싫어하는 것" value={profile.dislikes} />
                    <DossierRow label="취미" value={profile.hobby} />
                    <DossierRow label="세계관" value={profile.worldName} />
                    {profile.ugc && (
                      <DossierRow label="크리에이터" value={profile.creatorNickname} />
                    )}
                  </div>

                  {/* 첫인사 발췌 인용 */}
                  <div className="mt-7">
                    <div
                      className="text-[12px] text-lc-tx2 mb-2.5"
                      style={{ fontFamily: MONO_STACK, letterSpacing: "0.2em" }}
                    >
                      FIRST GREETING — 발췌
                    </div>
                    <div className="relative rounded-lc-2 bg-lc-surface border border-lc-line px-5 py-4">
                      <span className="absolute -top-2 left-3 font-lc-serif text-3xl text-lc-accent/60 leading-none select-none">
                        “
                      </span>
                      {(profile.profileQuote || profile.greetingExcerpt) ? (
                        <p className="font-lc-serif text-[15px] text-lc-tx0 leading-relaxed break-keep">
                          {(profile.profileQuote || profile.greetingExcerpt)}
                        </p>
                      ) : (
                        <p className="text-lc-ui text-lc-tx2">기록 없음</p>
                      )}
                    </div>
                  </div>

                  {/* 하단 CTA */}
                  <Button
                    variant="primary"
                    block
                    icon={MessageCircle}
                    disabled={ctaBusy}
                    onClick={handleCta}
                    onMouseEnter={() => sfx.hover()}
                    className="mt-7 min-h-[52px] text-[15.5px]"
                  >
                    {ctaBusy ? "입장 중…" : ctaLabel}
                  </Button>
                </div>
              </div>
            </Motion.div>
          )}

          {/* ═══ 에러 토스트 ═══ */}
          <AnimatePresence>
            {errorToast && (
              <Motion.div
                className={TOAST_CLS}
                initial={{ x: "-50%", y: 30, opacity: 0, scale: 0.9 }}
                animate={{ x: "-50%", y: 0, opacity: 1, scale: 1 }}
                exit={{ x: "-50%", y: 30, opacity: 0, scale: 0.9 }}
                transition={SPRING.pop}
              >
                {errorToast}
              </Motion.div>
            )}
          </AnimatePresence>
        </Motion.div>
      )}
    </AnimatePresence>
  );
}
