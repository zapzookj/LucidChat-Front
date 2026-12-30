/**
 * [이야기 · aichat docs/76 13-9] 지도에 까는 작은 그림 만들기 — `node scripts/novel-art.mjs [원본 사본이 있는 public 폴더]`
 *
 * 왜 있나: 운영 CDN은 원본 PNG(장당 1~4MB)만 내보내고 크기 변환이 꺼져 있다. 지도는 한 화면에 수십 장을 깔아서 원본으로는 못 쓴다.
 * CDN에 실제로 있는 공식 배경·캐릭터만 줄여 public/novel-art 에 두고, 목록을 src/components/novel/novelArt.js 에 적는다.
 * CDN 그림을 바꾸거나 더하면 다시 돌린다. ffmpeg가 있어야 한다.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CDN = "https://assets.lucid-chat.com/";
const SRC = path.resolve(process.argv[2] || "../LucidChat-Front/public");
const OUT = path.resolve("public/novel-art");
const LOC = "backgrounds/locations";
const ls = (d) => fs.readdirSync(path.join(SRC, d));

const want = [
  ...ls(LOC).flatMap((g) => ls(`${LOC}/${g}`).map((f) => [`${LOC}/${g}/${f}`, 640, 72])),
  ...ls("characters").flatMap((c) => [[`characters/${c}/daily_neutral.png`, 560, 80], [`characters/${c}/thumbnail.png`, 192, 80]]),
];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "novel-art-"));
const made = (await Promise.all(want.map(async ([p, w, q], i) => {
  const head = await fetch(CDN + p, { method: "HEAD" });
  if (!head.ok) return null;
  let file = path.join(SRC, p);
  if (!fs.existsSync(file) || fs.statSync(file).size !== Number(head.headers.get("content-length"))) { // 로컬 사본이 운영과 다르면 운영 것을 쓴다
    file = path.join(tmp, `${i}.png`);
    fs.writeFileSync(file, Buffer.from(await (await fetch(CDN + p)).arrayBuffer()));
  }
  const out = path.join(OUT, p.replace(/\.png$/, ".webp"));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", file, "-vf", `scale=${w}:-2:flags=lanczos`, "-c:v", "libwebp", "-quality", String(q), "-frames:v", "1", out]);
  return p.replace(/\.png$/, "");
}))).filter(Boolean).sort();
fs.writeFileSync("src/components/novel/novelArt.js", `/** scripts/novel-art.mjs 가 만든다. 손으로 고치지 않는다. 작은 판이 있는 그림(확장자 없이). */\nexport const ART = new Set(${JSON.stringify(made, null, 2)});\n`);
console.log(made.length, "장");
