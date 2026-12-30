import { Icon } from "./NovelUi";
import { headOf, headStyle, placeSmall, smallImg, spriteImg } from "./novelKit";
import { boxOf } from "./mapLayout";

/** [이야기 · docs/76 13절] 지도 위 장면 카드의 그림. 큰 글씨는 무슨 장면인지, 그 아래는 장소. 인물은 그림으로만 보인다. */
const url = (u) => (u ? { backgroundImage: `url("${u}")` } : undefined);

/** 동그란 얼굴. 그림이 없는 인물은 글자 도장 */
export function Head({ cast, gone, className = "" }) {
  const img = headStyle(cast);
  return <i className={`hd ${gone ? "gy" : ""} ${className}`} style={img || undefined}>{!img && (cast?.seal || cast?.name?.[0] || "·")}</i>;
}

/** 큰 장면의 인물 — 카드 위로 솟는다 */
function Figure({ cast, z, two, ph, gone }) {
  const tight = two && ph, up = z[2];
  const cx = z[0] * (tight ? 0.5 : 0.74), cy = tight ? 78 : ph ? 88 : 92;
  if (!spriteImg(cast)) return <span className="big" style={{ left: cx, top: cy - up + 14 }}><Head cast={cast} gone={gone} /></span>;
  const [x, y, r] = headOf(cast), q = ((tight ? 28 : 37) / r) * 300;
  return (
    <span className={`clip ${gone ? "gy" : ""}`} style={{ top: -up }}>
      <img alt="" draggable="false" src={smallImg(cast.img, 640)} style={{ width: q, height: q, left: cx - (x / 300) * q, top: cy - (y / 300) * q }} />
    </span>
  );
}

const SAY = { A: "이야기가 크게 갈리는 장면", B: "이야기가 바뀔 수 있는 장면", C: "가볍게 들르는 장면" };
/** 화면을 읽어 주는 프로그램에 들려줄 말. 눈으로는 모양·빛·색으로 안다. */
const readOut = (m, e) => [`${e.no}장`, e.title, m.whereOf(e), e.who.map((k) => m.castOf(k)?.name).filter(Boolean).join(", "), SAY[e.size],
  { on: "들어갈 수 있어요", done: e.moved ? "내가 이야기를 바꾼 곳" : "다녀온 곳", gone: "지나친 곳" }[e.state],
  e.org && e.state === "on" && "앞에서 바꾼 일이 이어진 장면", e.playingId && "하던 중", e.mine && "내가 만든 장면"].filter(Boolean).join(", ");

export function Card({ m, e, two, ph, onClick, still }) {
  const z = boxOf(e, two, ph), gone = e.state === "gone", from = e.org && e.state === "on" && !e.playingId;
  const lead = m.castOf(e.lead) || m.castOf(e.who[0]), pic = placeSmall(m.placeOf(e.place), e.time), was = from && e.org.place && placeSmall(m.placeOf(e.org.place), e.time);
  const text = <><b>{e.title}</b><span>{m.whereOf(e)}</span></>;
  const Tag = still ? "div" : "button";
  return (
    <Tag className="cd" {...(still ? { "aria-hidden": true } : { type: "button", "data-s": e.key, "aria-label": readOut(m, e), onClick })} style={{ width: z[0], height: z[1] }}>
      {e.size === "A" && <span className="aura" />}
      {was && <span className="was gy" style={url(was)} />}
      <span className={`pic ${gone ? "gy" : ""}`} style={url(pic)} />
      {e.size === "A" && <><Figure cast={lead} z={z} two={two} ph={ph} gone={gone} /><span className="orn" /></>}
      {e.size !== "A" && <Head cast={lead} gone={gone} />}
      <span className={e.size === "C" ? "lab" : "cap"}>{text}</span>
      {e.playingId ? <span className="bub"><i /><i /><i /></span> : e.mine && <span className="pen"><Icon k="pen" /></span>}
    </Tag>
  );
}
