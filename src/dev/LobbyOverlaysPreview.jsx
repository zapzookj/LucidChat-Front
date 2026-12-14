import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import api from "../api/axios";
import LucidStore from "../components/LucidStore";
import SupportPanel from "../components/SupportPanel";
import HelperPanel from "../components/helper/HelperPanel";
import HelperDock from "../components/helper/HelperDock";
import useHelperStream from "../components/helper/useHelperStream";
import PersonaManager from "../components/persona/PersonaManager";
import AchievementGallery from "../components/AchievementGallery";
import IllustrationGalleryPage from "../pages/IllustrationGalleryPage";
import CharacterProfileView from "../components/CharacterProfileView";
import { Container } from "../pages/lobby2/lobby2Ui";
import "../styles/aurora-secondary.css";

/**
 * [DEV 전용] 로그인이 필요한 오버레이·보관함 부품을 로그인 없이 본다. /__design/overlays?show=<key>
 * 공용 axios 어댑터를 이 페이지가 떠 있는 동안만 가짜로 바꾼다(맞지 않는 요청은 원래 어댑터로).
 * ?state=empty|error 로 목록 응답을 비우거나 500으로 만든다. 부품 코드는 건드리지 않는다.
 * 응답 모양은 각 부품·API 모듈이 읽는 필드를 보고 만들었다. 짐작한 값은 `// 추정`.
 */

const CDN = "https://assets.lucid-chat.com/characters";
const thumb = (slug) => `${CDN}/${slug}/thumbnail.png`;
const NAMES = { airi: "아이리", yeonhwa: "연화", taeri: "태리", luna: "루나" };
const SLUGS = Object.keys(NAMES);
const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();

