// 앱이 띄우는 웹(KOR Leaguer 웹)과 웹·앱 사이 약속.
import Constants from "expo-constants";
import { Platform } from "react-native";

import { isHapticStyle, type HapticStyle } from "@/lib/haptics";
import { parseShapePatch, type ShapePatch } from "@/lib/shape";

/**
 * 웹 주소. 기본은 운영 주소이고, 개발 때는 EXPO_PUBLIC_WEB_URL로 바꾼다.
 * 예: EXPO_PUBLIC_WEB_URL=http://localhost:3000 npx expo start (iOS 시뮬레이터는 Mac의 localhost에 닿는다)
 * EXPO_PUBLIC_ 값은 번들을 만들 때 코드에 박히므로, 바꾸면 개발 서버를 다시 켠다.
 */
const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL || "https://pigeon.ddns.net").replace(/\/+$/, "");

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

/** 웹 경로("/players/1?x=1") → 전체 주소. "/"로 시작하지 않는 값(딥 링크로 들어온 이상한 값 등)은 첫 화면으로 */
export function webUrl(path: string): string {
  return WEB_URL + (isSitePath(path) ? path : "/");
}

/** 우리 사이트 안 경로인가("/players"는 되고 "//다른곳"·"https://..."·"@다른곳"은 안 됨) */
export function isSitePath(path: unknown): path is string {
  return typeof path === "string" && path.startsWith("/") && !path.startsWith("//");
}

const appVersion = Constants.expoConfig?.version ?? "0";

/**
 * 이 앱이 할 수 있는 일. 웹은 window.KORLeaguerApp.features로 보고 모양·동작을 고른다.
 * 옛 앱(0.1.x)에는 이 값이 없으므로, 웹은 값이 없으면 옛 동작을 지킨다.
 * - "stack": 하위 화면(선수 페이지 등)을 네이티브 화면으로 쌓는다. 웹의 '뒤로' 버튼은 앱에 {type:"back"}을 보낸다.
 * - "news-tab": 아래 탭에 '뉴스'(/news)가 있다. 웹은 /news를 탭 첫 화면으로 보고('뒤로' 없음), 앱이 보내는
 *   {type:"navigate"}로 그 탭의 주소를 바꾼다(korleaguer-web#206).
 * - "three-tabs": 아래 탭에 기록이 없다. 웹은 /records를 쌓인 화면으로 보고 '뒤로' 버튼을 보인다(#60~).
 *   이름은 홈·선수·뉴스 3칸이던 때 붙였다. 영상 칸을 더한 4칸 앱도 /records는 탭이 아니라서 그대로 알린다.
 * - "videos-tab": 아래 탭에 '영상'(/videos)이 있다(#74, korleaguer-web#479). 웹은 /videos를 탭 첫 화면으로 보고 '뒤로'를 두지 않는다.
 * - "records-tab": 옛 값. 아래 탭 4번째가 '기록'(/records)이었다. #46~#59 빌드가 알리던 값이다. 웹은 이 값이 있으면 /records를 탭 첫 화면으로 본다.
 * - "share-image": 웹이 보낸 {type:"share-image"}의 그림을 앱이 받아 기기 공유 창에 그림 + 링크로 붙인다(#64, korleaguer-web#390).
 *   웹은 이 값이 있으면 선수 공유 창의 '그림 보내기'를 보인다. 아이폰만 알린다: 안드로이드의 RN Share는 글만 보내서
 *   그림을 보내려면 새 패키지(파일 저장·공유)가 필요하다(사용자 결정 2026-11-21, 새 패키지 없이 아이폰만).
 * - "login": 웹의 로그인 시작 주소를 가로채 시스템 로그인 창으로 연다(#77·#79, src/lib/login.ts). 웹은 이 값이 있어야 머리글
 *   사람 원(로그인·계정)을 보인다(korleaguer-web#504). 구글은 웹뷰 안 로그인을 막아서, 이 값이 없는 앱에서는 원을 숨긴다.
 * - "theme": 웹이 보낸 {type:"toggle-theme"}으로 앱 전체의 밝은·어두운 화면을 바꾼다(#126, src/lib/themeChoice.ts).
 *   웹은 이 값이 있어야 머리글의 바꾸기 단추를 보인다(korleaguer-web ThemeButton). 이 값이 없는 앱은 아래 탭이 기기 설정만 따른다.
 */
