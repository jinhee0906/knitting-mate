import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDownUp, Plus } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { Segmented } from '../components/ui'
import { db } from '../db/db'
import { NEEDLE_TYPES, sortNeedles } from '../db/records'
import type { NeedleType } from '../db/types'

export const amountText = (v: number | null, unit: string) => (v == null ? '-' : `${v}${unit}`)

function YarnList() {
  const yarns = useLiveQuery(() => db.yarns.orderBy('updatedAt').reverse().toArray(), [])
  const links = useLiveQuery(() => db.counterYarns.toArray(), [])
  return (
    <>
      {yarns && yarns.length === 0 && (
        <div className="mt-12 text-center">
          <p className="text-lg font-semibold">등록된 실이 없어요</p>
          <p className="mt-2 text-sub">가지고 있는 실과 남은 양을 기록해 보세요.</p>
        </div>
      )}
      <ul className="space-y-3">
        {yarns?.map((y) => {
          const n = links?.filter((l) => l.yarnId === y.id).length ?? 0
          return (
            <li key={y.id}>
              <Link to={`/yarn/${y.id}`} className="block rounded-3xl border border-line bg-card p-4 active:bg-surface" data-testid="yarn-card">
                <p className="truncate text-[17px] font-bold">{y.name || '이름 없는 실'}</p>
                <p className="mt-0.5 truncate text-sm text-sub">{[y.brand, y.color, y.material, y.weight != null ? `${y.weight}${y.unit}` : ''].filter(Boolean).join(' · ') || '상세 정보 없음'}</p>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
                  <div className="rounded-xl bg-surface py-2"><p className="text-sub">사용량</p><p className="font-num font-bold">{amountText(y.usedAmount, y.unit)}</p></div>
                  <div className="rounded-xl bg-surface py-2"><p className="text-sub">남은 양</p><p className="font-num font-bold">{amountText(y.remainingAmount, y.unit)}</p></div>
                  <div className="rounded-xl bg-surface py-2"><p className="text-sub">연결 작품</p><p className="font-num font-bold">{n}개</p></div>
                </div>
              </Link>
            </li>
          )
        })}
      </ul>
      <Link to="/yarn/new" className="fixed right-5 z-20 flex h-14 items-center gap-2 rounded-full bg-primary px-5 font-bold text-white" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 84px)' }}>
        <Plus size={22} /> 실 등록
      </Link>
    </>
  )
}

function NeedleList() {
  const [search, setSearch] = useSearchParams()
  const type = (search.get('type') as NeedleType | null) ?? 'all'
  const dir = search.get('sort') === 'desc' ? 'desc' : 'asc'
  const needles = useLiveQuery(() => db.needles.toArray(), [])
  const links = useLiveQuery(() => db.counterNeedles.toArray(), [])
  const list = sortNeedles(needles ?? [], type, dir)
  const setParam = (k: string, v: string | null) => {
    const next = new URLSearchParams(search)
    if (v) next.set(k, v)
    else next.delete(k)
    setSearch(next, { replace: true })
  }
  return (
    <>
      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-1" role="group" aria-label="종류별 보기">
          {(['all', ...NEEDLE_TYPES] as const).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={type === t}
              onClick={() => setParam('type', t === 'all' ? null : t)}
              className={`h-10 shrink-0 rounded-full px-4 text-sm font-semibold ${type === t ? 'bg-primary text-white' : 'bg-surface text-sub'}`}
            >
              {t === 'all' ? '전체' : t}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setParam('sort', dir === 'asc' ? 'desc' : null)} className="flex h-10 shrink-0 items-center gap-1 rounded-full bg-surface px-3 text-sm font-semibold" aria-label={`호수 ${dir === 'asc' ? '작은' : '큰'} 순`}>
          <ArrowDownUp size={15} /> {dir === 'asc' ? '호수 작은순' : '호수 큰순'}
        </button>
      </div>
      {needles && needles.length === 0 && (
        <div className="mt-12 text-center">
          <p className="text-lg font-semibold">등록된 바늘이 없어요</p>
          <p className="mt-2 text-sub">가지고 있는 바늘을 호수별로 정리해 보세요.</p>
        </div>
      )}
      {needles && needles.length > 0 && list.length === 0 && <p className="mt-8 text-center text-sub">이 종류의 바늘이 없어요</p>}
      <ul className="mt-3 space-y-2">
        {list.map((n) => {
          const c = links?.filter((l) => l.needleId === n.id).length ?? 0
          return (
            <li key={n.id}>
              <Link to={`/needle/${n.id}`} className="flex items-center gap-4 rounded-3xl border border-line bg-card p-4 active:bg-surface" data-testid="needle-card">
                <span className="w-20 shrink-0 text-center font-num text-2xl font-extrabold">{n.size != null ? n.size : '-'}<span className="text-sm text-sub">mm</span></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{n.type}{n.length ? ` · ${n.length}` : ''}</span>
                  <span className="block truncate text-sm text-sub">{[n.brand, `${n.quantity}개`, c ? `작품 ${c}개` : ''].filter(Boolean).join(' · ')}</span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
      <Link to="/needle/new" className="fixed right-5 z-20 flex h-14 items-center gap-2 rounded-full bg-primary px-5 font-bold text-white" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 84px)' }}>
        <Plus size={22} /> 바늘 등록
      </Link>
    </>
  )
}

export function MaterialsPage() {
  const [search, setSearch] = useSearchParams()
  const tab = search.get('tab') === 'needles' ? 'needles' : 'yarns'
  return (
    <div className="min-h-dvh pb-44">
      <PageHeader title="재료" showSettings />
      <div className="mx-auto max-w-xl px-4">
        <Segmented
          value={tab}
          options={[
            ['yarns', '실'],
            ['needles', '바늘'],
          ]}
          onChange={(v) => setSearch(v === 'needles' ? { tab: 'needles' } : {}, { replace: true })}
        />
        <div className="mt-4">{tab === 'yarns' ? <YarnList /> : <NeedleList />}</div>
      </div>
    </div>
  )
}
