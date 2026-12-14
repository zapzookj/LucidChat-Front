import { useState, useEffect, useCallback } from "react";
// eslint-disable-next-line no-unused-vars -- motion은 <motion.div> JSX 멤버로 사용(jsx-uses-vars 미설정 오탐)
import { motion, AnimatePresence } from "framer-motion";
import { X, UserRound, Sparkles, Save, FolderDown, Trash2 } from "lucide-react";
import {
  fetchProfile, updateProfile, fetchPersonaCards, saveProfileAsCard,
  loadPersonaCard, deletePersona, PERSONA_ARCHETYPES, LENS_FIELDS, LENS_AXIS_MAX, LENS_TOTAL_MAX,
} from "../../api/PersonaApi";
import { sfx } from "../../utils/sfx";
import { ErrorState } from "../../pages/lobby2/lobby2Ui";
import { Button, Chip } from "../../design/ui";
import { TRANSITION, SPRING } from "../../design/motion";

// [로비 개편 R3] 겉모습만 lc-* 토큰으로 — 디자인 정본: aichat docs/71_assets/lobby_redesign_mockup_r3.html '페르소나'
const BOX = "rounded-lc-2 border border-lc-line bg-lc-surface/60 p-4 sm:p-5";
const FIELD_LABEL = "mb-1.5 block text-lc-meta font-bold text-lc-tx1";
const FOCUS_RING = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent";
const INPUT =
  "block min-h-lc-tap rounded-lc-1 border bg-lc-ink/50 px-3 py-2.5 text-lc-ui text-lc-tx0 outline-none " +
  "placeholder:text-lc-tx2 transition-colors duration-150 focus:border-lc-accent " + FOCUS_RING;

/**
 * [블록 B 페르소나] 내 프로필 + 저장 카드(세이브 슬롯) 관리.
 *
 * 개념 역전: 항상 존재하는 단일 활성 프로필(이름/나이/성별/소개/렌즈 5축)이 1차 개념.
 * 카드는 프로필의 스냅샷 — "현재 프로필을 카드로 저장" / "불러오기" / "삭제"가 전부다
 * (슬롯: 서버 계약 {cards, slotLimit, slotUsed} — 무료 3/구독 10).
 * 방 생성은 서버가 현재 프로필을 자동 스냅샷 — 진행 중 방은 프로필 수정의 영향을 받지 않는다.
 *
 * 렌즈 5축 = "캐릭터가 나를 어떻게 인식하는가"(매력/친근함/듬직함/카리스마/신비),
 * 축당 0~10·총점 25 — 다 높게는 불가능(재배분의 긴장이 빌드 선택).
 *
 * Props:
 *   embedded — true면 보관함 인탭 렌더(open/onClose 무시, 사운드 금지 — 로비 규약)
 *   open/onClose — 모달 모드('시작 전 프로필 편집' 등)
 *   focusAge — true면 나이 필드 강조(시크릿 나이 게이트 딥링크)
 *   onProfileChange(profile) — 저장/로드로 프로필이 갱신될 때 통지
 */
const EMPTY_LENS = { allure: 0, friendliness: 0, trust: 0, charisma: 0, mystique: 0 };

/** 소개 상한 — 서버 PromptInjectionGuard.PERSONA_MAX_LENGTH와 짝(서버가 먼저 올라가 있어야 한다). */
const PERSONA_TEXT_MAX = 3000;

const toDraft = (p) => ({
  name: p?.name ?? "",
  age: p?.age ?? "",
  gender: p?.gender ?? "MALE",
  personaText: p?.personaText ?? "",
  ...EMPTY_LENS,
  ...LENS_FIELDS.reduce((acc, [k]) => ({ ...acc, [k]: Number(p?.[k]) || 0 }), {}),
});