const APP_FEATURES: readonly string[] = [
  "stack",
  "haptic",
  "share",
  "news-tab",
  "three-tabs",
  "videos-tab",
  "login",
  "theme",
  ...(Platform.OS === "ios" ? ["share-image"] : []),
];

/**
 * 웹뷰가 보내는 User-Agent 끝에 붙는 이름. 웹 서버 기록에서 앱 접속과 앱 기능을 구분할 때 쓴다.
 * 예: "... Mobile/15E148 KORLeaguerApp/0.2.0 (ios; stack; haptic; share; news-tab; three-tabs; videos-tab; login; theme; share-image)"
 */
export const APP_USER_AGENT = `KORLeaguerApp/${appVersion} (${[Platform.OS, ...APP_FEATURES].join("; ")})`;

/** 웹이 앱 이벤트를 받는 이름. 웹은 window에서 이 이름으로 듣는다(web/src/components/AppBridge.tsx) */
const APP_EVENT = "korleaguer:app";

/**
 * 웹 문서가 만들어지자마자(내용을 읽기 전에) 실행하는 스크립트.
 * - <html data-app="ios|android">: 웹이 앱 안에서만 쓰는 모양(위쪽 메뉴 숨기기 등)을 이 표시로 켠다.
 *   <html>이 아직 없을 수 있어서, 생기는 순간 붙인다(첫 화면이 그려지기 전).
 * - window.KORLeaguerApp: 웹 스크립트가 앱 안인지, 어느 기기·버전·기능(features)인지 알 수 있게.
 * - 같은 사이트의 다른 화면으로 가는 링크를 누르면 웹 안에서 바꾸지 않고 앱에 {type:"open", path}를 보낸다.
 *   앱이 그 화면을 새 네이티브 화면으로 밀어 넣는다. 같은 주소에서 ?·# 뒤만 바뀌는 링크(필터 등)는 웹이 그대로 처리한다.
 *   React(Next.js 링크)보다 먼저 받도록 window의 capture 단계에서 듣고, 가로챈 클릭은 웹 이동만 막는다(preventDefault).
 *   누름은 웹으로 그대로 내려가 링크에 건 웹 동작(알림 치우기·창 닫기)이 돌고, Next 링크는 막힌 누름이라 이동하지 않는다.
 *   로그인 경로(/auth/…, /oauth2/…) 링크는 가로채지 않는다. 이 웹뷰가 따라가다 로그인 시작 주소에서 앱이 시스템 로그인 창을 연다.
 * - 화면 확대(두 손가락 벌리기)는 막지 않는다. 글자를 키워도 안 보이는 사람이 확대해 볼 수 있어야 한다(WCAG 1.4.4, #46).
 *   웹의 viewport 설정을 그대로 쓰고, 두 번 탭 확대는 웹이 막는다(touch-action: manipulation, korleaguer-web#264).
 * - 문서의 글과 틀이 준비되고(DOMContentLoaded) 화면에 한 번 그려지면 앱에 {type:"ready", title}을 보낸다(WebMessage).
 *   title은 문서 제목(document.title)이다. 앱이 화면 이름으로 쓴다(안드로이드 TalkBack이 새 화면 이름을 읽게).
 * - 기기 글자 크기 배율을 <html>의 CSS 변수 --app-font-scale로 넣는다(웹 globals.css가 앱 안 글자 크기에 쓴다).
 *   앱이 켜져 있는 동안 설정이 바뀌면 fontScaleScript로 다시 넣는다.
 * - 웹 안 창(<dialog>를 showModal로 연 것: 경기 상세·거론 구단)이 열려 있는지 새 문서마다(DOMContentLoaded) 한 번 {type:"modal", open}을
 *   보낸다. 앱은 이것으로 새 문서의 창 상태를 맞춘다. 열고 닫을 때는 웹이 직접 보낸다(korleaguer-web useAppModal, #298).
 *   안드로이드는 웹이 보내기 전부터 문서의 dialog[open]을 지켜보며 열고 닫힐 때도 보낸다(웹이 보내는 것과 같은 모양이다).
 * - 안드로이드: 웹이 세로 끌기를 직접 받는 곳(계산된 touch-action에 pan-y가 없는 요소와 그 안: 위로 밀어 치우는 알림 띠 등)을
 *   누르면 {type:"drag", active:true}를, 손가락을 떼면(pointerup·pointercancel) false를 보낸다. 누르는 동안 앱이 당겨서 새로고침을 끈다.
 *   아래로 내려가 있는 세로 스크롤 칸(영상 화면의 넘기는 칸 등) 안을 눌러도 보낸다. 이때는 손가락을 다 뗄 때(touchend·touchcancel) false다.
 * - 영상이 전체 화면에 들어가거나 나올 때 {type:"fullscreen", active}를 보낸다. 앱이 이 동안만 가로 화면을 허용한다(#57).
 *   표준(fullscreenchange)과 아이폰 영상 플레이어(webkitbeginfullscreen·webkitendfullscreen)를 모두 듣는다. 웹 수정은 필요 없다.
 * 마지막 `true;`는 react-native-webview가 요구하는 값(없으면 iOS에서 경고).
 */
