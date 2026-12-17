import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Ruler, Shuffle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { db } from '../db/db'
import { KnitIcon } from '../icons/knit'
import { formatDuration } from '../lib/calc'
import { useNow } from '../lib/useNow'

export function ToolsPage() {
  const live = useLiveQuery(async () => (await db.liveSession.get('live')) ?? null, [])
  const now = useNow(Boolean(live))
  const WorkTime = (p: { size?: number }) => <KnitIcon name="worktime" size={p.size} />
  const items = [
    { to: '/tools/gauge', icon: Ruler, title: '게이지 계산기', desc: '10cm 게이지로 필요한 코수와 단수 계산' },
    { to: '/tools/stitches', icon: Shuffle, title: '코수 계산기', desc: '늘림, 줄임 코수와 균등 배분 순서' },
    {
      to: '/tools/timer',
      icon: WorkTime,
      title: '작업 시간',
      desc: live ? `${live.counterName} 측정 중 · ${formatDuration(now - live.startedAt)}` : '카운터별 자동 기록, 날짜별·주간·월간 통계',
    },
  ]
  return (
    <div className="min-h-dvh pb-28">
      <PageHeader title="도구" showSettings />
      <div className="mx-auto max-w-xl space-y-3 px-4">
        {items.map(({ to, icon: Icon, title, desc }) => (
          <Link key={to} to={to} className="flex items-center gap-4 rounded-3xl border border-line bg-card p-5 active:bg-surface">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-surface text-primary-strong">
              <Icon size={24} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-bold">{title}</span>
              <span className="mt-0.5 block text-sm text-sub">{desc}</span>
            </span>
            <ChevronRight className="text-sub" size={20} />
          </Link>
        ))}
        <p className="px-1 text-sm text-sub">실 사용량과 남은 양은 재료 탭의 실 정보와 카운터 상세의 '사용 실'에서 기록해요.</p>
      </div>
    </div>
  )
}
