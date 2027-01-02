import { AVATAR_EMBLEM_COLORS } from '@dfragon/lib/avatar-presets'
import { ENCHANT_MAIN_STATS } from '@dfragon/lib/enchant-grades'
import { formatNumber } from '@dfragon/lib/number-format'
import {
  EDITABLE_ARTIFACT_RARITIES,
  ARTIFACT_SLOT_COLORS,
  isRareArtifact,
  PLATINUM_USAGES,
  SIMULATOR_CATALOG_KINDS,
  SIMULATOR_CATALOG_STATUSES,
  type SimulatorCatalogItemInput,
  type SimulatorCatalogKind,
  type SimulatorCatalogScopeInput,
  simulatorCatalogItemSchema
} from '@dfragon/lib/simulator-catalog'
import { Button } from '@dfragon/ui'
import { type ChangeEvent, type FormEvent, useRef, useState } from 'react'
import {
  useSaveSimulatorCatalogItem,
  useSeedSimulatorCatalog,
  useSimulatorCatalog
} from '#ops-app/ops-queries'
import { FIELD_INPUT } from './panel-classes'

const KIND_NAMES = { emblem: '엠블렘', platinum: '플래티넘', artifact: '크리쳐 아티팩트' }
const STATUS_NAMES = { ready: '준비 완료', pending: '수치 미정' }
const USAGE_NAMES = { normal: '일반', buff: '버프 강화' }
const COLOR_NAMES = { RED: '레드', BLUE: '블루', GREEN: '그린' }
const FIELD = `${FIELD_INPUT} field-box-sm min-w-0`
const LABEL = 'flex min-w-0 flex-col gap-2 text-xs text-fg-muted'
const ITEM_ID_PATTERN = '[a-f0-9]{32}'

interface ScopeRow {
  key: number
  scope?: SimulatorCatalogScopeInput
}

