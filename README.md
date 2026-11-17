# korleaguer-app — KOR Leaguer 앱

KOR Leaguer 웹([korleaguer-web](https://github.com/korleaguer/korleaguer-web))을 iOS·안드로이드 앱으로 감싼 것이다.
토스처럼 **네이티브 껍데기 + 웹 화면** 구조다. 아래 탭·시작 화면·오프라인 안내는 앱이 직접 그리고, 탭 안 화면은 운영 중인 웹을 웹뷰로 띄운다.
그래서 웹을 고쳐 배포하면 앱 심사 없이 앱 화면도 바로 바뀐다.

- Expo SDK 58 (React Native 0.88), Expo Router 네이티브 탭 + 탭마다 네이티브 스택, react-native-webview 14
- 코드 하나로 iOS·안드로이드를 함께 만든다. `ios/`·`android/` 폴더는 빌드할 때 Expo가 만들어 주므로 저장소에 없다.

## 실행

```bash
npm install                 # 처음 한 번
npx expo start              # 개발 서버. 터미널의 QR 코드를 폰의 Expo Go 앱으로 찍으면 열린다
npx expo start --ios        # Mac의 iOS 시뮬레이터로 열기(Xcode 필요)
npx expo start --android    # 안드로이드 에뮬레이터로 열기(Android Studio 필요)
npx expo start --tunnel     # 폰이 Mac과 다른 와이파이일 때(회사 등)
```

## 내 아이폰에 설치하기 (무료 Apple ID, 케이블)

애플 개발자 등록(연 $99) 없이 내 아이폰에 진짜 앱(파란 바탕 혜성 공 아이콘)으로 설치하는 방법이다. 무료 계정으로 설치한 앱은 **7일 동안만 열린다**. 7일이 지나면 아래 4번만 다시 하면 된다(화면 내용은 운영 웹이라 다시 설치하지 않아도 늘 최신이다).

처음 한 번(사람이 직접):
1. 아이폰을 Mac에 케이블로 연결하고, 아이폰에 뜨는 "이 컴퓨터를 신뢰하겠습니까?"에 신뢰.
2. Xcode → Settings → Accounts → `+` → Apple ID로 로그인(무료 'Personal Team'이 생긴다).
3. 아이폰 설정 → 개인정보 보호 및 보안 → **개발자 모드** 켜기(재시동된다).

설치(Mac에서):

```bash
npx expo run:ios --device --configuration Release
```

4. 위 명령에서 연결된 아이폰을 고른다. 처음이면 서명 팀으로 Personal Team을 고른다. `--configuration Release`라서 앱 안에 코드가 다 들어가, Mac이 꺼져 있어도 앱이 혼자 열린다.
5. 처음 설치한 뒤 아이폰 설정 → 일반 → VPN 및 기기 관리 → 개발자 앱(Apple ID) → **신뢰**.

- `ios/` 폴더는 이 명령이 만들고 저장소에는 올리지 않는다(`.gitignore`). 설정은 `app.json`에서 바꾼다.
- 명령이 `package.json`의 `ios`·`android` 스크립트를 `expo run:*`으로 바꿔 놓을 수 있다. 커밋하지 말고 `git checkout package.json`으로 되돌린다.
- `pod install`이 "UTF-8 encoding"으로 실패하면 `export LANG=en_US.UTF-8`, "certificate verify failed"면 Homebrew OpenSSL 인증서 연결(`/opt/homebrew/etc/openssl@4/cert.pem`)을 확인한다.
- 아이폰 시뮬레이터에 같은 정식 빌드를 깔려면 `--device "iPhone 18 Pro"`처럼 시뮬레이터 이름을 준다.

## 로고·아이콘 그림

로고 원본은 `assets/brand/mark.svg`(웹 `src/lib/logo.ts`와 같은 모양)다. 앱 아이콘·안드로이드 아이콘·시작 화면·뼈대 머리글 로고는 이 원본에서 만든다. 글자 그리기와 그림 변환은 웹 저장소의 도구(sharp, next/og)를 빌려 쓰므로 웹 폴더 경로를 준다.

```bash
WEB_DIR=../web node scripts/brand-assets.mjs
```

- 시작 화면: iOS는 공유 썸네일과 같은 구성(300pt 폭, 밝은·어두운 그림 따로). 안드로이드 12 이상은 가운데 아이콘만 보여 주므로 로고 상자만 쓴다.
- 아이콘·시작 화면은 앱에 들어가는 그림이라 바꾸면 앱을 다시 빌드·설치해야 보인다.

## 검사

```bash
npm run lint        # expo lint
npm run typecheck   # tsc --noEmit
npm run doctor      # expo-doctor: SDK와 패키지 버전이 맞는지
npm run bundle      # iOS·안드로이드 JS 묶음을 dist/에 만들어 보기(Xcode 없이도 된다)
```

CI(`.github/workflows/ci.yml`)가 PR마다 위 네 가지를 돌린다. 앱 파일 빌드·스토어 제출은 아직 자동화하지 않았다.

## 환경변수

| 이름 | 기본값 | 설명 |
|---|---|---|
| `EXPO_PUBLIC_WEB_URL` | `https://pigeon.ddns.net` | 앱이 띄울 웹 주소. 로컬 웹을 띄우려면 `http://localhost:3000`(iOS 시뮬레이터) 또는 Mac의 내부망 주소(실제 폰). 번들을 만들 때 코드에 박히므로 바꾸면 개발 서버를 다시 켠다 |

예: `EXPO_PUBLIC_WEB_URL=http://localhost:3000 npx expo start --ios`

## 화면과 동작

| 탭 | 첫 화면(웹 주소) | 그 위에 쌓는 화면 |
|---|---|---|
| 홈 | `/` | 선수 페이지 등(`/home-sub`) |
| 선수 | `/players` | 선수 페이지 등(`/players-sub`) |
| 기록 | `/records` | 선수 페이지 등(`/records-sub`) |

- **화면 쌓기(토스처럼)**: 탭마다 네이티브 스택이 있다. 선수처럼 같은 사이트의 다른 화면 링크를 누르면 그 화면이 새 웹뷰로 오른쪽에서 밀려 들어온다. 왼쪽 끝에서 밀거나 웹 머리글의 '뒤로'를 누르면 닫히고, 아래 화면은 스크롤까지 그대로 다시 보인다. 같은 주소에서 `?`·`#` 뒤만 바뀌는 링크(내 선수 기간 바꾸기 등)는 쌓지 않고 그 화면 안에서 바뀐다.
- 화면 하나가 웹뷰 하나라서 탭을 오가도 각 탭에 쌓인 화면과 스크롤이 남는다. 쌓인 화면 하나에 메모리가 30~45MB쯤 든다(시뮬레이터 실측: 탭 3개 206MB, 한 탭에 선수 화면 3장을 더 쌓으면 255MB). 메모리가 모자라면 iOS가 아래에 깔린 화면을 내리고, 다시 보일 때 새로 불러온다.
- 새 화면은 웹을 처음부터 불러오므로 내용이 0.7~0.8초 뒤에 채워진다. 그동안 앱이 그 화면 모양의 회색 뼈대(토스 스켈레톤처럼)를 보여 준다: 웹 머리글과 같은 자리·크기의 머리글(하위 화면이면 '뒤로'도 눌린다) + 선수·기사·목록 모양의 회색 상자. 웹이 준비되면 0.16초 동안 걷힌다. 기기의 '동작 줄이기'가 켜져 있으면 회색 상자가 깜빡이지 않는다.
- 다른 탭이나 위에 쌓인 화면에 다녀오면 웹이 최신 데이터로 다시 그린다(그사이 '내 선수'를 바꿨을 수 있어서).
- 지금 탭을 다시 누르면: 쌓인 화면이 있으면 탭 첫 화면까지 닫고, 첫 화면이면 웹 첫 화면으로(이미 그러면 맨 위로) 간다.
- 앱을 1분 넘게 백그라운드에 뒀다가 다시 열면 보고 있던 화면을 최신으로 다시 그린다(스크롤 유지). 웹뷰와 웹은 스스로 새로 받지 않아서, 그대로 두면 다음 날에도 어제 기록이 보인다.
- 우리 웹이 아닌 링크(MLB 공식 페이지 등)는 앱 위에 뜨는 브라우저 창으로 연다. 전화·메일 링크는 기기 앱으로.
- 웹을 못 불러오면(인터넷 끊김, 서버 꺼짐) 앱이 그린 "다시 시도" 안내가 뜬다. 쌓인 화면이면 웹 머리글이 없으므로 '돌아가기'도 있다.
- 첫 화면의 글과 틀이 준비될 때까지(최대 4초) 시작 화면(로고 + 'KOR Leaguer' + 한 줄 소개, 카톡 공유 썸네일과 같은 구성)을 덮어 두어 하얀 깜빡임이 없다. 4초가 지나도 웹이 늦으면 회색 뼈대가 보인다. 사진·로고를 다 받을 때까지는 기다리지 않는다(이미지 서버가 느려도 화면은 바로 보인다).
- iOS: 당겨서 새로고침(화면마다), 왼쪽 끝에서 밀어 쌓인 화면 닫기(첫 화면에서는 웹 안 기록 뒤로), iOS 26의 유리 탭 막대. 안드로이드: 뒤로 버튼이 그 화면 웹 안 기록을 먼저 되돌리고, 없으면 쌓인 화면을 닫는다.
- 화면 확대(두 손가락)는 막지 않는다(글자를 키워도 안 보이면 확대해 볼 수 있게, WCAG 1.4.4). 두 번 탭 확대는 웹이 막는다.
- 다크 모드는 기기 설정을 따른다(웹도 같이 바뀐다).
- 큰 글씨: 기기 글자 크기(아이폰 설정 → 손쉬운 사용 → 디스플레이 및 텍스트 크기 → 더 큰 텍스트)를 따른다. 아이폰 웹뷰는 이 설정을 저절로 따르지 않고, 안드로이드 웹뷰는 글자에만 곱한다(그래서 `textZoom`을 100으로 묶는다). 앱이 배율(0.85~2배)을 웹에 알려 주고 웹이 글자·여백을 함께 그만큼 키운다. 앱이 직접 그리는 글(오류 안내·시작 화면)도 2배까지만 따른다. 앱이 켜져 있는 동안 바꿔도 바로 따라간다.
- 공유(토스처럼): 웹 머리글 오른쪽 공유 버튼 → 기기 공유 창. 받는 쪽에는 웹이 그린 미리보기 카드(선수 사진·기록, 기사 제목)가 붙는다.
- 손끝 진동(토스처럼): 아래 탭을 누르면 고르기 틱. 웹이 요청하면 내 선수 넣기(성공·꽉 차서 실패), 빼기·잡기(톡), 순서 한 칸 옮기기·사진·경기 막대 고르기(틱). 기기 설정에서 시스템 햅틱을 끄면 울리지 않는다. 시뮬레이터에는 진동이 없다.

## 웹과의 약속

앱이 웹에 알려 주는 것(웹 쪽 처리는 korleaguer-web `src/components/AppBridge.tsx`, `globals.css`의 `in-app:`):

- 문서를 그리기 전에 `<html data-app="ios|android">`를 붙이고 `window.KORLeaguerApp = { platform, version, features }`를 둔다. 글과 틀이 준비되고(DOMContentLoaded) 화면에 한 번 그려지면(그리기 차례 두 번, 늦어도 0.5초) 앱에 `{"type":"ready"}`를 보낸다(웹 수정 없이 앱 스크립트가 보낸다). 앱은 이때 시작 화면과 회색 뼈대를 걷는다. 웹은 이 표시로 위쪽 메뉴를 숨기고, 누름 번쩍임·길게 누르기 메뉴·글자 선택을 끈다.
- `<html>`의 CSS 변수 `--app-font-scale`: 기기 글자 크기 배율(0.85~2, 기본 1). 문서 시작 스크립트가 넣고, 앱이 켜져 있는 동안 설정이 바뀌면 다시 넣는다. 웹 `globals.css`가 앱 안 글자 크기에 쓴다.
- `features`는 이 앱이 할 수 있는 일이다. `"stack"`(화면을 네이티브로 쌓는다, 0.2.0~), `"haptic"`(손끝 진동, #14~), `"share"`(기기 공유 창, #18~), `"news-tab"`(아래 탭에 뉴스, #41~), `"records-tab"`(아래 탭 4번째가 '기록'이라 /my는 쌓인 화면, #46~). 0.1.x에는 없으므로 웹은 값이 없으면 옛 동작을 지킨다.
- 링크: 같은 사이트의 다른 화면으로 가는 `<a>`를 누르면 앱 스크립트가 React보다 먼저(window capture 단계) 받아 앱에 `{"type":"open","path"}`를 보내고, 앱이 새 화면을 쌓는다. 웹 수정은 필요 없다.
- 웹 → 앱 메시지 `{"type":"back"}`: 웹 머리글의 '뒤로'(korleaguer-web `AppBackButton`)가 `features`에 `stack`이 있을 때 보낸다. 앱은 이 화면을 닫는다.
- 웹 → 앱 메시지 `{"type":"haptic","style":"tap"|"select"|"success"|"error"}`: 웹(korleaguer-web `src/lib/app.ts`)이 `features`에 `haptic`이 있을 때 보낸다. 앱이 손끝 진동을 울린다(tap 가벼운 톡, select 고르기 틱, success·error 성공·실패). 모르는 style은 무시한다.
- 웹 → 앱 메시지 `{"type":"share","url","title"}`: 웹 머리글의 공유 버튼(korleaguer-web `ShareButton`)이 `features`에 `share`가 있을 때 보낸다. 앱은 우리 사이트 주소일 때만 기기 공유 창을 연다(링크 하나만 넘겨 카톡 등이 미리보기 카드를 붙이게).
- User-Agent 끝에 `KORLeaguerApp/<버전> (<ios|android>; <기능>…)`를 붙인다. 예: `KORLeaguerApp/0.2.0 (ios; stack; haptic; share)`.
- 이벤트: `window`에 `korleaguer:app` CustomEvent를 보낸다. `detail`은 `{ type: "focus" }`(탭이나 앱에 돌아옴) 또는 `{ type: "tab-root", path }`(지금 탭을 다시 누름).
- 이 약속은 `src/lib/site.ts` 한 곳에 있다. 바꾸면 웹도 함께 바꾼다.

## 구조

```
src/
├── app/                  화면(Expo Router). 파일 하나가 화면 하나
│   ├── _layout.tsx       아래 네이티브 탭 3개, 상태 막대, 시작 화면 붙잡기
│   ├── (home)/           홈 탭: _layout(스택), index(웹 /), home-sub(쌓는 화면)
│   ├── (players)/        선수 탭: _layout(스택), players(웹 /players), players-sub
│   └── (records)/        기록 탭: _layout(스택), records(웹 /records), records-sub
├── components/
│   ├── TabStack.tsx      탭 하나의 화면 쌓기(네이티브 스택, 머리글은 웹이 그림)
│   ├── WebScreen.tsx     화면 하나 = 웹뷰 하나(링크로 새 화면 쌓기, 뒤로, 새로고침, 오류 화면, 탭 이벤트)
│   ├── LoadingSkeleton.tsx 웹이 뜨기 전 회색 뼈대(머리글 + 선수·기사·목록 모양)
│   └── OfflineNotice.tsx 웹을 못 불러왔을 때 안내
└── lib/
    ├── site.ts           웹 주소, 웹과의 약속(표시·기능·메시지·이벤트·User-Agent)
    ├── haptics.ts        손끝 진동(tap·select·success·error)
    ├── tabs.ts           탭 3개와 각 탭의 첫 화면·쌓는 화면 경로
    ├── splash.ts         시작 화면 걷는 때
    └── theme.ts          웹과 같은 색(밝게·어둡게)
assets/images/            앱 아이콘(iOS·안드로이드 적응형), 시작 화면 그림(밝은·어두운), 뼈대 머리글 로고
assets/brand/mark.svg     로고 원본(혜성 공). 바꾸면 scripts/brand-assets.mjs로 위 그림을 다시 만든다
```

## 알려진 한계

- 안드로이드는 당겨서 새로고침이 없다(react-native-webview가 iOS만 지원). 탭을 다시 누르거나 다른 탭에 다녀오면 새 데이터가 보인다.
- 안드로이드 뒤로 버튼은 웹뷰가 알려 주는 '뒤로 갈 곳'을 믿는다. 웹 안 이동(새로고침 없는 화면 전환)에서 이 값이 늦게 바뀌면 한 번 더 눌러야 할 수 있다.
- 안드로이드는 에뮬레이터가 없어 화면 쌓기(밀려 들어오기, 뒤로 버튼으로 닫기, 탭 다시 누르면 첫 화면)를 아직 기기에서 확인하지 못했다.
- 쌓는 화면은 링크(`<a>`)를 누를 때만 생긴다. 웹 코드가 `router.push`로 옮기는 화면은 그 화면 안에서 바뀐다.
- 지금은 아이폰 전용(iPad 미지원), 세로 화면만.
- 스토어에 올리려면 애플 개발자 등록(연 $99)·구글 플레이 등록(1회 $25)이 필요하다. 웹을 감싸기만 한 앱은 애플 심사(4.2 최소 기능)에서 거절될 수 있어, 푸시 알림 같은 앱만의 기능을 붙인 뒤 올린다.
- 앱 아이콘의 글꼴은 Pretendard(SIL OFL)다.