// ── 고정 응답(추정: 문구·수치는 전부 임의) ──
const PROFILE = { personaId: 1, name: "루시드", age: 24, gender: "MALE", personaText: "조용하지만 호기심이 많은 여행자.", allure: 6, friendliness: 7, trust: 5, charisma: 3, mystique: 4 }; // 추정
const CARDS = [
  { personaId: 11, name: "회귀자 하준", age: 27, gender: "MALE", personaText: "두 번째 삶을 사는 침착한 사람.", allure: 5, friendliness: 4, trust: 8, charisma: 5, mystique: 3 }, // 추정
  { personaId: 12, name: "서윤", age: 22, gender: "FEMALE", personaText: "", allure: 8, friendliness: 8, trust: 3, charisma: 2, mystique: 4 }, // 추정
];
const ACH = (code, type, titleKo, title, icon, description, unlockedAt = null) => ({ code, type, titleKo, title, icon, description, unlockedAt }); // 필드는 AchievementGallery가 읽는 것
const GALLERY = {
  unlocked: [
    ACH("E_TRUE", "ENDING", "진엔딩", "True Ending", "🌅", "모든 약속이 이루어진 아침을 맞이했다.", ago(2)),
    ACH("E_GOOD", "ENDING", "따뜻한 결말", "Good Ending", "🕯️", "함께 저녁을 먹으며 이야기를 마쳤다.", ago(200)),
    ACH("E_SAD", "ENDING", "엇갈린 계절", "Bittersweet", "🍂", "끝내 말하지 못한 한마디가 남았다.", ago(900)),
    ACH("S_FIRST", "SPECIAL", "첫 만남", "First Meeting", "✨", "처음으로 캐릭터와 대화를 나눴다.", ago(3000)),
    ACH("S_NIGHT", "SPECIAL", "심야의 대화", "Midnight Talk", "🌙", "새벽 세 시까지 이야기를 이어갔다.", ago(1500)),
  ], // 추정
  locked: [
    ACH("E_BAD", "ENDING", "무너진 약속", "Bad Ending", "🥀", "???"),
    ACH("E_SECRET", "ENDING", "숨겨진 결말", "Hidden Ending", "🗝️", "???"),
    ACH("S_PROMO", "SPECIAL", "관계의 승급", "Promotion", "💫", "???"),
    ACH("S_ALL", "SPECIAL", "모든 표정", "All Faces", "🎭", "???"),
  ], // 추정
  unlockedCount: 5, totalCount: 9,
};
const ILLUST = [ // 추정: id·감정·유형 값
  ["airi", "JOY", "PROMOTION"], ["yeonhwa", "SHY", "MANUAL"], ["taeri", "NEUTRAL", "ENDING"], ["luna", "JOY", "MANUAL"],
  ["airi", "SAD", "ENDING"], ["luna", "ANGRY", "PROMOTION"], ["yeonhwa", "JOY", "MANUAL"], ["taeri", "SHY", "MANUAL"],
].map(([s, emotion, triggerType], i) => ({ id: i + 1, imageUrl: thumb(s), characterId: SLUGS.indexOf(s) + 1, characterName: NAMES[s], emotion, triggerType, createdAt: ago(i * 30 + 1) }));
const FAQ = [ // 추정
  { id: 1, category: "에너지", question: "에너지는 언제 회복되나요?", answer: "무료 에너지는 시간이 지나면 조금씩 회복돼요.\n루시드 패스를 쓰면 회복이 2배 빨라져요." },
  { id: 2, category: "에너지", question: "유료 에너지는 사라지나요?", answer: "유료 에너지는 기간 제한 없이 남아 있어요." },
  { id: 3, category: "계정", question: "닉네임을 바꿀 수 있나요?", answer: "설정에서 언제든 바꿀 수 있어요." },
  { id: 4, category: "시크릿 모드", question: "성인 인증은 왜 필요한가요?", answer: "시크릿 모드는 성인 인증을 마친 계정에서만 열려요." },
];
const REPLY = (id, authorType, body, h) => ({ id, authorType, body, createdAt: ago(h) });
const TICKETS = [ // 추정
  { id: 1, type: "BUG", status: "OPEN", subject: "일러스트가 안 불러와져요", body: "아이리 방에서 일러스트가 계속 비어 있어요.", updatedAt: ago(1), replies: [] },
  { id: 2, type: "INQUIRY", status: "IN_PROGRESS", subject: "결제 내역 확인 부탁드려요", body: "어제 결제했는데 에너지가 안 들어왔어요.", updatedAt: ago(5), replies: [REPLY(1, "ADMIN", "확인 중이에요. 잠시만 기다려 주세요.", 4)] },
  { id: 3, type: "FEEDBACK", status: "RESOLVED", subject: "대화 기록 검색 기능", body: "과거 대화를 검색하고 싶어요.", updatedAt: ago(70), replies: [REPLY(2, "ADMIN", "좋은 의견 감사해요. 검토 후 반영할게요.", 72), REPLY(3, "USER", "기대할게요!", 71)] },
];
const NOTIFS = [ // 추정
  { id: 1, title: "문의에 답변이 달렸어요", body: "결제 내역 확인 문의에 운영팀이 답변했어요.", read: false, linkType: "TICKET", createdAt: ago(4) },
  { id: 2, title: "캐릭터 검수가 끝났어요", body: "내가 만든 캐릭터가 공개됐어요.", read: false, linkType: "UGC_CHARACTER", createdAt: ago(30) },
  { id: 3, title: "점검 안내", body: "오늘 새벽 점검이 끝났어요.", read: true, linkType: null, createdAt: ago(100) },
];
const profileOf = (id, empty) => {
  const slug = SLUGS[(Number(id) || 1) - 1] || "airi";
  return {
    characterId: Number(id) || 1, name: NAMES[slug], slug, age: 21, role: "견습 메이드", tagline: "조용히 곁을 지키는 사람", // 추정
    moodTags: ["다정함", "수줍음", "성실함"], worldType: "OFFICIAL", worldName: "중세 판타지", difficulty: "NORMAL", // difficulty 값은 DIFFICULTY_META 키
    appearance: "은빛 단발에 보랏빛 눈동자.", clothing: "검은 메이드복과 흰 앞치마.", // 추정
    height: empty ? null : "162cm", likes: empty ? null : "홍차, 비 오는 날", dislikes: empty ? null : "시끄러운 곳", hobby: empty ? null : "정원 가꾸기",
    profileQuote: "오늘도 무사히 돌아오셔서 다행이에요.", introTeaser: empty ? null : "낯선 저택에서 시작되는 이야기.", greetingExcerpt: empty ? null : "어서 오세요, 주인님.",
    defaultImageUrl: thumb(slug), thumbnailUrl: thumb(slug), ugc: false, creatorNickname: null,
  };
};

// ── 가짜 어댑터 ──
const fail = (config) => new axios.AxiosError("미리보기 강제 오류", "ERR_BAD_RESPONSE", config, null,
  { status: 500, statusText: "Server Error", headers: {}, config, data: { message: "미리보기: 서버 오류(강제)" } });

