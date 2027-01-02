import { AVATAR_SLOT_LABELS } from '@dfragon/lib/avatar-look'
import { formatNumber } from '@dfragon/lib/number-format'
import { BottomSheet, Button, CloseIcon, Dialog, IconButton } from '@dfragon/ui'
import { type ReactNode, useState } from 'react'
import { ClipboardCopyButton } from '#shared/ui/ClipboardCopyButton'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import {
  avatarPresetNameOf,
  BEST_AVATAR_PRESET
} from '#pages/character-simulator/model/simulator-avatar'
import type {
  SimulatorDifference,
  simulatorDiffOf
} from '#pages/character-simulator/model/simulator-diff'
import {
  encodeChanges,
  type RestoreContext
} from '#pages/character-simulator/model/simulator-share'
import type { SimulatorChanges } from '#pages/character-simulator/model/simulator-draft'

type Diff = ReturnType<typeof simulatorDiffOf>

function comparison(entry: SimulatorDifference, context: RestoreContext, side: 'before' | 'after') {
  switch (entry.kind) {
    case 'item':
    case 'slotItem':
    case 'crystal':
    case 'oathBody':
      return entry[side].itemName
    case 'reinforce': {
      const { amplified, reinforce } = entry[side]

      return `${amplified ? '증폭' : '강화'} +${formatNumber(reinforce)}`
    }
    case 'enchant':
      return entry[side].map((option) => option.label).join(', ') || null
    case 'equipmentSet':
      return context.equipmentSet.sets.find((set) => set.setItemId === entry[side])?.setItemName
    case 'oathSet':
      return context.wornOath.sets.find((set) => set.setId === entry[side])?.name
    case 'avatarPreset':
      return avatarPresetNameOf(entry[side] === BEST_AVATAR_PRESET ? BEST_AVATAR_PRESET : null)
    case 'oathUpgrade': {
      const selections = entry[side] ?? []
      if (entry.before?.length !== entry.after?.length) {
        return formatNumber(selections.length)
      }
      const other = side === 'before' ? entry.after : entry.before

      return selections
        .filter(({ option }, index) => option !== other?.[index]?.option)
        .map(({ option }) => option)
        .join(', ')
    }
    case 'tune': {
      const stage = entry[side]
      if (stage === 'complete') {
        return '완료'
      }

      return formatNumber(stage)
    }
    case 'legendarySwitching':
      if (side === 'after') {
        return `${formatNumber(entry.after)} (수치 미정)`
      }

      return formatNumber(entry.before)
    case 'artifact':
    case 'avatarEmblem':
    case 'buffPlatinum':
      if (side === 'after' && entry.pending) {
        return `${entry.after} (수치 미정)`
      }

      return entry[side]
    case 'oathSetOption':
      return entry[side]
    default: {
      const value = entry[side]

      if (value === null) {
        return null
      }

      return formatNumber(value)
    }
  }
}

function changeLabel(entry: SimulatorDifference, context: RestoreContext) {
  if ('slotId' in entry) {
    const row = context.wornRows.find(
      (row) => row.kind === 'equipment' && row.slot.slotId === entry.slotId
    )
    const label = row?.kind === 'equipment' ? row.slot.slotName : null
    const field = {
      item: '장비',
      reinforce: '',
      enchant: '마법부여',
      tune: '조율',
      potency: '정밀도',
      release: '개방률'
    }

    return `${label ?? entry.slotId} ${field[entry.kind]}`.trim()
  }

  if ('displayNo' in entry) {
    return `결정 ${formatNumber(entry.displayNo)}${entry.kind === 'crystalTune' ? ' 조율' : ''}`
  }

  if (entry.kind === 'slotItem') {
    return { title: '칭호', creature: '크리쳐', aura: '오라' }[entry.category]
  }

  if (entry.kind === 'avatarEmblem') {
    const slot = AVATAR_SLOT_LABELS[entry.avatarSlotId]
    if (entry.platinum) {
      return `${slot} 플래티넘`
    }

    return `${slot} 엠블렘 ${formatNumber(entry.socketNo)}`
  }

  if (entry.kind === 'buffPlatinum') {
    return { JACKET: '버프강화 상의 플래티넘', PANTS: '버프강화 하의 플래티넘' }[entry.avatarSlotId]
  }

  if (entry.kind === 'artifact') {
    return { RED: '레드 아티팩트', BLUE: '블루 아티팩트', GREEN: '그린 아티팩트' }[entry.color]
  }

  return {
    equipmentSet: '장비 세트',
    avatarPreset: '아바타',
    oathSet: '서약 세트',
    oathSetOption: '서약 옵션',
    oathBody: '서약',
    oathUpgrade: context.wornOath.upgrade?.title ?? '진의',
    buffLevel: '버프 강화',
    switchingEquipment: '짙편린',
    legendarySwitching: '레전더리 짙편린'
  }[entry.kind]
}

