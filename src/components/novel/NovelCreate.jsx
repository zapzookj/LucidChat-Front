import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { fetchPersonaCards, fetchProfile } from "../../api/PersonaApi";
import { novelApi, novelError } from "../../api/novelApi";
import { imageSrc } from "../../design/image";
import { Busy, Face, Icon, Stage, Toast } from "./NovelUi";

/** [이야기 · docs/76] 새 이야기 — 세계관 → 주인공 → 인물 → 스토리 라인(직접 쓰기 · AI로 살 붙이기 · AI 제안 3개). */
const MAX_CAST = 15; // 서버(NovelCastingService.MAX_CAST)와 같은 값
const PARTS = [["LEAD", "주연"], ["SUPPORT", "조연"]]; // 고르지 않은 인물은 AI가 정한다
const MAX_LINE = 6000; // 서버(NovelService.MAX_LINE)와 같은 값
const MAX_TONE = 600; // 서버(NovelService.MAX_TONE)와 같은 값
// 누르면 글칸에 들어가는 보기일 뿐이다. 분류가 아니라서 고쳐 쓰거나 섞거나 새로 적어도 된다
const TONES = ["천천히 가까워지는 로맨스", "압도적으로 강한 주인공", "웃긴 일이 끊이지 않게", "따뜻하고 잔잔하게", "누구도 믿을 수 없는 긴장감", "초반은 가볍게, 갈수록 무겁게"];

/** 고른 기획을 스토리 라인 글로 옮긴다 — 살 붙이기가 이 뼈대를 그대로 따른다. */
const toLine = (p) => [`${p.t}. ${p.s}`, p.q && `질문: ${p.q}`, ...(p.parts || []).map((x, i) => `${i + 1}부 ${x.name}: ${x.text}`)].filter(Boolean).join("\n");

/** 4부 구성. 결말은 쓰지 말라고 서버가 AI에게 일러둔다. 예전 초안에는 부 구성이 없다. */
const Parts = ({ list }) => list?.length > 0 && <span className="parts">{list.map((x, i) => <span key={i}><b>{i + 1}부</b><span><strong>{x.name}</strong> {x.text}</span></span>)}</span>;

/** 오래 걸리는 일은 얼마나 걸리는지, 지금 무엇을 하는지 알린다. */
const WAIT = {
  pitch: ["주인공과 세계를 읽고 있어요", "주인공에게 무슨 일이 닥칠지 정하고 있어요", "1부에서 4부까지 판을 짜고 있어요", "거의 다 됐어요"],
  fix: ["부탁한 곳을 찾고 있어요", "앞뒤가 이어지게 고치고 있어요", "고친 줄거리를 옮겨 적고 있어요", "거의 다 됐어요"],
  rich: ["메모를 읽고 뼈대를 세우고 있어요", "부마다 무엇이 달라지는지 정하고 있어요", "결말까지 줄거리를 쓰고 있어요", "거의 다 됐어요"],
};
function Waiting({ kind }) {
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((x) => Math.min(x + 1, 3)), 22000); return () => clearInterval(t); }, []);
  return <p className="nwait" role="status">{WAIT[kind][i]}<Busy /><small>장편 한 편의 줄거리라 1~2분 걸려요.</small></p>;
}

/** 새로 준 힘이 없으면 칸을 내지 않는다. 있던 것을 지우는 동안에는 빈칸으로 남는다. */
const fit = (r) => ({ ...r, power: r.power?.trim() || null });

const DRAFT = "lc.novel.draft2"; // 2: 주인공이 생겼다. 예전 초안의 줄거리는 주인공 없이 짠 것이라 이어 쓰지 않는다
const NOBODY = { name: "", age: "", who: "", want: "" };
const GENDER = { FEMALE: "여성. ", MALE: "남성. " };

/** 불러올 수 있는 내 페르소나. 프로필은 카드의 사본일 때가 많아 이름과 소개가 같으면 하나만 둔다. */
async function myPersonas() {
  const [p, c] = await Promise.all([fetchProfile().catch(() => null), fetchPersonaCards().catch(() => null)]);
  const seen = new Set();
  return [p, ...(c?.cards || [])].filter((x) => x?.personaText?.trim() && !seen.has(`${x.name}|${x.personaText}`) && seen.add(`${x.name}|${x.personaText}`));
}

