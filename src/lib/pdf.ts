/**
 * PDF.js 래퍼. 오래된 iOS Safari도 지원하는 legacy 빌드를 쓰고, PDF를 처음 열 때만 불러온다.
 * 앱 파일은 서비스 워커가 미리 저장하므로 오프라인에서도 동작한다.
 */
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'

type PdfJs = typeof import('pdfjs-dist')
let lib: Promise<PdfJs> | null = null

export function loadPdfJs(): Promise<PdfJs> {
  lib ??= (async () => {
    const [m, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')])
    m.GlobalWorkerOptions.workerSrc = worker.default
    return m as unknown as PdfJs
  })().catch((err) => {
    lib = null
    throw err
  })
  return lib
}

export class PdfOpenError extends Error {}

function explain(err: unknown): PdfOpenError {
  const name = (err as { name?: string })?.name ?? ''
  if (name === 'PasswordException') return new PdfOpenError('암호가 걸린 PDF는 열 수 없어요. 암호를 푼 PDF로 다시 올려 주세요.')
  if (name === 'InvalidPDFException') return new PdfOpenError('PDF 파일이 손상되었거나 PDF 형식이 아니에요.')
  if (err instanceof PdfOpenError) return err
  if (/import|fetch|module|load/i.test(String((err as Error)?.message ?? ''))) return new PdfOpenError('PDF 보기 기능을 불러오지 못했어요. 앱을 한 번 온라인 상태에서 연 뒤 다시 시도해 주세요.')
  return new PdfOpenError('PDF를 열지 못했어요. 파일이 손상되었을 수 있어요.')
}

export interface OpenedPdf {
  doc: PDFDocumentProxy
  /** 다 쓰면 불러서 워커 메모리를 정리한다 */
  close: () => void
}

/** 저장된 원본으로 문서를 연다. (PDF.js가 버퍼를 넘겨받아 비우므로 복사본을 넘긴다) */
export async function openPdf(data: ArrayBuffer): Promise<OpenedPdf> {
  try {
    const m = await loadPdfJs()
    const task = m.getDocument({ data: new Uint8Array(data.slice(0)) })
    const doc = await task.promise
    return { doc, close: () => void task.destroy() }
  } catch (err) {
    throw explain(err)
  }
}

/** iOS Safari 캔버스 한도(약 1,670만 픽셀)를 넘지 않는 배율 */
export const MAX_CANVAS_PIXELS = 16_000_000

/** 페이지를 캔버스에 그린다. cssWidth는 화면에 보일 너비(px). 그려진 높이(px)를 돌려준다. */
export async function renderPage(page: PDFPageProxy, canvas: HTMLCanvasElement, cssWidth: number, dpr = window.devicePixelRatio || 1) {
  const base = page.getViewport({ scale: 1 })
  const scale = cssWidth / base.width
  const cssHeight = base.height * scale
  let ratio = dpr
  if (cssWidth * cssHeight * ratio * ratio > MAX_CANVAS_PIXELS) ratio = Math.sqrt(MAX_CANVAS_PIXELS / (cssWidth * cssHeight))
  const viewport = page.getViewport({ scale: scale * ratio })
  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)
  canvas.style.width = `${cssWidth}px`
  canvas.style.height = `${cssHeight}px`
  const task = page.render({ canvas, viewport })
  await task.promise
  return { cssHeight, task }
}

export interface InspectedPdf {
  data: ArrayBuffer
  pageCount: number
  thumb: { data: ArrayBuffer; mimeType: string } | null
}

/** 업로드 전 확인: PDF가 맞는지, 열리는지, 페이지 수, 첫 페이지 미리보기 */
export async function inspectPdfFile(file: File, maxBytes: number): Promise<InspectedPdf> {
  if (file.size === 0) throw new PdfOpenError('빈 파일이에요. 다른 PDF를 골라 주세요.')
  if (file.size > maxBytes) throw new PdfOpenError(`PDF가 너무 커요 (${Math.round(file.size / 1024 / 1024)}MB). ${Math.round(maxBytes / 1024 / 1024)}MB 이하 파일을 올려 주세요.`)
  let data: ArrayBuffer
  try {
    data = await file.arrayBuffer()
  } catch {
    throw new PdfOpenError('파일을 읽지 못했어요. iCloud에만 있는 파일이라면 파일 앱에서 먼저 내려받은 뒤 다시 골라 주세요.')
  }
  const head = new TextDecoder().decode(new Uint8Array(data, 0, Math.min(1024, data.byteLength)))
  if (!head.includes('%PDF-')) throw new PdfOpenError('PDF 파일이 아니에요. 확장자가 .pdf인 도안 파일을 골라 주세요.')
  const { doc, close } = await openPdf(data)
  try {
    let thumb: InspectedPdf['thumb'] = null
    try {
      const page = await doc.getPage(1)
      const canvas = document.createElement('canvas')
      await renderPage(page, canvas, 240, 2)
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.8))
      if (blob) thumb = { data: await blob.arrayBuffer(), mimeType: 'image/jpeg' }
    } catch {
      thumb = null // 미리보기는 실패해도 업로드는 진행
    }
    return { data, pageCount: doc.numPages, thumb }
  } finally {
    close()
  }
}
