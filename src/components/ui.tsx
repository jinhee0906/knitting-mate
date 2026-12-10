import { useLiveQuery } from 'dexie-react-hooks'
import { AlertCircle, Check, Loader2, Search, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { db } from '../db/db'
import { ERROR_EVENT } from '../lib/errors'
import type { SaveState } from '../lib/useAutoSave'

export const inputCls = 'h-13 w-full rounded-2xl border border-line bg-card px-4 text-[17px] outline-none focus:border-primary'

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="text-[15px] font-semibold">{label}</span>
      <div className="mt-1.5">{children}</div>
      {hint && <span className="mt-1 block text-sm text-sub">{hint}</span>}
    </label>
  )
}

/** 내용에 맞춰 높이가 늘어나는 입력칸 */
export function AutoTextarea({ minRows = 3, className = '', ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { minRows?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [props.value])
  return (
    <textarea
      ref={ref}
      rows={minRows}
      className={`w-full resize-none rounded-2xl border border-line bg-card px-4 py-3 text-[17px] leading-relaxed outline-none focus:border-primary ${className}`}
      {...props}
    />
  )
}

export function SaveStatus({ state, savedAt }: { state: SaveState; savedAt: number | null }) {
  const time = savedAt ? new Date(savedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : ''
  if (state === 'idle') return <span className="text-sm text-sub">자동 저장</span>
  if (state === 'pending' || state === 'saving')
    return (
      <span className="flex items-center gap-1 text-sm text-sub" role="status">
        <Loader2 size={14} className="animate-spin" /> 저장 중
      </span>
    )
  if (state === 'error')
    return (
      <span className="flex items-center gap-1 text-sm font-semibold text-danger" role="status">
        <AlertCircle size={14} /> 저장 실패
      </span>
    )
  return (
    <span className="flex items-center gap-1 text-sm text-success" role="status">
      <Check size={14} strokeWidth={3} /> 저장됨 {time}
    </span>
  )
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="grid rounded-2xl bg-surface p-1" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }} role="tablist">
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={value === v}
          onClick={() => onChange(v)}
          className={`h-11 rounded-xl font-semibold ${value === v ? 'bg-card text-ink' : 'text-sub'}`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

export function CounterSelect({ value, onChange, label = '관련 카운터', emptyLabel = '연결 없음' }: { value: string | null; onChange: (v: string | null) => void; label?: string; emptyLabel?: string }) {
  const counters = useLiveQuery(() => db.counters.orderBy('lastUsedAt').reverse().toArray(), [])
  return (
    <Field label={label}>
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} className={`${inputCls} font-semibold`}>
        <option value="">{emptyLabel}</option>
        {counters?.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
        {value && counters && !counters.some((c) => c.id === value) && <option value={value}>삭제된 카운터</option>}
      </select>
    </Field>
  )
}

export function CounterChip({ counterId }: { counterId: string | null }) {
  const c = useLiveQuery(async () => (counterId ? ((await db.counters.get(counterId)) ?? null) : null), [counterId])
  if (!c) return null
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold">
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: c.color }} />
      <span className="truncate">{c.name}</span>
    </span>
  )
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="flex h-12 items-center gap-2 rounded-2xl border border-line bg-card px-4 focus-within:border-primary">
      <Search size={18} className="shrink-0 text-sub" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="h-full min-w-0 flex-1 bg-transparent outline-none" />
      {value && (
        <button type="button" aria-label="검색어 지우기" onClick={() => onChange('')} className="text-sub">
          <X size={18} />
        </button>
      )}
    </div>
  )
}

export interface PickItem {
  id: string
  title: string
  subtitle?: string
}

/** 목록에서 하나를 골라 연결하는 시트 */
export function PickerSheet({ open, title, items, emptyText, onPick, onClose, footer }: { open: boolean; title: string; items: PickItem[]; emptyText: string; onPick: (id: string) => void; onClose: () => void; footer?: React.ReactNode }) {
  const [q, setQ] = useState('')
  const filtered = useMemo(() => items.filter((i) => `${i.title} ${i.subtitle ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())), [items, q])
  useEffect(() => {
    if (!open) setQ('')
  }, [open])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/30" onClick={onClose}>
      <div className="flex max-h-[85dvh] w-full max-w-xl flex-col rounded-t-3xl border-t border-line bg-card p-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="flex items-center justify-between px-1 pb-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <button type="button" aria-label="닫기" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full active:bg-surface">
            <X size={22} />
          </button>
        </div>
        {items.length > 6 && (
          <div className="pb-3">
            <SearchBox value={q} onChange={setQ} placeholder="검색" />
          </div>
        )}
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {filtered.length === 0 && <li className="px-2 py-6 text-center text-sub">{items.length === 0 ? emptyText : '검색 결과가 없어요'}</li>}
          {filtered.map((i) => (
            <li key={i.id}>
              <button type="button" onClick={() => onPick(i.id)} className="w-full rounded-2xl px-3 py-3 text-left active:bg-surface">
                <span className="block font-semibold">{i.title}</span>
                {i.subtitle && <span className="block text-sm text-sub">{i.subtitle}</span>}
              </button>
            </li>
          ))}
        </ul>
        {footer && <div className="pt-3">{footer}</div>}
      </div>
    </div>
  )
}

/** 저장 오류 안내 */
export function Toaster() {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    const on = (e: Event) => {
      setMsg((e as CustomEvent<string>).detail)
      clearTimeout(t)
      t = setTimeout(() => setMsg(null), 6000)
    }
    window.addEventListener(ERROR_EVENT, on)
    return () => window.removeEventListener(ERROR_EVENT, on)
  }, [])
  if (!msg) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center px-4 pt-safe">
      <div role="alert" className="pointer-events-auto mt-3 flex w-full max-w-md items-start gap-2 rounded-2xl bg-danger px-4 py-3 font-semibold text-white">
        <AlertCircle size={20} className="mt-0.5 shrink-0" />
        <span className="flex-1">{msg}</span>
        <button type="button" aria-label="닫기" onClick={() => setMsg(null)}>
          <X size={18} />
        </button>
      </div>
    </div>
  )
}

/** 사진 표시용 URL (사용이 끝나면 메모리에서 해제) */
export function usePhotoUrl(photoId: string | null, kind: 'thumb' | 'full'): string | null {
  const photo = useLiveQuery(async () => (photoId ? ((await db.photos.get(photoId)) ?? null) : null), [photoId])
  const url = useMemo(() => {
    if (!photo) return null
    const buf = kind === 'thumb' ? photo.thumb : photo.data
    return URL.createObjectURL(new Blob([buf], { type: photo.mimeType }))
  }, [photo, kind])
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url)
  }, [url])
  return url
}

export function PhotoThumb({ photoId, className = '', onClick, alt = '작업 사진' }: { photoId: string; className?: string; onClick?: () => void; alt?: string }) {
  const url = usePhotoUrl(photoId, 'thumb')
  const img = url ? <img src={url} alt={alt} loading="lazy" decoding="async" className="h-full w-full object-cover" /> : <span className="block h-full w-full animate-pulse bg-surface" />
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={`overflow-hidden rounded-xl bg-surface ${className}`}>
        {img}
      </button>
    )
  return <span className={`block overflow-hidden rounded-xl bg-surface ${className}`}>{img}</span>
}
