// 안드로이드 화면 쌓기 움직임(#97)이 기대는 라이브러리 사정을 지킨다. react-native-screens를 올렸을 때
// 움직임이 다시 길어지거나 이름이 바뀌면 여기서 알린다.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { stackAnimationFor } from "../src/lib/stackAnimation.ts";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const anim = (name) => read(`node_modules/react-native-screens/android/src/main/res/base/anim/${name}.xml`);

test("안드로이드는 ios_from_right, 동작 줄이기면 none, 아이폰은 라이브러리 기본", () => {
  assert.equal(stackAnimationFor("android", false), "ios_from_right");
  assert.equal(stackAnimationFor("android", true), "none");
  assert.equal(stackAnimationFor("ios", false), undefined);
  assert.equal(stackAnimationFor("ios", true), undefined);
});

test("ios_from_right는 열고 닫는 네 움직임 모두 시스템 짧은 길이(config_shortAnimTime)다", () => {
  for (const name of [
    "rns_ios_from_right_foreground_open",
    "rns_ios_from_right_background_open",
    "rns_ios_from_right_foreground_close",
    "rns_ios_from_right_background_close",
  ]) {
    const xml = anim(name);
    const durations = [...xml.matchAll(/android:duration="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(durations.length > 0, `${name}에 길이가 없다`);
    for (const d of durations) assert.equal(d, "@android:integer/config_shortAnimTime", `${name}: ${d}`);
  }
});

test("라이브러리가 ios_from_right와 none을 안드로이드 움직임으로 받는다", () => {
  const src = read("node_modules/react-native-screens/android/src/main/java/com/swmansion/rnscreens/utils/FragmentTransactionKt.kt");
  assert.match(src, /StackAnimation\.IOS_FROM_RIGHT ->\s*this\.setCustomAnimations\(\s*R\.anim\.rns_ios_from_right_foreground_open/);
  assert.match(src, /StackAnimation\.NONE ->\s*this\.setCustomAnimations\(\s*R\.anim\.rns_no_animation_20/);
});
