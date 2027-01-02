// 밝은·어두운 화면 고르기(#126). 웹 머리글 단추(korleaguer-web ThemeButton)가 {type:"toggle-theme"}을 보내면 앱 전체를 반대쪽으로 바꾼다.
// RN Appearance로 앱 창의 밝기를 바꾸므로 아래 탭·상태 막대·뼈대(useColorScheme)와 모든 탭의 웹(prefers-color-scheme)이 함께 바뀐다.
// 고른 적이 없으면 기기 설정을 따른다. 기기 설정과 같은 쪽으로 되돌리면 고른 값을 지우고 다시 기기 설정을 따른다(웹 lib/theme.ts와 같은 규칙).
import { File, Paths } from "expo-file-system";
import { Appearance } from "react-native";

type Theme = "light" | "dark";

/** 기기 설정으로 되돌린 뒤 색이 바뀌기를 기다리는 시간. 넘겨도 그대로면 고른 뒤 기기 설정이 바뀐 것이다 */
const SETTLE_MS = 300;

// 문서 폴더(시스템이 지우지 않는 곳)의 작은 JSON 파일 하나(shape.ts와 같다)
const file = new File(Paths.document, "theme.json");

/** 앱이 켜질 때 한 번 동기로 읽는다(비동기면 기기 설정 색이 먼저 보였다 바뀐다). 없거나 깨졌으면 null */
function load(): Theme | null {
  try {
    if (!file.exists) return null;
    const theme: unknown = JSON.parse(file.textSync());
    return theme === "light" || theme === "dark" ? theme : null;
  } catch {
    return null;
  }
}

function save(theme: Theme | null): void {
  try {
    if (!file.exists) file.create({ intermediates: true });
    file.write(JSON.stringify(theme));
  } catch {
    // 저장하지 못하면 다음 실행 때 앞서 저장한 쪽으로 켜질 뿐이다
  }
}

let chosen = load();
let settling: ReturnType<typeof setTimeout> | undefined;

function choose(theme: Theme | null): void {
  chosen = theme;
  save(theme);
  Appearance.setColorScheme(theme ?? "auto");
}

/** 저장해 둔 값을 첫 화면을 그리기 전에 적용한다(_layout) */
export function applySavedTheme(): void {
  if (chosen !== null) Appearance.setColorScheme(chosen);
}

/** 지금 보이는 화면의 반대로 바꾼다 */
export function toggleTheme(): void {
  clearTimeout(settling);
  const next: Theme = Appearance.getColorScheme() === "dark" ? "light" : "dark";
  if (chosen === null) {
    choose(next);
    return;
  }
  // 고른 값이 있는 동안에는 기기 설정을 읽을 수 없다. 먼저 기기 설정으로 돌려 보고, 원하는 쪽이 아니면 고른 값으로 남긴다
  choose(null);
  settling = setTimeout(() => {
    if (Appearance.getColorScheme() !== next) choose(next);
  }, SETTLE_MS);
}
