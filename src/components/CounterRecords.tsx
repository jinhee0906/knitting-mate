import { useLiveQuery } from 'dexie-react-hooks'
import { BookOpen, ChevronDown, ChevronRight, FileText, Link2, Package, Plus, Ruler, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { db } from '../db/db'
import { linkNeedle, linkPattern, linkYarn, normalizePattern, sortJournals, unlinkNeedle, unlinkYarn, updateYarnLink } from '../db/records'
import { safe } from '../lib/errors'
import { formatRelative } from '../lib/format'
import { JournalCard } from '../pages/JournalPage'
import { ConfirmDialog } from './ConfirmDialog'
import { isPdf, linkPdf, patternsForCounter, unlinkPdf } from '../db/pdfPatterns'
import { NewPatternSheet } from './PdfUpload'
import { PdfThumb } from './PdfThumb'
import { PickerSheet } from './ui'

function Fold({ icon, title, count, children, testId }: { icon: React.ReactNode; title: string; count: number; children: React.ReactNode; testId: string }) {
  const [open, setOpen] = useState(count > 0)
  return (
    <section className="rounded-3xl border border-line bg-card" data-testid={testId}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center gap-2 p-5 text-left">
        {icon}
        <h2 className="flex-1 font-bold">{title}</h2>
        <span className="text-sm text-sub">{count}</span>
        <ChevronDown size={20} className={`text-sub transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="px-5 pb-5">{children}</div>}
    </section>
  )
}

const smallBtn = 'flex h-11 flex-1 items-center justify-center gap-1 rounded-xl bg-surface text-sm font-semibold'

/** 카운터 상세: 연결된 도안, 사용 실, 사용 바늘, 작업 일지 */
export function CounterRecords({ counterId }: { counterId: string }) {
  const patterns = useLiveQuery(() => patternsForCounter(counterId), [counterId])
  const linkedPdfIds = useLiveQuery(async () => new Set((await db.counterPatterns.where('counterId').equals(counterId).toArray()).map((l) => l.patternId)), [counterId])
  const positions = useLiveQuery(async () => new Map((await db.pdfPositions.where('counterId').equals(counterId).toArray()).map((p) => [p.patternId, p.page])), [counterId])
  const [newPattern, setNewPattern] = useState(false)
  const allPatterns = useLiveQuery(() => db.patterns.toArray(), [])
  const yarnLinks = useLiveQuery(() => db.counterYarns.where('counterId').equals(counterId).sortBy('createdAt'), [counterId])
  const needleLinks = useLiveQuery(() => db.counterNeedles.where('counterId').equals(counterId).sortBy('createdAt'), [counterId])
  const yarns = useLiveQuery(() => db.yarns.toArray(), [])
  const needles = useLiveQuery(() => db.needles.toArray(), [])
  const journals = useLiveQuery(() => db.journals.where('counterId').equals(counterId).toArray(), [counterId])
  const [picker, setPicker] = useState<'pattern' | 'yarn' | 'needle' | null>(null)
  const [unlink, setUnlink] = useState<{ kind: 'pattern' | 'pdf' | 'yarn' | 'needle'; id: string; name: string } | null>(null)

  if (!patterns || !yarnLinks || !needleLinks || !journals) return null
  const yarnOf = (id: string) => yarns?.find((y) => y.id === id)
  const needleOf = (id: string) => needles?.find((n) => n.id === id)
  const recentJournals = sortJournals(journals).slice(0, 3)

  return (
    <>
      <Fold icon={<FileText size={18} />} title="도안" count={patterns.length} testId="section-patterns">
        <ul className="space-y-2">
          {patterns.map((p0) => {
            const p = normalizePattern(p0)
            if (isPdf(p))
              return (
                <li key={p.id} className="flex items-center gap-2 rounded-2xl bg-surface py-2 pr-2 pl-2" data-testid="counter-pdf">
                  <Link to={`/pdf/${p.id}?counter=${counterId}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <PdfThumb patternId={p.id} className="h-14 w-11" />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{p.title || '제목 없음'}</span>
                      <span className="block text-sm text-sub">
                        PDF {p.pdf?.pageCount}쪽{positions?.get(p.id) ? ` · ${positions.get(p.id)}쪽부터` : ''}
                      </span>
                    </span>
                  </Link>
                  <Link to={`/pattern/${p.id}?counter=${counterId}`} className="shrink-0 rounded-xl px-2 py-1.5 text-sm font-semibold text-sub">정보</Link>
                  <button type="button" aria-label="도안 연결 해제" onClick={() => setUnlink({ kind: 'pdf', id: p.id, name: p.title || '제목 없음' })} className="flex h-9 w-9 shrink-0 items-center justify-center text-sub"><X size={18} /></button>
                </li>
              )
            return (
              <li key={p.id} className="flex items-center gap-2 rounded-2xl bg-surface px-3 py-2">
                <Link to={`/pattern/${p.id}`} className="min-w-0 flex-1 py-1">
                  <span className="block truncate font-semibold">{p.title || '제목 없음'}</span>
                  <span className="block text-sm text-sub">
                    {p.steps.length > 0 && `순서 ${p.steps.filter((s) => s.done).length}/${p.steps.length} · `}수정 {formatRelative(p.updatedAt)}
                  </span>
                </Link>
                <button type="button" aria-label="도안 연결 해제" onClick={() => setUnlink({ kind: 'pattern', id: p.id, name: p.title || '제목 없음' })} className="flex h-9 w-9 items-center justify-center text-sub"><X size={18} /></button>
              </li>
            )
          })}
        </ul>
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={() => setNewPattern(true)} className={smallBtn}><Plus size={16} /> 새 도안</button>
          <button type="button" onClick={() => setPicker('pattern')} className={smallBtn}><Link2 size={16} /> 기존 도안 연결</button>
        </div>
      </Fold>

      <Fold icon={<Package size={18} />} title="사용 실" count={yarnLinks.length} testId="section-yarns">
        <ul className="space-y-2">
          {yarnLinks.map((l) => {
            const y = yarnOf(l.yarnId)
            return (
              <li key={l.id} className="rounded-2xl bg-surface px-3 py-2">
                <div className="flex items-center gap-2">
                  <Link to={`/yarn/${l.yarnId}`} className="min-w-0 flex-1 py-1">
                    <span className="block truncate font-semibold">{y?.name ?? '삭제된 실'}</span>
                    <span className="block truncate text-sm text-sub">{[y?.brand, y?.color].filter(Boolean).join(' · ') || ' '}</span>
                  </Link>
                  <button type="button" aria-label="실 연결 해제" onClick={() => setUnlink({ kind: 'yarn', id: l.id, name: y?.name ?? '' })} className="flex h-9 w-9 items-center justify-center text-sub"><X size={18} /></button>
                </div>
                <label className="mt-1 flex items-center gap-2 text-sm">
                  <span className="text-sub">이 작품 사용량</span>
                  <input
                    key={l.id + String(l.usedAmount)}
                    inputMode="decimal"
                    defaultValue={l.usedAmount ?? ''}
                    placeholder="입력"
                    aria-label={`${y?.name ?? '실'} 이 작품 사용량`}
                    onBlur={(e) => {
                      const v = e.target.value.replace(',', '.').trim()
                      const num = v === '' ? null : Number(v)
                      if (num !== null && Number.isNaN(num)) return
                      if (num !== l.usedAmount) void safe(() => updateYarnLink(l.id, { usedAmount: num }))
                    }}
                    className="h-10 w-24 rounded-xl border border-line bg-card px-3 font-num font-bold outline-none focus:border-primary"
                  />
                  <span className="text-sub">{y?.unit ?? 'g'}</span>
                </label>
              </li>
            )
          })}
        </ul>
        <div className="mt-3 flex gap-2">
          <Link to={`/yarn/new?counter=${counterId}`} className={smallBtn}><Plus size={16} /> 새 실 등록</Link>
          <button type="button" onClick={() => setPicker('yarn')} className={smallBtn}><Link2 size={16} /> 보유 실 연결</button>
        </div>
      </Fold>

      <Fold icon={<Ruler size={18} />} title="사용 바늘" count={needleLinks.length} testId="section-needles">
        <ul className="space-y-2">
          {needleLinks.map((l) => {
            const n = needleOf(l.needleId)
            return (
              <li key={l.id} className="flex items-center gap-2 rounded-2xl bg-surface px-3 py-2">
                <Link to={`/needle/${l.needleId}`} className="min-w-0 flex-1 py-1">
                  <span className="block truncate font-semibold">{n ? `${n.type} ${n.size ?? '-'}mm` : '삭제된 바늘'}</span>
                  <span className="block truncate text-sm text-sub">{[n?.length, n?.brand].filter(Boolean).join(' · ') || ' '}</span>
                </Link>
                <button type="button" aria-label="바늘 연결 해제" onClick={() => setUnlink({ kind: 'needle', id: l.id, name: n ? `${n.type} ${n.size}mm` : '' })} className="flex h-9 w-9 items-center justify-center text-sub"><X size={18} /></button>
              </li>
            )
          })}
        </ul>
        <div className="mt-3 flex gap-2">
          <Link to={`/needle/new?counter=${counterId}`} className={smallBtn}><Plus size={16} /> 새 바늘 등록</Link>
          <button type="button" onClick={() => setPicker('needle')} className={smallBtn}><Link2 size={16} /> 보유 바늘 연결</button>
        </div>
      </Fold>

      <Fold icon={<BookOpen size={18} />} title="작업 일지" count={journals.length} testId="section-journals">
        <div className="space-y-3">
          {recentJournals.map((j) => (
            <div key={j.id}>
              <p className="mb-1 px-1 text-sm font-semibold text-sub">{j.date.replaceAll('-', '.')}</p>
              <JournalCard j={j} showCounter={false} />
            </div>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <Link to={`/journal/new?counter=${counterId}`} className={smallBtn}><Plus size={16} /> 일지 쓰기</Link>
          {journals.length > 0 && (
            <Link to={`/journal?counter=${counterId}`} className={smallBtn}>전체 {journals.length}개 보기 <ChevronRight size={16} /></Link>
          )}
        </div>
      </Fold>

      <NewPatternSheet open={newPattern} onClose={() => setNewPattern(false)} counterId={counterId} />
      <PickerSheet
        open={picker === 'pattern'}
        title="도안 연결"
        emptyText="연결할 도안이 없어요."
        items={(allPatterns ?? [])
          .filter((p) => (isPdf(p) ? !linkedPdfIds?.has(p.id) : p.counterId !== counterId))
          .sort((a, b) => b.updatedAt - a.updatedAt)
          .map((p) => ({
            id: p.id,
            title: `${isPdf(p) ? '📄 ' : ''}${p.title || '제목 없음'}`,
            subtitle: isPdf(p) ? `PDF ${p.pdf?.pageCount ?? ''}쪽 · 여러 카운터에서 함께 쓸 수 있어요` : p.counterId ? '텍스트 도안 · 다른 카운터에 연결됨 (옮겨져요)' : '텍스트 도안',
          }))}
        onClose={() => setPicker(null)}
        onPick={async (pid) => {
          setPicker(null)
          const p = allPatterns?.find((x) => x.id === pid)
          await safe(() => (isPdf(p) ? linkPdf(counterId, pid) : linkPattern(pid, counterId)))
        }}
      />
      <PickerSheet
        open={picker === 'yarn'}
        title="보유 실 연결"
        emptyText="등록된 실이 없어요. '새 실 등록'으로 추가해 주세요."
        items={(yarns ?? []).filter((y) => !yarnLinks.some((l) => l.yarnId === y.id)).map((y) => ({ id: y.id, title: y.name || '이름 없는 실', subtitle: [y.brand, y.color, y.remainingAmount != null ? `남은 양 ${y.remainingAmount}${y.unit}` : ''].filter(Boolean).join(' · ') }))}
        onClose={() => setPicker(null)}
        onPick={async (yid) => {
          setPicker(null)
          await safe(() => linkYarn(counterId, yid))
        }}
      />
      <PickerSheet
        open={picker === 'needle'}
        title="보유 바늘 연결"
        emptyText="등록된 바늘이 없어요. '새 바늘 등록'으로 추가해 주세요."
        items={(needles ?? [])
          .filter((n) => !needleLinks.some((l) => l.needleId === n.id))
          .sort((a, b) => (a.size ?? 999) - (b.size ?? 999))
          .map((n) => ({ id: n.id, title: `${n.type} ${n.size ?? '-'}mm`, subtitle: [n.length, n.brand].filter(Boolean).join(' · ') }))}
        onClose={() => setPicker(null)}
        onPick={async (nid) => {
          setPicker(null)
          await safe(() => linkNeedle(counterId, nid))
        }}
      />
      <ConfirmDialog
        open={unlink !== null}
        title="연결을 해제할까요?"
        message={`'${unlink?.name}'과(와) 이 카운터의 연결만 해제돼요. ${unlink?.kind === 'pdf' ? 'PDF 원본은 도안 보관함에 남고, 다시 연결하면 마지막으로 본 페이지부터 열려요.' : `${unlink?.kind === 'pattern' ? '도안' : unlink?.kind === 'yarn' ? '실' : '바늘'} 정보는 그대로 남아요.`}`}
        confirmLabel="해제"
        onCancel={() => setUnlink(null)}
        onConfirm={async () => {
          const u = unlink!
          setUnlink(null)
          await safe(() => (u.kind === 'pdf' ? unlinkPdf(counterId, u.id) : u.kind === 'pattern' ? linkPattern(u.id, null) : u.kind === 'yarn' ? unlinkYarn(u.id) : unlinkNeedle(u.id)))
        }}
      />
    </>
  )
}