export function appBootScript(fontScale: number): string {
  return `(function () {
  var platform = ${JSON.stringify(Platform.OS)};
  window.KORLeaguerApp = { platform: platform, version: ${JSON.stringify(appVersion)}, features: ${JSON.stringify(APP_FEATURES)} };
  function mark() {
    var root = document.documentElement;
    if (!root) return false;
    root.setAttribute("data-app", platform);
    root.style.setProperty("--app-font-scale", ${JSON.stringify(String(appFontScale(fontScale)))});
    return true;
  }
  if (!mark()) {
    var observer = new MutationObserver(function () { if (mark()) observer.disconnect(); });
    observer.observe(document, { childList: true });
  }
  window.addEventListener("click", function (event) {
    if (!window.ReactNativeWebView || event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var target = event.target;
    var link = target && target.closest ? target.closest("a[href]") : null;
    if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
    // 링크 안의 버튼·입력칸은 그 요소가 처리한다
    var control = target.closest("button, input, select, textarea, label, summary, [role=button]");
    if (control && link.contains(control)) return;
    var url = new URL(link.href, location.href);
    if (url.origin !== location.origin || url.pathname === location.pathname) return;
    // 로그인 버튼(/auth/login/kakao → /oauth2/authorization/kakao)은 화면이 아니다. 새 화면으로 쌓으면 그 화면 주소가
    // '로그인 뒤 돌아갈 화면'이 되어 로그인을 마치자마자 로그인이 다시 시작됐다. 이 웹뷰가 그대로 따라가게 두면
    // 앱이 로그인 시작 주소에서 이동을 막고 시스템 로그인 창을 연다(WebScreen shouldStartLoad, #86)
    if (/^\\/(auth|oauth2)(\\/|$)/i.test(url.pathname)) return;
    // 웹 이동만 막고 누름은 웹으로 그대로 내려보낸다. 링크에 건 웹 동작(알림 치우기·창 닫기)은 돌아야 하고,
    // Next 링크는 이미 막힌 누름(defaultPrevented)이면 이동하지 않는다(next/link onClick, #86)
    event.preventDefault();
    window.ReactNativeWebView.postMessage(JSON.stringify({ type: "open", path: url.pathname + url.search + url.hash }));
  }, true);
  // 안드로이드 웹뷰는 웹이 손짓을 직접 받는지 부모 뷰에 알리지 않는다. 그래서 페이지 맨 위에서 알림 띠처럼 웹이 끄는 곳을
  // 아래로 끌면 앱의 당겨서 새로고침 칸이 가로채 웹의 끌기가 끊기고 페이지가 새로고침된다. 문서는 맨 위인데 안쪽 칸이 내려가 있을 때
  // (영상 화면의 넘기는 칸) 앞으로 내리는 손짓도 그렇다.
  // 이런 곳을 누르면 앱에 알려 그동안 새로고침을 끄게 한다. 손가락을 떼거나 웹이 손짓을 놓치면 다시 켠다
  if (platform === "android") {
    var dragging = false;
    var setDragging = function (active) {
      if (active === dragging || !window.ReactNativeWebView) return;
      dragging = active;
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: "drag", active: active }));
    };
    // 누른 곳부터 위로(그림자 DOM 안까지) 올라가며 세로로 밀어도 화면이 움직이지 않게 한 요소(touch-action에 pan-y가 없다)가 있는가.
    // auto·manipulation이나 pan-y가 든 값이면 세로로 밀 때 화면이 움직이고, 맨 위에서 당기는 새로고침은 그 연장이라 둔다
    var ownsVerticalDrag = function (event) {
      var path = event.composedPath ? event.composedPath() : [event.target];
      for (var i = 0; i < path.length; i++) {
        var node = path[i];
        if (!node || node.nodeType !== 1) continue;
        var action = getComputedStyle(node).touchAction;
        if (action && action !== "auto" && action !== "manipulation" && !/pan-(y|up|down)/.test(action)) return true;
      }
      return false;
    };
    // 누른 곳부터 위로 올라가며 아래로 내려가 있는(scrollTop > 0) 세로 스크롤 칸이 있는가. 영상 화면(/videos)은 문서가 아니라 안쪽 칸이
    // 스크롤해서 문서 스크롤은 늘 0이고, 앱은 늘 '맨 위'로 알아 앞 영상으로 내리는 손짓을 새로고침이 가로챘다(#88).
    // 그 칸이 맨 위(첫 영상)면 두어서, 거기서 아래로 당기면 지금처럼 새로고침된다
    var scrollsVertically = function (node) {
      return /(auto|scroll|overlay)/.test(getComputedStyle(node).overflowY);
    };
    var insideScrolledArea = function (event) {
      var path = event.composedPath ? event.composedPath() : [event.target];
      for (var i = 0; i < path.length; i++) {
        var node = path[i];
        if (!node || node.nodeType !== 1 || !(node.scrollTop > 0)) continue;
        if (scrollsVertically(node)) return true;
      }
      return false;
    };
    // 누르는 순간 보낸 신호는 앱에 늦게 닿아, 누르자마자 빠르게 내리는 손짓(영상 넘기기)은 그 전에 새로고침이 잡을 수 있다.
    // 그래서 안쪽 칸이 내려가 있는 동안은 누르기 전부터 꺼 둔다. 그 칸이 맨 위로 돌아오거나 문서에서 빠지면 푼다
    var scrolledArea = null;
    // 웹이 끌기를 받는 곳을 누르고 있는가
    var owns = false;
    // 안쪽 칸 때문에 끈 것인가. 그 칸이 스크롤을 시작하면 브라우저가 누름을 놓았다고(pointercancel) 알리는데 손가락은 아직 화면에 있다.
    // 그때 다시 켜면 손짓 중간에 새로고침이 잡힐 수 있어서, 이때는 손가락을 다 뗄 때(touchend·touchcancel)까지 꺼 둔다
    var heldByScroll = false;
    var update = function () {
      var scrolled = !!scrolledArea && scrolledArea.isConnected && scrolledArea.scrollTop > 0;
      if (!scrolled) scrolledArea = null;
      setDragging(owns || heldByScroll || scrolled);
    };
    window.addEventListener("scroll", function (event) {
      var node = event.target;
      if (!node || node.nodeType !== 1) return;
      if (node !== scrolledArea) {
        if (!(node.scrollTop > 0) || !scrollsVertically(node)) return;
        scrolledArea = node;
      }
      update();
    }, { capture: true, passive: true });
    window.addEventListener("pointerdown", function (event) {
      if (!event.isPrimary) return;
      owns = ownsVerticalDrag(event);
      heldByScroll = !owns && insideScrolledArea(event);
      update();
    }, true);
    window.addEventListener("pointerup", function (event) {
      if (!event.isPrimary) return;
      owns = false;
      heldByScroll = false;
      update();
    }, true);
    window.addEventListener("pointercancel", function (event) {
      if (!event.isPrimary) return;
      owns = false;
      if (!heldByScroll) update();
    }, true);
    var releaseTouch = function (event) {
      if (!heldByScroll || event.touches.length > 0) return;
      heldByScroll = false;
      update();
    };
    window.addEventListener("touchend", releaseTouch, { capture: true, passive: true });
    window.addEventListener("touchcancel", releaseTouch, { capture: true, passive: true });
  }
  // 영상 전체 화면: 앱이 이 동안만 가로 화면을 허용한다. 이벤트가 겹쳐 와도 바뀔 때만 보낸다
  var fullscreen = false;
  function reportFullscreen(active) {
    if (active === fullscreen || !window.ReactNativeWebView) return;
    fullscreen = active;
    window.ReactNativeWebView.postMessage(JSON.stringify({ type: "fullscreen", active: active }));
  }
  function onFullscreenChange() {
    reportFullscreen(!!(document.fullscreenElement || document.webkitFullscreenElement));
  }
  document.addEventListener("fullscreenchange", onFullscreenChange, true);
  document.addEventListener("webkitfullscreenchange", onFullscreenChange, true);
  // 영상 요소의 이벤트는 위로 올라가지 않아서 capture로 듣는다(아이폰 영상 플레이어 전체 화면)
  window.addEventListener("webkitbeginfullscreen", function () { reportFullscreen(true); }, true);
  window.addEventListener("webkitendfullscreen", function () { reportFullscreen(false); }, true);
  function onDocumentReady() {
    // 글과 틀이 준비됐다고 앱에 알린다. 사진·로고를 다 받을 때까지(load) 기다리지 않고 바로 화면을 보여 주려고.
    // 문서가 준비된 순간에는 아직 화면에 그려지지 않았다. 바로 알리면 앱이 회색 뼈대를 걷은 뒤 빈 화면이 잠깐 보인다.
    // 그래서 한 번 그려진 뒤(그리기 차례 두 번)에 알린다. 그리기가 멈춰 있으면(화면이 안 보일 때) 0.5초 뒤에 알린다.
    var sent = false;
    function ready() {
      if (sent || !window.ReactNativeWebView) return;
      sent = true;
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: "ready", title: document.title }));
    }
    requestAnimationFrame(function () { requestAnimationFrame(ready); });
    setTimeout(ready, 500);
    // 웹 안 창이 열려 있는지 새 문서마다 한 번 꼭 알린다(처음 값은 '아직 안 보냄' null). 앱은 이 값으로 새 문서의 창 상태를 다시
    // 맞춘다. 앞 문서에서 창이 열린 채 다시 불러오면 웹이 '닫힘'을 보낼 틈이 없어서, 그대로 두면 밀어 닫기·아래 탭·새로고침이 막힌 채 남는다
    var modalOpen = null;
    function reportModal() {
      var open = document.querySelector("dialog[open]") !== null;
      if (open === modalOpen || !window.ReactNativeWebView) return;
      modalOpen = open;
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: "modal", open: open }));
    }
    reportModal();
    // 안드로이드는 열고 닫힘도 스스로 지켜본다(웹이 직접 알리기 전부터 있던 것, #49). 안드로이드 당겨서 새로고침은 페이지가 맨 위면
    // 창 안에서 위쪽을 보려고 손가락을 아래로 끄는 손짓도 가로채서, 창이 열린 동안은 앱이 끈다. 창은 사용자가 눌러야 열리므로
    // 문서가 준비된 뒤부터 본다. 열린 창을 닫지 않고 지워도(화면 이동) 알 수 있게 노드 변화도 본다. 그 뒤로는 바뀔 때만 보낸다
    if (platform !== "android") return;
    new MutationObserver(reportModal).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] });
  }
  // 안드로이드는 이 스크립트를 문서 시작이 아니라 onPageStarted에서 evaluateJavascript로 넣어서(iOS는 문서 시작에 넣는다),
  // 넣는 때가 문서 준비(DOMContentLoaded)보다 늦을 수 있다. 그때 이벤트만 기다리면 이미 지나가 ready·창 신호가 오지 않으므로
  // 이미 준비됐으면 바로 시작한다
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", onDocumentReady);
  else onDocumentReady();
})();
true;`;
}

