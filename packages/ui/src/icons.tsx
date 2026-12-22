import type { ReactNode, SVGProps } from 'react'

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'>
export type FillableIconProps = IconProps & { filled?: boolean }

function LineIcon({ children, ...props }: IconProps & { children: ReactNode }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth={1}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  )
}

export function ChevronDownIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon {...props}>
      <path vectorEffect="non-scaling-stroke" d="m6 9 6 6 6-6" />
    </LineIcon>
  )
}

export function ChevronUpIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon {...props}>
      <path vectorEffect="non-scaling-stroke" d="m18 15-6-6-6 6" />
    </LineIcon>
  )
}

export function ChevronLeftIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon {...props}>
      <path vectorEffect="non-scaling-stroke" d="m15 18-6-6 6-6" />
    </LineIcon>
  )
}

export function ChevronRightIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon {...props}>
      <path vectorEffect="non-scaling-stroke" d="m9 18 6-6-6-6" />
    </LineIcon>
  )
}

export function ArrowRightIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon {...props}>
      <path vectorEffect="non-scaling-stroke" d="M4 12h16M14 6l6 6-6 6" />
    </LineIcon>
  )
}

export function CheckIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon {...props}>
      <path vectorEffect="non-scaling-stroke" d="M20 6 9 17l-5-5" />
    </LineIcon>
  )
}

export function CloseIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon {...props}>
      <path vectorEffect="non-scaling-stroke" d="M6 6l12 12M18 6 6 18" />
    </LineIcon>
  )
}

export function MinusIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon {...props}>
      <path vectorEffect="non-scaling-stroke" d="M5 12h14" />
    </LineIcon>
  )
}

export function PlusIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon {...props}>
      <path vectorEffect="non-scaling-stroke" d="M5 12h14M12 5v14" />
    </LineIcon>
  )
}

export function SearchIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon {...props}>
      <circle vectorEffect="non-scaling-stroke" cx="11" cy="11" r="7" />
      <path vectorEffect="non-scaling-stroke" d="m20 20-4-4" />
    </LineIcon>
  )
}

export function WarningIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon {...props}>
      <path vectorEffect="non-scaling-stroke" d="M12 3 22 20H2L12 3ZM12 9v6M12 17v1" />
    </LineIcon>
  )
}

export function RefreshIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon {...props}>
      <path
        vectorEffect="non-scaling-stroke"
        d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"
      />
      <path vectorEffect="non-scaling-stroke" d="M21 3v5h-5" />
      <path
        vectorEffect="non-scaling-stroke"
        d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"
      />
      <path vectorEffect="non-scaling-stroke" d="M8 16H3v5" />
    </LineIcon>
  )
}

export function ExternalLinkIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon {...props}>
      <path vectorEffect="non-scaling-stroke" d="M14 4h6v6M20 4 10 14M18 14v6H4V6h6" />
    </LineIcon>
  )
}

export function CopyIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon {...props}>
      <rect vectorEffect="non-scaling-stroke" x="9" y="9" width="12" height="12" />
      <path vectorEffect="non-scaling-stroke" d="M15 5V3H3v12h2" />
    </LineIcon>
  )
}

export function ViewfinderIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path vectorEffect="non-scaling-stroke" d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5" />
      <circle vectorEffect="non-scaling-stroke" cx="12" cy="12" r="3" />
    </LineIcon>
  )
}

export function MonitorIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon {...props}>
      <rect vectorEffect="non-scaling-stroke" x="3" y="4" width="18" height="12" rx="1.5" />
      <path vectorEffect="non-scaling-stroke" d="M8 20h8M12 16v4" />
    </LineIcon>
  )
}

export function SunIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle vectorEffect="non-scaling-stroke" cx="12" cy="12" r="4" />
      <path
        vectorEffect="non-scaling-stroke"
        d="M12 2v2M12 20v2M2 12h2M20 12h2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"
      />
    </LineIcon>
  )
}

export function MoonIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon {...props}>
      <path
        vectorEffect="non-scaling-stroke"
        d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"
      />
    </LineIcon>
  )
}

export function HeartIcon({ filled = false, ...props }: FillableIconProps): React.JSX.Element {
  return (
    <LineIcon
      fill={filled ? 'currentColor' : 'none'}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path
        vectorEffect="non-scaling-stroke"
        d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7z"
      />
    </LineIcon>
  )
}

