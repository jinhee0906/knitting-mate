/**
 * Knitting Mate 뜨개질 아이콘 세트
 *
 * 그리기 규칙 (모든 아이콘 공통)
 * - 24×24 격자, 바깥 여백 약 2px, 선 굵기 1.6 (기존 Lucide 아이콘보다 살짝 가볍게)
 * - 선 끝과 꺾임은 모두 둥글게 (round cap, round join), 모서리 반지름 1.5~2
 * - 기본 색: 선은 currentColor (주변 글자 색을 따른다)
 * - 강조 색: 면 하나만 accent 색을 옅게(불투명도 0.28) 채운다. 기본값은 currentColor.
 *   폴더에서는 accent에 폴더 색을 넣고, 선 색은 폴더 색과 글자 색을 섞어 쓴다(FolderBadge).
 *   이렇게 하면 폴더 색을 바꿔도 선 대비는 유지되고 면 색만 따라 바뀐다.
 * - 그림자, 그라데이션, 질감 없음
 */
import type { ReactNode } from 'react'

export type KnitIconName =
  | 'basket'
  | 'yarn'
  | 'skein'
  | 'needles'
  | 'hook'
  | 'scarf'
  | 'sweater'
  | 'hat'
  | 'mitten'
  | 'sock'
  | 'doll'
  | 'bag'
  | 'stitch'
  | 'finished'
  | 'worktime'
  | 'folderAdd'

interface IconDef {
  label: string
  /** accent로 옅게 채우는 면 */
  fill?: ReactNode
  /** 선 */
  line: ReactNode
}

