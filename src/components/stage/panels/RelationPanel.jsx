import { FONT } from "../../../design/tokens";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Lock, User } from "lucide-react";
import { Overlay } from "../ui";
import useSecretStatus from "../../../hooks/useSecretStatus";
import {
  NORMAL_AXES,
  SECRET_AXES,
  bandOf,
  bandLabel,
  narrate,
  headline,
  dominantAxis,
  isUntouched,
  derivePulse,
  deltaSumOfStats,
  trendOf,
} from "../../../utils/relationNarrative";
import { RELATION_STEPS, relationTheme } from "./relationTheme";

/**
 * [채팅 무대 5단계] 관계 보기 — 운영 상태창(BiometricStatusPanel)의 무대판.
 *
 * 정본: aichat docs/70 (결정 O-3 · M-12), 목업 docs/70_assets/chat_stage_mockup_r2.html relPanel
 * 글(구간명·서술·머리말)과 박동 계산은 운영과 같은 `utils/relationNarrative`를 쓴다 — 문구는 한 글자도 새로 짓지 않았다.
 * 달라진 것: 관계 단계 사다리(지금 어디인지), 축마다 "직전 턴에 움직였는지"를 줄 왼쪽 막대로 표시,
 *            프로필로 건너가는 줄, 패널 껍데기는 공용 Overlay(초점 가두기 · Esc · 끌어내려 닫기).
 *
 * 직전 값은 패널이 스스로 기억한다(운영과 같은 방식). 캐릭터가 바뀌면 비교를 버린다 —
 * 다른 캐릭터와의 차이는 "변화"가 아니다(운영 D-32).
 *
 * relationTag를 넘기면(이야기) 단계 사다리와 단계 이름 대신 그 한마디로 사이를 부른다. '비밀'은 내지 않고, 아직 문장으로 말할 만큼 쌓이지 않은 마음은 숫자로만 보인다.
 * 아버지의 신뢰가 80이어도 '연인'이 되는 단계 규칙이 이야기에는 맞지 않아서다(docs/76 13-2).
 */
const SERIF = { fontFamily: FONT.serif };

