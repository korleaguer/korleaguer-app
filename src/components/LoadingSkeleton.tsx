// 웹이 아직 그려지지 않은 동안 덮는 회색 뼈대(토스 TDS Skeleton처럼).
// 빙글이만 있는 빈 화면 대신, 웹 머리글과 같은 자리·크기의 머리글과 곧 나올 화면 모양을 닮은 회색 상자를 먼저 보여 준다.
// 웹이 준비되면 짧게 사라지고, 그 자리에 같은 모양의 웹 머리글이 이어서 보인다.
// 크기·여백은 웹(korleaguer-web)의 SiteHeader(높이 56, 좌우 16), main(좌우 12, 위 16), 카드(모서리 16)를 따른다.
// 웹이 10초 넘게 안 뜨면 머리글 아래에 '오래 걸리고 있어요' + '다시 불러오기'를 보인다(SlowNotice).
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type DimensionValue,
  type HostInstance,
} from "react-native";

import PillButton from "@/components/PillButton";
import { useAccessibilityFocus } from "@/lib/a11y";
import { MAX_FONT_SCALE, appFontScale } from "@/lib/site";
import type { Colors } from "@/lib/theme";

// 그림 파일은 require로 불러온다(이미지 타입 선언 파일 expo-env.d.ts는 저장소에 없어서 import는 타입 검사가 못 찾는다)
const LOGO_MARK = require("../../assets/images/logo-mark.png");

/** 뼈대 모양: 선수 화면, 기사 화면, 그 밖(선수 목록·탭 첫 화면) */
export type SkeletonKind = "player" | "article" | "list";

