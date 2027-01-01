import type { ReactNode } from 'react'
import { Tabs } from '@dfragon/ui'
import type { CharacterDetailView } from '#entities/character'
import { CHARACTER_TABS, type CharacterTab, isCharacterTab } from './character-tabs'

const ROOT = 'site-panel section flex flex-col py-0'
// 내용이 아직 없는 탭과 받는 중, 오류 상태가 같은 높이를 차지해 패널이 접히지 않게 한다. 600px 미만에서는 탭 안 모든 표의
// 칸 글자를 12px, 보통 굵기로 맞춘다.
const PANEL =
  'min-h-[360px] text-sm focus-ring-inset max-sm:[&_td]:text-xs max-sm:[&_td]:font-normal max-sm:[&_td_*]:text-xs max-sm:[&_td_*]:font-normal'

function revealSimulatorTab(tab: HTMLElement | null): void {
  const list = tab?.parentElement

  if (list != null) {
    list.scrollLeft = list.scrollWidth
  }
}

export function CharacterTabs({
  tab,
  detail,
  onTabChange,
  simulatorActions,
  simulator
}: {
  tab: CharacterTab
  simulator?: ReactNode
  simulatorActions?: ReactNode
  detail: CharacterDetailView
  onTabChange: (tab: CharacterTab) => void
}): React.JSX.Element {
  function handleValueChange(value: unknown): void {
    if (isCharacterTab(value)) {
      onTabChange(value)
    }
  }

  return (
    <Tabs.Root value={tab} onValueChange={handleValueChange} className={ROOT}>
      <div
        className={
          simulatorActions
            ? 'flex min-w-0 items-center justify-between gap-2 pe-3 max-md:flex-col max-md:items-stretch max-md:pe-0'
            : 'contents'
        }
      >
        <div className="min-w-0 grow">
          <Tabs.List aria-label="캐릭터 정보">
            {CHARACTER_TABS.map(({ id, label }) => (
              <Tabs.Tab
                key={id}
                value={id}
                ref={id === 'simulator' && tab === id ? revealSimulatorTab : undefined}
              >
                {label}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </div>
        {simulatorActions}
      </div>
      {CHARACTER_TABS.map(({ id, Content }) => (
        <Tabs.Panel
          key={id}
          value={id}
          className={id === 'simulator' ? 'bg-web-outer focus-ring-inset' : PANEL}
        >
          {Content !== null ? <Content detail={detail} /> : simulator}
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  )
}

export function CharacterTabsSkeleton(): React.JSX.Element {
  return (
    <div aria-hidden="true" className={ROOT}>
      <div className="flex h-12 shrink-0 items-center gap-6 overflow-hidden border-b border-line px-4 md:px-3">
        {CHARACTER_TABS.map(({ id }) => (
          <span key={id} className="skeleton-text w-[56px]" />
        ))}
      </div>
      <div className={PANEL} />
    </div>
  )
}
