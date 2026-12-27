import { Tooltip } from '@dfragon/ui'
import type { WeeklyCharacter } from '#entities/adventure-guild'

type Warnings = WeeklyCharacter['setupWarnings']

function warningMessage(warning: Warnings[number]): string {
  switch (warning.kind) {
    case 'amplification':
      return `${warning.slotName} 증폭 불일치 (${warning.actualStat} → ${warning.expectedStat})`
    case 'missingEnchant':
      return `${warning.slotName} 마법부여 없음`
    case 'buffCreature':
      return '버프 강화 크리쳐를 장착 중인 크리쳐로 바꾸면 버프 점수가 올라갑니다'
    case 'awakeningCooldown':
      return `1각 쿨타임 감소 VP 미선택 (${warning.skillName})`
  }
}

export function SetupWarnings({ warnings }: { warnings: Warnings }): React.JSX.Element | null {
  if (warnings.length === 0) {
    return null
  }

  const messages = warnings.map(warningMessage)

  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        aria-label="세팅 경고"
        aria-description={messages.join(', ')}
        delay={0}
        closeDelay={0}
        className="flex size-icon-sm shrink-0 cursor-help items-center text-xs text-fg-danger focus-ring"
      >
        <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor" className="size-icon-sm">
          <circle cx="8" cy="7.5" r="6.5" />
          <rect x="7.1" y="3.5" width="1.8" height="5" rx="0.9" fill="white" />
          <circle cx="8" cy="10.75" r="1" fill="white" />
        </svg>
      </Tooltip.Trigger>
      <Tooltip.Popup side="top" sideOffset={6}>
        <ul className="m-0 flex list-none flex-col gap-1 whitespace-normal break-keep p-0 text-left">
          {messages.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      </Tooltip.Popup>
    </Tooltip.Root>
  )
}
