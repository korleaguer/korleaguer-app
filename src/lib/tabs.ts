// 아래 탭 4개(홈·선수·뉴스·영상). 탭마다 네이티브 화면 쌓기(스택)가 하나씩 있고, 맨 아래에 탭 첫 화면, 그 위에 하위 화면을 쌓는다.
// 화면 파일은 src/app/(home|players|news|videos)/ 에 있다. 하위 화면 경로는 앱 안에서만 쓰는 이름이다(웹 주소가 아니다).

export type TabId = "home" | "players" | "news" | "videos";

export const TABS = {
  /** 홈: 웹의 / */
  home: { root: "/", sub: "/home-sub" },
  /** 선수: 웹의 /players */
  players: { root: "/players", sub: "/players-sub" },
  /** 뉴스: 웹의 /news(선수별로 거른 주소 /news?player=이정후도 이 탭 첫 화면이다) */
  news: { root: "/news", sub: "/news-sub" },
  /** 영상: 웹의 /videos(선수 하이라이트를 세로로 넘겨 본다, 사용자 2026-12-08 결정) */
  videos: { root: "/videos", sub: "/videos-sub" },
} as const satisfies Record<TabId, { root: string; sub: string }>;

/** 웹 경로(? 앞부분)가 어느 탭의 첫 화면인가. 아니면 null */
export function tabOfRoot(pathname: string): TabId | null {
  const found = (Object.keys(TABS) as TabId[]).find((id) => TABS[id].root === pathname);
  return found ?? null;
}
