// 웹이 아직 그려지지 않은 동안 덮는 회색 뼈대(토스 TDS Skeleton처럼).
// 빙글이만 있는 빈 화면 대신, 웹 머리글과 같은 자리·크기의 머리글과 곧 나올 화면 모양을 닮은 회색 상자를 먼저 보여 준다.
// 웹이 준비되면 짧게 사라지고, 그 자리에 같은 모양의 웹 머리글이 이어서 보인다.
// 크기·여백은 웹(korleaguer-web)의 SiteHeader(높이 56, 좌우 16), main(좌우 12, 위 16), 카드(모서리 16)를 따른다.
// 몸통 모양은 화면마다 다르다(홈·뉴스·기록·내 선수·선수 탭·선수·기사, 그 밖은 선수 카드 목록). 운영 휴대폰(375px) 첫 화면에서 잰 카드·줄의
// 자리와 높이를 닮게 그려, 웹이 뜰 때 모양이 덜 바뀌게 한다(웹 뼈대 PageSkeleton과 같은 방식, #52).
// 이 뼈대가 걷힌 뒤 웹 뼈대(korleaguer-web PageSkeleton)가 잠깐 보일 수 있다. 앱은 문서가 다 오면(appBootScript의 ready) 걷는데,
// React는 받은 내용을 웹 뼈대가 처음 그려진 뒤 300ms가 지나야 드러내고 뷰 전환(뼈대 흐려짐 140ms)으로 바꾼다.
// 그래서 두 뼈대가 같은 모양이어야 이어 보인다. 한쪽 모양을 바꾸면 다른 쪽도 같이 바꾼다.
// 웹은 시기와 고른 선수에 따라 다르게 그린다: 홈 맨 위(포스팅 카드·성적표·시즌 중 층), 기록 탭 묶음 순서(시즌 중엔 '다음에 넘을
// 기록'이 먼저), 내 선수(0명이면 선수 고르기 목록). 앱은 웹이 뜨기 전에 모양을 골라야 하는데 그 값(api가 정하는 시기, httpOnly
// 쿠키에 든 선수)을 알 수 없다. 그래서 웹이 앱 안에서 첫 화면을 그릴 때 알려 준 모양(WebMessage "shape")을 기기에 저장해 두고
// 다음 실행 때 그 모양으로 그린다(lib/shape.ts, #54). 저장값이 없으면 2026-27 비시즌(포스팅 중)에 선수를 고른 화면이다.
// 웹이 10초 넘게 안 뜨면 머리글 아래에 '오래 걸리고 있어요' + '다시 불러오기'를 보인다(SlowNotice).
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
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
import { useSkeletonShape, type HomeTop, type RecordBlock, type SkeletonShape } from "@/lib/shape";
import { MAX_FONT_SCALE, appFontScale } from "@/lib/site";
import type { Colors } from "@/lib/theme";

// 그림 파일은 require로 불러온다(이미지 타입 선언 파일 expo-env.d.ts는 저장소에 없어서 import는 타입 검사가 못 찾는다)
const LOGO_MARK = require("../../assets/images/logo-mark.png");

/** 뼈대 모양: 홈, 뉴스 탭, 기록 탭, 내 선수, 선수 탭(이동 연표), 선수 화면, 기사 화면, 그 밖(선수 카드 목록) */
export type SkeletonKind = "home" | "news" | "records" | "my" | "players" | "player" | "article" | "list";