/**
 * 글자 배율 상한. 웹에 알리는 배율(appFontScale)도, 앱이 직접 그리는 글(오류·늦은 불러오기 안내의
 * maxFontSizeMultiplier)도 여기까지만 따른다. 같은 안내가 앱과 웹에서 다른 크기로 보이지 않게
 */
export const MAX_FONT_SCALE = 2;

/**
 * 기기 글자 크기 설정(아이폰 '더 큰 텍스트', 안드로이드 글꼴 크기)의 배율을 웹에 쓸 값으로.
 * 기본은 1. 2배까지 따른다(WCAG 1.4.4 200%, #46. 웹이 2배에서 넘치는 줄을 접는다, korleaguer-web#264).
 * 그보다 크면(아이폰 '더 큰 텍스트' 최대 약 3배) 한 줄에 몇 글자 못 들어가 화면이 깨지므로 2배에서 멈추고,
 * 더 크게 보려면 두 손가락으로 확대한다. 너무 작으면 읽기 어려워 0.85배까지만 따른다.
 */
export function appFontScale(fontScale: number): number {
  const clamped = Math.min(MAX_FONT_SCALE, Math.max(0.85, Number.isFinite(fontScale) ? fontScale : 1));
  return Math.round(clamped * 100) / 100;
}

/** 웹을 못 불러온 까닭. 오류 안내(OfflineNotice)가 문구를 고른다 */
export type OfflineReason = "offline" | "server";