/** 웹 경로("/players/1?x=1")로 뼈대 모양을 고른다 */
export function skeletonKindOf(path: string): SkeletonKind {
  const pathname = path.split(/[?#]/)[0].replace(/\/+$/, "");
  if (/^\/players\/[^/]+$/.test(pathname)) return "player";
  if (/^\/news\/[^/]+$/.test(pathname)) return "article";
  return "list";
}

/** 웹이 준비된 뒤 뼈대가 사라지는 시간 */
const FADE_MS = 160;
/** 회색 상자가 한 번 옅어졌다 돌아오는 데 걸리는 시간의 절반 */
const PULSE_MS = 900;

interface Props {
  kind: SkeletonKind;
  colors: Colors;
  /** 웹이 준비됐나. true가 되면 짧게 사라지고 그 뒤로는 그리지 않는다(다시 덮을 때는 WebScreen이 key를 바꿔 새로 그린다) */
  done: boolean;
  /** 위 상태 막대 높이. 뼈대는 그 아래부터 덮는다 */
  top: number;
  /** 하위 화면이면 머리글에 '뒤로'를 그린다. 웹이 늦어도 바로 돌아갈 수 있다 */
  onBack?: () => void;
  /** 깜빡일까. 아직 한 번도 안 보인 탭(앱을 켤 때 함께 만들어지는 다른 탭)은 깜빡이지 않는다 */
  animate: boolean;
  /** 웹이 오래(10초 넘게) 안 뜬다. 머리글 아래에 안내와 '다시 불러오기'를 보인다 */
  slow: boolean;
  /** '다시 불러오기'를 눌렀다 */
  onRetry: () => void;
  /**
   * 다시 불러오기로 새로 덮였나. 그러면 화면 낭독기 초점을 '불러오는 중'으로 옮긴다: 누른 버튼(오류 안내·늦은 불러오기 안내)이
   * 사라져 초점이 갈 곳을 잃기 때문이다. 처음 열 때는 시스템이 새 화면의 첫 요소로 옮겨 주므로 하지 않는다
   */
  refocus: boolean;
}

export default function LoadingSkeleton({ kind, colors, done, top, onBack, animate, slow, onRetry, refocus }: Props) {
  // 애니메이션 값은 화면이 있는 동안 하나만 만든다(렌더 중에 ref를 읽지 않도록 useState로)
  const [fade] = useState(() => new Animated.Value(1));
  const [pulse] = useState(() => new Animated.Value(1));
  const [gone, setGone] = useState(false);
  // 큰 글씨: 웹은 앱이 알려 준 배율(--app-font-scale, 0.85~2배)로 rem을 키워 머리글 높이·여백·로고·글자를 함께 키운다(#46).
  // 뼈대 머리글도 같은 배율로 그려야 걷힐 때 웹 머리글과 겹친다. 고정 57이면 2배에서 웹 머리글(113)의 절반이라 아래 선이 튀었다.
  // '뒤로'만은 웹 AppBackButton처럼 글자 배율과 상관없이 44로 둔다(korleaguer-web#264)
  const { fontScale, width } = useWindowDimensions();
  const s = appFontScale(fontScale);
  // 웹 머리글은 폭이 384px(24rem)보다 좁은 휴대폰(아이폰 SE·미니 375, 안드로이드 360dp 등)에서 'KOR Leaguer' 글자를 숨기고
  // 로고 그림만 둔다(max-[24rem]:sr-only, 운영 CSS로는 `not all and (min-width: 24rem)`). 폭이 꼭 384면 웹은 글자를 보인다
  const showWordmark = width >= 384;
  const bodyRef = useRef<HostInstance>(null);
  useAccessibilityFocus(bodyRef, refocus && !done);

  // 회색 상자가 은은하게 깜빡인다(웹 LoadingBlock의 animate-pulse처럼). 기기의 '동작 줄이기'가 켜져 있으면 가만히 둔다
  useEffect(() => {
    if (!animate || done) return;
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled || reduce) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 0.5, duration: PULSE_MS, useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 1, duration: PULSE_MS, useNativeDriver: true }),
        ]),
      );
      loop.start();
    });
    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [pulse, animate, done]);

  useEffect(() => {
    if (!done) return;
    Animated.timing(fade, { toValue: 0, duration: FADE_MS, useNativeDriver: true }).start(() => setGone(true));
  }, [done, fade]);

  if (gone) return null;

  return (
    <Animated.View
      // 사라지는 동안에는 손가락이 아래 웹으로 바로 간다
      pointerEvents={done ? "none" : "auto"}
      // 화면 낭독기도 사라지기 시작한 순간부터 뼈대를 읽지 않고 웹으로 간다(0.16초 걷히는 동안 초점이 곧 없어질 뼈대에 남지 않게)
      accessibilityElementsHidden={done}
      importantForAccessibility={done ? "no-hide-descendants" : "auto"}
      style={[StyleSheet.absoluteFill, { top, opacity: fade, backgroundColor: colors.background }]}
    >
      <View
        style={[
          styles.header,
          {
            // 웹 h-14(3.5rem) + 아래 1px 선, px-4(1rem), gap-3(0.75rem). rem이라 배율만큼 커진다
            height: 56 * s + 1,
            paddingHorizontal: 16 * s,
            gap: 12 * s,
            backgroundColor: colors.surface,
            borderBottomColor: colors.line,
          },
        ]}
      >
        {onBack ? (
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="뒤로"
            style={({ pressed }) => [styles.back, pressed && { backgroundColor: colors.surface2 }]}
          >
            <View style={[styles.chevron, { borderColor: colors.foreground }]} />
          </Pressable>
        ) : null}
        <View style={styles.logo}>
          {/* 웹 머리글의 로고 상자(혜성 공)와 같은 그림. scripts/brand-assets.mjs가 만든다. 웹 size-[1.625rem] */}
          <Image source={LOGO_MARK} style={{ width: 26 * s, height: 26 * s }} accessibilityIgnoresInvertColors />
          {/* 웹 text-heading(17px, 굵기 800) + 자간 -0.03em. 크기는 위 배율 s로 직접 키운다:
              기기 배율을 한 번 더 곱하지 않게 allowFontScaling을 끈다(그래도 기기 글자 크기는 s로 따른다) */}
          {showWordmark ? (
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[styles.logoText, { fontSize: 17 * s, letterSpacing: -0.51 * s, color: colors.foreground }]}
            >
              KOR Leaguer
            </Text>
          ) : null}
        </View>
      </View>
      {/* 늦은 불러오기 안내는 회색 상자 위(머리글 바로 아래)에 둔다. 아래에 두면 작은 휴대폰(아이폰 SE)·큰 글씨에서
          아래 탭 막대 밑으로 숨는다. 회색 상자처럼 깜빡이지 않게 몸통 밖에 둔다 */}
      {slow ? <SlowNotice c={colors} onRetry={onRetry} announce={!done} /> : null}
      <Animated.View
        ref={bodyRef}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="불러오는 중"
        style={[styles.body, { opacity: pulse }]}
      >
        {kind === "player" ? (
          <PlayerShape c={colors} />
        ) : kind === "article" ? (
          <ArticleShape c={colors} />
        ) : (
          <ListShape c={colors} />
        )}
      </Animated.View>
    </Animated.View>
  );
}

