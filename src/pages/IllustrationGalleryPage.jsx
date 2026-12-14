import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
// eslint-disable-next-line no-unused-vars -- motion은 <motion.div> JSX 멤버로 사용(jsx-uses-vars 미설정 오탐)
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Download, X, Image, Sparkles } from 'lucide-react';
import api from '../api/axios';
import { sfx } from '../utils/sfx';
import { EmptyState, ErrorState } from './lobby2/lobby2Ui';
import LcImage from '../design/LcImage';
import { imageSrc } from '../design/image';
import { TRANSITION, STAGGER } from '../design/motion';

// [로비 개편 R3] 겉모습만 lc-* 토큰으로 — 디자인 정본: aichat docs/71_assets/lobby_redesign_mockup_r3.html '일러스트'
const FOCUS_RING = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent';
const TILE_FALLBACK = (
  <span className="absolute inset-0 grid place-items-center text-lc-tx2"><Image size={26} strokeWidth={1.6} /></span>
);

/**
 * [Phase 5.5-Illust] 일러스트 갤러리
 *
 * 유저가 실시간 생성한 모든 캐릭터 일러스트를 열람.
 * - 썸네일 그리드 → 클릭 시 풀스크린 뷰어(다운로드 링크)
 *
 * 모드 2종:
 * - 풀스크린 모드(기존 하위호환 — ChatPage/ChatPageV2): isOpen/onClose/characters(필터 탭)
 * - embedded 모드 [블록 A R2]: 보관함 '일러스트' 세그먼트 인탭 그리드
 *   (디자인 정본: aichat docs/15_assets/lobby_redesign_mockup.html '보관함' 화면).
 *   페이지 크롬(헤더·필터 탭) 없이 4:3 타일 + 하단 스크림 + 캡션만.
 *   로딩/빈/오류는 lobbyUi 상태 3종(정본 '상태' 화면 카피). 뷰어는 그대로 재사용.
 */

