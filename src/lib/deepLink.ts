// 웹의 로그인 경로를 알아보는 규칙.
// - 바깥(기기)에서 앱에 넘긴 주소(korleaguer://…?path=/…)를 거른다(isAuthPath·linksToAuthPath, src/app/+native-intent.tsx).
// - 로그인을 마치고 돌아갈 화면에서 로그인 경로를 뺀다(isLoginPath, lib/login.ts·WebScreen, korleaguer-app#86).
// node로 바로 테스트하려고(test/deepLink.test.mjs) 다른 파일을 가져오지 않는다.

/** 퍼센트로 몇 겹까지 풀어 볼까. 이보다 많이 감싼 값은 정상 링크가 아니라고 보고 막는다 */
const MAX_DECODE = 5;

/**
 * "%61" 같은 퍼센트 글자를 한 바이트씩 푼다. 오류를 내지 않으려고 decodeURIComponent를 쓰지 않는다.
 * 한글처럼 여러 바이트인 글자는 깨지지만, 여기서는 'auth'·'.'·'/'·'\'만 알아보면 된다
 */
function decodeOnce(value: string): string {
  return value.replace(/%([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

/**
 * 경로의 첫 칸(소문자). 브라우저가 주소를 고치는 방식을 흉내 낸다:
 * ?·# 뒤는 버리고, 탭·줄바꿈은 지우고, 역빗금은 빗금으로, 빈 칸("//")과 "."은 건너뛰고, ".."은 앞 칸을 지운다.
 * ";" 뒤(경로 매개변수)도 버린다. 브라우저처럼 "%2e"도 점으로 본다("/a%3Fb/%2e%2e/auth" → "auth"; 풀어 본 겹에서는
 * 풀린 "?"가 앞을 잘라 버려 이 겹에서 잡아야 한다). "/x/.././/Auth;a/complete" → "auth"
 */
function firstSegment(path: string): string {
  const segments: string[] = [];
  const clean = path.split(/[?#]/)[0].replace(/[\t\n\r]/g, "").replace(/\\/g, "/");
  for (const raw of clean.split("/")) {
    const segment = raw.split(";")[0].trim().replace(/%2e/gi, ".");
    if (segment === "" || segment === ".") continue;
    if (segment === "..") segments.pop();
    else segments.push(segment);
  }
  return (segments[0] ?? "").toLowerCase();
}

/**
 * 경로의 첫 칸이 names 가운데 하나인가. 퍼센트로 감싼 것을 한 겹씩 벗기며 볼 때마다 확인한다.
 * 너무 여러 겹이면 그렇다고(막는 쪽으로) 둔다
 */
function firstSegmentIn(value: string, names: readonly string[]): boolean {
  let current = value;
  for (let i = 0; i <= MAX_DECODE; i++) {
    if (names.includes(firstSegment(current))) return true;
    const next = decodeOnce(current);
    if (next === current) return false;
    current = next;
  }
  return true;
}

/** 웹뷰에 열면 웹의 로그인 경로(/auth, /auth/…)로 가는 값인가 */
export function isAuthPath(value: string): boolean {
  return firstSegmentIn(value, ["auth"]);
}

/**
 * 로그인 도중에만 지나는 경로인가: 웹의 로그인 시작·마무리(/auth/login/kakao, /auth/complete)와 그 뒤 서버의 로그인 시작 주소
 * (/oauth2/authorization/kakao). 로그인을 마치고 이 경로로 돌아가면 로그인이 처음부터 다시 시작된다
 */
export function isLoginPath(value: string): boolean {
  return firstSegmentIn(value, ["auth", "oauth2"]);
}

/**
 * 바깥에서 들어온 앱 주소의 매개변수 가운데 로그인 경로가 있는가. 화면이 웹뷰에 여는 값은 path지만,
 * 이름을 바꿔 보내거나(Path) 겹쳐 보내도(?path=/&path=/auth/…) 놓치지 않게 모든 값을 본다.
 * "korleaguer://home-sub?path=%2Fauth%2Fcomplete%3Fcode%3D…" → true
 */
export function linksToAuthPath(url: string): boolean {
  const start = url.indexOf("?");
  if (start < 0) return false;
  // # 뒤에 붙인 값도 보려고 #를 매개변수 구분으로 본다
  const query = url.slice(start + 1).replace(/#/g, "&");
  for (const pair of query.split("&")) {
    const equals = pair.indexOf("=");
    const value = equals < 0 ? pair : pair.slice(equals + 1);
    if (isAuthPath(value.replace(/\+/g, " "))) return true;
  }
  return false;
}