/** iOS NSURLErrorDomain에서 기기 인터넷이 끊긴 것이 확실한 코드: -1009 연결 없음, -1020 셀룰러 데이터 꺼짐, -1018 로밍 꺼짐 */
const IOS_OFFLINE_CODES = new Set([-1009, -1020, -1018]);

/**
 * 웹뷰 오류(renderError가 주는 domain·code·description)로 까닭을 가른다.
 * 기기 인터넷이 확실히 끊겼을 때만 "offline"이고, 나머지(서버 꺼짐·시간 초과·주소 못 찾음 등)는 "server"다.
 * 서버가 꺼졌는데 '인터넷 연결을 확인하라'고 하면 멀쩡한 자기 인터넷을 의심하게 된다. 헷갈리는 코드는 중립 문구('잠시 뒤')로 둔다.
 * - iOS: domain "NSURLErrorDomain" + 위 코드
 * - 안드로이드: domain이 없고 code는 여러 오류가 같은 값(-2 등)을 써서, description의 Chromium 오류 이름으로 본다
 */
export function offlineReason(domain: string | undefined, code: number, description: string): OfflineReason {
  if (domain === "NSURLErrorDomain" && IOS_OFFLINE_CODES.has(code)) return "offline";
  if (description.includes("ERR_INTERNET_DISCONNECTED")) return "offline";
  return "server";
}

