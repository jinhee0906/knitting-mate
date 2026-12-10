import { useLiveQuery } from 'dexie-react-hooks'
import { Pause, Play, Square } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { db } from '../db/db'
import { elapsedMs, pauseTimer, resumeTimer, startTimer, stopTimer } from '../db/timer'
import { formatDuration } from '../lib/calc'
import { useNow } from '../lib/useNow'
import { ConfirmDialog } from './ConfirmDialog'

interface Props {
  /** 카운터 상세에서 쓰면 그 카운터에 연결된다. 도구 탭에서는 선택한 카운터(또는 없음). */
  counterId: string | null
  compact?: boolean
}

export function TimerCard({ counterId, compact }: Props) {
  const timer = useLiveQuery(async () => (await db.activeTimer.get('active')) ?? null, [])
  const otherCounter = useLiveQuery(
    async () => (timer && timer.counterId && timer.counterId !== counterId ? ((await db.counters.get(timer.counterId)) ?? null) : null),
    [timer?.counterId, counterId],
  )
  const running = Boolean(timer?.runningSince)
  const now = useNow(running)
  const [confirmStop, setConfirmStop] = useState(false)
  const [saved, setSaved] = useState('')

  if (timer === undefined) return null

  const belongsElsewhere = compact && timer && timer.counterId !== counterId
  if (belongsElsewhere) {
    return (
      <div className="rounded-2xl bg-surface px-4 py-3 text-sm leading-relaxed text-sub">
        다른 작업{otherCounter ? `(${otherCounter.name})` : ''}의 타이머가 진행 중이에요.{' '}
        <Link to="/tools/timer" className="font-semibold text-primary-strong underline">타이머로 이동</Link>
      </div>
    )
  }

  const ms = elapsedMs(timer, now)
  return (
    <div>
      <p className={`text-center font-num font-extrabold tabular-nums ${compact ? 'text-4xl' : 'text-6xl'} ${timer && !running ? 'text-sub' : ''}`} aria-live="off">
        {formatDuration(ms)}
      </p>
      <p className="mt-1 text-center text-sm font-semibold text-sub" role="status">
        {!timer ? (saved || '시작을 누르면 작업 시간을 재요') : running ? '진행 중' : '일시정지됨'}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        {!timer ? (
          <button
            type="button"
            onClick={async () => {
              setSaved('')
              await startTimer(counterId)
            }}
            className="col-span-2 flex h-14 items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-bold text-white"
          >
            <Play size={20} fill="currentColor" /> 시작
          </button>
        ) : (
          <>
            {running ? (
              <button type="button" onClick={() => pauseTimer()} className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-surface text-lg font-bold">
                <Pause size={20} fill="currentColor" /> 일시정지
              </button>
            ) : (
              <button type="button" onClick={() => resumeTimer()} className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-bold text-white">
                <Play size={20} fill="currentColor" /> 재시작
              </button>
            )}
            <button type="button" onClick={() => setConfirmStop(true)} className="flex h-14 items-center justify-center gap-2 rounded-2xl border-2 border-line bg-card text-lg font-bold">
              <Square size={18} fill="currentColor" /> 종료
            </button>
          </>
        )}
      </div>
      <ConfirmDialog
        open={confirmStop}
        title="타이머를 종료할까요?"
        message={<>지금까지 {formatDuration(ms)}가 작업 기록으로 저장돼요.</>}
        confirmLabel="종료하고 저장"
        onCancel={() => setConfirmStop(false)}
        onConfirm={async () => {
          setConfirmStop(false)
          const s = await stopTimer()
          setSaved(s ? `${formatDuration(s.duration)} 기록했어요` : '1초 미만이라 기록하지 않았어요')
        }}
      />
    </div>
  )
}