/** 웹 경로("/players/1?x=1")로 뼈대 모양을 고른다 */
export function skeletonKindOf(path: string): SkeletonKind {
  const pathname = path.split(/[?#]/)[0].replace(/\/+$/, "");
  switch (pathname) {
    // 홈 "/"는 끝 빗금을 떼면 빈 문자열이다
    case "":
      return "home";
    case "/news":
      return "news";
    case "/records":
      return "records";
    case "/my":
      return "my";
    case "/players":
      return "players";
  }
  if (/^\/players\/[^/]+$/.test(pathname)) return "player";
  if (/^\/news\/[^/]+$/.test(pathname)) return "article";
  return "list";
}

/** 선수 탭 달 눈금(3~11월) 글자의 왼쪽 자리: 카드 안 폭(319px) 대비 %. 운영 휴대폰에서 잰 값 */
const MONTH_TICKS = [0, 11.6, 22.9, 34.5, 45.8, 57.7, 69.3, 80.6, 92.2];

/** 웹이 준비된 뒤 뼈대가 사라지는 시간 */
const FADE_MS = 160;
/** 몸통 좌우 여백(웹 main px-3). 옆으로 미는 알약 줄은 이만큼 오른쪽으로 넓혀 화면 끝에서 잘리게 한다 */
const BODY_PAD_X = 12;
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
  const shape = useSkeletonShape();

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
        {shapeOf(kind, colors, shape)}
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

/** 화면 모양에 맞는 몸통. 돌려줄 타입을 적어 두어, 모양을 새로 더하고 여기를 빠뜨리면 타입 검사가 잡는다 */
function shapeOf(kind: SkeletonKind, c: Colors, shape: SkeletonShape): ReactElement {
  switch (kind) {
    case "home":
      return <HomeShape c={c} top={shape.home} />;
    case "news":
      return <NewsShape c={c} />;
    case "records":
      return <RecordsShape c={c} order={shape.records} />;
    case "my":
      return <MyShape c={c} count={shape.my} />;
    case "players":
      return <PlayersShape c={c} />;
    case "player":
      return <PlayerShape c={c} />;
    case "article":
      return <ArticleShape c={c} />;
    case "list":
      return <ListShape c={c} />;
  }
}

/**
 * 회색 상자 하나(글 한 줄, 사진, 칩 자리). 색은 놓이는 곳에 따라: 카드 위는 카드 안 회색(surface2),
 * 페이지 바탕 위(onPage)는 바탕보다 진한 회색, 바탕 위 흰 알약·버튼 자리(white)는 카드 색(웹 PageSkeleton의 Bone과 같은 나눔).
 * 놓인 칸보다 넓게 그리지 않는다(maxWidth 100%): 폭은 375px 화면에서 잰 값이라, 320dp 휴대폰·안드로이드 '화면 크기' 키움처럼
 * 칸이 좁아지면 막대가 칸을 넘어 옆 자리(달마다 막대 등)와 겹쳤다
 */
function Bone({
  c,
  w,
  h,
  r = 6,
  mt = 0,
  onPage = false,
  white = false,
}: {
  c: Colors;
  w: DimensionValue;
  h: number;
  r?: number;
  mt?: number;
  onPage?: boolean;
  white?: boolean;
}) {
  const backgroundColor = white ? c.surface : onPage ? c.boneOnPage : c.surface2;
  return <View style={{ width: w, maxWidth: "100%", height: h, borderRadius: r, marginTop: mt, backgroundColor }} />;
}

/** 위에 팀 색 띠(높이 band)가 있는 카드: 선수 머리 카드, 홈 MLB 도전 카드, 내 선수 카드. 띠는 카드 안 회색이고 둥근 모서리 밖은 자른다 */
function BandCard({ c, band, mt = 0, children }: { c: Colors; band: number; mt?: number; children: ReactNode }) {
  return (
    <View style={[styles.card, styles.clip, { marginTop: mt, backgroundColor: c.surface }]}>
      <View style={{ height: band, backgroundColor: c.surface2 }} />
      {children}
    </View>
  );
}

/** 카드 밖 묶음 제목 줄(웹 Section: 제목 20px 굵게 + 오른쪽 흐린 작은 글, 좌우 4). 높이 26 */
function SectionHead({ c, w, aside, mt = 0 }: { c: Colors; w: number; aside: number; mt?: number }) {
  return (
    <View style={[styles.sectionHead, { marginTop: mt }]}>
      <Bone c={c} w={w} h={22} onPage />
      <Bone c={c} w={aside} h={12} onPage />
    </View>
  );
}

/** 카드 안 줄 사이 선(첫 줄에는 없다) */
function ruleAbove(c: Colors, first: boolean) {
  return first ? null : { borderTopWidth: 1, borderTopColor: c.line };
}

/** 기사 한 줄(웹 뉴스 목록·홈 관련 기사): 왼쪽 출처·시각과 제목 두 줄, 오른쪽 88×66 사진 */
function ArticleRow({ c, first }: { c: Colors; first: boolean }) {
  return (
    <View style={[styles.articleRow, ruleAbove(c, first)]}>
      <View style={styles.flex}>
        <Bone c={c} w={144} h={12} />
        <Bone c={c} w="100%" h={16} mt={8} />
        <Bone c={c} w="66%" h={16} mt={8} />
      </View>
      <Bone c={c} w={88} h={66} r={12} />
    </View>
  );
}

/** 글 한 줄 자리: 줄 높이(h)만큼 칸을 잡고 그 가운데 회색 막대를 둔다(웹 PageSkeleton의 Line) */
function TextLine({ c, h, w, bh, mt = 0 }: { c: Colors; h: number; w: DimensionValue; bh: number; mt?: number }) {
  return (
    <View style={{ height: h, marginTop: mt, justifyContent: "center" }}>
      <Bone c={c} w={w} h={bh} />
    </View>
  );
}

/**
 * 성적표 한 줄(웹 홈 SeasonReportList, 웹 PageSkeleton의 ReportRowSkeleton과 같은 높이): 44 사진, 이름 줄(22)과 둘째 줄부터 widths의
 * 막대 줄(20), 오른쪽 달마다 막대 자리 84×30. second면 사진만큼 들인 아래 줄(거론 구단·이번 겨울 기사, 24), open이면 막대 자리에 '접기'와
 * 아래 펼친 곳(ReportPanel, 아이폰 시뮬레이터 실측으로 웹 뼈대보다 촘촘하다). 위 12, 아래 12(second면 4+8)
 */
function ReportRow({ c, first, lines, second = false, open = false }: { c: Colors; first: boolean; lines: number[]; second?: boolean; open?: boolean }) {
  return (
    <View style={ruleAbove(c, first)}>
      <View style={[styles.reportRow, { paddingBottom: second ? 4 : 12 }]}>
        <Bone c={c} w={44} h={44} r={22} />
        <View style={styles.flex}>
          <TextLine c={c} h={22} w={72} bh={16} />
          {lines.map((w, i) => (
            <TextLine key={i} c={c} h={20} w={w} bh={12} />
          ))}
        </View>
        {open ? (
          <View style={styles.reportFold}>
            <Bone c={c} w={40} h={16} />
          </View>
        ) : (
          <Bone c={c} w={84} h={30} />
        )}
      </View>
      {second ? (
        <View style={styles.reportSecond}>
          <TextLine c={c} h={24} w="85%" bh={12} />
        </View>
      ) : null}
      {open ? <ReportPanel c={c} /> : null}
    </View>
  );
}

/** 펼친 곳: 한 줄 흐름 → 달별 막대(범례·여섯 칸) → MLB 안 위치 세 줄 → 선 아래 별·링크(웹 ReportPanelSkeleton) */
function ReportPanel({ c }: { c: Colors }) {
  return (
    <View>
      <TextLine c={c} h={22} w={240} bh={16} />
      <View style={[styles.rowBetween, { height: 16, marginTop: 12 }]}>
        <Bone c={c} w={64} h={12} />
        <Bone c={c} w={96} h={12} />
      </View>
      <View style={styles.panelBars}>
        {[24, 22, 28, 16, 20, 10].map((h, i) => (
          <View key={i} style={styles.panelBarCol}>
            <Bone c={c} w={24} h={12} />
            <View style={{ width: "100%", height: h, borderTopLeftRadius: 5, borderTopRightRadius: 5, backgroundColor: c.surface2 }} />
            <Bone c={c} w={20} h={10} />
          </View>
        ))}
      </View>
      <TextLine c={c} h={16} w={192} bh={12} mt={4} />
      <View style={{ marginTop: 6 }}>
        <TextLine c={c} h={20} w={112} bh={12} />
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.panelRow}>
            <Bone c={c} w={32} h={12} />
            <View style={styles.flex}>
              <Bone c={c} w="100%" h={8} />
            </View>
            <Bone c={c} w={48} h={12} />
          </View>
        ))}
      </View>
      <View style={[styles.rowBetween, { height: 43, marginTop: 16, paddingTop: 4, borderTopWidth: 1, borderTopColor: c.line }]}>
        <Bone c={c} w={24} h={24} r={12} />
        <Bone c={c} w={80} h={14} />
      </View>
    </View>
  );
}

