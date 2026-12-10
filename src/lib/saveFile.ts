/**
 * 파일 저장. iPhone에서는 공유 시트(파일 앱, iCloud Drive 등에 저장)를 먼저 시도하고,
 * 안 되면 일반 다운로드로 저장한다. 'shared' | 'downloaded' | 'cancelled'
 */
export async function saveFile(text: string, fileName: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = new Blob([text], { type: 'application/json' })
  const file = new File([blob], fileName, { type: 'application/json' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  const isTouch = window.matchMedia?.('(pointer: coarse)').matches
  if (isTouch && nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: fileName })
      return 'shared'
    } catch (err) {
      if ((err as Error).name === 'AbortError') return 'cancelled'
      // 공유 실패 시 다운로드로 진행
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}
