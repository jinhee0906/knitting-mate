import { useLiveQuery } from 'dexie-react-hooks'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CounterCollection } from '../components/CounterCollection'
import { FolderStrip } from '../components/FolderStrip'
import { PageHeader } from '../components/PageHeader'
import { db } from '../db/db'
import { useSettings } from '../db/settings'

export function CounterListPage() {
  // 진행 중인 카운터 전체 (폴더에 든 것도 포함). 완료 작품은 보관함에서 본다.
  const counters = useLiveQuery(() => db.counters.filter((c) => !c.completedAt).toArray(), [])
  const total = useLiveQuery(() => db.counters.count(), [])
  const settings = useSettings()
  const [now] = useState(() => Date.now())
  const needBackup = !settings.lastBackupAt || now - settings.lastBackupAt > 7 * 86_400_000

  return (
    <div className="min-h-dvh pb-28">
      <PageHeader title="카운터" showSettings />
      <div className="mx-auto max-w-xl px-4">
        {total !== undefined && total > 0 && <FolderStrip />}
        <CounterCollection
          counters={counters}
          scope="all"
          fab={<NewCounterButton to="/counter/new" />}
          empty={
            <div className="mt-16 flex flex-col items-center text-center">
              <p className="text-lg font-semibold">{total ? '진행 중인 카운터가 없어요' : '아직 카운터가 없어요'}</p>
              <p className="mt-2 text-sub">
                {total ? '완료한 작품은 완료 보관함에 있어요.' : '작품이나 구간(몸판, 소매 등)마다 카운터를 만들어 단수를 세어 보세요.'}
              </p>
              <Link to="/counter/new" className="mt-6 flex h-14 items-center gap-2 rounded-2xl bg-primary px-6 text-lg font-bold text-white">
                <Plus size={22} /> {total ? '새 카운터 만들기' : '첫 카운터 만들기'}
              </Link>
            </div>
          }
        />
        {counters && counters.length > 0 && needBackup && (
          <Link to="/settings" className="mt-4 block rounded-2xl bg-surface px-4 py-3 text-sm text-sub" data-testid="backup-reminder">
            {settings.lastBackupAt ? '마지막 백업이 일주일 넘게 지났어요.' : '아직 백업한 적이 없어요.'} <b className="text-primary-strong">설정에서 백업하기 →</b>
          </Link>
        )}
      </div>
    </div>
  )
}

export function NewCounterButton({ to, bottom = 84 }: { to: string; bottom?: number }) {
  return (
    <Link
      to={to}
      aria-label="새 카운터"
      className="fixed right-5 z-20 flex h-14 items-center gap-2 rounded-full bg-primary px-5 font-bold text-white"
      style={{ bottom: `calc(env(safe-area-inset-bottom) + ${bottom}px)` }}
    >
      <Plus size={22} /> 새 카운터
    </Link>
  )
}
