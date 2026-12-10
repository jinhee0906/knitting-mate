import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Copy, History, MoreHorizontal, Pencil, Repeat, RotateCcw, Sun, Timer, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ActionSheet } from '../components/ActionSheet'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { PageHeader } from '../components/PageHeader'
import { ProgressBar } from '../components/ProgressBar'
import { CounterRecords } from '../components/CounterRecords'
import { RepeatSection } from '../components/RepeatSection'
import { TimerCard } from '../components/TimerCard'
import { ACTION_LABEL, decrement, deleteCounter, duplicateCounter, getHistory, getProgress, increment, resetCounter, touchCounter } from '../db/counters'
import { db } from '../db/db'
import { useSettings } from '../db/settings'
import { formatDateTime } from '../lib/format'
import { formatDuration, localDate, repeatStatus } from '../lib/calc'
import { listRepeatRules } from '../db/repeats'
import { playSound, vibrate } from '../lib/sound'
import { useWakeLock, wakeLockSupported } from '../lib/useWakeLock'

export function CounterDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const counter = useLiveQuery(async () => (await db.counters.get(id)) ?? null, [id])
  const recent = useLiveQuery(async () => (await getHistory(id)).slice(0, 5), [id])
  const rules = useLiveQuery(() => listRepeatRules(id), [id])
  const sessions = useLiveQuery(() => db.workSessions.where('counterId').equals(id).toArray(), [id])
  const settings = useSettings()
  const wakeActive = useWakeLock(settings.keepScreenOn && Boolean(counter))

  const [anim, setAnim] = useState<{ key: number; dir: 'up' | 'down' }>({ key: 0, dir: 'up' })
  const [celebrate, setCelebrate] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirm, setConfirm] = useState<'reset' | 'delete' | null>(null)
  const touched = useRef(false)

  useEffect(() => {
    if (counter && !touched.current) {
      touched.current = true
      void touchCounter(counter.id)
    }
  }, [counter])

  if (counter === undefined) return <div className="min-h-dvh" />
  if (counter === null) {
    return (
      <div className="min-h-dvh">
        <PageHeader title="카운터를 찾을 수 없어요" back="/" />
        <p className="px-5 text-sub">삭제되었거나 없는 카운터예요.</p>
      </div>
    )
  }

  const progress = getProgress(counter.currentRow, counter.targetRow)
  const dueRules = (rules ?? []).filter((r) => {
    const st = repeatStatus(counter.currentRow, r.startRow, r.interval, r.totalRepeats, r.completedRepeats)
    return st.dueNow && st.dueRepeat != null && r.completedRepeats < st.dueRepeat
  })
  const today = localDate(Date.now())
  const todayMs = (sessions ?? []).filter((s) => s.date === today).reduce((a, s) => a + s.duration, 0)
  const totalMs = (sessions ?? []).reduce((a, s) => a + s.duration, 0)

  const onPlus = async () => {
    vibrate(8)
    const before = counter.currentRow
    const updated = await increment(counter.id)
    setAnim((a) => ({ key: a.key + 1, dir: 'up' }))
    const t = counter.targetRow
    if (t && updated && before < t && updated.currentRow >= t) {
      setCelebrate((c) => c + 1)
      if (settings.soundEnabled) playSound('goal')
    } else if (settings.soundEnabled) playSound('up')
  }
  const onMinus = async () => {
    if (counter.currentRow <= 0) return
    vibrate(8)
    await decrement(counter.id)
    setAnim((a) => ({ key: a.key + 1, dir: 'down' }))
    if (settings.soundEnabled) playSound('down')
  }

  return (
    <div className="min-h-dvh">
      <PageHeader
        title={counter.name}
        back="/"
        right={
          <button type="button" aria-label="카운터 메뉴" onClick={() => setMenuOpen(true)} className="flex h-11 w-11 items-center justify-center rounded-full text-sub active:bg-surface">
            <MoreHorizontal size={24} />
          </button>
        }
      />

      <section className="mx-auto flex max-w-xl flex-col px-5" style={{ minHeight: 'calc(100dvh - 56px - env(safe-area-inset-top))' }}>
        <div className="flex items-center gap-2 text-sm text-sub">
          <span className="h-3 w-3 rounded-full" style={{ background: counter.color }} aria-hidden />
          <span>시작 {counter.startRow}단</span>
          {settings.keepScreenOn && wakeActive && (
            <span className="ml-auto flex items-center gap-1"><Sun size={14} /> 화면 켜짐 유지 중</span>
          )}
        </div>

        <div className="flex flex-1 flex-col items-center justify-center py-2">
          <div
            key={celebrate}
            className={`flex w-full flex-col items-center rounded-[2rem] py-3 ${celebrate ? 'anim-glow' : ''}`}
          >
            <p
              key={anim.key}
              className={`font-num text-[7rem] leading-none font-extrabold tabular-nums ${anim.key ? (anim.dir === 'up' ? 'anim-up' : 'anim-down') : ''}`}
              aria-live="polite"
              aria-label={`현재 ${counter.currentRow}단`}
            >
              {counter.currentRow}
            </p>
            <p className="mt-1 text-lg font-semibold text-sub">
              {counter.targetRow ? `/ ${counter.targetRow}단` : '단'}
            </p>
          </div>

          {progress && (
            <div className="w-full">
              <ProgressBar percent={progress.percent} color={counter.color} reached={progress.reached} className="h-3" />
              <p className={`mt-2 text-center text-[15px] font-semibold ${progress.reached ? 'text-success' : 'text-sub'}`}>
                {progress.reached
                  ? progress.over > 0
                    ? `목표 달성! 목표보다 ${progress.over}단 더 떴어요`
                    : '목표 달성! 🎉'
                  : `${progress.percent}% · ${progress.remaining}단 남음`}
              </p>
            </div>
          )}
          {dueRules.length > 0 && (
            <a href="#repeat" onClick={(e) => { e.preventDefault(); document.getElementById('repeat')?.scrollIntoView({ behavior: 'smooth' }) }} className="mt-3 flex w-full items-center gap-2 rounded-2xl bg-primary/15 px-4 py-3 font-bold text-primary-strong" role="status">
              <Repeat size={18} className="shrink-0" />
              <span className="min-w-0 flex-1 truncate">이 단에서: {dueRules.map((r) => r.description).join(', ')}</span>
            </a>
          )}
        </div>

        <div className="space-y-3" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }}>
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <button
              type="button"
              onClick={onMinus}
              disabled={counter.currentRow <= 0}
              className="h-16 rounded-2xl border-2 border-line bg-card font-num text-2xl font-extrabold active:bg-surface disabled:opacity-40"
              aria-label="1단 빼기"
            >
              −1
            </button>
            <button
              type="button"
              onClick={() => setConfirm('reset')}
              className="flex h-16 items-center gap-1.5 rounded-2xl bg-surface px-5 font-semibold text-sub active:brightness-95"
            >
              <RotateCcw size={18} /> 초기화
            </button>
          </div>
          <button
            type="button"
            onClick={onPlus}
            className="flex h-[26dvh] max-h-56 min-h-32 w-full items-center justify-center rounded-[2rem] font-num text-6xl font-extrabold text-white active:brightness-90"
            style={{ background: counter.color }}
            aria-label="1단 더하기"
          >
            +1
          </button>
        </div>
      </section>

      <div className="mx-auto max-w-xl space-y-4 px-5 pt-4 pb-16">
        {settings.keepScreenOn && !wakeLockSupported && (
          <p className="rounded-2xl bg-surface px-4 py-3 text-sm leading-relaxed text-sub">
            이 기기에서는 화면 켜짐 유지를 지원하지 않아요. 뜨개질 중 화면이 꺼지지 않게 하려면 설정 앱 &gt; 디스플레이 및 밝기 &gt; 자동 잠금을 길게 바꿔 주세요.
          </p>
        )}

        {counter.memo && (
          <section className="rounded-3xl border border-line bg-card p-5">
            <h2 className="font-bold">메모</h2>
            <p className="mt-2 whitespace-pre-wrap leading-relaxed text-ink/90">{counter.memo}</p>
          </section>
        )}

        <div id="repeat" className="scroll-mt-20">
          <RepeatSection counterId={counter.id} currentRow={counter.currentRow} rules={rules ?? []} />
        </div>

        <section className="rounded-3xl border border-line bg-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-bold"><Timer size={18} /> 작업 타이머</h2>
            <span className="text-sm text-sub">오늘 {formatDuration(todayMs, false)} · 누적 {formatDuration(totalMs, false)}</span>
          </div>
          <div className="mt-4">
            <TimerCard counterId={counter.id} compact />
          </div>
        </section>

        <CounterRecords counterId={counter.id} />

        <section className="rounded-3xl border border-line bg-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-bold"><History size={18} /> 최근 변경 이력</h2>
          </div>
          {recent && recent.length > 0 ? (
            <ul className="mt-3 divide-y divide-line">
              {recent.map((h) => (
                <li key={h.id} className="flex items-center justify-between py-2.5 text-[15px]">
                  <span className="w-14 font-semibold">{ACTION_LABEL[h.actionType]}</span>
                  <span className="font-num font-bold tabular-nums">{h.previousRow} → {h.currentRow}</span>
                  <span className="text-sm text-sub tabular-nums">{formatDateTime(h.createdAt).slice(5)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sub">아직 변경 이력이 없어요.</p>
          )}
          <Link to={`/counter/${counter.id}/history`} className="mt-3 flex h-12 items-center justify-center gap-1 rounded-2xl bg-surface font-semibold">
            전체 이력 보기 · 복구 <ChevronRight size={18} />
          </Link>
        </section>
      </div>

      <ActionSheet
        open={menuOpen}
        title={counter.name}
        onClose={() => setMenuOpen(false)}
        actions={[
          { label: '수정', icon: <Pencil size={20} />, onSelect: () => navigate(`/counter/${counter.id}/edit`) },
          {
            label: '복제',
            icon: <Copy size={20} />,
            onSelect: async () => {
              const copy = await duplicateCounter(counter.id)
              navigate(`/counter/${copy.id}`)
            },
          },
          { label: '삭제', icon: <Trash2 size={20} />, danger: true, onSelect: () => setConfirm('delete') },
        ]}
      />
      <ConfirmDialog
        open={confirm === 'reset'}
        title="단수를 초기화할까요?"
        message={<>현재 {counter.currentRow}단이 시작 단수인 {counter.startRow}단으로 바뀌어요. 지금까지의 변경 이력은 그대로 남아서 나중에 복구할 수 있어요.</>}
        confirmLabel="초기화"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          setConfirm(null)
          await resetCounter(counter.id)
          setAnim((a) => ({ key: a.key + 1, dir: 'down' }))
          if (settings.soundEnabled) playSound('reset')
        }}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        title={`'${counter.name}' 카운터를 삭제할까요?`}
        message="카운터와 변경 이력, 반복 구간이 삭제되고 되돌릴 수 없어요. 연결된 도안, 작업 일지, 타이머 기록, 실과 바늘 정보는 남아요."
        confirmLabel="삭제"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          setConfirm(null)
          await deleteCounter(counter.id)
          navigate('/', { replace: true })
        }}
      />
    </div>
  )
}
