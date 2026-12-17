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
- [x] 기능 확장 1: 카운터 화면 진입 시 자동 작업 시간 측정과 통계(오늘·주간·월간·평균·작품별), 기록 수정·삭제
- [x] 기능 확장 2: 폴더(이름·색상·아이콘), 개별·일괄 이동, 완료 작품 보관함과 복구, 최근 사용순·직접 정렬
- [x] 기능 확장 3: 뜨개질 커스텀 SVG 아이콘 세트 (`src/icons/knit.tsx`, 설정 > 뜨개질 아이콘 시안)
- [x] 기능 확장 4: PDF 도안 보관함, 여러 카운터 연결, 앱 내 PDF 뷰어(PDF.js), 카운터별 마지막 페이지, 오프라인 열람, 원본 내보내기·가져오기

## 데이터 구조 (IndexedDB, Dexie 스키마 v2)

- `counters`: `folderId`, `completedAt`, `sortOrder` 추가 (기존 카운터는 폴더 없음·진행 중으로 유지)
- `folders`: 폴더 (단일 단계)
- `workSessions`: `counterName`, `auto`, `edited`, `createdAt`, `updatedAt` 추가 / `liveSession`: 진행 중 자동 측정 1건
- `patterns`: `kind: 'pdf'`, `description`, `pdf { fileName, fileSize, pageCount }` 추가
- `pdfFiles`(원본), `pdfThumbs`(첫 페이지 미리보기): JSON 백업에서 제외, 설정 > PDF 도안 원본에서 따로 내보내기
- `counterPatterns`: PDF 도안 ↔ 카운터 연결 / `pdfPositions`: 카운터별 마지막 열람 페이지
- v1 → v2 업그레이드 직전에 기존 데이터를 `knitting-mate-upgrade-backup` DB에 백업 파일 형식으로 보관 (설정에서 파일로 저장 가능)