function ScopeFields({
  kind,
  row,
  remove
}: {
  kind: SimulatorCatalogKind
  row: ScopeRow
  remove: () => void
}) {
  const { key, scope } = row

  return (
    <fieldset className="m-0 grid min-w-0 gap-3 border-0 border-t border-line p-0 py-3 sm:grid-cols-2">
      <legend className="text-xs text-fg-muted">적용 범위 {formatNumber(key + 1)}</legend>
      {kind === 'platinum' ? (
        <label className={LABEL}>
          적용 위치
          <select name={`usage-${key}`} className={FIELD} defaultValue={scope?.usage ?? 'normal'}>
            {PLATINUM_USAGES.map((usage) => (
              <option key={usage} value={usage}>
                {USAGE_NAMES[usage]}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <label className={LABEL}>
          소켓 색상
          <select
            name={`slotColor-${key}`}
            className={FIELD}
            defaultValue={scope?.slotColor ?? ''}
            required
          >
            <option value="" disabled>
              색상 선택
            </option>
            {kind === 'artifact'
              ? ARTIFACT_SLOT_COLORS.map((color) => (
                  <option key={color} value={color}>
                    {COLOR_NAMES[color]}
                  </option>
                ))
              : AVATAR_EMBLEM_COLORS.map((color) => (
                  <option key={color} value={color}>
                    {color}
                  </option>
                ))}
          </select>
        </label>
      )}
      {kind !== 'artifact' && (
        <>
          <label className={LABEL}>
            역할
            <select name={`role-${key}`} className={FIELD} defaultValue={scope?.role ?? ''}>
              <option value="">모든 역할</option>
              <option value="dealer">딜러</option>
              <option value="buffer">버퍼</option>
            </select>
          </label>
          <label className={LABEL}>
            직업 ID
            <input
              name={`jobId-${key}`}
              className={FIELD}
              pattern={ITEM_ID_PATTERN}
              defaultValue={scope?.jobId ?? ''}
            />
          </label>
          <label className={LABEL}>
            전직 ID
            <input
              name={`jobGrowId-${key}`}
              className={FIELD}
              pattern={ITEM_ID_PATTERN}
              defaultValue={scope?.jobGrowId ?? ''}
            />
          </label>
          <label className={LABEL}>
            주스탯
            <select name={`mainStat-${key}`} className={FIELD} defaultValue={scope?.mainStat ?? ''}>
              <option value="">모든 주스탯</option>
              {ENCHANT_MAIN_STATS.map((stat) => (
                <option key={stat} value={stat}>
                  {stat}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <div className="justify-self-end self-end">
        <Button type="button" variant="ghost" size="sm" onClick={remove}>
          범위 삭제
        </Button>
      </div>
    </fieldset>
  )
}

function fieldValue(form: FormData, name: string): string | null {
  const value = form.get(name)

  if (typeof value !== 'string') {
    return null
  }

  return value.trim() || null
}

function CatalogEditor({
  kind,
  item,
  busy,
  save,
  close
}: {
  kind: SimulatorCatalogKind
  item?: SimulatorCatalogItemInput
  busy: boolean
  save: ReturnType<typeof useSaveSimulatorCatalogItem>
  close: (id?: string) => void
}) {
  const [rows, setRows] = useState<ScopeRow[]>(
    () => item?.scopes.map((scope, key) => ({ scope, key })) ?? [{ key: 0 }]
  )
  const nextScope = useRef(rows.length)
  const [status, setStatus] = useState(item?.status ?? 'ready')
  const [invalid, setInvalid] = useState(false)

  function addScope() {
    const key = nextScope.current++
    setRows((current) => [...current, { key }])
  }

  function changeStatus(event: ChangeEvent<HTMLSelectElement>) {
    const selected = SIMULATOR_CATALOG_STATUSES.find((option) => option === event.target.value)
    if (selected) {
      setStatus(selected)
    }
  }

  function cancel() {
    close()
  }

  function scopeFields(row: ScopeRow) {
    function remove() {
      setRows((current) => current.filter(({ key }) => key !== row.key))
    }

    return <ScopeFields key={row.key} kind={kind} row={row} remove={remove} />
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) {
      return
    }

    const form = new FormData(event.currentTarget)
    const scopes = rows.map(({ key }) => ({
      slotColor: fieldValue(form, `slotColor-${key}`),
      usage: fieldValue(form, `usage-${key}`),
      jobId: fieldValue(form, `jobId-${key}`),
      jobGrowId: fieldValue(form, `jobGrowId-${key}`),
      role: fieldValue(form, `role-${key}`),
      mainStat: fieldValue(form, `mainStat-${key}`)
    }))
    const parsed = simulatorCatalogItemSchema.safeParse({
      id: item?.id ?? 'new',
      kind,
      status,
      itemId: fieldValue(form, 'itemId'),
      itemName: fieldValue(form, 'itemName'),
      itemRarity: fieldValue(form, 'itemRarity'),
      enabled: form.has('enabled'),
      scopes
    })
    if (!parsed.success) {
      setInvalid(true)

      return
    }

    setInvalid(false)
    save.mutate({ ...parsed.data, id: item?.id }, { onSuccess: ({ id }) => close(id) })
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="m-0 min-w-0 border-0 p-0">
        <section className="flex flex-col gap-4 p-4">
          <h2 className="text-base font-bold">{item ? '항목 수정' : '항목 추가'}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={LABEL}>
              아이템 이름
              <input
                name="itemName"
                className={FIELD}
                maxLength={120}
                required={status === 'ready'}
                defaultValue={item?.itemName ?? ''}
              />
            </label>
            <label className={LABEL}>
              아이템 ID
              <input
                name="itemId"
                className={FIELD}
                pattern={ITEM_ID_PATTERN}
                required={status === 'ready'}
                defaultValue={item?.itemId ?? ''}
              />
            </label>
            <label className={LABEL}>
              등급
              {kind === 'artifact' ? (
                <select
                  name="itemRarity"
                  className={FIELD}
                  defaultValue={item?.itemRarity ?? EDITABLE_ARTIFACT_RARITIES[0]}
                >
                  {EDITABLE_ARTIFACT_RARITIES.map((rarity) => (
                    <option key={rarity} value={rarity}>
                      {rarity}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  name="itemRarity"
                  className={FIELD}
                  maxLength={120}
                  required
                  defaultValue={item?.itemRarity ?? '유니크'}
                />
              )}
            </label>
            <label className={LABEL}>
              상태
              <select name="status" className={FIELD} value={status} onChange={changeStatus}>
                {SIMULATOR_CATALOG_STATUSES.map((option) => (
                  <option key={option} value={option}>
                    {STATUS_NAMES[option]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="flex items-center gap-2">
            <input name="enabled" type="checkbox" defaultChecked={item?.enabled ?? true} />
            시뮬레이터에 표시
          </label>
        </section>
        <section className="border-t border-line p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold">적용 범위</h2>
            <Button type="button" size="sm" onClick={addScope}>
              범위 추가
            </Button>
          </div>
          {rows.map(scopeFields)}
        </section>
        {(invalid || save.isError) && (
          <p role="alert" className="px-4 text-fg-danger">
            {invalid ? '아이템 정보와 적용 범위를 확인해 주세요.' : '항목을 저장하지 못했습니다.'}
          </p>
        )}
        <div className="flex justify-end gap-2 border-t border-line p-4">
          <Button type="button" onClick={cancel}>
            취소
          </Button>
          <Button type="submit" variant="primary" disabled={rows.length === 0}>
            저장
          </Button>
        </div>
      </fieldset>
    </form>
  )
}

export function SimulatorCatalogPanel() {
  const catalog = useSimulatorCatalog()
  const save = useSaveSimulatorCatalogItem()
  const seed = useSeedSimulatorCatalog()
  const [kind, setKind] = useState<SimulatorCatalogKind>('emblem')
  const [selection, setSelection] = useState<string | null>()
  const [notice, setNotice] = useState('')
  const busy = save.isPending || seed.isPending
  const items =
    catalog.data?.items.filter((item) => item.kind === kind && !isRareArtifact(item)) ?? []
  const selected = items.find(({ id }) => id === selection)

  function select(id?: string | null) {
    save.reset()
    seed.reset()
    setNotice('')
    setSelection(id)
  }

  function close(id?: string) {
    select()
    if (id !== undefined) {
      setNotice('저장했습니다.')
    }
  }

  function seedCatalog() {
    select()
    seed.mutate(undefined, {
      onSuccess: ({ added }) => {
        setNotice(
          added === 0
            ? '추가할 초기 항목이 없습니다.'
            : `${formatNumber(added)}개 항목을 추가했습니다.`
        )
      }
    })
  }

  function addItem() {
    select(null)
  }

  function kindChoice(option: SimulatorCatalogKind) {
    function changeKind() {
      if (option !== kind) {
        setKind(option)
        select()
      }
    }

    return (
      <button
        key={option}
        type="button"
        className="chip"
        aria-pressed={option === kind}
        data-pressed={option === kind ? '' : undefined}
        disabled={busy}
        onClick={changeKind}
      >
        {KIND_NAMES[option]}
      </button>
    )
  }

  function itemRow(item: SimulatorCatalogItemInput) {
    function edit() {
      select(item.id)
    }

    return (
      <button
        key={item.id}
        type="button"
        className="flex w-full flex-col gap-1 border-t border-line p-4 text-left aria-pressed:bg-surface"
        aria-pressed={item.id === selected?.id}
        disabled={busy}
        onClick={edit}
      >
        <strong>{item.itemName ?? item.itemRarity}</strong>
        <span className="text-xs text-fg-muted">
          {[item.itemRarity, STATUS_NAMES[item.status], item.enabled ? '표시' : '숨김'].join(', ')}
        </span>
      </button>
    )
  }

  return (
    <>
      <header className="section flex flex-wrap items-center justify-between gap-3 px-4">
        <h1 className="screen-title">시뮬레이터 카탈로그</h1>
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={!catalog.data || busy} onClick={seedCatalog}>
            초기 시드 적재
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={!catalog.data || busy || selection === null}
            onClick={addItem}
          >
            항목 추가
          </Button>
        </div>
      </header>
      {notice && (
        <p role="status" className="px-4 py-2 text-fg-success">
          {notice}
        </p>
      )}
      {(catalog.isError || seed.isError) && (
        <p role="alert" className="state state-error">
          {catalog.isError ? '카탈로그를 읽지 못했습니다.' : '초기 시드를 적재하지 못했습니다.'}
        </p>
      )}
      {catalog.isPending && (
        <p role="status" className="state">
          불러오는 중
        </p>
      )}
      {catalog.data && (
        <div className="grid md:grid-cols-[360px_1fr]">
          <section className="border-r border-line">
            <div className="chip-group p-4" role="group" aria-label="항목 종류">
              {SIMULATOR_CATALOG_KINDS.map(kindChoice)}
            </div>
            <div className="max-h-[40svh] overflow-y-auto md:max-h-[70svh]">
              {items.length === 0 && <p className="state">등록된 항목이 없습니다.</p>}
              {items.map(itemRow)}
            </div>
          </section>
          {(selected || selection === null) && (
            <CatalogEditor
              key={selected?.id ?? kind}
              kind={kind}
              item={selected}
              busy={busy}
              save={save}
              close={close}
            />
          )}
        </div>
      )}
    </>
  )
}
