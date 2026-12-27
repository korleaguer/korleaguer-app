// 바깥에서 들어온 앱 주소가 웹의 로그인 경로(/auth/…)를 열지 못하는지(src/lib/deepLink.ts, korleaguer-app#84),
// 로그인을 마치고 돌아갈 화면에서 로그인 경로를 알아보는지(korleaguer-app#86).
// 실행: node --test "test/*.test.mjs" (node 기본 테스트 도구. node가 .ts의 타입만 지우고 바로 읽는다)
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isAuthPath, isLoginPath, linksToAuthPath } from "../src/lib/deepLink.ts";

describe("isAuthPath", () => {
  it("로그인 경로를 막는다", () => {
    for (const path of [
      "/auth",
      "/auth/",
      "/auth/complete?code=x&verifier=y&next=/records",
      "/auth/login/kakao",
      "/AUTH/complete",
      "/Auth/Complete",
      "//auth/complete",
      "///auth/complete",
      "/./auth/complete",
      "/.//auth/complete",
      "/x/../auth/complete",
      "/../auth/complete",
      "/%61uth/complete",
      "/%41UTH/complete",
      "/%2e/auth/complete",
      "/%2E%2E/auth/complete",
      "/a%3Fb/%2e%2e/auth/complete",
      "/a%23b/.%2E/auth/complete",
      "%2Fauth%2Fcomplete",
      "%252Fauth%252Fcomplete",
      "/%252561uth/complete",
      "\\auth\\complete",
      "/%5Cauth/complete",
      "/au\tth/complete",
      "/au%0Ath/complete",
      "/auth;x/complete",
      "/ auth/complete",
    ]) {
      assert.equal(isAuthPath(path), true, path);
    }
  });

  it("보통 경로는 그대로 둔다", () => {
    for (const path of [
      "/",
      "/players/1",
      "/news?player=%EC%9D%B4%EC%A0%95%ED%9B%84",
      "/news?next=/auth/complete",
      "/videos",
      "/author",
      "/authx/complete",
      "/players/auth",
      "/records#auth",
      "",
    ]) {
      assert.equal(isAuthPath(path), false, path);
    }
  });

  it("여러 겹으로 감싼 값은 막는 쪽으로 둔다", () => {
    let path = "/players/1";
    for (let i = 0; i < 7; i++) path = encodeURIComponent(path).replace(/%/g, "%25");
    assert.equal(isAuthPath(path), true);
  });
});

describe("linksToAuthPath", () => {
  it("path 값이 로그인 경로면 막는다", () => {
    for (const url of [
      "korleaguer://home-sub?path=/auth/complete?code=x&verifier=y&next=/records",
      "korleaguer://home-sub?path=%2Fauth%2Fcomplete%3Fcode%3Dx",
      "korleaguer://players-sub?path=/.//auth/complete",
      "korleaguer://news-sub?path=/%61uth/complete",
      "korleaguer://home-sub?path=/a%253Fb/%252e%252e/auth/complete",
      "korleaguer://news?path=/auth/complete&at=1",
      "korleaguer://home-sub?path=/&path=/auth/complete",
      "korleaguer://home-sub?Path=/auth/complete",
      "korleaguer://home-sub#?path=/auth/complete",
      "korleaguer://home-sub?path=+/auth/complete",
      "/home-sub?path=/auth/complete",
    ]) {
      assert.equal(linksToAuthPath(url), true, url);
    }
  });

  it("보통 앱 주소는 그대로 둔다", () => {
    for (const url of [
      "korleaguer://home-sub?path=/players/1",
      "korleaguer://news?path=%2Fnews%3Fplayer%3D%25EC%259D%25B4",
      "korleaguer://home-sub?path=/news%3Fnext%3D%2Fauth%2Fcomplete",
      "korleaguer://players",
      "korleaguer://",
      "/home-sub?path=/records",
    ]) {
      assert.equal(linksToAuthPath(url), false, url);
    }
  });
});

describe("isLoginPath", () => {
  it("로그인 도중에 지나는 경로를 알아본다", () => {
    for (const path of [
      "/auth/login/kakao",
      "/auth/login/google",
      "/auth/complete?code=x&verifier=y&next=/records",
      "/auth",
      "/oauth2/authorization/kakao",
      "/oauth2/authorization/google?app=1",
      "/OAuth2/authorization/kakao",
      "/oauth2",
      "/%6Fauth2/authorization/kakao",
      "/x/../oauth2/authorization/kakao",
    ]) {
      assert.equal(isLoginPath(path), true, path);
    }
  });

  it("보통 화면은 그대로 둔다", () => {
    for (const path of [
      "/",
      "/players/1",
      "/records?stat=hr",
      "/news?next=/auth/complete",
      "/privacy",
      "/author",
      "/oauth",
      "/oauth2x/authorization/kakao",
      "/records#oauth2",
    ]) {
      assert.equal(isLoginPath(path), false, path);
    }
  });
});