export function PinIcon({ filled = false, ...props }: FillableIconProps): React.JSX.Element {
  return (
    <LineIcon fill={filled ? 'currentColor' : 'none'} {...props}>
      <g transform="translate(-1.4 1.4) rotate(45 12 12)">
        <path vectorEffect="non-scaling-stroke" d="M9 3h6v7l3 4H6l3-4z" />
        <path vectorEffect="non-scaling-stroke" d="M8 3h8M12 14v7" />
      </g>
    </LineIcon>
  )
}

export function HomeIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path
        vectorEffect="non-scaling-stroke"
        d="M3 10.5L12 3L21 10.5M6 8V19.5A1.5 1.5 0 0 0 7.5 21H16.5A1.5 1.5 0 0 0 18 19.5V8M10 21V15A1 1 0 0 1 11 14H13A1 1 0 0 1 14 15V21"
      />
    </LineIcon>
  )
}

export function FilterIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path vectorEffect="non-scaling-stroke" d="M3.5 4H20.5L14 12V18L10 20V12Z" />
    </LineIcon>
  )
}

export function AdventureIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path
        vectorEffect="non-scaling-stroke"
        d="M5.5 7.5A3 3 0 1 0 11.5 7.5A3 3 0 1 0 5.5 7.5ZM3 20V18.5A4.5 4.5 0 0 1 7.5 14H9.5A4.5 4.5 0 0 1 14 18.5V20M14.25 8.5A2.5 2.5 0 1 0 19.25 8.5A2.5 2.5 0 1 0 14.25 8.5ZM16 14.5H17A4 4 0 0 1 21 18.5V20"
      />
    </LineIcon>
  )
}

export function SimulatorIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path
        vectorEffect="non-scaling-stroke"
        d="M8 13L16.5 4.5L20.5 3.5L19.5 7.5L11 16M6 11L13 18M9.5 14.5L4.5 19.5M3.5 18.5L5.5 20.5"
      />
    </LineIcon>
  )
}

export function EnchantIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path
        vectorEffect="non-scaling-stroke"
        d="M15.5 3.5Q15.5 8.5 20.5 8.5Q15.5 8.5 15.5 13.5Q15.5 8.5 10.5 8.5Q15.5 8.5 15.5 3.5ZM4 20L14.25 9.75M7 5V8M5.5 6.5H8.5M18.5 15.5V18.5M17 17H20"
      />
    </LineIcon>
  )
}

export function EnchantStatusIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path
        vectorEffect="non-scaling-stroke"
        d="M6 6H15A2 2 0 0 1 17 8V19A2 2 0 0 1 15 21H6A2 2 0 0 1 4 19V8A2 2 0 0 1 6 6ZM7 6V5A2 2 0 0 1 9 3H18A2 2 0 0 1 20 5V16A2 2 0 0 1 18 18H17M7.5 13.5L9.75 16L13.75 11"
      />
    </LineIcon>
  )
}

export function EpicSoulIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path
        vectorEffect="non-scaling-stroke"
        d="M12.5 3C14 7.5 18.5 9.5 18.5 14.5A6.5 6.5 0 0 1 5.5 14.5C5.5 12 6 10.2 7 9C7.2 10.8 8.5 12 9.5 12C10.8 12 10.5 6.5 12.5 3Z"
      />
    </LineIcon>
  )
}

export function SoulPriceIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path
        vectorEffect="non-scaling-stroke"
        d="M7 4H17L21 9.5L12 20L3 9.5ZM3 9.5H21M7 4L8.5 9.5L12 20L15.5 9.5L17 4"
      />
    </LineIcon>
  )
}

export function FameIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path
        vectorEffect="non-scaling-stroke"
        d="M4 4V20H20M7.5 15.5L11 11.5L14.5 14L19.5 7.5M16.5 7.5H19.5V10.5"
      />
    </LineIcon>
  )
}

export function BlogIcon(props: IconProps): React.JSX.Element {
  return (
    <LineIcon strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path
        vectorEffect="non-scaling-stroke"
        d="M7 3H14L19 8V19A2 2 0 0 1 17 21H7A2 2 0 0 1 5 19V5A2 2 0 0 1 7 3ZM14 3V7A1 1 0 0 0 15 8H19M8.5 12H15.5M8.5 16H13.5"
      />
    </LineIcon>
  )
}
