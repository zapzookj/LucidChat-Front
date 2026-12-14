import { useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Menu, History, Image as ImageIcon, Volume2, Send, RotateCcw } from "lucide-react";
import { Button, IconButton, Chip, Notice, JobCard, Overlay } from "../components/stage/ui";
import { CastSlot, StageTint, useEmotionPerformance, EMOTIONS } from "../components/stage/cast";
import CharacterDisplay from "../components/CharacterDisplay";
import { TopBar, MenuSheet } from "../components/stage/system";
import { StageDialogue, ThoughtBubble } from "../components/stage/dialogue";
import { SceneDock, SceneLayer } from "../components/stage/scene";
import { RelationPanel, ProfilePanel, HistoryPanel, PromotionCeremony, HeroinePanel, heroineHex } from "../components/stage/panels";

// 그림 스탠딩은 운영 CDN의 공식 캐릭터를 그대로 쓴다(보기만 한다).
const SPRITE = (emo) => `https://assets.lucid-chat.com/characters/airi/maid_${emo.toLowerCase()}.png`;
// 움직이는 일러는 저장소에 넣지 않는다. aichat poc/standing/noa/loop 의 *_st.mp4 · *_poster.png 를
// public/__dev/noa/ 에 복사해 두면 보인다(없으면 포스터도 영상도 뜨지 않는다).
const NOA = ["NEUTRAL", "THINKING", "JOY", "TROUBLED", "GUIDE"];
const NOA_FAMILY = { NEUTRAL: "NEUTRAL", THINKING: "DUMBFOUNDED", JOY: "JOY", TROUBLED: "SAD", GUIDE: "RELAX" };

/** 4단계 — 대화 층. 실제 화면은 페이지 상태를 넘긴다. 여기서는 가짜 턴을 돌린다. */
const DEMO_SCENES = [
  { dialogue: "어서 오세요, 주인님. 오늘은 조금 늦으셨네요.", narration: "아이리가 찻잔을 내려놓고 고개를 든다.", emotion: "NEUTRAL" },
  { dialogue: "정말요? 그렇게 말씀해 주시니까… 조금 부끄럽네요.", narration: "귀 끝이 살짝 붉어진다.", emotion: "SHY" },
  { dialogue: "그럼 오늘은 제가 좋아하는 홍차를 내올게요. 기다려 주실 거죠?", narration: "", emotion: "JOY" },
];
function DialogueDemo() {
  const [mobile, setMobile] = useState(false);
  const [idx, setIdx] = useState(0);
  const [queue, setQueue] = useState(0);
  const [typing, setTyping] = useState(false);
  const [sent, setSent] = useState("");
  const [energy, setEnergy] = useState(12);
  const [boost, setBoost] = useState(false);
  const [changes, setChanges] = useState(null);
  const [thought, setThought] = useState({ has: false, unlocked: false });
  const [event, setEvent] = useState(false);
  const scene = event ? { isEvent: true, narration: "창밖으로 첫눈이 내리기 시작한다." } : DEMO_SCENES[idx];
  const perf = useEmotionPerformance({ emotion: scene.emotion || "NEUTRAL", mode: "full" });
  const send = (text) => {
    setSent(text); setTyping(true); setChanges(null); setThought({ has: false, unlocked: false });
    setEnergy((e) => e - (boost ? 5 : 1));
    setTimeout(() => {
      setTyping(false); setIdx(1); setQueue(1);
      setChanges([{ key: "affection", value: 4 }, { key: "intimacy", value: 2 }, { key: "trust", value: -1 }]);
      setThought({ has: true, unlocked: false });
    }, 3600);
  };
  return (
    <section className="space-y-3">
      <h2 className="text-st-name">대화 층 (4단계)</h2>
      <div className="flex flex-wrap gap-2">
        <Chip selected={mobile} onClick={() => setMobile((v) => !v)}>모바일 폭</Chip>
        <Chip onClick={() => send("오늘 머리 예쁘게 했네.")}>한 턴 보내기</Chip>
        <Chip onClick={() => setChanges([{ key: "affection", value: 3 }, { key: "playfulness", value: 1 }])}>관계 변화</Chip>
        <Chip selected={thought.has && !thought.unlocked} onClick={() => setThought({ has: true, unlocked: false })}>속마음 말풍선</Chip>
        <Chip selected={boost} onClick={() => setBoost((v) => !v)}>부스트</Chip>
        <Chip selected={energy <= 0} onClick={() => setEnergy((e) => (e > 0 ? 0 : 12))}>에너지 0</Chip>
        <Chip selected={event} onClick={() => setEvent((v) => !v)}>사건 장면</Chip>
        <Chip onClick={() => { setIdx(0); setQueue(0); setSent(""); setChanges(null); setThought({ has: false, unlocked: false }); setEvent(false); }}>처음으로</Chip>
      </div>
      <div
        data-testid="dialogue-stage"
        className="relative mx-auto overflow-hidden rounded-st-2 border border-stage-line"
        style={{ height: 620, width: mobile ? 375 : "100%", background: "linear-gradient(180deg,#3d4470,#8a6f9a 60%,#c99a8a)" }}
      >
        <StageTint perf={perf} />
        <div className="absolute inset-0 flex items-end justify-center">
          <CastSlot source={{ kind: "png", url: SPRITE(scene.emotion || "NEUTRAL") }} alt="아이리" perf={perf} className="h-[92%]" />
          <ThoughtBubble
            mobile={mobile}
            visible={thought.has && !thought.unlocked}
            unlocked={thought.unlocked}
            onUnlock={() => { setThought({ has: true, unlocked: true }); setEnergy((e) => e - 1); }}
          />
        </div>
        <StageDialogue
          mobile={mobile}
          characterName="아이리"
          nickname="종원"
          scene={scene}
          isTyping={typing}
          onSend={send}
          energy={energy}
          hasNextScene={queue > 0}
          onNextScene={() => { if (event) { setEvent(false); return; } setIdx(2); setQueue(0); }}
          boostMode={boost}
          emotion={scene.emotion}
          statChanges={changes}
          innerThought="…머리 바꾼 거, 알아봐 주셨어. 어떡하지, 얼굴이 뜨거워."
          thoughtUnlocked={thought.unlocked}
          topicConcluded={idx === 2}
          onRequestDirector={() => setEvent(true)}
          onOpenStatusPanel={() => {}}
          onOpenStore={() => setEnergy(30)}
          lastUserText={sent}
          nameColor={perf.color}
          statusLabel="지인"
        />
      </div>
    </section>
  );
}

