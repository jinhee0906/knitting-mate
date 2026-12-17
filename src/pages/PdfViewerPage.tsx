import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight, Loader2, Maximize2, Minimize2, Minus, Plus } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { db } from '../db/db'
import { getLastPage, getPdfData, saveLastPage } from '../db/pdfPatterns'
import { openPdf, PdfOpenError, renderPage, type OpenedPdf } from '../lib/pdf'

const ZOOMS = [1, 1.25, 1.5, 2, 2.5, 3, 4]
const MIN_Z = 1
const MAX_Z = 4

/**
 * 앱 안 PDF 뷰어 (/pdf/:id?counter=카운터id)
 * - 페이지 이동(이전/다음, 번호 입력), 확대·축소(버튼, 두 손가락), 전체 화면
 * - 원본 비율 그대로 화면 너비에 맞춰 그리고, 확대하면 가로·세로로 스크롤해서 본다
 * - 마지막으로 본 페이지를 카운터별로 저장하고 다음에 그 페이지부터 연다
 */
export function PdfViewerPage() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const counterId = params.get('counter')
  const navigate = useNavigate()
  const pattern = useLiveQuery(async () => (await db.patterns.get(id)) ?? null, [id])
  const counter = useLiveQuery(async () => (counterId ? ((await db.counters.get(counterId)) ?? null) : null), [counterId])

  const [pdf, setPdf] = useState<OpenedPdf | null>(null)
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)
  const [pageInput, setPageInput] = useState('1')
  const [zoom, setZoom] = useState(1)
  const [full, setFull] = useState(false)
  const [rendering, setRendering] = useState(false)
  const [width, setWidth] = useState(0)
  const scrollRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pinchRef = useRef<{ dist: number; zoom: number } | null>(null)
  const [pinchScale, setPinchScale] = useState(1)

  // 문서 열기 + 마지막 페이지 불러오기
  useEffect(() => {
    let opened: OpenedPdf | null = null
    let cancelled = false
    ;(async () => {
      try {
        const data = await getPdfData(id)
        if (!data) throw new PdfOpenError('이 기기에 PDF 원본 파일이 없어요. 도안 화면에서 원본 PDF를 다시 가져와 주세요.')
        opened = await openPdf(data)
        if (cancelled) return opened.close()
        const last = await getLastPage(counterId, id)
        const start = last && last <= opened.doc.numPages ? last : 1
        setPage(start)
        setPageInput(String(start))
        setPdf(opened)
      } catch (err) {
        if (!cancelled) setError(err instanceof PdfOpenError ? err.message : 'PDF를 열지 못했어요.')
      }
    })()
    return () => {
      cancelled = true
      opened?.close()
    }
  }, [id, counterId])

  // 화면 너비
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const update = () => setWidth(el.clientWidth)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [pdf, full])

  // 페이지 그리기
  useEffect(() => {
    if (!pdf || !width || !canvasRef.current) return
    let cancelled = false
    let task: { cancel: () => void } | null = null
    setRendering(true)
    ;(async () => {
      try {
        const p = await pdf.doc.getPage(page)
        if (cancelled) return
        const r = await renderPage(p, canvasRef.current!, Math.floor((width - 16) * zoom))
        task = r.task
      } catch (err) {
        if ((err as { name?: string })?.name !== 'RenderingCancelledException' && !cancelled) setError('이 페이지를 그리지 못했어요. 파일이 일부 손상되었을 수 있어요.')
      } finally {
        if (!cancelled) setRendering(false)
      }
    })()
    return () => {
      cancelled = true
      task?.cancel()
    }
  }, [pdf, page, zoom, width])

  // 마지막 열람 페이지 저장 (카운터별)
  useEffect(() => {
    if (!pdf) return
    const t = setTimeout(() => void saveLastPage(counterId, id, page), 300)
    return () => clearTimeout(t)
  }, [pdf, page, counterId, id])

  const total = pdf?.doc.numPages ?? 0
  const go = useCallback(
    (n: number) => {
      if (!total) return
      const next = Math.min(total, Math.max(1, n))
      setPage(next)
      setPageInput(String(next))
      scrollRef.current?.scrollTo({ top: 0 })
    },
    [total],
  )
  const zoomTo = (z: number) => {
    const el = scrollRef.current
    const next = Math.min(MAX_Z, Math.max(MIN_Z, z))
    // 화면 가운데를 기준으로 확대·축소
    if (el) {
      const cx = (el.scrollLeft + el.clientWidth / 2) / (el.scrollWidth || 1)
      const cy = (el.scrollTop + el.clientHeight / 2) / (el.scrollHeight || 1)
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          el.scrollLeft = cx * el.scrollWidth - el.clientWidth / 2
          el.scrollTop = cy * el.scrollHeight - el.clientHeight / 2
        }),
      )
    }
    setZoom(next)
  }
  const stepZoom = (dir: 1 | -1) => {
    zoomTo(dir > 0 ? (ZOOMS.find((z) => z > zoom + 0.01) ?? MAX_Z) : ([...ZOOMS].reverse().find((z) => z < zoom - 0.01) ?? MIN_Z))
  }

  // 키보드 (외부 키보드, 데스크톱)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') go(page + 1)
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(page - 1)
      if (e.key === 'Escape') setFull(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, page])

  // 두 손가락 확대·축소: 움직이는 동안은 CSS로 미리 보여 주고, 손을 떼면 그 배율로 다시 그린다
  const dist = (t: React.TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) pinchRef.current = { dist: dist(e.touches), zoom }
  }
  const onTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length !== 2 || !pinchRef.current) return
    const s = dist(e.touches) / pinchRef.current.dist
    const z = Math.min(MAX_Z, Math.max(MIN_Z, pinchRef.current.zoom * s))
    setPinchScale(z / pinchRef.current.zoom)
  }
  const onTouchEnd = () => {
    if (!pinchRef.current) return
    const z = pinchRef.current.zoom * pinchScale
    pinchRef.current = null
    setPinchScale(1)
    zoomTo(Math.round(z * 4) / 4)
  }

  const title = pattern?.title || '도안'
  const back = () => (window.history.length > 1 ? navigate(-1) : navigate(counterId ? `/counter/${counterId}` : `/pattern/${id}`))

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-surface" data-testid="pdf-viewer">
      {!full && (
        <header className="pt-safe border-b border-line bg-bg/95">
          <div className="flex h-14 items-center gap-1 px-2">
            <button type="button" onClick={back} aria-label="뒤로" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full active:bg-surface">
              <ChevronLeft size={26} />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[17px] font-bold">{title}</h1>
              {counter && <p className="truncate text-xs text-sub">{counter.name}에서 보는 중 · 마지막 페이지가 저장돼요</p>}
            </div>
            <button type="button" onClick={() => setFull(true)} aria-label="전체 화면" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sub active:bg-surface">
              <Maximize2 size={20} />
            </button>
          </div>
        </header>
      )}

      <div
        ref={scrollRef}
        className="relative min-h-0 flex-1 overflow-auto"
        style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y' /* 브라우저 확대 대신 앱이 직접 확대 */ }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        onDoubleClick={() => zoomTo(zoom > 1 ? 1 : 2)}
      >
        {error ? (
          <div className="mx-auto mt-16 max-w-sm px-6 text-center" role="alert">
            <p className="text-lg font-bold">PDF를 열 수 없어요</p>
            <p className="mt-2 leading-relaxed text-sub">{error}</p>
            <Link to={`/pattern/${id}`} className="mt-6 inline-flex h-12 items-center rounded-2xl bg-primary px-5 font-bold text-white">
              도안 정보로 가기
            </Link>
          </div>
        ) : !pdf ? (
          <div className="mt-24 flex items-center justify-center gap-2 text-sub">
            <Loader2 size={20} className="animate-spin" /> PDF 여는 중…
          </div>
        ) : (
          <div className="inline-block min-w-full p-2" style={{ transform: pinchScale !== 1 ? `scale(${pinchScale})` : undefined, transformOrigin: 'center top' }}>
            <canvas ref={canvasRef} className="mx-auto block bg-white shadow-sm" aria-label={`${title} ${page}쪽`} />
          </div>
        )}
        {rendering && pdf && <Loader2 size={20} className="pointer-events-none fixed top-1/2 left-1/2 animate-spin text-sub" aria-hidden />}
      </div>

      {full && (
        <button type="button" onClick={() => setFull(false)} aria-label="전체 화면 끝내기" className="fixed right-3 z-40 flex h-11 items-center gap-1.5 rounded-full bg-ink/75 px-4 text-sm font-semibold text-bg" style={{ top: 'calc(env(safe-area-inset-top) + 10px)' }}>
          <Minimize2 size={16} /> {page}/{total}
        </button>
      )}

      {pdf && (
        <nav className="pb-safe border-t border-line bg-bg/95" aria-label="페이지와 배율">
          <div className="mx-auto flex h-16 max-w-xl items-center gap-1 px-2">
            <button type="button" onClick={() => go(page - 1)} disabled={page <= 1} aria-label="이전 페이지" className="flex h-12 w-12 items-center justify-center rounded-2xl active:bg-surface disabled:opacity-30">
              <ChevronLeft size={26} />
            </button>
            <form
              className="flex items-center gap-1 font-semibold tabular-nums"
              onSubmit={(e) => {
                e.preventDefault()
                go(Number(pageInput) || page)
                ;(document.activeElement as HTMLElement)?.blur()
              }}
            >
              <input
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value.replace(/\D/g, ''))}
                onBlur={() => go(Number(pageInput) || page)}
                inputMode="numeric"
                aria-label="페이지 번호"
                className="h-10 w-12 rounded-xl border border-line bg-card text-center outline-none focus:border-primary"
              />
              <span className="text-sub">/ {total}</span>
            </form>
            <button type="button" onClick={() => go(page + 1)} disabled={page >= total} aria-label="다음 페이지" className="flex h-12 w-12 items-center justify-center rounded-2xl active:bg-surface disabled:opacity-30">
              <ChevronRight size={26} />
            </button>
            <div className="ml-auto flex items-center">
              <button type="button" onClick={() => stepZoom(-1)} disabled={zoom <= MIN_Z} aria-label="축소" className="flex h-12 w-11 items-center justify-center rounded-2xl active:bg-surface disabled:opacity-30">
                <Minus size={20} />
              </button>
              <button type="button" onClick={() => zoomTo(1)} className="h-10 w-14 rounded-xl text-sm font-semibold tabular-nums active:bg-surface" aria-label="화면 너비에 맞추기">
                {Math.round(zoom * 100)}%
              </button>
              <button type="button" onClick={() => stepZoom(1)} disabled={zoom >= MAX_Z} aria-label="확대" className="flex h-12 w-11 items-center justify-center rounded-2xl active:bg-surface disabled:opacity-30">
                <Plus size={20} />
              </button>
            </div>
          </div>
        </nav>
      )}
    </div>
  )
}
