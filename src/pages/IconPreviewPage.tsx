import { PageHeader } from '../components/PageHeader'
import { FOLDER_COLORS } from '../db/folders'
import { FOLDER_ICONS, FolderBadge, ICON_NAMES, KnitIcon, iconLabel } from '../icons/knit'

/** 커스텀 아이콘 시안: 세트 전체를 실제 크기로 한 화면에서 비교한다. 설정 > 아이콘 시안 */
export function IconPreviewPage() {
  return (
    <div className="min-h-dvh pb-16">
      <PageHeader title="뜨개질 아이콘 시안" back="/settings" />
      <div className="mx-auto max-w-xl space-y-4 px-4">
        <section className="rounded-3xl border border-line bg-card p-5">
          <h2 className="font-bold">전체 세트</h2>
          <p className="mt-1 text-sm text-sub">24px · 선 1.75 · 둥근 끝 · 면 하나만 옅게 채움</p>
          <ul className="mt-4 grid grid-cols-4 gap-3">
            {ICON_NAMES.map((n) => (
              <li key={n} className="flex flex-col items-center gap-1.5 rounded-2xl bg-surface py-3 text-primary-strong">
                <KnitIcon name={n} size={28} />
                <span className="text-center text-xs text-sub">{iconLabel(n)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-3xl border border-line bg-card p-5">
          <h2 className="font-bold">작은 크기 확인</h2>
          <p className="mt-1 text-sm text-sub">16px, 20px (목록과 버튼 안에서 쓰는 크기)</p>
          <div className="mt-3 flex flex-wrap gap-3 text-ink">
            {ICON_NAMES.map((n) => (
              <KnitIcon key={n} name={n} size={16} />
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-3 text-ink">
            {ICON_NAMES.map((n) => (
              <KnitIcon key={n} name={n} size={20} />
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-line bg-card p-5">
          <h2 className="font-bold">폴더 색과 함께</h2>
          <p className="mt-1 text-sm text-sub">면은 폴더 색을 옅게, 선은 폴더 색과 글자 색을 섞어서 색을 바꿔도 잘 보여요.</p>
          <div className="mt-4 grid grid-cols-4 gap-3">
            {FOLDER_COLORS.map((c, i) => (
              <div key={c} className="flex flex-col items-center gap-1.5">
                <FolderBadge icon={FOLDER_ICONS[i % FOLDER_ICONS.length]} color={c} size={52} />
              </div>
            ))}
            {FOLDER_ICONS.slice(8).map((n, i) => (
              <div key={n} className="flex flex-col items-center gap-1.5">
                <FolderBadge icon={n} color={FOLDER_COLORS[(i + 3) % FOLDER_COLORS.length]} size={52} />
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-line bg-card p-5">
          <h2 className="font-bold">기존 아이콘과 나란히</h2>
          <div className="mt-3 flex items-center gap-3 rounded-2xl bg-surface p-3 text-primary-strong">
            <KnitIcon name="basket" />
            <span className="text-[15px] font-semibold text-ink">폴더로 이동</span>
          </div>
          <div className="mt-2 flex items-center gap-3 rounded-2xl bg-surface p-3 text-primary-strong">
            <KnitIcon name="finished" />
            <span className="text-[15px] font-semibold text-ink">완료 작품 보관함</span>
          </div>
          <div className="mt-2 flex items-center gap-3 rounded-2xl bg-surface p-3 text-primary-strong">
            <KnitIcon name="worktime" />
            <span className="text-[15px] font-semibold text-ink">작업 시간</span>
          </div>
        </section>
      </div>
    </div>
  )
}
