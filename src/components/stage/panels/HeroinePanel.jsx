import { ChevronRight, User } from "lucide-react";
import { Overlay } from "../ui";
import { statMeta } from "../dialogue/statMeta";
import { NORMAL_AXES } from "../../../utils/relationNarrative";
import { heroineHex } from "./heroineColor";

/**
 * [채팅 무대 6단계] 인물 카드 — 스토리에서 "누구와의 사이를 볼지" 고르는 패널.
 * 운영 StoryV2HeroineSelector의 무대판. 고르면 페이지가 그 인물의 관계 보기를 연다(운영과 같은 흐름).
 *
 * 정본: aichat docs/70 (M-13), 목업 chat_stage_mockup_r2.html heroPanel
 * 달라진 것: 지금 화면에서 말하고 있는 인물에 "지금 대화 중" 표시(목업 2차에서 정한 것 — 운영은 구분이 없었다.
 *            페이지는 "화면의 장면에서 말하는 인물"을 넘긴다. 마지막으로 말한 인물이 아니다),
 *            호감 · 친밀 숫자 글씨 12px/40% → 12.5px, 껍데기는 공용 Overlay.
 *
 * heroines 한 명: { characterId, name, profileImageUrl, dynamicRelationTag, statAffection, statIntimacy }
 * stats가 오면(이야기 — 아버지나 스승처럼 호감이 뜻이 없는 사이가 있다) 호감 · 친밀 대신 움직인 마음만 보인다.
 */
export default function HeroinePanel({ open, onClose, heroines = [], currentSpeakerCharacterId = null, onSelect, side = "left", forceMode }) {
  return (
    <Overlay open={open} onClose={onClose} title="인물 관계" side={side} forceMode={forceMode}>
      <Overlay.Item>
        <p className="px-1 pb-1 text-st-ui text-stage-tx1">누구의 마음이 궁금한가요?</p>
      </Overlay.Item>
      {heroines.length === 0 ? (
        <Overlay.Item>
          <p className="py-10 text-center text-st-ui leading-relaxed text-stage-tx1">
            아직 만난 인물이 없어요.
            <br />
            이야기가 시작되면 이곳에서 마음을 살펴보세요.
          </p>
        </Overlay.Item>
      ) : null}
      {heroines.map((h) => {
        const color = heroineHex(h.characterId, heroines);
        const affection = Math.max(0, Math.min(100, Number(h.statAffection) || 0));
        const now = currentSpeakerCharacterId != null && h.characterId === currentSpeakerCharacterId;
        return (
          <Overlay.Item key={h.characterId} className="mt-2.5">
            <button
              type="button"
              onClick={() => onSelect?.(h)}
              className="group w-full flex items-stretch overflow-hidden rounded-st-2 border bg-white/[0.04] text-left transition-colors hover:bg-white/[0.08] focus-visible:outline focus-visible:outline-2 focus-visible:outline-stage-accent"
              style={{ borderColor: `${color}66` }}
            >
              <span className="relative flex-none w-[88px] min-h-[104px] bg-stage-surface">
                {h.profileImageUrl ? (
                  <img src={h.profileImageUrl} alt="" draggable={false} className="absolute inset-0 w-full h-full object-cover object-top" />
                ) : (
                  <span className="absolute inset-0 grid place-items-center text-stage-tx2"><User size={28} aria-hidden="true" /></span>
                )}
                <i aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px]" style={{ background: color }} />
              </span>
              <span className="min-w-0 flex-1 flex flex-col justify-center gap-1.5 px-3.5 py-3">
                <span className="flex items-center gap-2 min-w-0">
                  <b className="truncate text-st-name text-stage-tx0">{h.name}</b>
                  {now ? <span className="flex-none rounded-full px-2 py-0.5 text-st-meta font-bold text-stage-accent-ink" style={{ background: color }}>지금 대화 중</span> : null}
                </span>
                {h.dynamicRelationTag ? (
                  <span className="self-start max-w-full truncate rounded-full border border-stage-line px-2 py-0.5 text-st-meta italic" style={{ color }}>{h.dynamicRelationTag}</span>
                ) : null}
                {h.stats ? (
                  <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-st-meta tabular-nums">
                    {NORMAL_AXES.filter((a) => h.stats[a.key]).map((a) => (
                      <span key={a.key} style={{ color: statMeta(a.key).color }}>{statMeta(a.key).label} {h.stats[a.key]}</span>
                    ))}
                  </span>
                ) : <><span className="flex justify-between text-st-meta text-stage-tx1 tabular-nums">
                  <span>호감 {affection}</span>
                  <span>친밀 {Number(h.statIntimacy) || 0}</span>
                </span>
                <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-black/40">
                  <i className="block h-full rounded-full" style={{ width: `${affection}%`, background: color }} />
                </span></>}
              </span>
              <span className="flex items-center pr-2.5 text-stage-tx2 group-hover:text-stage-tx0"><ChevronRight size={18} aria-hidden="true" /></span>
            </button>
          </Overlay.Item>
        );
      })}
    </Overlay>
  );
}
