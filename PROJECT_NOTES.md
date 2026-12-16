이 파일을 읽은 Claude는 작업이 끝날 때마다 이 파일을 업데이트할 것

# YoungBokC 프로젝트 노트

영복교회 결석보고서. 웹앱(구글 시트 + Apps Script)이 본체이고, 맥 · 윈도우 앱은 그 웹앱을 여는 전용 창이에요.
구조는 형제 앱 ShepherdLORD(성도 돌봄)와 같아요(그 저장소의 app/ · windows/ · scripts/ 를 가져와 이름 · 색 · 문구를 바꿈).

## 왜 앱인가
크롬에 구글 계정이 여러 개 로그인돼 있으면 Apps Script 웹앱이 "현재 파일을 열 수 없습니다"로 막혀요.
앱은 로그인 정보를 따로 보관(맥 WKWebsiteDataStore.default / 윈도우 %LOCALAPPDATA%\YoungBokC\WebView2)해서 이 문제가 없어요.

## 웹앱 (webapp/)
- 배포: 실행 = 나(교회 계정), 액세스 = 모든 사용자. 주소 https://script.google.com/macros/s/AKfycbyyVM-ZFsvX4DssMuSx5IoW2HH9MNY_GmuMQRxIxvwmjQzXbzIp5T61RdpHCLLtJQ4X/exec (짧은 주소 https://tinyurl.com/YB-Member)
- 시트 "기록" 탭 + 드라이브 "결석보고서 › 2026 › 1213 › 영아부 20261213.hwp". 부서 6개: 영아부 유치부 유초등부 청소년부 청년1부 청년2부.
- 직전 주일 기준(월~토 업로드도 지난 주일). 52주 막대, 연도별 기록, 지난 주 고르기, 미리보기(rhwp 뷰어, jsdelivr @rhwp/core 0.9.2), 관리자 모드(비밀번호, 6시간)에서 한글 · JPG · ZIP 다운로드.
- 관리자 비밀번호 암호화 값은 저장소 판에 비워 둠(공개 저장소).

## 확정 디자인 (2026-12-16, 시안 "YoungBokC 앱 시안")
- 아이콘 A "한 해의 막대": 초록 둥근 네모(#257C67→#1A6350) 안에 막대 7개(흰 · 주황 #F2C48D 하나 · 흐린 2개), 가운데 긴 흰 막대(이번 주) + 주황 점. 원본 `design/icon-mac.svg`(맥: 824 그림 + 그림자), `design/icon.svg`(윈도우).
- 색: 초록 #1F6F5C(다크 #6FC2A6), 바탕 #F2F4F1(다크 #161A18), 글자 #17231F(#EEF2EF), 보조 #4D5A55(#A6B2AC), 장밋빛 #8A3628 / #F8E5E0(다크 #F2BDB2 / #3A2622).
- 여는 중: 아이콘 + "영복교회 / 결석보고서"(명조) + 진행 막대. 끊김: "인터넷에 연결되어 있지 않아요" + 다시 시도.
- 앱 정보: 아이콘, YoungBokC, "영복교회 결석보고서 · 버전", 업데이트 확인, 진단 정보 보기, made by. Nevertheless_D.
- 웹앱 화면은 결석보고서 시안 B(현황판형) 그대로.

## 맥 앱 (app/)
- Swift/AppKit `app/shell/main.swift` + WKWebView, 일반 제목 막대(DragStrip 불필요). Dock 앱, 창 닫아도 Dock 에 남음, ⌘Q 종료.
- **다운로드(맥만 추가, 2026-12-16)**: WKDownload(macOS 11.3+) → '다운로드' 폴더에 저장(같은 이름이면 " 2"), 창 아래 "다운로드 폴더에 저장했어요 · Finder에서 보기" 띠 8초. smoke 에서 blob 다운로드 시험(download=ok).
- 업데이트: `releases/latest.json` → sha256 → 백업 → 교체 → RELAUNCHED=1 로 다시 열기. 시험용 주소 환경 변수 YBC_LATEST_URL.
- 기록 `~/Library/Application Support/YoungBokC/launcher.log`.

## 윈도우 앱 (windows/)
- C# WinForms + WebView2 (.NET Framework 4.8), 다운로드는 WebView2 기본(다운로드 폴더). 기록 `%LOCALAPPDATA%\YoungBokC\launcher.log`.

## 기록
- 2026-12-16 v1.0.0 처음 만듦(맥 · 윈도우). 공통 기능: 날짜 바뀌면 새로고침, 하나만 실행, 창 위치 기억, 진단 정보.
  빌드 서버 시험: 맥(macOS 26, arm64) build=ok smoke=ok — 실제 웹앱 열림(제목 "영복교회 결석보고서"), download=ok, launch · reopen · quit · after-force-quit · update-relaunch 모두 ok.
  윈도우 build=ok smoke=ok(실제 웹앱 열림). 화면 캡처로 여는 중 · 끊김 · 앱 정보가 확정 시안과 같은지 확인.
  내려받기: download/YoungBokC.zip(맥, 약 0.6MB), download/YoungBokC-Windows.zip(약 0.7MB).
- 2026-12-16 웹앱 Index.html: ⌫(⌘[) 뒤로 = 관리자 모드 → 제출 화면, 지난 주 → 이번 주 (글 칸 · 떠 있는 창에서는 안 함). 사용자가 Apps Script 에 다시 붙여 넣어야 반영.

## 할 일
- [ ] 실제 사용자 맥 · PC 에서 처음 실행(보호 창), 관리자 모드 다운로드(한글 · JPG · ZIP)가 앱 창에서도 되는지 확인
