/**
 * 파일 저장. iPhone에서는 공유 시트(파일 앱, iCloud Drive 등에 저장)를 먼저 시도하고,
 * 안 되면 일반 다운로드로 저장한다. 'shared' | 'downloaded' | 'cancelled'
 */
export async function saveFile(content: string | ArrayBuffer, fileName: string, type = 'application/json'): Promise<'shared' | 'downloaded' | 'cancelled'> {
  return saveFiles([{ content, fileName, type }])
}

/** 여러 파일을 한 번에 저장 (공유 시트가 여러 파일을 받으면 한 번에, 아니면 하나씩 내려받기) */
export async function saveFiles(items: { content: string | ArrayBuffer; fileName: string; type: string }[]): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const files = items.map((i) => new File([i.content], i.fileName, { type: i.type }))
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  const isTouch = window.matchMedia?.('(pointer: coarse)').matches
  if (isTouch && nav.share && nav.canShare?.({ files })) {
    try {
      await nav.share({ files, title: files.length === 1 ? files[0].name : `파일 ${files.length}개` })
      return 'shared'
    } catch (err) {
      if ((err as Error).name === 'AbortError') return 'cancelled'
      // 공유 실패 시 다운로드로 진행
    }
  }
  for (const f of files) {
    const url = URL.createObjectURL(f)
    const a = document.createElement('a')
    a.href = url
    a.download = f.name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    if (files.length > 1) await new Promise((r) => setTimeout(r, 400))
  }
  return 'downloaded'
}
