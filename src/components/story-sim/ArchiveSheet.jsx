import { useEffect, useState } from "react";
import { ChevronRight, RefreshCw } from "lucide-react";
import { Notice, Overlay } from "../../design/ui";
import { simError, simErrorText } from "./api";
import { INPUT_MODE, KEPT, premiseBody, shortDate } from "./copy";
import { FOCUS, SimButton, Tag } from "./parts";

/**
 * [스토리 시뮬레이터] 외전 보관함 — 이 본편 방에서 써 본 「만약에」 목록(최신순). 정본 aichat docs/73 B-5 · 목업 ⑧.
 * 누르면 다시 읽기(끝난 것) 또는 이어 쓰기(진행 중·고르는 중). 다시 읽기는 에너지를 쓰지 않는다.
 */
export default function ArchiveSheet({ open, onClose, roomId, api, onOpenSim }) {
  const [st, setSt] = useState({ status: "loading", list: [], error: null });
  const [seq, setSeq] = useState(0);

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    api.list(roomId).then(
      (list) => { if (alive) setSt({ status: "ready", list: Array.isArray(list) ? list : [], error: null }); },
      (err) => { if (alive) setSt({ status: "failed", list: [], error: simErrorText(simError(err), "목록을 불러오지 못했어요.") }); },
    );
    return () => { alive = false; };
  }, [open, roomId, api, seq]);

  return (
    <Overlay open={open} onClose={onClose} title="외전 — 만약에" widthClass="w-[min(520px,94vw)]">
      <p className="pt-1 pb-3 text-lc-chip font-normal text-lc-tx1">「만약에」로 써 본 이야기들이에요. 눌러서 처음부터 다시 읽을 수 있어요.</p>
      {st.status === "loading" ? (
        <div className="space-y-2" aria-busy="true" aria-label="불러오는 중">
          {[0, 1].map((i) => <span key={i} aria-hidden="true" className="block h-[88px] rounded-lc-2 border border-lc-line bg-lc-surface/50 animate-pulse motion-reduce:animate-none" />)}
        </div>
      ) : st.status === "failed" ? (
        <Notice tone="error" title="보관함을 열지 못했어요" actions={<SimButton variant="secondary" icon={RefreshCw} onClick={() => { setSt({ status: "loading", list: [], error: null }); setSeq((n) => n + 1); }}>다시 불러오기</SimButton>}>
          {st.error}
        </Notice>
      ) : st.list.length === 0 ? (
        <div className="py-8 text-center">
          <p className="font-lc-serif text-[17px] text-lc-tx0">아직 써 본 「만약에」가 없어요</p>
          <p className="mt-1.5 text-lc-chip font-normal text-lc-tx1">장면이 한 매듭 지어졌을 때 「만약에…」를 눌러 보세요.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {st.list.map((v) => {
            const kept = KEPT[v.status] || KEPT.DISCARDED;
            const live = v.status === "ACTIVE" || v.status === "ENDED";
            return (
              <li key={v.simId}>
                <button
                  type="button"
                  onClick={() => onOpenSim?.(v)}
                  className={`flex items-center gap-3 w-full p-3 rounded-lc-2 border border-lc-line bg-lc-surface/50 text-left transition-colors duration-150 hover:bg-lc-surface2 ${FOCUS}`}
                >
                  <span aria-hidden="true" className="relative flex-none w-[52px] h-[64px] rounded-lc-1 bg-gradient-to-b from-[#173238] to-lc-ink overflow-hidden">
                    <span className="absolute inset-[3px] rounded-[9px] border border-dashed border-lc-teal/60" />
                    <span className="absolute inset-0 grid place-items-center font-lc-serif italic font-bold text-lc-teal text-[13px]">만약에</span>
                  </span>
                  <span className="flex-1 min-w-0">
                    <b className="block font-lc-serif text-[15.5px] text-lc-tx0 truncate">{v.result?.title || premiseBody(v.premiseText)}</b>
                    {v.result?.title ? <small className="block mt-0.5 text-lc-meta text-lc-tx1 line-clamp-2">만약에, {premiseBody(v.premiseText)}</small> : null}
                    <span className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <Tag className={kept.tone}>{kept.label}</Tag>
                      <Tag className="border-lc-line text-lc-tx1">{INPUT_MODE[v.inputMode] || "직접 쓰기"}</Tag>
                      <small className="text-lc-meta text-lc-tx2">{[shortDate(v.createdAt), v.turn != null ? `${v.turn}턴` : null].filter(Boolean).join(" · ")}</small>
                    </span>
                  </span>
                  <span className="flex-none flex items-center gap-0.5 text-lc-meta font-bold text-lc-tx1">
                    {live ? "이어 쓰기" : "다시 읽기"}<ChevronRight size={14} aria-hidden="true" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Overlay>
  );
}
