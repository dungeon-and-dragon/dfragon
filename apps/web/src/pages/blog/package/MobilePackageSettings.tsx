import { formatNumber } from '@dfragon/lib/number-format'
import { BottomSheet, SlidersIcon, Tabs } from '@dfragon/ui'
import { useId, useRef, useState } from 'react'
import { type PackageSettingsProps, usePackageSettingsTabs } from './usePackageSettingsTabs'

const TITLE = '주또주 설정'

export function MobilePackageSettings(props: PackageSettingsProps) {
  const { payment, bonus, accountLabel } = props
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const summaryId = useId()
  const { body, activeTab, changeTab, tabList, panels } = usePackageSettingsTabs(props)

  function show() {
    changeTab('purchase')
    setOpen(true)
  }

  function finalFocus() {
    return trigger.current
  }

  return (
    <Tabs.Root value={activeTab} onValueChange={changeTab}>
      <button
        type="button"
        ref={trigger}
        aria-label={TITLE}
        aria-describedby={summaryId}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="amplify-settings-bar focus-ring-inset cursor-pointer text-left text-sm"
        onClick={show}
      >
        <span id={summaryId} className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
          <strong className="num font-semibold whitespace-nowrap">
            실결제 {formatNumber(payment)}원
          </strong>
          <span className="text-xs whitespace-nowrap text-fg-muted">{accountLabel}</span>
          {bonus > 0 && (
            <span className="text-xs whitespace-nowrap text-fg-muted">
              추가 적립 +{formatNumber(bonus)}원
            </span>
          )}
        </span>
        <span className="btn btn-primary btn-sm shrink-0">
          <SlidersIcon className="size-icon-md" aria-hidden="true" />
          설정
        </span>
      </button>

      <BottomSheet
        title={TITLE}
        titleActions={
          <span className="num self-center text-sm font-semibold" aria-live="polite">
            실결제 {formatNumber(payment)}원
          </span>
        }
        open={open}
        onOpenChange={setOpen}
        finalFocus={finalFocus}
        bodyRef={body}
        bodyPadding="none"
        fixedContent={tabList}
      >
        {panels}
      </BottomSheet>
    </Tabs.Root>
  )
}
