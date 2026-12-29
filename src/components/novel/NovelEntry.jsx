import { useNavigate } from "react-router-dom";
import { ArrowRight, BookOpen } from "lucide-react";
import { isNovelEnabled } from "./flags";

/** [이야기 · docs/76] 스토리 탭의 입구. 스위치(?novel=1)가 꺼져 있으면 아무것도 그리지 않는다. */
export default function NovelEntry({ guest, onGuest }) {
  const nav = useNavigate();
  if (!isNovelEnabled()) return null;
  return (
    <button type="button" onClick={() => (guest ? onGuest?.() : nav("/novel"))}
      className="mt-6 flex w-full items-center gap-4 rounded-lc-2 border border-lc-line bg-lc-surface px-5 py-4 text-left text-lc-tx0 transition-colors hover:border-lc-line-strong">
      <BookOpen size={22} className="shrink-0 text-lc-accent" aria-hidden="true" />
      <span className="min-w-0 flex-1"><b className="block text-lc-name">이야기</b><span className="mt-0.5 block text-lc-ui text-lc-tx1">소설 한 편에 원하는 사람으로 들어가요.</span></span>
      <ArrowRight size={18} className="shrink-0 text-lc-tx1" aria-hidden="true" />
    </button>
  );
}