/** 앱이 켜져 있는 동안 글자 크기 설정이 바뀌었을 때 웹에 다시 알리는 스크립트 */
export function fontScaleScript(fontScale: number): string {
  return `document.documentElement.style.setProperty("--app-font-scale", ${JSON.stringify(String(appFontScale(fontScale)))});true;`;
}

/**
 * 아이폰 아래 탭 막대가 웹 위에 떠서 덮는 높이(pt, 화면 아래 끝부터 홈 표시줄까지)를 <html>의 CSS 변수 --app-tab-bar로 넣는 스크립트.
 * 웹 globals.css가 경기 창·거론 구단 창 아래 여백 등에 쓴다. 넣지 않으면 웹 기본값(84px, korleaguer-web#298).
 * 웹뷰 안에서는 env(safe-area-inset-bottom)도 0이라(시뮬레이터 실측) 웹이 이 높이를 스스로 알 수 없다.
 * null이면(높이를 잴 수 없게 됐다) 넣었던 값을 지워 웹 기본값으로 돌린다
 */
export function tabBarScript(height: number | null): string {
  const style = "document.documentElement.style";
  return height === null
    ? `${style}.removeProperty("--app-tab-bar");true;`
    : `${style}.setProperty("--app-tab-bar", ${JSON.stringify(`${Math.ceil(height)}px`)});true;`;
}

