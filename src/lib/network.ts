// 지금 회선 종류(와이파이·모바일 데이터)를 웹에 알리려고 읽는다(#112).
// 웹 영상 메뉴가 이 값으로 다음 영상을 미리 받는 양을 정한다: 와이파이 끝까지, 모바일 데이터 첫 조각만(korleaguer-web src/lib/network.ts).
// 아이폰 웹뷰는 회선 종류를 웹에 알려 주지 않아서, 앱이 알리지 않으면 와이파이에서도 첫 조각만 받는다.

import { NetworkStateType, useNetworkState } from "expo-network";
import type { AppNetwork } from "@/lib/site";

/** expo-network 회선 종류 → 웹에 알리는 값. 아직 모르면(처음 읽기 전, UNKNOWN) null이라 알리지 않는다 */
export function appNetworkOf(type: NetworkStateType | undefined): AppNetwork | null {
  switch (type) {
    case NetworkStateType.WIFI:
    case NetworkStateType.ETHERNET:
      return "wifi";
    case NetworkStateType.CELLULAR:
      return "cellular";
    case undefined:
    case NetworkStateType.UNKNOWN:
      return null;
    default:
      return "other";
  }
}

/** 지금 회선 종류. 바뀌면(와이파이 ↔ 모바일 데이터) 다시 그린다 */
export function useAppNetwork(): AppNetwork | null {
  return appNetworkOf(useNetworkState().type);
}