function Section({ icon, title, children }) {
  return (
    <section className="mt-4">
      <h3 className="flex items-center gap-1.5 px-1 mb-2 text-st-chip text-stage-tx1">
        <span aria-hidden="true">{icon}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

function Ladder({ statusLevel }) {
  const now = RELATION_STEPS.indexOf(statusLevel);
  return (
    <ol className="flex items-center gap-1 px-1" aria-label="관계 단계">
      {RELATION_STEPS.map((key, i) => {
        const t = relationTheme(key);
        const state = i < now ? "past" : i === now ? "now" : "next";
        return (
          <li key={key} className={`flex items-center gap-1 ${i < RELATION_STEPS.length - 1 ? "flex-1" : ""}`} aria-current={state === "now" ? "step" : undefined}>
            <span
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-st-meta font-bold ${state === "next" ? "border-stage-line text-stage-tx2" : "text-stage-tx0"}`}
              style={state === "next" ? undefined : { borderColor: `${t.accent}${state === "now" ? "cc" : "66"}`, background: state === "now" ? `${t.accent}26` : "transparent" }}
            >
              <i aria-hidden="true" className="w-1.5 h-1.5 rounded-full" style={{ background: state === "next" ? "rgba(255,255,255,0.25)" : t.accent }} />
              {t.ko}
              {state === "now" ? <span className="sr-only"> (지금)</span> : null}
            </span>
            {i < RELATION_STEPS.length - 1 ? (
              <i aria-hidden="true" className="flex-1 h-px min-w-[6px]" style={{ background: i < now ? t.accent : "rgba(210,195,250,0.16)" }} />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

/** 눈금 위의 한 점 — 채워지는 게이지가 아니다(운영과 같은 뜻). */
function BandMarker({ band, color, cold }) {
  const c = cold ? "#f87171" : color;
  return (
    <div className="flex gap-[3px] mt-2" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <i key={i} className={`flex-1 rounded-full ${i === band ? "h-[5px]" : "h-[3px]"}`} style={{ background: i === band ? c : "rgba(255,255,255,0.10)", boxShadow: i === band ? `0 0 7px ${c}` : "none" }} />
      ))}
    </div>
  );
}

function AxisRow({ axis, value, prevValue, name }) {
  const band = bandOf(value);
  const cold = band === 0;
  const trend = trendOf(value, prevValue);
  const moved = trend.dir !== "flat";
  const tone = trend.dir === "up" ? "text-emerald-300 bg-emerald-400/15" : trend.dir === "dn" ? "text-red-300 bg-red-400/15" : "text-stage-tx2 bg-white/[0.06]";
  return (
    <div className="relative py-3 pl-3 border-b border-stage-line last:border-b-0">
      <i aria-hidden="true" className="absolute left-0 top-3 bottom-3 w-[3px] rounded-full" style={{ background: moved ? axis.color : "transparent" }} />
      <div className="flex items-center gap-2 flex-wrap">
        <i aria-hidden="true" className="w-[7px] h-[7px] rounded-full flex-none" style={{ background: axis.color }} />
        <b className="text-st-chip text-stage-tx0">{axis.label}</b>
        <span className={`text-st-meta font-bold px-2 py-0.5 rounded-full ${cold ? "text-red-300 bg-red-400/15" : "text-stage-tx1 bg-white/[0.08]"}`}>{bandLabel(axis.key, value)}</span>
        <span className={`ml-auto text-st-meta font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${tone}`}>{trend.label}</span>
      </div>
      <p className="mt-1.5 text-st-ui leading-[1.7] text-stage-tx1">{narrate(axis.key, value, name)}</p>
      <BandMarker band={band} color={axis.color} cold={cold} />
    </div>
  );
}

export default function RelationPanel({
  open,
  onClose,
  stats,
  emotion,
  pulse: pulseProp = null,
  characterThought,
  characterId = null,
  characterName = "캐릭터",
  avatarUrl,
  statusLevel = "STRANGER",
  isSecretMode = false,
  onUnlockSecret,
  onOpenProfile,
  loadSecretStatus = true,
  side = "left",
  forceMode,
  headerExtra,
  relationTag = null,
  before = null, // 직전 턴의 값. 화면이 알고 있으면(이야기) 패널이 기억한 값 대신 쓴다
}) {
  const tale = relationTag != null;
  const theme = relationTheme(statusLevel);
  // 상점에서 시크릿 상품을 안 팔 때는 해금 문구 · 버튼을 내지 않는다(운영과 같은 판정 — 공용 스토어 구독).
  const { secretProductsEnabled } = useSecretStatus({ active: open && loadSecretStatus });
  const unlockCta = secretProductsEnabled ? onUnlockSecret : null;

  const safeStats = useMemo(() => {
    const s = stats || {};
    const out = {};
    for (const a of [...NORMAL_AXES, ...SECRET_AXES]) out[a.key] = Number(s[a.key]) || 0;
    return out;
  }, [stats]);

  const identityKey = String(characterId ?? characterName ?? "");
  const [prevSnap, setPrevSnap] = useState(null); // { __id, ...stats }
  const lastKeyRef = useRef("");
  const identityRef = useRef(identityKey);
  useEffect(() => {
    const key = JSON.stringify(safeStats);
    if (identityRef.current !== identityKey) {
      identityRef.current = identityKey;
      lastKeyRef.current = key;
      return;
    }
    if (key === lastKeyRef.current) return;
    if (lastKeyRef.current) setPrevSnap({ __id: identityKey, ...JSON.parse(lastKeyRef.current) });
    lastKeyRef.current = key;
  }, [safeStats, identityKey]);
  const prevStats = before || (prevSnap && prevSnap.__id === identityKey ? prevSnap : null);

  const untouched = isUntouched(safeStats);
  const rows = tale ? NORMAL_AXES.filter((a) => safeStats[a.key] < 0 || safeStats[a.key] > 9) : NORMAL_AXES;
  const pulse = pulseProp || derivePulse(emotion, deltaSumOfStats(safeStats, prevStats), isSecretMode, safeStats.lust);
  const numberAxes = [...NORMAL_AXES, ...(isSecretMode ? SECRET_AXES : [])];

  const sealInner = (
    <>
      <Lock size={18} aria-hidden="true" className="flex-none mt-0.5 text-red-300/80" />
      <span className="min-w-0 flex-1 text-left">
        <b className="block text-st-ui font-bold text-stage-tx0">시크릿 모드에서만 보이는 마음이 있어요.</b>
        {secretProductsEnabled ? <span className="block mt-0.5 text-st-meta text-stage-tx1">한 번 해금하면 전 캐릭터에 영구 적용돼요.</span> : null}
        <span className={`block mt-1.5 text-st-meta font-bold ${unlockCta ? "text-red-300" : "text-stage-tx2"}`}>
          {unlockCta ? "해금하고 보기 →" : secretProductsEnabled ? "상점의 시크릿에서 해금할 수 있어요." : "지금은 준비 중이에요."}
        </span>
      </span>
    </>
  );
  const sealClass = "w-full flex gap-3 rounded-st-2 border border-dashed border-red-400/40 bg-red-500/[0.07] px-3.5 py-3.5";

  return (
    <Overlay open={open} onClose={onClose} title="우리 사이" side={side} forceMode={forceMode} headerExtra={headerExtra}>
      <Overlay.Item>
        <div className="flex items-center gap-3 px-1">
          <span className="flex-none w-11 h-11 rounded-full overflow-hidden border border-stage-line-strong bg-stage-surface grid place-items-center">
            {avatarUrl ? <img src={avatarUrl} alt="" draggable={false} className="w-full h-full object-cover object-top" /> : <User size={20} aria-hidden="true" className="text-stage-tx2" />}
          </span>
          <div className="min-w-0">
            <b className="block truncate text-st-name text-stage-tx0">{characterName}</b>
            <span className="inline-flex items-center gap-1.5 text-st-meta text-stage-tx1">
              <i aria-hidden="true" className="lucid-pulse-dot w-2 h-2 rounded-full" style={{ background: pulse.color, boxShadow: `0 0 9px ${pulse.color}`, animationDuration: `${pulse.beatSec}s` }} />
              심박 · {pulse.label}
            </span>
          </div>
        </div>
      </Overlay.Item>

      {tale ? null : <Overlay.Item className="mt-4">
        {statusLevel === "ENEMY" ? (
          <p className="mx-1 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-st-meta font-bold text-stage-tx0" style={{ borderColor: `${theme.accent}cc`, background: `${theme.accent}26` }}>
            <i aria-hidden="true" className="w-1.5 h-1.5 rounded-full" style={{ background: theme.accent }} />
            지금은 {theme.ko} 관계예요
          </p>
        ) : (
          <Ladder statusLevel={statusLevel} />
        )}
      </Overlay.Item>}

      <Overlay.Item className="mt-3">
        <div className="rounded-st-2 border px-3.5 py-3" style={{ borderColor: `${theme.accent}55`, background: `${theme.accent}14` }}>
          <small className="block text-st-meta font-bold" style={{ color: theme.accent }}>지금 이 관계{tale ? "" : ` · ${theme.ko}`}</small>
          <p className="mt-1 text-[15px] leading-[1.65] text-stage-tx0" style={SERIF}>
            {tale && relationTag ? relationTag : untouched ? "아직 아무것도 아니에요 — 몇 마디 나눠 봐야 알 수 있어요." : tale ? !rows.length ? "아직 서로를 알아 가는 중이에요." : narrate(dominantAxis(safeStats).key, safeStats[dominantAxis(safeStats).key], characterName) : headline(statusLevel, safeStats)}
          </p>
        </div>
      </Overlay.Item>

      <Overlay.Item>
        <Section icon="🫧" title="마음">
          <div className="rounded-st-2 border border-stage-line bg-white/[0.03] px-3">
            {untouched ? (
              <p className="py-3.5 text-st-ui leading-[1.7] text-stage-tx1">아직 읽을 게 없어요. 몇 번 더 이야기를 나누면 여기에 채워집니다.</p>
            ) : (
              <>
                {rows.map((a) => (
                  <AxisRow key={a.key} axis={a} value={safeStats[a.key]} prevValue={prevStats?.[a.key]} name={characterName} />
                ))}
                <details key={characterId} open={!rows.length || undefined} className="group border-t border-stage-line first:border-t-0">
                  <summary className="flex items-center min-h-st-tap cursor-pointer list-none text-st-meta font-bold text-stage-tx1 [&::-webkit-details-marker]:hidden">
                    숫자로 보기
                    <ChevronRight size={15} aria-hidden="true" className="ml-1 transition-transform group-open:rotate-90" />
                  </summary>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1 pb-3 text-st-meta tabular-nums">
                    {numberAxes.map((a) => (
                      <div key={a.key} className="flex justify-between gap-2">
                        <dt style={{ color: a.color }}>{a.label}</dt>
                        <dd className="text-stage-tx1">{safeStats[a.key]} / 100</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              </>
            )}
          </div>
        </Section>
      </Overlay.Item>

      {tale ? null : <Overlay.Item>
        <Section icon="🔒" title="비밀">
          {isSecretMode ? (
            <div className="rounded-st-2 border border-stage-line bg-white/[0.03] px-3">
              {SECRET_AXES.map((a) => (
                <AxisRow key={a.key} axis={a} value={safeStats[a.key]} prevValue={prevStats?.[a.key]} name={characterName} />
              ))}
            </div>
          ) : unlockCta ? (
            <button type="button" onClick={unlockCta} className={`${sealClass} transition-colors hover:bg-red-500/[0.12] focus-visible:outline focus-visible:outline-2 focus-visible:outline-stage-accent`}>
              {sealInner}
            </button>
          ) : (
            <div className={sealClass}>{sealInner}</div>
          )}
        </Section>
      </Overlay.Item>}

      {characterThought ? (
        <Overlay.Item>
          <Section icon="💭" title="속마음">
            <div className="rounded-st-2 border border-stage-line bg-white/[0.03] px-3.5 py-3">
              <p className="text-st-ui italic leading-[1.75] text-stage-tx1" style={SERIF}>{characterThought}</p>
            </div>
          </Section>
        </Overlay.Item>
      ) : null}

      {onOpenProfile ? (
        <Overlay.Item className="mt-4">
          <button
            type="button"
            onClick={onOpenProfile}
            className="w-full min-h-st-tap flex items-center gap-2.5 rounded-st-2 border border-stage-line bg-white/[0.03] px-3.5 text-st-ui font-bold text-stage-tx0 transition-colors hover:bg-white/[0.07] focus-visible:outline focus-visible:outline-2 focus-visible:outline-stage-accent"
          >
            <User size={17} aria-hidden="true" className="text-stage-tx1" />
            <span className="flex-1 text-left truncate">{characterName} 프로필 보기</span>
            <ChevronRight size={17} aria-hidden="true" className="text-stage-tx2" />
          </button>
        </Overlay.Item>
      ) : null}
    </Overlay>
  );
}