/**
 * 홈(웹 /). 맨 위 묶음은 웹이 알려 준 모양(top)을 따른다(lib/shape.ts):
 * - posting: 'MLB 도전' 묶음(제목 줄, '포스팅 n명' 흰 알약, 팀 색 띠와 76 사진이 있는 카드: 이름 줄, D-day와 마감 시각, 거론 구단
 *   알약, 관련 기사 두 줄, '전체 기사 보기') 아래에 성적표. 포스팅 협상 마감 60일 뒤까지만 있다(api PostingFinder)
 * - report: 그 뒤 비시즌(포스팅 선수 없음). 성적표('시즌 성적표' 제목 줄, 한 줄 요약, 카드 한 장 안 선수 줄 목록)가 맨 위
 * - season: 시즌 중. '지금 어디서 뛰나' 층(제목, '내 선수 n명' 줄, 층 묶음마다 머리 줄과 선수 카드)과 '한국 선수 중 1위' 카드 넷
 * 웹 HomeSkeleton(Suspense 뼈대)은 시기를 모르고 posting 모양으로 고정이라, 저장값이 없거나 posting일 때 두 뼈대가 이어 보인다
 */
function HomeShape({ c, top }: { c: Colors; top: HomeTop }) {
  switch (top) {
    case "posting":
      return (
        <>
          <PostingBlock c={c} />
          <ReportBlock c={c} mt={28} />
        </>
      );
    case "report":
      return <ReportBlock c={c} mt={0} />;
    case "season":
      return <SeasonBlock c={c} />;
  }
}

