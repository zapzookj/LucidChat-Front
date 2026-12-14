import { useState, useEffect, useMemo } from "react";
import { useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import { motion as Motion } from "framer-motion";
import { MessagesSquare, UserRound, Award, Image, ArrowUpRight, ChevronRight, History } from "lucide-react";
import api from "../../api/axios";
import { fetchMyTheaterSessions } from "../../api/TheaterLobbyApi";
import AchievementGallery from "../../components/AchievementGallery";
import IllustrationGalleryPage from "../IllustrationGalleryPage";
import PersonaManager from "../../components/persona/PersonaManager";
import { assetUrl } from "../../utils/assetUrl";
import { formatRelativeTime } from "../lobby/lobbyShared";
import "../../styles/aurora-secondary.css"; // 페르소나·업적·일러스트 안쪽 화면이 쓰는 종전 스타일
import { SPRING, TRANSITION } from "../../design/motion";
import LcImage from "../../design/LcImage";
import { imageSrc } from "../../design/image";
import {
  Container, PageHead, ModeChip, Initial, SkeletonRow, EmptyState, ErrorState,
} from "./lobby2Ui";
import { RATE_LIMIT_MSG, rise } from "./lobby2Kit";

/**
 * [로비 개편 R3] 보관함 탭 — 디자인 정본: aichat docs/71_assets/lobby_redesign_mockup_r3.html
 *
 * 구조·주소(/archive?tab=talk|persona|ach|illust)·데이터·상태 계약은 종전 ArchiveTab 그대로다.
 * 이번에 겉을 바꾼 것은 분류 단추와 대화 기록 목록이다. 페르소나·업적·일러스트 안쪽 화면은
 * 종전 부품(embedded)을 그대로 쓴다 — 겉 정리는 다음 차례(docs/71 D절 남은 것).
 * ⚠ 종전 파일을 고치면 이 파일도 같이 고친다.
 */

const SEGMENTS = [
  { key: "talk",    label: "대화 기록", icon: MessagesSquare },
  { key: "persona", label: "페르소나", icon: UserRound },
  { key: "ach",     label: "업적", icon: Award },
  { key: "illust",  label: "일러스트", icon: Image },
];
const SEG_KEYS = new Set(SEGMENTS.map((s) => s.key));

export default function ArchiveTab2() {
  const navigate = useNavigate();
  const { enterRoom } = useOutletContext();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawTab = searchParams.get("tab");
  const tab = SEG_KEYS.has(rawTab) ? rawTab : "talk";

  return (
    <Container>
      <PageHead title="보관함" desc="나눈 대화와 수집한 순간들, 내 페르소나까지 한곳에 모았어요." />

      <div role="tablist" aria-label="보관함 분류" className="mt-6 flex w-full gap-1 rounded-lc-2 border border-lc-line bg-lc-surface/60 p-1.5 sm:w-fit">
        {SEGMENTS.map((s) => {
          const on = tab === s.key;
          const Icon = s.icon;
          return (
            <button
              key={s.key}
              role="tab"
              id={`archive-tab-${s.key}`}
              aria-selected={on}
              aria-controls={`archive-pane-${s.key}`}
              tabIndex={on ? 0 : -1}
              onClick={() => { if (tab !== s.key) setSearchParams({ tab: s.key }); }}
              onKeyDown={(event) => {
                const current = SEGMENTS.findIndex((segment) => segment.key === s.key);
                const destination = { ArrowRight: (current + 1) % SEGMENTS.length, ArrowLeft: (current + SEGMENTS.length - 1) % SEGMENTS.length, Home: 0, End: SEGMENTS.length - 1 }[event.key];
                if (destination == null) return;
                event.preventDefault();
                const next = SEGMENTS[destination].key;
                setSearchParams({ tab: next });
                document.getElementById(`archive-tab-${next}`)?.focus();
              }}
              className={`relative flex min-h-lc-tap flex-1 items-center justify-center gap-2 rounded-lc-1 px-1.5 text-[13px] font-bold transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent sm:flex-none sm:px-5 sm:text-lc-ui ${on ? "text-lc-accent-ink" : "text-lc-tx1 hover:text-lc-tx0"}`}
            >
              {on && <Motion.span layoutId="archive-seg-ink" transition={SPRING.sheet} className="absolute inset-0 rounded-lc-1 bg-lc-accent" aria-hidden="true" />}
              <Icon size={16} className="relative hidden sm:block" aria-hidden="true" />
              <span className="relative">{s.label}</span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`archive-pane-${tab}`} aria-labelledby={`archive-tab-${tab}`} className="mt-6">
        {tab === "talk" && <TalkPane navigate={navigate} enterRoom={enterRoom} />}
        {tab === "persona" && <PersonaManager embedded />}
        {tab === "ach" && <AchievementGallery embedded userScope />}
        {tab === "illust" && <IllustrationGalleryPage embedded />}
      </div>
    </Container>
  );
}

// ── 대화 기록 — 대화방 + 극장 병합 목록 ──
function TalkPane({ navigate, enterRoom }) {
  const [status, setStatus] = useState("loading"); // loading | ready | error | rate(429)
  const [rooms, setRooms] = useState([]);
  const [theaterSessions, setTheaterSessions] = useState([]);
  const [reloadKey, setReloadKey] = useState(0); // 재시도 트리거 (이펙트 내 동기 setState 회피)

  useEffect(() => {
    let alive = true;
    (async () => {
      const [r, t] = await Promise.allSettled([
        api.get("/lobby/rooms").then((res) => res.data),
        fetchMyTheaterSessions(),
      ]);
      if (!alive) return;
      // 부분 실패 허용 — 양쪽 다 실패했을 때만 세그 영역 오류(정본 상태 매트릭스)
      if (r.status === "rejected" && t.status === "rejected") {
        const rate = [r.reason, t.reason].some((e) => e?.response?.status === 429);
        setStatus(rate ? "rate" : "error");
        return;
      }
      setRooms(r.status === "fulfilled" ? r.value || [] : []);
      setTheaterSessions(t.status === "fulfilled" ? t.value || [] : []);
      setStatus("ready");
    })();
    return () => { alive = false; };
  }, [reloadKey]);

  const retry = () => {
    setStatus("loading");
    setReloadKey((k) => k + 1);
  };

  const entries = useMemo(() => {
    const all = [
      ...(rooms || []).map((r) => ({ ...r, type: "DIALOGUE" })),
      ...(theaterSessions || []).map((s) => ({ ...s, type: "THEATER" })),
    ];
    all.sort((a, b) => new Date(b.lastActiveAt || 0) - new Date(a.lastActiveAt || 0));
    return all;
  }, [rooms, theaterSessions]);

  const handleOpen = (entry) => {
    if (entry.type === "THEATER") return enterRoom(`/theater/${entry.roomId}`);
    localStorage.setItem("roomId", entry.roomId);
    enterRoom(entry.chatMode === "STORY" ? `/v2/chat/${entry.roomId}` : `/chat/${entry.roomId}`);
  };

  if (status === "loading") {
    return <div>{Array.from({ length: 4 }).map((_, i) => <SkeletonRow key={i} />)}</div>;
  }

  if (status === "error" || status === "rate") {
    return <ErrorState message={status === "rate" ? RATE_LIMIT_MSG : undefined} onRetry={retry} />;
  }

  const theaterArchiveLink = (
    <div className="mt-1 flex justify-end">
      <button onClick={() => navigate("/theater/archive")} className="flex min-h-lc-tap items-center gap-1.5 text-lc-ui font-semibold text-lc-tx1 transition-colors hover:text-lc-accent">
        극장 아카이브 <ArrowUpRight size={15} aria-hidden="true" />
      </button>
    </div>
  );

  if (entries.length === 0) {
    return (
      <div>
        <EmptyState icon={MessagesSquare} title="아직 나눈 대화가 없어요" desc="첫 이야기를 시작하면 여기에 기록돼요" ctaLabel="캐릭터 만나러 가기" onCta={() => navigate("/")} />
        {theaterArchiveLink}
      </div>
    );
  }

  return (
    <div>
      {entries.map((entry, i) => {
        // 자유 대화 방 → 행 아래 조용한 2차 행동. 자격은 서버가 carryOverWorldKey로 내려 준다(docs/55).
        const carryTarget = (entry.type === "DIALOGUE" && entry.chatMode !== "STORY" && entry.carryOverWorldKey)
          ? { worldId: entry.carryOverWorldKey }
          : null;
        return (
          <Motion.div key={`${entry.type}-${entry.roomId}`} {...rise(i)}>
            <TalkRow entry={entry} onOpen={() => handleOpen(entry)} />
            {carryTarget && (
              <div className="-mt-1 mb-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => navigate("/story", {
                    state: { carryOver: { worldId: carryTarget.worldId, characterId: entry.characterId, sandboxRoomId: entry.roomId } },
                  })}
                  className="inline-flex min-h-lc-tap items-center gap-1.5 rounded-full border border-lc-line bg-lc-surface/60 px-3.5 text-lc-meta font-semibold text-lc-teal transition-colors hover:bg-lc-surface2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent"
                >
                  <History size={14} aria-hidden="true" />
                  이 관계를 스토리로 이어가기
                  <ArrowUpRight size={13} aria-hidden="true" />
                </button>
              </div>
            )}
          </Motion.div>
        );
      })}
      {theaterArchiveLink}
    </div>
  );
}

/** 대화 기록 한 줄 — 얼굴 그림 + 이름·모드 + 보조 줄 + 지난 시간 */
function TalkRow({ entry, onOpen }) {
  const theater = entry.type === "THEATER";
  const story = !theater && entry.chatMode === "STORY";

  const name = theater
    ? (entry.worldDisplayName || "극장 세션")
    : (entry.characterName || "캐릭터");

  const thumbUrl = theater
    ? entry.leadHeroineThumbnailUrl ||
      (entry.leadHeroineSlug ? assetUrl(`/characters/${entry.leadHeroineSlug}/thumb.jpg`) : null)
    : entry.characterThumbnailUrl || null;

  const mode = theater ? "THEATER" : story ? "STORY" : "SANDBOX";

  // 배지 서픽스 — 목업: "스토리 · 2장" / "극장 · 관람 중" (응답에 있을 때만)
  const suffix = theater
    ? (entry.endingReached ? undefined : "관람 중")
    : story && entry.currentChapter
      ? `${entry.currentChapter}장`
      : undefined;

  // 보조 줄 — 스토리/극장은 진행 정보, 자유는 관계 태그(있으면)
  let sub = null;
  if (theater) {
    sub = entry.endingReached
      ? (entry.endingTitle || "엔딩에 도달했어요")
      : [
          `${entry.currentAct ?? 1}막 ${entry.currentChapter ?? 1}장 진행 중`,
          entry.leadHeroineName,
        ].filter(Boolean).join(" · ");
  } else if (story) {
    sub = entry.endingReached
      ? (entry.endingTitle || "엔딩에 도달했어요")
      : entry.currentChapter
        ? `${entry.currentChapter}장 진행 중`
        : entry.dynamicRelationTag || null;
  } else {
    sub = entry.dynamicRelationTag || null;
  }

  return (
    <Motion.button
      onClick={onOpen}
      whileTap={{ scale: 0.99, transition: TRANSITION.press }}
      className="group mb-3 flex w-full items-center gap-3.5 rounded-lc-2 border border-lc-line bg-lc-surface/50 px-3.5 py-3.5 text-left transition-colors duration-150 hover:border-lc-line-strong hover:bg-lc-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent sm:gap-5 sm:px-5"
    >
      <span className="relative h-16 w-14 flex-none overflow-hidden rounded-lc-1 border border-lc-line bg-gradient-to-br from-lc-surface2 to-lc-bg sm:h-[72px] sm:w-16">
        <LcImage src={imageSrc(thumbUrl, 160)} sheen={false} position="50% 0%" fallback={<Initial name={name} className="text-[17px]" />} />
      </span>
      <span className="block min-w-0 flex-1">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="flex min-w-0 items-center gap-2 text-lc-speech font-extrabold text-lc-tx0">
            <span className="h-4 w-1 flex-none rounded-full bg-lc-accent" aria-hidden="true" />
            <span className="truncate">{name}</span>
          </span>
          <span className="flex-none"><ModeChip mode={mode} suffix={suffix} /></span>
        </span>
        {sub && <span className="mt-1.5 block truncate font-lc-serif text-lc-ui text-lc-tx1">{sub}</span>}
        <span className="mt-1.5 block text-lc-meta text-lc-tx2 sm:hidden">{formatRelativeTime(entry.lastActiveAt)}</span>
      </span>
      <span className="hidden flex-none text-lc-meta text-lc-tx2 sm:block">{formatRelativeTime(entry.lastActiveAt)}</span>
      <ChevronRight size={19} className="flex-none text-lc-tx2 transition-colors group-hover:text-lc-accent" aria-hidden="true" />
    </Motion.button>
  );
}
