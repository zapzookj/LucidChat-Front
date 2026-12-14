import { Link2, Moon } from "lucide-react";

/**
 * [스토리 시뮬레이터] 이야기의 종류 표지 — 끝난 뒤 고를 수 있는 것을 시작 전에 알린다(docs/73 B-2).
 * 판정은 결정적 규칙이다(어디서=바로 지금 이 자리 + 다른 점=아무것도 바꾸지 않고). LLM이 판정하지 않는다.
 * 있었던 일은 흰색 계열, 꿈은 보라 — 청록은 「만약에」 전용이라 여기 쓰지 않는다(D-1 "시각" 행).
 */
export default function StoryKind({ canon, why = null }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      {canon ? (
        <span className="inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-full border border-lc-tx0/45 bg-lc-tx0/10 text-lc-meta font-bold text-lc-tx0">
          <Link2 size={14} aria-hidden="true" />있었던 일로 남길 수 있어요
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-full border border-lc-thought/45 bg-lc-thought/15 text-lc-meta font-bold text-lc-thought">
          <Moon size={14} aria-hidden="true" />본편 밖 이야기 · 꿈이나 없던 일로 남아요
        </span>
      )}
      {!canon && why ? <span className="basis-full text-lc-meta text-lc-tx2">{why}</span> : null}
    </div>
  );
}
