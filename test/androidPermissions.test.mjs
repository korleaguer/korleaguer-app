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

  // Expo 기본 틀이 넣지만 이 앱은 쓰지 않는 권한(#106). 다른 앱 위에 표시는 개발 메뉴용이고, 웹뷰 앱이라 기기 저장소를 읽고 쓰지 않는다.
  // 진동(VIBRATE)은 손끝 진동(src/lib/haptics.ts)이 쓰므로 막지 않는다
  it("쓰지 않는 권한은 막고, 쓰는 권한은 막지 않는다", () => {
    for (const name of ["SYSTEM_ALERT_WINDOW", "READ_EXTERNAL_STORAGE", "WRITE_EXTERNAL_STORAGE"]) {
      assert.ok(android.blockedPermissions?.includes(`android.permission.${name}`), `${name}을 막지 않았습니다`);
    }
    for (const name of ["INTERNET", "ACCESS_NETWORK_STATE", "VIBRATE"]) {
      assert.ok(!android.blockedPermissions?.includes(`android.permission.${name}`), `${name}은 앱이 쓰므로 막으면 안 됩니다`);
    }
  });
});
