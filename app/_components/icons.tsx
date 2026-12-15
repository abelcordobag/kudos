// Stroke icons from the approved design. Decorative: the control that holds
// one carries the accessible name. Color comes from `currentColor`.
import type { ReactNode } from 'react'

const Stroke = ({ size = 16, children, className }: { size?: number; children: ReactNode; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
    className={className}
  >
    {children}
  </svg>
)

type IconProps = { size?: number; className?: string }

export const ChevronLeftIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M15 6l-6 6 6 6" />
  </Stroke>
)
export const ChevronRightIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M9 6l6 6-6 6" />
  </Stroke>
)
export const SparkleIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" />
  </Stroke>
)

export const ClapIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M18 11V6a2 2 0 0 0-4 0v5M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8a8 8 0 0 0 16 0v-2a2 2 0 0 0-4 0" />
  </Stroke>
)
export const LoveIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
  </Stroke>
)
export const RocketIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M5 15c-1.5 1.3-2 5-2 5s3.7-.5 5-2M14 4c3-1 6-1 6-1s0 3-1 6l-7 7-5-5zM9 11H5l3-3h4M13 15v4l3-3v-4" />
  </Stroke>
)
export const SunIcon = (p: IconProps) => (
  <Stroke {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </Stroke>
)
export const MoonIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
  </Stroke>
)
export const CloseIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Stroke>
)
export const ArrowRightIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Stroke>
)
export const CashIcon = (p: IconProps) => (
  <Stroke {...p}>
    <rect x="2" y="6" width="20" height="12" rx="2" />
    <circle cx="12" cy="12" r="2.5" />
    <path d="M6 10v4M18 10v4" />
  </Stroke>
)
export const ShirtIcon = (p: IconProps) => (
  <Stroke {...p}>
    <path d="M8 3l-5 3 2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0z" />
  </Stroke>
)
export const GiftIcon = (p: IconProps) => (
  <Stroke {...p}>
    <rect x="3" y="8" width="18" height="13" rx="1" />
    <path d="M3 12h18M12 8v13M12 8c-2-4-6-4-6-1s6 1 6 1 6 2 6-1-4-3-6 1" />
  </Stroke>
)

/** "Sender → receiver" arrow between two avatars. */
export const FlowArrow = ({ width = 22 }: { width?: number }) => (
  <svg width={width} height={(width * 16) / 28} viewBox="0 0 28 16" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden className="shrink-0 text-faint">
    <path d="M2 8h22M18 3l6 5-6 5" />
  </svg>
)
