// eslint-disable-next-line no-unused-vars -- motion은 <motion.div> JSX 멤버로 사용(jsx-uses-vars 미설정 오탐)
import { motion, AnimatePresence } from "framer-motion";
import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Award, Lock, Sparkles, ChevronLeft } from "lucide-react";
import api from "../api/axios";
import { sfx } from "../utils/sfx";
import { EmptyState, ErrorState } from "../pages/lobby2/lobby2Ui";
import { Button } from "../design/ui";
import { TRANSITION, SPRING, DUR, EASE, STAGGER } from "../design/motion";

// [로비 개편 R3] 겉모습만 lc-* 토큰으로 — 디자인 정본: aichat docs/71_assets/lobby_redesign_mockup_r3.html '업적'
const FOCUS_RING = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent";

// ═══════════════════════════════════════════════════════════════
//  [Phase 4.4] AchievementGallery — 업적 수집 갤러리
//
//  설정 패널 내 별도 뷰로 열리며, 해금/미해금 업적을
//  우표 컬렉션 스타일로 표시.
//
//  Props:
//    onClose    — 갤러리 닫기 콜백 (모달/드로어 모드 전용)
//    userScope  — [블록 A 보관함] true면 방 무관 유저 스코프 API(/achievements/gallery) 사용.
//                 기존 방 URL 경로는 챗 내 열람 호환으로 유지(roomId는 localStorage).
//    embedded   — [블록 A R2] true면 보관함 '업적' 세그먼트 인탭 그리드
//                 (디자인 정본: aichat docs/15_assets/lobby_redesign_mockup.html '보관함' 화면).
//                 드로어 크롬(헤더·프로그레스 바) 없이 타일만 — 잠김은 opacity-45+grayscale.
//                 기존 챗 드로어 사용처(ChatPage/ChatPageV2)는 그대로 하위호환.
// ═══════════════════════════════════════════════════════════════

// 업적 카테고리 표시 — 면은 중립, 구분은 작은 점·글자색으로만 (R3)
const CATEGORY_STYLES = {
  ENDING: {
    dot: "bg-lc-thought",
    accent: "text-lc-thought",
    label: "Endings",
  },
  SPECIAL: {
    dot: "bg-lc-warn",
    accent: "text-lc-warn",
    label: "Special",
  },
};

