import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Menu, History, Image as ImageIcon, Volume2, Send, RotateCcw } from "lucide-react";
import { Button, IconButton, Chip, Notice, JobCard, Overlay } from "../components/stage/ui";

/**
 * [채팅 무대 0단계] 개발용 미리보기 — /__design/stage (DEV 전용).
 * 무대 토큰과 기본 부품을 그림 위에서 확인한다. 운영 화면에는 연결되지 않는다.
 */
const SWATCH = [
  ["ink", "bg-stage-ink"], ["surface", "bg-stage-surface"], ["surface2", "bg-stage-surface2"],
  ["accent", "bg-stage-accent"], ["teal", "bg-stage-teal"], ["warn", "bg-stage-warn"],
  ["danger", "bg-stage-danger"], ["thought", "bg-stage-thought"],
];

export default function StagePreview() {
  const [panel, setPanel] = useState(null);
  const [mode, setMode] = useState(undefined);
  const [job, setJob] = useState("working");
  const [notice, setNotice] = useState("error");

  return (
    <div className="min-h-dvh bg-stage-ink text-stage-tx0 font-sans">
      <div
        className="mx-auto max-w-3xl px-4 py-6 space-y-8"
        style={{ backgroundImage: "linear-gradient(180deg, rgba(12,15,26,0.55), rgba(12,15,26,0.92)), linear-gradient(120deg,#5b6aa8,#c98aa5 55%,#f0c9a0)" }}
      >
        <header>
          <h1 className="text-st-title">채팅 무대 — 토큰과 기본 부품</h1>
          <p className="mt-1 text-st-meta text-stage-tx1">0단계. 운영 화면은 바뀌지 않습니다.</p>
        </header>

        <section className="space-y-3">
          <h2 className="text-st-name">색</h2>
          <div className="flex flex-wrap gap-2">
            {SWATCH.map(([name, cls]) => (
              <div key={name} className="text-st-meta text-stage-tx1">
                <div className={`w-16 h-10 rounded-st-1 border border-stage-line-strong ${cls}`} />
                {name}
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-1.5">
          <h2 className="text-st-name">글자</h2>
          <p className="text-st-name">이름 15.5 — 아이리</p>
          <p className="text-st-narr text-stage-tx1">나레이션 14.5 — 창밖으로 저녁 빛이 길게 들어온다.</p>
          <p className="text-st-line">대사 17 — 오늘은 조금 늦었네. 기다리고 있었어.</p>
          <p className="text-st-ui">UI 14 · <span className="text-st-chip">칩 13.5</span> · <span className="text-st-meta text-stage-tx2">메타 12.5 (가장 작은 크기)</span></p>
        </section>

        <section className="space-y-3">
          <h2 className="text-st-name">버튼</h2>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" icon={Send}>보내기</Button>
            <Button>다시 보내기</Button>
            <Button variant="ghost">닫기</Button>
            <Button variant="danger">대화 지우기</Button>
            <Button disabled>보낼 수 없음</Button>
            <IconButton icon={Menu} label="메뉴" />
            <IconButton icon={History} label="지난 대화" tone="solid" />
            <IconButton icon={Send} label="보내기" tone="accent" size={50} />
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-st-name">칩</h2>
          <div className="flex flex-wrap items-center gap-2">
            <Chip icon={ImageIcon} cost="에너지 5" onClick={() => {}}>이 장면 그리기</Chip>
            <Chip icon={Volume2} onClick={() => {}}>목소리로 듣기</Chip>
            <Chip selected onClick={() => {}}>선택됨</Chip>
            <Chip disabled onClick={() => {}}>쓸 수 없음</Chip>
            <Chip>표시용</Chip>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-st-name">안내 카드</h2>
          <div className="flex flex-wrap gap-2">
            {["error", "energy", "info", "done", "none"].map((t) => (
              <Chip key={t} selected={notice === t} onClick={() => setNotice(t)}>{t}</Chip>
            ))}
          </div>
          <div className="min-h-[120px]">
            <AnimatePresence mode="wait">
              {notice === "error" && (
                <Notice key="e" tone="error" title="답을 받지 못했어요" onClose={() => setNotice("none")}
                  actions={<><Button variant="primary" icon={RotateCcw}>다시 보내기</Button><Button variant="ghost">닫기</Button></>}>
                  에너지는 쓰이지 않았어요. 보낸 말은 입력창에 그대로 있어요.
                </Notice>
              )}
              {notice === "energy" && (
                <Notice key="n" tone="energy" title="에너지가 모자라요" actions={<Button variant="primary">에너지 채우기</Button>}>
                  한 번 보내는 데 1이 필요해요. 지금은 0이에요.
                </Notice>
              )}
              {notice === "info" && <Notice key="i" tone="info" title="새 장소가 열렸어요">정원으로 갈 수 있어요.</Notice>}
              {notice === "done" && <Notice key="d" tone="done" title="저장했어요" />}
            </AnimatePresence>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-st-name">작업 카드</h2>
          <div className="flex flex-wrap gap-2">
            {["working", "done", "failed"].map((t) => (
              <Chip key={t} selected={job === t} onClick={() => setJob(t)}>{t}</Chip>
            ))}
          </div>
          <div className="flex min-h-[64px]">
            <JobCard
              status={job}
              title={job === "working" ? "장면을 그리는 중" : job === "done" ? "장면이 완성됐어요" : "그리지 못했어요"}
              detail={job === "working" ? "1분쯤 걸려요" : job === "done" ? "눌러서 보기" : "에너지는 돌려드렸어요 · 다시 그리기"}
              onOpen={() => setJob("working")}
              onRetry={() => setJob("working")}
            />
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-st-name">오버레이</h2>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => { setMode(undefined); setPanel("auto"); }}>화면 폭에 맞춰 열기</Button>
            <Button onClick={() => { setMode("sheet"); setPanel("sheet"); }}>바텀 시트로</Button>
            <Button onClick={() => { setMode("panel"); setPanel("panel"); }}>옆 패널로</Button>
          </div>
        </section>
      </div>

      <Overlay open={!!panel} onClose={() => setPanel(null)} title="관계 보기" forceMode={mode}
        footer={<Button variant="primary" block onClick={() => setPanel(null)}>확인</Button>}>
        {["지금 단계 — 지인", "다섯 가지 마음", "이번 턴의 변화", "다음 단계까지", "함께한 시간"].map((t) => (
          <Overlay.Item key={t} className="mt-2.5 p-3.5 rounded-st-2 border border-stage-line bg-stage-surface/60">
            <p className="text-st-ui font-bold">{t}</p>
            <p className="mt-1 text-st-meta text-stage-tx1">차례로 올라오는 항목입니다. 내용은 5단계에서 채웁니다.</p>
          </Overlay.Item>
        ))}
      </Overlay>
    </div>
  );
}
