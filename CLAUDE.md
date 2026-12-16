# YoungBokC — Claude 작업 안내

먼저 `PROJECT_NOTES.md` 를 읽고, 작업이 끝날 때마다 그 파일을 업데이트할 것.
이 앱을 고칠 때는 road-mac-app 스킬을 먼저 읽고 따를 것.

- 사용자(Nevertheless_D)는 프로그래머가 아니에요. 한국어로, 쉬운 말로 설명하고 터미널을 쓰라고 하지 않아요.
- 이 저장소는 **맥 앱 + 윈도우 앱 + 구글 Apps Script 웹앱** 이에요. 앱은 웹앱을 여는 전용 창(엔진 없음)이에요.
- 디자인을 바꿀 때는 시안을 먼저 보여 주고 "확정" 뒤에 코드를 만들어요.
- 화면 · 업데이트 문구 · 가이드 이미지에 GitHub 이나 저장소 이름을 쓰지 않아요.
- 관리자 비밀번호 숫자와 그 암호화 값은 저장소에 쓰지 않아요(공개 저장소).
- 커밋 작성자: `Nevertheless_D <NeverthelessD@users.noreply.github.com>`.

## 앱 빌드 · 내려받기 (맥 · 윈도우)
1. 버전 올리기: 맥은 `app/VERSION`, 윈도우는 `windows/YoungBokC/YoungBokC.csproj` 의 `<Version>`·`<FileVersion>`.
2. main 에 푸시하면 `build-mac.yml`(맥 빌드 서버: build-mac.sh + smoke-mac.sh) · `build-windows.yml`(ci-windows.ps1) 이 빌드 → 시험 → zip 을 만들어 `ci-results` 브랜치의 `mac/`, `windows/` 에 올려요.
3. `git fetch origin +refs/heads/ci-results:refs/remotes/origin/ci-results` 후 `git archive origin/ci-results | tar -x -C <폴더>` 로 풀어 `status.txt`(build=ok, smoke=ok, 맥은 download=ok · launch · reopen · quit · after-force-quit · update-relaunch 모두 ok)와 `smoke/*.png` 를 확인.
4. `scripts/publish-download.sh <결과 폴더>` → `download/`, `releases/` 최신판만 → 커밋 · 푸시 → README 링크 둘 다 200 확인.
- 시험에서 `pkill -f` 금지 → `pgrep -x` / `pkill -x`.

## 웹앱 바꿀 때
`webapp/Code.gs`, `webapp/Index.html` 을 고친 뒤, 사용자에게 Apps Script 에 붙여 넣고 "새 버전"으로 배포하도록 안내해요. 앱은 다시 받을 필요 없어요.
사용자에게 줄 Code.gs 에는 관리자 비밀번호 암호화 값(DEFAULT_ADMIN_HASH)을 다시 넣어 줘야 해요(저장소 판은 비어 있음).
