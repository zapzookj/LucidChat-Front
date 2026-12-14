import { useState } from "react";
import { Mail, Sparkles, Users, ArrowUpRight } from "lucide-react";
import { assetUrl } from "../../utils/assetUrl";
import { ModeBadge, fallbackGrad } from "../../pages/lobby/lobbyUi";
import { COPY } from "./helperConfig";

// [로비 개편 R3] 새 로비 말씨 — lc-* 토큰만, 주 버튼은 강조색 단색 하나 (정본: aichat docs/71_assets/lobby_redesign_mockup_r3.html)

/**
 * 도우미 응답 블록 렌더러 (aichat docs/69 §3-3 응답 계약 · 목업 69_assets/helper_mockup.html).
 *
 * 카드·버튼의 데이터(이름·태그라인·썸네일·버튼 문구)는 전부 서버가 DB·고정 문구로 채운 값이다 —
 * 여기서는 그대로 그리기만 한다(문구를 바꾸거나 지어내지 않는다).
 *
 * onAction(action) — 셸 배선은 HelperRoot가 한다. action.kind:
 *   START_CHAT{characterId,name} · OPEN_PROFILE{characterId,name} · OPEN_STORY_CREATE{worldId}
 *   CONTINUE_STORY{roomId} · OPEN_TAB{tab} · OPEN_STORE{tab} · OPEN_SUPPORT{tab,draft?,category?}
 */

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent";
const BTN1 = `inline-flex items-center justify-center gap-1.5 rounded-lc-1 border border-transparent bg-lc-accent px-3.5 text-lc-chip text-lc-accent-ink transition-colors duration-150 hover:bg-white disabled:opacity-60 ${FOCUS}`;
const BTN2 = `inline-flex items-center justify-center gap-1.5 rounded-lc-1 border border-lc-line-strong bg-lc-surface/70 px-3.5 text-lc-chip text-lc-tx0 transition-colors duration-150 hover:bg-lc-surface2 ${FOCUS}`;
const CHIP = "inline-flex items-center rounded-full border border-lc-line px-2 py-0.5 text-[12px] leading-[1.35] text-lc-tx1";
const CHIP_REPLY = `inline-flex min-h-lc-tap flex-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-lc-chip transition-colors duration-150 disabled:opacity-50 ${FOCUS}`;
const CHIP_REPLY_FEATURED = `${CHIP_REPLY} border-transparent bg-lc-accent text-lc-accent-ink enabled:hover:bg-white`;
const CHIP_REPLY_IDLE = `${CHIP_REPLY} border-lc-line-strong bg-lc-surface/70 text-lc-tx0 enabled:hover:bg-lc-surface2`;
const SOURCE_TAG = "absolute left-2 top-2 max-w-[calc(100%-16px)] truncate rounded-full border border-lc-line bg-lc-ink/60 px-2 py-0.5 text-[12px] font-semibold text-lc-tx0 backdrop-blur-sm";

// ── 가벼운 마크다운: **굵게** · "- " 글머리. innerHTML 없이 노드로 만든다. ──
function inline(text, keyBase) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) => (p.startsWith("**") && p.endsWith("**") && p.length > 4
    ? <strong key={`${keyBase}-${i}`} className="font-bold text-lc-tx0">{p.slice(2, -2)}</strong>
    : <span key={`${keyBase}-${i}`}>{p}</span>));
}

export function RichText({ text, className = "" }) {
  const lines = (text || "").replace(/^\n+/, "").split("\n");
  const out = [];
  let bullets = null;
  lines.forEach((line, i) => {
    const m = /^\s*[-•]\s+(.*)$/.exec(line);
    if (m) {
      if (!bullets) { bullets = []; out.push({ type: "ul", items: bullets, key: `ul${i}` }); }
      bullets.push({ text: m[1], key: `li${i}` });
      return;
    }
    bullets = null;
    out.push({ type: "p", text: line, key: `p${i}` });
  });
  return (
    <div className={className}>
      {out.map((n) => (n.type === "ul"
        ? (
          <ul key={n.key} className="my-1 space-y-0.5 pl-1">
            {n.items.map((it) => (
              <li key={it.key} className="flex gap-1.5"><span aria-hidden="true" className="text-lc-accent">·</span><span>{inline(it.text, it.key)}</span></li>
            ))}
          </ul>
        )
        : n.text.trim() === ""
          ? <div key={n.key} className="h-2" aria-hidden="true" />
          : <p key={n.key}>{inline(n.text, n.key)}</p>))}
    </div>
  );
}

function Thumb({ src, name, className = "" }) {
  const [broken, setBroken] = useState(null);
  const url = assetUrl(src);
  const show = Boolean(url) && broken !== url;
  return (
    <span className={`relative flex items-center justify-center overflow-hidden ${fallbackGrad(name || "")} ${className}`}>
      <span className="text-[34px] font-light text-white/40" aria-hidden="true">{name?.[0] ?? ""}</span>
      {show && (
        <img
          src={url} alt="" className="absolute inset-0 h-full w-full object-cover object-top"
          loading="lazy" decoding="async" draggable={false} onError={() => setBroken(url)}
        />
      )}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-lc-ink/60 to-transparent" />
    </span>
  );
}

