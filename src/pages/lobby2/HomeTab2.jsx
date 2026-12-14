import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { motion as Motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import api from "../../api/axios";
import { fetchMyTheaterSessions, fetchWorlds as fetchTheaterWorlds } from "../../api/TheaterLobbyApi";
import { getPrefGender, hasAnsweredPref, sortByPreference } from "../../utils/preference";
import { Button, IconButton } from "../../design/ui";
import { TRANSITION } from "../../design/motion";
import LcImage from "../../design/LcImage";
import { imageSrc } from "../../design/image";
import LobbyStage, { LobbyStageSkeleton } from "./LobbyStage";
import {
  Container, SectionHead, PosterCard, GlassChip, SkeletonPoster, SkeletonWide, ErrorState,
} from "./lobby2Ui";
import { RATE_LIMIT_MSG, rise } from "./lobby2Kit";

/**
 * [로비 개편 R3] 홈 탭 — 디자인 정본: aichat docs/71_assets/lobby_redesign_mockup_r3.html
 *
 * 데이터와 흐름은 종전 HomeTab(pages/lobby/HomeTab.jsx) 그대로다:
 *   피드(/lobby/feed) → 추천(회원은 선호 성별 우선 정렬)·창작 레일 / 월드(/lobby/worlds) 프리뷰 /
 *   회원의 가장 최근 활동 1건(대화방 + 극장 병합). 상태 계약(로딩·빈·오류 시 숨김/재시도)도 같다.
 * 달라진 것은 보이는 방식 — 이어하기와 소개 캐릭터가 무대 한 칸(LobbyStage)으로 합쳐졌다.
 */

const FEED_GRID = "grid grid-cols-2 gap-2.5 sm:gap-[18px] md:grid-cols-[repeat(auto-fill,minmax(196px,1fr))]";
const WORLD_GRID = "grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3";

const firstMood = (w) => {
  const mk = w?.moodKeywords;
  if (Array.isArray(mk)) return mk[0] || null;
  if (typeof mk === "string" && mk.trim()) return mk.split(",")[0].trim();
  return null;
};

const HERO_WAIT_MS = 2000; // 이어 할 방 확인을 이 이상 기다리지 않는다

export default function HomeTab2() {
  const navigate = useNavigate();
  const { guest, user, userInfo, enterRoom, openProfile } = useOutletContext();
  const nickname = userInfo?.nickname ?? user?.nickname ?? "";
  const reduceMotion = useReducedMotion();

  const [feed, setFeed] = useState(null);           // null=로딩(오류 미발생 시), []=빈
  const [feedError, setFeedError] = useState(null); // null | "rate" | "network"
  const [worlds, setWorlds] = useState(null);       // null=로딩, []=빈·오류(섹션 숨김)
  const [hero, setHero] = useState({ status: "loading", room: null }); // loading|ready|error

  const fetchFeed = useCallback(() => {
    api.get("/lobby/feed")
      .then((r) => setFeed((r.data.items || []).map((c) => ({ ...c, thumbnailUrl: c.thumbnailUrl || c.defaultImageUrl }))))
      .catch((e) => setFeedError(e?.response?.status === 429 ? "rate" : "network"));
  }, []);
  useEffect(() => { fetchFeed(); }, [fetchFeed]);
  const retryFeed = () => { setFeed(null); setFeedError(null); fetchFeed(); };

  useEffect(() => {
    api.get("/lobby/worlds")
      .then((r) => setWorlds(Array.isArray(r.data) ? r.data : []))
      .catch(() => setWorlds([]));
  }, []);

  const [theaterWorldIds, setTheaterWorldIds] = useState(new Set());
  useEffect(() => {
    fetchTheaterWorlds()
      .then((list) => setTheaterWorldIds(new Set((list || []).map((w) => w.id))))
      .catch(() => setTheaterWorldIds(new Set()));
  }, []);

  // 회원의 가장 최근 활동 1건 (대화방 + 극장 병합) — 종전과 같다
  useEffect(() => {
    if (guest) return undefined;
    let cancelled = false;
    (async () => {
      const [roomsRes, theaterRes] = await Promise.allSettled([
        api.get("/lobby/rooms").then((r) => r.data),
        fetchMyTheaterSessions(),
      ]);
      if (cancelled) return;
      // 양쪽 다 실패 = 오류 — '기록 0'과 구분해 거짓 첫 만남 안내를 막는다
      if (roomsRes.status === "rejected" && theaterRes.status === "rejected") {
        setHero({ status: "error", room: null });
        return;
      }
      const rooms = roomsRes.status === "fulfilled" && Array.isArray(roomsRes.value) ? roomsRes.value : [];
      const theater = theaterRes.status === "fulfilled" && Array.isArray(theaterRes.value) ? theaterRes.value : [];
      const merged = [
        ...rooms.map((r) => ({ ...r, type: "DIALOGUE" })),
        ...theater.map((s) => ({ ...s, type: "THEATER" })),
      ].sort((a, b) => new Date(b.lastActiveAt || 0) - new Date(a.lastActiveAt || 0));
      setHero({ status: "ready", room: merged[0] || null });
    })();
    return () => { cancelled = true; };
  }, [guest]);

  const feedLoading = feed === null && !feedError;
  const recommended = useMemo(() => {
    if (!feed) return [];
    return guest ? feed : sortByPreference(feed, getPrefGender());
  }, [feed, guest]);
  const ugcItems = useMemo(() => (feed || []).filter((i) => i.ugc), [feed]);
  const featuredItems = useMemo(() => recommended.slice(0, 4), [recommended]);

  const answered = !guest && hasAnsweredPref();
  const recTitle = guest ? "지금 만나볼 수 있는 캐릭터" : "추천 캐릭터";
  const recSub = guest
    ? "처음이라면 여기서 시작해 보세요"
    : answered ? "취향에 맞춰 순서를 정했어요" : "마음이 가는 캐릭터를 만나보세요";

  // 창작 레일 — 스크롤 위치에 맞춘 양끝 흐림과 화살표
  const railRef = useRef(null);
  const [railUi, setRailUi] = useState({ overflow: false, atStart: true, atEnd: true });
  const syncRail = useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const next = { overflow: max > 8, atStart: el.scrollLeft <= 8, atEnd: el.scrollLeft >= max - 8 };
    setRailUi((prev) => (prev.overflow === next.overflow && prev.atStart === next.atStart && prev.atEnd === next.atEnd ? prev : next));
  }, []);
  useEffect(() => {
    syncRail();
    window.addEventListener("resize", syncRail);
    return () => window.removeEventListener("resize", syncRail);
  }, [syncRail, ugcItems.length]);
  const scrollRail = (dir) => {
    const el = railRef.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: reduceMotion ? "auto" : "smooth" });
  };

  // 이어하기: 극장 → /theater, 스토리 → /v2/chat, 그 외 → /chat (종전과 같다)
  const handleContinue = (room) => {
    if (!room) return;
    if (room.type === "THEATER") return enterRoom(`/theater/${room.roomId}`);
    localStorage.setItem("roomId", room.roomId);
    enterRoom(room.chatMode === "STORY" ? `/v2/chat/${room.roomId}` : `/chat/${room.roomId}`);
  };

  const openCard = (characterId) => {
    const target = (feed || []).find((c) => String(c.characterId) === String(characterId));
    openProfile(characterId, { name: target?.name });
  };

  // 무대에 무엇을 세울지 — 회원은 이어 할 방을 확인한 뒤에 정한다(추천 캐릭터가 섰다가 바뀌는 깜빡임을 막는다)
  // 다만 그 확인이 늦어지면 더 붙잡지 않는다 — 소개 캐릭터를 먼저 세우고, 방이 도착하면 맨 앞자리에 넣는다.
  const [heroWaitOver, setHeroWaitOver] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setHeroWaitOver(true), HERO_WAIT_MS);
    return () => window.clearTimeout(t);
  }, []);
  const stageWaiting = feedLoading || (!guest && hero.status === "loading" && !heroWaitOver);
  const stageRoom = !guest && hero.status === "ready" ? hero.room : null;
  const showFirstMeet = !guest && hero.status === "ready" && !hero.room;

  return (
    <Container>
      {guest ? (
        <Motion.div {...rise(0)} className="pt-7 sm:pt-9">
          <h1 className="break-keep text-[22px] font-extrabold leading-snug tracking-tight text-lc-tx0 sm:text-lc-h1">
            일상과 꿈 사이, <span className="text-lc-accent">이야기가 시작되는 곳.</span>
          </h1>
          <p className="mt-1.5 break-keep text-lc-ui text-lc-tx1">마음이 가는 캐릭터에게 말을 건네 보세요. 당신의 한마디가 새로운 장면이 돼요.</p>
        </Motion.div>
      ) : (
        <Motion.h1 {...rise(0)} className="truncate pt-7 text-lc-ui font-normal text-lc-tx1 sm:pt-9">
          다시 만나서 반가워요{nickname && <>, <b className="font-bold text-lc-accent">{nickname}</b>님</>}
        </Motion.h1>
      )}

      {/* 기록이 없는 회원 — 첫 만남(취향 고르기)이 가장 먼저 할 일이다 */}
      {showFirstMeet && (
        <Motion.div {...rise(1)} className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lc-2 border border-lc-line-strong bg-lc-glass px-4 py-4 backdrop-blur-lc sm:px-5">
          <Sparkles size={22} className="flex-none text-lc-accent" aria-hidden="true" />
          <div className="min-w-0 flex-1 basis-[200px]">
            <p className="text-lc-name text-lc-tx0">첫 대화, 누구와 시작할까요?</p>
            <p className="mt-0.5 break-keep text-lc-meta text-lc-tx1">취향을 고르면 어울리는 캐릭터를 추천해 드려요.</p>
          </div>
          <Button variant="primary" className="w-full sm:w-auto" onClick={() => navigate("/first-meet", { state: { intent: true } })}>
            첫 만남 시작하기 <ArrowUpRight size={16} aria-hidden="true" />
          </Button>
        </Motion.div>
      )}

      {stageWaiting
        ? <LobbyStageSkeleton />
        : <LobbyStage items={featuredItems} lookup={feed} room={stageRoom} worlds={worlds} guest={guest} onOpenProfile={openCard} onContinue={handleContinue} />}

      {/* ═══ 추천 — 빈 피드면 구획을 숨긴다 ═══ */}
      {!(feed !== null && feed.length === 0) && (
        <section className="mt-10 sm:mt-[52px]" aria-busy={feedLoading}>
          <SectionHead title={recTitle} sub={recSub} />
          {feedLoading && <div className={FEED_GRID}>{Array.from({ length: 10 }).map((_, i) => <SkeletonPoster key={i} />)}</div>}
          {feedError && <ErrorState message={feedError === "rate" ? RATE_LIMIT_MSG : undefined} onRetry={retryFeed} />}
          {feed !== null && recommended.length > 0 && (
            <div className={FEED_GRID}>
              {recommended.map((c, i) => <PosterCard key={c.characterId} item={c} index={i} priority={i < 5} onClick={() => openCard(c.characterId)} />)}
            </div>
          )}
        </section>
      )}

      {/* ═══ 새로 나온 창작 캐릭터 — 0명·오류면 숨긴다 ═══ */}
      {(feedLoading || ugcItems.length > 0) && (
        <section className="mt-10 sm:mt-[52px]">
          <SectionHead
            title="새로 나온 창작 캐릭터"
            sub="유저들이 직접 만든 캐릭터들이에요"
            action={!feedLoading && railUi.overflow ? (
              <div className="flex flex-none gap-1.5">
                <IconButton icon={ChevronLeft} label="이전" tone="solid" onClick={() => scrollRail(-1)} disabled={railUi.atStart} />
                <IconButton icon={ChevronRight} label="다음" tone="solid" onClick={() => scrollRail(1)} disabled={railUi.atEnd} />
              </div>
            ) : null}
          />
          {feedLoading ? (
            <div className="flex gap-4 overflow-hidden pb-2">
              {Array.from({ length: 5 }).map((_, i) => <div key={i} className="w-[172px] flex-none sm:w-[208px]"><SkeletonPoster /></div>)}
            </div>
          ) : (
            <div className="relative">
              <div ref={railRef} onScroll={syncRail} className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-2 [scrollbar-width:none] sm:gap-[18px] [&::-webkit-scrollbar]:hidden">
                {ugcItems.map((c, i) => (
                  <div key={c.characterId} className="w-[172px] flex-none snap-start sm:w-[208px]">
                    <PosterCard item={c} index={i} onClick={() => openCard(c.characterId)} />
                  </div>
                ))}
              </div>
              <div className={`pointer-events-none absolute bottom-2 left-0 top-0 z-[2] w-14 bg-gradient-to-r from-lc-ink to-transparent transition-opacity duration-200 ${railUi.overflow && !railUi.atStart ? "opacity-100" : "opacity-0"}`} />
              <div className={`pointer-events-none absolute bottom-2 right-0 top-0 z-[2] w-14 bg-gradient-to-l from-lc-ink to-transparent transition-opacity duration-200 ${railUi.overflow && !railUi.atEnd ? "opacity-100" : "opacity-0"}`} />
            </div>
          )}
        </section>
      )}

      {/* ═══ 스토리 세계관 프리뷰 — 0개·오류면 숨긴다 ═══ */}
      {(worlds === null || worlds.length > 0) && (
        <section className="mt-10 sm:mt-[52px]">
          <SectionHead
            title="스토리 세계관"
            sub="이야기에 직접 참여하거나, 극장에서 캐릭터들의 이야기를 지켜보세요"
            action={
              <button onClick={() => navigate("/story")} className="inline-flex min-h-lc-tap flex-none items-center gap-1 whitespace-nowrap text-lc-ui font-semibold text-lc-tx1 transition-colors hover:text-lc-accent">
                전체 보기 <ArrowUpRight size={15} aria-hidden="true" />
              </button>
            }
          />
          <div className={WORLD_GRID}>
            {worlds === null
              ? Array.from({ length: 3 }).map((_, i) => <SkeletonWide key={i} />)
              : worlds.slice(0, 3).map((w, i) => (
                <WorldPreviewCard key={w.worldId} world={w} index={i} theaterAvailable={theaterWorldIds.has(w.worldId)} onClick={() => navigate("/story")} />
              ))}
          </div>
        </section>
      )}

      <footer className="mt-14 flex flex-wrap items-center justify-between gap-2 border-t border-lc-line py-6 text-lc-meta text-lc-tx2">
        <span className="font-bold tracking-[.12em]">LUCID CHAT</span>
        <span>당신만의 이야기가 시작되는 곳</span>
      </footer>
    </Container>
  );
}

