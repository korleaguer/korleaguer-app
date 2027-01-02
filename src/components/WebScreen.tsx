// 화면 하나 = 웹뷰 하나. 탭 첫 화면도, 그 위에 쌓는 하위 화면(선수 페이지 등)도 이것이다.
// 화면마다 웹뷰가 따로라서, 하위 화면을 닫으면 아래 화면이 스크롤까지 그대로 다시 보인다.
import { router, useFocusEffect, useNavigation } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  AppState,
  BackHandler,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  useColorScheme,
  View,
  useWindowDimensions,
  type HostInstance,
} from "react-native";
import { initialWindowMetrics, useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import type { ShouldStartLoadRequest } from "react-native-webview/lib/WebViewTypes";

import LoadingSkeleton, { skeletonKindOf } from "@/components/LoadingSkeleton";
import OfflineNotice from "@/components/OfflineNotice";
import StatusBarFill from "@/components/StatusBarFill";
import { focusLater } from "@/lib/a11y";
import { isLoginPath } from "@/lib/deepLink";
import { haptic } from "@/lib/haptics";
import { appLoginUrl, signIn } from "@/lib/login";
import { isModalLocked, setModalLock } from "@/lib/modalLock";
import { useAppNetwork } from "@/lib/network";
import { setVideoFullscreen } from "@/lib/orientation";
import {
  APP_USER_AGENT,
  appBootScript,
  appEventScript,
  appFontScale,
  fontScaleScript,
  networkScript,
  isOwnSite,
  isSitePath,
  offlineReason,
  parseWebMessage,
  tabBarScript,
  webUrl,
} from "@/lib/site";
import { updateShape } from "@/lib/shape";
import { hideSplash } from "@/lib/splash";
import { screensToDrop } from "@/lib/stackLimit";
import { TABS, tabOfRoot, type TabId } from "@/lib/tabs";
import { useColors, type Colors } from "@/lib/theme";
import { toggleTheme } from "@/lib/themeChoice";

/**
 * react-native-webview 14의 타입 선언은 WebView<P = undefined>라서, TypeScript 6에서는 P를 비워 두면
 * 속성 타입이 `WebViewProps & undefined` = never가 되어 어떤 속성도 넣을 수 없다. 빈 객체 타입으로 채운다.
 */
type AppWebView = WebView<object>;

/**
 * 앱을 이만큼 넘게 백그라운드에 뒀다가 돌아오면 보고 있던 화면을 최신으로 다시 그린다.
 * 잠깐 다른 앱을 보고 오는 정도(알림 확인 등)에는 다시 받지 않는다.
 */
const REFRESH_AFTER_BACKGROUND_MS = 60_000;

/**
 * 웹이 화면을 검게 꽉 채우는 경로(영상 탭 첫 화면). 위쪽 상태 막대 자리도 검게 칠하고 시계·배터리를 밝게 한다
 * (웹 korleaguer/korleaguer-web#530, 이슈 #92)
 */
const DARK_PATHS = new Set(["/videos"]);

/**
 * 웹이 이만큼 넘게 안 뜨면 회색 뼈대에 '오래 걸리고 있어요' + '다시 불러오기'를 보인다.
 * 10초가 넘으면 사람은 기다리기를 그만두고 다른 일을 한다(NN/g 응답 시간 한계). 실폰에서 새 화면은 보통 1초 안에 뜬다
 */
const SLOW_LOAD_MS = 10_000;

/**
 * 웹뷰를 다시 불러오는 동안(reload) react-native-webview가 그리는 화면. 기본값은 흰 바탕에 빙글이인데
 * 어두운 모드에서도 흰색이고, 웹이 그려진 뒤에도 사진까지 다 받을 때(load)까지 덮어 몇십 초씩 가렸다.
 * 다시 불러올 때는 앱이 회색 뼈대로 덮으므로(reloadCovered) 아무것도 그리지 않는다
 */
const renderNothing = () => <></>;

/** 앱 안에서 그대로 열어도 되는 주소(빈 문서, 웹이 만든 임시 주소) */
const INTERNAL_SCHEMES = /^(about|data|blob|javascript):/i;

/**
 * 우리 웹이 아닌 주소는 앱 밖에서 연다.
 * http·https는 앱 위에 뜨는 브라우저 창(iOS Safari 보기, 안드로이드 Custom Tab)으로, 전화·메일 같은 주소는 기기 앱으로.
 */
function openOutside(url: string, toolbarColor: string): void {
  if (/^https?:/i.test(url)) {
    void WebBrowser.openBrowserAsync(url, { controlsColor: toolbarColor }).catch(() => {});
  } else {
    void Linking.openURL(url).catch(() => {});
  }
}

/**
 * 기기 공유 창(iOS 공유 시트, 안드로이드 공유)을 연다. 링크 하나만 넘긴다: 카톡 등이 그 링크의 미리보기 카드
 * (웹 opengraph-image: 사진·이름·기록)를 붙이므로, 글을 함께 넘기면 같은 내용이 두 번 보인다.
 * 안드로이드는 url을 쓰지 않아 message로 넘긴다.
 */
function shareLink(url: string): void {
  void Share.share(Platform.OS === "ios" ? { url } : { message: url }).catch(() => {});
}

/** 공유할 그림으로 받는 가장 큰 크기. 선수 카드는 1080×1350 PNG라 수백 KB다 */
const MAX_SHARE_IMAGE_BYTES = 8 * 1024 * 1024;

/** 그림을 받는 중인가(두 번 눌러 공유 창이 겹쳐 뜨지 않게) */
let sharingImage = false;

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => (typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("no data")));
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.readAsDataURL(blob);
  });
}

/**
 * 그림과 링크를 함께 기기 공유 창으로 보낸다(아이폰만, features "share-image", 웹 선수 공유 창의 '그림 보내기').
 * 앱이 그림을 받아 data: 주소로 넘기면 RN Share(iOS)가 그 내용을 파일로 공유 창에 붙이고, 링크는 글(message)로 함께 간다.
 * 그림을 못 받으면(오프라인, 그림이 아닌 응답 등) 링크만 공유한다. 안드로이드 RN Share는 글만 보내므로 링크만.
 */
