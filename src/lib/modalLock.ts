// 지금 보이는 화면에 웹 안 창(화면을 덮는 모달: 경기 상세·거론 구단)이 떠 있나. 떠 있는 동안 아래 탭 누름을 막는다
// (Apple HIG Modality: 모달이 떠 있는 동안 다른 조작 막기. 막지 않으면 다른 탭으로 넘어가거나, 지금 탭을 다시 눌러 창 뒤 화면까지 닫혔다).
// 화면(WebScreen)마다 '보이는 중이고 창이 열림'이면 자기를 넣고, 가려지거나(다른 화면·다른 탭) 창이 닫히거나 화면이 닫히면 뺀다.
// 화면이 바뀔 때 새 화면의 '보임'과 옛 화면의 '가려짐'이 어느 차례로 와도 맞게, 값 하나 대신 넣은 화면 모음으로 센다.
import { useSyncExternalStore } from "react";

const lockedBy = new Set<symbol>();
const listeners = new Set<() => void>();

/** owner(화면마다 하나) 때문에 막을지 정한다. 막힘이 바뀌면(아무도 없음 ↔ 누군가) 듣는 쪽(아래 탭)을 다시 그린다 */
export function setModalLock(owner: symbol, locked: boolean): void {
  const before = lockedBy.size > 0;
  if (locked) lockedBy.add(owner);
  else lockedBy.delete(owner);
  if (before !== lockedBy.size > 0) listeners.forEach((listener) => listener());
}

/** 지금 막혀 있나. 탭 누름(tabPress)을 받는 쪽이 진동·웹 알림을 거를 때 쓴다 */
export function isModalLocked(): boolean {
  return lockedBy.size > 0;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 지금 막혀 있나(바뀌면 다시 그린다). 아래 탭(_layout)이 쓴다 */
export function useModalLocked(): boolean {
  return useSyncExternalStore(subscribe, isModalLocked);
}