/** 홈 맨 위 MLB 도전 묶음 */
function PostingBlock({ c }: { c: Colors }) {
  return (
    <>
      <SectionHead c={c} w={150} aside={120} />
      <View style={styles.inset}>
        <Bone c={c} w={76} h={24} r={12} mt={8} white />
      </View>
      <BandCard c={c} band={72} mt={8}>
        <View style={styles.challengeBody}>
          <View style={styles.challengeHead}>
            <View style={[styles.challengeAvatar, { backgroundColor: c.surface2, borderColor: c.surface }]} />
            <View style={styles.challengeName}>
              <Bone c={c} w={72} h={22} r={8} />
              <Bone c={c} w={150} h={13} mt={12} />
            </View>
          </View>
          {/* 좁은 화면(320dp)에서는 오른쪽 마감 시각 칸이 줄어든다(웹 gap-3) */}
          <View style={[styles.rowBetween, styles.alignEnd, { marginTop: 16, gap: 12 }]}>
            <View>
              <Bone c={c} w={72} h={12} mt={2} />
              <Bone c={c} w={104} h={40} r={8} mt={8} />
            </View>
            <View style={[styles.alignEnd, styles.shrink]}>
              <Bone c={c} w={132} h={16} />
              <Bone c={c} w={170} h={12} mt={8} />
            </View>
          </View>
          <View style={[styles.rowBetween, { height: 20, marginTop: 20 }]}>
            <Bone c={c} w={110} h={13} />
            <Bone c={c} w={80} h={12} />
          </View>
          <View style={styles.teamPills}>
            {[120, 128, 131].map((w, i) => (
              <Bone key={i} c={c} w={w} h={32} r={16} />
            ))}
          </View>
          <View style={[styles.rowBetween, styles.relatedHead, ruleAbove(c, false)]}>
            <Bone c={c} w={48} h={13} />
            <Bone c={c} w={170} h={12} />
          </View>
          <ArticleRow c={c} first />
          <ArticleRow c={c} first={false} />
          <View style={[styles.moreRow, ruleAbove(c, false)]}>
            <Bone c={c} w={96} h={13} />
          </View>
        </View>
      </BandCard>
    </>
  );
}

/** 비시즌 성적표 묶음. 맨 위에 올 때는 mt 0, MLB 도전 묶음 아래면 28 */
function ReportBlock({ c, mt }: { c: Colors; mt: number }) {
  return (
    <>
      <SectionHead c={c} w={142} aside={125} mt={mt} />
      <View style={[styles.rowBetween, styles.summaryLine]}>
        <Bone c={c} w={200} h={12} onPage />
        <Bone c={c} w={72} h={14} onPage />
      </View>
      <View style={[styles.card, styles.reportCard, { backgroundColor: c.surface }]}>
        <View style={{ height: 28, paddingTop: 8, justifyContent: "center" }}>
          <Bone c={c} w={256} h={12} />
        </View>
        <View>
          <ReportRow c={c} first lines={[160]} second open />
          <ReportRow c={c} first={false} lines={[112]} second />
          <ReportRow c={c} first={false} lines={[128, 96, 144]} />
          <ReportRow c={c} first={false} lines={[112, 80, 160]} />
          <ReportRow c={c} first={false} lines={[144]} second />
          <ReportRow c={c} first={false} lines={[96, 160]} second />
        </View>
      </View>
    </>
  );
}

/** 층 한 묶음의 선수 줄(웹 시즌 중 홈 층: 아이폰 시뮬레이터 실측 줄 높이 70.2, 줄 사이 선 포함). 사진 44, 이름·팀·마지막 경기 두 줄, 오른쪽 며칠째 */
function FloorRow({ c, first }: { c: Colors; first: boolean }) {
  return (
    <View style={[styles.floorRow, ruleAbove(c, first)]}>
      <Bone c={c} w={44} h={44} r={22} />
      <View style={styles.flex}>
        <Bone c={c} w={64} h={18} />
        <Bone c={c} w={190} h={14} mt={8} />
      </View>
      <Bone c={c} w={36} h={14} />
    </View>
  );
}

/** 시즌 중 홈 맨 위: 층 묶음 세 개(선수 줄 2·1·3, 묶음 사이 12)와 '한국 선수 중 1위' 카드 2×2(운영 11-19 시즌 중 장면을 375px에서 잰 값) */
function SeasonBlock({ c }: { c: Colors }) {
  return (
    <>
      <SectionHead c={c} w={126} aside={131} />
      <View style={styles.floorMine}>
        <Bone c={c} w={56} h={14} onPage />
      </View>
      {[2, 1, 3].map((rows, group) => (
        <View key={group} style={{ marginTop: group === 0 ? 8 : 12 }}>
          <View style={styles.floorHead}>
            <Bone c={c} w={group === 0 ? 76 : 48} h={14} onPage />
            <Bone c={c} w={18} h={14} onPage />
          </View>
          <View style={[styles.card, styles.floorCard, { backgroundColor: c.surface }]}>
            {Array.from({ length: rows }, (_, i) => (
              <FloorRow key={i} c={c} first={i === 0} />
            ))}
          </View>
        </View>
      ))}
      <SectionHead c={c} w={123} aside={53} mt={28} />
      {[0, 1].map((row) => (
        <View key={row} style={[styles.leaderRow, { marginTop: 10 }]}>
          {[0, 1].map((col) => (
            <View key={col} style={[styles.card, styles.leaderCard, { backgroundColor: c.surface }]}>
              <Bone c={c} w={36} h={14} />
              <Bone c={c} w={70} h={12} mt={6} />
              <Bone c={c} w={88} h={40} r={8} mt={14} />
              <Bone c={c} w={100} h={14} mt={12} />
            </View>
          ))}
        </View>
      ))}
    </>
  );
}