const readDraft = () => { try { return JSON.parse(window.sessionStorage.getItem(DRAFT)) || {}; } catch { return {}; } };

export default function NovelCreate() {
  const nav = useNavigate();
  const loc = useLocation();
  const [d0] = useState(readDraft); // 뒤로 가거나 새로 고쳐도 적던 것이 남는다(이 탭에서만)
  const [worlds, setWorlds] = useState(null);
  const [w, setW] = useState(d0.w || null);
  const [ids, setIds] = useState(d0.ids || []);
  const [parts, setParts] = useState(d0.parts || {}); // 캐릭터 id → LEAD | SUPPORT
  const [hero, setHero] = useState({ ...NOBODY, ...d0.hero });
  const [heroes, setHeroes] = useState(d0.heroes || null); // AI가 낸 후보 3명
  const [mine, setMine] = useState([]);
  const [line, setLine] = useState(d0.line && d0.line !== d0.picked ? d0.line : "");
  const [tone, setTone] = useState(d0.tone || "");
  const [picked, setPicked] = useState(d0.picked || ""); // 방금 고른 제안의 줄거리. 뒤에 벌어질 일이 적혀 있어 글칸에는 넣지 않는다
  const [rich, setRich] = useState(d0.rich ? { src: d0.line || d0.picked, asked: d0.tone || "", ...d0.rich } : null);
  const [pitches, setPitches] = useState(d0.pitches || null);
  const [vers, setVers] = useState(d0.vers || { back: [], fwd: [] }); // 고치기 전 글들. AI가 다시 써도 내가 고친 글이 남는다
  const [fix, setFix] = useState(d0.fix || "");
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState("");
  const [toast, setToast] = useState(null);
  const [err, setErr] = useState("");
  const seq = useRef(0); // 기다리다 그만두면 늦게 온 답을 버린다

  // 단계는 브라우저 기록에 둔다 — 뒤로 가기가 한 단계씩 듣는다
  const asked = loc.state?.step || "world";
  const badAge = !!hero.age.trim() && !/^[1-9]\d{0,3}$/.test(hero.age.trim());
  const step = !w || asked === "world" ? "world" : !hero.who.trim() || badAge ? "hero" : (asked === "rich" && !rich) || (asked === "pitch" && !pitches) ? "line" : asked;
  const setStep = (x) => nav("/novel/new", { state: { step: x } });
  // 주인공을 비운 채 뒤 단계로 온 기록은 고쳐 둔다 — 그대로 두면 첫 글자를 치는 순간 뒤 단계로 튄다
  useEffect(() => { if (step === "hero" && asked !== "hero") nav("/novel/new", { replace: true, state: { step: "hero" } }); }, [step, asked, nav]);

  const load = () => novelApi.worlds().then((l) => { setWorlds(l); setErr(""); }).catch((e) => setErr(novelError(e, "세계관을 불러오지 못했어요.")));
  useEffect(() => { load(); myPersonas().then(setMine); }, []);
  useEffect(() => { document.querySelector(".nv .write h2")?.focus({ preventScroll: true }); document.querySelector(".nv .write")?.scrollTo(0, 0); }, [step]);
  useEffect(() => () => { seq.current += 1; }, []);
  // 기다리던 화면을 떠나면 그 요청은 잊는다
  useEffect(() => () => { seq.current += 1; setBusy(""); }, [loc.key]);
  useEffect(() => {
    try { window.sessionStorage.setItem(DRAFT, JSON.stringify({ w, ids, parts, hero, heroes, line, tone, picked, rich, vers, fix, pitches })); } catch { /* 저장 못 해도 화면은 돈다 */ }
  }, [w, ids, parts, hero, heroes, line, tone, picked, rich, vers, fix, pitches]);

  const cast = w ? w.cast.filter((c) => ids.includes(c.id)) : [];
  const recast = () => { setRich(null); setPitches(null); setPicked(""); }; // 주인공이나 인물, 비중이 바뀌면 전에 짠 줄거리는 맞지 않는다
  const be = (x, show) => {
    recast();
    setHero((h) => ({ ...h, ...x }));
    if (show) document.getElementById("nv-hgo")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); // 채워진 칸이 후보 아래, 화면 밖에 있다
  };

  const count = (p) => cast.filter((c) => parts[c.id] === p).length;
  const free = cast.length - count("LEAD") - count("SUPPORT");
  const base = () => ({ worldKind: w.kind, worldRef: w.ref, characterIds: ids, parts: Object.fromEntries(cast.filter((c) => parts[c.id]).map((c) => [c.id, parts[c.id]])),
    hero: { name: hero.name.trim(), age: Number(hero.age) || null, who: hero.who.trim(), want: hero.want.trim() }, tone: tone.trim() });
  const act = async (name, fn) => {
    if (busy) return;
    const my = ++seq.current;
    setBusy(name);
    if (name !== "pitch" && ["pitch", "rich"].includes(step)) document.querySelector(".nv .write")?.scrollTo({ top: 0, behavior: "smooth" }); // 기다림 안내가 맨 위에 있다
    try { await fn(() => my === seq.current); } catch (e) { if (my === seq.current) setToast({ text: novelError(e) }); } finally { if (my === seq.current) setBusy(""); }
  };
  const suggest = () => act("hero", async (on) => { const r = await novelApi.heroes(base()); if (on()) setHeroes(r.heroes); });
  // src = 살을 붙이기 전의 글, asked = 그때 적은 분위기. 같은 제안을 다시 누르면 새로 쓰지 않고 이어서 본다
  const keep = (v) => ({ back: rich ? [...v.back, ...[...v.fwd].reverse(), rich].slice(-8) : [], fwd: [] }); // 새 글이 오면 지금까지의 글은 모두 '이전 글'이 된다
  const same = (text) => rich?.src === text && rich.asked === tone.trim();
  const enrich = (text) => act("rich", async (on) => { const r = await novelApi.enrich({ ...base(), line: text }); if (!on()) return; setRich({ ...fit(r), src: text, asked: tone.trim() }); setVers(keep); setFix(""); setAll(false); setStep("rich"); });
  const swap = (r) => { setVers(keep); setRich({ ...fit(r), src: rich.src, asked: rich.asked }); };
  const rewrite = () => act("rich", async (on) => { const r = await novelApi.enrich({ ...base(), tone: rich.tone ?? tone, line: rich.src || line || rich.rich }); if (on()) swap(r); });
  const mend = () => act("fix", async (on) => {
    const r = await novelApi.enrich({ ...base(), tone: rich.tone ?? tone, line: rich.rich, fix: fix.trim(), title: rich.title, blurb: rich.blurb, question: rich.question, power: rich.power, meRole: rich.meRole, wants: rich.wants });
    if (on()) { swap(r); setFix(""); }
  });
  const turn = (from, to) => { setVers((v) => ({ ...v, [from]: v[from].slice(0, -1), [to]: [...v[to], rich] })); setRich(vers[from].at(-1)); setTimeout(() => { if (!document.activeElement?.closest(".vers")) document.querySelector(".vers button")?.focus(); }, 60); };
  const choose = (p) => { const t = toLine(p); if (same(t)) { setStep("rich"); return; } setPicked(t); enrich(t); };
  const propose = () => act("pitch", async (on) => {
    const old = pitches || [];
    const r = await novelApi.pitches({ ...base(), seen: old.map((p) => `${p.t}: ${p.s}`) });
    if (!on()) return;
    setPitches([...old, ...r.pitches]);
    if (step !== "pitch") setStep("pitch");
    if (old.length) setTimeout(() => { const el = document.getElementById(`nv-p${old.length}`)?.closest("button"); el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: "center", behavior: "smooth" }); }, 60); // 새로 나온 이야기로 데려간다
  });
  const make = (extra) => act("make", async (on) => {
    const r = await novelApi.make({ ...base(), ...extra });
    try { window.sessionStorage.removeItem(DRAFT); } catch { /* 무해 */ }
    if (on()) nav(`/novel/${r.id}`, { replace: true });
  });

  const back = () => (loc.state?.step ? nav(-1) : nav("/novel"));
  const Steps = () => (
    <div className="steps">
      {step === "world" ? <span className="now" aria-current="step">세계관</span> : <span><Icon k="check" />세계관 · {w.name}</span>}
      {step !== "world" && (step === "hero" ? <span className="now" aria-current="step">주인공</span> : <span><Icon k="check" />주인공{hero.name.trim() && ` · ${hero.name.trim()}`}</span>)}
      {!["world", "hero"].includes(step) && (step === "cast" ? <span className="now" aria-current="step">인물</span> : <span><Icon k="check" />인물 · {ids.length}명</span>)}
      {!["world", "hero", "cast"].includes(step) && <span className="now" aria-current="step">스토리 라인</span>}
    </div>
  );

  return (
    <>
      <Stage view="write" bg={w?.img ? imageSrc(w.img, 1280) : ""} top={<><button type="button" className="ib" aria-label="뒤로" onClick={back}><Icon k="back" /></button><div className="head"><b>새 이야기</b></div></>}>
        <div className="write"><div className={`in ${["world", "cast"].includes(step) ? "wide" : step === "pitch" ? "wide three" : ""}`}>
          <Steps />
          {step === "world" && <>
            <h2 tabIndex={-1}>어느 세계의 이야기인가요?</h2>
            <p className="lead">이 세계에서 내가 주인공이 되는 이야기를 써요.</p>
            {err && <p className="err">{err} <button type="button" className="btn g" onClick={load}>다시 불러오기</button></p>}
            {!worlds && !err && <p className="lead">불러오는 중<Busy /></p>}
            {worlds?.length === 0 && <p className="lead">인물과 장소가 있는 세계관이 아직 없어요. 스튜디오에서 만들 수 있어요. <button type="button" className="btn g" onClick={() => nav("/studio/world")}>세계관 만들러 가기</button></p>}
            <div className="grid">{worlds?.map((x) => (
              <button type="button" className="wcard" key={`${x.kind}-${x.ref}`} style={x.img ? { backgroundImage: `url("${imageSrc(x.img, 480)}")` } : undefined}
                onClick={() => {
                  if (w?.kind !== x.kind || w?.ref !== x.ref) { setIds(x.cast.slice(0, MAX_CAST).map((c) => c.id)); setParts({}); setHeroes(null); setHero(NOBODY); recast(); }
                  setW(x);
                  setStep("hero");
                }}>
                <b>{x.name}</b><small>{x.tagline ? `${x.tagline.slice(0, 48)}${x.tagline.length > 48 ? "…" : ""} · ` : ""}{x.cast.length}명</small>
              </button>))}
            </div>
          </>}
          {step === "hero" && <>
            <h2 tabIndex={-1}>주인공은 누구인가요?</h2>
            <p className="lead">내가 이 사람이 되어 움직여요. 줄거리도 이 사람을 따라가요.</p>
            {mine.length > 0 && <><div className="f">내 페르소나에서 불러오기</div>
              <div className="ps" role="group" aria-label="내 페르소나">{mine.map((p) => { const who = `${GENDER[p.gender] || ""}${p.personaText.trim()}`, on = hero.name === p.name && hero.who === who; return (
                <button type="button" key={p.personaId} className={`mine ${on ? "on" : ""}`} aria-pressed={on} disabled={!!busy} onClick={() => be({ name: p.name, age: p.age ? String(p.age) : "", who, want: "" })}>
                  <Face name={p.name} /><b>{p.name}</b><small>{p.personaText}</small></button>); })}</div></>}
            <div className="or first"><p>떠오르는 사람이 없으면 AI가 이 세계에 어울리는 주인공을 세워요.</p>
              <button type="button" className="btn s" disabled={!!busy} onClick={suggest}>{busy === "hero" ? <>떠올리는 중<Busy /></> : heroes ? "다른 주인공 3명 더" : "AI가 만든 주인공 3명 보기"}</button></div>
            <p className="sr" role="status">{busy === "hero" ? "주인공 후보를 떠올리는 중이에요." : heroes ? `주인공 후보 ${heroes.length}명이 나왔어요: ${heroes.map((h) => h.name).join(", ")}` : ""}</p>
            {heroes && <div className="opts heroes" role="group" aria-label="주인공 후보">{heroes.map((h) => { const on = hero.name === h.name && hero.who === h.who; return (
              <button type="button" className={`opt ${on ? "rec" : ""}`} key={h.name} aria-pressed={on} disabled={!!busy} onClick={() => be({ name: h.name, age: h.age ? String(h.age) : "", who: h.who, want: h.want || "" }, true)}>
                <b>{h.name}{h.age ? `, ${h.age}세` : ""}</b><span>{h.who}</span>{h.want && <span>바라는 것: {h.want}</span>}</button>); })}</div>}
            <div className="two">
              <div><label className="f" htmlFor="nv-hn">이름</label><input className="ti1" id="nv-hn" maxLength={30} autoComplete="off" readOnly={!!busy} value={hero.name} placeholder="비워 두면 닉네임을 써요" onChange={(e) => be({ name: e.target.value })} /></div>
              <div><label className="f" htmlFor="nv-ha">나이 (선택)</label><input className="ti1" id="nv-ha" inputMode="numeric" maxLength={4} autoComplete="off" readOnly={!!busy} value={hero.age} aria-invalid={badAge} aria-describedby={badAge ? "nv-hae" : undefined} onChange={(e) => be({ age: e.target.value })} /></div>
            </div>
            {badAge && <p className="err" id="nv-hae" role="alert">나이는 숫자로 적어 주세요.</p>}
            <label className="f" htmlFor="nv-hw">어떤 사람인가요?</label>
            <textarea className="ta" id="nv-hw" maxLength={2500} readOnly={!!busy} value={hero.who} onChange={(e) => be({ who: e.target.value })} placeholder="예: 스승의 약방을 물려받은 약사. 빚 때문에 약방을 빼앗길 처지다." />
            <label className="f" htmlFor="nv-ht">무엇을 바라나요? (선택)</label>
            <input className="ti1" id="nv-ht" maxLength={200} autoComplete="off" readOnly={!!busy} value={hero.want} placeholder="예: 스승이 왜 사라졌는지 알고 싶다" onChange={(e) => be({ want: e.target.value })} />
            <div className="foot" id="nv-hgo"><button type="button" className="btn p" disabled={!hero.who.trim() || badAge || !!busy} onClick={() => setStep("cast")}>다음</button></div>
          </>}
          {step === "cast" && <>
            <h2 tabIndex={-1}>누가 나오나요?</h2>
            <p className="lead">{w.cast.length > MAX_CAST ? `${MAX_CAST}명까지 고를 수 있어요. ` : ""}모두 나오는 건 아니고, AI가 이 가운데 이야기에 필요한 사람만 써요. 꼭 나왔으면 하는 인물은 주연이나 조연으로 정해 주세요.</p>
            <div className="whos big" role="group" aria-label="인물">{w.cast.map((c) => { const on = ids.includes(c.id); return (
              <div key={c.id} className={`pk ${on ? "on" : ""}`}>
                <button type="button" className="nm" aria-pressed={on} disabled={!on && ids.length >= MAX_CAST}
                  onClick={() => { recast(); setIds((l) => (on ? l.filter((x) => x !== c.id) : [...l, c.id])); }}>
                  <Face cast={c} /><span><b>{c.name}</b><small>{c.role}</small></span>
                </button>
                {on && <span className="pt" role="group" aria-label={`${c.name}의 비중`}>{PARTS.map(([k, t]) => (
                  <button type="button" key={k} className={parts[c.id] === k ? "on" : ""} aria-pressed={parts[c.id] === k}
                    onClick={() => { recast(); setParts((p) => ({ ...p, [c.id]: p[c.id] === k ? undefined : k })); }}>{t}</button>))}</span>}
              </div>); })}
            </div>
            <p className="note" role="status">{cast.length}명 골랐어요{count("LEAD") > 0 && ` · 주연 ${count("LEAD")}명`}{count("SUPPORT") > 0 && ` · 조연 ${count("SUPPORT")}명`}{free > 0 && free < cast.length && ` · 나머지 ${free}명은 AI가 정해요`}{free > 0 && free === cast.length && " · 주연과 조연은 AI가 정해요"}</p>
            <div className="foot"><button type="button" className="btn p" disabled={!ids.length} onClick={() => setStep("line")}>다음</button></div>
          </>}
          {step === "line" && <>
            <h2 tabIndex={-1}>{hero.name.trim() ? `${hero.name.trim()}에게` : "주인공에게"} 어떤 일이 벌어지나요?</h2>
            <p className="lead">큰 사건 몇 개만 적어도 돼요. AI가 4부짜리 장편으로 뼈대를 세우고, 내가 지나온 길에 맞춰 써 나가요.</p>
            <label className="sr" htmlFor="nv-line">스토리 라인</label>
            <textarea className="ta" id="nv-line" readOnly={!!busy} maxLength={MAX_LINE} value={line} onChange={(e) => setLine(e.target.value)} placeholder="예: 축제를 앞두고 한 사람이 사라진다. 모두가 조금씩 거짓말을 하고 있다." />
            <label className="f" htmlFor="nv-tone">어떤 분위기였으면 하나요? (선택)</label>
            <textarea className="ta short" id="nv-tone" readOnly={!!busy} maxLength={MAX_TONE} value={tone} onChange={(e) => setTone(e.target.value)} placeholder="비워 두면 이 세계와 인물에 어울리게 AI가 정해요" />
            <div className="tones" role="group" aria-label="분위기 보기">{TONES.map((t) => { const bits = tone.split(",").map((x) => x.trim()).filter(Boolean), on = bits.includes(t); return (
              <button type="button" key={t} className={on ? "on" : ""} aria-pressed={on} disabled={!!busy || (!on && tone.length + t.length + 2 > MAX_TONE)}
                onClick={() => setTone(on ? bits.filter((x) => x !== t).join(", ") : tone.trim() ? `${tone.trim().replace(/,$/, "")}, ${t}` : t)}>{t}</button>); })}</div>
            <div className="act2">
              <button type="button" className="btn p" disabled={!line.trim() || !!busy} onClick={() => (same(line) ? setStep("rich") : enrich(line))}>{busy === "rich" ? <>살 붙이는 중<Busy /></> : "AI로 살 붙이기"}</button>
              <button type="button" className="btn s" disabled={!line.trim() || !!busy} onClick={() => make({ line })}>내 글 그대로 쓰기</button>
            </div>
            <div className="or"><p>떠오르는 게 없으면, 이 주인공에게 벌어질 만한 이야기를 골라 보세요.</p>
              <div className="act2">{pitches?.length > 0 && <button type="button" className="btn s" disabled={!!busy} onClick={() => setStep("pitch")}>앞에서 본 이야기 {pitches.length}개</button>}
                <button type="button" className="btn s" disabled={!!busy} onClick={propose}>{busy === "pitch" ? <>이야기를 떠올리는 중<Busy /></> : pitches?.length > 0 ? "새 이야기 3개 더 보기" : "AI가 만든 이야기 3개 보기"}</button></div></div>
            {(busy === "rich" || busy === "pitch") && <Waiting key={busy} kind={busy} />}
          </>}
          {step === "pitch" && <>
            <h2 tabIndex={-1}>{hero.name.trim() || "주인공"}의 이야기로 쓸 수 있는 장편이에요</h2>
            <p className="lead">하나를 고르면 AI가 처음부터 결말까지 줄거리를 채워요. 고른 뒤에도 고칠 수 있어요.</p>
            {busy === "rich" && <Waiting kind="rich" />}
            <div className="pitches">{pitches.map((p, i) => { const on = (busy === "rich" ? picked : rich?.src) === toLine(p); return (
              <button type="button" className={`pitch ${on ? "on" : ""}`} key={i} aria-pressed={on} aria-labelledby={`nv-p${i}`} aria-describedby={`nv-s${i}`} disabled={!!busy} onClick={() => choose(p)}><b id={`nv-p${i}`}>{p.t}</b><em>{p.tag}</em><p id={`nv-s${i}`}>{p.s}</p>{p.q && <span className="q">{p.q}</span>}</button>); })}</div>
            {busy === "pitch" && <Waiting kind="pitch" />}
            <button type="button" className="btn g" disabled={!!busy} onClick={propose}>{busy === "pitch" ? <>새로 떠올리는 중<Busy /></> : "다른 이야기 3개 더"}</button>
          </>}
          {step === "rich" && <>
            <h2 tabIndex={-1}>이런 이야기가 됐어요</h2>
            <p className="lead">결말까지 짜 뒀지만 여기서는 첫머리와 큰 구성만 보여 드려요. 나머지는 이야기 안에서 열려요.</p>
            {(busy === "rich" || busy === "fix") && <Waiting key={busy} kind={busy} />}
            <p className="sr" role="status">{!busy && rich.note}</p>
            {!busy && (rich.note || vers.back.length > 0 || vers.fwd.length > 0) && <div className="vers">
              {rich.note && <p>{rich.note}</p>}
              {vers.back.length > 0 && <button type="button" className="btn g" onClick={() => turn("back", "fwd")}>이전 글로</button>}
              {vers.fwd.length > 0 && <button type="button" className="btn g" onClick={() => turn("fwd", "back")}>다음 글로</button>}
            </div>}
            <label className="f" htmlFor="nv-title">제목</label>
            <input className="ti1" id="nv-title" readOnly={!!busy} maxLength={60} value={rich.title} onChange={(e) => setRich({ ...rich, title: e.target.value })} />
            <label className="f" htmlFor="nv-blurb">이야기의 첫머리</label>
            <textarea className="ta fit" id="nv-blurb" readOnly={!!busy} maxLength={1000} style={{ minHeight: 172 }} value={rich.blurb} onChange={(e) => setRich({ ...rich, blurb: e.target.value })} />
            {rich.question != null && <><label className="f" htmlFor="nv-q">이야기를 끌고 가는 질문</label>
              <textarea className="ta short" id="nv-q" readOnly={!!busy} maxLength={300} value={rich.question} onChange={(e) => setRich({ ...rich, question: e.target.value })} /></>}
            {rich.tone != null && <><label className="f" htmlFor="nv-rtone">분위기</label>
              <textarea className="ta fit" id="nv-rtone" readOnly={!!busy} maxLength={MAX_TONE} value={rich.tone} onChange={(e) => setRich({ ...rich, tone: e.target.value })} /></>}
            {rich.power != null && <><label className="f" htmlFor="nv-power">{hero.name.trim() || "주인공"}의 힘</label>
              <textarea className="ta short" id="nv-power" readOnly={!!busy} maxLength={400} value={rich.power} onChange={(e) => setRich({ ...rich, power: e.target.value })} /></>}
            {rich.teaser?.length > 0 && <><div className="f">전체 구성</div><div className="pitch still"><Parts list={rich.teaser} /></div></>}
            <button type="button" className="btn g" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "전체 줄거리 접기" : "전체 줄거리 보고 고치기 (결말 포함)"}</button>
            {all && <><label className="sr" htmlFor="nv-rich">전체 줄거리</label><textarea className="ta" id="nv-rich" readOnly={!!busy} maxLength={MAX_LINE} style={{ minHeight: 420 }} value={rich.rich} onChange={(e) => setRich({ ...rich, rich: e.target.value })} /></>}
            {rich.wants?.length > 0 && <><div className="f">이야기에 나오는 사람들이 바라는 것</div>
            <div className="wants">{cast.filter((c) => rich.wants.some((x) => x.who === c.key)).map((c) => <div className="pp" key={c.id}><Face cast={c} /><div><b>{c.name}</b><p>{rich.wants.find((x) => x.who === c.key)?.want || c.want}</p></div></div>)}</div></>}
            <label className="f" htmlFor="nv-fix">바꾸고 싶은 점이 있나요? (선택)</label>
            <textarea className="ta short" id="nv-fix" readOnly={!!busy} maxLength={1000} value={fix} onChange={(e) => setFix(e.target.value)} placeholder="예: 2부에서 둘이 더 자주 부딪쳤으면 좋겠어. 분위기는 조금 더 밝게." />
            <div className="act2"><button type="button" className="btn s" disabled={!!busy || !fix.trim()} onClick={mend}>{busy === "fix" ? <>고치는 중<Busy /></> : "말한 대로 고치기"}</button></div>
            <div className="foot">
              <button type="button" className="btn p" disabled={!!busy || !rich.title.trim()} onClick={() => make({ title: rich.title.trim(), line: rich.rich, blurb: rich.blurb, meRole: rich.meRole, wants: rich.wants, tone: rich.tone ?? tone, question: rich.question, power: rich.power ?? "" })}>{busy === "make" ? <>시작하는 중<Busy /></> : "이 이야기로 시작"}</button>
              <button type="button" className="btn s" disabled={!!busy} onClick={rewrite}>{busy === "rich" ? <>다시 쓰는 중<Busy /></> : "줄거리 새로 쓰기"}</button>
            </div>
          </>}
        </div></div>
      </Stage>
      <Toast toast={toast} onDone={() => setToast(null)} />
    </>
  );
}
