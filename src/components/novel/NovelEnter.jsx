import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { novelApi, novelError } from "../../api/novelApi";
import { Busy, Face, Icon, Stage } from "./NovelUi";
import { Personas, Ring } from "./NovelWho";
import { usePersonas } from "./usePersonas";
import { TIMES, WEIGHTS, byName, firstOf, jo, placeDim, placeImg, readWho, saveWho, shortName } from "./novelKit";
import { useMobile } from "./useMobile";

const TELL = { MAIN: "내 선택으로 결과가 갈려요", SUB: "곁에서 거들어요. 크게 흔들면 결과가 바뀌어요", EXTRA: "지켜봐요. 결과는 그대로예요" };
const KEYS = Object.keys(WEIGHTS);

/**
 * [이야기 · docs/76 10절] 들어가기 — 장면마다 누구로, 얼마나 나설지 고른다. 목업 컨펌 2026-12-29.
 * 까닭 제안(AI)이 늦거나 실패해도 들어가는 데는 지장이 없다. 비워 두면 서버가 정한다.
 */
export default function NovelEnter({ v, m, e, busy, sheetOpen, onBack, onStart }) {
  const mobile = useMobile();
  const hero = !!v.me?.hero;
  const [roles, setRoles] = useState(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("mine");
  const [ref, setRef] = useState(null); // "p:12" | "s" | "c:alice"
  const [w, setW] = useState(() => { const x = readWho(v.id).w; return KEYS.includes(x) ? x : "SUB"; });
  const [own, setOwn] = useState({}); // 사람마다 내가 고쳐 쓴 까닭
  const [useOwn, setUseOwn] = useState(false);
  const [ideas, setIdeas] = useState({}); // "p:12|SUB" → { list, i, busy, fail } · "c:alice" → { want, secret }
  const head = useRef(null);
  const pmRef = useRef(null); // 마지막에 고른 내 페르소나

  const pick = useCallback((r) => { setRef(r); if (!r.startsWith("c:")) pmRef.current = r; }, []);
  const load = useCallback(async () => {
    try {
      const all = await novelApi.roles(v.id);
      const x = hero ? { ...all, roles: all.roles.filter((r) => r.ref !== "s") } : all; // 주인공으로는 지도에서 바로 들어간다
      setRoles(x);
      setErr("");
      return x;
    } catch (x) { setErr(novelError(x)); return null; }
  }, [v.id, hero]);
  useEffect(() => {
    head.current?.focus({ preventScroll: true });
    Promise.resolve().then(load).then((x) => {
      const first = firstOf(x?.roles, v.id);
      if (first) pick(first);
    });
  }, [load, pick, v.id]);
  const who = usePersonas(roles || { slotUsed: 0, slotLimit: 1 }, load, pick);

  const cast = ref?.startsWith("c:") ? m.castOf(ref.slice(2)) : null;
  const role = cast ? { ref, key: ref, name: cast.name } : roles?.roles.find((r) => r.ref === ref);
  const name = role ? (cast ? shortName(role.name) : role.name) : "";
  const others = e.who.filter((k) => k !== cast?.key).map(m.castOf).filter(Boolean);

  /* ── 까닭 제안 ── */
  const slot = cast ? ref : `${ref}|${w}`;
  const idea = ideas[slot];
  const ask = useCallback((key, body, seen) => {
    setIdeas((p) => ({ ...p, [key]: { ...p[key], busy: true, fail: false } }));
    novelApi.hint(v.id, { ...body, seen }).then((h) => setIdeas((p) => {
      const list = [...(p[key]?.list || []), ...(h.reasons || [])];
      return { ...p, [key]: { ...h, list, i: seen?.length ? Math.min(seen.length, list.length - 1) : 0 } };
    })).catch(() => setIdeas((p) => ({ ...p, [key]: { ...p[key], busy: false, fail: true } })));
  }, [v.id]);
  const body = useMemo(() => ({ episodeKey: e.key, as: ref, weight: w }), [e.key, ref, w]);
  useEffect(() => {
    if (!ref || idea) return undefined;
    const t = setTimeout(() => ask(slot, body), 600); // 이것저것 눌러 보는 동안에는 부르지 않는다
    return () => clearTimeout(t);
  }, [ref, slot, idea, ask, body]);
  const mine = useOwn && own[ref] != null;
  const why = mine ? own[ref] : idea?.list?.[idea.i] || "";
  const other = () => {
    if (mine) { setUseOwn(false); return; }
    if (idea.i < idea.list.length - 1) setIdeas((p) => ({ ...p, [slot]: { ...idea, i: idea.i + 1 } }));
    else ask(slot, body, idea.list);
  };

  const place = m.placeOf(e.place);
  const enter = () => {
    saveWho(v.id, { ref: pmRef.current, w });
    onStart({ episodeKey: e.key, as: ref, weight: cast ? "MAIN" : w, reason: cast ? (idea?.secret ? `${idea.want} ¦ ${idea.secret}` : "") : why.trim() });
  };
  const turnW = (ev) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
    if (!d) return;
    ev.preventDefault();
    const n = KEYS[(KEYS.indexOf(w) + d + 3) % 3];
    setW(n);
    ev.currentTarget.parentNode.querySelector(`[data-w="${n}"]`)?.focus();
  };
  const know = role ? knows(m, e, role, name) : "";
  const wait = v.ripple && "앞에서 달라진 일이 이어져서, 다음 장을 여는 데 2분쯤 걸려요.";
  const pending = m.sides.some((s) => !s.kept);

  return (
    <>
      <Stage view="enter" bg={placeImg(place, e.time, 1920)} dim={placeDim(place, e.time)} time={e.time} sheetOpen={sheetOpen || !!who.sheet}
        top={<><button type="button" className="ib" aria-label="지도로 돌아가기" onClick={onBack}><Icon k="back" /></button><div className="head"><b>{e.title}</b><small>{e.no}장 · {place?.name}, {TIMES[e.time]}</small></div></>}>
        {role && <Ring me={{ name: role.name, cast }} others={others} weight={w} mobile={mobile} />}
        <div className="gate">
          <div className="bd">
            <div className="hrow first">
              <h2 tabIndex={-1} ref={head}>누구로 들어갈까요?</h2>
              {e.who.length > 0 && <div className="tabs">{[["mine", "내 페르소나"], ["cast", "등장인물"]].map(([k, t]) => (
                <button type="button" key={k} className={tab === k ? "on" : ""} aria-pressed={tab === k} onClick={() => setTab(k)}>{t}</button>))}</div>}
            </div>
            {err ? <p className="err">{err} <button type="button" className="btn g" onClick={load}>다시 불러오기</button></p>
              : !roles ? <p className="note">불러오는 중<Busy /></p>
                : tab === "mine" ? <Personas roles={roles.roles} sel={ref} onPick={pick} onNew={who.onNew} onAge={who.onAge} />
                  : <div className="ps" role="group" aria-label="이 장면의 등장인물">{e.who.map((k) => { const c = m.castOf(k); return (
                    <button type="button" key={k} className={ref === `c:${k}` ? "on" : ""} aria-pressed={ref === `c:${k}`} onClick={() => pick(`c:${k}`)}><Face cast={c} /><b>{shortName(c?.name)}</b><small>{c?.role}</small></button>); })}</div>}
            {hero && <p className="note">이 장면에는 {v.me.name}{jo(v.me.name, "이", "가")} 나오지 않아요.</p>}
            {know && <p className="knows">{know}</p>}

            {role && (cast ? (
              <>
                <h2>{name}{jo(name, "으로", "로", true)} 들어가면</h2>
                <div className="eff"><span><b>늘 주연이에요. 내 선택으로 결과가 갈려요.</b></span><span>원래 이야기와 다르게 해도 괜찮아요.</span></div>
                <div className="trace me1"><small>{name}만 아는 것</small>{idea && !idea.busy && !idea.fail ? <>{idea.want}{idea.want && idea.secret && <br />}{idea.secret}</> : idea?.fail ? <button type="button" className="again" onClick={() => ask(slot, body)}>다시 불러오기</button> : <>떠올리는 중<Busy /></>}</div>
              </>
            ) : (
              <>
                <h2 id="nv-wt">얼마나 나설까요?</h2>
                <div className="wt" role="radiogroup" aria-labelledby="nv-wt">{KEYS.map((k) => (
                  <button type="button" role="radio" key={k} data-w={k} className={w === k ? "on" : ""} aria-checked={w === k} tabIndex={w === k ? 0 : -1} onClick={() => setW(k)} onKeyDown={turnW}><b>{WEIGHTS[k]}</b><span>{TELL[k]}</span></button>))}</div>
              </>
            ))}
            {role && <p className="note">{wait || (!cast && w === "EXTRA" ? "다음 장이 바로 열려요." : "결과가 바뀌면 다음 장을 여는 데 2분쯤 걸려요.")}</p>}

            {role && !cast && (
              <>
                <div className="hrow"><h2 id="nv-wl">왜 거기 있나요?</h2>
                  {!useOwn && own[ref] != null ? <button type="button" onClick={() => setUseOwn(true)}>내 글로 되돌리기</button>
                    : idea?.fail && !idea.list?.length ? <button type="button" onClick={() => ask(slot, body)}>이유 제안받기</button>
                      : <button type="button" disabled={!idea?.list?.length || idea.busy} onClick={other}>다른 이유 보기</button>}
                </div>
                <div className="why"><textarea aria-labelledby="nv-wl" aria-describedby="nv-wh" maxLength={120} value={why}
                  placeholder={idea?.busy || !idea ? "어울리는 이유를 떠올리고 있어요. 바로 적어도 돼요." : "비워 두면 AI가 정해요"}
                  onChange={(x) => { setOwn({ ...own, [ref]: x.target.value }); setUseOwn(true); }} /></div>
                <p className="note" id="nv-wh">{mine ? (why.trim() ? "내가 쓴 이유예요." : "비워 두면 AI가 정해요.") : why ? "AI가 제안한 이유예요. 고쳐 써도 돼요." : "비워 두면 AI가 정해요."}</p>
              </>
            )}
            {pending && <p className="note">새 장면을 마치면, 앞에 넣어 두고 끝내지 않은 장면은 사라져요.</p>}
            {v.turnEnergy > 0 && <p className="note">첫 장면은 그냥 열려요. 그 뒤로는 말할 때마다 에너지를 {v.turnEnergy}씩 써요.</p>}
          </div>
          <div className="ft">
            <button type="button" className="btn p" disabled={!role || busy} onClick={enter}>{role ? `${name}${jo(name, "으로", "로", true)} 들어가기` : "들어가기"}</button>
          </div>
        </div>
      </Stage>
      {who.sheet}
    </>
  );
}

