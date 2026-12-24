import { cn } from 'cn'
import { useId } from 'react'

/**
 * Mist's squircle mark: three receding ripples of fog on a soft blue glass tile.
 * The mark is intentionally wordless so it holds up at 16px and in the rail.
 */
export function MistMark({ className }: { className?: string }) {
  const gradientId = `mist-mark-${useId().replace(/:/g, '')}`
  return (
    <svg
      viewBox="0 0 32 32"
      role="img"
      aria-label="Mist 雾微博"
      className={cn('size-8 shrink-0', className)}
    >
      <defs>
        <linearGradient
          id={gradientId}
          x1="4"
          y1="2"
          x2="28"
          y2="31"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#69B7FF" />
          <stop offset="0.52" stopColor="#2F8AF5" />
          <stop offset="1" stopColor="#0A5FD1" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9.5" fill={`url(#${gradientId})`} />
      <rect
        x="0.6"
        y="0.6"
        width="30.8"
        height="30.8"
        rx="8.9"
        fill="none"
        stroke="white"
        strokeOpacity="0.22"
        strokeWidth="1.2"
      />
      <path
        d="M7.2 12.2c3.1-2.9 6.1-2.9 9.2 0s6.1 2.9 9.2 0"
        fill="none"
        stroke="white"
        strokeWidth="2.35"
        strokeLinecap="round"
      />
      <path
        d="M7.2 17.4c3.1-2.9 6.1-2.9 9.2 0s6.1 2.9 9.2 0"
        fill="none"
        stroke="white"
        strokeOpacity="0.76"
        strokeWidth="2.15"
        strokeLinecap="round"
      />
      <path
        d="M10.2 22.3c2.2-1.9 4.3-1.9 6.5 0"
        fill="none"
        stroke="white"
        strokeOpacity="0.52"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  )
}
