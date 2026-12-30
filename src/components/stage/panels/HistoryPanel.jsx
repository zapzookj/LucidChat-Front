import { FONT } from "../../../design/tokens";
import { Fragment, useState } from "react";
import { Clapperboard, Flag, Play, Sparkles, ThumbsDown, ThumbsUp, Trash2, Zap } from "lucide-react";
import { Button, IconButton, Overlay } from "../ui";
import { DOWN_COLOR, statMeta } from "../dialogue/statMeta";
import { flattenStatDeltas } from "../../../utils/statDeltas";

/**
 * [채팅 무대 5단계] 지난 대화 — 운영 "지난 대화 기록" 옆 패널의 무대판.
 *
 * 정본: aichat docs/70 (M-12), 목업 chat_stage_mockup_r2.html histPanel
 * 하는 일은 운영과 같다: 위로 올리면 더 불러오기 · 말풍선을 누르면 그 장면 다시 보기 ·
 * 씬 일러 표시를 누르면 무대에서 그 그림 보기 · 속마음 엿보기 · 마지막 말에만 좋아요/싫어요/신고/삭제.
 *
 * 달라진 것
 *  - 평가 · 삭제 버튼이 마우스를 올려야만 보이던 것을 항상 보이게(터치 화면에서는 못 찾았다). 44px.
 *  - "이 장면 다시 보기"가 툴팁뿐이던 것을 말풍선 이름 줄의 글자("다시 보기")로.
 *  - 내 말풍선의 진한 분홍 채움 → 무대 강조색 테두리. 지문은 기울인 작은 글씨 한 가지로.
 *
 * 관계 변화 칩(턴마다 호감도 +4 …)과 장소 · 시간 머리말은 서버가 기록에 실어 주지 않아 넣지 않았다 [확인필요 — docs/70 M-4 서버 작업].
 *
 * messages 한 건: { role: USER | ASSISTANT | SYSTEM | NPC, cleanContent, speaker, logId, rating,
 *                   hasInnerThought, thoughtUnlocked, innerThought }
 */
const SERIF = { fontFamily: FONT.serif };

/** `*지문*`과 대사를 나눠 그린다 — 운영 말풍선과 같은 규칙. */
function Rich({ text }) {
  return String(text || "")
    .split("\n")
    .map((line, li) => {
      const t = line.trim();
      if (t.startsWith("*") && t.endsWith("*") && t.length > 2 && !t.slice(1, -1).includes("*")) {
        return <em key={li} className="block mb-1 text-st-meta italic text-stage-tx1">{t.slice(1, -1)}</em>;
      }
      const segs = line.split(/(\*[^*]+\*)/g).filter(Boolean);
      if (segs.length === 0) return <span key={li} className="block">&nbsp;</span>;
      return (
        <span key={li} className="block">
          {segs.map((seg, si) =>
            seg.startsWith("*") && seg.endsWith("*") && seg.length > 2 ? (
              <em key={si} className="text-st-meta italic text-stage-tx1">{seg.slice(1, -1)}</em>
            ) : (
              <span key={si}>{seg}</span>
            ),
          )}
        </span>
      );
    });
}

function SceneMarker({ scene, onJump }) {
  if (!scene?.imageUrl) return null;
  return (
    <button
      type="button"
      onClick={onJump}
      className="mx-auto flex items-center gap-3 rounded-st-2 border border-stage-line bg-white/[0.04] p-1.5 pr-4 text-left transition-colors hover:bg-white/[0.08] focus-visible:outline focus-visible:outline-2 focus-visible:outline-stage-accent"
    >
      <img src={scene.imageUrl} alt="" loading="lazy" draggable={false} className="w-20 h-12 object-cover rounded-st-1 border border-stage-line" />
      <span>
        <b className="flex items-center gap-1.5 text-st-chip text-stage-tx0">
          <Clapperboard size={14} aria-hidden="true" className="text-stage-teal" />이 장면의 그림
        </b>
        <small className="block text-st-meta text-stage-tx1">눌러서 무대에서 다시 보기</small>
      </span>
    </button>
  );
}