/**
 * 웹이 10초 넘게 안 뜰 때 보이는 안내(NN/g: 10초가 넘으면 사람은 기다리기를 그만둔다). 제목 + 회색 알약 '다시 불러오기'.
 * 글자는 오류 안내(OfflineNotice)와 같은 웹 text-heading이다. 나타나면 화면 낭독기 초점을 제목으로 옮긴다(announce일 때)
 */
function SlowNotice({ c, onRetry, announce }: { c: Colors; onRetry: () => void; announce: boolean }) {
  const titleRef = useRef<HostInstance>(null);
  useAccessibilityFocus(titleRef, announce);
  return (
    <View style={[styles.card, styles.slow, { backgroundColor: c.surface }]}>
      <Text
        ref={titleRef}
        accessibilityRole="header"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[styles.slowTitle, { color: c.foreground }]}
      >
        오래 걸리고 있어요
      </Text>
      <PillButton label="다시 불러오기" onPress={onRetry} style={styles.slowRetry} />
    </View>
  );
}

/** 회색 상자 하나(글 한 줄, 사진, 칩 자리). 카드가 아니라 페이지 바탕 위에 놓이면 onPage */
function Bone({
  c,
  w,
  h,
  r = 6,
  mt = 0,
  onPage = false,
}: {
  c: Colors;
  w: DimensionValue;
  h: number;
  r?: number;
  mt?: number;
  onPage?: boolean;
}) {
  return (
    <View
      style={{ width: w, height: h, borderRadius: r, marginTop: mt, backgroundColor: onPage ? c.boneOnPage : c.surface2 }}
    />
  );
}

/** 칩 여러 개를 한 줄로(소속·팀·포지션·나이) */
function Pills({ c, widths, mt }: { c: Colors; widths: number[]; mt: number }) {
  return (
    <View style={[styles.row, { marginTop: mt }]}>
      {widths.map((w, i) => (
        <Bone key={i} c={c} w={w} h={28} r={14} />
      ))}
    </View>
  );
}

/** 선수 화면: 배너와 사진이 있는 머리 카드, '시즌 성적' 제목, 성적 칸 2×2 */
function PlayerShape({ c }: { c: Colors }) {
  const statCard = (key: number) => (
    <View key={key} style={[styles.card, styles.statCard, { backgroundColor: c.surface }]}>
      <Bone c={c} w={40} h={12} />
      <Bone c={c} w={76} h={26} mt={12} r={8} />
    </View>
  );
  return (
    <>
      <View style={[styles.card, { backgroundColor: c.surface, overflow: "hidden" }]}>
        <View style={{ height: 69, backgroundColor: c.surface2 }} />
        <View style={styles.heroBody}>
          <View style={[styles.avatar, { backgroundColor: c.surface2, borderColor: c.surface }]} />
          <Bone c={c} w={96} h={26} r={8} mt={12} />
          <Bone c={c} w={130} h={12} mt={12} />
          <Pills c={c} widths={[70, 110, 58, 64]} mt={18} />
          <Bone c={c} w={170} h={28} r={14} mt={12} />
        </View>
      </View>
      <View style={styles.sectionTitle}>
        <Bone c={c} w={130} h={22} onPage />
      </View>
      <View style={styles.row}>
        {[0, 1].map(statCard)}
      </View>
      <View style={[styles.row, { marginTop: 8 }]}>
        {[2, 3].map(statCard)}
      </View>
    </>
  );
}

/** 기사 화면(웹 news/[id]): 한 카드 안에 제목 두 줄, 언론사·날짜, 사진, 본문 몇 줄 */
function ArticleShape({ c }: { c: Colors }) {
  return (
    <View style={[styles.card, styles.cardPad, { backgroundColor: c.surface }]}>
      <Bone c={c} w="100%" h={20} />
      <Bone c={c} w="72%" h={20} mt={8} />
      <Bone c={c} w={150} h={12} mt={12} />
      <View style={[styles.photo, { backgroundColor: c.surface2 }]} />
      <Bone c={c} w="100%" h={16} mt={22} />
      <Bone c={c} w="100%" h={16} mt={14} />
      <Bone c={c} w="94%" h={16} mt={14} />
      <Bone c={c} w="100%" h={16} mt={14} />
      <Bone c={c} w="58%" h={16} mt={14} />
    </View>
  );
}

