import { useState } from "react";
import { Mail, Sparkles, Users, ArrowUpRight } from "lucide-react";
import { assetUrl } from "../../utils/assetUrl";
import { ModeBadge, fallbackGrad } from "../../pages/lobby/lobbyUi";
import { COPY } from "./helperConfig";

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

const BTN1 = "inline-flex items-center justify-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold text-[#252237] transition-transform duration-150 hover:-translate-y-px disabled:opacity-60";
const BTN1_BG = { background: "linear-gradient(115deg,#d8c9fb,#b9d9e9)", boxShadow: "inset 0 1px 0 #fff7, 0 5px 18px #100c2422" };
const BTN2 = "inline-flex items-center justify-center gap-1.5 rounded-full border border-white/[0.16] bg-white/[0.04] px-3.5 text-[13px] font-medium text-lobby-tx0 transition-colors hover:border-white/30 hover:bg-white/[0.08]";
const CHIP = "inline-flex items-center rounded-full border border-white/[0.09] px-[7px] py-[1.5px] text-[11px] text-lobby-tx1";

// ── 가벼운 마크다운: **굵게** · "- " 글머리. innerHTML 없이 노드로 만든다. ──
function inline(text, keyBase) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) => (p.startsWith("**") && p.endsWith("**") && p.length > 4
    ? <strong key={`${keyBase}-${i}`} className="font-semibold text-lobby-tx0">{p.slice(2, -2)}</strong>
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
              <li key={it.key} className="flex gap-1.5"><span aria-hidden="true" className="text-lobby-accent">·</span><span>{inline(it.text, it.key)}</span></li>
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
      <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#141827]/60 to-transparent" />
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
        <li key={c.characterId} className="flex w-[172px] flex-none snap-start flex-col overflow-hidden rounded-[18px] border border-white/[0.12] bg-lobby-bg">
          <span className="relative block">
            <Thumb src={c.thumbnailUrl} name={c.name} className="aspect-[3/2.7] w-full" />
            <span className="absolute left-2 top-2 max-w-[calc(100%-16px)] truncate rounded-full bg-[#253047]/70 px-[7px] py-0.5 text-[10px] text-lobby-tx0 backdrop-blur-md">{sourceLabel(c)}</span>
          </span>
          <span className="flex flex-1 flex-col px-[11px] pb-[11px] pt-2.5">
            <span className="truncate text-[15px] font-semibold tracking-tight text-lobby-tx0">{c.name}</span>
            {c.tagline && <span className="mt-0.5 line-clamp-2 min-h-[36px] text-[12.5px] leading-[1.45] text-lobby-tx1">{c.tagline}</span>}
            {c.reason && <span className="mt-1.5 text-xs leading-[1.4] text-lobby-teal">“{c.reason}”</span>}
            <span className="mt-[7px] flex flex-wrap gap-1">
              <ModeBadge mode={c.mode === "STORY" ? "STORY" : "SANDBOX"} />
              {(c.moodTags || []).slice(0, 3).map((t) => <span key={t} className={CHIP}>{hashTag(t)}</span>)}
            </span>
            <span className="mt-auto grid grid-cols-[1fr_auto] gap-1.5 pt-2.5">
              <button type="button" className={`${BTN1} min-h-9`} style={BTN1_BG} onClick={() => onAction({ kind: "START_CHAT", characterId: c.characterId, name: c.name, from: "card" })}>
                대화 시작
              </button>
              <button type="button" className={`${BTN2} min-h-9 px-2.5 text-[12.5px]`} onClick={() => onAction({ kind: "OPEN_PROFILE", characterId: c.characterId, name: c.name, from: "card" })} aria-label={`${c.name} 프로필`}>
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
          <li key={w.worldId} className="flex w-[228px] flex-none snap-start flex-col overflow-hidden rounded-[18px] border border-white/[0.12] bg-lobby-bg">
            <span className="relative block">
              <Thumb src={w.thumbnailUrl} name={w.name} className="aspect-[16/9] w-full" />
              <span className="absolute left-2 top-2 rounded-full bg-[#253047]/70 px-[7px] py-0.5 text-[10px] text-lobby-tx0 backdrop-blur-md">{w.source === "UGC" ? "창작 세계" : "루시드 오리지널"}</span>
            </span>
            <span className="flex flex-1 flex-col px-[11px] pb-[11px] pt-2.5">
              <span className="truncate text-[15px] font-semibold tracking-tight text-lobby-tx0">{w.name}</span>
              {w.tagline && <span className="mt-0.5 line-clamp-2 text-[12.5px] leading-[1.45] text-lobby-tx1">{w.tagline}</span>}
              {w.reason && <span className="mt-1.5 text-xs leading-[1.4] text-lobby-teal">“{w.reason}”</span>}
              <span className="mt-[7px] flex flex-wrap gap-1">
                <ModeBadge mode="STORY" />
                {typeof w.heroineCount === "number" && <span className={CHIP}><Users size={10} className="mr-1" aria-hidden="true" />캐릭터 {w.heroineCount}명</span>}
                {moods.slice(0, 2).map((t) => <span key={t} className={CHIP}>{hashTag(t)}</span>)}
              </span>
              {resume && <span className="mt-2 text-[12.5px] text-lobby-teal">진행 중인 이야기가 있어요</span>}
              <span className="mt-auto flex flex-wrap gap-1.5 pt-2.5">
                {resume ? (
                  <>
                    <button type="button" className={`${BTN1} min-h-9 flex-1`} style={BTN1_BG} onClick={() => onAction({ kind: "CONTINUE_STORY", roomId: w.existingRoomId, from: "world" })}>
                      이야기 이어하기
                    </button>
                    <button type="button" className={`${BTN2} min-h-9 px-2.5 text-[12.5px]`} onClick={() => onAction({ kind: "OPEN_STORY_CREATE", worldId: w.worldId, from: "world" })}>
                      새로 시작
                    </button>
                  </>
                ) : (
                  <button type="button" className={`${BTN1} min-h-9 flex-1`} style={BTN1_BG} onClick={() => onAction({ kind: "OPEN_STORY_CREATE", worldId: w.worldId, from: "world" })}>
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
    <figure className="max-w-[92%] self-start rounded-[14px] border border-[#9cced4]/30 bg-[#9cced4]/[0.06] px-3 py-2.5 text-[13px] leading-relaxed text-lobby-tx1">
      <figcaption className="mb-1 text-[11.5px] font-bold tracking-[.04em] text-lobby-teal">공식 이용 안내{block.title ? ` · ${block.title}` : ""}</figcaption>
      {block.body && <RichText text={block.body} className="text-lobby-tx0" />}
      {rows.length > 0 && (
        <table className="mt-1 w-full border-collapse">
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-white/[0.06]">
                <th scope="row" className="py-[3px] pr-3 text-left font-normal">{r[0]}</th>
                <td className="py-[3px] text-right font-semibold text-lobby-tx0">{r[1]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {block.source && <p className="mt-1.5 text-[11.5px] text-lobby-tx2">출처: {block.source}</p>}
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
          className={`${i === 0 ? BTN1 : BTN2} min-h-9`}
          style={i === 0 ? BTN1_BG : undefined}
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
    <div className="self-stretch rounded-2xl border border-amber-400/35 bg-amber-400/[0.06] px-[13px] py-3">
      <p className="flex items-center gap-2 text-[13.5px] font-semibold text-lobby-tx0">
        <span className="flex h-[26px] w-[26px] items-center justify-center rounded-lg bg-amber-400/[0.16] text-amber-300"><Mail size={14} aria-hidden="true" /></span>
        {COPY.handoffTitle}
      </p>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-lobby-tx1">{COPY.handoffBody}</p>
      {block.draft && (
        <p className="mt-2 rounded-[10px] border border-white/[0.09] bg-lobby-bg/60 px-2.5 py-2 text-[12.5px] text-lobby-tx0">
          <span className="text-lobby-tx2">문의 초안 · </span>{block.draft}
        </p>
      )}
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <button type="button" className={`${BTN1} min-h-9`} style={BTN1_BG} onClick={() => onAction({ kind: "OPEN_SUPPORT", tab: "inquiry", draft: block.draft, category: block.category, from: "handoff" })}>
          문의 남기기
        </button>
        <button type="button" className={`${BTN2} min-h-9`} onClick={() => onAction({ kind: "OPEN_SUPPORT", tab: "qna", from: "handoff" })}>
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
      {items.map((it) => (
        <button
          key={it.text}
          type="button"
          disabled={disabled}
          onClick={() => onPick(it)}
          className="inline-flex min-h-9 flex-none items-center gap-1 whitespace-nowrap rounded-full border border-lobby-accent/30 bg-lobby-accent/[0.08] px-3 text-[12.5px] text-lobby-tx0 transition-colors hover:bg-lobby-accent/[0.16] disabled:opacity-50"
        >
          {(it.featured || it.intent === "ADULT_REDIRECT") && <Sparkles size={12} className="text-lobby-accent" aria-hidden="true" />}
          {it.text}
        </button>
      ))}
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
