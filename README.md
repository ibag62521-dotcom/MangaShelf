# MangaShelf Android 0.2.0
Android 만화 관리 앱 — C안 대시보드. 서버·AI 없이 로컬 저장.

- 보관함, 미열람 회차, 이어서 읽기, 검색, 태그/상태, 작품 편집
- 링크 공유를 통한 작품 등록, 공식 사이트 탐색
- 공개 RSS/Atom 또는 작품 페이지의 회차 링크 자동 감지
- ComicWalker, Jump+, Magazine Pocket, Young Jump+, 이웃집 Young Jump 도메인별 필터 및 일반 링크 필터. 사이트별 실제 동작은 아직 검증되지 않았으며 구조 변경에 따라 실패할 수 있습니다.
- 작품별 CSS 링크 선택자, 자동/페이지/RSS/수동 확인 방식
- 앱 실행 중 및 백그라운드 확인, 알림, 인앱 읽기 진행 자동 감지, 회차 가져오기 및 명시적 읽음 표시
- JSON 백업/복원. PC 앱 및 기기간 자동 동기화는 후속 개발 범위입니다.
- 콘텐츠 다운로드 및 유료 콘텐츠 접근 제한 우회는 하지 않습니다.

## Build
JDK 17, Android SDK 35, Gradle 8.9.
`gradle --no-daemon testDebugUnitTest assembleDebug`
GitHub Actions에서 빌드 후 APK를 artifact로 받습니다.
앱의 자동 읽음 기록은 정확한 회차 URL에서 충분한 스크롤과 읽기 시간을 기준으로 추정하며, 페이지 넘김형 뷰어는 수동 기록이 필요할 수 있습니다. 실제 Android 기기 설치 검증은 별도 진행해야 합니다.
