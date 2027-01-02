import { formatNumber } from '@dfragon/lib/number-format'
import {
  BottomSheet,
  Button,
  CloseIcon,
  ConfirmPopover,
  Dialog,
  IconButton,
  Popover,
  Switch,
  Tabs
} from '@dfragon/ui'
import { type ReactNode, useState } from 'react'
import { toScoreView } from '#entities/character'
import { CharacterMetric } from '#widgets/character-table'
import {
  applyBulkReinforce,
  applyDigacy,
  applyFullTune,
  bestAvatarOf,
  computeMetrics,
  type DraftState,
  type SimulatorExample,
  weaponSummaryText
} from './simulator3549.fixture'

export type PresetSlot = {
  readonly slotNo: number
  readonly name: string
  readonly draft: DraftState | null
}

export function initialPresets(example: SimulatorExample): PresetSlot[] {
  const { worn, role } = example
  const full12 = applyFullTune(applyBulkReinforce(worn, '증폭', 12))
  const digacyFull = { ...applyDigacy(full12), avatar: bestAvatarOf(worn.avatar, role) }

  return [
    { slotNo: 1, name: '방어구 12증폭 + 풀조율', draft: full12 },
    { slotNo: 2, name: '디거시 100% + 종결 아바타', draft: digacyFull },
    { slotNo: 3, name: '', draft: null }
  ]
}

function diffToneOf(diff: number): string {
  if (diff > 0) {
    return 'text-game-increase'
  }

  if (diff < 0) {
    return 'text-game-decrease'
  }

  return 'text-fg-subtle'
}

