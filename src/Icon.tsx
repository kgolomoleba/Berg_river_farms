/**
 * A small, consistent icon set (plain stroked shapes, no emoji) used across
 * the app's buttons and chips.
 */
export type IconName =
  | 'pin'
  | 'target'
  | 'ruler'
  | 'layers'
  | 'leaf'
  | 'download'
  | 'print'
  | 'share'
  | 'refresh'
  | 'sparkles'
  | 'chevronDown'
  | 'chevronUp'
  | 'checkCircle'
  | 'alertCircle'
  | 'minusCircle'
  | 'pencil'
  | 'search'
  | 'locate'
  | 'map'
  | 'sprout'

export default function Icon({
  name,
  className = '',
}: {
  name: IconName
  className?: string
}) {
  const common = {
    viewBox: '0 0 24 24',
    width: '1em',
    height: '1em',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    className: `icon ${className}`.trim(),
  }
  switch (name) {
    case 'pin':
      return (
        <svg {...common}>
          <path d="M12 21s7-7.5 7-12a7 7 0 1 0-14 0c0 4.5 7 12 7 12Z" />
          <circle cx="12" cy="9" r="2.3" />
        </svg>
      )
    case 'target':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="3.3" />
          <circle cx="12" cy="12" r="0.6" fill="currentColor" />
        </svg>
      )
    case 'ruler':
      return (
        <svg {...common}>
          <rect x="3" y="7" width="18" height="10" rx="1.5" />
          <path d="M7.5 7v3.2M11.5 7v2M15.5 7v3.2M19.5 7v2" />
        </svg>
      )
    case 'layers':
      return (
        <svg {...common}>
          <path d="m12 3 9 5-9 5-9-5 9-5Z" />
          <path d="m3 13 9 5 9-5" />
        </svg>
      )
    case 'leaf':
      return (
        <svg {...common}>
          <path d="M11 20A7 7 0 0 1 4 13V8a1 1 0 0 1 1-1h5a7 7 0 0 1 7 7v1a5 5 0 0 1-5 5Z" />
          <path d="M5 21c7-1 10-4 11-11" />
        </svg>
      )
    case 'download':
      return (
        <svg {...common}>
          <path d="M12 3v12" />
          <path d="m7 11 5 5 5-5" />
          <path d="M5 21h14" />
        </svg>
      )
    case 'print':
      return (
        <svg {...common}>
          <path d="M6 9V3h12v6" />
          <rect x="6" y="13" width="12" height="8" />
          <path d="M6 13H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-2" />
        </svg>
      )
    case 'share':
      return (
        <svg {...common}>
          <path d="M12 15V3" />
          <path d="m7 8 5-5 5 5" />
          <path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
        </svg>
      )
    case 'refresh':
      return (
        <svg {...common}>
          <path d="M3.5 12a8.5 8.5 0 0 1 14.2-6.3L20 8" />
          <path d="M20 3v5h-5" />
          <path d="M20.5 12a8.5 8.5 0 0 1-14.2 6.3L4 16" />
          <path d="M4 21v-5h5" />
        </svg>
      )
    case 'sparkles':
      return (
        <svg {...common}>
          <path d="M12 3v3.5M12 17.5V21M3 12h3.5M17.5 12H21" />
          <path d="m6.5 6.5 1.8 1.8M15.7 15.7l1.8 1.8M17.5 6.5l-1.8 1.8M8.3 15.7l-1.8 1.8" />
        </svg>
      )
    case 'chevronDown':
      return (
        <svg {...common}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      )
    case 'chevronUp':
      return (
        <svg {...common}>
          <path d="m18 15-6-6-6 6" />
        </svg>
      )
    case 'checkCircle':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="m8 12.5 2.8 2.8L16 9.5" />
        </svg>
      )
    case 'alertCircle':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7.5v5.5" />
          <path d="M12 16.5h.01" />
        </svg>
      )
    case 'pencil':
      return (
        <svg {...common}>
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
        </svg>
      )
    case 'search':
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="6.5" />
          <path d="m20 20-4.2-4.2" />
        </svg>
      )
    case 'locate':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="6.5" />
          <circle cx="12" cy="12" r="2" fill="currentColor" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
        </svg>
      )
    case 'sprout':
      return (
        <svg {...common}>
          <path d="M12 21v-9" />
          <path d="M12 13C12 9 9.5 7 5 7c0 4 2.5 6 7 6Z" />
          <path d="M12 11c0-4 2.5-6.5 7-6.5 0 4.5-2.5 6.5-7 6.5Z" />
        </svg>
      )
    case 'map':
      return (
        <svg {...common}>
          <path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5 9 4Z" />
          <path d="M9 4v13M15 6.5v13" />
        </svg>
      )
    case 'minusCircle':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M8 12h8" />
        </svg>
      )
  }
}