function ChangeSummary({ diff, context }: { diff: Diff; context: RestoreContext }) {
  const { gold, currencies, unknown } = diff.cost

  return (
    <div className="flex flex-col gap-4 text-sm">
      {(
        [
          ['직접 변경', diff.direct],
          ['자동 변경', diff.automatic]
        ] as const
      ).map(
        ([title, entries]) =>
          entries.length > 0 && (
            <div key={title}>
              <h3 className="section-title">
                {title} {formatNumber(entries.length)}
              </h3>
              {entries.map((entry) => {
                const label = changeLabel(entry, context)
                const key =
                  entry.kind === 'avatarEmblem'
                    ? `${entry.kind}:${entry.avatarSlotId}:${entry.socketNo}`
                    : label

                return (
                  <div
                    key={key}
                    className="grid grid-cols-[1fr_1.5fr_1.5fr] gap-2 border-b border-line py-2"
                  >
                    <strong>
                      {label}
                      {'reason' in entry && (
                        <span className="block text-xs text-fg-muted">
                          {entry.reason === 'set' ? '세트' : '축성'}
                        </span>
                      )}
                    </strong>
                    <del className="text-fg-muted">
                      {comparison(entry, context, 'before') ?? MISSING_VALUE}
                    </del>
                    <span>{comparison(entry, context, 'after') ?? MISSING_VALUE}</span>
                  </div>
                )
              })}
            </div>
          )
      )}
      <div className="num flex flex-wrap gap-3">
        <strong>확인된 골드 소계 {formatNumber(gold)} 골드</strong>
        {currencies.map(({ currencyName, count }) => (
          <span key={currencyName}>
            별도 재화 {currencyName} {formatNumber(count)}개
          </span>
        ))}
        {unknown > 0 && <span>가격 미확인 {formatNumber(unknown)}건</span>}
      </div>
    </div>
  )
}

function shareUrl(changes: SimulatorChanges) {
  if (typeof window === 'undefined') {
    return ''
  }
  const url = new URL(window.location.href)
  const saved = encodeChanges(changes)
  if (saved === undefined) {
    url.searchParams.delete('changes')
  } else {
    url.searchParams.set('changes', saved)
  }

  return url.href
}

export function SimulatorActions({
  context,
  changes,
  dirty,
  diff,
  narrow,
  onUndo,
  onReset,
  presets
}: {
  context: RestoreContext
  changes: SimulatorChanges
  dirty: boolean
  diff: Diff
  narrow: boolean
  onUndo: (() => void) | undefined
  onReset: () => void
  presets: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const count = diff.direct.length + diff.automatic.length
  const title = `변경 ${formatNumber(count)}`
  const showChanges = () => setOpen(true)
  const content = <ChangeSummary diff={diff} context={context} />

  return (
    <div className="flex items-center gap-2 max-md:justify-between max-md:gap-0 max-md:px-2 max-md:pb-2 max-md:[&_.btn]:px-2 max-md:[&_.btn]:text-xs">
      {presets}
      <Button size="sm" variant="ghost" disabled={!count} onClick={showChanges}>
        {title}
      </Button>
      <Button size="sm" variant="ghost" disabled={!onUndo} onClick={onUndo}>
        되돌리기
      </Button>
      <Button size="sm" variant="ghost" disabled={!dirty} onClick={onReset}>
        초기화
      </Button>
      <ClipboardCopyButton
        label="공유"
        text={shareUrl(changes)}
        successMessage="링크가 복사되었어요"
      />
      {open && (
        <SimulatorWindow title={title} narrow={narrow} onOpenChange={setOpen}>
          {content}
        </SimulatorWindow>
      )}
    </div>
  )
}

export function SimulatorWindow({
  title,
  narrow,
  onOpenChange,
  children
}: {
  title: string
  narrow: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
}) {
  if (narrow) {
    return (
      <BottomSheet title={title} open onOpenChange={onOpenChange}>
        {children}
      </BottomSheet>
    )
  }

  return (
    <Dialog.Root open onOpenChange={onOpenChange}>
      <Dialog.Popup>
        <div className="flex max-h-[85dvh] w-[min(820px,92vw)] flex-col gap-4 overflow-auto p-6">
          <header className="flex items-center justify-between">
            <Dialog.Title className="section-title">{title}</Dialog.Title>
            <Dialog.Close
              render={<IconButton aria-label="닫기" icon={<CloseIcon />} size="sm" />}
            />
          </header>
          {children}
        </div>
      </Dialog.Popup>
    </Dialog.Root>
  )
}
