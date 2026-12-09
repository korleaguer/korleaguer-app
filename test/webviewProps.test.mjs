// 웹뷰에 숫자 자리로 정해진 속성에 글자 값을 그대로 넘기지 않는지(korleaguer-app#102).
// react-native-webview의 부품 명세(RNCWebViewNativeComponent.ts, 새 구조 Fabric이 읽는다)는 속성마다 형을 정한다.
// 안드로이드 부품은 숫자(Double·Float·Int32) 자리에 글자가 오면 형 변환에 실패해 앱이 꺼진다. 아이폰 웹뷰는 "normal" 같은
// 글자를 숫자로 바꿔 넘기지만(WebView.ios의 processDecelerationRate) 안드로이드 웹뷰는 받은 값을 그대로 넘긴다.
// 그래서 WebScreen이 이런 속성에 글자를 넘기면 아이폰에서는 멀쩡하고 안드로이드에서만 켜자마자 꺼진다.
// 실행: node --test "test/*.test.mjs"
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const spec = readFileSync(
  new URL("../node_modules/react-native-webview/src/RNCWebViewNativeComponent.ts", import.meta.url),
  "utf8",
);
const screen = readFileSync(new URL("../src/components/WebScreen.tsx", import.meta.url), "utf8");

/** 부품 명세 NativeProps의 맨 윗단 속성 가운데 숫자 형인 것의 이름 */
function numericProps() {
  const start = spec.indexOf("export interface NativeProps");
  assert.notEqual(start, -1, "부품 명세에 NativeProps가 없습니다");
  const body = spec.slice(start, spec.indexOf("\n}", start));
  // 맨 윗단 속성은 두 칸 들여쓰기다(안쪽 객체의 top·left 같은 것은 더 깊다)
  return [...body.matchAll(/^ {2}(\w+)\??: (?:WithDefault<)?(?:Double|Float|Int32)\b/gm)].map((m) => m[1]);
}

describe("웹뷰 숫자 속성", () => {
  const props = numericProps();

  it("부품 명세에서 숫자 속성을 찾는다(라이브러리 모양이 바뀌면 여기서 알린다)", () => {
    for (const name of ["decelerationRate", "textZoom"]) assert.ok(props.includes(name), `${name}을 찾지 못했습니다`);
  });

  for (const name of props) {
    it(`${name}에 글자 값을 그대로 넘기지 않는다`, () => {
      // name="...", name={"..."}, name={`...`}를 모두 잡는다
      const stringValue = new RegExp("\\b" + name + "=(?:[\"']|\\{\\s*[\"'`])");
      assert.doesNotMatch(screen, stringValue, `${name}에 글자를 넘기면 안드로이드에서 앱이 꺼집니다`);
    });
  }
});
