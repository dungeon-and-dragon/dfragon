import {
  Button,
  Checkbox,
  ChipGroup,
  NumberField,
  Tabs,
  TextField,
  TextFieldInput
} from '@dfragon/ui'
import { type ChangeEvent, type FormEvent, type MouseEvent, useState } from 'react'
import { formatCount, ItemIcon } from '#entities/character'
import { serverOptions } from '#shared/config/server-options'
import { ServerSelect } from '#shared/ui/ServerSelect'
import { CHARACTER_EQUIPMENT, MATERIAL_ITEMS, type MaterialIconItem } from './items'
import {
  type PriceInputs,
  pricesOf,
  type Prices,
  priceTextOf,
  CUBES_PER_CRYSTAL,
  ticketPricesOf
} from './prices'
import { Results } from './Results'

export type Mode = '증폭' | '강화'

export type ModeState = {
  kind: '무기' | '방어구'
  current: number
  goal: number
}

export type Preview =
  | '증폭'
  | '강화'
  | '강화 방어구'
  | '내 캐릭터'
  | '시세 로딩'
  | '매물 없음'
  | '조회 실패'
  | '검색 결과 없음'

function activeTargetsOf(mode: Mode, state: ModeState, targets: readonly number[] | null) {
  const equipment: ModeState[] = targets
    ? CHARACTER_EQUIPMENT.map((item, i) => ({
        kind: item.slotId === 'WEAPON' ? '무기' : '방어구',
        current: item.current,
        goal: targets[i] ?? item.current
      }))
    : [state]
  const active = equipment.filter((item) => item.current < item.goal)

  if (active.length === 0) {
    return null
  }

  const weapon = active.find((item) => item.kind === '무기')
  const safeWeapon = mode === '강화' && weapon !== undefined && weapon.goal <= 12
  const goals = active.map((item) => item.goal)

  return {
    count: active.length,
    slots: active,
    weapon,
    safeWeapon,
    minCurrent: Math.min(...active.map((item) => item.current)),
    minGoal: Math.min(...goals),
    maxGoal: Math.max(...goals)
  }
}

export type ActiveTargets = ReturnType<typeof activeTargetsOf>

