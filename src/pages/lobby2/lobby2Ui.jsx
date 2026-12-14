import { useId } from "react";
import { motion as Motion } from "framer-motion";
import { ArrowUpRight, CloudOff, PencilLine, RotateCcw } from "lucide-react";
import { Button } from "../../design/ui";
import { TRANSITION, STAGGER } from "../../design/motion";
import { rise, castBackdrop } from "./lobby2Kit";
import LcImage from "../../design/LcImage";
import { imageSrc, IMAGE_VARIANTS } from "../../design/image";
import { DIFFICULTY_META } from "../../utils/difficultyMeta";
import { getCharacterPresentation } from "../../utils/characterPresentation";

/**
 * [로비 개편 R3] 새 로비 공용 조각 — 디자인 정본: aichat docs/71_assets/lobby_redesign_mockup_r3.html
 *
 * 규약:
 *  - 색·글자·모서리·그림자는 lc-* 토큰만. 모션 값은 design/motion 에서만.
 *  - 그림은 전부 LcImage — 다 받은 뒤에만 나타난다(위에서부터 그려지는 모습을 보이지 않는다).
 *  - 누르는 것은 <button>, 44px 이상. 흐린 글자색(tx2)은 12.5px 이상에서만.
 *  - 종전 로비(pages/lobby)의 상태 계약(로딩·빈·오류)과 문구를 그대로 잇는다.
 */

export const Container = ({ children, className = "" }) => (
  <div className={`mx-auto w-full max-w-[1264px] px-4 sm:px-8 lg:px-10 ${className}`}>{children}</div>
);

export const PageHead = ({ title, desc }) => (
  <Motion.div {...rise(0)} className="pt-8 sm:pt-11">
    <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-lc-tx0 sm:text-lc-h1">{title}</h1>
    {desc && <p className="mt-2 max-w-[640px] break-keep text-lc-ui text-lc-tx1">{desc}</p>}
  </Motion.div>
);

/** 구획 제목 — 앞에 강조색 막대(무대의 이름표 말씨). */
export const SectionHead = ({ title, sub, action }) => (
  <div className="mb-4 flex items-end justify-between gap-3 sm:mb-5">
    <div className="min-w-0">
      <h2 className="flex items-center gap-2.5 text-[19px] font-extrabold tracking-tight text-lc-tx0 sm:text-lc-h2">
        <span className="h-[18px] w-1 flex-none rounded-full bg-lc-accent sm:h-5" aria-hidden="true" />
        <span className="truncate">{title}</span>
      </h2>
      {sub && <p className="mt-1 break-keep pl-3.5 text-lc-meta text-lc-tx1 sm:text-lc-ui">{sub}</p>}
    </div>
    {action}
  </div>
);

/** 그림 위에 얹는 작은 유리 칩 (눌리지 않는 표시용). */
export const GlassChip = ({ children, className = "" }) => (
  <span className={`inline-flex min-h-[26px] items-center gap-1.5 rounded-full border border-lc-line bg-lc-ink/60 px-2.5 text-[12px] font-semibold leading-none text-lc-tx0 backdrop-blur-sm ${className}`}>
    {children}
  </span>
);

const DIFF_DOT = { EASY: "bg-lobby-easy", NORMAL: "bg-lobby-normal", HARD: "bg-lobby-hard", EXTREME: "bg-lobby-extreme" };
export const DifficultyChip = ({ difficulty }) => {
  const key = DIFFICULTY_META[difficulty] ? difficulty : "NORMAL";
  return (
    <GlassChip>
      <span className={`h-1.5 w-1.5 flex-none rounded-full ${DIFF_DOT[key]}`} aria-hidden="true" />
      {DIFFICULTY_META[key].label}
    </GlassChip>
  );
};

const MODE = {
  SANDBOX: { label: "자유 대화", cls: "text-cyan-200" },
  STORY: { label: "스토리", cls: "text-amber-200" },
  THEATER: { label: "극장", cls: "text-indigo-200" },
};
export const ModeChip = ({ mode, suffix }) => {
  const m = MODE[mode] || MODE.SANDBOX;
  return <GlassChip className={m.cls}>{m.label}{suffix ? ` · ${suffix}` : ""}</GlassChip>;
};