/** 선수 목록·탭 첫 화면: 페이지 제목, 한 줄 설명, 선수 카드 두 장 */
function ListShape({ c }: { c: Colors }) {
  return (
    <>
      <View style={styles.pageTitle}>
        <Bone c={c} w={72} h={30} r={8} onPage />
        <Bone c={c} w={150} h={14} mt={16} onPage />
      </View>
      {[0, 1].map((i) => (
        <View key={i} style={[styles.card, styles.cardPad, { backgroundColor: c.surface, marginTop: i === 0 ? 20 : 10 }]}>
          <View style={[styles.row, { alignItems: "center", gap: 14 }]}>
            <Bone c={c} w={56} h={56} r={28} />
            <View>
              <Bone c={c} w={80} h={22} r={8} />
              <Bone c={c} w={120} h={12} mt={10} />
            </View>
          </View>
          <Pills c={c} widths={[64, 96, 56, 60]} mt={16} />
          <View style={[styles.divider, { backgroundColor: c.line }]} />
          <View style={styles.row}>
            {[0, 1, 2].map((k) => (
              <View key={k} style={styles.flex}>
                <Bone c={c} w={30} h={12} />
                <Bone c={c} w={56} h={24} mt={10} r={8} />
              </View>
            ))}
          </View>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  // 웹 SiteHeader. 높이·좌우 여백·사이 간격은 글자 배율을 따라 위에서 정한다(보통 크기면 57·16·12)
  header: {
    borderBottomWidth: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  // 웹 AppBackButton: 누르는 자리 44, 화살표가 머리글 왼쪽 여백 선에 오게 왼쪽으로 당긴다
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginLeft: -12,
    marginRight: -12,
  },
  // '<' 화살표(웹 SVG의 M15 5 L8 12 L15 19, 굵기 2.25). 왼쪽·아래 테두리만 있는 네모를 45도 돌려 그린다
  chevron: {
    position: "absolute",
    width: 12.15,
    height: 12.15,
    left: 25 - 12.15 / 2,
    top: 22 - 12.15 / 2,
    borderLeftWidth: 2.25,
    borderBottomWidth: 2.25,
    borderRadius: 1,
    transform: [{ rotate: "45deg" }],
  },
  // 웹 gap-[7px]는 px라 배율과 상관없이 7
  logo: { flexDirection: "row", alignItems: "center", gap: 7 },
  logoText: { fontWeight: "800" },
  // 웹 main: 좌우 12, 위 16
  body: { paddingHorizontal: 12, paddingTop: 16 },
  // 늦은 불러오기 안내 카드: 몸통과 같은 좌우 12·위 16, 안은 웹 StateNotice처럼 가운데 정렬
  slow: { marginHorizontal: 12, marginTop: 16, paddingHorizontal: 20, paddingVertical: 20, alignItems: "center" },
  // 웹 text-heading: 17px, 굵기 800, 줄 1.3, 자간 -0.02em(오류 안내 제목과 같다)
  slowTitle: { fontSize: 17, lineHeight: 22, fontWeight: "800", letterSpacing: -0.34, textAlign: "center" },
  slowRetry: { marginTop: 14 },
  card: { borderRadius: 16 },
  cardPad: { padding: 16 },
  row: { flexDirection: "row", gap: 8 },
  flex: { flex: 1 },
  heroBody: { paddingHorizontal: 16, paddingBottom: 20 },
  avatar: { width: 94, height: 94, borderRadius: 47, marginTop: -44, borderWidth: 4 },
  sectionTitle: { marginTop: 28, marginBottom: 14, paddingHorizontal: 4 },
  statCard: { flex: 1, height: 84, padding: 16 },
  // 웹 NewsPhoto: 위 16, 모서리 12, 16:9
  photo: { width: "100%", marginTop: 16, borderRadius: 12, aspectRatio: 16 / 9 },
  pageTitle: { paddingHorizontal: 4 },
  divider: { height: 1, marginVertical: 16 },
});
