// 탭 화면을 언제나 누를 수 있게 둔 덮기(src/app/_layout.tsx의 ALWAYS_TOUCHABLE, korleaguer-app#94)가 설치한 Expo Router에서도 먹는지.
// Expo Router 네이티브 탭은 고르지 않은 탭 화면에 pointerEvents "none"을 주고, 고른 탭을 useDeferredValue로 늦춰 읽어 탭을 바꾼 직후
// 아이폰에서 새 탭 화면이 잠깐 눌리지 않았다. 앱은 Trigger의 unstable_nativeProps로 pointerEvents를 덮는다. 이 덮기는 라이브러리가
// nativeProps를 자기가 넣은 pointerEvents '뒤에' 펼칠 때만 먹으므로, Expo Router를 올렸을 때 이 순서가 바뀌면 여기서 알린다.
// 라이브러리가 pointerEvents를 더 넣지 않게 되면(Expo의 TODO ENG-20736) 덮기는 할 일이 없을 뿐 해가 없으니 통과시킨다.
// 실행: node --test "test/*.test.mjs"
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const nativeTabsDir = new URL("../node_modules/expo-router/build/native-tabs/", import.meta.url);

function source(file) {
  return readFileSync(new URL(file, nativeTabsDir), "utf8");
}

/** 탭 화면 하나를 그리는 Screen 함수 본문(다음 function 선언 전까지) */
function screenFunction(file) {
  const text = source(file);
  const start = text.indexOf("function Screen(");
  assert.notEqual(start, -1, `${file}에 Screen 함수가 없습니다`);
  const end = text.indexOf("\nfunction ", start + 1);
  return text.slice(start, end === -1 ? undefined : end);
}

describe("탭 화면 pointerEvents 덮기", () => {
  it("Trigger의 unstable_nativeProps가 탭 화면 옵션 nativeProps로 간다", () => {
    const trigger = source("NativeTabTrigger.js");
    assert.match(trigger, /nativeProps:\s*unstable_nativeProps/);
  });

  it("nativeProps의 ios·android를 뺀 나머지를 탭 화면에 펼칠 값으로 꺼낸다", () => {
    const shared = source("NativeTabsView.shared.js");
    assert.match(shared, /\.\.\.nativeRestOverrides\s*}\s*=\s*options\.nativeProps/);
  });

  for (const file of ["NativeTabsView.ios.js", "NativeTabsView.android.js"]) {
    it(`${file}: 라이브러리가 넣는 pointerEvents 뒤에 nativeProps를 펼친다`, () => {
      const screen = screenFunction(file);
      const spread = screen.indexOf("...shared.nativeRestOverrides");
      assert.notEqual(spread, -1, "nativeProps를 탭 화면에 펼치지 않습니다");
      // 라이브러리가 pointerEvents를 여러 번 넣으면 마지막 것이 이긴다. 마지막 것보다 뒤에 펼쳐야 덮기가 먹는다
      const pointerEvents = screen.lastIndexOf("pointerEvents:");
      if (pointerEvents === -1) {
        // Screen이 직접 넣지 않으면 공용 파일에서도 넣지 않아야 한다(자리만 옮겨 shared 묶음째 펼치면 여기서 잡는다)
        assert.doesNotMatch(source("NativeTabsView.shared.js"), /pointerEvents/, "pointerEvents를 넣는 자리가 옮겨져 덮기를 확인할 수 없습니다");
        return;
      }
      assert.ok(spread > pointerEvents, "nativeProps가 pointerEvents보다 먼저 펼쳐져 덮기가 먹지 않습니다");
    });
  }
});