export const CreditTag = ({ nickname, className = "" }) => (
  <span className={`inline-flex min-w-0 items-center gap-1 text-lc-meta text-lc-tx1 ${className}`}>
    <PencilLine size={12} aria-hidden="true" className="flex-none" />
    <span className="max-w-[96px] truncate" title={nickname}>{nickname}</span>
  </span>
);

/** 그림이 없을 때 깔리는 첫 글자. */
export const Initial = ({ name, className = "" }) => (
  <span className={`absolute inset-0 grid place-items-center font-extrabold text-white/70 ${className}`}>{name?.[0] ?? "·"}</span>
);

/**
 * 캐릭터 포스터 카드 — 그림이 카드 전체를 덮고, 글은 아래 스크림 위에 얹힌다.
 * item: { characterId, name, tagline, thumbnailUrl, difficulty, ugc, creatorNickname, slug }
 */
export function PosterCard({ item, onClick, index = 0, priority = false, className = "" }) {
  const descId = useId();
  const art = getCharacterPresentation(item);
  const cutout = art.artMode === "cutout";
  const thumb = imageSrc(item.thumbnailUrl || item.defaultImageUrl, 320);
  // 배경 그림은 작은 판을 받을 수 있을 때만 카드마다 깐다(원본은 한 장 7MB대 — docs/71 C절)
  const bg = cutout && IMAGE_VARIANTS ? imageSrc(art.backgroundUrl, 320) : "";
  return (
    <Motion.button
      type="button"
      onClick={onClick}
      aria-label={`${item.name} 프로필 보기`}
      aria-describedby={descId}
      {...rise(index, STAGGER.list)}
      whileHover={{ y: -6, transition: TRANSITION.quick }}
      whileTap={{ scale: 0.98, transition: TRANSITION.press }}
      className={
        "group relative isolate block aspect-[3/4.15] w-full overflow-hidden rounded-lc-2 border border-lc-line text-left " +
        "transition-[border-color,box-shadow] duration-200 hover:border-lc-line-strong hover:shadow-lc-lift " +
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-accent " + className
      }
      style={castBackdrop(art)}
    >
      {bg && <LcImage src={bg} sheen={false} dim={0.6} />}
      <span className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-[1.05] motion-reduce:transition-none">
        <LcImage src={thumb} position={art.objectPosition} priority={priority} fallback={<Initial name={item.name} className="text-[56px]" />} />
      </span>
      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-lc-ink via-lc-ink/75 via-[30%] to-transparent to-[62%]" aria-hidden="true" />
      <span className="absolute left-2.5 top-2.5 flex max-w-[calc(100%-20px)] gap-1.5">
        <GlassChip className="truncate">{item.ugc ? "창작 캐릭터" : (art.worldLabel || "캐릭터")}</GlassChip>
      </span>
      <span className="absolute inset-x-3 bottom-3 sm:inset-x-3.5 sm:bottom-3.5">
        <span className="flex items-center gap-2 text-[16px] font-extrabold tracking-tight text-lc-tx0 sm:text-lc-card">
          <span className="h-4 w-1 flex-none rounded-full" style={{ background: art.accent }} aria-hidden="true" />
          <span className="truncate" title={item.name}>{item.name}</span>
          <ArrowUpRight size={16} aria-hidden="true" className="ml-auto flex-none translate-y-1 opacity-0 transition-[opacity,transform] duration-200 group-hover:translate-y-0 group-hover:opacity-100" style={{ color: art.accent }} />
        </span>
        <span id={descId} className="block">
          <span className="mt-1 line-clamp-2 min-h-[38px] break-keep text-lc-meta text-lc-tx1" title={item.tagline}>{item.tagline}</span>
          <span className="mt-2 flex items-center justify-between gap-2">
            <DifficultyChip difficulty={item.difficulty} />
            {item.ugc && item.creatorNickname && <CreditTag nickname={item.creatorNickname} />}
          </span>
        </span>
      </span>
    </Motion.button>
  );
}

