// 앱 로그인(korleaguer-app#76, 서버 korleaguer-server#525).
// 구글은 웹뷰 안 로그인을 막는다(disallowed_useragent). 그래서 웹의 로그인 버튼이 로그인 시작 주소로 가려 하면 웹뷰에서 막고,
// 같은 주소에 ?app=1을 붙여 시스템 로그인 창(iOS ASWebAuthenticationSession, 안드로이드 Custom Tabs)으로 연다.
// 시스템 창의 쿠키는 웹뷰와 나뉘어 있어서, 서버는 로그인이 끝나면 한 번 쓰는 60초 코드를 korleaguer://auth?code=… 로 돌려준다.
// 앱은 그 코드로 웹뷰를 웹 /auth/complete?code=…&next=… 에 보내고, 웹 서버가 코드를 로그인 쿠키로 바꿔 웹뷰에 넣는다.
// 코드는 로그인을 시작한 이 앱에만 묶인다(PKCE, RFC 7636 S256, korleaguer-app#78·korleaguer-server#535). 로그인마다 앱만 아는
// 비밀 값(verifier)을 만들어 그 SHA-256(challenge)을 시작 주소에 붙이고, 완료 주소에 verifier를 붙인다. 같은 앱 주소(korleaguer://)를
// 등록한 다른 앱이 코드를 가로채도 verifier를 몰라 로그인하지 못한다.
import * as Crypto from "expo-crypto";
import * as WebBrowser from "expo-web-browser";

import { isLoginPath } from "@/lib/deepLink";
import { isOwnSite, isSitePath, webUrl } from "@/lib/site";

/** 서버가 로그인이 끝나면 보내는 앱 주소(앱 설정 scheme이 korleaguer, 서버 LoginSuccessHandler.APP_RETURN) */
export const AUTH_RETURN = "korleaguer://auth";

/** 우리 사이트의 카카오·구글 로그인 시작 주소(Spring Security 기본 주소) */
const LOGIN_START = /^\/oauth2\/authorization\/(kakao|google)$/;

/** 이 주소가 우리 사이트의 로그인 시작 주소면 시스템 창으로 열 주소(?app=1을 붙인 것, signIn이 challenge를 더 붙인다), 아니면 null */
export function appLoginUrl(url: string): string | null {
  if (!isOwnSite(url)) return null;
  const { pathname } = new URL(url);
  if (!LOGIN_START.test(pathname)) return null;
  return webUrl(pathname + "?app=1");
}

/** 서버가 돌려준 앱 주소에서 코드를 꺼낸다. 실패·취소(?error=…)거나 모양이 다르면 null */
export function codeOf(returnUrl: string): string | null {
  if (!returnUrl.startsWith(AUTH_RETURN + "?")) return null;
  const code = new URLSearchParams(returnUrl.slice(AUTH_RETURN.length + 1)).get("code");
  // 서버 코드는 base64url 43자(32바이트)다. 다른 글자가 섞였으면 받지 않는다(웹 주소에 그대로 넣는다)
  return code !== null && /^[A-Za-z0-9_-]{43}$/.test(code) ? code : null;
}

/**
 * 로그인을 마친 웹뷰가 열 웹 주소. next는 로그인 버튼을 누른 화면(우리 사이트 경로만, 아니면 홈).
 * next가 로그인 도중에 지나는 경로(/auth/…, /oauth2/…)면 홈으로 보낸다. 그대로 두면 /auth/complete가 그 경로로 보내
 * 로그인이 처음부터 다시 시작되고 시스템 로그인 창이 또 뜬다(korleaguer-app#86)
 */
export function completeUrl(code: string, verifier: string, next: string): string {
  const back = isSitePath(next) && !isLoginPath(next) ? next : "/";
  return webUrl("/auth/complete") + "?" + new URLSearchParams({ code, verifier, next: back }).toString();
}

/** base64url 글자 64개. 바이트를 64로 나눈 나머지로 고르면(256 = 64 × 4) 치우치지 않는다 */
const URL_SAFE = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** PKCE verifier: 무작위 43자(43 × 6 = 258비트). RFC 7636이 허용하는 글자만 쓴다 */
export function newVerifier(): string {
  return Array.from(Crypto.getRandomBytes(43), (byte) => URL_SAFE[byte % 64]).join("");
}

/** PKCE S256 challenge: verifier의 SHA-256을 채움 없는 base64url로 쓴 43자 */
export async function challengeOf(verifier: string): Promise<string> {
  const base64 = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
    encoding: Crypto.CryptoEncoding.BASE64,
  });
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** 시스템 로그인 창이 열려 있나(두 번 눌러 창이 겹쳐 뜨지 않게) */
let signingIn = false;

/**
 * 시스템 로그인 창으로 로그인하고, 끝나면 웹뷰가 열 주소(/auth/complete…)를 돌려준다. 닫거나 실패하면 null(웹은 그대로).
 * 아이폰은 이전 로그인 쿠키를 남기지 않는 창(preferEphemeralSession)으로 연다. 그래야 '다른 계정으로 로그인'이 되고,
 * 공급자 쿠키가 Safari와 섞이지 않는다. 대신 아이폰은 쿠키 사용 동의 창을 띄우지 않는다.
 */
export async function signIn(loginUrl: string, next: string): Promise<string | null> {
  if (signingIn) return null;
  signingIn = true;
  try {
    const verifier = newVerifier();
    const start = loginUrl + "&" + new URLSearchParams({ challenge: await challengeOf(verifier) }).toString();
    const result = await WebBrowser.openAuthSessionAsync(start, AUTH_RETURN, { preferEphemeralSession: true });
    if (result.type !== "success") return null;
    const code = codeOf(result.url);
    return code === null ? null : completeUrl(code, verifier, next);
  } catch {
    return null;
  } finally {
    signingIn = false;
  }
}
