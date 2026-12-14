import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, BookMarked, ChevronLeft, Loader2 } from "lucide-react";
import { Notice, Overlay } from "../../design/ui";
import { isAlreadyActive, simError, simErrorText } from "./api";
import { LIMIT, dialPhrase, nameWith, premiseBody } from "./copy";
import { SimButton, SimTabs } from "./parts";
import ComposeFree from "./ComposeFree";
import ComposeCard from "./ComposeCard";
import { STATIC_MATERIALS, cardSentence, cardTwist, initialCard } from "./cardModel";
import ModeStep from "./ModeStep";

/**
 * [스토리 시뮬레이터] 상황 만들기 시트 — 1/2 상황(직접 쓰기 · 카드로 조립) → 2/2 어떻게 함께할까요.
 * 정본 aichat docs/73 §H-1(직접 쓰기) · B-2(카드) · B-4(방식). 직접 쓰기가 첫 탭이다(종원 지시).
 *
 * 열릴 때마다 새로 뜬다(부모가 key를 바꾼다) — 지난번에 쓰다 만 상태를 끌고 오지 않는다.
 * 재료(materials)는 시트를 열 때 한 번 부른다(서버가 그때 재료를 뽑는다 — 미리 부르면 원가가 샌다).
 * 재료를 못 가져와도 직접 쓰기는 그대로 되고, 카드는 정적 카드로 연다. {enabled:false}면 시트를 닫는다.
 */
const INPUT_TABS = [
  { id: "FREE", label: "직접 쓰기" },
  { id: "CARD", label: "카드로 조립" },
];