async function shareImage(imageUrl: string, url: string): Promise<void> {
  if (Platform.OS !== "ios") {
    shareLink(url);
    return;
  }
  if (sharingImage) return;
  sharingImage = true;
  try {
    let dataUrl: string;
    try {
      const res = await fetch(imageUrl);
      if (!res.ok || !res.headers.get("content-type")?.startsWith("image/")) throw new Error("not an image");
      const blob = await res.blob();
      if (blob.size === 0 || blob.size > MAX_SHARE_IMAGE_BYTES) throw new Error("bad size");
      dataUrl = await readAsDataUrl(blob);
    } catch {
      shareLink(url);
      return;
    }
    await Share.share({ url: dataUrl, message: url }).catch(() => {});
  } finally {
    sharingImage = false;
  }
}

/** 쌓는 화면마다 붙이는 번호(TabStack의 getId). 같은 선수 화면도 따로 쌓인다 */
let nextScreenId = 1;

interface Props {
  /** 이 화면이 있는 탭. 새 화면은 이 탭에 쌓는다 */
  tab: TabId;
  /** 띄울 웹 경로("/players/1") */
  path: string;
  /** 탭 첫 화면인가(맨 아래 화면). 아니면 하위 화면 */
  isRoot?: boolean;
  /**
   * 탭 첫 화면을 path 대신 열 주소(다른 탭에서 '/news?player=이정후' 같은 탭 첫 화면 주소 링크를 눌렀을 때).
   * 처음 열 때는 이 주소로 열고, 이미 열려 있으면 rootPathKey가 바뀔 때마다 웹에 이 주소로 가라고 알린다
   */
  rootPath?: string;
  /** rootPath를 누를 때마다 바뀌는 값. 같은 주소를 다시 눌러도(그사이 웹에서 거르기를 바꿨을 수 있다) 다시 보낸다 */
  rootPathKey?: string;
}

/** 화면이 가려질 때 웹의 영상을 멈추는 스크립트(작은 창 PiP 재생은 둔다) */
const PAUSE_VIDEOS = `document.querySelectorAll("video").forEach(function (v) {
  if (v.webkitPresentationMode !== "picture-in-picture") v.pause();
});
true;`;

/** 닫기를 한 번만 하려고 세운 깃발을 늦어도 이만큼 뒤에 푼다(화면 넘김 움직임보다 길게) */
const CLOSE_GUARD_MS = 1000;

