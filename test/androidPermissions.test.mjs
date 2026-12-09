// 안드로이드 앱 권한(app.json android.permissions·blockedPermissions). JSON에는 이유를 적을 수 없어 여기서 지킨다.
// 실행: node --test "test/*.test.mjs"
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const android = JSON.parse(readFileSync(new URL("../app.json", import.meta.url), "utf8")).expo.android;

describe("안드로이드 권한", () => {
  it("네트워크 상태 권한이 있다(없으면 인터넷이 끊겨도 웹뷰가 알아채지 못해 오류 안내가 '잠시 뒤' 문구로 나온다, #105)", () => {
    assert.ok(android.permissions?.includes("android.permission.ACCESS_NETWORK_STATE"));
  });

  // Expo 기본 틀이 넣지만 이 앱은 쓰지 않는 권한(#106). 다른 앱 위에 표시는 React Native 개발 도구용이다.
  // 저장소 쓰기는 웹뷰 내려받기가 안드로이드 9 이하에서 요청하지만, 앱 안 웹에는 내려받기가 없다(유일한 '그림 저장'은
  // 그림 공유를 모르는 앱에서 숨긴다, 웹 PlayerShare). 앱에서 내려받기·그림 저장을 붙이면 이 목록을 다시 본다.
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
