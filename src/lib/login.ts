// 앱 로그인(korleaguer-app#76, 서버 korleaguer-server#525).
// 구글은 웹뷰 안 로그인을 막는다(disallowed_useragent). 그래서 웹의 로그인 버튼이 로그인 시작 주소로 가려 하면 웹뷰에서 막고,
// 같은 주소에 ?app=1을 붙여 시스템 로그인 창(iOS ASWebAuthenticationSession, 안드로이드 Custom Tabs)으로 연다.
// 시스템 창의 쿠키는 웹뷰와 나뉘어 있어서, 서버는 로그인이 끝나면 한 번 쓰는 60초 코드를 korleaguer://auth?code=… 로 돌려준다.
// 앱은 그 코드로 웹뷰를 웹 /auth/complete?code=…&next=… 에 보내고, 웹 서버가 코드를 로그인 쿠키로 바꿔 웹뷰에 넣는다.
import * as WebBrowser from "expo-web-browser";

import { isOwnSite, isSitePath, webUrl } from "@/lib/site";

/** 서버가 로그인이 끝나면 보내는 앱 주소(앱 설정 scheme이 korleaguer, 서버 LoginSuccessHandler.APP_RETURN) */
export const AUTH_RETURN = "korleaguer://auth";

/** 우리 사이트의 카카오·구글 로그인 시작 주소(Spring Security 기본 주소) */
const LOGIN_START = /^\/oauth2\/authorization\/(kakao|google)$/;

/** 이 주소가 우리 사이트의 로그인 시작 주소면 시스템 창으로 열 주소(?app=1을 붙인 것), 아니면 null */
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

/** 로그인을 마친 웹뷰가 열 웹 주소. next는 로그인 버튼을 누른 화면(우리 사이트 경로만, 아니면 홈) */
export function completeUrl(code: string, next: string): string {
  const back = isSitePath(next) && !LOGIN_START.test(next.split(/[?#]/)[0]) ? next : "/";
  return webUrl("/auth/complete") + "?" + new URLSearchParams({ code, next: back }).toString();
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
    const result = await WebBrowser.openAuthSessionAsync(loginUrl, AUTH_RETURN, { preferEphemeralSession: true });
    if (result.type !== "success") return null;
    const code = codeOf(result.url);
    return code === null ? null : completeUrl(code, next);
  } catch {
    return null;
  } finally {
    signingIn = false;
  }
}
