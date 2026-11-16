import WebScreen from "@/components/WebScreen";

/** 기록 탭 첫 화면: 웹의 /records(한국인 메이저리거 역대 기록. 옛 '내 선수' 탭 자리) */
export default function RecordsTab() {
  return <WebScreen tab="records" path="/records" isRoot />;
}