function CharacterEquipment({
  defaultGoal,
  targets,
  onTargetsChange
}: {
  defaultGoal: number
  targets: readonly number[]
  onTargetsChange: (next: number[]) => void
}) {
  const [goal, setGoal] = useState(defaultGoal)

  function applyGoal() {
    onTargetsChange(CHARACTER_EQUIPMENT.map((item) => Math.max(item.current, goal)))
  }

  function changeTarget(index: number) {
    return (value: number) => onTargetsChange(targets.with(index, value))
  }

  return (
    <section className="site-panel">
      <div className="flex items-center justify-between gap-2 p-4">
        <h2 className="m-0 text-base font-semibold">캐릭터1</h2>
        <div className="flex items-center gap-2">
          <span className="text-xs text-fg-muted">일괄 목표</span>
          <NumberField
            aria-label="일괄 목표"
            min={0}
            max={15}
            value={goal}
            onValueChange={setGoal}
          />
          <Button size="sm" onClick={applyGoal}>
            적용
          </Button>
        </div>
      </div>
      <table className="table">
        <thead>
          <tr>
            <th>부위</th>
            <th className="table-num">현재</th>
            <th className="table-num">목표</th>
          </tr>
        </thead>
        <tbody>
          {CHARACTER_EQUIPMENT.map((item, i) => (
            <tr key={item.slotId}>
              <td>
                <span className="flex items-center gap-2">
                  <ItemIcon itemId={item.itemId} rarity={item.rarity} size="sm" />
                  <span>{item.slot}</span>
                </span>
              </td>
              <td className="table-num">+{item.current}</td>
              <td className="table-num">
                <NumberField
                  aria-label={`${item.slot} 목표`}
                  min={item.current}
                  max={15}
                  value={targets[i] ?? item.current}
                  onValueChange={changeTarget(i)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function Stepper({
  label,
  value,
  onValueChange,
  min = 0
}: {
  label: string
  value: number
  onValueChange: (value: number) => void
  min?: number
}) {
  return (
    <div className="grid gap-2">
      <span className="field-label">{label}</span>
      <NumberField
        aria-label={label}
        min={min}
        max={15}
        value={value}
        onValueChange={onValueChange}
      />
    </div>
  )
}

function choices<T extends string>(labels: readonly T[]) {
  return labels.map((label) => ({ label, value: label }))
}

function Equipment({ state, onChange }: { state: ModeState; onChange: (next: ModeState) => void }) {
  function changeKind(kind: ModeState['kind']) {
    onChange({ ...state, kind })
  }

  function changeCurrent(current: number) {
    onChange({ ...state, current, goal: Math.max(current, state.goal) })
  }

  function changeGoal(goal: number) {
    onChange({ ...state, goal })
  }

  return (
    <section className="site-panel grid gap-4 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-base font-semibold">장비</h2>
        <ChipGroup
          aria-label="장비"
          items={choices(['무기', '방어구'] as const)}
          value={state.kind}
          onValueChange={changeKind}
        />
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        <Stepper label="현재" value={state.current} onValueChange={changeCurrent} />
        <Stepper label="목표" value={state.goal} min={state.current} onValueChange={changeGoal} />
      </div>
    </section>
  )
}

const BONUSES = ['코스튬', '강화의 비밀', '칭호'] as const
type Bonus = (typeof BONUSES)[number]

function ReinforceOptions({
  selected,
  onChange
}: {
  selected: readonly Bonus[]
  onChange: (next: Bonus[]) => void
}) {
  function changeBonus(bonus: Bonus) {
    return (checked: boolean) => {
      onChange(checked ? [...selected, bonus] : selected.filter((value) => value !== bonus))
    }
  }

  return (
    <section className="site-panel grid gap-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-base font-semibold">성공 확률 보정</h2>
        <strong className="num text-signal">일반 강화 +{selected.length}%p</strong>
      </div>
      <div className="flex flex-wrap gap-3">
        {BONUSES.map((bonus) => (
          <label key={bonus} className="flex items-center gap-1">
            <Checkbox checked={selected.includes(bonus)} onCheckedChange={changeBonus(bonus)} />
            {bonus}
          </label>
        ))}
      </div>
    </section>
  )
}

function PriceComparison({ prices }: { prices: Prices }) {
  const options = [
    { item: MATERIAL_ITEMS.contradiction, count: 1, amount: prices.direct },
    { item: MATERIAL_ITEMS.clearCube, count: CUBES_PER_CRYSTAL, amount: prices.exchange }
  ]

  return (
    <div className="grid gap-2 border-t border-line pt-3 text-xs" aria-live="polite">
      {options.map(({ item, count, amount }) => {
        const recommended =
          amount !== null && amount === prices.crystal && prices.direct !== prices.exchange

        return (
          <div key={item.key} className="flex flex-wrap items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1">
              {item.name} {formatCount(count)}개
              {recommended && (
                <span className="badge bg-canvas font-semibold text-signal">추천</span>
              )}
            </span>
            <strong className="num">
              {amount !== null ? `${formatCount(amount)} 골드` : '미확인'}
            </strong>
          </div>
        )
      })}
    </div>
  )
}

function AuctionPrices({
  preview,
  mode,
  active,
  tickets,
  inputs,
  prices,
  onChange
}: {
  preview: Preview
  mode: Mode
  active: ActiveTargets
  tickets: readonly MaterialIconItem[]
  inputs: PriceInputs
  prices: Prices
  onChange: (next: PriceInputs) => void
}) {
  function changePrice(item: MaterialIconItem) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      onChange({ ...inputs, [item.key]: event.currentTarget.value })
    }
  }

  const reinforce = mode === '강화'
  const items: MaterialIconItem[] = reinforce
    ? [
        MATERIAL_ITEMS.clearCube,
        ...(active?.safeWeapon ? [MATERIAL_ITEMS.ryanCore] : []),
        MATERIAL_ITEMS.equipmentProtection
      ]
    : [
        MATERIAL_ITEMS.contradiction,
        MATERIAL_ITEMS.clearCube,
        MATERIAL_ITEMS.harmony,
        MATERIAL_ITEMS.amplifyProtection,
        MATERIAL_ITEMS.purification
      ]
  items.push(...tickets)

  const loading = preview === '시세 로딩'

  return (
    <section className="site-panel grid gap-3 p-4" aria-busy={loading}>
      <div className="flex items-center justify-between">
        <h2 className="m-0 text-base font-semibold">경매장 단가</h2>
        <span className="text-xs text-fg-muted">골드</span>
      </div>
      {items.map((item) => (
        <div key={item.key} className="grid grid-cols-2 items-center gap-2">
          <span className="flex min-w-0 items-center gap-2">
            <ItemIcon itemId={item.itemId} rarity={item.rarity} size="sm" />
            <span className="truncate">{item.name}</span>
          </span>
          {loading ? (
            <span className="skeleton h-control-sm rounded-control" />
          ) : (
            <TextField size="sm">
              <TextFieldInput
                aria-label={`${item.name} 단가`}
                inputMode="numeric"
                value={priceTextOf(item, inputs)}
                onChange={changePrice(item)}
                placeholder="매물 없음"
              />
            </TextField>
          )}
        </div>
      ))}
      {!reinforce && !loading && <PriceComparison prices={prices} />}
    </section>
  )
}

function initialModeOf(preview: Preview): Mode {
  if (preview === '강화' || preview === '강화 방어구') {
    return '강화'
  }

  return '증폭'
}

export function Calculator({ preview }: { preview: Preview }) {
  const [server, setServer] = useState('cain')
  const [open, setOpen] = useState(false)
  const [character, setCharacter] = useState(preview === '내 캐릭터')
  const [mode, setMode] = useState<Mode>(() => initialModeOf(preview))
  const [preset, setPreset] = useState('평상시')
  const [bonuses, setBonuses] = useState<Bonus[]>(['강화의 비밀', '칭호'])
  const [inputs, setInputs] = useState<PriceInputs>({})
  const prices = pricesOf(inputs)
  const [amplifyState, setAmplifyState] = useState<ModeState>(() => ({
    kind: '방어구',
    current: 0,
    goal: 11
  }))
  const [reinforceState, setReinforceState] = useState<ModeState>(() => ({
    kind: preview === '강화 방어구' ? '방어구' : '무기',
    current: 10,
    goal: 12
  }))
  const [amplifyTargets, setAmplifyTargets] = useState<number[]>(() =>
    CHARACTER_EQUIPMENT.map((item) => Math.max(item.current, 11))
  )
  const [reinforceTargets, setReinforceTargets] = useState<number[]>(() =>
    CHARACTER_EQUIPMENT.map((item) => Math.max(item.current, 12))
  )

  const failed = preview === '조회 실패'
  const empty = preview === '검색 결과 없음'
  const [name, setName] = useState(character || failed || empty ? '캐릭터1' : '')

  function loadCharacter(event: FormEvent) {
    event.preventDefault()
    setCharacter(true)
  }

  function changeName(event: ChangeEvent<HTMLInputElement>) {
    setName(event.currentTarget.value)
  }

  function resetCharacter(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault()
    setCharacter(false)
  }

  function changeMode(value: unknown) {
    if (value === '증폭' || value === '강화') {
      setMode(value)
    }
  }

  function renderPanel(panelMode: Mode) {
    const isReinforce = panelMode === '강화'
    const state = isReinforce ? reinforceState : amplifyState
    const setState = isReinforce ? setReinforceState : setAmplifyState
    const targets = isReinforce ? reinforceTargets : amplifyTargets
    const setTargets = isReinforce ? setReinforceTargets : setAmplifyTargets
    const active = activeTargetsOf(panelMode, state, character ? targets : null)
    const tickets = ticketPricesOf(panelMode, active, inputs, preview === '매물 없음')

    return (
      <div className="grid items-start gap-4 min-[1080px]:grid-cols-[minmax(22rem,2fr)_minmax(0,3fr)]">
        <div className="site-panels min-w-0">
          {character ? (
            <CharacterEquipment
              key={panelMode}
              defaultGoal={isReinforce ? 12 : 11}
              targets={targets}
              onTargetsChange={setTargets}
            />
          ) : (
            <Equipment state={state} onChange={setState} />
          )}
          {isReinforce ? (
            <ReinforceOptions selected={bonuses} onChange={setBonuses} />
          ) : (
            <section className="site-panel flex flex-wrap items-center justify-between gap-2 p-4">
              <h2 className="m-0 text-base font-semibold">이벤트</h2>
              <ChipGroup
                aria-label="이벤트"
                items={choices(['평상시', '증폭 이벤트'] as const)}
                value={preset}
                onValueChange={setPreset}
              />
            </section>
          )}
          <AuctionPrices
            preview={preview}
            mode={panelMode}
            active={active}
            tickets={tickets.items}
            inputs={inputs}
            prices={prices}
            onChange={setInputs}
          />
        </div>
        <Results
          prices={prices}
          ticketAmount={tickets.amount}
          bonus={bonuses.length}
          preview={preview}
          mode={panelMode}
          state={character ? null : state}
          active={active}
        />
      </div>
    )
  }

  return (
    <Tabs.Root value={mode} onValueChange={changeMode} className="site-panels">
      <div className="site-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <h1 className="m-0 text-xl font-semibold">강화, 증폭 기댓값 계산기</h1>
          <form className="flex min-w-0 items-center gap-2 max-md:w-full" onSubmit={loadCharacter}>
            <ServerSelect
              label="서버"
              value={server}
              options={serverOptions}
              open={open}
              onOpenChange={setOpen}
              onValueChange={setServer}
            />
            <TextField size="sm">
              <TextFieldInput
                aria-label="캐릭터명"
                placeholder="캐릭터명"
                value={name}
                onChange={changeName}
              />
            </TextField>
            {character ? (
              <Button type="button" size="sm" onClick={resetCharacter}>
                직접 입력
              </Button>
            ) : (
              <Button type="submit" size="sm" variant="primary" disabled={!name.trim()}>
                불러오기
              </Button>
            )}
          </form>
        </div>
        {!character && (failed || empty) && (
          <div className={failed ? 'px-4 pb-4 text-fg-danger' : 'px-4 pb-4 text-fg-muted'}>
            {failed ? '캐릭터를 불러오지 못했어요' : '검색 결과가 없어요'}
          </div>
        )}
        <Tabs.List aria-label="계산기">
          <Tabs.Tab value="증폭">증폭</Tabs.Tab>
          <Tabs.Tab value="강화">강화</Tabs.Tab>
        </Tabs.List>
      </div>
      <Tabs.Panel value="증폭" className="focus-ring-inset">
        {renderPanel('증폭')}
      </Tabs.Panel>
      <Tabs.Panel value="강화" className="focus-ring-inset">
        {renderPanel('강화')}
      </Tabs.Panel>
    </Tabs.Root>
  )
}