const ICONS: Record<KnitIconName, IconDef> = {
  // 폴더 기본: 실뭉치와 바늘이 담긴 바구니
  basket: {
    label: '실타래 바구니',
    fill: <path d="M3.5 12.5h17l-1.5 6.4a2 2 0 0 1-1.95 1.6H6.95A2 2 0 0 1 5 18.9z" />,
    line: (
      <>
        <path d="M3.5 12.5h17l-1.5 6.4a2 2 0 0 1-1.95 1.6H6.95A2 2 0 0 1 5 18.9z" />
        <path d="M5.9 12.5a3.3 3.3 0 1 1 6.3 0" />
        <path d="M7.6 8.9c1.2.4 2.3 1.6 2.6 3.6" />
        <path d="M14.4 12.5l4.4-8" />
        <circle cx="19.3" cy="3.6" r="1" />
        <path d="M4.6 16.5h14.8" />
      </>
    ),
  },
  yarn: {
    label: '실뭉치',
    fill: <circle cx="11" cy="11.5" r="7.5" />,
    line: (
      <>
        <circle cx="11" cy="11.5" r="7.5" />
        <path d="M5.2 6.8c3.6 1.2 7.4 5.2 8.6 11.7" />
        <path d="M8.6 4.4c3.6 1.6 7 5 8.8 9.5" />
        <path d="M3.7 10.6c3 .9 5.6 3.6 6.6 8.3" />
        <path d="M16.6 16.6c1.4 1.5 2.9 2.4 4.7 2.6" />
      </>
    ),
  },
  skein: {
    label: '실타래',
    fill: <rect x="3" y="7" width="18" height="10" rx="5" />,
    line: (
      <>
        <rect x="3" y="7" width="18" height="10" rx="5" />
        <rect x="10.2" y="5.8" width="3.6" height="12.4" rx="1.4" />
        <path d="M6 9.6l2 4.8" />
        <path d="M16 9.6l2 4.8" />
      </>
    ),
  },
  needles: {
    label: '뜨개바늘',
    fill: (
      <>
        <circle cx="5.6" cy="4.6" r="1.8" />
        <circle cx="18.4" cy="4.6" r="1.8" />
      </>
    ),
    line: (
      <>
        <path d="M6.8 6l12.4 14.2" />
        <path d="M17.2 6L4.8 20.2" />
        <circle cx="5.6" cy="4.6" r="1.8" />
        <circle cx="18.4" cy="4.6" r="1.8" />
        <path d="M8.4 15.2c1.2 1.4 2.4 2 3.6 2s2.4-.6 3.6-2" />
      </>
    ),
  },
  // 코바늘: 곧고 가는 대, 가운데 납작하고 넓은 엄지 받침, 끝이 아래로 걸리는 갈고리 머리.
  // 세로로 그리고 45도 기울인다 (머리가 오른쪽 위)
  hook: {
    label: '코바늘',
    // 길고 가늘게 좁아지는 손잡이 + 얇은 샤프트 + 한쪽이 파인 갈고리 머리
    fill: <path transform="rotate(28 12 12)" d="M12 22.8c-.4 0-1.4-8.6-1.4-12.2 0-.9.6-1.5 1.4-1.5s1.4.6 1.4 1.5c0 3.6-1 12.2-1.4 12.2z" />,
    line: (
      <g transform="rotate(28 12 12)">
        <path d="M12 22.8c-.4 0-1.4-8.6-1.4-12.2 0-.9.6-1.5 1.4-1.5s1.4.6 1.4 1.5c0 3.6-1 12.2-1.4 12.2z" />
        <path d="M12 9.1V1.8" />
        <path d="M12 2.6l-1 1" />
      </g>
    ),
  },
  scarf: {
    label: '목도리',
    fill: <path d="M5 4.5h14V9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" />,
    line: (
      <>
        <path d="M5 4.5h14V9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" />
        <path d="M8 11v7.5h4.5V11" />
        <path d="M8 15h4.5" />
        <path d="M8.8 18.5v2M10.3 18.5v2M11.8 18.5v2" />
        <path d="M5 7.8h14" />
      </>
    ),
  },
  sweater: {
    label: '스웨터',
    fill: <path d="M9 4.5c.8 1.3 5.2 1.3 6 0l4.4 2.3L21 14h-3v6H6v-6H3l1.6-7.2z" />,
    line: (
      <>
        <path d="M9 4.5c.8 1.3 5.2 1.3 6 0l4.4 2.3L21 14h-3v6H6v-6H3l1.6-7.2z" />
        <path d="M6 10v4M18 10v4" />
        <path d="M6 17.5h12" />
      </>
    ),
  },
  hat: {
    label: '모자',
    fill: (
      <>
        <rect x="4" y="15.5" width="16" height="4.5" rx="1.6" />
        <circle cx="12" cy="4.4" r="2" />
      </>
    ),
    line: (
      <>
        <circle cx="12" cy="4.4" r="2" />
        <path d="M5.2 15.5C5.2 10.2 8 6.6 12 6.6s6.8 3.6 6.8 8.9" />
        <rect x="4" y="15.5" width="16" height="4.5" rx="1.6" />
        <path d="M8.5 15.5V20M12 15.5V20M15.5 15.5V20" />
      </>
    ),
  },
  mitten: {
    label: '장갑',
    fill: <rect x="6.5" y="16.5" width="8.5" height="4.5" rx="1.4" />,
    line: (
      <>
        <path d="M6.8 16.5V8.2a4 4 0 0 1 8 0v2.4l1.7-1.6a1.7 1.7 0 0 1 2.4 2.4l-4.1 4.2v.9" />
        <rect x="6.5" y="16.5" width="8.5" height="4.5" rx="1.4" />
        <path d="M9.3 16.5V21M12.2 16.5V21" />
      </>
    ),
  },
  // 양말: 발목 시보리 + 뒤꿈치 + 둥근 발끝
  sock: {
    label: '양말',
    fill: <path d="M7 3h7v3.6H7z" />,
    line: (
      <>
        <path d="M7 3h7v8.2l3.9 2.1a3.2 3.2 0 0 1-1.5 6.2H10.5A3.5 3.5 0 0 1 7 16z" />
        <path d="M7 6.6h7" />
        <path d="M7 13.2a3.4 3.4 0 0 1 3.4 3.4v2.9" />
        <path d="M15.6 14.2c-.7 1.7-.7 3.6.1 5.3" />
      </>
    ),
  },
  // 뜨개 인형: 곰 인형 얼굴
  doll: {
    label: '뜨개 인형',
    fill: <circle cx="12" cy="13.6" r="6.6" />,
    line: (
      <>
        <circle cx="6.3" cy="7.1" r="2.3" />
        <circle cx="17.7" cy="7.1" r="2.3" />
        <circle cx="12" cy="13.6" r="6.6" />
        <ellipse cx="12" cy="16.2" rx="2.4" ry="1.8" />
        <circle cx="9.4" cy="12.4" r=".55" fill="currentColor" />
        <circle cx="14.6" cy="12.4" r=".55" fill="currentColor" />
        <path d="M11.4 15.6h1.2" />
      </>
    ),
  },
  bag: {
    label: '뜨개 가방',
    fill: <path d="M4.5 10h15l-1.3 8.6a2 2 0 0 1-2 1.7H7.8a2 2 0 0 1-2-1.7z" />,
    line: (
      <>
        <path d="M4.5 10h15l-1.3 8.6a2 2 0 0 1-2 1.7H7.8a2 2 0 0 1-2-1.7z" />
        <path d="M8.5 10V8a3.5 3.5 0 0 1 7 0v2" />
        <path d="M7.6 13.6l1.5 1.7 1.5-1.7 1.4 1.7 1.4-1.7 1.5 1.7 1.5-1.7" />
      </>
    ),
  },
  // 뜨개 코: 겉뜨기 코(V) 두 단
  stitch: {
    label: '뜨개 코',
    fill: <path d="M12 12.6C9.3 11 6.5 8.6 6.2 4.6 8.8 5 11 6.8 12 9.2 13 6.8 15.2 5 17.8 4.6 17.5 8.6 14.7 11 12 12.6z" />,
    line: (
      <>
        <path d="M12 12.6C9.3 11 6.5 8.6 6.2 4.6 8.8 5 11 6.8 12 9.2 13 6.8 15.2 5 17.8 4.6 17.5 8.6 14.7 11 12 12.6z" />
        <path d="M12 20.4c-2.7-1.6-5.5-4-5.8-8 2.6.4 4.8 2.2 5.8 4.6 1-2.4 3.2-4.2 5.8-4.6-.3 4-3.1 6.4-5.8 8z" />
      </>
    ),
  },
  // 완성 작품 / 완료 보관함: 개어 쌓은 뜨개 작품과 완료 표시
  finished: {
    label: '완성 작품',
    fill: (
      <>
        <rect x="3.5" y="15.5" width="17" height="5" rx="1.6" />
        <rect x="5.5" y="10.5" width="13" height="5" rx="1.6" />
      </>
    ),
    line: (
      <>
        <rect x="3.5" y="15.5" width="17" height="5" rx="1.6" />
        <rect x="5.5" y="10.5" width="13" height="5" rx="1.6" />
        <path d="M8 15.5v5M12 15.5v5M16 15.5v5" />
        <path d="M9.4 5.6l1.9 1.9 3.6-3.8" />
      </>
    ),
  },
  // 작업 시간: 시계와 뜨개바늘
  worktime: {
    label: '작업 시간',
    fill: <circle cx="10.5" cy="13" r="7.5" />,
    line: (
      <>
        <circle cx="10.5" cy="13" r="7.5" />
        <path d="M10.5 9.2V13l2.6 1.6" />
        <path d="M15.4 3.8l5.3 5.3" />
        <circle cx="14.6" cy="3" r=".9" />
      </>
    ),
  },
  folderAdd: {
    label: '새 폴더',
    fill: <path d="M3.5 12.5h17l-1.5 6.4a2 2 0 0 1-1.95 1.6H6.95A2 2 0 0 1 5 18.9z" />,
    line: (
      <>
        <path d="M3.5 12.5h17l-1.5 6.4a2 2 0 0 1-1.95 1.6H6.95A2 2 0 0 1 5 18.9z" />
        <path d="M12 3.5v6M9 6.5h6" />
        <path d="M4.6 16.5h14.8" />
      </>
    ),
  },
}