export default function PersonaManager({
  open = false, onClose, embedded = false, focusAge = false, onProfileChange = null,
}) {
  const [draft, setDraft] = useState(null);        // null=로딩 전 | 프로필 편집 드래프트
  const [cards, setCards] = useState([]);
  const [slotLimit, setSlotLimit] = useState(3);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [profile, cardList] = await Promise.all([fetchProfile(), fetchPersonaCards()]);
      setDraft(toDraft(profile));
      setCards(cardList.cards ?? []);
      setSlotLimit(cardList.slotLimit ?? 3);
    } catch {
      setDraft(null);
      setCards([]);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (embedded || open) { setError(null); setNotice(null); load(); }
  }, [embedded, open, load]);

  // 로비 인탭에서는 클릭 SFX 금지 (사운드 정책 — 호버/클릭 무음)
  const uiClick = (vol) => { if (!embedded) sfx.click(vol); };

  const totalPoints = draft
    ? LENS_FIELDS.reduce((s, [k]) => s + (Number(draft[k]) || 0), 0)
    : 0;
  const overBudget = totalPoints > LENS_TOTAL_MAX;

  const profilePayload = () => ({
    name: draft.name,
    age: draft.age === "" || draft.age === null ? null : Number(draft.age),
    gender: draft.gender,
    personaText: draft.personaText,
    ...LENS_FIELDS.reduce((acc, [k]) => ({ ...acc, [k]: Number(draft[k]) || 0 }), {}),
  });

  const handleSaveProfile = async () => {
    if (busy || !draft) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await updateProfile(profilePayload());
      setDraft(toDraft(updated));
      setNotice("프로필을 저장했어요.");
      onProfileChange?.(updated);
    } catch (e) {
      setError(e?.response?.data?.message || "저장에 실패했어요.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCard = async () => {
    if (busy || !draft) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      // 카드는 '서버에 저장된 프로필'의 스냅샷 — 편집 중 드래프트를 먼저 반영해 어긋남 방지
      const updated = await updateProfile(profilePayload());
      setDraft(toDraft(updated));
      onProfileChange?.(updated);
      await saveProfileAsCard();
      const cardList = await fetchPersonaCards();
      setCards(cardList.cards ?? []);
      setSlotLimit(cardList.slotLimit ?? 3);
      setNotice("현재 프로필을 카드로 저장했어요.");
    } catch (e) {
      setError(e?.response?.data?.message || "카드 저장에 실패했어요.");
    } finally {
      setBusy(false);
    }
  };

  const handleLoadCard = async (personaId) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const profile = await loadPersonaCard(personaId);
      setDraft(toDraft(profile));
      setNotice("카드를 프로필로 불러왔어요.");
      onProfileChange?.(profile);
    } catch (e) {
      setError(e?.response?.data?.message || "불러오기에 실패했어요.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (personaId) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await deletePersona(personaId);
      setCards((prev) => prev.filter((c) => c.personaId !== personaId));
    } catch (e) {
      setError(e?.response?.data?.message || "삭제에 실패했어요.");
    } finally {
      setBusy(false);
    }
  };

  // ═══════════ 본문 (인탭/모달 공용) ═══════════
  const body = loading ? (
    <div className="max-w-[820px] space-y-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="space-y-2.5 rounded-lc-2 border border-lc-line bg-lc-surface/50 p-5">
          <div className="h-3 w-24 rounded bg-white/[0.08] animate-pulse motion-reduce:animate-none" />
          <div className="h-4 rounded bg-white/[0.06] animate-pulse motion-reduce:animate-none" />
        </div>
      ))}
    </div>
  ) : loadError || !draft ? (
    <ErrorState onRetry={load} />
  ) : (
    <div className="max-w-[820px] space-y-3">
      {/* ── 활성 프로필 편집 ── */}
      <div className="space-y-3">
        {/* 아키타입 — 소개 빠른 채우기.
            [2026-09-11] 라벨대로 '소개'만 채운다 — 종전엔 name·gender까지 덮어써서
            "회귀자"를 누르면 내 이름이 회귀자가 됐다(캐릭터 호칭이 흔들린 원인 하나). */}
        <div className={BOX}>
          <label className="mb-2.5 flex items-center gap-1.5 text-lc-chip text-lc-tx0">
            <Sparkles size={14} className="text-lc-accent" aria-hidden="true" /> 아키타입으로 소개 채우기 (선택)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {PERSONA_ARCHETYPES.map((a) => (
              <Chip key={a.key}
                onClick={() => { uiClick(0.2); setDraft((p) => ({ ...p, personaText: a.personaText })); }}
                className="font-semibold">
                {a.name}
              </Chip>
            ))}
          </div>
        </div>

        <div className={BOX}>
        <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[1fr_auto_auto]">
          <div className="col-span-2 sm:col-span-1">
            <label className={FIELD_LABEL}>이름</label>
            <input value={draft.name} maxLength={30}
              onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
              className={`${INPUT} w-full border-lc-line-strong`} />
          </div>
          <div>
            <label className={`${FIELD_LABEL} ${focusAge ? "!text-lc-warn" : ""}`}>나이</label>
            <input type="number" min={1} max={120} value={draft.age} placeholder="미설정"
              onChange={(e) => setDraft((p) => ({ ...p, age: e.target.value }))}
              className={`${INPUT} w-full tabular-nums sm:w-[96px] ${
                focusAge ? "border-lc-warn/70" : "border-lc-line-strong"
              }`} />
          </div>
          <div>
            <label className={FIELD_LABEL}>성별</label>
            <div className="flex gap-1">
              {[["MALE", "남성"], ["FEMALE", "여성"]].map(([v, l]) => (
                <button key={v} onClick={() => setDraft((p) => ({ ...p, gender: v }))}
                  className={`min-h-lc-tap flex-1 rounded-lc-1 border px-3.5 text-lc-ui font-bold transition-colors duration-150 sm:flex-none ${FOCUS_RING} ${
                    draft.gender === v
                      ? "border-transparent bg-lc-accent text-lc-accent-ink"
                      : "border-lc-line bg-transparent text-lc-tx1 hover:bg-lc-surface2 hover:text-lc-tx0"
                  }`}>{l}</button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4">
          <label className={`${FIELD_LABEL} flex items-baseline justify-between`}>
            <span>소개</span>
            <span className={`font-semibold tabular-nums ${draft.personaText.length >= PERSONA_TEXT_MAX ? "text-lc-warn" : "text-lc-tx2"}`}>
              {draft.personaText.length.toLocaleString()} / {PERSONA_TEXT_MAX.toLocaleString()}
            </span>
          </label>
          <textarea value={draft.personaText} rows={5} maxLength={PERSONA_TEXT_MAX}
            onChange={(e) => setDraft((p) => ({ ...p, personaText: e.target.value }))}
            placeholder="이 세계에서 당신은 어떤 사람인가요? 자유롭게 적어보세요."
            className={`${INPUT} w-full resize-none border-lc-line-strong leading-relaxed`} />
        </div>
        </div>

        {/* 렌즈 배분 */}
        <div className={BOX}>
          <label className="mb-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-lc-chip text-lc-tx0">
            인식 렌즈 <span className="text-lc-meta font-semibold text-lc-tx2">— 캐릭터가 나를 어떻게 인식하는가</span>
            <span className={`ml-auto text-lc-meta font-bold tabular-nums ${overBudget ? "text-lc-danger" : "text-lc-tx1"}`}>
              배분 {totalPoints} / {LENS_TOTAL_MAX}
            </span>
          </label>
          <div className="grid gap-2">
            {LENS_FIELDS.map(([key, label, hint]) => {
              // 막대는 입력값을 비추는 그림일 뿐 — 값은 여전히 오른쪽 입력 칸이 정한다
              const pct = Math.max(0, Math.min(100, ((Number(draft[key]) || 0) / LENS_AXIS_MAX) * 100));
              return (
                <div key={key} className="grid grid-cols-[76px_1fr_64px] items-center gap-2.5 sm:grid-cols-[176px_1fr_72px] sm:gap-3">
                  <div className="flex min-w-0 flex-col sm:flex-row sm:items-baseline sm:gap-2.5">
                    <div className="text-lc-chip text-lc-tx0">{label}</div>
                    <div className="truncate text-lc-meta text-lc-tx2">{hint}</div>
                  </div>
                  <span className="h-1.5 overflow-hidden rounded-full bg-lc-ink/60" aria-hidden="true">
                    <span
                      className="block h-full rounded-full bg-lc-accent transition-[width] motion-reduce:transition-none"
                      style={{ width: `${pct}%`, transitionDuration: "var(--lc-dur-quick)", transitionTimingFunction: "var(--lc-ease-out)" }}
                    />
                  </span>
                  <input type="number" min={0} max={LENS_AXIS_MAX} value={draft[key]}
                    onChange={(e) => setDraft((p) => ({ ...p, [key]: e.target.value }))}
                    className={`${INPUT} w-full border-lc-line-strong px-1 text-center font-bold tabular-nums`} />
                </div>
              );
            })}
          </div>
          <p className="mt-3 break-keep text-lc-meta text-lc-tx2">
            축당 0~{LENS_AXIS_MAX} · 낮음도 페널티가 아니라 다른 재미예요 (예: 카리스마 낮음 = 놀림받는 인기 포지션)
          </p>

        <Button variant="primary" block className="mt-4"
          disabled={busy || !draft.name.trim() || overBudget}
          onClick={handleSaveProfile}>
          {busy ? "저장 중…" : "프로필 저장"}
        </Button>
        </div>
      </div>

      {/* ── 저장 카드 (세이브 슬롯) ── */}
      <div className={BOX}>
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <span className="text-lc-chip text-lc-tx0">저장 카드</span>
          <span className="text-lc-meta font-semibold tabular-nums text-lc-tx2">슬롯 {cards.length} / {slotLimit}</span>
        </div>
        <div className="space-y-2">
          {cards.map((c) => (
            <div key={c.personaId}
              className="flex items-center gap-2 rounded-lc-2 border border-lc-line bg-lc-ink/30 py-2 pl-3.5 pr-1.5 sm:gap-3 sm:pl-4">
              <div className="min-w-0 flex-1">
                <div className="truncate text-lc-ui font-bold text-lc-tx0">{c.name}</div>
                <div className="mt-0.5 truncate text-lc-meta text-lc-tx2">
                  {c.gender === "FEMALE" ? "여성" : "남성"}
                  {c.age ? ` · ${c.age}세` : ""} · 렌즈 {LENS_FIELDS.reduce((s, [k]) => s + (Number(c[k]) || 0), 0)}p
                  {c.personaText ? ` · “${c.personaText}”` : ""}
                </div>
              </div>
              <Button variant="secondary" icon={FolderDown} className="shrink-0 !px-3 text-lc-chip"
                disabled={busy} onClick={() => { uiClick(0.2); handleLoadCard(c.personaId); }}>
                불러오기
              </Button>
              <button disabled={busy} onClick={() => { uiClick(0.2); handleDelete(c.personaId); }}
                className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-lc-tx1 transition-colors duration-150 hover:bg-lc-danger/10 hover:text-lc-danger disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING}`}>
                <Trash2 size={17} aria-hidden="true" />
              </button>
            </div>
          ))}
          <Button variant="secondary" block icon={Save} className="border-dashed !bg-transparent text-lc-tx1 hover:text-lc-tx0 hover:!bg-lc-surface2"
            disabled={busy} onClick={() => { uiClick(0.2); handleSaveCard(); }}>
            현재 프로필을 카드로 저장
            <span className="text-lc-meta font-normal text-lc-tx2">({Math.max(0, slotLimit - cards.length)}칸 남음)</span>
          </Button>
        </div>
        <p className="mt-3 break-keep text-lc-meta text-lc-tx2">
          프로필은 새로 시작하는 이야기부터 적용돼요 — 이미 진행 중인 이야기는 시작 시점 모습 그대로예요.
        </p>
      </div>
    </div>
  );

  // ═══════════ 인탭 모드 (보관함 '페르소나' 세그먼트) ═══════════
  if (embedded) {
    return (
      <div>
        {error && (
          <div className="mb-3 max-w-[820px] rounded-lc-1 border border-lc-danger/40 bg-lc-danger/10 px-4 py-3 text-lc-ui text-lc-danger">
            {error}
          </div>
        )}
        {notice && (
          <div className="mb-3 max-w-[820px] rounded-lc-1 border border-lc-teal/40 bg-lc-teal/10 px-4 py-3 text-lc-ui text-lc-teal">
            {notice}
          </div>
        )}
        {body}
      </div>
    );
  }

  // ═══════════ 모달 모드 ('시작 전 프로필 편집'·시크릿 나이 수정 등) ═══════════
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={TRANSITION.quick}
          className="fixed inset-0 z-[110] flex items-center justify-center bg-lc-veil p-4 backdrop-blur-lc"
          onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
          <motion.div
            initial={{ scale: 0.96, y: 12 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96, y: 12 }}
            transition={SPRING.sheet}
            className="custom-scrollbar max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-lc-3 border border-lc-line bg-gradient-to-b from-lc-sheet-top to-lc-sheet-bottom p-4 shadow-lc-modal sm:p-5"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-lc-title text-lc-tx0">
                <UserRound size={19} className="text-lc-accent" aria-hidden="true" /> 내 프로필
              </h2>
              <button onClick={() => { sfx.click(0.2); onClose(); }}
                      className={`-mr-1.5 grid h-11 w-11 place-items-center rounded-full text-lc-tx1 transition-colors duration-150 hover:bg-white/5 hover:text-lc-tx0 ${FOCUS_RING}`}>
                <X size={19} />
              </button>
            </div>

            {error && <div className="mb-3 rounded-lc-1 border border-lc-danger/40 bg-lc-danger/10 px-4 py-3 text-lc-ui text-lc-danger">{error}</div>}
            {notice && <div className="mb-3 rounded-lc-1 border border-lc-teal/40 bg-lc-teal/10 px-4 py-3 text-lc-ui text-lc-teal">{notice}</div>}

            {body}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
