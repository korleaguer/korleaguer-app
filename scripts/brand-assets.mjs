// 로고 원본(assets/brand/mark.svg)에서 앱 아이콘·안드로이드 아이콘·시작 화면 그림을 만든다.
// 그림 도구(sharp)와 글자 그리기(next/og)는 웹 저장소에 이미 있어서 그것을 빌려 쓴다(앱에 의존성을 늘리지 않으려고).
//   WEB_DIR=../web node scripts/brand-assets.mjs
// 결과는 assets/images/에 덮어쓴다. 같은 입력이면 같은 그림이 나온다.
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const APP = resolve(import.meta.dirname, "..");
const WEB = resolve(process.env.WEB_DIR ?? join(APP, "../web"));
const OUT = process.env.OUT_DIR ? resolve(process.env.OUT_DIR) : join(APP, "assets/images");
const req = createRequire(join(WEB, "package.json"));
const sharp = req("sharp");
const React = req("react");
const { ImageResponse } = req("next/dist/compiled/@vercel/og/index.node.js");

const BLUE = "#1d4ed8"; // 투명 없애기용 바탕(그림이 꽉 차서 실제로는 보이지 않는다)
const markSvg = await readFile(join(APP, "assets/brand/mark.svg"), "utf8");
// 원본에서 id="ground"(바탕)를 뺀 그림만(안드로이드 앞면용)과, id="art"(그림)를 뺀 바탕만(안드로이드 바탕용)
const markArt = markSvg.replace(/<rect id="ground"[^>]*\/>\s*/, "");
const markBg = markSvg.replace(/<g id="art">[\s\S]*<\/g>\s*(?=<\/svg>)/, "");
const svgOf = (inner, { size = 100, rx = 0, scale = 1 } = {}) => {
  const body = inner.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  const t = `translate(50 50) scale(${scale}) translate(-50 -50)`;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}">` +
      (rx ? `<defs><clipPath id="r"><rect width="100" height="100" rx="${rx}"/></clipPath></defs><g clip-path="url(#r)">` : "<g>") +
      `<g transform="${t}">${body}</g></g></svg>`,
  );
};
const png = (svg, size) => sharp(svg, { density: 72 * (size / 100) }).resize(size, size).png({ compressionLevel: 9 });

// iOS 앱 아이콘: 꽉 찬 정사각형(모서리는 iOS가 깎는다), 투명 없음
await png(svgOf(markSvg, { size: 1024 }), 1024).flatten({ background: BLUE }).toFile(join(OUT, "icon.png"));
// 안드로이드 적응형 아이콘: 바탕(로고와 같은 그러데이션) + 앞면(그림, 가운데 안전 영역에 들게 0.82배) + 단색(앞면과 같은 모양)
await png(svgOf(markBg, { size: 1024 }), 1024).flatten({ background: BLUE }).toFile(join(OUT, "android-icon-background.png"));
const fg = svgOf(markArt, { size: 1024, scale: 0.82 });
await png(fg, 1024).toFile(join(OUT, "android-icon-foreground.png"));
await png(fg, 1024).toFile(join(OUT, "android-icon-monochrome.png"));
// 안드로이드 시작 화면 아이콘(안드로이드 12+는 가운데 아이콘만 보인다): 둥근 상자 로고
await png(svgOf(markSvg, { size: 512, rx: 22.37 }), 512).toFile(join(OUT, "splash-icon.png"));
// 앱 머리글 뼈대의 로고 상자(26pt, 모서리 8pt)
for (const [suffix, px] of [["", 26], ["@2x", 52], ["@3x", 78]]) {
  await png(svgOf(markSvg, { size: px, rx: (8 / 26) * 100 }), px).toFile(join(OUT, `logo-mark${suffix}.png`));
}

// iOS 시작 화면: 공유 썸네일과 같은 구성(로고 + 이름, 한 줄 소개, 아랫줄). 300pt 폭, 3배로 그린다
const FONT_DIR = join(WEB, "node_modules/pretendard/dist/public/static");
const fonts = [
  { name: "Pretendard", data: await readFile(join(FONT_DIR, "Pretendard-Bold.otf")), weight: 700, style: "normal" },
  { name: "Pretendard", data: await readFile(join(FONT_DIR, "Pretendard-ExtraBold.otf")), weight: 800, style: "normal" },
];
const S = 3;
const W = 300, H = 150;
const markData = `data:image/svg+xml;base64,${svgOf(markSvg, { size: 100, rx: (12 / 44) * 100 }).toString("base64")}`;
const h = React.createElement;
async function splash(file, { fg, muted }) {
  const el = h("div", { style: { width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", fontFamily: "Pretendard" } },
    h("div", { style: { display: "flex", alignItems: "center", gap: 10 * S } },
      h("img", { src: markData, width: 44 * S, height: 44 * S }),
      h("div", { style: { fontSize: 29 * S, fontWeight: 800, letterSpacing: -0.9 * S, color: fg } }, "KOR Leaguer")),
    h("div", { style: { marginTop: 18 * S, fontSize: 18 * S, fontWeight: 800, letterSpacing: -0.4 * S, color: fg } }, "해외파 한국 선수 기록을 한눈에"),
    h("div", { style: { marginTop: 7 * S, fontSize: 12.5 * S, fontWeight: 700, color: muted } }, "최근 경기 한 줄 기록 · 시즌 성적 · MLB 도전"));
  const res = new ImageResponse(el, { width: W * S, height: H * S, fonts });
  await writeFile(join(OUT, file), Buffer.from(await res.arrayBuffer()));
}
await splash("splash.png", { fg: "#111827", muted: "#5b6270" });
await splash("splash-dark.png", { fg: "#f3f4f6", muted: "#9aa1ad" });
console.log("만든 그림:", OUT);
