// 안드로이드 앱 권한(app.json android.permissions). JSON에는 이유를 적을 수 없어 여기서 지킨다.
// 실행: node --test "test/*.test.mjs"
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const android = JSON.parse(readFileSync(new URL("../app.json", import.meta.url), "utf8")).expo.android;

describe("안드로이드 권한", () => {
  it("네트워크 상태 권한이 있다(없으면 인터넷이 끊겨도 웹뷰가 알아채지 못해 오류 안내가 '잠시 뒤' 문구로 나온다, #105)", () => {
    assert.ok(android.permissions?.includes("android.permission.ACCESS_NETWORK_STATE"));
  });
});
