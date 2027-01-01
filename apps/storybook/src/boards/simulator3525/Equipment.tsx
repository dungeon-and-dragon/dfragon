import { Button, Checkbox, NumberField, type CheckboxProps } from '@dfragon/ui'
import { EnchantLines, ItemIcon, type ItemView, tuneNumeral } from '#entities/character'
import { useRef, useState } from 'react'
import { Choice, Segments } from './Controls'
import { ARMOR, EMPTY, type EditProps, type Row, rowValue, type Scene } from './simulator.fixture'

function ItemPicker({
  row,
  change
}: {
  row: { slot: string; item: string; items: ItemView[] }
  change: (item: string) => void
}) {
  const item = row.items.find((i) => i.itemName === row.item)

  return (
    <div className="sim-item">
      <ItemIcon itemId={item?.itemId ?? null} rarity={item?.rarity ?? null} />
      <Choice
        label={`${row.slot} 교체`}
        value={row.item}
        options={row.items.map((i) => i.itemName ?? EMPTY)}
        change={change}
      />
    </div>
  )
}

function Reinforce({
  slot,
  kind,
  level,
  update
}: {
  slot: string
  kind: string
  level: number
  update: (patch: Partial<Row>) => void
}) {
  const changeKind = (kind: string) => update({ kind })
  const changeLevel = (level: number) => update({ level })

  return (
    <div className="sim-reinforce">
      <Choice
        label={`${slot} 강화 방식`}
        options={['강화', '증폭']}
        value={kind}
        change={changeKind}
        compact
      />
      <span className={kind === '증폭' ? 'text-game-amplify' : 'text-game-enhance'}>
        <NumberField
          aria-label={`${slot} ${kind}`}
          min={0}
          max={20}
          value={level}
          onValueChange={changeLevel}
          format={{ signDisplay: 'always' }}
        />
      </span>
    </div>
  )
}

const TUNES = ['0', 'I', 'II', 'III']
export function Tune({
  label,
  value,
  change
}: {
  label: string
  value: number
  change: (tune: number) => void
}) {
  const chooseTune = (text: string) => change(TUNES.indexOf(text))

  return <Segments label={label} options={TUNES} value={TUNES[value]} change={chooseTune} />
}

