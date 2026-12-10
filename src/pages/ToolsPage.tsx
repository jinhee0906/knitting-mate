import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Ruler, Shuffle, Timer } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ComingSoon } from '../components/ComingSoon'
import { PageHeader } from '../components/PageHeader'
import { db } from '../db/db'
import { elapsedMs } from '../db/timer'
import { formatDuration } from '../lib/calc'
import { useNow } from '../lib/useNow'

export function ToolsPage() {
  const timer = useLiveQuery(async () => (await db.activeTimer.get('active')) ?? null, [])
  const now = useNow(Boolean(timer?.runningSince))
  const items = [
    { to: '/tools/gauge', icon: Ruler, title: '게이지 계산기', desc: '10cm 게이지로 필요한 코수와 단수 계산' },
    { to: '/tools/stitches', icon: Shuffle, title: '코수 계산기', desc: '늘림, 줄임 코수와 균등 배분 순서' },
    {
      to: '/tools/timer',
      icon: Timer,
      title: '뜨개질 타이머',
      desc: timer ? `${timer.runningSince ? '진행 중' : '일시정지'} · ${formatDuration(elapsedMs(timer, now))}` : '작업 시간 측정과 날짜별 기록',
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
        <ComingSoon phase="Phase 3" items={['실 소요량 계산 및 기록']} />
      </div>
    </div>
  )
}