/**
 * 뉴스 탭(웹 /news): 제목, 선수 알약 줄('전체' + 사진 있는 알약), 검색·자주 나온 말 알약 줄, 날짜 이름표와 기사 줄 카드.
 * 두 알약 줄은 웹처럼 화면 오른쪽 끝까지 이어지다 잘린다(옆으로 미는 줄)
 */
function NewsShape({ c }: { c: Colors }) {
  return (
    <>
      <View style={styles.inset}>
        <Bone c={c} w={60} h={30} r={8} onPage />
      </View>
      <View style={[styles.pillRow, { marginTop: 20, gap: 8 }]}>
        <Bone c={c} w={56} h={40} r={20} white />
        {[104, 88, 88, 88].map((w, i) => (
          <View key={i} style={[styles.playerPill, { width: w, backgroundColor: c.surface }]}>
            <Bone c={c} w={24} h={24} r={12} />
          </View>
        ))}
      </View>
      <View style={[styles.pillRow, { marginTop: 20, gap: 6 }]}>
        {[64, 88, 68, 76, 98].map((w, i) => (
          <Bone key={i} c={c} w={w} h={36} r={18} white />
        ))}
      </View>
      <View style={[styles.textLine, styles.inset, { marginTop: 16 }]}>
        <Bone c={c} w={40} h={13} onPage />
      </View>
      <View style={[styles.card, styles.listCard, { marginTop: 6, backgroundColor: c.surface }]}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <ArticleRow key={i} c={c} first={i === 0} />
        ))}
      </View>
    </>
  );
}

/**
 * 기록 탭(웹 /records): 제목, 한 줄 설명, 웹이 알려 준 순서(order)의 묶음들. '올해 넘은 기록'(28 사진·이름·종목·넘은 기록·때가 한 줄씩인
 * 카드와 '더 보기')과 '내년에 넘을 기록'(44 사진·두 줄·오른쪽 남은 수가 있는 카드)이다. 비시즌은 넘은 기록이 먼저, 시즌 중에는
 * 다음에 넘을 기록이 먼저이고 넘은 기록이 아직 없으면(개막 직후) 그 묶음이 빠진다(lib/shape.ts). 웹 RecordsSkeleton은 두 묶음을
 * 같은 줄 모양으로 그린다
 */
function RecordsShape({ c, order }: { c: Colors; order: RecordBlock[] }) {
  return (
    <>
      <View style={styles.inset}>
        <Bone c={c} w={250} h={30} r={8} onPage />
      </View>
      <View style={[styles.textLine, styles.inset, { marginTop: 16 }]}>
        <Bone c={c} w={180} h={13} onPage />
      </View>
      {order.map((block, index) => {
        const mt = index === 0 ? 16 : 28;
        return block === "passed" ? <PassedBlock key={block} c={c} mt={mt} /> : <NextBlock key={block} c={c} mt={mt} />;
      })}
    </>
  );
}

/** 올해 넘은 기록 묶음: 제목 줄, 줄 56 여섯 칸 카드, '더 보기' */
function PassedBlock({ c, mt }: { c: Colors; mt: number }) {
  return (
    <>
      <SectionHead c={c} w={158} aside={26} mt={mt} />
      <View style={[styles.card, { marginTop: 10, backgroundColor: c.surface }]}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <View key={i} style={[styles.recordRow, ruleAbove(c, i === 0)]}>
            <Bone c={c} w={28} h={28} r={14} />
            <Bone c={c} w={48} h={16} />
            <Bone c={c} w={22} h={12} />
            <View style={styles.flex}>
              <Bone c={c} w="80%" h={12} />
            </View>
            <Bone c={c} w={31} h={12} />
          </View>
        ))}
      </View>
      <View style={styles.moreRow}>
        <Bone c={c} w={72} h={13} onPage />
      </View>
    </>
  );
}

