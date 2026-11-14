# 아래 탭 아이콘

- 원본: `src/*.svg` — [Fluent UI System Icons](https://github.com/microsoft/fluentui-system-icons) 1.1.346(`@fluentui/svg-icons` npm 패키지의 `icons/`), MIT License(`LICENSE`).
- 탭마다 안 고른 모양(`*_regular`)과 고른 모양(`*_filled`)을 쓴다: 홈 `home_24`, 선수 `people_24`, 내 선수 `person_star_24`.
- 선 굵기 1.5(24px 기준). 처음 쓴 MingCute(2)가 실제 아이폰에서 두껍다는 의견으로 바꿨다(#34).
- PNG(1x·2x·3x)는 원본에서 만든다: `WEB_DIR=../web node scripts/tab-icons.mjs`. 원본을 바꾸면 다시 만든다.