/** 세계관 프리뷰 카드 — 그림 전체 + 아래 스크림 위에 이름·한 줄·칩. 누르면 스토리 탭. */
function WorldPreviewCard({ world: w, theaterAvailable, onClick, index }) {
  const mood = firstMood(w);
  return (
    <Motion.button
      type="button"
      onClick={onClick}
      {...rise(index)}
      whileHover={{ y: -5, transition: TRANSITION.quick }}
      whileTap={{ scale: 0.985, transition: TRANSITION.press }}
      className="group relative isolate block aspect-[16/10] w-full overflow-hidden rounded-lc-2 border border-lc-line bg-gradient-to-br from-lc-surface2 to-lc-bg text-left transition-[border-color,box-shadow] duration-200 hover:border-lc-line-strong hover:shadow-lc-lift focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent"
    >
      <span className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-[1.05] motion-reduce:transition-none">
        <LcImage src={imageSrc(w.heroImageUrl || w.thumbnailUrl, 640)} />
      </span>
      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-lc-ink via-lc-ink/70 via-[32%] to-transparent to-[68%]" aria-hidden="true" />
      <span className="absolute inset-x-4 bottom-4">
        <span className="block truncate text-lc-h2 text-lc-tx0">{w.displayName}</span>
        {w.tagline && <span className="mt-0.5 block truncate font-lc-serif text-lc-ui text-lc-tx1">{w.tagline}</span>}
        <span className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {mood && <GlassChip>{mood}</GlassChip>}
          <GlassChip>캐릭터 {w.heroineCount}</GlassChip>
          {theaterAvailable && <GlassChip className="text-indigo-200">극장 가능</GlassChip>}
        </span>
      </span>
    </Motion.button>
  );
}
