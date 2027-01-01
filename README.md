# MangaShelf Android 0.1.0
C안의 다크 대시보드형 만화 관리 앱. API 26 이상, Android 15 SDK(35) 대상으로 구성했습니다.

## 구현
- 보관 작품 / 미열람 회차 / 읽는 중 통계, 이어서 읽기, 업데이트
- 작품 추가·편집·삭제, 작품 URL, 태그·상태·검색, 읽은 회차 수동 기록
- Android 공유 메뉴의 HTTPS 링크로 작품 추가
- 공개 작품별 RSS/Atom 기반 회차 등록 및 중복 제거
- 앱 실행 중 5분 간격 및 JobScheduler 백그라운드 약 30분 간격 확인(시스템 스케줄링에 따라 지연 가능)
- 알림, 인앱 웹뷰에서 회차 읽음 자동 기록 시도(정확한 회차 URL에서 15초 이상, 200px 이상 스크롤, 하단 도달)
- 로컬 데이터 저장, JSON 백업/복원, 서버와 AI 불필요
- 만화 콘텐츠 다운로드나 접근제한 우회 기능 없음

## 빌드
Android Studio에서 이 폴더를 열고 JDK 17, Android SDK 35, Gradle 8.9를 사용합니다. Build > Build APK(s) 또는 `gradle assembleDebug`. 출력: app/build/outputs/apk/debug/app-debug.apk.
GitHub Actions에서도 빌드하도록 워크플로 소스가 포함되어 있습니다. 이 폴더의 내용을 별도 저장소에 올리고 Actions에서 Android debug build를 실행하면 됩니다. 저장소 생성 및 워크플로 실행은 아직 수행하지 않았습니다.

## 확인 및 제한
- JS 핵심 로직 단위 테스트(`node tests/core.test.js`)와 JavaScript 구문 확인 통과.
- 현재 환경의 Android SDK, Gradle, 실제 Chromium 바이너리가 없어 APK 빌드/설치, 화면 실행 테스트 및 Android 백그라운드 동작 검증은 수행하지 못했습니다.
- 사이트별 전용 어댑터 미구현. RSS/Atom 제공 여부에 따라 자동 확인이 제한됩니다. 카도코미 및 영점프 플러스는 연결 검증하지 않았습니다.
- 페이지 넘김형 뷰어 및 동적 페이지는 자동 읽음 감지가 실패할 수 있어 수동 기록을 사용합니다.
- 다른 기기와 자동 동기화 및 외부 브라우저 회차 자동 추적은 미구현입니다. 백업/복원으로 수동 이전할 수 있습니다.
- PC 확장 프로그램은 이번 Android 소스 패키지에 포함하지 않았습니다.
