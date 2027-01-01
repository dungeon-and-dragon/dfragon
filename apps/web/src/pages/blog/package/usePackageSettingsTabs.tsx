import { Tabs } from '@dfragon/ui'
import { type ReactNode, useRef, useState } from 'react'

export type PackageSettingsProps = {
  payment: number
  accountLabel: string
  purchase: ReactNode
  coupons?: ReactNode
  paymentOptions?: ReactNode
  rewards: ReactNode
}

export function usePackageSettingsTabs({
  purchase,
  coupons,
  paymentOptions,
  rewards
}: PackageSettingsProps) {
  const [tab, setTab] = useState('purchase')
  const body = useRef<HTMLDivElement>(null)
  const tabs = [
    { value: 'purchase', label: '구매 조건', content: purchase },
    { value: 'coupons', label: '쿠폰', content: coupons },
    { value: 'payment', label: '결제', content: paymentOptions },
    { value: 'rewards', label: '보유 보상', content: rewards }
  ].filter((item) => item.content !== undefined)
  const activeTab = tabs.some((item) => item.value === tab) ? tab : 'purchase'

  function resetScroll() {
    if (body.current) {
      body.current.scrollTop = 0
    }
  }

  function changeTab(value: unknown) {
    if (typeof value === 'string' && tabs.some((item) => item.value === value)) {
      resetScroll()
      setTab(value)
    }
  }

  const tabList = (
    <Tabs.List aria-label="주또주 설정 항목" render={<div className="shrink-0 px-1" />}>
      {tabs.map((item) => (
        <Tabs.Tab key={item.value} value={item.value}>
          {item.label}
        </Tabs.Tab>
      ))}
    </Tabs.List>
  )
  const panels = (
    <>
      {tabs.map((item) => (
        <Tabs.Panel key={item.value} value={item.value} keepMounted className="focus-ring-inset">
          <div className="grid gap-4 p-4 text-sm">{item.content}</div>
        </Tabs.Panel>
      ))}
    </>
  )

  return { body, activeTab, changeTab, tabList, panels }
}
