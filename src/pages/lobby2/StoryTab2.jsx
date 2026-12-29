import { useState, useEffect, useCallback, useMemo } from "react";
import { useLocation, useNavigate, useOutletContext } from "react-router-dom";
import { AnimatePresence, motion as Motion } from "framer-motion";
import { ArrowRight, ArrowUpRight, BookOpen, Globe2, RotateCcw, Theater, Users } from "lucide-react";
import api from "../../api/axios";
import { fetchWorld as fetchTheaterWorld, fetchWorlds as fetchTheaterWorlds } from "../../api/TheaterLobbyApi";
import NovelEntry from "../../components/novel/NovelEntry";
import StoryCreateFlow from "../../components/story-v2/StoryCreateFlow";
import TheaterCreateFlow from "../../components/theater/TheaterCreateFlow";
import { sfx } from "../../utils/sfx";
import "../../styles/aurora-secondary.css"; // 생성 플로우(StoryCreateFlow·TheaterCreateFlow)가 쓰는 종전 스타일
import { TRANSITION } from "../../design/motion";
import LcImage from "../../design/LcImage";
import { imageSrc } from "../../design/image";
import {
  Container, PageHead, CreditTag, GlassChip, SkeletonWide, EmptyState, ErrorState,
} from "./lobby2Ui";
import { RATE_LIMIT_MSG, rise } from "./lobby2Kit";

/**
 * [로비 개편 R3] 스토리 탭 — 디자인 정본: aichat docs/71_assets/lobby_redesign_mockup_r3.html
 *
 * 데이터·흐름·게스트 규칙·상태 계약은 종전 StoryTab(pages/lobby/StoryTab.jsx)을 그대로 옮겼다
 * (공식 + 창작 세계관 한 매대, 극장 가능 판정, 방에서 넘어온 재선택·보관함 이어가기·도우미 진입, 생성 플로우 배선).
 * 바뀐 것은 카드의 겉뿐이다. ⚠ 종전 파일을 고치면 이 파일도 같이 고친다.
 */
