import type { ProcessedImage } from '../db/records'

async function loadImage(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  if ('createImageBitmap' in window) {
    try {
      const bmp = await createImageBitmap(file)
      return { source: bmp, width: bmp.width, height: bmp.height, cleanup: () => bmp.close() }
    } catch {
      /* 아래 방법으로 다시 시도 */
    }
  }
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.src = url
  await img.decode()
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, cleanup: () => URL.revokeObjectURL(url) }
}

function toJpeg(source: CanvasImageSource, w: number, h: number, maxSide: number, quality: number): Promise<{ buf: ArrayBuffer; width: number; height: number }> {
  const scale = Math.min(1, maxSide / Math.max(w, h))
  const width = Math.max(1, Math.round(w * scale))
  const height = Math.max(1, Math.round(h * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('사진을 처리하지 못했어요.')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(source, 0, 0, width, height)
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) return reject(new Error('사진을 처리하지 못했어요.'))
        resolve({ buf: await blob.arrayBuffer(), width, height })
      },
      'image/jpeg',
      quality,
    )
  })
}

/** 사진을 원본(긴 변 1600px)과 썸네일(400px) JPEG로 줄인다. */
export async function processImage(file: File): Promise<ProcessedImage> {
  const { source, width, height, cleanup } = await loadImage(file).catch(() => {
    throw new Error('이 사진 형식은 열 수 없어요. JPG나 PNG로 다시 시도해 주세요.')
  })
  try {
    const full = await toJpeg(source, width, height, 1600, 0.85)
    const thumb = await toJpeg(source, width, height, 400, 0.75)
    return { data: full.buf, thumb: thumb.buf, mimeType: 'image/jpeg', width: full.width, height: full.height }
  } finally {
    cleanup()
  }
}
