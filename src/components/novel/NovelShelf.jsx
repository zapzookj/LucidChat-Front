import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { novelApi, novelError } from "../../api/novelApi";
import { imageSrc } from "../../design/image";
import { Busy, Icon, Sheet, SheetTitle, Stage, Toast } from "./NovelUi";

/** [이야기 · docs/76] 내 이야기 목록. */
export default function NovelShelf() {
  const nav = useNavigate();
  const [list, setList] = useState(null);
  const [err, setErr] = useState("");
  const [del, setDel] = useState(null);
  const [toast, setToast] = useState(null);
  const load = () => novelApi.list().then((l) => { setList(l); setErr(""); }).catch((e) => setErr(e?.response?.status === 404 ? "아직 열리지 않은 기능이에요." : novelError(e)));
  useEffect(() => { load(); }, []);
  const making = !!list?.some((n) => n.status === "MAKING");
  useEffect(() => {
    if (!making) return undefined;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [making]);
  const state = (n) => (n.status === "MAKING" ? `쓰는 중 · ${n.made}/${n.total}장` : n.status === "FAILED" ? "쓰다가 멈춤" : n.finished ? "완결" : `${n.open}장 / ${n.total}장`);
  return (
    <>
      <Stage view="write" sheetOpen={!!del} top={<><button type="button" className="ib" aria-label="로비로 나가기" onClick={() => nav("/story")}><Icon k="back" /></button><div className="head"><b>이야기</b></div></>}>
        <div className="write"><div className="in wide">
          <h2>내 이야기</h2>
          <p className="lead">한 편의 이야기가 끝까지 쓰여 있어요. 장마다 하나씩 열고, 마음에 걸리는 장면에 들어가 보세요. 누구로, 얼마나 나설지는 들어갈 때마다 골라요.</p>
          {err && <p className="err">{err} <button type="button" className="btn g" onClick={load}>다시 불러오기</button></p>}
          {!list && !err && <p className="lead">불러오는 중<Busy /></p>}
          {list && (
            <div className="grid">
              <button type="button" className="wcard new" onClick={() => nav("/novel/new")}><Icon k="plus" /><b>새 이야기</b></button>
              {list.map((n) => (
                <div key={n.id} style={{ display: "grid" }}>
                  <button type="button" className="wcard" style={n.img ? { backgroundImage: `url("${imageSrc(n.img, 480)}")` } : undefined} onClick={() => nav(`/novel/${n.id}`)}>
                    <b>{n.title}</b><small>{n.worldName && n.worldName !== n.title ? `${n.worldName} · ` : ""}{state(n)}</small>
                  </button>
                  <button type="button" className="btn g" style={{ justifySelf: "end", minHeight: 44 }} aria-label={`${n.title} 지우기`} onClick={() => setDel(n)}>지우기</button>
                </div>
              ))}
            </div>
          )}
        </div></div>
      </Stage>
      {del && (
        <Sheet onClose={() => setDel(null)}>
          <SheetTitle>‘{del.title}’ 이야기를 지울까요?</SheetTitle><p className="lead">함께한 장면까지 모두 사라지고 되돌릴 수 없어요.</p>
          <div className="foot"><button type="button" className="btn p" onClick={() => { setDel(null); novelApi.remove(del.id).then(load).catch((e) => setToast({ text: novelError(e) })); }}>지우기</button><button type="button" className="btn g" onClick={() => setDel(null)}>그만두기</button></div>
        </Sheet>
      )}
      <Toast toast={toast} onDone={() => setToast(null)} />
    </>
  );
}