export default function WebScreen({ tab, path, isRoot = false, rootPath, rootPathKey }: Props) {
  const colors = useColors();
  const darkScheme = useColorScheme() === "dark";
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const webview = useRef<AppWebView>(null);
  // 웹뷰에 열 주소. 다른 탭에서 탭 첫 화면 주소가 왔으면(rootPath) 그 주소, 아니면 path.
  // 첫 화면이 준비되기 전에는 가장 최근에 온 주소를 따르고(아직 안 연 뉴스 탭에 '전체 기사 보기'로 와도 그 주소로 연다),
  // 우리 웹이 '준비됨'을 보낸 뒤에는 그 주소로 고정한다(웹뷰 주소를 바꾸면 처음부터 다시 받는다). 그 뒤 온 주소는 navigate로 알린다(아래).
  // 첫 로드가 실패한 오류 화면에서는 고정하지 않아, 다시 시도하면 가장 최근 주소로 연다
  // 다른 탭에서 온 주소는 이 탭 첫 화면 주소(뒤에 ?·#만 붙은 것)만 받는다. 딥 링크로 엉뚱한 화면(/players/1)이 탭 첫 화면에 열리지 않게
  const linkedPath = isRoot && isSitePath(rootPath) && rootPath.split(/[?#]/)[0] === path ? rootPath : undefined;
  const wantedPath = linkedPath ?? path;
  const [loadedPath, setLoadedPath] = useState<string | null>(null);
  const sentRootPathKey = useRef(rootPathKey);
  const canGoBack = useRef(false);
  const focusedBefore = useRef(false);
  // 지금 이 화면이 보이는 중인가(탭이 골라져 있고 스택 맨 위). 탭 누름 순간에는 '누르기 전' 상태다.
  const active = useRef(false);
  // 이 화면을 닫는 중인가(closeScreen). 닫기를 한 번만 하려고 둔다. 다시 보이면(focus) 푼다
  const closing = useRef(false);
  // 웹뷰를 만들었나. 탭 첫 화면은 처음 보일 때(focus) 만든다. 앱을 켜자마자 네 탭이 한꺼번에 웹을 불러오지 않게.
  // 하위 화면은 쌓이자마자 늘 보이는 화면이라 처음 그릴 때부터 만든다. focus를 기다리면 효과가 돈 뒤 한 번 더 그려야 해서
  // 웹 받기가 그만큼 늦게 시작됐다(#95)
  const [started, setStarted] = useState(!isRoot);
  // 글과 틀이 준비됐나. 준비 전에는 그 화면 모양의 회색 뼈대(LoadingSkeleton)를 덮는다. 다시 불러오기(reloadCovered)로 다시 덮으면 false로 돌아간다.
  // react-native-webview의 startInLoadingState는 사진·로고까지 다 받은 뒤(load)에야 걷혀서,
  // 이미지 서버가 느리면 다 그려진 화면을 몇십 초씩 가린다(시뮬레이터에서 실제로 약 40초).
  const [ready, setReady] = useState(false);
  // 안드로이드 당겨서 새로고침이 도는 중(아이폰은 웹뷰가 스스로 돈다)
  const [refreshing, setRefreshing] = useState(false);
  const markReady = useCallback(() => {
    setReady(true);
    setRefreshing(false);
    hideSplash();
  }, []);
  // 지금 불러오기가 실패했나(오류 안내가 떠 있다). 새로 불러오기 시작하면 다시 false
  const failed = useRef(false);
  // 웹뷰를 감싼 칸. 화면 낭독기 초점을 웹으로 옮길 때 쓴다
  const webArea = useRef<HostInstance>(null);
  // 이 화면 이름을 소리로 알렸나(안드로이드, 아래 ready 메시지). 화면마다 처음 뜰 때 한 번만
  const titleAnnounced = useRef(false);
  // 안드로이드 당겨서 새로고침을 켤 때인가: 웹이 맨 위까지 올라가 있고(atTop), 웹 안 창(경기 상세 등)이 닫혀 있고(modalOpen 아님),
  // 웹이 세로 끌기를 직접 받는 곳(위로 밀어 치우는 알림 띠 등)이나 내려가 있는 안쪽 스크롤 칸(영상 화면 등)을 누르고 있지 않다(webDrag 아님).
  // 페이지 중간이나 창 안에서 위쪽을 보려고, 웹이 끌기를 받는 곳을 아래로 끌 때, 앞 영상으로 내릴 때 새로고침으로 새지 않게
  const [atTop, setAtTop] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [webDrag, setWebDrag] = useState(false);
  // 지금 이 화면이 보이는 중인가(active와 같은 때 바뀐다). 웹 안 창이 떠 있을 때 아래 탭을 막을지 정한다(아래)
  const [focused, setFocused] = useState(false);

  // 웹 안 창(경기 상세·거론 구단)이 떠 있는 동안(modal 메시지):
  // - 이 화면을 밀어 닫지 못하게 한다(아이폰 왼쪽 끝 밀기, iOS 26부터는 화면 가운데에서 밀기도). 막지 않으면 창 대신 선수 화면이
  //   통째로 닫혔다(Apple HIG Modality, 11-17 전수조사). 탭 첫 화면은 밀어 닫히지 않으므로 두지 않는다
  // - 이 화면이 보이는 동안 아래 탭 누름을 막는다(modalLock, _layout). 위에 다른 화면을 쌓거나(창 안 기사 링크) 다른 탭으로 가면
  //   풀고, 돌아와 다시 보이면 이 화면의 창 상태대로 다시 막는다
  useEffect(() => {
    if (!isRoot) navigation.setOptions({ gestureEnabled: !modalOpen });
  }, [navigation, isRoot, modalOpen]);
  const [lockOwner] = useState(() => Symbol("modal-lock"));
  useEffect(() => {
    setModalLock(lockOwner, focused && modalOpen);
    return () => setModalLock(lockOwner, false);
  }, [lockOwner, focused, modalOpen]);

  // 화면 낭독기: 웹이 뜨면 초점을 웹(첫 요소)으로 옮긴다. 그대로 두면 VoiceOver가 곧 사라질 뼈대를 읽다가,
  // 뼈대가 걷히는 순간 초점이 엉뚱한 곳으로 튄다. 처음 뜰 때(다시 불러와 뜰 때 포함)만 옮기고,
  // 이미 본 화면에 돌아올 때는 옮기지 않는다(ready가 그대로라 다시 돌지 않는다).
  // 못 불러왔으면 오류 안내가 스스로 제목으로 옮긴다(OfflineNotice). 그사이 다른 화면으로 갔으면 옮기지 않는다.
  // 아이폰만: 안드로이드에서 이 이벤트는 TYPE_VIEW_FOCUSED라 낭독 초점을 못 받는 칸(웹뷰를 감싼 칸)에서는 TalkBack이
  // 따르지 않을 수 있다. 안드로이드는 대신 새 화면 이름을 소리로 알린다(아래 ready 메시지)
  useEffect(() => {
    if (!ready || Platform.OS !== "ios") return;
    return focusLater(webArea, () => active.current && !failed.current);
  }, [ready]);
  // 기기 글자 크기 배율(아이폰 '더 큰 텍스트'). 웹뷰는 이 설정을 저절로 따르지 않아서 웹에 알려 준다.
  // 문서 시작 스크립트에는 처음 값을 넣고(바뀌어도 스크립트를 바꾸지 않아 웹뷰를 다시 만들지 않는다), 바뀌면 따로 알린다.
  const { fontScale } = useWindowDimensions();
  const [bootScript] = useState(() => appBootScript(fontScale));
  // 지금 배율. 웹이 다시 불러와지면(새로고침) 시작 스크립트의 처음 값으로 돌아가서, 준비될 때마다 이 값을 다시 넣는다
  const fontScaleNow = useRef(fontScale);
  useEffect(() => {
    fontScaleNow.current = fontScale;
    webview.current?.injectJavaScript(fontScaleScript(fontScale));
  }, [fontScale]);
  // 아이폰 아래 탭 막대가 웹 위에 떠서 덮는 높이(홈 표시줄 포함)를 웹 CSS 변수 --app-tab-bar로 넣는다(창 아래 여백 등, tabBarScript).
  // 탭 화면은 expo-router가 따로 SafeAreaProvider로 감싸서 이 화면의 안전 영역 아래쪽이 곧 그 높이다(iPhone 18 Pro 83, 창 전체는 34).
  // 탭 막대가 안전 영역에 들어 있을 때만(창 전체의 아래쪽보다 클 때) 넣고, 아니면 웹 기본값(84px)을 둔다. 창 전체 값을 모르면
  // (initialWindowMetrics 없음) 견줄 수 없어 넣지 않는다(홈 표시줄만 잰 값을 탭 막대로 넣지 않게). 넣었다가 잴 수 없게 되면 지운다(PR #56 리뷰).
  // 웹을 다시 불러오면 사라져서 준비될 때마다 다시 넣는다
  const windowBottom = initialWindowMetrics?.insets.bottom;
  const tabBar = Platform.OS === "ios" && windowBottom !== undefined && insets.bottom > windowBottom ? insets.bottom : null;
  const tabBarNow = useRef(tabBar);
  useEffect(() => {
    tabBarNow.current = tabBar;
    // 처음 그릴 때는 웹뷰가 아직 없거나(탭 첫 화면, started 전) 문서가 아직 없어 아무 일도 없고(준비되면 ready에서 다시 넣는다),
    // 그 뒤로는 값이 바뀔 때만 돈다
    webview.current?.injectJavaScript(tabBarScript(tabBar));
  }, [tabBar]);
  // 지금 회선 종류(와이파이·모바일 데이터)를 웹에 알린다(networkScript, #112). 웹 영상 메뉴가 다음 영상을 미리 받는 양을 이 값으로 정한다.
  // 웹을 다시 불러오면 사라져서 준비될 때마다 다시 넣는다. 아직 모르면(null) 넣지 않고 웹이 스스로 고른다
  const network = useAppNetwork();
  const networkNow = useRef(network);
  useEffect(() => {
    networkNow.current = network;
    if (network !== null) webview.current?.injectJavaScript(networkScript(network));
  }, [network]);
  // 이 값을 바꾸면 웹뷰를 새로 만든다(안드로이드에서 웹 화면을 그리던 프로세스가 죽었을 때)
  const [generation, setGeneration] = useState(0);
  // 뼈대를 몇 번 다시 덮었나. 다시 불러오기마다 늘려 뼈대를 처음 상태(불투명·깜빡임)로 새로 그린다
  const [coverCount, setCoverCount] = useState(0);
  // 웹이 오래(SLOW_LOAD_MS 넘게) 안 뜬다. 뼈대에 안내와 '다시 불러오기'를 보인다.
  // 덮을 때마다(처음 보일 때, 다시 불러올 때) 처음부터 다시 잰다. 웹이 뜨면(ready) 멈춘다
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!started || ready) return;
    const timer = setTimeout(() => setSlow(true), SLOW_LOAD_MS);
    return () => clearTimeout(timer);
  }, [started, ready, coverCount]);

  /**
   * 웹을 처음부터 다시 불러오고, 그동안 회색 뼈대를 다시 덮는다(처음 열 때와 같이. 오래 걸리면 다시 안내).
   * 오류 안내·늦은 불러오기 안내의 '다시 불러오기'와 웹 화면 프로세스가 죽었을 때 쓴다.
   * recreate면 웹뷰를 새로 만든다. 안드로이드에서 웹 화면 프로세스가 죽었을 때(그대로 두면 앱이 꺼진다)와
   * 늦은 불러오기 안내의 '다시 불러오기'(아래 LoadingSkeleton onRetry)에 쓴다
   */
  const reloadCovered = useCallback((recreate = false) => {
    setReady(false);
    setSlow(false);
    setCoverCount((n) => n + 1);
    // 지금 문서를 버리고 뼈대로 덮으니 열린 창도 없다. 새 문서가 창 상태를 보낼 때(appBootScript)까지 기다리면, 창이 열린 채
    // 아이폰 웹 화면 프로세스가 죽었을 때(onContentProcessDidTerminate) 다시 받는 동안 밀어 닫기·아래 탭이 막힌 채 남는다(PR #56 리뷰)
    setModalOpen(false);
    if (recreate) {
      setGeneration((n) => n + 1);
      // 새 웹뷰는 맨 위에서 시작하고 누르고 있는 끌기 자리도 없다. 지난 웹뷰의 스크롤 위치(맨 위 아님)나
      // 끌기 상태가 남으면 안드로이드 당겨서 새로고침이 꺼진 채 남는다
      setAtTop(true);
      setWebDrag(false);
    } else webview.current?.reload();
  }, []);

  /**
   * 안드로이드 당겨서 새로고침. 보던 화면은 그대로 두고 위에서 동그라미가 도는 동안 다시 받는다(아이폰 웹뷰의 당겨서 새로고침처럼).
   * 동그라미는 웹이 뜨면(markReady) 멈춘다. 못 불러온 상태(오류 안내)였으면 오류 안내의 '다시 불러오기'처럼 뼈대를 덮고 다시 불러온다
   */
  const pullRefresh = useCallback(() => {
    if (failed.current) {
      reloadCovered();
      return;
    }
    setRefreshing(true);
    webview.current?.reload();
  }, [reloadCovered]);

  useFocusEffect(
    useCallback(() => {
      // 다른 탭이나 위에 쌓인 화면에 다녀오면 웹에 알린다. 그사이 '내 선수'를 바꿨을 수 있어서 웹이 최신으로 다시 그린다.
      if (focusedBefore.current) webview.current?.injectJavaScript(appEventScript({ type: "focus" }));
      focusedBefore.current = true;
      active.current = true;
      closing.current = false;
      setFocused(true);
      setStarted(true);

      // 안드로이드 뒤로 버튼: 이 화면 웹 안에서 뒤로 갈 곳(필터를 바꾼 기록 등)이 있으면 웹에서 뒤로,
      // 없으면 기본 동작(하위 화면이면 닫기, 탭 첫 화면이면 앱 닫기)
      const sub =
        Platform.OS === "android"
          ? BackHandler.addEventListener("hardwareBackPress", () => {
              if (!canGoBack.current) return false;
              webview.current?.goBack();
              return true;
            })
          : null;
      return () => {
        active.current = false;
        setFocused(false);
        sub?.remove();
        // 다른 탭·화면으로 가면 이 화면에서 돌던 영상을 멈춘다. 영상이 창 안에서 돌기 때문에(allowsInlineMediaPlayback)
        // 그대로 두면 안 보이는 화면에서 소리가 계속 난다. 작은 창(PiP)으로 보는 중이면 그대로 둔다.
        webview.current?.injectJavaScript(PAUSE_VIDEOS);
      };
    }, []),
  );

  // 앱을 다시 열었을 때: 웹뷰도 웹도 스스로 새로 받지 않아서, 다음 날 열어도 어제 기록이 그대로였다.
  // 오래 나가 있었으면 보고 있는 화면만 다시 그린다(스크롤 유지). 다른 화면은 다시 보일 때 위의 focus로 다시 그린다.
  useEffect(() => {
    let backgroundAt: number | null = null;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") {
        backgroundAt = Date.now();
        // 앱을 내리면 영상도 멈춘다(안드로이드 웹뷰는 스스로 멈추지 않는다)
        webview.current?.injectJavaScript(PAUSE_VIDEOS);
      } else if (state === "active" && backgroundAt !== null) {
        const away = Date.now() - backgroundAt;
        backgroundAt = null;
        if (away >= REFRESH_AFTER_BACKGROUND_MS && active.current) {
          webview.current?.injectJavaScript(appEventScript({ type: "focus" }));
        }
      }
    });
    return () => sub.remove();
  }, []);

  // 보고 있는 탭을 한 번 더 누르면:
  // - 하위 화면이면 탭 첫 화면까지 닫는다. iOS는 네이티브 탭이 스스로 하고, 안드로이드는 여기서 한다.
  // - 탭 첫 화면이면 웹 첫 화면으로(이미 첫 화면이면 맨 위로). 웹이 부드럽게 옮긴다.
  // 탭 누름은 이 스택을 품은 탭 화면(getParent)에 온다.
  // navigation.isFocused()는 쓰지 않는다. 네이티브 탭은 누르는 순간 선택이 이미 바뀌어 있어서,
  // 다른 탭에서 넘어온 첫 누름도 '다시 누름'으로 보일 수 있다.
  useEffect(() => {
    const tabNavigation = navigation.getParent();
    if (!tabNavigation) return;
    return tabNavigation.addListener("tabPress" as "focus", () => {
      // 웹 안 창이 떠 있어 탭이 막혔으면(modalLock) 아무것도 하지 않는다. 창 뒤 화면이 첫 화면으로 바뀌거나 닫히지 않게
      if (!active.current || isModalLocked()) return;
      if (isRoot) webview.current?.injectJavaScript(appEventScript({ type: "tab-root", path }));
      else if (Platform.OS === "android") router.dismissAll();
    });
  }, [navigation, path, isRoot]);

  // 탭 첫 화면에 다른 탭에서 주소가 왔다(뉴스 탭의 '전체 기사 보기'). 첫 화면이 준비돼 있으면 웹이 새로고침 없이
  // 그 주소로 바꾼다. 준비 전이면(탭을 한 번도 안 열었거나 아직 받는 중) 위 wantedPath가 웹뷰를 그 주소로 연다
  useEffect(() => {
    if (linkedPath === undefined || rootPathKey === sentRootPathKey.current) return;
    sentRootPathKey.current = rootPathKey;
    if (loadedPath !== null) webview.current?.injectJavaScript(appEventScript({ type: "navigate", path: linkedPath }));
  }, [linkedPath, rootPathKey, loadedPath]);

  /**
   * 같은 사이트의 다른 화면을 연다. 탭 첫 화면 주소면 그 탭으로 가고(쌓지 않는다),
   * 아니면 이 탭에 새 화면으로 쌓는다(오른쪽에서 밀려 들어온다).
   * 이 탭에 쌓인 화면이 한도(탭 첫 화면 포함 10장, lib/stackLimit)에 닿았으면 쌓기 전에 가장 오래된 하위 화면을 뺀다.
   * 빠진 화면의 웹뷰가 사라져 메모리가 끝없이 늘지 않는다. 보고 있는 화면은 그대로이고 '뒤로'는 빠진 화면만 건너뛴다(#96)
   */
  const lastOpenAt = useRef(0);
  const openScreen = useCallback(
    (target: string) => {
      // 링크를 빠르게 두 번 누르면 같은 화면이 두 장 쌓이지 않게, 밀려 들어오는 동안(0.6초) 온 요청은 버린다
      const now = Date.now();
      if (now - lastOpenAt.current < 600) return;
      lastOpenAt.current = now;
      const rootTab = tabOfRoot(target.split(/[?#]/)[0]);
      // 탭 첫 화면 주소에 ?·#가 붙었으면(뉴스 탭 /news?player=이정후) 그 탭으로 옮기면서 그 주소를 연다(at: 누를 때마다 다른 값)
      if (rootTab && target !== TABS[rootTab].root) {
        router.navigate({ pathname: TABS[rootTab].root, params: { path: target, at: String(nextScreenId++) } });
      } else if (rootTab) router.navigate(TABS[rootTab].root);
      else {
        const stack = navigation.getState();
        if (stack) {
          // 쌓인 화면(아래부터 지금 화면까지) 가운데 뺄 것을 하나씩 뺀다. source로 고른 화면 하나만 빠지고 그 위 화면은 남는다(StackRouter POP)
          for (const key of screensToDrop(stack.routes.slice(0, stack.index + 1), TABS[tab].sub.slice(1))) {
            navigation.dispatch({ type: "POP", payload: { count: 1 }, source: key, target: stack.key });
          }
        }
        router.push({ pathname: TABS[tab].sub, params: { path: target, id: String(nextScreenId++) } });
      }
    },
    [tab, navigation],
  );

  /**
   * 이 화면을 닫는다. 아래 화면이 없으면(딥 링크로 하위 화면부터 열린 경우) 그 탭 첫 화면으로 간다.
   * 한 번만 닫는다: 웹 '뒤로'를 빠르게 두 번 누르면 두 번째 요청이 이미 스택에서 빠진(밀려 나가는 중인) 이 화면의 goBack을 다시
   * 불러, 받을 곳이 없는 요청이 탭 묶음으로 올라가 다른 탭(홈)으로 튀었다(#87). 그래서 닫는 중이거나 이 화면이 지금 보이는 화면이
   * 아니면(이미 빠졌거나 위에 다른 화면이 있다) 아무것도 하지 않는다. 닫았는데 화면이 남아 다시 보이면 focus에서 깃발을 푼다
   */
  const closeScreen = useCallback(() => {
    if (closing.current || !navigation.isFocused()) return;
    closing.current = true;
    // 닫기가 화면을 바꾸지 못하면(탭 첫 화면에서 같은 첫 화면으로 바꾸기 등) focus가 다시 오지 않아 깃발이 남고 '뒤로'가 모두 막힌다.
    // 그래서 잠깐 뒤에도 푼다. 그때 이미 닫혔으면 isFocused()가 false라 두 번째 닫기는 여전히 막힌다
    setTimeout(() => {
      closing.current = false;
    }, CLOSE_GUARD_MS);
    if (navigation.canGoBack()) navigation.goBack();
    else router.replace(TABS[tab].root);
  }, [navigation, tab]);

  // 웹뷰가 지금 보고 있는 우리 사이트 경로. 로그인을 마치면 이 화면으로 돌아온다.
  // 로그인 도중에 지나는 경로(/auth/…, /oauth2/…)로 가는 이동은 적지 않는다(아래 onNavigationStateChange). 로그인 버튼을 누르면
  // 이 웹뷰가 /auth/login/kakao로 가기 시작한 뒤 로그인 시작 주소에서 앱이 막는데, 그 주소를 적으면 로그인을 마치고 그리로 돌아가
  // 로그인이 다시 시작됐다(#86)
  const currentPath = useRef(wantedPath);

  /**
   * 웹의 로그인 버튼(카카오·구글 로그인 시작 주소로 이동)을 눌렀다. 웹뷰에서는 막고 시스템 로그인 창으로 연다(lib/login.ts).
   * 로그인을 마치면 이 웹뷰를 웹 /auth/complete로 보내 로그인 쿠키를 받는다. 앱의 웹뷰들은 쿠키를 함께 쓰므로 다른 탭은
   * 다시 보일 때(focus) 웹이 로그인 상태로 다시 그린다. 창을 닫거나 실패하면 웹은 그대로 둔다
   */
  const startLogin = useCallback((loginUrl: string) => {
    void signIn(loginUrl, currentPath.current).then((completeUrl) => {
      if (completeUrl !== null) webview.current?.injectJavaScript(`window.location.assign(${JSON.stringify(completeUrl)});true;`);
    });
  }, []);

  const shouldStartLoad = useCallback(
    (request: ShouldStartLoadRequest) => {
      const { url } = request;
      const loginUrl = request.isTopFrame === false ? null : appLoginUrl(url);
      if (loginUrl !== null) {
        startLogin(loginUrl);
        return false;
      }
      if (isOwnSite(url) || INTERNAL_SCHEMES.test(url)) return true;
      // 웹 안의 작은 틀(iframe)이 불러오는 주소는 막지 않는다
      if (request.isTopFrame === false) return true;
      openOutside(url, colors.accent);
      return false;
    },
    [colors.accent, startLogin],
  );

  const dark = DARK_PATHS.has(path);
  return (
    // 웹 뒤 바탕은 앱이 웹 바탕색으로 칠한다. 웹뷰는 투명하게 두어서, 웹이 아직(또는 다시) 그려지지 않은 순간에도
    // 흰색 대신 이 색이 보인다(어두운 모드에서 밀어 돌아갈 때 아래 화면이 잠깐 하얗게 비치던 것).
    <View style={[styles.fill, { paddingTop: insets.top, backgroundColor: dark ? "#000" : colors.background }]}>
      {/* 위쪽 상태 막대(시계·배터리) 자리는 웹 머리글과 같은 색으로 칠해 이어 보이게 한다. 영상 화면이면 웹 바탕과 같은 검정 */}
      <StatusBarFill color={dark ? "#000" : colors.surface} height={insets.top} />
      {/* 어두운 화면이 보이는 동안만 시계·배터리를 밝게 한다. 떠나면 사라져 _layout의 StatusBar(테마를 따름)로 돌아간다.
          나중에 그린 StatusBar가 이긴다. 명령(setStyle)으로 바꾸면 _layout의 StatusBar가 다시 그려질 때 덮였다 */}
      {dark && focused && <StatusBar style="light" />}
      {started ? (
        <View
          ref={webArea}
          style={styles.fill}
          // 뼈대가 덮고 있는 동안에는 웹을 화면 낭독기에서 숨긴다. 덮인 웹 글자를 읽거나 초점이 그 밑으로 가지 않게
          accessibilityElementsHidden={!ready}
          importantForAccessibility={ready ? "auto" : "no-hide-descendants"}
        >
          <AndroidPullToRefresh
            refreshing={refreshing}
            enabled={atTop && !modalOpen && !webDrag}
            onRefresh={pullRefresh}
            colors={colors}
            // 동그라미는 웹 머리글(높이 56 + 아래 선 1, 글자 배율만큼 커진다. LoadingSkeleton 머리글과 같다) 아래에서 나온다
            headerHeight={56 * appFontScale(fontScale) + 1}
          >
            <WebView<object>
              key={generation}
              ref={webview}
              source={{ uri: webUrl(loadedPath ?? wantedPath) }}
              // 불투명 웹뷰는 그림이 없는 동안 흰색을 내보인다. 투명하게 두고 뒤의 앱 바탕색이 비치게 한다
              style={styles.transparent}
              applicationNameForUserAgent={APP_USER_AGENT}
              injectedJavaScriptBeforeContentLoaded={bootScript}
              onShouldStartLoadWithRequest={shouldStartLoad}
              // 새 창으로 여는 링크(target="_blank", window.open). 우리 웹이면 새 화면으로 쌓는다.
              onOpenWindow={({ nativeEvent }) => {
                const { targetUrl } = nativeEvent;
                if (isOwnSite(targetUrl)) {
                  const { pathname, search, hash } = new URL(targetUrl);
                  openScreen(pathname + search + hash);
                } else {
                  openOutside(targetUrl, colors.accent);
                }
              }}
              onNavigationStateChange={(state) => {
                canGoBack.current = state.canGoBack;
                if (isOwnSite(state.url)) {
                  const { pathname, search, hash } = new URL(state.url);
                  if (!isLoginPath(pathname)) currentPath.current = pathname + search + hash;
                }
              }}
              onMessage={({ nativeEvent }) => {
                const message = parseWebMessage(nativeEvent.data);
                // 글과 틀이 준비되면(appBootScript의 ready) 바로 보여 준다
                if (message?.type === "ready") {
                  markReady();
                  // 새 문서에는 누르고 있는 끌기 자리가 없다(앞 문서에서 누른 채 문서가 바뀌어 '뗐다'를 못 받았어도 꺼진 채 남지 않게)
                  setWebDrag(false);
                  // 우리 웹이 떴다(오류 화면이 아니다). 이제부터 웹뷰 주소는 고정하고, 새 주소는 navigate로 알린다
                  setLoadedPath((loaded) => loaded ?? wantedPath);
                  webview.current?.injectJavaScript(fontScaleScript(fontScaleNow.current));
                  if (tabBarNow.current !== null) webview.current?.injectJavaScript(tabBarScript(tabBarNow.current));
                  if (networkNow.current !== null) webview.current?.injectJavaScript(networkScript(networkNow.current));
                  if (message.title) {
                    // 네이티브 화면에도 웹 화면 이름을 단다(머리글은 웹이 그려서 보이지는 않는다)
                    navigation.setOptions({ title: message.title });
                    // 안드로이드 TalkBack은 웹뷰 화면이 새로 쌓여도 화면 이름을 읽지 않는다. 새로 쌓은 화면이 처음 뜰 때 한 번 소리로 알린다.
                    // 보이는 중일 때만(그사이 다른 화면으로 갔으면 엉뚱한 때 들린다). 탭 첫 화면은 탭 막대가 탭 이름을 읽고,
                    // 아이폰은 VoiceOver 초점이 웹 첫 요소로 옮겨 가며 읽으므로(위 effect) 알리지 않는다(두 번 읽히지 않게)
                    if (Platform.OS === "android" && !isRoot && active.current && !failed.current && !titleAnnounced.current) {
                      titleAnnounced.current = true;
                      AccessibilityInfo.announceForAccessibility(message.title);
                    }
                  }
                }
                else if (message?.type === "open") openScreen(message.path);
                else if (message?.type === "back") closeScreen();
                else if (message?.type === "toggle-theme") toggleTheme();
                else if (message?.type === "haptic") haptic(message.style);
                else if (message?.type === "share") shareLink(message.url);
                else if (message?.type === "share-image") void shareImage(message.imageUrl, message.url);
                else if (message?.type === "modal") setModalOpen(message.open);
                else if (message?.type === "fullscreen") setVideoFullscreen(message.active);
                // 신호는 웹을 거쳐 오므로, 누르자마자 빠르게 아래로 끌면 새로고침 칸이 먼저 잡을 수 있다(README 알려진 한계)
                else if (message?.type === "drag") setWebDrag(message.active);
                else if (message?.type === "shape") updateShape(message.shape);
              }}
              // 불러오기를 새로 시작했다(다시 불러오기·당겨서 새로고침 포함). 지난 실패는 잊는다.
              // 창 상태(modalOpen)는 여기서 되돌리지 않는다. 안드로이드는 이 이벤트를 새 문서뿐 아니라 주소 기록이 바뀔 때마다
              // (history.pushState·replaceState. react-native-webview가 doUpdateVisitedHistory에서 보낸다) 보내서, 창을 연 채
              // 다음 경기로 넘기면 앱만 '닫힘'이 되어 창 안에서 끌 때 새로고침이 켜졌다. 새 문서의 창 상태는 문서 시작 스크립트가 처음에 한 번 보낸다
              onLoadStart={() => {
                failed.current = false;
              }}
              // 못 불러왔다(오류 안내가 뜬다). onLoadEnd보다 먼저 온다.
              // 오류 화면에는 열린 창도 누르고 있는 끌기 자리도 없으므로 닫힘·뗌으로 둔다. 오류 안내는 맨 위에서 시작하니 '맨 위'로도
              // 되돌린다(페이지 중간에서 실패하면 그 뒤 스크롤 신호가 없어 오류 안내에서 당겨도 다시 불러오지 않을 수 있다)
              onError={() => {
                failed.current = true;
                setModalOpen(false);
                setWebDrag(false);
                setAtTop(true);
              }}
              // ready를 보내지 못한 문서(오류 화면 등)도 다 불러오면 보여 준다
              onLoadEnd={markReady}
              // 다시 불러오는 동안 라이브러리의 흰 바탕+빙글이를 덮지 않는다(renderNothing)
              renderLoading={renderNothing}
              // 못 불러온 까닭(인터넷 끊김 / 그 밖)에 따라 안내 문구가 다르다
              renderError={(domain, code, description) => (
                <OfflineNotice
                  reason={offlineReason(domain, code, description)}
                  onRetry={() => reloadCovered()}
                  onBack={isRoot ? undefined : closeScreen}
                />
              )}
              // iOS: 당겨서 새로고침, 아래 탭 막대만큼 자동 여백.
              // 왼쪽 끝에서 밀기는 하위 화면이면 네이티브 스택이 화면을 닫는다(웹 안 창이 떠 있는 동안은 끈다, 위 gestureEnabled).
              // 그래서 웹뷰의 뒤로 밀기는 탭 첫 화면에서만 켠다(첫 화면 웹 안에서 필터를 바꾼 기록을 되돌릴 때).
              pullToRefreshEnabled
              allowsBackForwardNavigationGestures={isRoot}
              contentInsetAdjustmentBehavior="automatic"
              allowsLinkPreview={false}
              // 아이폰에서만 넘긴다. 아이폰 웹뷰는 "normal"을 숫자(0.998)로 바꿔 넘기지만 안드로이드 웹뷰는 글자 그대로 넘기고,
              // 안드로이드 부품은 이 자리를 숫자로 읽어 글자가 오면 앱이 꺼진다(#102). 안드로이드는 이 속성을 쓰지 않는다
              decelerationRate={Platform.OS === "ios" ? "normal" : undefined}
              // iOS가 메모리 부족으로 웹 화면을 내렸으면 다시 불러온다(그대로 두면 하얀 화면).
              // 화면을 여러 장 쌓으면 아래에 깔린 화면이 내려질 수 있는데, 다시 보일 때 이것으로 살아난다.
              onContentProcessDidTerminate={() => reloadCovered()}
              // 안드로이드: 웹뷰는 기본으로 기기 글꼴 배율을 글자에 한 번 더 곱한다(textZoom). 배율은 웹의 --app-font-scale 하나로만
              // 주므로 100으로 묶는다. 안 묶으면 글꼴 200%에서 글자는 4배·여백은 2배가 돼 칸을 넘쳤다(리뷰 지적, #46)
              textZoom={100}
              // 안드로이드: 이미 떠 있는 웹뷰는 앱 창이 밝게·어둡게 바뀌어도 prefers-color-scheme을 다시 읽지 않아서, 아래 탭만 바뀌고
              // 웹은 그대로였다(에뮬레이터 확인, #126). 웹뷰 설정이 하나라도 바뀌면 그때 창 밝기를 다시 읽으므로, 가장 작은 글자 크기를
              // 기본값 8과 7 사이에서 함께 바꾼다. 웹에는 8px보다 작은 글자가 없어 보이는 것은 같다
              minimumFontSize={Platform.OS === "android" ? (darkScheme ? 7 : 8) : undefined}
              // 안드로이드: 두 손가락 확대는 켜 두고(setBuiltInZoomControls 기본값, #46) 화면의 +/- 확대 버튼은 기본값대로 숨긴다.
              // 웹 화면 프로세스가 죽으면 웹뷰를 새로 만든다(그대로 두면 앱이 꺼진다)
              onRenderProcessGone={() => reloadCovered(true)}
              // 영상(선수 경기 상세 창의 MLB 하이라이트·공 영상): 아이폰은 창 안에서 틀고(끄면 시스템 전체화면으로 튄다),
              // 안드로이드는 플레이어의 전체화면 버튼이 동작하게 한다.
              // 공 영상은 ▶를 누른 뒤 서버에서 주소를 받아 와 자동 재생하므로, 누른 순간과 재생 사이가 끊겨도 틀게 둔다.
              allowsInlineMediaPlayback
              allowsFullscreenVideo
              mediaPlaybackRequiresUserAction={false}
              webviewDebuggingEnabled={__DEV__}
              // 안드로이드: 웹이 맨 위에 있을 때만 당겨서 새로고침을 켠다(AndroidPullToRefresh). 아이폰은 웹뷰의 당겨서 새로고침이
              // 스스로 맨 위를 알아서 받지 않는다(받으면 스크롤할 때마다 앱으로 신호가 온다)
              onScroll={
                Platform.OS === "android"
                  ? ({ nativeEvent }: { nativeEvent: { contentOffset: { y: number } } }) =>
                      setAtTop(nativeEvent.contentOffset.y <= 0)
                  : undefined
              }
            />
          </AndroidPullToRefresh>
        </View>
      ) : null}
      {/* 웹이 준비될 때까지 그 화면 모양의 회색 뼈대를 덮고, 준비되면 짧게 걷는다(토스처럼 빈 화면 대신 틀부터) */}
      <LoadingSkeleton
        key={coverCount}
        kind={skeletonKindOf(path)}
        colors={colors}
        done={ready}
        top={insets.top}
        onBack={isRoot ? undefined : closeScreen}
        animate={started}
        slow={slow}
        // 늦은 불러오기의 '다시 불러오기'는 웹뷰를 새로 만들어 처음부터 받는다. 첫 문서가 아직 안 온 채 기다리는 중이면
        // 아이폰 웹뷰의 reload()는 새 요청을 보내지 않고 하던 요청을 계속 기다린다(시뮬레이터에서 눌러도 서버에 새 요청이 없었다)
        onRetry={() => reloadCovered(true)}
        refocus={coverCount > 0}
      />
    </View>
  );
}

/**
 * 안드로이드에서만 웹뷰를 당겨서 새로고침 칸(ScrollView + RefreshControl, 안드로이드 SwipeRefreshLayout)으로 감싼다.
 * react-native-webview의 당겨서 새로고침(pullToRefreshEnabled)은 아이폰 전용이라서다. 아이폰은 아무것도 감싸지 않는다.
 * ScrollView는 내용이 칸 높이와 같아(contentContainerStyle flex 1) 스스로는 움직이지 않고, 스크롤은 웹뷰가 한다.
 * 가로로 미는 손짓은 RN의 SwipeRefreshLayout이 가로채지 않는다(알약 줄 등). enabled가 false면 당겨도 반응하지 않는다
 */
function AndroidPullToRefresh({
  children,
  refreshing,
  enabled,
  onRefresh,
  colors,
  headerHeight,
}: {
  children: ReactNode;
  refreshing: boolean;
  enabled: boolean;
  onRefresh: () => void;
  colors: Colors;
  /** 동그라미가 나오는 높이(웹 머리글 아래) */
  headerHeight: number;
}) {
  if (Platform.OS !== "android") return children;
  return (
    <ScrollView
      style={styles.fill}
      contentContainerStyle={styles.fill}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          enabled={enabled}
          onRefresh={onRefresh}
          // 화살표는 웹의 진한 파랑, 동그라미 바탕은 카드 색(어두운 모드에서 흰 동그라미가 튀지 않게)
          colors={[colors.accentInk]}
          progressBackgroundColor={colors.surface}
          progressViewOffset={headerHeight}
        />
      }
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  transparent: { backgroundColor: "transparent" },
});
