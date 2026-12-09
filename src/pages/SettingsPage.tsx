import { useEffect, useState } from 'react'
import { ComingSoon } from '../components/ComingSoon'
import { PageHeader } from '../components/PageHeader'
import { updateSettings, useSettings } from '../db/settings'
import { playSound } from '../lib/sound'
import { wakeLockSupported } from '../lib/useWakeLock'

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${checked ? 'bg-primary' : 'bg-secondary/60'}`}
    >
      <span className={`absolute top-1 h-6 w-6 rounded-full bg-white transition-all ${checked ? 'left-7' : 'left-1'}`} />
    </button>
  )
}

function Row({ title, desc, children }: { title: string; desc?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4 px-5 py-4">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        {desc && <div className="mt-0.5 text-sm leading-relaxed text-sub">{desc}</div>}
      </div>
      {children}
    </div>
  )
}

export function SettingsPage() {
  const s = useSettings()
  const [persisted, setPersisted] = useState<boolean | null>(null)
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null))
  }, [])

  return (
    <div className="min-h-dvh pb-16">
      <PageHeader title="설정" back />
      <div className="mx-auto max-w-xl space-y-4 px-4">
        <section className="divide-y divide-line rounded-3xl border border-line bg-card">
          <Row title="화면 테마">
            <div className="flex rounded-xl bg-surface p-1">
              {(['light', 'dark'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => updateSettings({ theme: t })}
                  aria-pressed={s.theme === t}
                  className={`h-10 rounded-lg px-4 text-sm font-semibold ${s.theme === t ? 'bg-card text-ink' : 'text-sub'}`}
                >
                  {t === 'light' ? '크림' : '다크'}
                </button>
              ))}
            </div>
          </Row>
          <Row title="효과음" desc="단수를 바꿀 때 짧은 소리를 내요. iPhone 무음 모드에서는 들리지 않아요.">
            <Toggle
              label="효과음"
              checked={s.soundEnabled}
              onChange={(v) => {
                void updateSettings({ soundEnabled: v })
                if (v) playSound('up')
              }}
            />
          </Row>
          <Row
            title="화면 켜짐 유지"
            desc={
              wakeLockSupported
                ? '카운터 화면을 보는 동안 화면이 꺼지지 않아요.'
                : '이 기기에서는 지원하지 않아요. 설정 앱 > 디스플레이 및 밝기 > 자동 잠금을 길게 바꿔 주세요.'
            }
          >
            <Toggle label="화면 켜짐 유지" checked={s.keepScreenOn} onChange={(v) => void updateSettings({ keepScreenOn: v })} />
          </Row>
        </section>

        <section className="rounded-3xl border border-line bg-card p-5">
          <h2 className="font-bold">데이터</h2>
          <p className="mt-2 text-sm leading-relaxed text-sub">
            모든 기록은 이 기기 안에만 저장돼요. {persisted === true ? '브라우저에 영구 저장이 허용되어 있어요.' : persisted === false ? '브라우저가 저장 공간이 부족할 때 데이터를 지울 수 있으니 백업 기능이 추가되면 꼭 백업해 주세요.' : ''}
          </p>
          <div className="mt-3">
            <ComingSoon phase="Phase 4" items={['JSON 백업 (사진 포함)', 'JSON 복원 (미리보기, 복원 전 자동 보관)']} />
          </div>
        </section>

        <section className="rounded-3xl border border-line bg-card p-5">
          <h2 className="font-bold">앱 정보</h2>
          <p className="mt-2 text-sm text-sub">Knitting Mate · 버전 {__APP_VERSION__}</p>
          <p className="mt-1 text-sm text-sub">로그인 없이, 인터넷 연결 없이 쓰는 개인용 뜨개질 도우미</p>
        </section>
      </div>
    </div>
  )
}
