import { useLiveQuery } from 'dexie-react-hooks'
import { FileText, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { CounterChip, PhotoThumb, SearchBox, Segmented } from '../components/ui'
import { db } from '../db/db'
import { groupJournalsByDate, normalizePattern, searchPatterns } from '../db/records'
import { isPdf } from '../db/pdfPatterns'
import { NewPatternSheet } from '../components/PdfUpload'
import { formatSize, PdfThumb } from '../components/PdfThumb'
import type { Journal } from '../db/types'
import { formatRelative } from '../lib/format'

const WEEK = ['일', '월', '화', '수', '목', '금', '토']
export function dateHeading(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  const w = new Date(y, m - 1, d).getDay()
  return `${y}년 ${m}월 ${d}일 (${WEEK[w]})`
}
const minutesText = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}` : `${m}분`)

export function JournalCard({ j, showCounter = true }: { j: Journal; showCounter?: boolean }) {
  const extra = j.photos.length - 3
  return (
    <Link to={`/journal/${j.id}`} className="block rounded-3xl border border-line bg-card p-4 active:bg-surface" data-testid="journal-card">
      <div className="flex flex-wrap items-center gap-2">
        {showCounter && <CounterChip counterId={j.counterId} />}
        {j.workDuration != null && <span className="text-sm font-semibold text-sub">{minutesText(j.workDuration)}</span>}
      </div>
      {j.content ? <p className="mt-2 line-clamp-3 whitespace-pre-wrap leading-relaxed">{j.content}</p> : !j.photos.length && <p className="mt-2 text-sub">내용 없음</p>}
      {j.photos.length > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-2">
          {j.photos.slice(0, 3).map((pid, i) => (
            <span key={pid} className="relative block aspect-square">
              <PhotoThumb photoId={pid} className="h-full w-full" />
              {i === 2 && extra > 0 && <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/45 text-lg font-bold text-white">+{extra}</span>}
            </span>
          ))}
        </div>
      )}
    </Link>
  )
}

function JournalList() {
  const [search, setSearch] = useSearchParams()
  const counterFilter = search.get('counter') ?? ''
  const counters = useLiveQuery(() => db.counters.orderBy('lastUsedAt').reverse().toArray(), [])
  const journals = useLiveQuery(() => (counterFilter ? db.journals.where('counterId').equals(counterFilter).toArray() : db.journals.toArray()), [counterFilter])
  const groups = groupJournalsByDate(journals ?? [])

  return (
    <>
      <select
        aria-label="카운터별 보기"
        value={counterFilter}
        onChange={(e) => {
          const next = new URLSearchParams(search)
          if (e.target.value) next.set('counter', e.target.value)
          else next.delete('counter')
          setSearch(next, { replace: true })
        }}
        className="h-12 w-full rounded-2xl border border-line bg-card px-3 font-semibold outline-none"
      >
        <option value="">모든 카운터</option>
        {counters?.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>
      {journals && journals.length === 0 && (
        <div className="mt-12 text-center">
          <p className="text-lg font-semibold">아직 작업 일지가 없어요</p>
          <p className="mt-2 text-sub">오늘 뜬 만큼 사진과 함께 기록해 보세요.</p>
        </div>
      )}
      <div className="mt-4 space-y-6">
        {groups.map((g) => (
          <section key={g.date} data-testid="journal-day">
            <div className="mb-2 flex items-baseline justify-between px-1">
              <h2 className="font-bold">{dateHeading(g.date)}</h2>
              <span className="text-sm text-sub">{g.items.length}개{g.minutes ? ` · ${minutesText(g.minutes)}` : ''}</span>
            </div>
            <div className="space-y-3">
              {g.items.map((j) => (
                <JournalCard key={j.id} j={j} showCounter={!counterFilter} />
              ))}
            </div>
          </section>
        ))}
      </div>
      <Link
        to={`/journal/new${counterFilter ? `?counter=${counterFilter}` : ''}`}
        className="fixed right-5 z-20 flex h-14 items-center gap-2 rounded-full bg-primary px-5 font-bold text-white"
        style={{ bottom: 'calc(env(safe-area-inset-bottom) + 84px)' }}
      >
        <Plus size={22} /> 일지 쓰기
      </Link>
    </>
  )
}

function PatternList() {
  const [q, setQ] = useState('')
  const [newOpen, setNewOpen] = useState(false)
  const patterns = useLiveQuery(() => db.patterns.toArray(), [])
  const linkCounts = useLiveQuery(async () => {
    const m = new Map<string, number>()
    await db.counterPatterns.each((l) => m.set(l.patternId, (m.get(l.patternId) ?? 0) + 1))
    return m
  }, [])
  const files = useLiveQuery(async () => new Set((await db.pdfFiles.toCollection().primaryKeys()) as string[]), [])
  const list = searchPatterns(patterns ?? [], q)
  return (
    <>
      <SearchBox value={q} onChange={setQ} placeholder="도안 제목, 내용, 파일명 검색" />
      {patterns && patterns.length === 0 && (
        <div className="mt-12 text-center">
          <p className="text-lg font-semibold">아직 도안이 없어요</p>
          <p className="mt-2 text-sub">PDF 도안을 올리거나 도안과 뜨개 순서를 적어 두고 카운터와 연결해 보세요.</p>
        </div>
      )}
      {patterns && patterns.length > 0 && list.length === 0 && <p className="mt-8 text-center text-sub">'{q}'에 맞는 도안이 없어요</p>}
      <ul className="mt-4 space-y-3">
        {list.map((p0) => {
          const p = normalizePattern(p0)
          const done = p.steps.filter((s) => s.done).length
          if (isPdf(p))
            return (
              <li key={p.id}>
                <Link to={`/pattern/${p.id}`} className="flex gap-3 rounded-3xl border border-line bg-card p-3 active:bg-surface" data-testid="pdf-card">
                  <PdfThumb patternId={p.id} className="h-24 w-[4.5rem]" />
                  <div className="min-w-0 flex-1 py-1">
                    <p className="truncate text-[17px] font-bold">{p.title || '제목 없음'}</p>
                    {p.description && <p className="mt-0.5 line-clamp-2 text-[15px] text-sub">{p.description}</p>}
                    <p className="mt-1 truncate text-sm text-sub">
                      {p.pdf?.pageCount}쪽 · {formatSize(p.pdf?.fileSize ?? 0)} · {p.pdf?.fileName}
                    </p>
                    <p className="mt-0.5 text-sm text-sub">
                      {files && !files.has(p.id) ? <b className="text-danger">원본 파일 없음</b> : `카운터 ${linkCounts?.get(p.id) ?? 0}개 연결`}
                    </p>
                  </div>
                </Link>
              </li>
            )
          return (
            <li key={p.id}>
              <Link to={`/pattern/${p.id}`} className="block rounded-3xl border border-line bg-card p-4 active:bg-surface" data-testid="pattern-card">
                <div className="flex items-start gap-3">
                  <FileText size={20} className="mt-0.5 shrink-0 text-primary-strong" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[17px] font-bold">{p.title || '제목 없음'}</p>
                    {p.content && <p className="mt-1 line-clamp-2 text-[15px] text-sub">{p.content}</p>}
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-sub">
                      <CounterChip counterId={p.counterId} />
                      {p.steps.length > 0 && <span>순서 {done}/{p.steps.length}</span>}
                      <span>수정 {formatRelative(p.updatedAt)}</span>
                    </div>
                  </div>
                </div>
              </Link>
            </li>
          )
        })}
      </ul>
      <button type="button" onClick={() => setNewOpen(true)} className="fixed right-5 z-20 flex h-14 items-center gap-2 rounded-full bg-primary px-5 font-bold text-white" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 84px)' }}>
        <Plus size={22} /> 새 도안
      </button>
      <NewPatternSheet open={newOpen} onClose={() => setNewOpen(false)} />
    </>
  )
}

export function JournalPage() {
  const [search, setSearch] = useSearchParams()
  const tab = search.get('tab') === 'patterns' ? 'patterns' : 'journal'
  return (
    <div className="min-h-dvh pb-44">
      <PageHeader title="기록장" showSettings />
      <div className="mx-auto max-w-xl px-4">
        <Segmented
          value={tab}
          options={[
            ['journal', '작업 일지'],
            ['patterns', '도안'],
          ]}
          onChange={(v) => setSearch(v === 'patterns' ? { tab: 'patterns' } : {}, { replace: true })}
        />
        <div className="mt-4">{tab === 'journal' ? <JournalList /> : <PatternList />}</div>
      </div>
    </div>
  )
}