export const ICON_NAMES = Object.keys(ICONS) as KnitIconName[]

/** 폴더에 고를 수 있는 아이콘 (기능 아이콘과 겹치지 않는 소재만) */
export const FOLDER_ICONS: KnitIconName[] = ['basket', 'yarn', 'skein', 'needles', 'hook', 'stitch', 'scarf', 'sweater', 'hat', 'mitten', 'sock', 'doll', 'bag']

export const iconLabel = (name: string) => ICONS[name as KnitIconName]?.label ?? '실타래 바구니'

export interface KnitIconProps {
  name: KnitIconName | string
  size?: number
  /** 옅게 채우는 면 색. 기본은 선 색과 같다. */
  accent?: string
  strokeWidth?: number
  className?: string
  title?: string
}

export function KnitIcon({ name, size = 24, accent = 'currentColor', strokeWidth = 1.6, className, title }: KnitIconProps) {
  const def = ICONS[name as KnitIconName] ?? ICONS.basket
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {def.fill && (
        <g fill={accent} fillOpacity={0.28} stroke="none">
          {def.fill}
        </g>
      )}
      {def.line}
    </svg>
  )
}

/** 폴더 색을 입힌 아이콘 타일. 면은 폴더 색을 옅게, 선은 폴더 색과 글자 색을 섞은 진한 색. */
export function FolderBadge({ icon, color, size = 44, iconSize, className = '' }: { icon: string; color: string; size?: number; iconSize?: number; className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-2xl ${className}`}
      style={{
        width: size,
        height: size,
        background: `color-mix(in srgb, ${color} 20%, var(--km-card))`,
        color: `color-mix(in srgb, ${color} 55%, var(--km-text))`,
      }}
      aria-hidden
    >
      <KnitIcon name={icon} size={iconSize ?? Math.round(size * 0.58)} accent={color} />
    </span>
  )
}