/* ── 자리 표시(로딩) ── */
const Sheen = () => (
  <span className="absolute inset-0 overflow-hidden" aria-hidden="true">
    <span className="absolute inset-y-0 -inset-x-1/2 animate-lc-sheen bg-gradient-to-r from-transparent via-white/[0.06] to-transparent motion-reduce:animate-none" />
  </span>
);
export const SkeletonPoster = () => (
  <div className="relative aspect-[3/4.15] overflow-hidden rounded-lc-2 border border-lc-line bg-lc-surface/60" aria-hidden="true">
    <Sheen />
    <div className="absolute inset-x-3.5 bottom-3.5 space-y-2">
      <div className="h-4 w-1/2 rounded bg-white/[0.08]" />
      <div className="h-3 w-4/5 rounded bg-white/[0.06]" />
    </div>
  </div>
);
export const SkeletonWide = ({ ratio = "aspect-[16/8.5]" }) => (
  <div className={`relative ${ratio} overflow-hidden rounded-lc-3 border border-lc-line bg-lc-surface/60`} aria-hidden="true">
    <Sheen />
    <div className="absolute inset-x-5 bottom-5 space-y-2">
      <div className="h-5 w-1/3 rounded bg-white/[0.08]" />
      <div className="h-3 w-1/2 rounded bg-white/[0.06]" />
    </div>
  </div>
);
export const SkeletonRow = () => (
  <div className="relative mb-3 flex items-center gap-4 overflow-hidden rounded-lc-2 border border-lc-line bg-lc-surface/50 px-4 py-4" aria-hidden="true">
    <Sheen />
    <div className="h-16 w-14 flex-none rounded-lc-1 bg-white/[0.07]" />
    <div className="flex-1 space-y-2">
      <div className="h-4 w-1/4 rounded bg-white/[0.08]" />
      <div className="h-3 w-2/5 rounded bg-white/[0.06]" />
    </div>
  </div>
);

/* ── 빈 상태 · 오류 ── */
export const EmptyState = ({ icon: Icon, title, desc, ctaLabel, onCta, children }) => (
  <Motion.div {...rise(1)} className="mx-auto mt-10 flex max-w-[420px] flex-col items-center rounded-lc-3 border border-dashed border-lc-line-strong bg-lc-surface/40 px-6 py-10 text-center">
    <span className="mb-4 grid h-14 w-14 place-items-center rounded-lc-2 border border-lc-line bg-lc-surface2/70 text-lc-accent" aria-hidden="true">
      {Icon ? <Icon size={26} strokeWidth={1.7} /> : <span className="text-2xl">🌙</span>}
    </span>
    <p className="text-lc-title text-lc-tx0">{title}</p>
    {desc && <p className="mt-1.5 break-keep text-lc-ui text-lc-tx1">{desc}</p>}
    {ctaLabel && <Button variant="primary" className="mt-5" onClick={onCta}>{ctaLabel}</Button>}
    {children}
  </Motion.div>
);

export const ErrorState = ({ message = "네트워크를 확인하고 다시 시도해 주세요", onRetry }) => (
  <div role="alert" className="mx-auto mt-8 flex max-w-[420px] flex-col items-center rounded-lc-3 border border-lc-line bg-lc-surface/40 px-6 py-9 text-center">
    <span className="mb-4 grid h-14 w-14 place-items-center rounded-lc-2 border border-lc-line bg-lc-surface2/70 text-lc-warn" aria-hidden="true"><CloudOff size={24} /></span>
    <p className="text-lc-title text-lc-tx0">정보를 불러오지 못했어요</p>
    <p className="mt-1.5 break-keep text-lc-ui text-lc-tx1">{message}</p>
    {onRetry && <Button className="mt-5" icon={RotateCcw} onClick={onRetry}>다시 시도</Button>}
  </div>
);

