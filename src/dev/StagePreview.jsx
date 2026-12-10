import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Menu, History, Image as ImageIcon, Volume2, Send, RotateCcw } from "lucide-react";
import { Button, IconButton, Chip, Notice, JobCard, Overlay } from "../components/stage/ui";
import { CastSlot, StageTint, useEmotionPerformance, EMOTIONS } from "../components/stage/cast";
import CharacterDisplay from "../components/CharacterDisplay";
import { TopBar, MenuSheet } from "../components/stage/system";
import { StageDialogue, ThoughtBubble } from "../components/stage/dialogue";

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
          <p className="text-st-line">대사 17 — 오늘은 조금 늦었네. 기다리고 있었어.</p>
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
