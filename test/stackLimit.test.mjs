// 한 탭에 쌓아 두는 화면 수 한도(src/lib/stackLimit.ts, korleaguer-app#96): 새 화면을 쌓기 전에 어느 화면을 빼는지.
// 실행: node --test "test/*.test.mjs" (node 기본 테스트 도구. node가 .ts의 타입만 지우고 바로 읽는다)
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { MAX_SCREENS_PER_TAB, screensToDrop } from "../src/lib/stackLimit.ts";

const SUB = "home-sub";

/** 탭 첫 화면(index) 위에 하위 화면 n장 */
function stack(subs) {
  return [{ key: "root", name: "index" }, ...Array.from({ length: subs }, (_, i) => ({ key: `s${i + 1}`, name: SUB }))];
}

describe("screensToDrop", () => {
  it("한도는 탭 첫 화면 포함 10장이다", () => {
    assert.equal(MAX_SCREENS_PER_TAB, 10);
  });

  it("쌓아도 한도를 넘지 않으면 빼지 않는다", () => {
    assert.deepEqual(screensToDrop(stack(0), SUB), []);
    assert.deepEqual(screensToDrop(stack(8), SUB), []);
  });

  it("한도에 닿으면 탭 첫 화면 바로 위의 가장 오래된 하위 화면 하나를 뺀다", () => {
    assert.deepEqual(screensToDrop(stack(9), SUB), ["s1"]);
  });

  it("이미 한도를 넘었으면 쌓은 뒤 한도에 맞게 오래된 것부터 여럿 뺀다", () => {
    assert.deepEqual(screensToDrop(stack(11), SUB), ["s1", "s2", "s3"]);
  });

  it("탭 첫 화면과 지금 보이는 맨 위 화면은 빼지 않는다", () => {
    const routes = stack(4);
    const dropped = screensToDrop(routes, SUB, 2);
    assert.deepEqual(dropped, ["s1", "s2", "s3"]);
    assert.ok(!dropped.includes("root"));
    assert.ok(!dropped.includes("s4"));
  });

  it("딥 링크로 하위 화면부터 열린 탭은 맨 아래 하위 화면을 남긴다", () => {
    const routes = Array.from({ length: 10 }, (_, i) => ({ key: `s${i}`, name: SUB }));
    assert.deepEqual(screensToDrop(routes, SUB), ["s1"]);
  });

  it("하위 화면이 아닌 것(중간에 놓인 탭 첫 화면)은 건너뛰고 그다음 하위 화면을 뺀다", () => {
    const routes = [{ key: "root", name: "index" }, { key: "root2", name: "index" }, ...stack(8).slice(1)];
    assert.deepEqual(screensToDrop(routes, SUB), ["s1"]);
  });
});
