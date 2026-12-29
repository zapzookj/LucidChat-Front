import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { novelApi, novelError } from "../../api/novelApi";
import { imageSrc } from "../../design/image";
import { Busy, Face, Icon, Stage, Toast } from "./NovelUi";

/** [이야기 · docs/76] 새 이야기 — 세계관 → 인물 → 스토리 라인(직접 쓰기 · AI로 살 붙이기 · AI 제안 3개). */
const MAX_CAST = 6;

const DRAFT = "lc.novel.draft";
const readDraft = () => { try { return JSON.parse(window.sessionStorage.getItem(DRAFT)) || {}; } catch { return {}; } };

export default function NovelCreate() {
  const nav = useNavigate();
  const loc = useLocation();
  const [d0] = useState(readDraft); // 뒤로 가거나 새로 고쳐도 적던 것이 남는다(이 탭에서만)
  const [worlds, setWorlds] = useState(null);
  const [w, setW] = useState(d0.w || null);
  const [ids, setIds] = useState(d0.ids || []);
  const [me, setMe] = useState(d0.me || "");
  const [line, setLine] = useState(d0.line || "");
  const [rich, setRich] = useState(d0.rich || null);
  const [pitches, setPitches] = useState(d0.pitches || null);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState("");
  const [toast, setToast] = useState(null);
  const [err, setErr] = useState("");
  const seq = useRef(0); // 기다리다 그만두면 늦게 온 답을 버린다

  // 단계는 브라우저 기록에 둔다 — 뒤로 가기가 한 단계씩 듣는다
  const asked = loc.state?.step || "world";
  const step = !w || (asked === "rich" && !rich) || (asked === "pitch" && !pitches) ? (w && asked !== "world" ? "line" : "world") : asked;
  const setStep = (x) => nav("/novel/new", { state: { step: x } });

  const load = () => novelApi.worlds().then((l) => { setWorlds(l); setErr(""); }).catch((e) => setErr(novelError(e, "세계관을 불러오지 못했어요.")));
  useEffect(() => { load(); }, []);
  useEffect(() => { document.querySelector(".nv .write h2")?.focus({ preventScroll: true }); document.querySelector(".nv .write")?.scrollTo(0, 0); }, [step]);
  useEffect(() => () => { seq.current += 1; }, []);
  // 기다리던 화면을 떠나면 그 요청은 잊는다
  useEffect(() => () => { seq.current += 1; setBusy(""); }, [loc.key]);
  useEffect(() => {
    try { window.sessionStorage.setItem(DRAFT, JSON.stringify({ w, ids, me, line, rich, pitches })); } catch { /* 저장 못 해도 화면은 돈다 */ }
  }, [w, ids, me, line, rich, pitches]);

  const cast = w ? w.cast.filter((c) => ids.includes(c.id)) : [];
  const base = () => ({ worldKind: w.kind, worldRef: w.ref, characterIds: ids, meName: me.trim() });
  const act = async (name, fn) => {
    if (busy) return;
    const my = ++seq.current;
    setBusy(name);
    try { await fn(() => my === seq.current); } catch (e) { if (my === seq.current) setToast({ text: novelError(e) }); } finally { if (my === seq.current) setBusy(""); }
  };
  const enrich = (text) => act("rich", async (on) => { const r = await novelApi.enrich({ ...base(), line: text }); if (!on()) return; setRich(r); setAll(false); if (step !== "rich") setStep("rich"); });
  const propose = () => act("pitch", async (on) => { const r = await novelApi.pitches(base()); if (!on()) return; setPitches(r.pitches); if (step !== "pitch") setStep("pitch"); });
  const make = (extra) => act("make", async (on) => {
    const r = await novelApi.make({ ...base(), ...extra });
    try { window.sessionStorage.removeItem(DRAFT); } catch { /* 무해 */ }
    if (on()) nav(`/novel/${r.id}`, { replace: true });
  });

  const back = () => (loc.state?.step ? nav(-1) : nav("/novel"));
  const Steps = () => (
    <div className="steps">
      {step === "world" ? <span className="now" aria-current="step">세계관</span> : <span><Icon k="check" />세계관 · {w.name}</span>}
      {step !== "world" && (step === "cast" ? <span className="now" aria-current="step">인물</span> : <span><Icon k="check" />인물 · {ids.length}명</span>)}
      {!["world", "cast"].includes(step) && <span className="now" aria-current="step">스토리 라인</span>}
    </div>
  );

  return (
    <>
      <Stage view="write" bg={w?.img ? imageSrc(w.img, 1280) : ""} top={<><button type="button" className="ib" aria-label="뒤로" onClick={back}><Icon k="back" /></button><div className="head"><b>새 이야기</b></div></>}>
        <div className="write"><div className={`in ${["world", "cast"].includes(step) ? "wide" : ""}`}>
          <Steps />
          {step === "world" && <>
            <h2 tabIndex={-1}>어느 세계의 이야기인가요?</h2>
            <p className="lead">세계관을 고르면 그곳의 인물들로 한 편의 이야기를 써요.</p>
            {err && <p className="err">{err} <button type="button" className="btn g" onClick={load}>다시 불러오기</button></p>}
            {!worlds && !err && <p className="lead">불러오는 중<Busy /></p>}
            {worlds?.length === 0 && <p className="lead">인물과 장소가 있는 세계관이 아직 없어요. 스튜디오에서 만들 수 있어요. <button type="button" className="btn g" onClick={() => nav("/studio/world")}>세계관 만들러 가기</button></p>}
            <div className="grid">{worlds?.map((x) => (
              <button type="button" className="wcard" key={`${x.kind}-${x.ref}`} style={x.img ? { backgroundImage: `url("${imageSrc(x.img, 480)}")` } : undefined}
                onClick={() => {
                  if (w?.kind !== x.kind || w?.ref !== x.ref) { setIds(x.cast.slice(0, MAX_CAST).map((c) => c.id)); setRich(null); setPitches(null); }
                  setW(x);
                  setStep("cast");
                }}>
                <b>{x.name}</b><small>{x.tagline ? `${x.tagline.slice(0, 48)}${x.tagline.length > 48 ? "…" : ""} · ` : ""}{x.cast.length}명</small>
              </button>))}
            </div>
          </>}
          {step === "cast" && <>
            <h2 tabIndex={-1}>누가 나오나요?</h2>
            <p className="lead">{w.cast.length > MAX_CAST ? `${MAX_CAST}명까지 고를 수 있어요. ` : ""}고른 인물은 내가 없는 곳에서도 저마다의 이유로 움직여요.</p>
            <div className="whos big" role="group" aria-label="인물">{w.cast.map((c) => { const on = ids.includes(c.id); return (
              <button type="button" key={c.id} className={on ? "on" : ""} aria-pressed={on} disabled={!on && ids.length >= MAX_CAST}
                onClick={() => setIds((l) => (on ? l.filter((x) => x !== c.id) : [...l, c.id]))}>
                <Face cast={c} /><span><b>{c.name}</b><small>{c.role}</small></span>
              </button>); })}
            </div>
            <label className="f" htmlFor="nv-me">이야기 속 내 이름 (선택)</label>
            <input className="ti1" id="nv-me" maxLength={30} value={me} placeholder="비워 두면 닉네임을 써요" onChange={(e) => setMe(e.target.value)} style={{ maxWidth: 360 }} />
            <div className="foot"><button type="button" className="btn p" disabled={!ids.length} onClick={() => setStep("line")}>다음</button></div>
          </>}
          {step === "line" && <>
            <h2 tabIndex={-1}>{w.name}에 어떤 일이 벌어지나요?</h2>
            <p className="lead">큰 사건 몇 개만 적어도 돼요. AI가 처음부터 끝까지 한 편의 이야기로 써 두고, 장마다 하나씩 열어 줘요.</p>
            <label className="sr" htmlFor="nv-line">스토리 라인</label>
            <textarea className="ta" id="nv-line" maxLength={2000} value={line} onChange={(e) => setLine(e.target.value)} placeholder="예: 축제를 앞두고 한 사람이 사라진다. 모두가 조금씩 거짓말을 하고 있다." />
            <div className="act2">
              <button type="button" className="btn p" disabled={!line.trim() || !!busy} onClick={() => enrich(line)}>{busy === "rich" ? <>살 붙이는 중<Busy /></> : "AI로 살 붙이기"}</button>
              <button type="button" className="btn s" disabled={!line.trim() || !!busy} onClick={() => make({ line })}>내 글 그대로 쓰기</button>
            </div>
            <div className="or"><p>떠오르는 게 없으면, 고른 인물들로 벌어질 만한 이야기를 골라 보세요.</p>
              <button type="button" className="btn s" disabled={!!busy} onClick={propose}>{busy === "pitch" ? <>인물들의 설정을 읽는 중<Busy /></> : "AI가 만든 이야기 3개 보기"}</button></div>
          </>}
          {step === "pitch" && <>
            <h2 tabIndex={-1}>이 인물들로 벌어질 만한 이야기예요</h2>
            <p className="lead">{busy === "rich" ? <>고른 이야기에 살을 붙이고 있어요<Busy /></> : "고른 뒤에도 고칠 수 있어요."}</p>
            {pitches.map((p) => (
              <button type="button" className="pitch" key={p.t} disabled={!!busy} onClick={() => { const t = `${p.t}. ${p.s}`; setLine(t); enrich(t); }}><b>{p.t}</b><em>{p.tag}</em><p>{p.s}</p><small>{p.why} 나온 이야기</small></button>))}
            <button type="button" className="btn g" disabled={!!busy} onClick={propose}>{busy === "pitch" ? <>새로 떠올리는 중<Busy /></> : "다른 이야기 3개 더"}</button>
          </>}
          {step === "rich" && <>
            <h2 tabIndex={-1}>이런 이야기가 됐어요</h2>
            <p className="lead">결말까지 써 뒀지만 여기서는 첫머리만 보여 드려요. 나머지는 이야기 안에서 열려요.</p>
            <label className="f" htmlFor="nv-title">제목</label>
            <input className="ti1" id="nv-title" maxLength={60} value={rich.title} onChange={(e) => setRich({ ...rich, title: e.target.value })} />
            <label className="f" htmlFor="nv-blurb">이야기의 첫머리</label>
            <textarea className="ta" id="nv-blurb" maxLength={1000} style={{ minHeight: 124 }} value={rich.blurb} onChange={(e) => setRich({ ...rich, blurb: e.target.value })} />
            <button type="button" className="btn g" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "전체 줄거리 접기" : "전체 줄거리 미리 보기"}</button>
            {all && <><label className="sr" htmlFor="nv-rich">전체 줄거리</label><textarea className="ta" id="nv-rich" maxLength={2000} style={{ minHeight: 160 }} value={rich.rich} onChange={(e) => setRich({ ...rich, rich: e.target.value })} /></>}
            <div className="f">인물들이 바라는 것</div>
            <div className="wants">{cast.map((c) => <div className="pp" key={c.id}><Face cast={c} /><div><b>{c.name}</b><p>{rich.wants.find((x) => x.who === c.key)?.want || c.want}</p></div></div>)}</div>
            <div className="foot">
              <button type="button" className="btn p" disabled={!!busy || !rich.title.trim()} onClick={() => make({ title: rich.title.trim(), line: rich.rich, blurb: rich.blurb, meRole: rich.meRole, wants: rich.wants })}>{busy === "make" ? <>시작하는 중<Busy /></> : "이 이야기로 시작"}</button>
              <button type="button" className="btn s" disabled={!!busy} onClick={() => enrich(line)}>{busy === "rich" ? <>다시 쓰는 중<Busy /></> : "AI로 다시 쓰기"}</button>
            </div>
          </>}
        </div></div>
      </Stage>
      <Toast toast={toast} onDone={() => setToast(null)} />
    </>
  );
}