export function ModalFrame({
  title,
  mobile,
  onClose,
  children
}: {
  title: string
  mobile: boolean
  onClose: () => void
  children: ReactNode
}) {
  function handleOpenChange(open: boolean) {
    if (!open) {
      onClose()
    }
  }

  if (mobile) {
    return (
      <BottomSheet open title={title} onOpenChange={handleOpenChange}>
        {children}
      </BottomSheet>
    )
  }

  return (
    <Dialog.Root open onOpenChange={handleOpenChange}>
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

function summarizeColumn(example: SimulatorExample, state: DraftState) {
  const m = computeMetrics(example, state)
  const eqSet =
    example.equipmentSets.find((s) => s.setItemId === state.equipmentSetId)?.setItemName ?? ''
  const oathSet = example.oathSets.find((s) => s.setId === state.oathSetId)?.name ?? ''
  const weapon = state.rows[0]
  const weaponText = weapon ? `${weaponSummaryText(weapon)} (${weapon.kind} +${weapon.level})` : '-'
  const nonWeaponAmp = state.rows.filter((r) => !r.isWeapon && r.kind === '증폭').length
  const avgLevel = Math.round(
    state.rows.filter((r) => !r.isWeapon).reduce((s, r) => s + r.level, 0) / 11
  )
  const switchingText =
    example.role === 'dealer'
      ? `유니크 ${state.uniqueSwitching}, 레전더리 ${state.legendarySwitching}`
      : `Lv. ${state.buffLevel}`
  const avatarText =
    state.avatar.preset === 'best'
      ? '종결 아바타와 엠블렘'
      : `개별 (${state.avatar.platinumTop.replace('플래티넘 엠블렘', '')})`

  const artifactSummary = state.artifacts
    .map((a) => {
      const c = a.choices.find((x) => x.id === a.candidateId)

      return `${a.colorLabel} ${c?.rarityLabel ?? '미착용'}`
    })
    .join(', ')

  return {
    fame: m.fame,
    score: m.score,
    buff: m.buffLevel,
    rows: {
      '장비 세트': eqSet,
      무기: weaponText,
      '방어구, 악세': `증폭 ${nonWeaponAmp}부위, 평균 +${avgLevel}`,
      아티팩트: artifactSummary,
      '서약 세트': `${oathSet} (${state.crystals.filter((c) => c.grade === '태초').length}태초, 진의 ${state.oathUpgrades.length}단계)`,
      '아바타, 엠블렘': avatarText,
      짙편린: switchingText
    } as Record<string, string>
  }
}

export function PresetsModal({
  example,
  worn,
  draft,
  hasUnsavedChanges,
  mobile,
  defaultTab,
  slots,
  onSlots,
  onLoad,
  onClose
}: {
  example: SimulatorExample
  worn: DraftState
  draft: DraftState
  hasUnsavedChanges: boolean
  mobile: boolean
  defaultTab: 'list' | 'compare'
  slots: readonly PresetSlot[]
  onSlots: (next: PresetSlot[]) => void
  onLoad: (saved: DraftState) => void
  onClose: () => void
}) {
  const [onlyDiff, setOnlyDiff] = useState(true)
  const [baseKey, setBaseKey] = useState('worn')
  const { label: scoreLabel } = toScoreView(example.detail.card)
  const metricKind = example.role === 'buffer' ? 'buff' : 'equipment'

  const columns = [
    { key: 'worn', title: '착용 중', state: worn },
    { key: 'current', title: '현재 편집 중', state: draft },
    ...slots
      .filter((s): s is PresetSlot & { draft: DraftState } => s.draft !== null)
      .map((s) => ({ key: `slot-${s.slotNo}`, title: `${s.slotNo}. ${s.name}`, state: s.draft }))
  ].map((col) => ({ ...col, data: summarizeColumn(example, col.state) }))

  const basis = columns.find((c) => c.key === baseKey) ?? columns[0]
  const rowKeys = Object.keys(basis.data.rows).filter((key) => {
    if (!onlyDiff) {
      return true
    }

    const firstVal = columns[0].data.rows[key]

    return columns.some((c) => c.data.rows[key] !== firstVal)
  })

  function saveSlot(slotNo: number) {
    onSlots(
      slots.map((s) =>
        s.slotNo === slotNo ? { ...s, name: s.name || `세팅 ${slotNo}`, draft } : s
      )
    )
  }

  function deleteSlot(slotNo: number) {
    onSlots(slots.map((s) => (s.slotNo === slotNo ? { ...s, name: '', draft: null } : s)))
  }

  return (
    <ModalFrame title="프리셋" mobile={mobile} onClose={onClose}>
      <Tabs.Root defaultValue={defaultTab}>
        <div className="flex items-center justify-between gap-2 pb-3">
          <Tabs.List aria-label="프리셋">
            <Tabs.Tab value="list">저장 목록</Tabs.Tab>
            <Tabs.Tab value="compare">비교</Tabs.Tab>
          </Tabs.List>
        </div>

        <Tabs.Panel value="list" className="flex flex-col gap-2">
          {slots.map((slot) => {
            function loadCurrent() {
              if (slot.draft) {
                onLoad(slot.draft)
              }
            }
            function saveCurrent() {
              saveSlot(slot.slotNo)
            }
            function removeCurrent() {
              deleteSlot(slot.slotNo)
            }

            return (
              <div
                key={slot.slotNo}
                className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-canvas px-3 py-2 text-sm"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <strong className="num text-xs text-fg-subtle">{slot.slotNo}</strong>
                  <span className={slot.draft ? 'font-medium text-fg' : 'text-fg-subtle'}>
                    {slot.draft ? slot.name : '새 슬롯'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {slot.draft ? (
                    <>
                      {hasUnsavedChanges ? (
                        <ConfirmPopover
                          title="편집 중인 내용이 모두 사라집니다. 프리셋을 불러올까요?"
                          confirmLabel="불러오기"
                          onConfirm={loadCurrent}
                        >
                          <Popover.Trigger
                            render={
                              <Button size="sm" variant="primary">
                                불러오기
                              </Button>
                            }
                          />
                        </ConfirmPopover>
                      ) : (
                        <Button size="sm" variant="primary" onClick={loadCurrent}>
                          불러오기
                        </Button>
                      )}
                      <ConfirmPopover
                        title={`${slot.name}에 현재 편집 내용을 덮어쓸까요?`}
                        confirmLabel="덮어쓰기"
                        onConfirm={saveCurrent}
                      >
                        <Popover.Trigger render={<Button size="sm">덮어쓰기</Button>} />
                      </ConfirmPopover>
                      <ConfirmPopover
                        title={`${slot.name} 프리셋을 삭제할까요?`}
                        confirmLabel="삭제"
                        onConfirm={removeCurrent}
                      >
                        <Popover.Trigger
                          render={
                            <Button size="sm" variant="ghost">
                              삭제
                            </Button>
                          }
                        />
                      </ConfirmPopover>
                    </>
                  ) : (
                    <Button size="sm" onClick={saveCurrent}>
                      현재 세팅 저장
                    </Button>
                  )}
                </div>
              </div>
            )
          })}
        </Tabs.Panel>

        <Tabs.Panel value="compare" className="flex flex-col gap-3">
          <div className="flex items-center justify-end gap-2 text-xs text-fg-muted">
            <label className="flex cursor-pointer items-center gap-2">
              <Switch checked={onlyDiff} onCheckedChange={setOnlyDiff} aria-label="차이만 보기" />
              차이만 보기
            </label>
          </div>
          <div className="overflow-x-auto">
            <table className="num w-full min-w-[540px] border-collapse text-xs">
              <thead>
                <tr className="border-b border-line">
                  <th className="w-[104px] py-2 pr-2 text-left text-fg-subtle">항목</th>
                  {columns.map((col) => {
                    function pickBasis() {
                      setBaseKey(col.key)
                    }

                    return (
                      <th key={col.key} className="px-2 py-2 text-left align-bottom">
                        <div className="mb-2 font-semibold text-fg">{col.title}</div>
                        <Button
                          size="sm"
                          variant={basis.key === col.key ? 'primary' : 'secondary'}
                          onClick={pickBasis}
                        >
                          {basis.key === col.key ? '기준' : '기준 선택'}
                        </Button>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-line bg-inset">
                  <th scope="row" className="py-2 pr-2 text-left text-fg-subtle">
                    명성
                  </th>
                  {columns.map((col) => {
                    const diff = col.data.fame - basis.data.fame

                    return (
                      <td key={col.key} className="px-2 py-2">
                        <CharacterMetric kind="fame" value={col.data.fame} />
                        {col.key !== basis.key && (
                          <div className={`text-2xs font-medium ${diffToneOf(diff)}`}>
                            {diff === 0 ? '±0' : formatNumber(diff, { signDisplay: 'always' })}
                          </div>
                        )}
                      </td>
                    )
                  })}
                </tr>
                <tr className="border-b border-line bg-inset">
                  <th scope="row" className="py-2 pr-2 text-left text-fg-subtle">
                    {scoreLabel}
                  </th>
                  {columns.map((col) => {
                    const diff = col.data.score - basis.data.score

                    return (
                      <td key={col.key} className="px-2 py-2">
                        <CharacterMetric kind={metricKind} value={col.data.score} />
                        {col.key !== basis.key && (
                          <div className={`text-2xs font-medium ${diffToneOf(diff)}`}>
                            {diff === 0 ? '±0' : formatNumber(diff, { signDisplay: 'always' })}
                          </div>
                        )}
                      </td>
                    )
                  })}
                </tr>
                {rowKeys.map((key) => (
                  <tr key={key} className="border-b border-line">
                    <th scope="row" className="py-2 pr-2 text-left font-medium text-fg-subtle">
                      {key}
                    </th>
                    {columns.map((col) => {
                      const val = col.data.rows[key]
                      const differs = val !== basis.data.rows[key]

                      return (
                        <td
                          key={col.key}
                          className={`px-2 py-2 ${differs ? 'font-medium text-fg' : 'text-fg-muted'}`}
                        >
                          {val}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Tabs.Panel>
      </Tabs.Root>
    </ModalFrame>
  )
}
