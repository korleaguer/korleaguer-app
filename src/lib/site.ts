// 앱이 띄우는 웹(KOR Leaguer 웹)과 웹·앱 사이 약속.
import Constants from "expo-constants";
import { Platform } from "react-native";

/**
 * 웹 주소. 기본은 운영 주소이고, 개발 때는 EXPO_PUBLIC_WEB_URL로 바꾼다.
 * 예: EXPO_PUBLIC_WEB_URL=http://localhost:3000 npx expo start (iOS 시뮬레이터는 Mac의 localhost에 닿는다)
 * EXPO_PUBLIC_ 값은 번들을 만들 때 코드에 박히므로, 바꾸면 개발 서버를 다시 켠다.
 */
export const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL || "https://pigeon.ddns.net").replace(/\/+$/, "");

/** "https://a.b:8080/x?y" → "https://a.b:8080" (소문자). http·https가 아니면 null */
function originOf(url: string): string | null {
  const m = /^(https?:\/\/[^/?#]+)/i.exec(url);
  return m ? m[1].toLowerCase() : null;
}

const WEB_ORIGIN = originOf(WEB_URL);

/** 우리 웹 주소인가. 우리 웹이면 앱 안(웹뷰)에서, 아니면 앱 밖에서 연다 */
export function isOwnSite(url: string): boolean {
  return WEB_ORIGIN !== null && originOf(url) === WEB_ORIGIN;
}

/** 탭 첫 화면 경로("/players") → 전체 주소 */
export function webUrl(path: string): string {
  return WEB_URL + path;
}

const appVersion = Constants.expoConfig?.version ?? "0";

/**
 * 웹뷰가 보내는 User-Agent 끝에 붙는 이름. 웹 서버 기록에서 앱 접속을 구분할 때 쓴다.
 * 예: "... Mobile/15E148 KORLeaguerApp/0.1.0 (ios)"
 */
export const APP_USER_AGENT = `KORLeaguerApp/${appVersion} (${Platform.OS})`;

/** 웹이 앱 이벤트를 받는 이름. 웹은 window에서 이 이름으로 듣는다(web/src/components/AppBridge.tsx) */
const APP_EVENT = "korleaguer:app";

/**
 * 웹 문서가 만들어지자마자(내용을 읽기 전에) 실행하는 스크립트.
 * - <html data-app="ios|android">: 웹이 앱 안에서만 쓰는 모양(위쪽 메뉴 숨기기 등)을 이 표시로 켠다.
 *   <html>이 아직 없을 수 있어서, 생기는 순간 붙인다(첫 화면이 그려지기 전).
 * - window.KORLeaguerApp: 웹 스크립트가 앱 안인지, 어느 기기·버전인지 알 수 있게.
 * - 화면 확대(두 손가락 벌리기) 막기: 앱처럼 보이게. 웹 자체의 viewport 설정은 그대로 둔다.
 * - 문서의 글과 틀이 준비되면(DOMContentLoaded) 앱에 {type:"ready"}를 보낸다(WebMessage).
 * 마지막 `true;`는 react-native-webview가 요구하는 값(없으면 iOS에서 경고).
 */
export const APP_BOOT_SCRIPT = `(function () {
  var platform = ${JSON.stringify(Platform.OS)};
  window.KORLeaguerApp = { platform: platform, version: ${JSON.stringify(appVersion)} };
  function mark() {
    var root = document.documentElement;
    if (!root) return false;
    root.setAttribute("data-app", platform);
    return true;
  }
  if (!mark()) {
    var observer = new MutationObserver(function () { if (mark()) observer.disconnect(); });
    observer.observe(document, { childList: true });
  }
  document.addEventListener("DOMContentLoaded", function () {
    var meta = document.querySelector('meta[name="viewport"]');
    if (meta) meta.setAttribute("content", "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no");
    // 글과 틀이 준비됐다고 앱에 알린다. 사진·로고를 다 받을 때까지(load) 기다리지 않고 바로 화면을 보여 주려고.
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({ type: "ready" }));
  });
})();
true;`;

export type AppEvent =
  /** 다른 탭이나 다른 앱에 갔다가 이 탭으로 돌아왔다 → 웹이 최신 데이터로 다시 그린다 */
  | { type: "focus" }
  /** 지금 보고 있는 탭을 한 번 더 눌렀다 → 탭 첫 화면으로, 이미 첫 화면이면 맨 위로 */
  | { type: "tab-root"; path: string };

/** 웹뷰 안 스크립트가 앱으로 보내는 메시지(window.ReactNativeWebView.postMessage, JSON 문자열) */
export type WebMessage = { type: "ready" };

/** 앱이 모르는 모양이면 null */
export function parseWebMessage(data: string): WebMessage | null {
  try {
    const message: unknown = JSON.parse(data);
    if (typeof message === "object" && message !== null && (message as { type?: unknown }).type === "ready") {
      return { type: "ready" };
    }
  } catch {
    // 웹이 다른 용도로 보낸 문자열은 무시한다
  }
  return null;
}

/** 웹에 앱 이벤트를 보내는 스크립트(webview.injectJavaScript에 넣는다) */
export function appEventScript(event: AppEvent): string {
  return `window.dispatchEvent(new CustomEvent(${JSON.stringify(APP_EVENT)}, { detail: ${JSON.stringify(event)} })); true;`;
}