const IllustrationGalleryPage = ({ isOpen = false, onClose, characters = [], embedded = false }) => {
  const navigate = useNavigate();
  const [illustrations, setIllustrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selectedChar, setSelectedChar] = useState(null); // null = 전체 (풀스크린 모드 전용 필터)
  const [viewerImage, setViewerImage] = useState(null); // 풀스크린 뷰어

  // 로비 인탭에서는 클릭 SFX 금지 (사운드 정책)
  const uiClick = () => { if (!embedded) sfx.click(); };

  // ━━━ 갤러리 로드 ━━━
  const loadGallery = useCallback(async (characterId) => {
    setLoading(true);
    setLoadError(false);
    try {
      const params = characterId ? { characterId } : {};
      const res = await api.get('/illustrations/gallery', { params });
      setIllustrations(res.data || []);
    } catch (err) {
      console.error('Gallery load failed:', err);
      setIllustrations([]);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (embedded || isOpen) {
      loadGallery(embedded ? null : selectedChar);
    }
  }, [embedded, isOpen, selectedChar, loadGallery]);

  // ━━━ 풀스크린 뷰어 (양 모드 공용 — fixed 오버레이) ━━━
  const viewerOverlay = (
    <AnimatePresence>
      {viewerImage && (
        <motion.div
          className="fixed inset-0 z-[300] bg-lc-ink flex items-center justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={TRANSITION.quick}
          onClick={() => { uiClick(); setViewerImage(null); }}
        >
          <button
            className={`absolute top-4 right-4 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-lc-line bg-lc-ink/55 text-lc-tx0 backdrop-blur-lc transition-colors duration-150 hover:bg-lc-ink/75 sm:top-5 sm:right-5 ${FOCUS_RING}`}
            onClick={() => { uiClick(); setViewerImage(null); }}
          >
            <X size={20} />
          </button>

          <motion.img
            src={viewerImage.imageUrl}
            alt={`${viewerImage.characterName} illustration`}
            className="max-w-full max-h-full object-contain"
            initial={{ scale: 0.9 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0.9 }}
            onClick={(e) => e.stopPropagation()}
          />

          {/* 하단 정보 */}
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-lc-ink/90 to-transparent p-4 pt-10 sm:p-5 sm:pt-12">
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-lc-name text-lc-tx0">{viewerImage.characterName}</p>
                <p className="mt-0.5 text-lc-meta text-lc-tx1">
                  {viewerImage.createdAt?.split('T')[0]}
                  {viewerImage.emotion && ` · ${viewerImage.emotion}`}
                </p>
              </div>
              <a
                href={viewerImage.imageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex min-h-lc-tap flex-none items-center gap-1.5 rounded-lc-1 border border-lc-line-strong bg-lc-surface/70 px-4 text-lc-chip text-lc-tx0 backdrop-blur-lc transition-colors duration-150 hover:bg-lc-surface2 ${FOCUS_RING}`}
                onClick={(e) => e.stopPropagation()}
              >
                <Download size={14} />
                다운로드
              </a>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  // ═══════════ 인탭 모드 (보관함 '일러스트' 세그먼트) ═══════════
  if (embedded) {
    return (
      <div>
        {loading ? (
          <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="aspect-[4/3] rounded-lc-2 border border-lc-line bg-lc-surface/60 animate-pulse motion-reduce:animate-none" />
            ))}
          </div>
        ) : loadError ? (
          <ErrorState onRetry={() => loadGallery(null)} />
        ) : illustrations.length === 0 ? (
          <EmptyState
            icon={Image}
            title="수집한 장면이 아직 없어요"
            desc="이야기 속 특별한 순간이 그림으로 남아요"
            ctaLabel="캐릭터 만나러 가기"
            onCta={() => navigate('/')}
          />
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4">
            {illustrations.map((illust) => (
              <button
                key={illust.id}
                onClick={() => setViewerImage(illust)}
                className={`relative isolate aspect-[4/3] overflow-hidden rounded-lc-2 border border-lc-line bg-lc-surface transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-1 hover:border-lc-line-strong hover:shadow-lc-lift motion-reduce:transition-colors motion-reduce:hover:translate-y-0 ${FOCUS_RING}`}
              >
                <LcImage src={imageSrc(illust.imageUrl, 320)} fallback={TILE_FALLBACK} />
                <span className="pointer-events-none absolute inset-x-0 bottom-0 h-[60%] bg-gradient-to-t from-lc-ink/90 to-transparent" aria-hidden="true" />
                <span className="absolute left-3 right-3 bottom-2.5 truncate text-left text-lc-chip text-lc-tx0">
                  {illust.characterName}{illust.emotion ? ` — ${illust.emotion}` : ''}
                </span>
              </button>
            ))}
          </div>
        )}
        {viewerOverlay}
      </div>
    );
  }

  // ═══════════ 풀스크린 모드 (기존 사용처 하위호환 — ChatPage/ChatPageV2) ═══════════
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-[250] flex flex-col bg-lc-bg"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={TRANSITION.quick}
      >
        {/* ═══ Header ═══ */}
        <div className="flex items-center justify-between px-3 pt-3 pb-2 sm:px-4 sm:pt-4">
          <button onClick={onClose} className={`grid h-11 w-11 place-items-center rounded-full text-lc-tx1 transition-colors duration-150 hover:bg-white/5 hover:text-lc-tx0 ${FOCUS_RING}`}>
            <ArrowLeft size={22} />
          </button>
          <h1 className="flex items-center gap-2 text-lc-title text-lc-tx0">
            <Sparkles size={18} className="text-lc-accent" />
            일러스트 갤러리
          </h1>
          <div className="w-11" /> {/* 스페이서 */}
        </div>

        {/* ═══ 캐릭터 필터 탭 ═══ */}
        <div className="px-4 pb-3">
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
            <button
              onClick={() => setSelectedChar(null)}
              className={`min-h-lc-tap shrink-0 rounded-full border px-4 text-lc-chip transition-colors duration-150 ${FOCUS_RING} ${
                selectedChar === null
                  ? 'border-transparent bg-lc-accent text-lc-accent-ink'
                  : 'border-lc-line bg-lc-surface/70 text-lc-tx1 hover:bg-lc-surface2 hover:text-lc-tx0'
              }`}
            >
              전체
            </button>
            {characters.map((char) => (
              <button
                key={char.id}
                onClick={() => setSelectedChar(char.id)}
                className={`min-h-lc-tap shrink-0 rounded-full border px-4 text-lc-chip transition-colors duration-150 ${FOCUS_RING} ${
                  selectedChar === char.id
                    ? 'border-transparent bg-lc-accent text-lc-accent-ink'
                    : 'border-lc-line bg-lc-surface/70 text-lc-tx1 hover:bg-lc-surface2 hover:text-lc-tx0'
                }`}
              >
                {char.name}
              </button>
            ))}
          </div>
        </div>

        {/* ═══ 갤러리 그리드 ═══ */}
        <div className="flex-1 overflow-y-auto custom-scrollbar px-4 pb-8">
          {loading ? (
            <div className="flex items-center justify-center h-40">
              <motion.div
                className="w-8 h-8 border-2 border-lc-accent/30 border-t-lc-accent rounded-full"
                animate={{ rotate: 360 }}
                transition={{ duration: 1.2, repeat: Infinity, ease: 'linear' }}
              />
            </div>
          ) : illustrations.length === 0 ? (
            <div className="text-center py-20">
              <Image size={48} className="text-lc-tx2 mx-auto mb-4" />
              <p className="text-lc-ui text-lc-tx1">아직 수집된 일러스트가 없습니다</p>
              <p className="text-lc-meta text-lc-tx2 mt-1">대화 중 특별한 순간에 일러스트를 생성해보세요</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              {illustrations.map((illust, idx) => (
                <motion.div
                  key={illust.id}
                  className="group relative isolate aspect-square cursor-pointer overflow-hidden rounded-lc-2 border border-lc-line bg-lc-surface shadow-lc-pop"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...TRANSITION.quick, delay: idx * STAGGER.list }}
                  onClick={() => { sfx.click(); setViewerImage(illust); }}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <span className="sr-only">{illust.characterName} 일러스트</span>
                  <span className="absolute inset-0 transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100">
                    <LcImage src={imageSrc(illust.imageUrl, 480)} fallback={TILE_FALLBACK} />
                  </span>

                  {/* 오버레이 */}
                  <div className="absolute inset-0 bg-gradient-to-t from-lc-ink/85 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                    <div className="absolute bottom-2.5 left-2.5 right-2.5">
                      <p className="break-keep text-lc-chip text-lc-tx0">{illust.characterName}</p>
                      <div className="flex items-center gap-1.5 mt-1">
                        {illust.triggerType === 'PROMOTION' && (
                          <span className="rounded-full border border-lc-line bg-lc-ink/60 px-2 py-0.5 text-[12px] font-semibold text-lc-warn">승급</span>
                        )}
                        {illust.triggerType === 'ENDING' && (
                          <span className="rounded-full border border-lc-line bg-lc-ink/60 px-2 py-0.5 text-[12px] font-semibold text-lc-thought">엔딩</span>
                        )}
                        {illust.triggerType === 'MANUAL' && (
                          <span className="rounded-full border border-lc-line bg-lc-ink/60 px-2 py-0.5 text-[12px] font-semibold text-lc-accent">수동</span>
                        )}
                      </div>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>

        {viewerOverlay}
      </motion.div>
    </AnimatePresence>
  );
};

export default IllustrationGalleryPage;