const AchievementGallery = ({ onClose, userScope = false, embedded = false }) => {
  const navigate = useNavigate();
  const [gallery, setGallery] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selectedAchievement, setSelectedAchievement] = useState(null);

  useEffect(() => {
    // 로비 인탭은 무음 (사운드 정책 — 호버/클릭/전환 SFX 금지)
    if (!embedded) sfx.wooshLight();
  }, [embedded]);

  const fetchGallery = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      // [블록 A] 보관함(유저 스코프)은 방 컨텍스트가 없다 — 전역 갤러리 API 사용.
      //   구 로비의 '수집품'은 localStorage.roomId 의존이라 방 미진입 신규에게 항상 실패했다.
      const roomId = localStorage.getItem("roomId");
      const path = userScope || !roomId
        ? "/achievements/gallery"
        : `/achievements/rooms/${roomId}/gallery`;
      const res = await api.get(path);
      setGallery(res.data);
    } catch (err) {
      console.error("Failed to fetch achievements", err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [userScope]);

  useEffect(() => { fetchGallery(); }, [fetchGallery]);

  // ── 업적 상세 모달 (모달/인탭 공용 — 인탭에서는 fixed 오버레이) ──
  const detailModal = (
    <AnimatePresence>
      {selectedAchievement && (
        <motion.div
          className={`${embedded ? "fixed z-[80]" : "absolute z-50"} inset-0 flex items-center justify-center bg-lc-veil backdrop-blur-lc`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={TRANSITION.quick}
          onClick={() => setSelectedAchievement(null)}
        >
          <motion.div
            className="mx-6 w-full max-w-xs space-y-3 rounded-lc-3 border border-lc-line-strong bg-gradient-to-b from-lc-sheet-top to-lc-sheet-bottom p-7 text-center shadow-lc-modal"
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={SPRING.pop}
            onClick={(e) => e.stopPropagation()}
          >
            <span className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-lc-accent/[0.14] text-5xl">{selectedAchievement.icon}</span>
            <h3 className="text-lc-title text-lc-tx0">{selectedAchievement.titleKo}</h3>
            <p className="text-lc-meta tracking-wider text-lc-tx2">{selectedAchievement.title}</p>
            <p className="break-keep text-lc-ui leading-relaxed text-lc-tx1">{selectedAchievement.description}</p>
            {selectedAchievement.unlockedAt && (
              <p className="mt-2 text-lc-meta text-lc-tx2">
                획득: {new Date(selectedAchievement.unlockedAt).toLocaleDateString("ko-KR")}
              </p>
            )}
            <Button
              variant="secondary"
              onClick={() => setSelectedAchievement(null)}
              className="!mt-5 px-6"
            >
              닫기
            </Button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  // ═══════════ 인탭 모드 (보관함 '업적' 세그먼트) ═══════════
  if (embedded) {
    if (loading) {
      return (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(156px,1fr))] sm:gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="rounded-lc-2 border border-lc-line bg-lc-surface/50 px-3 py-4">
              <div className="mx-auto mb-2.5 h-[46px] w-[46px] rounded-full bg-white/[0.07] animate-pulse motion-reduce:animate-none" />
              <div className="h-3.5 rounded bg-white/[0.08] animate-pulse motion-reduce:animate-none" />
              <div className="mx-auto mt-2 h-3 w-3/5 rounded bg-white/[0.06] animate-pulse motion-reduce:animate-none" />
            </div>
          ))}
        </div>
      );
    }
    if (loadError || !gallery) return <ErrorState onRetry={fetchGallery} />;
    if ((gallery.unlocked?.length ?? 0) === 0) {
      return (
        <EmptyState
          icon={Award}
          title="첫 업적이 기다리고 있어요"
          desc="대화를 시작하면 하나씩 열려요"
          ctaLabel="캐릭터 만나러 가기"
          onCta={() => navigate("/")}
        />
      );
    }
    return (
      <div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(156px,1fr))] sm:gap-3">
          {gallery.unlocked.map((a) => (
            <button
              key={a.code}
              onClick={() => setSelectedAchievement(a)}
              className={`min-w-0 rounded-lc-2 border border-lc-line bg-lc-surface/60 px-3 py-4 text-center transition-[transform,border-color,background-color] duration-200 hover:-translate-y-1 hover:border-lc-line-strong hover:bg-lc-surface motion-reduce:transition-colors motion-reduce:hover:translate-y-0 ${FOCUS_RING}`}
            >
              <span className="mx-auto mb-2.5 flex h-[46px] w-[46px] items-center justify-center rounded-full bg-lc-accent/[0.14] text-[21px]">
                {a.icon}
              </span>
              <span className="block truncate text-lc-ui font-bold text-lc-tx0">{a.titleKo}</span>
              <span className="mt-1 block truncate text-lc-meta text-lc-tx2">{a.description}</span>
            </button>
          ))}
          {(gallery.locked || []).map((a) => (
            <div
              key={a.code}
              className="min-w-0 rounded-lc-2 border border-dashed border-lc-line-strong bg-lc-surface/30 px-3 py-4 text-center opacity-60"
            >
              <span className="mx-auto mb-2.5 flex h-[46px] w-[46px] items-center justify-center rounded-full border border-lc-line bg-lc-ink/40 text-[21px] grayscale">
                🔒
              </span>
              <span className="block text-lc-ui font-bold text-lc-tx1">???</span>
              <span className="mt-1 block text-lc-meta text-lc-tx2">아직 잠겨 있어요</span>
            </div>
          ))}
        </div>
        {detailModal}
      </div>
    );
  }

  // ═══════════ 드로어 모드 (기존 사용처 하위호환 — ChatPage/ChatPageV2) ═══════════
  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-lc-ui text-lc-tx2 animate-pulse motion-reduce:animate-none">Loading achievements...</div>
      </div>
    );
  }

  if (!gallery) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-lc-ui text-lc-tx1">업적을 불러올 수 없습니다.</div>
      </div>
    );
  }

  // 카테고리별 분류
  const endingUnlocked = gallery.unlocked.filter(a => a.type === "ENDING");
  const endingLocked = gallery.locked.filter(a => a.type === "ENDING");
  const specialUnlocked = gallery.unlocked.filter(a => a.type === "SPECIAL");
  const specialLocked = gallery.locked.filter(a => a.type === "SPECIAL");

  const renderBadge = (achievement, isLocked = false) => {
    const style = CATEGORY_STYLES[achievement.type] || CATEGORY_STYLES.SPECIAL;

    return (
      <motion.button
        key={achievement.code}
        onClick={() => { if (!isLocked) { sfx.click(); setSelectedAchievement(achievement); } }}
        className={`relative flex min-w-0 flex-col items-center gap-2 rounded-lc-2 border p-3.5 transition-colors duration-150 ${FOCUS_RING} ${
          isLocked
            ? "cursor-default border-dashed border-lc-line bg-lc-surface/30 opacity-60 grayscale"
            : "cursor-pointer border-lc-line bg-lc-surface/60 hover:border-lc-line-strong hover:bg-lc-surface"
        }`}
        whileHover={!isLocked ? { y: -2 } : {}}
        whileTap={!isLocked ? { scale: 0.95 } : {}}
        layout
      >
        {/* 아이콘 */}
        <div className={`relative flex h-14 w-14 items-center justify-center rounded-full text-2xl ${
          isLocked ? "border border-lc-line bg-lc-ink/40" : "bg-lc-accent/[0.14]"
        }`}>
          {isLocked ? (
            <Lock size={20} className="text-lc-tx2" />
          ) : (
            <span>{achievement.icon}</span>
          )}
          {/* 카테고리 점 — 색면 대신 작은 점으로만 구분 */}
          {!isLocked && <span className={`absolute bottom-0.5 right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-lc-bg ${style.dot}`} aria-hidden="true" />}
        </div>

        {/* 이름 */}
        <div className="min-w-0 max-w-full text-center">
          <p className={`break-keep text-[13px] font-bold leading-snug ${isLocked ? "text-lc-tx2" : "text-lc-tx0"}`}>
            {isLocked ? "???" : achievement.titleKo}
          </p>
          <p className="mt-0.5 break-words text-[12px] leading-snug text-lc-tx2">
            {isLocked ? "미발견" : achievement.title}
          </p>
        </div>

        {/* NEW 배지 */}
        {!isLocked && achievement.unlockedAt && isRecent(achievement.unlockedAt) && (
          <motion.div
            className="absolute -right-1 -top-1 rounded-full bg-lc-accent px-2 py-0.5 text-[12px] font-black leading-none text-lc-accent-ink"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={SPRING.pop}
          >
            NEW
          </motion.div>
        )}
      </motion.button>
    );
  };

  const renderCategory = (label, icon, unlocked, locked, style) => (
    <section className="space-y-4">
      <div className="flex items-center gap-2">
        {icon}
        <h3 className={`text-lc-chip tracking-wider ${style.accent}`}>{label}</h3>
        <span className="ml-auto text-lc-meta tabular-nums text-lc-tx2">
          {unlocked.length}/{unlocked.length + locked.length}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        {unlocked.map(a => renderBadge(a, false))}
        {locked.map(a => renderBadge(a, true))}
      </div>
    </section>
  );

  return (
    <div className="flex flex-col h-full">
      {/* 헤더 */}
      <div className="flex items-center justify-between border-b border-lc-line bg-lc-surface/50 px-4 py-4 sm:px-5">
        <div className="flex items-center gap-2">
          <button onClick={() => { sfx.click(); onClose?.(); }} className={`-ml-2 grid h-11 w-11 place-items-center rounded-full text-lc-tx1 transition-colors duration-150 hover:bg-white/5 hover:text-lc-tx0 ${FOCUS_RING}`}>
            <ChevronLeft size={20} />
          </button>
          <h2 className="flex items-center gap-2 text-lc-title text-lc-tx0">
            <Award size={20} className="text-lc-accent" />
            Achievements
          </h2>
        </div>
        <div className="text-lc-meta tabular-nums text-lc-tx2">
          {gallery.unlockedCount}/{gallery.totalCount} collected
        </div>
      </div>

      {/* 프로그레스 바 */}
      <div className="px-4 pb-2 pt-4 sm:px-5">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-lc-ink/60">
          <motion.div
            className="h-full rounded-full bg-lc-accent"
            initial={{ width: 0 }}
            animate={{ width: `${(gallery.unlockedCount / gallery.totalCount) * 100}%` }}
            transition={{ duration: DUR.enter, ease: EASE.out, delay: STAGGER.gain }}
          />
        </div>
        <p className="mt-1.5 text-right text-lc-meta tabular-nums text-lc-tx2">
          완성도 {Math.round((gallery.unlockedCount / gallery.totalCount) * 100)}%
        </p>
      </div>

      {/* 컨텐츠 */}
      <div className="flex-1 overflow-y-auto p-4 space-y-8 pb-24 custom-scrollbar sm:p-5">
        {renderCategory(
          "Endings",
          <Sparkles size={14} className="text-lc-thought" />,
          endingUnlocked, endingLocked,
          CATEGORY_STYLES.ENDING
        )}

        <div className="h-px bg-lc-line" />

        {renderCategory(
          "Special",
          <Sparkles size={14} className="text-lc-warn" />,
          specialUnlocked, specialLocked,
          CATEGORY_STYLES.SPECIAL
        )}

        {/* 힌트 섹션 */}
        {gallery.unlockedCount < gallery.totalCount && (
          <div className="mt-4 rounded-lc-2 border border-dashed border-lc-line bg-lc-surface/30 p-4 text-center">
            <p className="break-keep text-lc-meta leading-relaxed text-lc-tx2">
              미발견 업적이 {gallery.totalCount - gallery.unlockedCount}개 남아있습니다.
              <br />다양한 대화를 시도해보세요.
            </p>
          </div>
        )}
      </div>

      {detailModal}
    </div>
  );
};

// 24시간 이내 획득이면 NEW 표시
function isRecent(dateStr) {
  if (!dateStr) return false;
  const diff = Date.now() - new Date(dateStr).getTime();
  return diff < 24 * 60 * 60 * 1000;
}

export default AchievementGallery;
