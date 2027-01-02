// 위쪽 상태 막대(시계·배터리) 자리를 칠하는 띠. 밝은·어두운 화면을 바꿀 때 웹은 두 화면을 겹쳐 부드럽게 넘기는데(korleaguer-web fadeTheme),
// 이 띠는 앱이 칠해서 그대로 두면 혼자 한 번에 바뀐다. 옛 색 위에 새 색을 같은 시간·같은 곡선으로 올린다(#126).
import { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";

import { useReduceMotion } from "@/lib/a11y";

/** 웹 globals.css ::view-transition의 길이(300ms)·곡선(CSS ease-in-out)과 같다 */
const FADE_MS = 300;
const FADE_EASING = Easing.bezier(0.42, 0, 0.58, 1);

export default function StatusBarFill({ color, height }: { color: string; height: number }) {
  const reduceMotion = useReduceMotion();
  const [colors, setColors] = useState({ from: color, to: color });
  if (colors.to !== color) setColors({ from: colors.to, to: color });
  return (
    <View style={[styles.fill, { height, backgroundColor: reduceMotion ? color : colors.from }]}>
      {/* 색마다 새로 만들어 투명에서 시작한다(key). 같은 것을 다시 쓰면 새 색이 한 장 먼저 보였다가 사라질 수 있다 */}
      {!reduceMotion && colors.from !== colors.to && <FadeIn key={colors.to} color={colors.to} />}
    </View>
  );
}

function FadeIn({ color }: { color: string }) {
  const [opacity] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const fade = Animated.timing(opacity, { toValue: 1, duration: FADE_MS, easing: FADE_EASING, useNativeDriver: true });
    fade.start();
    return () => fade.stop();
  }, [opacity]);
  return <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity }]} />;
}

const styles = StyleSheet.create({
  fill: { position: "absolute", top: 0, left: 0, right: 0 },
});