/** 웹에 알리는 회선 종류(window.KORLeaguerApp.network). 웹 korleaguer-web src/lib/network.ts와 같아야 한다 */
export type AppNetwork = "wifi" | "cellular" | "other";

/** 회선이 바뀌면 웹이 다시 읽으라고 보내는 이벤트(korleaguer-web src/lib/network.ts의 APP_NETWORK_EVENT) */
const NETWORK_EVENT = "korleaguer:network";

/**
 * 웹에 회선 종류를 넣고 알리는 스크립트(webview.injectJavaScript에 넣는다, #112).
 * 웹 영상 메뉴가 이 값으로 다음 영상을 미리 받는 양을 정한다(와이파이 끝까지, 모바일 데이터 첫 조각만).
 * window.KORLeaguerApp은 appBootScript가 문서마다 만든다. 다시 불러오면 사라져서 준비될 때마다 다시 넣는다
 */
export function networkScript(network: AppNetwork): string {
  return `if (window.KORLeaguerApp) { window.KORLeaguerApp.network = ${JSON.stringify(network)}; window.dispatchEvent(new Event(${JSON.stringify(NETWORK_EVENT)})); } true;`;
}

type AppEvent =
  /** 다른 탭이나 다른 앱에 갔다가 이 탭으로 돌아왔다 → 웹이 최신 데이터로 다시 그린다 */
  | { type: "focus" }
  /** 지금 보고 있는 탭을 한 번 더 눌렀다 → 탭 첫 화면으로, 이미 첫 화면이면 맨 위로 */
  | { type: "tab-root"; path: string }
  /** 이 탭 첫 화면을 이 주소로 바꿔 달라(다른 탭의 '전체 기사 보기' → 이미 열린 뉴스 탭). 웹은 기록을 쌓지 않고 바꾼다 */
  | { type: "navigate"; path: string };

/** 웹뷰 안 스크립트가 앱으로 보내는 메시지(window.ReactNativeWebView.postMessage, JSON 문자열) */
type WebMessage =
  /** 첫 화면의 글과 틀이 준비됐다(appBootScript). title은 화면 이름(문서 제목에서 사이트 이름을 뺀 것, 없으면 undefined) */
  | { type: "ready"; title?: string }
  /** 같은 사이트의 다른 화면 링크를 눌렀다(appBootScript) → 새 화면으로 쌓는다 */
  | { type: "open"; path: string }
  /** 웹의 '뒤로' 버튼(korleaguer-web AppBackButton)을 눌렀다 → 이 화면을 닫는다 */
  | { type: "back" }
  /** 웹 머리글의 밝은·어두운 화면 바꾸기 단추를 눌렀다 → 앱 전체를 반대쪽으로 바꾼다. features에 "theme"이 있는 앱에만 온다 */
  | { type: "toggle-theme" }
  /** 손끝 진동을 울려 달라(내 선수 넣기 등, korleaguer-web src/lib/app.ts). features에 "haptic"이 있는 앱에만 온다 */
  | { type: "haptic"; style: HapticStyle }
  /** 이 화면을 공유해 달라(웹 기사·영상·선수의 공유 단추, korleaguer-web shareLink·PlayerShare). url은 우리 사이트 주소만 */
  | { type: "share"; url: string; title: string }
  /**
   * 이 그림을 링크와 함께 공유해 달라(선수 공유 창의 '그림 보내기', korleaguer-web PlayerShare). features에 "share-image"가 있는 앱(아이폰)에만 온다.
   * imageUrl은 웹이 그린 카드 그림(PNG), url은 함께 보낼 페이지 주소. 둘 다 우리 사이트 주소만
   */
  | { type: "share-image"; imageUrl: string; url: string; title: string }
  /**
   * 웹 안 창(화면을 덮는 모달: 경기 상세·거론 구단)이 열렸다·닫혔다(웹 useAppModal, 새 문서마다 appBootScript도 한 번) →
   * 열린 동안 그 화면 밀어 닫기를 끄고, 그 화면이 보이는 동안 아래 탭을 막는다. 안드로이드는 당겨서 새로고침도 끈다
   */
  | { type: "modal"; open: boolean }
  /**
   * 웹이 세로 끌기를 직접 받는 곳(위로 밀어 치우는 알림 띠 등)이나 내려가 있는 안쪽 스크롤 칸(영상 화면 등)을 눌렀다·뗐다(appBootScript, 안드로이드만) →
   * 누르는 동안 당겨서 새로고침을 끈다
   */
  | { type: "drag"; active: boolean }
  /**
   * 웹이 그린 첫 화면의 모양(홈 맨 위 묶음·기록 묶음 순서, korleaguer-web AppShape). 화면마다 자기 몫만 보내므로 값은 선택이다 →
   * 기기에 저장해 다음 실행 때 로딩 뼈대가 그 모양으로 그려진다(shape.ts)
   */
  | { type: "shape"; shape: ShapePatch }
  /** 영상이 전체 화면에 들어갔다·나왔다(appBootScript) → 이 동안만 가로 화면을 허용한다(lib/orientation.ts) */
  | { type: "fullscreen"; active: boolean };

