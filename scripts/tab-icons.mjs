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
const OUT = join(APP, "assets/tab-icons");
const sharp = createRequire(join(WEB, "package.json"))("sharp");

const PT = 30;
for (const file of (await readdir(SRC)).filter((f) => f.endsWith(".svg")).sort()) {
  const svg = Buffer.from((await readFile(join(SRC, file), "utf8")).replaceAll("#09244B", "#000"));
  const name = file.replace(/\.svg$/, "");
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