const sourceLabel = (it) => (it.source === "UGC" ? `창작 · ${it.creatorNickname || "크리에이터"}` : "루시드 오리지널");
const hashTag = (t) => (String(t).startsWith("#") ? t : `#${t}`);

// 추천 카드 레일 — 패널 좌우 여백까지 번지게(-mx) 가로 스와이프
const RAIL = "-mx-3.5 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-3.5 pb-1.5 pt-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

export function CharacterCardsBlock({ items = [], onAction }) {
  if (items.length === 0) return null;
  return (
    <ul className={RAIL} aria-label="추천 캐릭터">
      {items.map((c) => (
        <li key={c.characterId} className="flex w-[172px] flex-none snap-start flex-col overflow-hidden rounded-lc-2 border border-lc-line bg-lc-surface">
          <span className="relative block">
            <Thumb src={c.thumbnailUrl} name={c.name} className="aspect-[3/2.7] w-full" />
            <span className={SOURCE_TAG}>{sourceLabel(c)}</span>
          </span>
          <span className="flex flex-1 flex-col px-3 pb-3 pt-2.5">
            <span className="truncate text-lc-name tracking-tight text-lc-tx0">{c.name}</span>
            {c.tagline && <span className="mt-0.5 line-clamp-2 min-h-[38px] text-lc-meta text-lc-tx1">{c.tagline}</span>}
            {c.reason && <span className="mt-1.5 text-lc-meta text-lc-teal">“{c.reason}”</span>}
            <span className="mt-2 flex flex-wrap gap-1">
              <ModeBadge mode={c.mode === "STORY" ? "STORY" : "SANDBOX"} />
              {(c.moodTags || []).slice(0, 3).map((t) => <span key={t} className={CHIP}>{hashTag(t)}</span>)}
            </span>
            <span className="mt-auto grid grid-cols-[1fr_auto] gap-1.5 pt-2.5">
              <button type="button" className={`${BTN1} min-h-lc-tap`} onClick={() => onAction({ kind: "START_CHAT", characterId: c.characterId, name: c.name, from: "card" })}>
                대화 시작
              </button>
              <button type="button" className={`${BTN2} min-h-lc-tap px-3`} onClick={() => onAction({ kind: "OPEN_PROFILE", characterId: c.characterId, name: c.name, from: "card" })} aria-label={`${c.name} 프로필`}>
                프로필
              </button>
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function WorldCardsBlock({ items = [], onAction }) {
  if (items.length === 0) return null;
  return (
    <ul className={RAIL} aria-label="추천 세계관">
      {items.map((w) => {
        const moods = Array.isArray(w.moodKeywords)
          ? w.moodKeywords
          : typeof w.moodKeywords === "string" ? w.moodKeywords.split(",").map((s) => s.trim()).filter(Boolean) : [];
        const resume = Boolean(w.hasExistingRoom && w.existingRoomId);
        return (
          <li key={w.worldId} className="flex w-[228px] flex-none snap-start flex-col overflow-hidden rounded-lc-2 border border-lc-line bg-lc-surface">
            <span className="relative block">
              <Thumb src={w.thumbnailUrl} name={w.name} className="aspect-[16/9] w-full" />
              <span className={SOURCE_TAG}>{w.source === "UGC" ? "창작 세계" : "루시드 오리지널"}</span>
            </span>
            <span className="flex flex-1 flex-col px-3 pb-3 pt-2.5">
              <span className="truncate text-lc-name tracking-tight text-lc-tx0">{w.name}</span>
              {w.tagline && <span className="mt-0.5 line-clamp-2 text-lc-meta text-lc-tx1">{w.tagline}</span>}
              {w.reason && <span className="mt-1.5 text-lc-meta text-lc-teal">“{w.reason}”</span>}
              <span className="mt-2 flex flex-wrap gap-1">
                <ModeBadge mode="STORY" />
                {typeof w.heroineCount === "number" && <span className={CHIP}><Users size={11} className="mr-1" aria-hidden="true" />캐릭터 {w.heroineCount}명</span>}
                {moods.slice(0, 2).map((t) => <span key={t} className={CHIP}>{hashTag(t)}</span>)}
              </span>
              {resume && <span className="mt-2 text-lc-meta text-lc-teal">진행 중인 이야기가 있어요</span>}
              <span className="mt-auto flex flex-wrap gap-1.5 pt-2.5">
                {resume ? (
                  <>
                    <button type="button" className={`${BTN1} min-h-lc-tap flex-1`} onClick={() => onAction({ kind: "CONTINUE_STORY", roomId: w.existingRoomId, from: "world" })}>
                      이야기 이어하기
                    </button>
                    <button type="button" className={`${BTN2} min-h-lc-tap px-3`} onClick={() => onAction({ kind: "OPEN_STORY_CREATE", worldId: w.worldId, from: "world" })}>
                      새로 시작
                    </button>
                  </>
                ) : (
                  <button type="button" className={`${BTN1} min-h-lc-tap flex-1`} onClick={() => onAction({ kind: "OPEN_STORY_CREATE", worldId: w.worldId, from: "world" })}>
                    이야기 시작하기<ArrowUpRight size={14} aria-hidden="true" />
                  </button>
                )}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** 정본 안내 인용 — status==="DRAFT"여도 유저에게 표시하지 않는다(내부 검수 상태). */
export function GuideQuoteBlock({ block }) {
  const rows = Array.isArray(block.rows) ? block.rows : [];
  return (
    <figure className="max-w-[92%] self-start rounded-lc-1 border border-lc-teal/30 bg-lc-teal/[0.06] px-3.5 py-3 text-lc-ui leading-relaxed text-lc-tx1">
      <figcaption className="mb-1 text-lc-meta font-bold tracking-[.02em] text-lc-teal">공식 이용 안내{block.title ? ` · ${block.title}` : ""}</figcaption>
      {block.body && <RichText text={block.body} className="text-lc-tx0" />}
      {rows.length > 0 && (
        <table className="mt-1.5 w-full border-collapse">
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-lc-line">
                <th scope="row" className="py-1 pr-3 text-left font-normal">{r[0]}</th>
                <td className="py-1 text-right font-bold text-lc-tx0">{r[1]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {block.source && <p className="mt-1.5 text-lc-meta text-lc-tx2">출처: {block.source}</p>}
    </figure>
  );
}

export function ActionsBlock({ items = [], onAction }) {
  if (items.length === 0) return null;
  return (
    <div className="flex max-w-[92%] flex-wrap gap-1.5 self-start">
      {items.map((a, i) => (
        <button
          key={`${a.kind}-${i}`}
          type="button"
          className={`${i === 0 ? BTN1 : BTN2} min-h-lc-tap`}
          onClick={() => onAction({ ...a, from: "actions" })}
        >
          {a.label}
        </button>
      ))}
    </div>
  );
}

export function SupportHandoffBlock({ block, onAction }) {
  return (
    <div className="self-stretch rounded-lc-2 border border-lc-line-strong bg-lc-surface/70 px-3.5 py-3">
      <p className="flex items-center gap-2 text-lc-ui font-bold text-lc-tx0">
        <span className="grid h-7 w-7 flex-none place-items-center rounded-lg bg-lc-accent/15 text-lc-accent"><Mail size={14} aria-hidden="true" /></span>
        {COPY.handoffTitle}
      </p>
      <p className="mt-1.5 text-lc-meta leading-relaxed text-lc-tx1">{COPY.handoffBody}</p>
      {block.draft && (
        <p className="mt-2 rounded-lc-1 border border-lc-line bg-lc-ink/50 px-3 py-2 text-lc-meta text-lc-tx0">
          <span className="text-lc-tx2">문의 초안 · </span>{block.draft}
        </p>
      )}
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <button type="button" className={`${BTN1} min-h-lc-tap`} onClick={() => onAction({ kind: "OPEN_SUPPORT", tab: "inquiry", draft: block.draft, category: block.category, from: "handoff" })}>
          문의 남기기
        </button>
        <button type="button" className={`${BTN2} min-h-lc-tap`} onClick={() => onAction({ kind: "OPEN_SUPPORT", tab: "qna", from: "handoff" })}>
          자주 묻는 질문 보기
        </button>
      </div>
    </div>
  );
}

/** 빠른 답 칩 바(입력창 위). items: [{text, intent, featured?}] */
export function QuickReplyBar({ items = [], onPick, disabled }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-none gap-1.5 overflow-x-auto px-3.5 pb-2 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="빠른 질문">
      {items.map((it) => {
        const featured = it.featured || it.intent === "ADULT_REDIRECT";
        return (
          <button
            key={it.text}
            type="button"
            disabled={disabled}
            onClick={() => onPick(it)}
            className={featured ? CHIP_REPLY_FEATURED : CHIP_REPLY_IDLE}
          >
            {featured && <Sparkles size={13} aria-hidden="true" />}
            {it.text}
          </button>
        );
      })}
    </div>
  );
}

/** 블록 디스패처 — quick_replies는 여기서 그리지 않는다(입력창 위 바가 최신 메시지 것만 그린다). */
export function HelperBlock({ block, onAction }) {
  switch (block?.type) {
    case "character_cards": return <CharacterCardsBlock items={block.items} onAction={onAction} />;
    case "world_cards": return <WorldCardsBlock items={block.items} onAction={onAction} />;
    case "guide_quote": return <GuideQuoteBlock block={block} />;
    case "actions": return <ActionsBlock items={block.items} onAction={onAction} />;
    case "support_handoff": return <SupportHandoffBlock block={block} onAction={onAction} />;
    default: return null;
  }
}
