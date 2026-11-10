// 탭 하나 = 웹뷰 하나. 탭마다 따로라서 탭을 오가도 스크롤과 뒤로 가기 기록이 남는다.
import { useFocusEffect, useNavigation } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, BackHandler, Linking, Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import type { ShouldStartLoadRequest } from "react-native-webview/lib/WebViewTypes";

import OfflineNotice from "@/components/OfflineNotice";
import { APP_BOOT_SCRIPT, APP_USER_AGENT, appEventScript, isOwnSite, parseWebMessage, webUrl } from "@/lib/site";
import { hideSplash } from "@/lib/splash";
import { useColors } from "@/lib/theme";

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

export default function WebTab({ path }: { path: string }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const webview = useRef<AppWebView>(null);
  const canGoBack = useRef(false);
  const focusedBefore = useRef(false);
  // 지금 이 탭이 보이는 중인가. 포커스 효과가 바꾸므로, 탭 누름 순간에는 '누르기 전' 상태다.
  const active = useRef(false);
  // 처음 보일 때 웹뷰를 만든다. 앱을 켜자마자 세 탭이 한꺼번에 웹을 불러오지 않게.
  const [started, setStarted] = useState(false);
  // 첫 화면의 글과 틀이 준비됐나. 준비 전에는 웹 바탕색 위에 로딩 표시를 덮는다.
  // react-native-webview의 startInLoadingState는 사진·로고까지 다 받은 뒤(load)에야 걷혀서,
  // 이미지 서버가 느리면 다 그려진 화면을 몇십 초씩 가린다(시뮬레이터에서 실제로 약 40초).
  const [ready, setReady] = useState(false);
  const markReady = useCallback(() => {
    setReady(true);
    hideSplash();
  }, []);
  // 이 값을 바꾸면 웹뷰를 새로 만든다(안드로이드에서 웹 화면을 그리던 프로세스가 죽었을 때)
  const [generation, setGeneration] = useState(0);

  useFocusEffect(
    useCallback(() => {
      // 다른 탭에 다녀오면 웹에 알린다. 그사이 다른 탭에서 '내 선수'를 바꿨을 수 있어서 웹이 최신으로 다시 그린다.
      if (focusedBefore.current) webview.current?.injectJavaScript(appEventScript({ type: "focus" }));
      focusedBefore.current = true;
      active.current = true;
      setStarted(true);

      // 안드로이드 뒤로 버튼: 웹에서 뒤로 갈 곳이 있으면 웹에서 뒤로, 없으면 기본 동작(앱 닫기)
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
        sub?.remove();
      };
    }, []),
  );

  // 앱을 다시 열었을 때: 웹뷰도 웹도 스스로 새로 받지 않아서, 다음 날 열어도 어제 기록이 그대로였다.
  // 오래 나가 있었으면 보고 있는 탭만 다시 그린다(스크롤 유지). 다른 탭은 탭에 돌아올 때 위의 focus로 다시 그린다.
  useEffect(() => {
    let backgroundAt: number | null = null;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") {
        backgroundAt = Date.now();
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

  // 보고 있는 탭을 한 번 더 누르면 탭 첫 화면으로(이미 첫 화면이면 맨 위로). 웹이 부드럽게 옮긴다.
  // navigation.isFocused()는 쓰지 않는다. 네이티브 탭은 누르는 순간 선택이 이미 바뀌어 있어서,
  // 다른 탭에서 넘어온 첫 누름도 '다시 누름'으로 보일 수 있다.
  useEffect(
    () =>
      navigation.addListener("tabPress" as "focus", () => {
        if (active.current) webview.current?.injectJavaScript(appEventScript({ type: "tab-root", path }));
      }),
    [navigation, path],
  );

  const shouldStartLoad = useCallback(
    (request: ShouldStartLoadRequest) => {
      const { url } = request;
      if (isOwnSite(url) || INTERNAL_SCHEMES.test(url)) return true;
      // 웹 안의 작은 틀(iframe)이 불러오는 주소는 막지 않는다
      if (request.isTopFrame === false) return true;
      openOutside(url, colors.accent);
      return false;
    },
    [colors.accent],
  );

  return (
    // 위쪽 상태 막대(시계·배터리) 자리는 웹 머리글과 같은 색으로 칠해 이어 보이게 한다.
    <View style={[styles.fill, { paddingTop: insets.top, backgroundColor: colors.surface }]}>
      {started ? (
        <WebView<object>
          key={generation}
          ref={webview}
          source={{ uri: webUrl(path) }}
          style={{ backgroundColor: colors.background }}
          applicationNameForUserAgent={APP_USER_AGENT}
          injectedJavaScriptBeforeContentLoaded={APP_BOOT_SCRIPT}
          onShouldStartLoadWithRequest={shouldStartLoad}
          // 새 창으로 여는 링크(target="_blank", window.open)
          onOpenWindow={({ nativeEvent }) => {
            const { targetUrl } = nativeEvent;
            if (isOwnSite(targetUrl)) {
              webview.current?.injectJavaScript(`location.assign(${JSON.stringify(targetUrl)}); true;`);
            } else {
              openOutside(targetUrl, colors.accent);
            }
          }}
          onNavigationStateChange={(state) => {
            canGoBack.current = state.canGoBack;
          }}
          // 글과 틀이 준비되면(APP_BOOT_SCRIPT의 ready) 바로 보여 준다
          onMessage={({ nativeEvent }) => {
            if (parseWebMessage(nativeEvent.data)?.type === "ready") markReady();
          }}
          // ready를 보내지 못한 문서(오류 화면 등)도 다 불러오면 보여 준다
          onLoadEnd={markReady}
          renderError={() => (
            <OfflineNotice
              onRetry={() => {
                webview.current?.reload();
              }}
            />
          )}
          // iOS: 당겨서 새로고침, 왼쪽 끝에서 밀어 뒤로 가기, 아래 탭 막대만큼 자동 여백
          pullToRefreshEnabled
          allowsBackForwardNavigationGestures
          contentInsetAdjustmentBehavior="automatic"
          allowsLinkPreview={false}
          decelerationRate="normal"
          // iOS가 메모리 부족으로 웹 화면을 내렸으면 다시 불러온다(그대로 두면 하얀 화면)
          onContentProcessDidTerminate={() => webview.current?.reload()}
          // 안드로이드: 확대 버튼 숨김, 웹 화면 프로세스가 죽으면 웹뷰를 새로 만든다(그대로 두면 앱이 꺼진다)
          setBuiltInZoomControls={false}
          onRenderProcessGone={() => setGeneration((n) => n + 1)}
          webviewDebuggingEnabled={__DEV__}
        />
      ) : null}
      {!ready && (
        <View style={[StyleSheet.absoluteFill, styles.center, { top: insets.top, backgroundColor: colors.background }]}>
          <ActivityIndicator color={colors.muted} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center" },
});
