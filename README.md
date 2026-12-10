# Knitting Mate

개인용 뜨개질 관리 PWA. 단수 카운터, 계산 도구, 도안과 작업 기록, 재료 관리를 한곳에서.

- 배포 주소: https://jinhee0906.github.io/knitting-mate/
- 로그인과 서버 없이 기기 안(IndexedDB)에만 저장하고, 인터넷 없이도 동작합니다.

## 개발

```bash
npm install
npm run dev     # 개발 서버
npm test        # 단위 테스트 (Vitest + fake-indexeddb)
npm run build   # 정적 빌드 (dist/)
```

`main` 브랜치에 푸시하면 GitHub Actions가 테스트, 빌드 후 GitHub Pages에 배포합니다.

## 진행 상황

- [x] Phase 1: 레이아웃, 하단 탭, 카운터 생성/수정/삭제/복제, +1/-1, 목표 단수와 진행률, 자동 저장, 변경 이력과 복구, 초기화 확인
- [x] Phase 2: 반복 구간, 게이지/코수 계산기, 타이머
- [x] Phase 3: 도안 메모장, 작업 일지(사진), 실/바늘 관리, 카운터 연결
- [x] Phase 4: JSON 백업/복원(사진 포함), 저장 공간 관리, iPhone 실행 화면, 업데이트 안내, 오프라인 검증
