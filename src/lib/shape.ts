// 웹 첫 화면의 모양(로딩 뼈대가 따라 그리는 값)과 그 저장. 웹은 앱 웹뷰 안에서 첫 화면을 그리면 모양을 {type:"shape"}로 알리고
// (korleaguer-web src/components/AppShape.tsx), 앱은 받은 값을 기기에 저장해 다음 실행 때 그 모양으로 뼈대를 그린다(#54).
// 저장값이 없으면(처음 켠 앱·알리지 않는 옛 웹) 기본값 = 2026-27 비시즌(포스팅 중)에 선수를 고른 화면이다.
import { useSyncExternalStore } from "react";
import { File, Paths } from "expo-file-system";

/** 홈 맨 위 묶음: MLB 도전 카드(포스팅 중) / 비시즌 성적표(포스팅 선수 없음) / 시즌 중 층 */
export const HOME_TOPS = ["posting", "report", "season"] as const;
export type HomeTop = (typeof HOME_TOPS)[number];

/** 기록 탭 묶음: 올해 넘은 기록 / 다음에 넘을 기록. 순서가 화면 순서이고, 웹이 그리지 않은 묶음은 없다 */
export const RECORD_BLOCKS = ["passed", "next"] as const;
export type RecordBlock = (typeof RECORD_BLOCKS)[number];

export interface SkeletonShape {
  home: HomeTop;
  records: RecordBlock[];
  /** 내 선수 수. 0이면 /my가 선수 고르기 목록으로 열린다 */
  my: number;
}

/** 저장값이 없을 때의 모양(지금까지 그리던 비시즌 화면). 내 선수 카드는 세 장 */
export const DEFAULT_SHAPE: SkeletonShape = { home: "posting", records: ["passed", "next"], my: 3 };

/** 웹이 한 화면 몫만 보내므로 모든 값이 선택이다 */
export type ShapePatch = Partial<SkeletonShape>;

/** 내 선수 수 상한(웹 선택 한도보다 넉넉하게). 뼈대는 이 중 몇 장만 그린다 */
const MAX_MY = 99;

/** 모르는 모양이면 그 값만 버린다. 쓸 값이 하나도 없으면 null */
export function parseShapePatch(value: unknown): ShapePatch | null {
  if (typeof value !== "object" || value === null) return null;
  const { home, records, my } = value as { home?: unknown; records?: unknown; my?: unknown };
  const patch: ShapePatch = {};
  if (typeof home === "string" && (HOME_TOPS as readonly string[]).includes(home)) patch.home = home as HomeTop;
  if (
    Array.isArray(records) &&
    records.length <= RECORD_BLOCKS.length &&
    records.every((r) => (RECORD_BLOCKS as readonly unknown[]).includes(r)) &&
    new Set(records).size === records.length
  ) {
    patch.records = records as RecordBlock[];
  }
  if (typeof my === "number" && Number.isInteger(my) && my >= 0) patch.my = Math.min(my, MAX_MY);
  return Object.keys(patch).length > 0 ? patch : null;
}

function same(a: SkeletonShape, b: SkeletonShape): boolean {
  return a.home === b.home && a.my === b.my && a.records.join() === b.records.join();
}

// 문서 폴더(시스템이 지우지 않는 곳)의 작은 JSON 파일 하나
const file = new File(Paths.document, "skeleton-shape.json");

/** 앱이 켜질 때 한 번 동기로 읽는다(비동기면 뼈대가 기본 모양으로 먼저 그려졌다 바뀐다). 없거나 깨졌으면 기본값 */
function load(): SkeletonShape {
  try {
    if (!file.exists) return DEFAULT_SHAPE;
    return { ...DEFAULT_SHAPE, ...parseShapePatch(JSON.parse(file.textSync())) };
  } catch {
    return DEFAULT_SHAPE;
  }
}

function save(shape: SkeletonShape): void {
  try {
    if (!file.exists) file.create({ intermediates: true });
    file.write(JSON.stringify(shape));
  } catch {
    // 저장하지 못해도 다음 실행 뼈대가 기본 모양일 뿐이다
  }
}

let current = load();
const listeners = new Set<() => void>();

/** 웹이 알려 준 모양을 합쳐 저장한다. 같은 값이면 쓰지 않는다 */
export function updateShape(patch: ShapePatch): void {
  const next = { ...current, ...patch };
  if (same(next, current)) return;
  current = next;
  save(next);
  listeners.forEach((listener) => listener());
}

/** 로딩 뼈대가 그릴 모양(웹이 마지막으로 알려 준 값) */
export function useSkeletonShape(): SkeletonShape {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}