/** 다음에 넘을 기록 묶음: 제목 줄, 줄 68 네 칸 카드 */
function NextBlock({ c, mt }: { c: Colors; mt: number }) {
  return (
    <>
      <SectionHead c={c} w={158} aside={34} mt={mt} />
      <View style={[styles.card, { marginTop: 10, backgroundColor: c.surface }]}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={[styles.nextRow, ruleAbove(c, i === 0)]}>
            <Bone c={c} w={44} h={44} r={22} />
            <View style={styles.flex}>
              <View style={[styles.row, styles.alignEnd, { gap: 6 }]}>
                <Bone c={c} w={50} h={16} />
                <Bone c={c} w={70} h={12} />
              </View>
              <Bone c={c} w={170} h={12} mt={10} />
            </View>
            <Bone c={c} w={56} h={22} r={8} />
          </View>
        ))}
      </View>
    </>
  );
}

/**
 * 내 선수(웹 /my): 제목 줄('내 선수' + 두 줄 설명, 오른쪽 '선수 고르기' 흰 알약)과 웹이 알려 준 내 선수 수(count)만큼의 선수 카드
 * (위 92 팀 색 무대, 이름·팀과 별 자리, 소식 알약, 큰 숫자와 숫자 셋 상자). 화면에 보이는 것보다 많이 그려 봐야 소용없어 세 장까지만 그린다.
 * 0명이면 웹은 카드 대신 열린 선수 고르기 목록(안내 한 줄과 선수 여섯 줄)과 '아직 내 선수가 없어요' 카드를 그린다.
 * 기간이 뜻 있는 때(시즌 중)는 머리 줄 아래 기간 알약(높이 40, 아래 16)이 더 있지만 앱은 시기를 몰라 그리지 않는다
 */
function MyShape({ c, count }: { c: Colors; count: number }) {
  return (
    <>
      {/* 웹 MyHeader처럼 제목 칸이 남는 폭을 쓰고(flex-1 min-w-0), 좁은 화면(320dp)에서는 설명 막대가 줄어든다 */}
      <View style={[styles.rowBetween, styles.alignEnd, styles.inset, { gap: 12 }]}>
        <View style={styles.flex}>
          <Bone c={c} w={72} h={30} r={8} onPage />
          <Bone c={c} w={190} h={13} mt={6} onPage />
          <Bone c={c} w={130} h={13} mt={7} onPage />
        </View>
        <Bone c={c} w={105} h={32} r={16} white />
      </View>
      {count === 0 ? <MyPicker c={c} /> : null}
      {Array.from({ length: Math.min(count, 3) }, (_, i) => (
        <BandCard key={i} c={c} band={92} mt={i === 0 ? 18 : 12}>
          <View style={styles.stageBody}>
            <View style={[styles.rowBetween, styles.alignTop]}>
              <View>
                <Bone c={c} w={64} h={22} r={8} mt={2} />
                <Bone c={c} w={130} h={13} mt={8} />
              </View>
              <Bone c={c} w={22} h={22} r={11} />
            </View>
            <Bone c={c} w={150} h={22} r={11} mt={8} />
            <View style={[styles.row, styles.alignEnd, { marginTop: 14, gap: 16 }]}>
              <View>
                <Bone c={c} w={90} h={12} />
                <Bone c={c} w={96} h={40} r={8} mt={10} />
              </View>
              <View style={[styles.statBox, { backgroundColor: c.surface2 }]} />
            </View>
          </View>
        </BandCard>
      ))}
    </>
  );
}

/** 내 선수 0명: 열린 선수 고르기 카드(높이 389.5: 안내 한 줄 30, 선수 줄 여섯 개 57.25. 아이폰 시뮬레이터 실측 — 좁은 휴대폰에서는 안내가 두 줄로 접히기도 한다)와 아래 안내 카드(158.1) */
function MyPicker({ c }: { c: Colors }) {
  return (
    <>
      <View style={[styles.card, styles.pickerCard, { backgroundColor: c.surface }]}>
        <View style={styles.pickerNote}>
          <Bone c={c} w="86%" h={12} />
        </View>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <View key={i} style={styles.pickerRow}>
            <Bone c={c} w={36} h={36} r={18} />
            <View>
              <Bone c={c} w={64} h={18} />
              <Bone c={c} w={120} h={13} mt={6} />
            </View>
          </View>
        ))}
      </View>
      <View style={[styles.card, styles.emptyCard, { backgroundColor: c.surface }]}>
        <Bone c={c} w={40} h={40} r={20} />
        <Bone c={c} w={150} h={22} r={8} mt={16} />
      </View>
    </>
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
      <BandCard c={c} band={69}>
        <View style={styles.heroBody}>
          <View style={[styles.avatar, { backgroundColor: c.surface2, borderColor: c.surface }]} />
          <Bone c={c} w={96} h={26} r={8} mt={12} />
          <Bone c={c} w={130} h={12} mt={12} />
          <Pills c={c} widths={[70, 110, 58, 64]} mt={18} />
          <Bone c={c} w={170} h={28} r={14} mt={12} />
        </View>
      </BandCard>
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