function makeAdapter(getState, real) {
  const db = { cards: [...CARDS], profile: { ...PROFILE } };
  const ok = (config, data, status = 200) => ({ data, status, statusText: "OK", headers: {}, config });
  return async (config) => {
    const method = (config.method || "get").toLowerCase();
    const path = (config.url || "").split("?")[0];
    const st = getState();
    const m = (re) => re.exec(path);
    const list = (data, emptyData) => { // 목록 엔드포인트: empty/error 스위치 적용
      if (st === "error") throw fail(config);
      return ok(config, st === "empty" ? emptyData : data);
    };
    let r;
    if (method === "get") {
      if (path === "/users/secret-status") { if (st === "error") throw fail(config); r = ok(config, { secretProductsEnabled: true }); }
      else if (path === "/personas/profile") r = list(db.profile, { ...PROFILE, name: "", age: null, personaText: "", allure: 0, friendliness: 0, trust: 0, charisma: 0, mystique: 0 });
      else if (path === "/personas") r = list({ cards: db.cards, slotLimit: 3, slotUsed: db.cards.length }, { cards: [], slotLimit: 3, slotUsed: 0 });
      else if (path === "/achievements/gallery" || /^\/achievements\/rooms\/[^/]+\/gallery$/.test(path)) r = list(GALLERY, { unlocked: [], locked: [], unlockedCount: 0, totalCount: 0 });
      else if (path === "/illustrations/gallery") r = list(ILLUST, []);
      else if (path === "/faq") r = list(FAQ, []);
      else if (path === "/support/tickets") r = list(TICKETS, []);
      else if (m(/^\/support\/tickets\/(\d+)$/)) { const t = TICKETS.find((x) => x.id === Number(m(/(\d+)$/)[1])); r = list(t, t); }
      else if (path === "/users/me/notifications") r = list({ content: NOTIFS, totalElements: NOTIFS.length }, { content: [], totalElements: 0 });
      else if (path === "/users/me/notifications/unread-count") r = ok(config, { count: st === "normal" ? 2 : 0 });
      else if (m(/^\/lobby\/characters\/([^/]+)\/profile$/)) { if (st === "error") throw fail(config); r = ok(config, profileOf(m(/characters\/([^/]+)\//)[1], st === "empty")); }
    } else {
      // 쓰기 요청은 전부 네트워크 없이 성공 — 페르소나는 목록에 반영해 흐름을 눈으로 볼 수 있게 한다
      if (method === "post" && path === "/personas") { const c = { ...db.profile, personaId: Date.now() % 100000 }; db.cards.push(c); r = ok(config, c, 201); }
      else if (method === "delete" && m(/^\/personas\/(\d+)$/)) { const id = Number(m(/(\d+)$/)[1]); db.cards = db.cards.filter((c) => c.personaId !== id); r = ok(config, "", 204); }
      else if (method === "post" && m(/^\/personas\/(\d+)\/load$/)) { db.profile = { ...db.cards.find((c) => c.personaId === Number(m(/personas\/(\d+)/)[1])) || db.profile }; r = ok(config, db.profile); }
      else if (method === "patch" && path === "/personas/profile") { db.profile = { ...db.profile, ...JSON.parse(config.data || "{}") }; r = ok(config, db.profile); }
      else if (method === "post" && m(/^\/support\/tickets\/(\d+)\/replies$/)) { const t = TICKETS.find((x) => x.id === Number(m(/tickets\/(\d+)/)[1])) || TICKETS[0]; r = ok(config, { ...t, replies: [...t.replies, REPLY(99, "USER", JSON.parse(config.data || "{}").body || "", 0)] }); }
      else if (method === "post" && path === "/support/tickets") r = ok(config, { ...TICKETS[0], id: 99 }, 201);
      else if (method === "post" && path === "/payments/ready") r = ok(config, { merchantUid: "preview_1", productName: "미리보기 상품", amount: 1500 }); // 추정
      else r = ok(config, {}); // 그 밖의 쓰기: 빈 성공(알림 읽음 등)
    }
    return r || axios.getAdapter(real)(config); // 맞는 항목이 없으면 원래 어댑터
  };
}

// ── 도우미: 실제 훅에 가짜 세션을 채운다(블록 모양은 HelperBlocks.jsx가 읽는 필드) ──
const card = (slug, i) => ({ characterId: i + 1, name: NAMES[slug], tagline: ["조용히 곁을 지키는 메이드", "달빛 아래의 무녀", "새침한 동네 친구", "게임 좋아하는 이웃"][i], reason: "잔잔한 분위기를 좋아한다고 하셨죠", thumbnailUrl: thumb(slug), mode: i % 2 ? "STORY" : "SANDBOX", moodTags: ["다정함", "느긋함"], source: i === 3 ? "UGC" : "OFFICIAL", creatorNickname: i === 3 ? "별빛작가" : null }); // 추정
const HELPER_SESSION = (locked) => ({
  available: true,
  quota: { used: locked ? 20 : 3, limit: 20, resetAt: null }, // 추정
  messages: [
    { id: 1, role: "user", text: "조용한 분위기의 캐릭터 추천해줘" },
    { id: 2, role: "assistant", status: "OK", text: "이런 분들은 어때요?\n- **아이리**: 차분하고 다정해요\n- **연화**: 느긋한 분위기예요", blocks: [
      { type: "character_cards", items: SLUGS.map(card) },
      { type: "actions", items: [{ kind: "OPEN_TAB", tab: "home", label: "둘러보기" }, { kind: "OPEN_STORE", tab: "energy", label: "에너지 충전" }] },
      { type: "quick_replies", items: [{ text: "이야기 모드도 알려줘", intent: null }, { text: "에너지가 부족해요", intent: null }] }] },
    { id: 3, role: "user", text: "이야기 모드 추천해줘" },
    { id: 4, role: "assistant", status: "OK", text: "세계관도 골라 봤어요.", blocks: [{ type: "world_cards", items: [
      { worldId: 1, name: "달빛 저택", tagline: "비 오는 밤의 저택", reason: "잔잔한 이야기를 원하셨죠", thumbnailUrl: thumb("airi"), source: "OFFICIAL", heroineCount: 3, moodKeywords: ["미스터리", "로맨스"], hasExistingRoom: true, existingRoomId: 7 },
      { worldId: 2, name: "동쪽 나루터", tagline: "강가의 작은 마을", thumbnailUrl: thumb("yeonhwa"), source: "UGC", heroineCount: 2, moodKeywords: "일상, 힐링", hasExistingRoom: false }] }] }, // 추정
    { id: 5, role: "user", text: "에너지 가격이 궁금해" },
    { id: 6, role: "assistant", status: "OK", text: "공식 안내를 가져왔어요.", blocks: [{ type: "guide_quote", title: "에너지 상품", body: "에너지는 **상품별 가격**이 달라요.", rows: [["커피 한 잔", "1,500원 · 30"], ["달콤한 디저트 세트", "4,500원 · 100"], ["프리미엄 애프터눈 티", "9,900원 · 250"]], source: "이용 안내" }] },
    { id: 7, role: "user", text: "결제가 안 됐어요" },
    { id: 8, role: "assistant", status: "OK", text: "운영팀이 직접 확인해 드려야 해요.", blocks: [{ type: "support_handoff", draft: "결제는 했는데 에너지가 들어오지 않았어요.", category: "INQUIRY" }, { type: "quick_replies", items: [{ text: "다른 질문이 있어요", intent: null }] }] },
  ],
});
const NOOP = () => {};
function HelperDemo({ part, mobile, state, open, setOpen, onOpenDock }) {
  const helper = useHelperStream();
  const { hydrate } = helper;
  useEffect(() => { hydrate(state === "empty" ? { quota: { used: 0, limit: 20 }, messages: [] } : HELPER_SESSION(state === "error")); }, [hydrate, state]);
  if (part === "dock") {
    return <HelperDock guest={false} bottomBar={mobile} showBubble onOpen={onOpenDock} onDismissBubble={NOOP} onBubbleChip={NOOP} scrollRef={null} buttonRef={null} />;
  }
  return <HelperPanel open={open} mobile={mobile} onClose={() => setOpen(false)} helper={helper} onReset={NOOP} onSend={async () => ({ sent: false })} onPickChip={NOOP} onAction={NOOP} onReport={async () => {}} onOpenSupport={NOOP} onBrowse={NOOP} />;
}

// ── 페이지 ──
const Pill = ({ on, onClick, children }) => (
    <button type="button" onClick={onClick} className={`min-h-9 rounded-full border px-3.5 text-lc-chip ${on ? "border-transparent bg-lc-accent text-lc-accent-ink" : "border-lc-line-strong bg-lc-surface/70 text-lc-tx0 hover:bg-lc-surface2"}`}>{children}</button>
);

const SHOWS = [["store", "상점"], ["support", "문의·도움말"], ["helper", "도우미 노아"], ["persona", "페르소나"], ["ach", "업적"], ["illust", "일러스트"], ["profile", "캐릭터 프로필"]];
const SUBS = {
  store: ["tab", [["energy", "에너지"], ["secret", "시크릿"], ["pass", "패스"]]],
  support: ["tab", [["qna", "QnA"], ["notify", "알림"], ["inquiry", "문의하기"], ["mine", "내 문의"]]],
  helper: ["part", [["panel", "패널"], ["dock", "도크(말풍선)"]]],
  profile: ["variant", [["card", "card"], ["immersive", "immersive"], ["dossier", "dossier"], ["panel", "panel"]]],
};
const STATES = [["normal", "정상"], ["empty", "빈 상태"], ["error", "오류(500)"]];

export default function LobbyOverlaysPreview() {
  const [sp, setSp] = useSearchParams();
  const show = SHOWS.some(([k]) => k === sp.get("show")) ? sp.get("show") : "store";
  const state = STATES.some(([k]) => k === sp.get("state")) ? sp.get("state") : "normal";
  const mobile = sp.get("mobile") === "1";
  const [sub, subOpts] = SUBS[show] || [];
  const subVal = subOpts?.some(([k]) => k === sp.get(sub)) ? sp.get(sub) : subOpts?.[0][0];
  const [open, setOpen] = useState(true);
  const stateRef = useRef(state);
  useLayoutEffect(() => { stateRef.current = state; }, [state]);

  // 자식의 passive effect(요청)보다 먼저 — layout effect에서 어댑터를 바꾼다. 닫을 때 원래대로.
  useLayoutEffect(() => {
    const real = api.defaults.adapter;
    api.defaults.adapter = makeAdapter(() => stateRef.current, real);
    return () => { api.defaults.adapter = real; };
  }, []);

  const set = (patch) => { const n = new URLSearchParams(sp); Object.entries(patch).forEach(([k, v]) => (v == null ? n.delete(k) : n.set(k, v))); setSp(n, { replace: true }); setOpen(true); };
  const key = `${show}|${subVal}|${state}|${mobile}`; // 값이 바뀌면 부품을 새로 마운트해 다시 불러오게 한다
  const user = { freeEnergy: 120, paidEnergy: 7383, isAdultVerified: true, nickname: "루시드", subscriptionTier: "FREE" }; // 추정: 상점이 읽는 필드만

  let body = null;
  if (show === "store") body = <LucidStore isOpen={open} onClose={() => setOpen(false)} initialTab={subVal} userInfo={user} currentCharacterId={1} onPaymentComplete={NOOP} onRequestAdultVerify={NOOP} />;
  else if (show === "support") body = <SupportPanel open={open} onClose={() => setOpen(false)} initialTab={subVal} initialDraft={null} onAskHelper={NOOP} />;
  else if (show === "helper") body = <HelperDemo part={subVal} mobile={mobile} state={state} open={open} setOpen={setOpen} onOpenDock={() => set({ part: "panel" })} />;
  else if (show === "profile") body = <CharacterProfileView characterId={sp.get("char") === "luna" ? 4 : 1} variant={subVal} open={open} onClose={() => setOpen(false)} onStartChat={NOOP} />;
  else body = (
    <Container className="pt-6">
      {show === "persona" && <PersonaManager embedded />}
      {show === "ach" && <AchievementGallery embedded userScope />}
      {show === "illust" && <IllustrationGalleryPage embedded />}
    </Container>
  );
  const overlay = ["store", "support", "helper", "profile"].includes(show);

  return (
    <div className="min-h-screen bg-lc-bg text-lc-tx0">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-lc-line px-4 py-3">
        <div className="flex flex-wrap gap-1.5">{SHOWS.map(([k, l]) => <Pill key={k} on={show === k} onClick={() => set({ show: k, tab: null, part: null, variant: null })}>{l}</Pill>)}</div>
        {subOpts && <div className="flex flex-wrap gap-1.5">{subOpts.map(([k, l]) => <Pill key={k} on={subVal === k} onClick={() => set({ [sub]: k })}>{l}</Pill>)}</div>}
        {show === "helper" && <Pill on={mobile} onClick={() => set({ mobile: mobile ? null : "1" })}>모바일 변형</Pill>}
        <div className="flex flex-wrap gap-1.5">{STATES.map(([k, l]) => <Pill key={k} on={state === k} onClick={() => set({ state: k === "normal" ? null : k })}>{l}</Pill>)}</div>
        <span className="text-lc-meta text-lc-tx2">DEV 미리보기 · 가짜 응답 · ?show=&amp;state=</span>
      </div>
      {overlay && !open && (
        <div className="p-8"><Pill on={false} onClick={() => setOpen(true)}>다시 열기</Pill></div>
      )}
      <div key={key}>{body}</div>
    </div>
  );
}
