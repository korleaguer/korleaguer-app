// 아래 탭 아이콘 원본(assets/tab-icons/src/*.svg, MingCute 24px)에서 탭 막대용 PNG를 만든다.
// 그림 도구(sharp)는 웹 저장소에 이미 있어서 그것을 빌려 쓴다(앱에 의존성을 늘리지 않으려고, brand-assets.mjs와 같은 방식).
//   WEB_DIR=../web node scripts/tab-icons.mjs
// 결과: assets/tab-icons/<이름>.png, @2x, @3x. 30pt 칸에 24px 원본을 꽉 채운다(아이폰 기본 SF 기호와 크기가 비슷해지는 값).
// 색은 상관없다. 탭 막대가 모양(투명도)만 쓰고 색은 앱이 칠한다(iOS template, 안드로이드 tint).
import { readdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const APP = resolve(import.meta.dirname, "..");
const WEB = resolve(process.env.WEB_DIR ?? join(APP, "../web"));
const SRC = join(APP, "assets/tab-icons/src");
const OUT = process.env.OUT_DIR ? resolve(process.env.OUT_DIR) : join(APP, "assets/tab-icons");
const sharp = createRequire(join(WEB, "package.json"))("sharp");

const PT = 30;
// 안 고른 모양(*_line)의 선 굵기. MingCute 원본은 2인데 실제 아이폰에서 조금 두꺼워서 얇게 한다(#38).
// 고른 모양(*_fill)은 꽉 찬 면이라 그대로 둔다.
const LINE_WIDTH = Number(process.env.LINE_WIDTH ?? 1.7);
const ORIGINAL_LINE_WIDTH = 2;
if (!(LINE_WIDTH > 0 && LINE_WIDTH <= ORIGINAL_LINE_WIDTH)) {
  throw new Error(`LINE_WIDTH는 0보다 크고 ${ORIGINAL_LINE_WIDTH} 이하여야 한다(깎기만 된다): ${process.env.LINE_WIDTH}`);
}

// 선 아이콘은 선을 면으로 바꾼 윤곽(path 하나)이다. 그 윤곽을 따라 (원본 굵기 - 새 굵기) 폭의 선을 그어
// 마스크로 지우면 모든 가장자리가 같은 폭만큼 안쪽으로 깎인다(모서리는 둥글게). 그래서 선 굵기가 고르게 준다.
function thinLine(svg) {
  const d = /<path fill="#000" d="([^"]+)"/.exec(svg)?.[1];
  if (!d) throw new Error("MingCute 윤곽(path)을 찾지 못했다");
  const shave = ORIGINAL_LINE_WIDTH - LINE_WIDTH;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">` +
      `<defs><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">` +
      `<path d="${d}" fill="#fff" fill-rule="evenodd"/>` +
      `<path d="${d}" fill="none" stroke="#000" stroke-width="${shave}" stroke-linejoin="round"/>` +
      `</mask></defs>` +
      `<path d="${d}" fill="#000" fill-rule="evenodd" mask="url(#m)"/></svg>`,
  );
}

for (const file of (await readdir(SRC)).filter((f) => f.endsWith(".svg")).sort()) {
  const name = file.replace(/\.svg$/, "");
  const raw = (await readFile(join(SRC, file), "utf8")).replaceAll("#09244B", "#000");
  const svg = name.endsWith("_line") && LINE_WIDTH < ORIGINAL_LINE_WIDTH ? thinLine(raw) : Buffer.from(raw);
  for (const scale of [1, 2, 3]) {
    const px = PT * scale;
    const suffix = scale === 1 ? "" : `@${scale}x`;
    await sharp(svg, { density: (72 * px) / 24 })
      .resize(px, px)
      .png({ compressionLevel: 9 })
      .toFile(join(OUT, `${name}${suffix}.png`));
  }
  console.log(`${name}: ${PT}·${PT * 2}·${PT * 3}px`);
}