/**
 * 선수 탭(웹 /players, 이동 연표). 운영 휴대폰(375px) 화면에서 잰 자리·높이: 제목(30), 위 16에 흐린 한 줄(19: '2026 · 어디서 뛰었나'),
 * 위 12에 범례 한 줄(16), 위 12에 흰 카드. 카드 안은 '줄을 누르면 자세히 보여요'(위 10, 줄 16, 아래 2), 위 4에 달 눈금 줄(16),
 * 그 아래 선수 줄 여섯 개(높이 96, 줄 사이 선 1: 위아래 12, 사진 28과 이름·팀 줄, 위 6에 달 띠 칸 18(띠는 12), 위 4에 사실 줄 16).
 * 웹 뼈대(PageSkeleton의 PlayersSkeleton)는 이 화면과 자리가 조금 달라(알약 둘, 안내 줄, 줄마다 사실 줄 둘) 웹이 뜬 화면 쪽을 따랐다
 */
function PlayersShape({ c }: { c: Colors }) {
  return (
    <>
      <View style={styles.inset}>
        <Bone c={c} w={72} h={30} r={8} onPage />
      </View>
      <View style={[styles.inset, { marginTop: 16 }]}>
        <TextLine c={c} h={19} w={150} bh={14} />
      </View>
      <View style={[styles.row, styles.inset, { height: 16, marginTop: 12, gap: 12, alignItems: "center" }]}>
        {[45, 45, 34, 48].map((w, i) => (
          <Bone key={i} c={c} w={w} h={12} r={6} onPage />
        ))}
      </View>
      <View style={[styles.card, styles.playersCard, { marginTop: 12, backgroundColor: c.surface }]}>
        <View style={{ height: 16, marginTop: 10, marginBottom: 2, justifyContent: "center" }}>
          <Bone c={c} w={170} h={12} />
        </View>
        {/* 달 눈금: 3월~11월 아홉 칸. 웹은 달 위치(카드 폭 대비)에 글자를 놓는다 */}
        <View style={{ height: 16, marginTop: 4 }}>
          {MONTH_TICKS.map((x) => (
            <View key={x} style={{ position: "absolute", left: `${x}%`, top: 3 }}>
              <Bone c={c} w={10} h={10} />
            </View>
          ))}
        </View>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <View key={i} style={[styles.playersRow, ruleAbove(c, i === 0)]}>
            <View style={[styles.row, { alignItems: "center", gap: 8, height: 28 }]}>
              <Bone c={c} w={28} h={28} r={14} />
              <Bone c={c} w={38} h={22} />
              <Bone c={c} w={80} h={14} />
            </View>
            <TextLine c={c} h={18} w="100%" bh={12} mt={6} />
            <TextLine c={c} h={16} w={140} bh={12} mt={4} />
          </View>
        ))}
      </View>
    </>
  );
}

