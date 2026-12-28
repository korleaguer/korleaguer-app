# 아래 탭 아이콘

- 원본: `src/*.svg` — [MingCute Icon](https://github.com/Richard9394/MingCute) 2.9.72(`mingcute_icon` npm 패키지의 `svg/`), Apache License 2.0(`LICENSE`).
- 탭마다 안 고른 모양(`*_line`)과 고른 모양(`*_fill`)을 쓴다: 홈 `home_4`, 선수 `group`, 뉴스 `news`, 영상 `play_circle`.
- 안 고른 모양(`*_line`)은 선 굵기를 원본 2에서 1.7로 깎아 만든다(실제 아이폰에서 조금 두꺼웠다, #38). 굵기는 `scripts/tab-icons.mjs`의 `LINE_WIDTH`로 바꾼다.
- PNG(1x·2x·3x)는 원본에서 만든다: `WEB_DIR=../web node scripts/tab-icons.mjs`. 원본을 바꾸면 다시 만든다.