export default function StoryTab2() {
  const navigate = useNavigate();
  const location = useLocation();
  const { guest, requireLogin, enterRoom, openStore } = useOutletContext();

  const [worlds, setWorlds] = useState(null);          // null=로딩, []=빈
  const [worldsError, setWorldsError] = useState(false); // false | true | "rate"(429)
  const [ugcWorlds, setUgcWorlds] = useState([]);
  const [theaterWorldIds, setTheaterWorldIds] = useState(new Set());
  // { worldId, cancelTo } | null — cancelTo는 방에서 넘어온 재선택일 때만 채워진다
  const [storyCreate, setStoryCreate] = useState(() => {
    // 방 안(설정 → '이야기 다시 시작' → '캐릭터부터 다시 고르기')에서 넘어온 진입.
    // 그 화면엔 월드 카드가 없어 라우터 state로 월드를 받는다. 마운트 시점에 한 번만 읽는다
    // (이펙트 setState는 cascading render) — state 비우기는 아래 이펙트가 맡는다.
    // [docs/55 Carry-Over] 보관함 '이 관계를 스토리로 이어가기' 진입 — 같은 라우터 state 관례.
    //   그 캐릭터를 미리 고른 채 캐릭터 단계부터 열고, 취소하면 보관함으로 돌아간다.
    const carry = location.state?.carryOver;
    if (carry?.worldId && carry?.characterId && carry?.sandboxRoomId && !guest) {
      return {
        worldId: carry.worldId,
        cancelTo: "/archive?tab=talk",
        carryOverSeed: { characterId: carry.characterId, sandboxRoomId: carry.sandboxRoomId },
      };
    }
    const worldId = location.state?.restartWorldId;
    if (!worldId || guest) return null;
    const fromRoomId = location.state?.restartFromRoomId ?? null;
    return { worldId, cancelTo: fromRoomId ? `/v2/chat/${fromRoomId}` : null };
  });
  const [theaterCreate, setTheaterCreate] = useState(null); // { world } | null

  // [docs/69 OPEN_STORY_CREATE] 로비 도우미의 '스토리 시작' 버튼 진입 — 같은 라우터 state 관례.
  //   도우미 패널은 스토리 탭 위에서도 열려 있으므로 **이미 마운트된 상태에서도** 받아야 한다 →
  //   초기값이 아니라 location.key 단위 렌더 중 보정(이펙트 setState 회피). 이미 방이 있으면
  //   StoryCreateFlow의 기존 409 → 덮어쓰기 확인 흐름이 그대로 받는다(새 분기 없음).
  const createWorldId = !guest ? (location.state?.createWorldId ?? null) : null;
  const [handledCreateKey, setHandledCreateKey] = useState(null);
  if (createWorldId && handledCreateKey !== location.key) {
    setHandledCreateKey(location.key);
    setStoryCreate({ worldId: createWorldId });
  }

  // 넘겨받은 state를 즉시 비운다 — 안 비우면 뒤로가기·새로고침에 플로우가 재발사된다.
  useEffect(() => {
    if (location.state?.restartWorldId || location.state?.carryOver || location.state?.createWorldId) {
      navigate("/story", { replace: true, state: null });
    }
  }, [location.state, navigate]);

  // 초기 상태(null/false)가 곧 로딩 상태 — 이펙트 본문에선 fetch만, 동기 setState 없음
  const fetchAll = useCallback(() => {
    api.get("/lobby/worlds")
      .then((r) => setWorlds(Array.isArray(r.data) ? r.data : []))
      .catch((e) => { setWorlds([]); setWorldsError(e?.response?.status === 429 ? "rate" : true); });
    // UGC·극장 목록 실패는 무해 강등 — 공식 목록만으로 화면 성립(게이트 off도 빈 배열)
    api.get("/lobby/worlds/ugc")
      .then((r) => setUgcWorlds(Array.isArray(r.data) ? r.data : []))
      .catch(() => setUgcWorlds([]));
    fetchTheaterWorlds()
      .then((list) => setTheaterWorldIds(new Set((list || []).map((w) => w.id))))
      .catch(() => setTheaterWorldIds(new Set()));
  }, []);
  useEffect(() => { fetchAll(); }, [fetchAll]);

  const retry = () => {
    setWorlds(null);
    setWorldsError(false);
    fetchAll();
  };

  // 공식 + UGC 합쳐 한 매대에 — 서버가 각 목록을 이미 정렬
  const cards = useMemo(() => [...(worlds ?? []), ...ugcWorlds], [worlds, ugcWorlds]);
  const loading = worlds === null;

  const guardGuest = (title) => {
    requireLogin({
      action: { type: "route", path: "/story" },
      title,
      message: "로그인하면 나눈 이야기가 이어져요.",
    });
  };

  const handleStartStory = (world) => {
    if (guest) return guardGuest("이야기를 시작하려면 로그인이 필요해요");
    sfx.chime?.();
    setStoryCreate({ worldId: world.worldId });
  };

  const handleContinueStory = (roomId) => {
    localStorage.setItem("roomId", roomId);
    enterRoom(`/v2/chat/${roomId}`);
  };

  const handleStartTheater = async (world) => {
    if (guest) return guardGuest("극장을 관람하려면 로그인이 필요해요");
    try {
      const detail = await fetchTheaterWorld(world.worldId);
      sfx.chime?.();
      setTheaterCreate({ world: detail });
    } catch (e) {
      console.error("[StoryTab] theater world fetch failed", e);
      alert("극장 정보를 불러오지 못했습니다.");
    }
  };

  return (
    <Container>
      <PageHead title="스토리" desc="내가 주인공이 되는 이야기부터, 캐릭터들의 삶을 지켜보는 극장까지. 머물고 싶은 세계를 골라 보세요." />
      <NovelEntry guest={guest} onGuest={() => guardGuest("이야기를 시작하려면 로그인이 필요해요")} />

      {loading && (
        <div className="mt-7 grid grid-cols-1 gap-5 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => <SkeletonWide key={i} ratio="aspect-[16/13]" />)}
        </div>
      )}

      {!loading && worldsError && (
        <ErrorState message={worldsError === "rate" ? RATE_LIMIT_MSG : undefined} onRetry={retry} />
      )}

      {!loading && !worldsError && cards.length === 0 && (
        <EmptyState icon={Globe2} title="준비 중인 세계가 곧 열려요" desc="먼저 홈에서 캐릭터와 자유 대화를" ctaLabel="홈으로" onCta={() => navigate("/")} />
      )}

      {!loading && !worldsError && cards.length > 0 && (
        <div className="mt-7 grid grid-cols-1 gap-5 lg:grid-cols-2">
          {cards.map((w, i) => (
            <WorldCard
              key={w.worldId}
              world={w}
              index={i}
              guest={guest}
              theaterAvailable={theaterWorldIds.has(w.worldId)}
              onStartStory={() => handleStartStory(w)}
              onContinueStory={() => handleContinueStory(w.existingRoomId)}
              onRestartStory={() => handleStartStory(w)}
              onStartTheater={() => handleStartTheater(w)}
            />
          ))}
        </div>
      )}

      {/* ── 생성 플로우 오버레이 (기존 배선 계승) ── */}
      <AnimatePresence>
        {storyCreate && (
          <StoryCreateFlow
            worldId={storyCreate.worldId}
            presetHeroineIds={null}
            carryOverSeed={storyCreate.carryOverSeed || null}
            onCancel={() => {
              const back = storyCreate.cancelTo;
              setStoryCreate(null);
              // 방에서 온 재선택은 방으로(enterRoom 페이드 게이트), 보관함에서 온 이어가기는 보관함으로
              if (back) { if (back.startsWith("/v2/")) enterRoom(back); else navigate(back); }
            }}
            onComplete={(roomId) => {
              setStoryCreate(null);
              localStorage.setItem("roomId", roomId);
              navigate(`/v2/chat/${roomId}`);
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {theaterCreate && (
          <TheaterCreateFlow
            world={theaterCreate.world}
            initialHeroineIds={[]}
            skipHeroineSelection={false}
            onClose={() => setTheaterCreate(null)}
            onOpenStore={() => openStore("pass")   /* [C-2.i 후속] LucidStore 탭 키는 energy|secret|pass — "subscription"은 빈 상점이 떴다 */}
          />
        )}
      </AnimatePresence>
    </Container>
  );
}

// ── 세계관 카드 — 큰 그림 + 두 행동 단추(각각 한 줄 설명) ──
function WorldCard({ world: w, index, guest, theaterAvailable, onStartStory, onContinueStory, onRestartStory, onStartTheater }) {
  // 게스트 응답엔 필드 자체가 없다 + 게스트에게는 '이어하기'를 그리지 않는다(이중 방어)
  const continueMode = !guest && Boolean(w.hasExistingRoom);
  const isUgc = typeof w.worldId === "string" && w.worldId.startsWith("UGCW_");
  const names = Array.isArray(w.heroineNames) && w.heroineNames.length > 0 ? w.heroineNames.join(" · ") : null;
  const ACT = "min-h-[64px] rounded-lc-1 border px-4 py-3 text-left transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent";

  return (
    <Motion.article {...rise(index)} className="group flex flex-col overflow-hidden rounded-lc-3 border border-lc-line bg-gradient-to-b from-lc-sheet-top to-lc-sheet-bottom transition-[border-color,box-shadow] duration-200 hover:border-lc-line-strong hover:shadow-lc-lift">
      <div className="relative isolate aspect-[16/8] flex-none overflow-hidden bg-gradient-to-br from-lc-surface2 to-lc-bg sm:aspect-[16/8.5]">
        <span className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-[1.04] motion-reduce:transition-none">
          <LcImage src={imageSrc(w.heroImageUrl || w.thumbnailUrl, 640)} priority={index < 2} />
        </span>
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-lc-sheet-top via-lc-ink/55 via-[38%] to-transparent to-[75%]" aria-hidden="true" />
        <span className="absolute left-4 top-4"><GlassChip>{isUgc ? "창작 세계관" : "공식 세계관"}</GlassChip></span>
        <div className="absolute inset-x-5 bottom-4 sm:inset-x-6">
          <h2 className="break-words text-[26px] font-extrabold leading-tight tracking-tight text-lc-tx0 sm:text-lc-h1">{w.displayName}</h2>
          {w.tagline && <p className="mt-1 truncate font-lc-serif text-lc-ui text-lc-tx1">{w.tagline}</p>}
        </div>
      </div>

      <div className="flex flex-1 flex-col px-5 pb-5 pt-3 sm:px-6 sm:pb-6">
        {w.description && <p className="line-clamp-3 break-keep text-lc-ui leading-[1.75] text-lc-tx1">{w.description}</p>}

        <div className="mt-3.5 flex min-w-0 flex-wrap items-center gap-2">
          <span className="inline-flex flex-none items-center gap-1.5 text-lc-meta text-lc-tx1"><Users size={14} aria-hidden="true" /> 캐릭터 {w.heroineCount ?? 0}명</span>
          {names && <span className="truncate text-lc-meta text-lc-tx2">{names}</span>}
          {isUgc && w.creatorNickname && <CreditTag nickname={w.creatorNickname} className="ml-auto" />}
        </div>

        {continueMode && (
          <div className="mt-3.5 flex items-center gap-2 text-lc-meta font-semibold text-lc-teal">
            <span className="h-1.5 w-1.5 flex-none rounded-full bg-lc-teal" aria-hidden="true" />
            진행 중 — 지난 장면에서 바로 이어져요
          </div>
        )}

        <div className="mt-auto grid grid-cols-1 gap-2.5 pt-5 sm:grid-cols-2">
          <Motion.button
            type="button"
            onClick={continueMode ? onContinueStory : onStartStory}
            whileTap={{ scale: 0.98, transition: TRANSITION.press }}
            className={`${ACT} border-transparent bg-lc-accent text-lc-accent-ink hover:bg-white`}
          >
            <span className="flex items-center gap-2 text-lc-ui font-extrabold">
              <BookOpen size={16} className="flex-none" aria-hidden="true" />
              {continueMode ? "이야기 이어하기" : "이야기 시작하기"}
              <ArrowUpRight size={16} className="ml-auto flex-none" aria-hidden="true" />
            </span>
            <span className="mt-1 block text-lc-meta opacity-80">주인공이 되어 직접 겪는 이야기</span>
          </Motion.button>
          {theaterAvailable ? (
            <Motion.button
              type="button"
              onClick={onStartTheater}
              whileTap={{ scale: 0.98, transition: TRANSITION.press }}
              className={`${ACT} border-lc-line-strong bg-lc-surface/70 text-lc-tx0 hover:bg-lc-surface2`}
            >
              <span className="flex items-center gap-2 text-lc-ui font-bold">
                <Theater size={16} className="flex-none text-lc-accent" aria-hidden="true" />극장 관람
                <ArrowRight size={15} className="ml-auto flex-none text-lc-tx1" aria-hidden="true" />
              </span>
              <span className="mt-1 block text-lc-meta text-lc-tx1">캐릭터들의 이야기를 지켜봐요</span>
            </Motion.button>
          ) : (
            <div className={`${ACT} border-dashed border-lc-line text-lc-tx2`}>
              <span className="flex items-center gap-2 text-lc-ui font-semibold"><Theater size={16} aria-hidden="true" />극장 준비 중</span>
              <span className="mt-1 block text-lc-meta">이 세계는 이야기 모드로 만나요</span>
            </div>
          )}
        </div>

        {/* 진행 중일 때만 — 캐릭터부터 다시 고르는 길 */}
        {continueMode && (
          <button
            type="button"
            onClick={onRestartStory}
            className="mt-2.5 inline-flex min-h-lc-tap w-full flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 rounded-lc-1 border border-lc-line px-3 py-2 text-lc-meta text-lc-tx1 transition-colors duration-150 hover:border-lc-line-strong hover:text-lc-tx0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent"
          >
            <span className="inline-flex items-center gap-1.5 font-semibold"><RotateCcw size={14} className="flex-none" aria-hidden="true" />처음부터 새로 시작</span>
            <span className="text-lc-tx2">· 캐릭터부터 다시 고를 수 있어요</span>
          </button>
        )}
      </div>
    </Motion.article>
  );
}
