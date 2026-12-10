/** 저장 오류를 사용자에게 알리는 전역 이벤트. Toaster가 화면에 표시한다. */
export const ERROR_EVENT = 'km-error'

export function describeError(err: unknown): string {
  const name = (err as { name?: string })?.name ?? ''
  const inner = (err as { inner?: { name?: string } })?.inner?.name ?? ''
  if (name === 'QuotaExceededError' || inner === 'QuotaExceededError') {
    return '기기 저장 공간이 부족해서 저장하지 못했어요. 사진을 줄이거나 저장 공간을 확보해 주세요.'
  }
  if (err instanceof Error && err.message && /[가-힣]/.test(err.message)) return err.message
  return '저장하지 못했어요. 잠시 후 다시 시도해 주세요.'
}

export function reportError(err: unknown) {
  console.error(err)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ERROR_EVENT, { detail: describeError(err) }))
  }
}

/** 실패하면 안내를 띄우고 false를 돌려준다. */
export async function safe<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn()
  } catch (err) {
    reportError(err)
    return undefined
  }
}