/** 웹 layout의 title.template("%s · KOR Leaguer")이 화면 제목 뒤에 붙이는 사이트 이름 */
const TITLE_SUFFIX = /\s*·\s*KOR Leaguer\s*$/;

/**
 * 문서 제목("이정후 2026 기록 · KOR Leaguer")에서 화면 이름("이정후 2026 기록")만 꺼낸다. 홈은 "KOR Leaguer" 그대로.
 * 낭독기가 읽기 좋게 뒤의 사이트 이름을 빼고, 웹이 보낸 값이라 길이를 자른다. 비었으면 undefined
 */
function screenTitle(title: unknown): string | undefined {
  if (typeof title !== "string") return undefined;
  const name = title.replace(TITLE_SUFFIX, "").trim().slice(0, 200);
  return name || undefined;
}

/** 앱이 모르는 모양이면 null */
export function parseWebMessage(data: string): WebMessage | null {
  try {
    const message: unknown = JSON.parse(data);
    if (typeof message !== "object" || message === null) return null;
    const { type, path, style, url, imageUrl, title, open, active } = message as {
      type?: unknown;
      path?: unknown;
      style?: unknown;
      url?: unknown;
      imageUrl?: unknown;
      title?: unknown;
      open?: unknown;
      active?: unknown;
    };
    if (type === "ready") return { type, title: screenTitle(title) };
    if (type === "back") return { type };
    if (type === "toggle-theme") return { type };
    if (type === "open" && isSitePath(path)) return { type, path };
    if (type === "haptic" && isHapticStyle(style)) return { type, style };
    if (type === "modal" && typeof open === "boolean") return { type, open };
    if (type === "drag" && typeof active === "boolean") return { type, active };
    if (type === "shape") {
      const shape = parseShapePatch(message);
      if (shape) return { type, shape };
    }
    if (type === "fullscreen" && typeof active === "boolean") return { type, active };
    // 다른 사이트 주소를 우리 앱 이름으로 공유하게 두지 않는다
    if (type === "share" && typeof url === "string" && isOwnSite(url)) {
      return { type, url, title: typeof title === "string" ? title.slice(0, 200) : "" };
    }
    // 그림도 우리 사이트 것만 받아 보낸다(다른 곳의 그림을 우리 앱 이름으로 퍼뜨리지 않게)
    if (type === "share-image" && typeof url === "string" && isOwnSite(url) && typeof imageUrl === "string" && isOwnSite(imageUrl)) {
      return { type, imageUrl, url, title: typeof title === "string" ? title.slice(0, 200) : "" };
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