/** 그 밖의 화면(위에서 모양을 정하지 않은 경로): 페이지 제목, 한 줄 설명, 선수 카드 두 장 */
function ListShape({ c }: { c: Colors }) {
  return (
    <>
      <View style={styles.inset}>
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
  body: { paddingHorizontal: BODY_PAD_X, paddingTop: 16 },
  // 늦은 불러오기 안내 카드: 몸통과 같은 좌우 12·위 16, 안은 웹 StateNotice처럼 가운데 정렬
  slow: { marginHorizontal: BODY_PAD_X, marginTop: 16, paddingHorizontal: 20, paddingVertical: 20, alignItems: "center" },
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
  divider: { height: 1, marginVertical: 16 },
  // 아래는 홈·뉴스·기록·내 선수 모양. 숫자는 운영 휴대폰(375px) 화면에서 잰 웹 줄 높이·간격이다
  // 웹 px-1: 카드 밖 페이지 제목(h1)·설명·알약이 카드 가장자리보다 4 안쪽에서 시작한다
  inset: { paddingHorizontal: 4 },
  clip: { overflow: "hidden" },
  // 줄 안에서 남는 폭보다 넓으면 줄어드는 칸(React Native는 기본으로 줄어들지 않는다). 안의 막대는 Bone의 maxWidth로 따라 준다
  shrink: { flexShrink: 1 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  alignTop: { alignItems: "flex-start" },
  // 줄(row)이면 아래 선에, 칸(column)이면 오른쪽에 맞춘다
  alignEnd: { alignItems: "flex-end" },
  // 글 한 줄(웹 13px 글자의 줄 높이 20) 칸. 세로로 쌓는 칸 안에서 막대를 위아래 가운데에 둔다
  textLine: { height: 20, justifyContent: "center" },
  // 묶음 제목 줄: 제목(20px, 줄 26)과 오른쪽 작은 글이 아래 선에 맞는다
  sectionHead: {
    height: 26,
    paddingHorizontal: 4,
    paddingBottom: 2,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
  },
  // 홈 MLB 도전 카드: 팀 색 띠(72) 위로 76 사진이 반쯤 올라오고, 이름 줄은 사진 오른쪽 아래
  challengeBody: { paddingHorizontal: 16, paddingBottom: 16 },
  challengeHead: { flexDirection: "row", marginTop: -36 },
  challengeAvatar: { width: 76, height: 76, borderRadius: 38, borderWidth: 4 },
  challengeName: { marginLeft: 12, marginTop: 48 },
  // 거론 구단 알약(높이 32): 휴대폰에서 두 줄로 접힌다
  teamPills: { flexDirection: "row", flexWrap: "wrap", columnGap: 6, rowGap: 12, marginTop: 8 },
  // '관련 기사' 줄: 위 선 다음 13
  relatedHead: { height: 33, paddingTop: 13, marginTop: 16 },
  // 기사 줄: 위아래 12, 사진 88×66(모서리 12)
  articleRow: { flexDirection: "row", gap: 12, paddingVertical: 12 },
  // '전체 기사 보기'·'더 보기' 줄
  moreRow: { height: 44, alignItems: "center", justifyContent: "center" },
  // 시즌 중 홈: 제목 아래 '내 선수 n명' 줄(높이 20, 위 6), 층 묶음 머리 줄(20, 선수 카드는 왼쪽 24 들여 아래 6), 선수 카드(줄 사이 선 포함),
  // '한국 선수 중 1위' 카드(칸 둘, 높이 119.6, 사이 10)
  floorMine: { height: 20, marginTop: 6, paddingHorizontal: 4, alignItems: "flex-end", justifyContent: "center" },
  floorHead: { height: 20, marginBottom: 6, marginLeft: 24, paddingHorizontal: 2, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  floorCard: { marginLeft: 24, overflow: "hidden" },
  floorRow: { height: 70.2, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12 },
  leaderRow: { flexDirection: "row", gap: 10 },
  leaderCard: { flex: 1, height: 119.6, padding: 14 },
  // 내 선수 0명: 선수 고르기 카드(위 12, 안쪽 8, 안내 칸 30)와 안내 카드(위 16, 높이 158.1)
  pickerCard: { marginTop: 12, padding: 8 },
  pickerNote: { height: 30, paddingHorizontal: 8, paddingTop: 4, justifyContent: "center" },
  pickerRow: { height: 57.25, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 8 },
  emptyCard: { marginTop: 16, height: 158.1, alignItems: "center", justifyContent: "center" },
  // 성적표 한 줄 요약('2027 개막 D-…' + '내 선수 n명')
  summaryLine: { height: 24, marginTop: 8, paddingHorizontal: 4 },
  // 성적표 카드: 한 장 안 줄 목록(375px에서 성적표 섹션 1,110, 카드 1,040: 웹 PageSkeleton HomeSkeleton과 같다)
  reportCard: { marginTop: 12, paddingHorizontal: 16, paddingBottom: 4 },
  reportRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 12 },
  reportFold: { width: 84, alignSelf: "flex-start", alignItems: "flex-end" },
  reportSecond: { paddingBottom: 8, paddingLeft: 56 },
  panelBars: { height: 86, marginTop: 6, flexDirection: "row", alignItems: "flex-end" },
  panelBarCol: { flex: 1, alignItems: "center", gap: 6, paddingHorizontal: 9 },
  panelRow: { height: 22, marginTop: 8, flexDirection: "row", alignItems: "center", gap: 12 },
  // 옆으로 미는 알약 줄: 몸통 오른쪽 여백까지 넓혀 화면 끝에서 잘리게
  pillRow: { flexDirection: "row", marginRight: -BODY_PAD_X, overflow: "hidden" },
  // 선수 알약: 왼쪽에 24 사진 자리
  playerPill: { height: 40, borderRadius: 20, justifyContent: "center", paddingLeft: 8 },
  listCard: { paddingHorizontal: 16, paddingVertical: 4 },
  // 선수 탭 카드: 좌우 16, 아래 4(웹 px-4 pb-1). 선수 줄은 위아래 12(웹 py-3)
  playersCard: { paddingHorizontal: 16, paddingBottom: 4 },
  playersRow: { paddingVertical: 12 },
  // 기록 줄: 올해 넘은 기록 56, 내년에 넘을 기록 68
  recordRow: { height: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16 },
  nextRow: { height: 68, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16 },
  // 내 선수 카드: 위 92 무대, 몸통 위 12·좌우 16·아래 16, 오른쪽 숫자 셋 상자(높이 57, 모서리 12)
  stageBody: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16 },
  statBox: { flex: 1, height: 57, borderRadius: 12 },
});