export default function HistoryPanel({
  open,
  onClose,
  messages = [],
  characterName = "캐릭터",
  accent = "#d2c3fa",
  accentOf, // (msg) => 색. 스토리처럼 말하는 인물이 여럿일 때 말풍선마다 색을 가른다
  loadingMore = false,
  hasMore = false,
  onScroll,
  endRef,
  sceneMarkers, // Map<메시지 순번, 씬[]>
  onJumpScene, // (turnIndex)
  onReplay, // (메시지 순번)
  onUnlockThought, // (msg) => Promise
  thoughtCost = 1,
  onRate, // (logId, "LIKE" | "DISLIKE")
  onReport, // (msg)
  onDelete, // (logId, role)
  ending, // { title, onReplay } — 엔딩을 본 방에서만
  onClearAll,
  forceMode,
}) {
  const [unlocking, setUnlocking] = useState(null);

  let lastUser = -1;
  let lastAsst = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === "USER" && lastUser === -1) lastUser = i;
    if (messages[i].role === "ASSISTANT" && lastAsst === -1) lastAsst = i;
    if (lastUser >= 0 && lastAsst >= 0) break;
  }

  const seen = new Map();
  const unlock = async (msg) => {
    if (unlocking) return;
    setUnlocking(msg.logId);
    try {
      await onUnlockThought?.(msg);
    } finally {
      setUnlocking(null);
    }
  };

  // 말풍선마다 한 줄씩 차지하지 않게 이름 줄 오른쪽에 작게 둔다.
  const replayHint = !onReplay ? null : (
    <span className="ml-auto pl-3 inline-flex items-center gap-1 whitespace-nowrap text-st-meta text-stage-tx2">
      <Play size={11} aria-hidden="true" />다시 보기
    </span>
  );
  // 다시 보기가 없는 화면(이야기)에서는 누를 수 없는 말풍선이 된다.
  const Bubble = onReplay ? "button" : "div";
  const hover = (c) => (onReplay ? c : "");
  const replayProps = (idx) => (onReplay ? { type: "button", onClick: () => onReplay(idx) } : {});
  const bubbleBase =
    "block max-w-[86%] text-left rounded-st-2 border px-3.5 py-2.5 text-st-ui leading-relaxed transition-colors " +
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-stage-accent";

  const footer =
    ending || onClearAll ? (
      <div className="space-y-2">
        {ending ? (
          <Button block icon={Clapperboard} onClick={ending.onReplay}>
            엔딩 다시 보기{ending.title ? ` · ${ending.title}` : ""}
          </Button>
        ) : null}
        {onClearAll ? (
          <>
            <Button block variant="ghost" icon={Trash2} onClick={onClearAll}>대화 기록 모두 지우기</Button>
            <p className="text-center text-st-meta text-stage-tx2">지우면 호감도와 기억도 함께 사라져요. 누르면 한 번 더 물어봐요.</p>
          </>
        ) : null}
      </div>
    ) : null;

  return (
    <Overlay open={open} onClose={onClose} title="지난 대화" forceMode={forceMode} footer={footer} onBodyScroll={onScroll} widthClass="w-[min(480px,92vw)]">
      <div data-stage="history" className="space-y-4 pt-1">
        {loadingMore ? (
          <p role="status" className="flex items-center justify-center gap-2 py-2 text-st-meta text-stage-tx1">
            <i aria-hidden="true" className="w-4 h-4 rounded-full border-2 border-white/20 border-t-stage-accent animate-spin motion-reduce:animate-none" />
            이전 대화를 불러오는 중이에요
          </p>
        ) : null}
        {!hasMore && messages.length > 0 ? <p className="text-center text-st-meta text-stage-tx2 select-none">여기가 첫 대화예요</p> : null}
        {messages.length === 0 ? <p className="py-10 text-center text-st-ui text-stage-tx1">아직 나눈 대화가 없어요.</p> : null}

        {messages.map((msg, idx) => {
          // 위로 더 불러오면 순번이 밀린다 — 순번을 열쇠에 쓰면 전부 다시 그려진다. 같은 기록에서 갈라진 장면은 그 안의 차례로 가른다.
          const dupe = msg.logId != null ? (seen.set(msg.logId, (seen.get(msg.logId) || 0) + 1), seen.get(msg.logId)) : 0;
          const markers = (sceneMarkers?.get(idx) || []).map((sc) => (
            <SceneMarker key={`scene-${sc.id}`} scene={sc} onJump={() => onJumpScene?.(sc.turnIndex)} />
          ));
          let row;
          if (msg.role === "SYSTEM") {
            row = (
              <div className="flex items-center justify-center gap-1">
                <Bubble
                  {...replayProps(idx)}
                  aria-label={onReplay ? `${msg.cleanContent} — 이 장면 다시 보기` : undefined}
                  className={`min-h-st-tap inline-flex items-center gap-2 ${onReplay ? "rounded-full" : "rounded-st-2"} border border-stage-line bg-white/[0.05] px-4 py-2 text-left text-st-meta text-stage-tx1 transition-colors ${hover("hover:bg-white/[0.09]")} focus-visible:outline focus-visible:outline-2 focus-visible:outline-stage-accent`}
                >
                  <Sparkles size={14} aria-hidden="true" className="flex-none text-stage-warn" />
                  <span>{msg.cleanContent}</span>
                </Bubble>
                {msg.logId && onDelete ? <IconButton icon={Trash2} label="이 나레이션 삭제" tone="solid" onClick={() => onDelete(msg.logId, msg.role)} className="border-transparent bg-transparent" /> : null}
              </div>
            );
          } else {
            const me = msg.role === "USER";
            const npc = msg.role === "NPC";
            const who = me ? "나" : msg.speaker || (npc ? "???" : characterName);
            const lastOfRole = (me && idx === lastUser) || (msg.role === "ASSISTANT" && idx === lastAsst);
            const actions = !!msg.logId && lastOfRole;
            row = (
              <div className={`flex flex-col ${me ? "items-end" : "items-start"}`}>
                <Bubble
                  {...replayProps(idx)}
                  className={`${bubbleBase} ${me ? "border-stage-accent/50 bg-stage-accent/[0.12] text-stage-tx0 " + hover("hover:bg-stage-accent/[0.18]") : "border-stage-line bg-white/[0.05] text-stage-tx0 " + hover("hover:bg-white/[0.09]")}`}
                  style={me ? undefined : { borderLeft: `3px solid ${npc ? "#f2a3ad" : accentOf ? accentOf(msg) : accent}` }}
                >
                  <span className="flex items-center mb-0.5">
                    <small className="text-st-meta font-bold text-stage-tx1">{who}</small>
                    {replayHint}
                  </span>
                  <Rich text={msg.cleanContent} />
                </Bubble>

                {msg.role === "ASSISTANT" && msg.hasInnerThought ? (
                  msg.thoughtUnlocked && msg.innerThought ? (
                    <p className="mt-1.5 max-w-[86%] flex gap-2 rounded-st-2 border border-stage-accent/25 bg-stage-accent/[0.07] px-3 py-2 text-st-ui italic leading-relaxed text-stage-accent" style={SERIF}>
                      <span aria-hidden="true" className="not-italic">💭</span>
                      <span><span className="sr-only">속마음: </span>{msg.innerThought}</span>
                    </p>
                  ) : onUnlockThought && msg.logId ? (
                    <button
                      type="button"
                      disabled={unlocking === msg.logId}
                      onClick={() => unlock(msg)}
                      className="mt-1.5 min-h-st-tap inline-flex items-center gap-2 rounded-full border border-dashed border-stage-accent/45 px-3.5 text-st-chip text-stage-accent transition-colors hover:bg-stage-accent/10 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-stage-accent"
                    >
                      <span aria-hidden="true">💭</span>
                      {unlocking === msg.logId ? "여는 중…" : "속마음 엿보기"}
                      <span className="inline-flex items-center gap-0.5 text-stage-warn" aria-label={`에너지 ${thoughtCost}`}>
                        <Zap size={12} aria-hidden="true" />{thoughtCost}
                      </span>
                    </button>
                  ) : null
                ) : null}

                {actions ? (
                  <div className={`mt-1 flex items-center ${me ? "flex-row-reverse" : ""}`}>
                    {!me && onRate ? (
                      <>
                        <IconButton icon={ThumbsUp} label="좋아요" tone="solid" aria-pressed={msg.rating === "LIKE"} onClick={() => onRate(msg.logId, "LIKE")} className={`border-transparent bg-transparent ${msg.rating === "LIKE" ? "!text-emerald-300" : ""}`} />
                        <IconButton icon={ThumbsDown} label="싫어요" tone="solid" aria-pressed={msg.rating === "DISLIKE"} onClick={() => onRate(msg.logId, "DISLIKE")} className={`border-transparent bg-transparent ${msg.rating === "DISLIKE" ? "!text-stage-danger" : ""}`} />
                      </>
                    ) : null}
                    {!me && onReport ? <IconButton icon={Flag} label="이 응답 신고" tone="solid" onClick={() => onReport(msg)} className="border-transparent bg-transparent" /> : null}
                    {onDelete ? <IconButton icon={Trash2} label="삭제" tone="solid" onClick={() => onDelete(msg.logId, msg.role)} className="border-transparent bg-transparent" /> : null}
                  </div>
                ) : null}
              </div>
            );
          }
          // 자유 채팅에서 이어 온 기록과 이 세계의 기록 사이에 한 번 긋는다(운영 스토리 지난 대화와 같은 자리 · 같은 문구).
          // 이 턴에 달라진 관계(서버가 2026-12 이후 기록에만 남긴다 — 그 전 기록에는 없다)
          const deltas = flattenStatDeltas(msg.statDeltas);
          const carried = !msg.imported && idx > 0 && messages[idx - 1]?.imported;
          return (
            <Fragment key={msg.logId != null ? `h-${msg.logId}-${dupe}` : `x-${idx}`}>
              {carried ? (
                <p role="separator" aria-label="자유 모드에서 이어진 기록 끝" className="flex items-center gap-3 text-st-meta text-stage-teal select-none">
                  <i aria-hidden="true" className="h-px flex-1 bg-stage-teal/30" />
                  자유 모드에서 이어진 기록 · 여기부터 이 세계
                  <i aria-hidden="true" className="h-px flex-1 bg-stage-teal/30" />
                </p>
              ) : null}
              {row}
              {deltas.length ? (
                <p data-stage="history-deltas" className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-1 text-st-meta">
                  <span className="sr-only">이때 달라진 관계: </span>
                  {deltas.map((d, di) => (
                    <span key={di} className="inline-flex flex-wrap items-center gap-1.5">
                      {d.name ? <b className="font-bold text-stage-tx1">{d.name}</b> : null}
                      {d.items.map((c) => {
                        const up = c.value > 0;
                        const color = up ? statMeta(c.key).color : DOWN_COLOR;
                        return (
                          <span key={c.key} className="rounded-full border px-2 py-0.5 font-bold tabular-nums" style={{ color, borderColor: `${color}55`, background: `${color}14` }}>
                            {statMeta(c.key).label} {up ? "+" : "−"}{Math.abs(c.value)}
                          </span>
                        );
                      })}
                    </span>
                  ))}
                </p>
              ) : null}
              {markers}
            </Fragment>
          );
        })}
        <div ref={endRef} />
      </div>
    </Overlay>
  );
}
