import { useMemo, useState } from "react";
import ComposeSheet from "../ComposeSheet";
import ArchiveSheet from "../ArchiveSheet";
import EndSheet from "../EndSheet";
import { IfChip, SimTag } from "../SimChip";
import { SimBackdrop, SimBand, SimFrame } from "../SimStage";
import { EndedBar, LetButton, ReplayBar, SimTrouble, StandInPick, WatchBar } from "../SimBars";
import { playCurtain, releaseCurtain } from "../curtain";
import { EXIT_LINE, premiseBody } from "../copy";
import { MOCK_RESULT, createMockApi, mockView } from "./mockApi";

/**
 * [스토리 시뮬레이터] 개발 전용 미리보기 — /__design/sim (DEV 빌드에서만 라우트가 생긴다).
 * 서버 없이 부품·시트·상태를 가짜 응답으로 띄운다. 실제 채팅 화면과의 결합(스트림·턴 진행)은 여기서 볼 수 없다.
 */
const SCENARIOS = ["ok", "active", "disabled", "fail", "empty"];
const BARS = ["direct", "watch", "watch-paused", "replay", "ended", "trouble-turn", "trouble-energy", "trouble-opening"];

export default function SimPreview() {
  const [scenario, setScenario] = useState("ok");
  const api = useMemo(() => createMockApi(scenario), [scenario]);
  const [sheet, setSheet] = useState(null);
  const [seq, setSeq] = useState(0);
  const [bar, setBar] = useState("direct");
  const [stage, setStage] = useState("island");
  const [closing, setClosing] = useState(false);
  const [log, setLog] = useState("");

  const view = mockView(
    stage === "island" ? { closing } :
    stage === "imagined" ? { specialId: null, imagined: true, placeName: "비 오는 정원", closing } :
    { specialId: null, imagined: false, placeName: null, canonEligible: true, canonBlockedReason: null, closing },
  );
  const endedView = mockView({ status: "ENDED", result: MOCK_RESULT });

  const barNode = {
    direct: <div className="flex gap-2 items-end"><LetButton onClick={() => setLog("맡기기")} /><div className="flex-1 h-[50px] rounded-lc-2 border border-lc-line bg-lc-glass" /></div>,
    watch: <WatchBar phase="holding" paused={false} onPauseToggle={() => setBar("watch-paused")} onTakeOver={() => setBar("direct")} onSkip={() => setLog("넘기기")} />,
    "watch-paused": <WatchBar phase="holding" paused onPauseToggle={() => setBar("watch")} onTakeOver={() => setBar("direct")} onSkip={() => {}} />,
    replay: <ReplayBar onHistory={() => setLog("지난 대화")} onBack={() => setLog("본편으로")} />,
    ended: <EndedBar onOpen={() => setSheet("end")} />,
    "trouble-turn": <SimTrouble kind="turn" onRetry={() => setLog("다시 시도")} onEnd={() => setLog("여기까지")} />,
    "trouble-energy": <SimTrouble kind="energy" onEnd={() => setLog("여기까지")} onStore={() => setLog("충전")} />,
    "trouble-opening": <SimTrouble kind="opening" message="연결을 확인하고 다시 시도해 주세요. 에너지는 쓰지 않았어요." onRetry={() => setLog("다시 시도")} />,
  }[bar];

  const btn = "min-h-[36px] px-2.5 rounded-lc-1 border text-[12.5px]";
  const pick = (on) => (on ? "border-lc-teal text-lc-teal" : "border-lc-line text-lc-tx1");

  return (
    <div className="relative min-h-[100dvh] bg-black text-lc-tx0 overflow-hidden">
      <SimBackdrop view={view} dayPart={stage === "island" ? "EVENING" : "NIGHT"} />
      <SimFrame />
      <SimBand view={view} onEnd={() => setLog("여기까지")} closing={closing} replay={bar === "replay"} />

      <div className="absolute z-40 right-3 top-[150px] w-[min(340px,calc(100vw-24px))] p-3 rounded-lc-2 bg-black/70 space-y-2 text-[12.5px]">
        <p className="font-bold">미리보기 조종 (가짜 서버)</p>
        <div className="flex flex-wrap gap-1">{SCENARIOS.map((s) => <button key={s} type="button" className={`${btn} ${pick(scenario === s)}`} onClick={() => setScenario(s)}>{s}</button>)}</div>
        <div className="flex flex-wrap gap-1">
          {["island", "imagined", "here"].map((s) => <button key={s} type="button" className={`${btn} ${pick(stage === s)}`} onClick={() => setStage(s)}>{s}</button>)}
          <button type="button" className={`${btn} ${pick(closing)}`} onClick={() => setClosing((c) => !c)}>closing</button>
        </div>
        <div className="flex flex-wrap gap-1">{BARS.map((b) => <button key={b} type="button" className={`${btn} ${pick(bar === b)}`} onClick={() => setBar(b)}>{b}</button>)}</div>
        <div className="flex flex-wrap gap-1">
          <button type="button" className={`${btn} ${pick(false)}`} onClick={() => { setSeq((n) => n + 1); setSheet("compose"); }}>상황 만들기</button>
          <button type="button" className={`${btn} ${pick(false)}`} onClick={() => setSheet("archive")}>보관함</button>
          <button type="button" className={`${btn} ${pick(false)}`} onClick={() => setSheet("end")}>끝 카드</button>
          <button type="button" className={`${btn} ${pick(false)}`} onClick={async () => { await playCurtain({ tone: "sim", head: "만약에,", body: premiseBody(view.premiseText) }); setTimeout(() => releaseCurtain(), 400); }}>들어가는 막</button>
          <button type="button" className={`${btn} ${pick(false)}`} onClick={async () => { const l = EXIT_LINE.DREAM; await playCurtain({ tone: l.tone, head: l.head, body: l.body }); setTimeout(() => releaseCurtain(), 400); }}>나오는 막(꿈)</button>
        </div>
        <p className="text-lc-tx2" role="status">{log || "—"}</p>
      </div>

      <div className="absolute z-20 inset-x-3 bottom-[max(env(safe-area-inset-bottom),12px)] md:left-1/2 md:-translate-x-1/2 md:w-[min(640px,80vw)] space-y-2">
        <div className="p-3 rounded-lc-2 bg-lc-glass backdrop-blur-md border border-lc-line">
          <p className="flex items-center gap-2 font-bold text-lc-teal">아이리 <SimTag /></p>
          <p className="mt-1 text-lc-ui">"…가지 마세요."</p>
        </div>
        {bar === "direct" ? <StandInPick line="괜찮아, 내가 옆에 있을게." onPick={(t) => setLog(`보냄: ${t}`)} /> : null}
        <div className="flex gap-2"><IfChip onClick={() => { setSeq((n) => n + 1); setSheet("compose"); }} /></div>
        {barNode}
      </div>

      <ComposeSheet
        key={`${seq}-${scenario}`}
        open={sheet === "compose"}
        onClose={() => setSheet(null)}
        roomId={101}
        api={api}
        heroineName="아이리"
        sendCost={2}
        onStarted={async (v, premise) => { setSheet(null); await playCurtain({ tone: "sim", head: "만약에,", body: premiseBody(v?.premiseText) || premise }); setTimeout(() => releaseCurtain(), 400); setLog(`시작: 방 ${v?.simRoomId}`); }}
        onResume={(v) => { setSheet(null); setLog(`이어 쓰기: 방 ${v?.simRoomId}`); }}
        onDisabled={() => { setSheet(null); setLog("꺼짐 — 칩 숨김"); }}
        onOpenArchive={() => setSheet("archive")}
      />
      <ArchiveSheet open={sheet === "archive"} onClose={() => setSheet(null)} roomId={101} api={api} onOpenSim={(v) => { setSheet(null); setLog(`열기: ${v.simId} ${v.status}`); }} />
      <EndSheet
        key={`end-${seq}`}
        open={sheet === "end"}
        onClose={() => setSheet(null)}
        view={endedView}
        heroineName="아이리"
        onResolve={async (how) => { await playCurtain({ ...EXIT_LINE[how] }); setSheet(null); setTimeout(() => releaseCurtain(), 400); setLog(`남김: ${how}`); return {}; }}
      />
    </div>
  );
}
