let ctx: AudioContext | null = null

function getCtx(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      ctx = new AC()
    }
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

function tone(freq: number, start: number, duration: number, volume = 0.18) {
  const c = getCtx()
  if (!c) return
  const t0 = c.currentTime + start
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(freq, t0)
  gain.gain.setValueAtTime(0.0001, t0)
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
  osc.connect(gain).connect(c.destination)
  osc.start(t0)
  osc.stop(t0 + duration + 0.02)
}

export type SoundKind = 'up' | 'down' | 'reset' | 'goal'

export function playSound(kind: SoundKind) {
  switch (kind) {
    case 'up':
      tone(740, 0, 0.09)
      break
    case 'down':
      tone(440, 0, 0.1)
      break
    case 'reset':
      tone(520, 0, 0.08)
      tone(390, 0.09, 0.12)
      break
    case 'goal':
      tone(660, 0, 0.14)
      tone(880, 0.12, 0.14)
      tone(1046, 0.24, 0.28)
      break
  }
}

export function vibrate(ms = 10) {
  try {
    navigator.vibrate?.(ms)
  } catch {
    /* 지원하지 않는 기기 (iPhone 등) */
  }
}
