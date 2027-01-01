import { formatNumber } from '@dfragon/lib/number-format'
import { Button, CloseIcon, IconButton, Popover, SlidersIcon, Tabs } from '@dfragon/ui'
import { type ComponentProps, type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { type PackageSettingsProps, usePackageSettingsTabs } from './usePackageSettingsTabs'
import './desktop-settings-bar.css'

const TITLE = '주또주 설정'

export function DesktopSettings({ children, bar }: { children: ReactNode; bar: ReactNode }) {
  const boundary = useRef<HTMLDivElement>(null)
  const [floating, setFloating] = useState(false)
  useLayoutEffect(() => {
    const target = boundary.current
    if (!target) {
      return
    }
    const observer = new IntersectionObserver(() => {
      setFloating(target.getBoundingClientRect().bottom < 0)
    })
    observer.observe(target)

    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    const target = boundary.current
    if (!floating || !target) {
      return
    }

    // 계정별 설정 높이가 달라져도 본문에서 읽던 위치를 유지한다.
    let height = target.getBoundingClientRect().height
    const observer = new ResizeObserver(() => {
      const next = target.getBoundingClientRect().height
      if (next !== height) {
        window.scrollBy({ top: next - height, behavior: 'instant' })
        height = next
      }
    })
    observer.observe(target)

    return () => observer.disconnect()
  }, [floating])

  return (
    <div className="pkg27-desktop-settings" ref={boundary}>
      {children}
      {floating && <div className="pkg27-floating-slot z-sticky">{bar}</div>}
    </div>
  )
}

const renderSettingsTrigger: ComponentProps<typeof Popover.Trigger>['render'] = (
  props,
  { open }
) => (
  <Button
    {...props}
    size="sm"
    variant={open ? 'secondary' : 'primary'}
    aria-label={open ? `${TITLE} 닫기` : TITLE}
  >
    <SlidersIcon className="size-icon-sm" aria-hidden="true" />
    설정
  </Button>
)

const renderCloseButton: ComponentProps<typeof Popover.Close>['render'] = (props) => (
  <IconButton
    {...props}
    size="sm"
    aria-label={`${TITLE} 닫기`}
    icon={<CloseIcon className="size-icon-sm" />}
  />
)

export function DesktopSettingsBar(
  props: PackageSettingsProps & { routeLabel: string; rate: number }
) {
  const { payment, bonus, accountLabel, routeLabel, rate } = props
  const [open, setOpen] = useState(false)
  const { body, activeTab, changeTab, tabList, panels } = usePackageSettingsTabs(props)

  return (
    <div className="pkg27-desktop-bar" role="region" aria-label="주또주 현재 설정">
      <div className="pkg27-desktop-bar-summary">
        <strong className="pkg27-desktop-bar-payment">실결제 {formatNumber(payment)}원</strong>
        {bonus > 0 && (
          <span className="pkg27-desktop-bar-meta">추가 적립 +{formatNumber(bonus)}원</span>
        )}
        <span aria-hidden="true" className="pkg27-desktop-bar-sep" />
        <span className="pkg27-desktop-bar-meta">{accountLabel}</span>
        <span aria-hidden="true" className="pkg27-desktop-bar-sep" />
        <span className="pkg27-desktop-bar-route" title={routeLabel}>
          {routeLabel}
        </span>
        <span aria-hidden="true" className="pkg27-desktop-bar-sep" />
        <span className="pkg27-desktop-bar-meta">100만 골드당 {formatNumber(rate)}원</span>
      </div>

      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger className="shrink-0" render={renderSettingsTrigger} />
        <Popover.Popup
          side="bottom"
          align="end"
          sideOffset={16}
          render={<div className="pkg27-desktop-bar-popup" />}
        >
          <Tabs.Root
            value={activeTab}
            onValueChange={changeTab}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="pkg27-desktop-bar-header">
              <Popover.Title render={<h2 className="text-base font-semibold text-fg" />}>
                {TITLE}
              </Popover.Title>
              <Popover.Close render={renderCloseButton} />
            </div>

            {tabList}
            <div ref={body} className="pkg27-desktop-bar-body">
              {panels}
            </div>
          </Tabs.Root>
        </Popover.Popup>
      </Popover.Root>
    </div>
  )
}