/** 3단계 — 상단 바와 메뉴. 실제 화면은 페이지의 상태·핸들러를 넘긴다. 여기서는 가짜 값으로 돌린다. */
/** 7단계 — 씬 일러. useSceneIllustrations가 내는 값을 흉내 낸다(서버를 부르지 않는다). */
const demoArt = (c1, c2) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1344 768"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="1344" height="768" fill="url(#g)"/><circle cx="980" cy="240" r="120" fill="#fff" opacity=".35"/><rect y="560" width="1344" height="208" fill="#000" opacity=".25"/></svg>`)}`;
const DEMO_ART = [demoArt("#f4a7b9", "#4b5a9a"), demoArt("#7fd1c8", "#2a2f55")];
function SceneDemo() {
  const [mobile, setMobile] = useState(false);
  const [scenes, setScenes] = useState([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(false);
  const [view, setView] = useState(null);
  const [drawn, setDrawn] = useState(false);
  const [energy, setEnergy] = useState(12);
  const [origin, setOrigin] = useState(null);
  const [fail, setFail] = useState(false);
  const total = scenes.length;
  const index = view == null ? Math.max(0, total - 1) : view;
  const stage = {
    hasAnyScene: total > 0 || busy, active: total > 0, visible, imageUrl: scenes[index] || null, index, total,
    canPrev: index > 0, canNext: index < total - 1,
    goPrev: () => setView(Math.max(0, index - 1)), goNext: () => setView(index + 1 >= total - 1 ? null : index + 1), goLatest: () => setView(null),
    isViewingPast: view != null && view < total - 1, generating: busy, requesting: false, failed, requestError: null,
    show: () => setVisible(true), hide: () => setVisible(false), historyScenes: scenes.map((u, i) => ({ id: i, imageUrl: u })),
  };
  const request = () => {
    setBusy(true); setFailed(false); setDrawn(true); setEnergy((e) => Math.max(5, e - 5));
    setTimeout(() => {
      setBusy(false);
      if (fail) { setFailed(true); setEnergy((e) => e + 5); } else setScenes((s) => [...s, DEMO_ART[s.length % 2]]);
    }, 3200);
  };
  return (
    <section className="space-y-3">
      <h2 className="text-st-name">씬 일러 (7단계)</h2>
      <div className="flex flex-wrap gap-2" data-testid="scene-demo">
        <Chip selected={mobile} onClick={() => setMobile((v) => !v)}>모바일 폭</Chip>
        <Chip selected={fail} onClick={() => setFail((v) => !v)}>다음은 실패</Chip>
        <Chip onClick={() => setDrawn(false)}>새 턴</Chip>
        <Chip selected={energy < 5} onClick={() => setEnergy((e) => (e < 5 ? 12 : 3))}>에너지 3</Chip>
        <Chip onClick={() => { setScenes([]); setVisible(false); setView(null); setDrawn(false); setFailed(false); }}>처음으로</Chip>
      </div>
      <div data-testid="scene-stage" className="relative mx-auto overflow-hidden rounded-st-2 border border-stage-line" style={{ height: 640, width: mobile ? 375 : "100%", background: "linear-gradient(180deg,#3d4470,#8a6f9a 60%,#c99a8a)" }}>
        <div className="absolute inset-0 flex items-end justify-center">
          <CastSlot source={{ kind: "png", url: SPRITE("NEUTRAL") }} alt="아이리" className="h-[92%]" />
        </div>
        <SceneLayer stage={stage} mobile={mobile} origin={origin} onOriginUsed={() => setOrigin(null)} />
        <SceneDock stage={stage} mobile={mobile} onOpen={(rect) => { setOrigin(rect); if (rect) setView(null); setVisible(true); }} />
        <StageDialogue
          mobile={mobile} characterName="아이리" nickname="종원" scene={DEMO_SCENES[0]} isTyping={false} onSend={() => {}} energy={energy}
          hasNextScene={false} emotion="NEUTRAL" onOpenStatusPanel={() => {}} onOpenStore={() => setEnergy(30)} statusLabel="지인"
          sceneDraw={{ cost: 5, busy, drawn, disabled: false, onRequest: request }}
        />
      </div>
    </section>
  );
}

/** 6단계 — 스토리 무대. 선택지 · 행동 칩 · 사건 뒤 차례 · 인물 카드. 값은 전부 예시다. */
const DEMO_HEROINES = [
  { characterId: 1, name: "아이리", profileImageUrl: SPRITE("NEUTRAL"), dynamicRelationTag: "조심스러운 호기심", statAffection: 36, statIntimacy: 22 },
  { characterId: 2, name: "연화", profileImageUrl: null, dynamicRelationTag: null, statAffection: 12, statIntimacy: 8 },
];
const DEMO_OPTIONS = ["조용히 옆에 앉는다", "무슨 책인지 묻는다", "차를 한 잔 부탁한다. 오늘은 조금 길게 이야기하고 싶으니까."];
function StoryDemo() {
  const [mobile, setMobile] = useState(false);
  const [options, setOptions] = useState(DEMO_OPTIONS);
  const [actions, setActions] = useState(true);
  const [event, setEvent] = useState(false);
  const [typing, setTyping] = useState(false);
  const [energy, setEnergy] = useState(12);
  const [sent, setSent] = useState("");
  const [who, setWho] = useState(false);
  const [note, setNote] = useState("—");
  const scene = event ? { isEvent: true, narration: "복도 끝에서 발소리가 멈춘다. 누군가 문 앞에 서 있다." } : DEMO_SCENES[0];
  const send = (t) => { setSent(t); setOptions([]); setTyping(true); setTimeout(() => { setTyping(false); setOptions(DEMO_OPTIONS); }, 2600); };
  return (
    <section className="space-y-3">
      <h2 className="text-st-name">스토리 무대 (6단계)</h2>
      <div className="flex flex-wrap gap-2" data-testid="story-demo">
        <Chip selected={mobile} onClick={() => setMobile((v) => !v)}>모바일 폭</Chip>
        <Chip selected={options.length > 0} onClick={() => setOptions((o) => (o.length ? [] : DEMO_OPTIONS))}>선택지</Chip>
        <Chip selected={actions} onClick={() => setActions((v) => !v)}>행동 칩</Chip>
        <Chip selected={event} onClick={() => setEvent((v) => !v)}>사건 장면</Chip>
        <Chip selected={energy <= 0} onClick={() => setEnergy((e) => (e > 0 ? 0 : 12))}>에너지 0</Chip>
        <Chip onClick={() => setWho(true)}>인물 카드</Chip>
      </div>
      <p className="text-st-meta text-stage-tx2" data-testid="story-note">마지막 동작: {note}</p>
      <div data-testid="story-stage" className="relative mx-auto overflow-hidden rounded-st-2 border border-stage-line" style={{ height: 660, width: mobile ? 375 : "100%", background: "linear-gradient(180deg,#27324f,#5a5f8a 60%,#8a7f9a)" }}>
        <div className="absolute inset-0 flex items-end justify-center">
          <CastSlot source={{ kind: "png", url: SPRITE("NEUTRAL") }} alt="아이리" className="h-[92%]" />
        </div>
        <StageDialogue
          mobile={mobile} characterName="아이리" nickname="종원" scene={scene} isTyping={typing} onSend={send} energy={energy} chatMode="STORY"
          hasNextScene={false} onNextScene={() => setNote("다음 장면(사건)")} emotion="NEUTRAL" onOpenStatusPanel={() => setWho(true)} onOpenStore={() => setEnergy(30)}
          lastUserText={sent} nameColor={heroineHex(1, DEMO_HEROINES)} statusLabel="" statusHint="인물 관계 보기"
          storyV2Mode dialogueOptions={options} onSelectDialogueOption={(o) => { setNote(`선택: ${o}`); send(o); }}
          showStoryActions={actions} onStoryAction={(t) => setNote(`행동: ${t}`)}
        />
      </div>
      <HeroinePanel open={who} onClose={() => setWho(false)} forceMode={mobile ? "sheet" : "panel"} heroines={DEMO_HEROINES} currentSpeakerCharacterId={1} onSelect={(h) => { setNote(`인물: ${h.name}`); setWho(false); }} />
    </section>
  );
}

/** 5단계 — 패널. 값은 전부 예시다(서버를 부르지 않는다). */
const DEMO_PROFILE = {
  name: "아이리", age: 19, role: "저택의 메이드", difficulty: "NORMAL", moodTags: ["다정함", "성실", "수줍음"], worldName: "저택",
  defaultImageUrl: SPRITE("JOY"), profileQuote: "필요하신 게 있으면 뭐든 말씀해 주세요. …정말 뭐든지요.",
  height: "158cm", likes: "홍차, 비 오는 오후", dislikes: "시끄러운 곳", hobby: null,
  appearance: "연분홍 단발에 하늘색 눈.", clothing: "검은 메이드복에 흰 앞치마, 머리에는 프릴 헤드드레스.",
};
const DEMO_LOG = [
  { role: "SYSTEM", logId: 1, cleanContent: "아이리가 찻잔을 내려놓고 고개를 든다." },
  { role: "ASSISTANT", logId: 2, cleanContent: "어서 오세요. 오늘은 조금 늦으셨네요.", statDeltas: [{ characterId: null, characterName: null, changes: { affection: 4, intimacy: 2, trust: -1 } }], hasInnerThought: true, thoughtUnlocked: true, innerThought: "기다린 건 아니지만… 조금 걱정했어." },
  { role: "USER", logId: 3, cleanContent: "미안, 오는 길에 꽃을 좀 샀어." },
  { role: "NPC", logId: 4, speaker: "집사", cleanContent: "*헛기침을 한다*\n아가씨, 손님이 오셨습니다." },
  { role: "USER", logId: 5, cleanContent: "*꽃다발을 내민다* 이거, 받아 줘." },
  { role: "ASSISTANT", logId: 6, cleanContent: "*아이리의 손끝이 앞치마 자락을 만지작거린다.*\n그, 그런 말은 갑자기 하시면 곤란해요…", hasInnerThought: true, thoughtUnlocked: false, rating: "LIKE" },
];
function PanelsDemo() {
  const [which, setWhich] = useState(null);
  const [mode, setMode] = useState("panel");
  const [level, setLevel] = useState("ACQUAINTANCE");
  const [secret, setSecret] = useState(false);
  const [stats, setStats] = useState({ intimacy: 22, affection: 36, dependency: 8, playfulness: 14, trust: 30, lust: 12, corruption: 4, obsession: 9 });
  const [log, setLog] = useState(DEMO_LOG);
  const [promo, setPromo] = useState(null);
  const [note, setNote] = useState("—");
  const open = (w) => () => setWhich(w);
  return (
    <section className="space-y-3">
      <h2 className="text-st-name">패널 (5단계)</h2>
      <div className="flex flex-wrap gap-2" data-testid="panels-demo">
        <Chip selected={mode === "sheet"} onClick={() => setMode(mode === "sheet" ? "panel" : "sheet")}>시트로 열기</Chip>
        <Chip onClick={open("rel")}>관계 보기</Chip>
        <Chip onClick={open("prof")}>프로필</Chip>
        <Chip onClick={open("hist")}>지난 대화</Chip>
        <Chip onClick={() => setStats((s) => ({ ...s, affection: s.affection + 6, trust: s.trust - 3 }))}>한 턴 변화</Chip>
        <Chip onClick={() => setLevel((l) => ({ STRANGER: "ACQUAINTANCE", ACQUAINTANCE: "FRIEND", FRIEND: "LOVER", LOVER: "ENEMY", ENEMY: "STRANGER" })[l])}>단계: {level}</Chip>
        <Chip selected={secret} onClick={() => setSecret((v) => !v)}>시크릿</Chip>
        <Chip onClick={() => setPromo({ targetRelation: "FRIEND", targetDisplayName: "친구", unlocks: [{ type: "LOCATION", displayName: "아이리의 정원" }, { type: "OUTFIT", displayName: "외출복" }] })}>승급 연출</Chip>
        <Chip onClick={() => setPromo({ targetRelation: "LOVER", targetDisplayName: "연인", unlocks: [] })}>승급(해금 없음)</Chip>
      </div>
      <p className="text-st-meta text-stage-tx2" data-testid="panels-note">마지막 동작: {note}</p>
      <RelationPanel open={which === "rel"} onClose={open(null)} forceMode={mode} loadSecretStatus={false} stats={stats} emotion="SHY" characterId={1} characterName="아이리" avatarUrl={SPRITE("NEUTRAL")} statusLevel={level} isSecretMode={secret} characterThought="오늘은 조금 늦게 오셨네. …기다린 건 아니지만." onUnlockSecret={() => setNote("시크릿 해금")} onOpenProfile={open("prof")} />
      <ProfilePanel open={which === "prof"} onClose={open(null)} forceMode={mode} characterId={1} preset={DEMO_PROFILE} onOpenRelation={open("rel")} />
      <HistoryPanel
        open={which === "hist"} onClose={open(null)} forceMode={mode} messages={log} characterName="아이리" accent="#f3a8c2" hasMore={false}
        sceneMarkers={new Map([[2, [{ id: 9, turnIndex: 1, imageUrl: "https://assets.lucid-chat.com/backgrounds/garden_day.png" }]]])}
        onJumpScene={(t) => setNote(`그림 보기 ${t}`)} onReplay={(i) => setNote(`다시 보기 ${i}`)}
        onUnlockThought={async (m) => { await new Promise((r) => setTimeout(r, 600)); setLog((l) => l.map((x) => (x.logId === m.logId ? { ...x, thoughtUnlocked: true, innerThought: "…꽃이라니. 얼굴이 뜨거워." } : x))); }}
        onRate={(id, r) => setLog((l) => l.map((x) => (x.logId === id ? { ...x, rating: x.rating === r ? null : r } : x)))}
        onReport={() => setNote("신고")} onDelete={(id) => setLog((l) => l.filter((x) => x.logId !== id))}
        ending={{ title: "비 오는 오후", onReplay: () => setNote("엔딩 다시 보기") }} onClearAll={() => setNote("모두 지우기")}
      />
      <PromotionCeremony result={promo} characterName="아이리" onClose={() => setPromo(null)} />
    </section>
  );
}

function SystemDemo() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState(undefined);
  const [story, setStory] = useState(false);
  const [energy, setEnergy] = useState(28);
  const [bgm, setBgm] = useState({ playing: true, volume: 0.5 });
  const [vo, setVo] = useState({ enabled: false, volume: 0.8 });
  const [secret, setSecret] = useState(false);
  const [nick, setNick] = useState("종원");
  const [log, setLog] = useState("—");
  const act = (t) => () => setLog(t);
  return (
    <section className="space-y-3">
      <h2 className="text-st-name">상단 바 · 메뉴 (3단계)</h2>
      <div className="flex flex-wrap gap-2">
        <Chip selected={!story} onClick={() => setStory(false)}>자유 채팅</Chip>
        <Chip selected={story} onClick={() => setStory(true)}>스토리</Chip>
        <Chip onClick={() => setEnergy((e) => Math.max(0, e - 1))}>에너지 −1</Chip>
        <Chip onClick={() => setEnergy((e) => e + 30)}>에너지 +30</Chip>
        <Chip onClick={() => { setMode("sheet"); setOpen(true); }}>메뉴: 시트로</Chip>
        <Chip onClick={() => { setMode("panel"); setOpen(true); }}>메뉴: 패널로</Chip>
      </div>
      <div data-testid="system-stage" className="relative h-[300px] overflow-hidden rounded-st-2 border border-stage-line" style={{ background: "linear-gradient(180deg,#3d4470,#8a6f9a 60%,#c99a8a)" }}>
        <TopBar
          onBack={act("로비로")}
          title={story ? "벚꽃 기숙사의 봄" : "아이리"}
          subtitle={story ? "3일차 · 저녁 · 기숙사 라운지" : "프로필 보기"}
          avatarUrl={story ? undefined : SPRITE("NEUTRAL")}
          whoLabel={story ? "인물 관계 보기" : "아이리 프로필 보기"}
          onOpenWho={act(story ? "인물 관계" : "프로필")}
          energy={energy}
          onOpenEnergy={act("에너지 충전")}
          onOpenHistory={act("지난 대화")}
          onOpenMenu={() => { setMode(undefined); setOpen(true); }}
          menuDot={secret}
        />
        <p className="absolute bottom-3 left-3 text-st-meta text-stage-tx1" data-testid="system-log">마지막 동작: {log}</p>
      </div>
      <MenuSheet
        open={open}
        onClose={() => setOpen(false)}
        forceMode={mode}
        nav={{
          characterName: "아이리",
          onProfile: story ? undefined : act("프로필"),
          relationTitle: story ? "인물 관계" : "관계 보기",
          onRelation: act("관계"),
          relationValue: story ? undefined : "이름을 부르는 사이",
          onHistory: act("지난 대화"),
          onGallery: act("그림 보관함"),
          onAchievements: act("업적"),
        }}
        voice={{ mode: { available: true, enabled: vo.enabled, energyCost: 2 }, busy: false, toggle: () => setVo((v) => ({ ...v, enabled: !v.enabled })), volume: vo.volume, setVolume: (x) => setVo((v) => ({ ...v, volume: x })) }}
        bgm={{ playing: bgm.playing, onToggle: () => setBgm((b) => ({ ...b, playing: !b.playing })), volume: bgm.volume, onVolume: (x) => setBgm((b) => ({ ...b, volume: x })) }}
        store={{ energy, onOpen: act("상점") }}
        secret={{ active: secret, onToggle: () => setSecret((v) => !v) }}
        account={story
          ? { locked: true, nickname: nick, persona: "스물넷. 조용한 편이지만 한번 마음을 열면 말이 많아진다.", personaNote: "스토리는 시작할 때의 페르소나로 고정돼요." }
          : { nickname: nick, onNickname: setNick, onSave: act("닉네임 저장"), callName: "종원 씨", persona: "", personaEmpty: "이 대화에 적용된 소개가 없어요.", onRefreshPersona: act("페르소나 적용"), personaNote: "대화는 그대로 두고 페르소나만 지금 프로필로 바꿉니다." }}
        footer={story ? { onRestart: act("다시 시작") } : { onLogout: act("로그아웃") }}
      />
      <p className="text-st-meta text-stage-tx2">부스트 줄은 서버를 부르므로 미리보기에서는 뺐다.</p>
    </section>
  );
}

/**
 * 화면 전체 — 운영 채팅 화면과 같은 겹침(스탠딩 · 씬 일러 · 대화 층)을 창 크기 그대로 세운다.
 * 주소에 ?full=1 을 붙이면 이것만 뜬다. 스탠딩 아래쪽 처리와 씬 일러 조작 줄의 자리를 볼 때 쓴다.
 *   &foot=line|fade|sink|plain  스탠딩 아래쪽 처리(기본 line)   &scene=1  씬 일러를 연 채로 시작   &who=story  스토리 선택지
 */
function FullDemo() {
  const q = new URLSearchParams(window.location.search);
  const [mobile, setMobile] = useState(() => window.innerWidth < 768);
  const [foot, setFoot] = useState(q.get("foot") || "line");
  const [emo, setEmo] = useState("NEUTRAL");
  const [visible, setVisible] = useState(q.get("scene") === "1");
  const [loading, setLoading] = useState(false);
  const story = q.get("who") === "story";
  useEffect(() => {
    const on = () => setMobile(window.innerWidth < 768);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  const perf = useEmotionPerformance({ emotion: emo, mode: "full" });
  const stage = {
    hasAnyScene: true, active: true, visible, imageUrl: DEMO_ART[0], index: 0, total: 2, canPrev: false, canNext: true,
    goPrev: () => {}, goNext: () => {}, goLatest: () => {}, isViewingPast: false, generating: false, requesting: false, failed: false, requestError: null,
    show: () => setVisible(true), hide: () => setVisible(false), historyScenes: [],
  };
  return (
    <div data-testid="full-stage" className="fixed inset-0 z-[200] overflow-hidden" style={{ backgroundImage: "linear-gradient(180deg,#39406b,#7a6a92 60%,#c9a08f)" }}>
      <StageTint perf={perf} />
      <div className="absolute inset-0 z-0">
        <CharacterDisplay emotion={emo} outfit="MAID" characterSlug="airi" defaultOutfit="MAID"
          defaultImageUrl="https://assets.lucid-chat.com/characters/airi/maid_neutral.png" portrait={mobile} stageFx stagePerf={perf} stageFoot={foot} />
        <SceneLayer stage={stage} mobile={mobile} />
        <SceneDock stage={stage} mobile={mobile} onOpen={() => setVisible(true)} />
      </div>
      <div className="absolute left-3 top-3 z-30 flex flex-wrap gap-2">
        {[["line", "흐림+내림(권고)"], ["fade", "흐림만"], ["sink", "끝까지 내림"], ["plain", "종전"]].map(([f, label]) => <Chip key={f} selected={foot === f} onClick={() => setFoot(f)}>{label}</Chip>)}
        {["NEUTRAL", "JOY", "SULKING"].map((e) => <Chip key={e} selected={emo === e} onClick={() => setEmo(e)}>{e}</Chip>)}
        <Chip selected={visible} onClick={() => setVisible((v) => !v)}>씬 일러</Chip>
      </div>
      <StageDialogue
        mobile={mobile} characterName="아이리" nickname="종원" scene={DEMO_SCENES[0]} isTyping={false} onSend={() => {}} energy={12}
        hasNextScene={false} emotion={emo} onOpenStatusPanel={() => {}} onOpenStore={() => {}} statusLabel="지인" lastUserText="오늘은 좀 늦었네. 기다렸어?"
        chatMode="SANDBOX" topicConcluded onRequestDirector={() => { setLoading(true); setTimeout(() => setLoading(false), 2600); }} directorLoading={loading}
        sceneDraw={{ cost: 5, busy: false, drawn: false, disabled: false, onRequest: () => {} }}
        {...(story ? { storyV2Mode: true, dialogueOptions: DEMO_OPTIONS, onSelectDialogueOption: () => {}, showStoryActions: true, onStoryAction: () => {} } : {})}
      />
    </div>
  );
}

/** 운영 채팅 화면이 쓰는 CharacterDisplay에 플래그(stageFx)를 켰을 때 — 자리·크기가 종전과 같은지 본다. */
function WiredDemo() {
  const [fx, setFx] = useState(true);
  const [portrait, setPortrait] = useState(false);
  const [emo, setEmo] = useState("NEUTRAL");
  return (
    <section className="space-y-3">
      <h2 className="text-st-name">채팅 화면 연결 (CharacterDisplay · ?stage=1)</h2>
      <div className="flex flex-wrap gap-2">
        <Chip selected={fx} onClick={() => setFx(true)}>새 연출</Chip>
        <Chip selected={!fx} onClick={() => setFx(false)}>종전</Chip>
        <Chip selected={portrait} onClick={() => setPortrait((v) => !v)}>모바일 자르기</Chip>
        {["NEUTRAL", "JOY", "SAD", "SULKING", "PANIC"].map((e) => (
          <Chip key={e} selected={emo === e} onClick={() => setEmo(e)}>{e}</Chip>
        ))}
      </div>
      <div className="relative h-[620px] overflow-hidden rounded-st-3 border border-stage-line" data-testid="wired-stage"
        style={{ backgroundImage: "linear-gradient(180deg,#39406b,#7a6a92 60%,#c9a08f)" }}>
        <CharacterDisplay emotion={emo} outfit="MAID" characterSlug="airi" defaultOutfit="MAID"
          defaultImageUrl="https://assets.lucid-chat.com/characters/airi/maid_neutral.png" portrait={portrait} stageFx={fx} />
      </div>
    </section>
  );
}

function CastDemo() {
  const [kind, setKind] = useState("png");
  const [emo, setEmo] = useState("NEUTRAL");
  const [noa, setNoa] = useState("NEUTRAL");
  const video = kind === "alphaVideo";
  const perf = useEmotionPerformance({ emotion: video ? NOA_FAMILY[noa] : emo, mode: video ? "light" : "full" });
  return (
    <section className="space-y-3">
      <h2 className="text-st-name">캐릭터 슬롯 · 감정 연출</h2>
      <div className="flex flex-wrap gap-2">
        <Chip selected={!video} onClick={() => setKind("png")}>그림 스탠딩</Chip>
        <Chip selected={video} onClick={() => setKind("alphaVideo")}>움직이는 일러</Chip>
      </div>
      <div className="flex flex-wrap gap-2">
        {(video ? NOA : EMOTIONS).map((e) => (
          <Chip key={e} selected={(video ? noa : emo) === e} onClick={() => (video ? setNoa(e) : setEmo(e))}>{e}</Chip>
        ))}
      </div>
      <div className="relative h-[560px] overflow-hidden rounded-st-3 border border-stage-line flex items-end justify-center"
        style={{ backgroundImage: "linear-gradient(180deg,#39406b,#7a6a92 60%,#c9a08f)" }} data-testid="cast-stage">
        <StageTint perf={perf} />
        {video ? (
          <CastSlot key="v" source={{ kind: "alphaVideo", url: `/__dev/noa/${noa}_st.mp4`, poster: `/__dev/noa/${noa}_poster.png` }} alt={`노아 ${noa}`} perf={perf} aspect={720 / 964} className="h-[96%]" />
        ) : (
          <CastSlot key="p" source={{ kind: "png", url: SPRITE(emo), fallbacks: [SPRITE("NEUTRAL")] }} alt={`아이리 ${emo}`} perf={perf} className="h-[112%] translate-y-[8%]" />
        )}
        <p className="absolute left-3 bottom-3 px-3 py-1.5 rounded-full bg-stage-ink/70 text-st-meta" style={{ boxShadow: `inset 3px 0 0 ${perf.color}` }}>
          이름표 감정색 · {perf.beat}번째
        </p>
      </div>
    </section>
  );
}

/**
 * [채팅 무대 0단계] 개발용 미리보기 — /__design/stage (DEV 전용).
 * 무대 토큰과 기본 부품을 그림 위에서 확인한다. 운영 화면에는 연결되지 않는다.
 */
const SWATCH = [
  ["ink", "bg-stage-ink"], ["surface", "bg-stage-surface"], ["surface2", "bg-stage-surface2"],
  ["accent", "bg-stage-accent"], ["teal", "bg-stage-teal"], ["warn", "bg-stage-warn"],
  ["danger", "bg-stage-danger"], ["thought", "bg-stage-thought"],
];

export default function StagePreview() {
  const [panel, setPanel] = useState(null);
  const [mode, setMode] = useState(undefined);
  const [job, setJob] = useState("working");
  const [notice, setNotice] = useState("error");

  if (new URLSearchParams(window.location.search).get("full") === "1") return <FullDemo />;
  return (
    <div className="min-h-dvh bg-stage-ink text-stage-tx0 font-sans">
      <div
        className="mx-auto max-w-3xl px-4 py-6 space-y-8"
        style={{ backgroundImage: "linear-gradient(180deg, rgba(12,15,26,0.55), rgba(12,15,26,0.92)), linear-gradient(120deg,#5b6aa8,#c98aa5 55%,#f0c9a0)" }}
      >
        <header>
          <h1 className="text-st-title">채팅 무대 — 토큰과 기본 부품</h1>
          <p className="mt-1 text-st-meta text-stage-tx1">0단계. 운영 화면은 바뀌지 않습니다.</p>
        </header>

        <section className="space-y-3">
          <h2 className="text-st-name">색</h2>
          <div className="flex flex-wrap gap-2">
            {SWATCH.map(([name, cls]) => (
              <div key={name} className="text-st-meta text-stage-tx1">
                <div className={`w-16 h-10 rounded-st-1 border border-stage-line-strong ${cls}`} />
                {name}
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-1.5">
          <h2 className="text-st-name">글자</h2>
          <p className="text-st-name">이름 15.5 — 아이리</p>
          <p className="text-st-narr text-stage-tx1">나레이션 14.5 — 창밖으로 저녁 빛이 길게 들어온다.</p>
          <p className="text-st-speech">대사 17 — 오늘은 조금 늦었네. 기다리고 있었어.</p>
          <p className="text-st-ui">UI 14 · <span className="text-st-chip">칩 13.5</span> · <span className="text-st-meta text-stage-tx2">메타 12.5 (가장 작은 크기)</span></p>
        </section>

        <section className="space-y-3">
          <h2 className="text-st-name">버튼</h2>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" icon={Send}>보내기</Button>
            <Button>다시 보내기</Button>
            <Button variant="ghost">닫기</Button>
            <Button variant="danger">대화 지우기</Button>
            <Button disabled>보낼 수 없음</Button>
            <IconButton icon={Menu} label="메뉴" />
            <IconButton icon={History} label="지난 대화" tone="solid" />
            <IconButton icon={Send} label="보내기" tone="accent" size={50} />
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-st-name">칩</h2>
          <div className="flex flex-wrap items-center gap-2">
            <Chip icon={ImageIcon} cost="에너지 5" onClick={() => {}}>이 장면 그리기</Chip>
            <Chip icon={Volume2} onClick={() => {}}>목소리로 듣기</Chip>
            <Chip selected onClick={() => {}}>선택됨</Chip>
            <Chip disabled onClick={() => {}}>쓸 수 없음</Chip>
            <Chip>표시용</Chip>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-st-name">안내 카드</h2>
          <div className="flex flex-wrap gap-2">
            {["error", "energy", "info", "done", "none"].map((t) => (
              <Chip key={t} selected={notice === t} onClick={() => setNotice(t)}>{t}</Chip>
            ))}
          </div>
          <div className="min-h-[120px]">
            <AnimatePresence mode="wait">
              {notice === "error" && (
                <Notice key="e" tone="error" title="답을 받지 못했어요" onClose={() => setNotice("none")}
                  actions={<><Button variant="primary" icon={RotateCcw}>다시 보내기</Button><Button variant="ghost">닫기</Button></>}>
                  에너지는 쓰이지 않았어요. 보낸 말은 입력창에 그대로 있어요.
                </Notice>
              )}
              {notice === "energy" && (
                <Notice key="n" tone="energy" title="에너지가 모자라요" actions={<Button variant="primary">에너지 채우기</Button>}>
                  한 번 보내는 데 1이 필요해요. 지금은 0이에요.
                </Notice>
              )}
              {notice === "info" && <Notice key="i" tone="info" title="새 장소가 열렸어요">정원으로 갈 수 있어요.</Notice>}
              {notice === "done" && <Notice key="d" tone="done" title="저장했어요" />}
            </AnimatePresence>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-st-name">작업 카드</h2>
          <div className="flex flex-wrap gap-2">
            {["working", "done", "failed"].map((t) => (
              <Chip key={t} selected={job === t} onClick={() => setJob(t)}>{t}</Chip>
            ))}
          </div>
          <div className="flex min-h-[64px]">
            <JobCard
              status={job}
              title={job === "working" ? "장면을 그리는 중" : job === "done" ? "장면이 완성됐어요" : "그리지 못했어요"}
              detail={job === "working" ? "1분쯤 걸려요" : job === "done" ? "눌러서 보기" : "에너지는 돌려드렸어요 · 다시 그리기"}
              onOpen={() => setJob("working")}
              onRetry={() => setJob("working")}
            />
          </div>
        </section>

        <SceneDemo />
        <StoryDemo />
        <PanelsDemo />
        <DialogueDemo />
        <SystemDemo />
        <CastDemo />
        <WiredDemo />

        <section className="space-y-3">
          <h2 className="text-st-name">오버레이</h2>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => { setMode(undefined); setPanel("auto"); }}>화면 폭에 맞춰 열기</Button>
            <Button onClick={() => { setMode("sheet"); setPanel("sheet"); }}>바텀 시트로</Button>
            <Button onClick={() => { setMode("panel"); setPanel("panel"); }}>옆 패널로</Button>
          </div>
        </section>
      </div>

      <Overlay open={!!panel} onClose={() => setPanel(null)} title="관계 보기" forceMode={mode}
        footer={<Button variant="primary" block onClick={() => setPanel(null)}>확인</Button>}>
        {["지금 단계 — 지인", "다섯 가지 마음", "이번 턴의 변화", "다음 단계까지", "함께한 시간"].map((t) => (
          <Overlay.Item key={t} className="mt-2.5 p-3.5 rounded-st-2 border border-stage-line bg-stage-surface/60">
            <p className="text-st-ui font-bold">{t}</p>
            <p className="mt-1 text-st-meta text-stage-tx1">차례로 올라오는 항목입니다. 내용은 5단계에서 채웁니다.</p>
          </Overlay.Item>
        ))}
      </Overlay>
    </div>
  );
}