/** 이 장면의 사람들이 이 사람을 아는가. 사람들은 페르소나마다 따로 기억하고, 엑스트라는 기억하지 못한다. */
function knows(m, e, role, name) {
  const past = m.eps.filter((x) => x.no < m.open && x.by);
  if (role.key.startsWith("c:")) {
    const k = role.key.slice(2);
    const met = past.filter((x) => x.by.key !== role.key && x.by.weight !== "EXTRA" && x.who.includes(k)).pop();
    return met ? `${name}${jo(name, "은", "는")} ${met.no}장에서 만난 ${byName(met.by)}${jo(byName(met.by), "을", "를")} 기억해요.` : "";
  }
  const mine = past.filter((x) => x.by.key === role.key);
  const sides = m.sides.filter((s) => s.kept && s.by?.key === role.key);
  const met = e.who.filter((k) => mine.some((x) => x.by.weight !== "EXTRA" && x.who.includes(k)) || sides.some((s) => s.who === k));
  const you = `${name}${jo(name, "을", "를")}`;
  if (!e.who.length) return "";
  if (!met.length) return mine.length ? `이 장면의 사람들은 아직 ${you} 몰라요.` : `이 장면의 사람들은 ${you} 처음 봐요.`;
  const a = shortName(m.castOf(met[0])?.name), b = met[1] && shortName(m.castOf(met[1])?.name);
  return `${b ? `${a}${jo(a, "과", "와")} ${b}${jo(b, "은", "는")}` : `${a}${jo(a, "은", "는")}`} 앞에서 만난 ${you} 기억해요.`;
}
