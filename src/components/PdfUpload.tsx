import { FileText, Loader2, PenLine } from 'lucide-react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { storageWarning } from '../db/backup'
import { addPdfPattern, attachPdfFile, MAX_PDF_BYTES } from '../db/pdfPatterns'
import { reportError } from '../lib/errors'
import { inspectPdfFile } from '../lib/pdf'
import { ActionSheet } from './ActionSheet'

/**
 * PDF 고르기. 숨은 file input을 두고 pick()으로 연다.
 * - 새 도안: counterId가 있으면 그 카운터에 바로 연결하고 도안 화면으로 이동
 * - attachTo: 원본이 없는 도안에 파일을 다시 붙임
 */
export function usePdfPicker(opts: { counterId?: string | null; attachTo?: string; onDone?: (patternId: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()

  const onChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      const warn = await storageWarning(file.size * 1.1)
      if (warn && /거의 다 찼/.test(warn)) throw new Error(`${warn} PDF를 저장할 공간이 부족해요.`)
      const info = await inspectPdfFile(file, MAX_PDF_BYTES)
      if (opts.attachTo) {
        await attachPdfFile(opts.attachTo, { fileName: file.name, data: info.data, pageCount: info.pageCount, thumb: info.thumb })
        opts.onDone?.(opts.attachTo)
      } else {
        const p = await addPdfPattern({ title: '', fileName: file.name, data: info.data, pageCount: info.pageCount, thumb: info.thumb }, opts.counterId ?? null)
        if (opts.onDone) opts.onDone(p.id)
        else navigate(`/pattern/${p.id}${opts.counterId ? `?counter=${opts.counterId}` : ''}`)
      }
    } catch (err) {
      reportError(err)
    } finally {
      setBusy(false)
    }
  }

  const input = (
    <>
      <input ref={ref} type="file" accept="application/pdf,.pdf" className="hidden" onChange={onChange} data-testid="pdf-input" />
      {busy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" role="status">
          <div className="flex items-center gap-3 rounded-2xl bg-card px-5 py-4 font-semibold">
            <Loader2 size={20} className="animate-spin" /> PDF 확인하고 저장하는 중…
          </div>
        </div>
      )}
    </>
  )
  return { pick: () => ref.current?.click(), input, busy }
}

/** '새 도안': 텍스트 도안 쓰기 또는 PDF 올리기 */
export function NewPatternSheet({ open, onClose, counterId }: { open: boolean; onClose: () => void; counterId?: string | null }) {
  const navigate = useNavigate()
  const picker = usePdfPicker({ counterId })
  return (
    <>
      {picker.input}
      <ActionSheet
        open={open}
        title="새 도안"
        onClose={onClose}
        actions={[
          { label: 'PDF 도안 파일 올리기', icon: <FileText size={20} />, onSelect: () => picker.pick() },
          { label: '텍스트 도안 직접 쓰기', icon: <PenLine size={20} />, onSelect: () => navigate(`/pattern/new${counterId ? `?counter=${counterId}` : ''}`) },
        ]}
      />
    </>
  )
}
