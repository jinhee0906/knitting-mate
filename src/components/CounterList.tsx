import { Check, GripVertical, MoreHorizontal } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getProgress } from '../db/counters'
import type { Counter, Folder } from '../db/types'
import { KnitIcon } from '../icons/knit'
import { formatRelative } from '../lib/format'
import { ProgressBar } from './ProgressBar'

export type ListMode = 'normal' | 'select' | 'reorder'

interface Props {
  counters: Counter[]
  mode: ListMode
  selected?: Set<string>
  onToggle?: (id: string) => void
  onMenu?: (c: Counter) => void
  onReorder?: (ids: string[]) => void
  /** 폴더 이름표를 보여 줄 때 (전체 목록) */
  folders?: Folder[]
  /** 완료 작품 보관함 카드 */
  archived?: boolean
}

export function CounterList({ counters, mode, selected, onToggle, onMenu, onReorder, folders, archived }: Props) {
  if (mode === 'reorder') return <ReorderList counters={counters} onReorder={onReorder!} />
  const folderOf = (id: string | null) => (id ? folders?.find((f) => f.id === id) : undefined)
  return (
    <ul className="space-y-3 pt-1">
      {counters.map((c) => {
        const p = getProgress(c.currentRow, c.targetRow)
        const folder = folderOf(c.folderId)
        const isSel = selected?.has(c.id) ?? false
        const body = (
          <>
            <span className="absolute inset-y-0 left-0 w-2" style={{ background: c.color }} aria-hidden />
            <div className="flex items-start justify-between gap-3 pr-10">
              <div className="min-w-0">
                <p className="truncate text-[17px] font-bold">{c.name}</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-sm text-sub">
                  <span className="shrink-0">{archived && c.completedAt ? `${formatRelative(c.completedAt)} 완료` : formatRelative(c.lastUsedAt)}</span>
                  {folder && (
                    <span className="inline-flex min-w-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold" style={{ background: `color-mix(in srgb, ${folder.color} 18%, var(--km-card))`, color: `color-mix(in srgb, ${folder.color} 55%, var(--km-text))` }}>
                      <KnitIcon name={folder.icon} size={13} accent={folder.color} />
                      <span className="truncate">{folder.name}</span>
                    </span>
                  )}
                </p>
              </div>
            </div>
            <div className="mt-2 flex items-end justify-between gap-3">
              <p className="font-num text-5xl font-extrabold leading-none tabular-nums">
                {c.currentRow}
                <span className="ml-1 text-base font-bold text-sub">단</span>
              </p>
              {p && (
                <p className={`text-sm font-semibold ${p.reached ? 'text-success' : 'text-sub'}`}>
                  {p.reached ? '목표 달성' : `${p.percent}%`} · 목표 {c.targetRow}단
                </p>
              )}
            </div>
            {p && <ProgressBar className="mt-3" percent={p.percent} color={c.color} reached={p.reached} />}
          </>
        )
        const cardCls = `relative block w-full overflow-hidden rounded-3xl border bg-card p-4 pl-6 text-left active:bg-surface ${isSel ? 'border-primary ring-2 ring-primary/40' : 'border-line'}`
        return (
          <li key={c.id} className="relative">
            {mode === 'select' ? (
              <button type="button" className={cardCls} aria-pressed={isSel} onClick={() => onToggle?.(c.id)}>
                {body}
              </button>
            ) : (
              <Link to={`/counter/${c.id}`} className={cardCls}>
                {body}
              </Link>
            )}
            {mode === 'select' ? (
              <span
                className={`pointer-events-none absolute top-3 right-3 flex h-7 w-7 items-center justify-center rounded-full border-2 ${isSel ? 'border-primary bg-primary text-white' : 'border-secondary bg-card'}`}
                aria-hidden
              >
                {isSel && <Check size={16} strokeWidth={3} />}
              </span>
            ) : (
              onMenu && (
                <button
                  type="button"
                  aria-label={`${c.name} 메뉴`}
                  onClick={() => onMenu(c)}
                  className="absolute top-2 right-2 flex h-11 w-11 items-center justify-center rounded-full text-sub active:bg-surface"
                >
                  <MoreHorizontal size={22} />
                </button>
              )
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** 손잡이를 끌어 순서를 바꾸는 목록. 터치(iPhone)와 마우스 모두 Pointer Events로 처리한다. */
function ReorderList({ counters, onReorder }: { counters: Counter[]; onReorder: (ids: string[]) => void }) {
  const [order, setOrder] = useState(() => counters.map((c) => c.id))
  type Rect = { id: string; top: number; height: number }
  const [drag, setDrag] = useState<{ id: string; dy: number; y: number; rects: Rect[] } | null>(null)
  const itemRefs = useRef(new Map<string, HTMLLIElement>())
  const byId = new Map(counters.map((c) => [c.id, c]))
  // 목록이 바뀌면(삭제 등) 순서에 반영
  const ids = order.filter((id) => byId.has(id)).concat(counters.map((c) => c.id).filter((id) => !order.includes(id)))

  const targetIndex = (d: { id: string; dy: number; rects: Rect[] }) => {
    const { id, dy } = d
    const from = d.rects.findIndex((r) => r.id === id)
    const me = d.rects[from]
    const center = me.top + me.height / 2 + dy
    let idx = 0
    for (const r of d.rects) if (r.id !== id && r.top + r.height / 2 < center) idx++
    return { from, to: idx, height: me.height }
  }

  const onDown = (id: string) => (e: React.PointerEvent) => {
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const rects = ids.map((i) => {
      const r = itemRefs.current.get(i)!.getBoundingClientRect()
      return { id: i, top: r.top, height: r.height }
    })
    setDrag({ id, dy: 0, y: e.clientY, rects })
  }
  const onMove = (e: React.PointerEvent) => {
    if (!drag) return
    setDrag({ ...drag, dy: e.clientY - drag.y })
  }
  const onUp = () => {
    if (!drag) return
    const { from, to } = targetIndex(drag)
    const next = [...ids]
    next.splice(from, 1)
    next.splice(to, 0, drag.id)
    setOrder(next)
    setDrag(null)
    if (from !== to) onReorder(next)
  }
  const move = (id: string, delta: number) => {
    const i = ids.indexOf(id)
    const j = i + delta
    if (j < 0 || j >= ids.length) return
    const next = [...ids]
    ;[next[i], next[j]] = [next[j], next[i]]
    setOrder(next)
    onReorder(next)
  }

  let shift: ((id: string) => number) | null = null
  if (drag) {
    const { from, to, height } = targetIndex(drag)
    const gap = 12
    shift = (id) => {
      const i = ids.indexOf(id)
      if (id === drag.id) return drag.dy
      if (from < to && i > from && i <= to) return -(height + gap)
      if (from > to && i >= to && i < from) return height + gap
      return 0
    }
  }

  return (
    <ul className="space-y-3 pt-1" data-testid="reorder-list">
      {ids.map((id, i) => {
        const c = byId.get(id)!
        const dy = shift ? shift(id) : 0
        const dragging = drag?.id === id
        return (
          <li
            key={id}
            ref={(el) => {
              if (el) itemRefs.current.set(id, el)
              else itemRefs.current.delete(id)
            }}
            className={`relative flex items-center gap-2 overflow-hidden rounded-3xl border border-line bg-card py-3 pr-2 pl-5 ${dragging ? 'z-10 shadow-lg' : ''}`}
            style={{ transform: `translateY(${dy}px)`, transition: dragging ? 'none' : 'transform 160ms ease' }}
          >
            <span className="absolute inset-y-0 left-0 w-2" style={{ background: c.color }} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{c.name}</p>
              <p className="text-sm text-sub tabular-nums">{c.currentRow}단</p>
            </div>
            <button type="button" aria-label={`${c.name} 위로`} disabled={i === 0} onClick={() => move(id, -1)} className="sr-only">
              위로
            </button>
            <button type="button" aria-label={`${c.name} 아래로`} disabled={i === ids.length - 1} onClick={() => move(id, 1)} className="sr-only">
              아래로
            </button>
            <span
              role="button"
              tabIndex={-1}
              aria-label={`${c.name} 끌어서 순서 바꾸기`}
              onPointerDown={onDown(id)}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              className="flex h-12 w-12 shrink-0 cursor-grab items-center justify-center rounded-2xl text-sub active:bg-surface"
              style={{ touchAction: 'none' }}
            >
              <GripVertical size={22} />
            </span>
          </li>
        )
      })}
    </ul>
  )
}