export default function ComposeSheet({ open, onClose, roomId, api, heroineName, sendCost, onStarted, onResume, onDisabled, onOpenArchive }) {
  const [mat, setMat] = useState({ status: "loading", data: null });
  const [step, setStep] = useState("compose"); // compose | mode | resume
  const [tab, setTab] = useState("FREE");
  const [free, setFree] = useState({ text: "", anchor: "HERE", question: "", dialOn: false, axisIdx: null, dialValue: 0 });
  const [card, setCard] = useState(() => initialCard(null));
  const cardTouched = useRef(false);
  const [mode, setMode] = useState({ play: "WATCH", tone: "USUAL", bet: null });
  const [freeError, setFreeError] = useState(null);
  const [start, setStart] = useState({ busy: false, error: null });
  const [resume, setResume] = useState(null); // SimView

  // 재료 — 시트가 열릴 때 한 번
  useEffect(() => {
    let alive = true;
    api.materials(roomId).then(
      (data) => {
        if (!alive) return;
        if (!data || data.enabled === false) { onDisabled?.(); return; }
        setMat({ status: "ready", data });
        if (!cardTouched.current) setCard(initialCard(data));
        if (data.activeSim && ["ACTIVE", "ENDED"].includes(data.activeSim.status)) {
          setResume(data.activeSim);
          setStep("resume");
        }
      },
      (err) => {
        if (!alive) return;
        const e = simError(err);
        if (e.status === 404) { onDisabled?.(); return; }
        setMat({ status: "failed", data: STATIC_MATERIALS });
      },
    );
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 열릴 때 한 번(시트는 열릴 때마다 새로 뜬다)
  }, []);

  const data = mat.data || STATIC_MATERIALS;
  const name = data.heroine?.name || heroineName || "";
  const dials = useMemo(() => data.dials || [], [data.dials]);

  const premise = useMemo(() => {
    if (tab === "FREE") return free.text.replace(/\s+/g, " ").trim();
    return cardSentence(card, dials, name);
  }, [tab, free.text, card, dials, name]);

  const question = tab === "CARD" ? card.question : free.question.trim() ? { text: free.question.trim(), answers: null } : null;
  const answers = tab === "CARD" ? card.question?.answers || null : null;

  const goMode = () => {
    if (tab === "FREE") {
      const t = free.text.replace(/\s+/g, " ").trim();
      if (t.length < 2) { setFreeError("상황을 한 줄 이상 써 주세요."); return; }
      if (t.length > LIMIT.free) { setFreeError(`${LIMIT.free}자까지 쓸 수 있어요.`); return; }
    }
    setFreeError(null);
    setStart({ busy: false, error: null });
    setStep("mode");
  };

  const buildRequest = () => {
    const base = { playMode: mode.play, standInTone: mode.tone };
    if (tab === "FREE") {
      const dial = free.anchor === "ELSEWHERE" && free.dialOn && free.axisIdx != null ? dials[free.axisIdx] : null;
      const dialOk = dial && dialPhrase(dial, free.dialValue, name);
      return {
        inputMode: "FREE", where: null, twist: null, question: null,
        freeText: premise, freeAnchor: free.anchor,
        freeQuestion: free.question.replace(/\s+/g, " ").trim() || null,
        dial: dialOk ? { axis: dial.axis, value: free.dialValue } : null,
        ...base, bet: null,
      };
    }
    const w = card.where;
    const t = cardTwist(card, dials, name);
    return {
      inputMode: "CARD",
      where: { kind: w.kind, text: w.text, ...(w.placeName ? { placeName: w.placeName } : {}), ...(w.specialId ? { specialId: w.specialId } : {}) },
      twist: { kind: t.kind, text: t.text, ...(t.axis ? { axis: t.axis, value: t.value } : {}), ...(t.relation ? { relation: t.relation } : {}) },
      question: card.question ? { text: card.question.text, answers: card.question.answers || null } : null,
      freeText: null, freeAnchor: null, freeQuestion: null, dial: null,
      ...base,
      bet: answers && mode.bet ? mode.bet : null,
    };
  };

  const doStart = async () => {
    if (start.busy) return;
    setStart({ busy: true, error: null });
    try {
      const view = await api.start(roomId, buildRequest());
      onStarted?.(view, premise);
    } catch (err) {
      const e = simError(err);
      if (e.status === 404) { onDisabled?.(); return; }
      if (isAlreadyActive(e)) {
        // 다른 탭·기기에서 이미 연 가정이 있다 — 목록에서 찾아 이어 쓰기를 권한다
        try {
          const list = await api.list(roomId);
          const act = (list || []).find((v) => v.status === "ACTIVE" || v.status === "ENDED");
          if (act) { setResume(act); setStep("resume"); setStart({ busy: false, error: null }); return; }
        } catch { /* 아래 일반 오류로 */ }
      }
      const msg = simErrorText(e, "이야기를 열지 못했어요. 잠시 뒤 다시 시도해 주세요.");
      if (tab === "FREE" && (e.code === "CONTENT_BLOCKED" || e.status === 400)) setFreeError(msg);
      setStart({ busy: false, error: msg });
    }
  };

  const title = step === "resume" ? "쓰던 「만약에」가 있어요" : step === "mode" ? "어떻게 함께할까요" : "어떤 「만약에」를 써 볼까요";

  const headerExtra = step === "compose" ? (
    <SimButton variant="ghost" icon={BookMarked} onClick={onOpenArchive} className="px-2.5 text-lc-chip">외전 보기</SimButton>
  ) : <span className="text-lc-meta text-lc-tx2 pr-1">{step === "mode" ? "2 / 2" : ""}</span>;

  const footer = step === "resume" ? (
    <div className="flex gap-2">
      <SimButton variant="secondary" onClick={onClose}>닫기</SimButton>
      <SimButton block onClick={() => onResume?.(resume)} className="flex-1">
        {resume?.status === "ENDED" ? "남기는 방법 고르러 가기" : "이어 쓰기"}<ArrowRight size={17} aria-hidden="true" />
      </SimButton>
    </div>
  ) : step === "mode" ? (
    <div className="space-y-2">
      {start.error ? (
        <Notice tone="error" title="시작하지 못했어요">{start.error}</Notice>
      ) : null}
      <div className="flex gap-2">
        <SimButton variant="secondary" icon={ChevronLeft} onClick={() => setStep("compose")} disabled={start.busy}>고치기</SimButton>
        <SimButton block onClick={doStart} disabled={start.busy} aria-busy={start.busy || undefined} className="flex-1">
          {start.busy ? <Loader2 size={17} aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : null}
          {start.busy ? "여는 중…" : mode.play === "WATCH" ? "지켜보기 시작" : "내가 말하며 시작"}
        </SimButton>
      </div>
    </div>
  ) : (
    <SimButton block onClick={goMode}>다음<ArrowRight size={17} aria-hidden="true" /></SimButton>
  );

  return (
    <Overlay open={open} onClose={onClose} title={title} headerExtra={headerExtra} footer={footer} widthClass="w-[min(560px,94vw)]">
      {step === "resume" ? (
        <div className="space-y-3 pt-1">
          <p className="p-3 rounded-lc-1 border border-lc-teal/25 bg-lc-teal/5 font-lc-serif text-[15px] leading-relaxed text-lc-tx0">
            <span className="font-bold italic text-lc-teal">만약에,</span> {premiseBody(resume?.premiseText)}
          </p>
          <p className="text-lc-ui text-lc-tx1">
            {resume?.status === "ENDED"
              ? "이야기는 끝났고, 남기는 방법을 아직 고르지 않았어요."
              : `${resume?.turn ?? 0} / ${resume?.maxTurns ?? 8}턴에서 멈췄어요. 새 「만약에」는 이 이야기를 끝낸 뒤에 열 수 있어요.`}
          </p>
        </div>
      ) : step === "mode" ? (
        <div className="pt-1">
          <ModeStep premise={premise} value={mode} onChange={setMode} answers={answers} question={question?.text} sendCost={sendCost} />
        </div>
      ) : (
        <div className="space-y-3 pt-1">
          <p className="text-lc-chip font-normal text-lc-tx1">
            {tab === "FREE"
              ? `${nameWith(name) || "그 애와"} 함께 보고 싶은 상황을 그대로 써 보세요.`
              : "칸을 눌러 바꿔 보세요. 재료는 지금까지의 이야기에서 가져왔어요."}
          </p>
          <SimTabs items={INPUT_TABS} value={tab} onChange={setTab} label="상황을 만드는 방법" idPrefix="sim-input" />
          <div id="sim-input-panel" role="tabpanel" aria-labelledby={`sim-input-tab-${tab}`} className="pt-1">
            {tab === "FREE" ? (
              <ComposeFree value={free} onChange={(v) => { setFree(v); if (freeError) setFreeError(null); }} name={name} dials={dials} error={freeError} />
            ) : (
              <ComposeCard
                value={card}
                onChange={(v) => { cardTouched.current = true; setCard(v); }}
                mat={data}
                loading={mat.status === "loading"}
                failed={mat.status === "failed"}
                name={name}
              />
            )}
          </div>
        </div>
      )}
    </Overlay>
  );
}
