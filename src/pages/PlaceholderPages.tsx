import { ComingSoon } from '../components/ComingSoon'
import { PageHeader } from '../components/PageHeader'

export function ToolsPage() {
  return (
    <div className="min-h-dvh pb-28">
      <PageHeader title="도구" showSettings />
      <div className="mx-auto max-w-xl px-4">
        <ComingSoon phase="다음 단계(Phase 2)" items={['게이지 계산기', '코수 계산기 (늘림, 줄임, 균등 배분)', '뜨개질 타이머']} />
        <div className="mt-3">
          <ComingSoon phase="Phase 3" items={['실 소요량 계산 및 기록']} />
        </div>
      </div>
    </div>
  )
}

export function JournalPage() {
  return (
    <div className="min-h-dvh pb-28">
      <PageHeader title="기록장" showSettings />
      <div className="mx-auto max-w-xl px-4 space-y-3">
        <ComingSoon phase="다음 단계(Phase 2)" items={['도안 메모장 (구간별 메모, 카운터 연결)']} />
        <ComingSoon phase="Phase 3" items={['작업 일지 (사진 첨부)', '날짜별 작업 기록', '카운터별 기록 조회']} />
      </div>
    </div>
  )
}

export function MaterialsPage() {
  return (
    <div className="min-h-dvh pb-28">
      <PageHeader title="재료" showSettings />
      <div className="mx-auto max-w-xl px-4">
        <ComingSoon phase="Phase 3" items={['실 관리 (브랜드, 소재, 중량, 사용량, 남은 양)', '바늘 관리 (대바늘, 줄바늘, 코바늘)', '재료별 메모']} />
      </div>
    </div>
  )
}