export function Equipment({
  example,
  draft,
  edit,
  mobile,
  scene
}: EditProps & { mobile: boolean; scene: Scene }) {
  const initialMode = scene === 'tune' ? '조율' : '기본'
  const [mode, setMode] = useState(scene === 'enhance' ? '강화, 증폭' : initialMode)
  const [selection, setSelected] = useState<string[]>(scene === 'bulk' ? ARMOR : [])
  const [bulk, setBulk] = useState({ kind: '증폭', level: 12 })
  const anchor = useRef<number | null>(null)
  const { rows } = draft
  const available = rows.filter((row) => row.item !== EMPTY).map((row) => row.slot)
  const selected = selection.filter((slot) => available.includes(slot))
  function apply(slots: string[], patch: Partial<Row>) {
    edit({ rows: rows.map((row) => (slots.includes(row.slot) ? { ...row, ...patch } : row)) })
  }
  function select(index: number, checked: boolean, range: boolean) {
    const start = range ? (anchor.current ?? index) : index
    const group = rows
      .slice(Math.min(start, index), Math.max(start, index) + 1)
      .filter((r) => r.item !== EMPTY)
      .map((r) => r.slot)
    setSelected(
      checked
        ? [...new Set([...selected, ...group])]
        : selected.filter((item) => !group.includes(item))
    )
    anchor.current = index
  }
  const toggleAll = (on: boolean) => setSelected(on ? available : [])
  const toggleArmor = () => setSelected(selected.length ? [] : ARMOR)
  const selectArmor = () => setSelected(ARMOR)
  const selectAccessories = () => setSelected(available.slice(-6, -3))
  const selectSpecial = () => setSelected(available.slice(-3))
  const clearSelection = () => setSelected([])
  const changeBulk = (patch: Partial<Pick<Row, 'kind' | 'level'>>) => setBulk({ ...bulk, ...patch })
  const applyBulk = () => apply(selected, bulk)
  const applyTune = () => apply(selected, { tune: 3 })
  const all = (
    <Checkbox
      aria-label="장비 전체 선택"
      checked={selected.length === available.length}
      indeterminate={selected.length > 0 && selected.length < available.length}
      onCheckedChange={toggleAll}
    />
  )
  const showBulk = !mobile || selected.length > 0

  return (
    <section className="site-panel" aria-label="장비">
      <header className="sim-heading">
        <h2 className="section-title">장비</h2>
        <span className="text-xs text-fg-muted">
          {example.detail.equipment.setItemInfo[0]?.setItemName}
        </span>
        {mobile && (
          <Button size="sm" variant="ghost" onClick={toggleArmor}>
            {selected.length ? '선택 해제' : '방어구 선택'}
          </Button>
        )}
      </header>
      {mobile && (
        <div className="sim-mode">
          {all}
          <Segments
            label="빠른 편집"
            options={['기본', '강화, 증폭', '조율']}
            value={mode}
            change={setMode}
          />
        </div>
      )}
      {showBulk && (
        <div className="sim-bulk">
          <strong className="num">{selected.length}개 선택</strong>
          {!mobile && (
            <>
              <Button size="sm" onClick={selectArmor}>
                방어구
              </Button>
              <Button size="sm" onClick={selectAccessories}>
                액세서리
              </Button>
              <Button size="sm" onClick={selectSpecial}>
                특수장비
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={!selected.length}
                onClick={clearSelection}
              >
                선택 해제
              </Button>
            </>
          )}
          <div className="sim-bulk-controls">
            <Reinforce slot="일괄" kind={bulk.kind} level={bulk.level} update={changeBulk} />
            <Button size="sm" variant="primary" disabled={!selected.length} onClick={applyBulk}>
              일괄 적용
            </Button>
            <Button size="sm" disabled={!selected.length} onClick={applyTune}>
              풀조율
            </Button>
          </div>
        </div>
      )}
      {!mobile && (
        <div className="sim-row sim-head">
          {all}
          <span>부위</span>
          <span>장비명</span>
          <span>강화, 증폭</span>
          <span>조율</span>
          <span>마법부여</span>
        </div>
      )}
      {rows.map((row, index) => {
        const { slot, item, enchant, level, kind, tune } = row
        const empty = item === EMPTY
        const update = (patch: Partial<Row>) => apply([slot], patch)
        const changed = rowValue(row) !== rowValue(example.worn.rows[index])
        const changeSelection: NonNullable<CheckboxProps['onCheckedChange']> = (on, details) =>
          select(index, on, 'shiftKey' in details.event && details.event.shiftKey === true)
        const checkbox = (
          <Checkbox
            aria-label={`${slot} 선택`}
            checked={selected.includes(slot)}
            disabled={empty}
            onCheckedChange={changeSelection}
          />
        )
        const changeItem = (item: string) => update({ item })
        const changeEnchant = (enchant: string) => update({ enchant })
        const changeTune = (tune: number) => update({ tune })
        const picker = <ItemPicker row={row} change={changeItem} />
        const enchantLabel = (
          <EnchantLines
            variant="simulator"
            options={enchant === '없음' ? [] : [{ label: enchant, emphasized: true }]}
            empty="없음"
          />
        )
        const enchantPicker = (
          <div className="sim-enchant">
            <Choice
              label={`${slot} 마법부여`}
              options={row.enchants}
              value={enchant}
              change={changeEnchant}
              compact
            >
              {enchantLabel}
            </Choice>
          </div>
        )
        const reinforce = <Reinforce slot={slot} kind={kind} level={level} update={update} />
        const tuning = <Tune label={`${slot} 조율`} value={tune} change={changeTune} />
        if (mobile) {
          return (
            <div key={slot} className="sim-phone-row" data-changed={changed}>
              {checkbox}
              <div className="flex min-w-0 flex-col gap-1">
                <span className="flex items-center justify-between text-xs text-fg-muted">
                  {slot}
                  {!empty && (
                    <span className="num flex gap-3">
                      <span>
                        {kind} +{level}
                      </span>
                      <span>조율 {tuneNumeral(tune) ?? '0'}</span>
                    </span>
                  )}
                </span>
                {picker}
                {!empty && (
                  <div className="sim-quick">
                    {mode === '기본' ? (
                      enchantPicker
                    ) : (
                      <>
                        <span className="truncate text-xs text-fg-muted">{enchantLabel}</span>
                        {mode === '조율' ? tuning : reinforce}
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          )
        }

        return (
          <div className="sim-row" key={slot} data-changed={changed}>
            {checkbox}
            <span className="text-xs text-fg-muted">{slot}</span>
            {picker}
            {!empty && (
              <>
                {reinforce}
                {tuning}
                {enchantPicker}
              </>
            )}
          </div>
        )
      })}
      <div className="sim-extras">
        {draft.extras.map((row) => {
          const changeExtra = (item: string) =>
            edit({
              extras: draft.extras.map((extra) => (extra === row ? { ...extra, item } : extra))
            })

          return (
            <div key={row.slot} className="min-w-0">
              <div className="mb-1 text-xs text-fg-muted">{row.slot}</div>
              <ItemPicker row={row} change={changeExtra} />
            </div>
          )
        })}
      </div>
    </section>
  )
}
