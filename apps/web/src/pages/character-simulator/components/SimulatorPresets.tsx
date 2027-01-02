import { formatNumber } from '@dfragon/lib/number-format'
import { Button, Tabs, TextField, TextFieldInput } from '@dfragon/ui'
import { hashKey, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ChangeEvent, type KeyboardEvent, useEffect, useState } from 'react'
import { useAccountSession } from '#entities/account'
import { type CharacterDetailView, toScoreView } from '#entities/character'
import type { EquipmentSimulationResult } from '#entities/character-detail'
import { CharacterMetric } from '#widgets/character-table'
import type { SimulatorChanges } from '#pages/character-simulator/model/simulator-draft'
import {
  PRESET_NAME_LIMIT,
  PRESET_SLOTS,
  type SimulatorPreset,
  simulatorPresetStore
} from '#pages/character-simulator/model/simulator-presets'
import type { RestoreContext } from '#pages/character-simulator/model/simulator-share'
import { PresetComparison } from './PresetComparison'
import { SimulatorWindow } from './SimulatorActions'

type Props = {
  detail: CharacterDetailView
  context: RestoreContext
  changes: SimulatorChanges
  narrow: boolean
  simulation: EquipmentSimulationResult
  wornLevel: number | null
  onLoad: (changes: SimulatorChanges) => boolean
}

type Store = NonNullable<ReturnType<typeof simulatorPresetStore>>
type Slot = SimulatorPreset['slotNo']
type Edit = { run: () => Promise<void>; rename?: boolean }

export function SimulatorPresets(props: Props) {
  const session = useAccountSession()
  const client = useQueryClient()
  const store = simulatorPresetStore(session, props.detail.character, client)
  if (!store) {
    return (
      <Button
        size="sm"
        variant="primary"
        disabled={session.status === 'loading'}
        onClick={session.refresh}
      >
        프리셋
      </Button>
    )
  }

  return (
    <PresetMenu
      {...props}
      key={hashKey(store.listQuery.queryKey)}
      store={store}
      member={session.account !== null}
    />
  )
}

function PresetMenu({
  store,
  member,
  changes,
  onLoad,
  ...comparison
}: Props & { store: Store; member: boolean }) {
  const [open, setOpen] = useState(false)
  const [checking, setChecking] = useState(false)
  const list = useQuery({ ...store.listQuery, retryOnMount: false })
  const presets = list.data ?? []
  const edit = useMutation({
    scope: { id: hashKey(store.listQuery.queryKey) },
    mutationFn: ({ run }: Edit) => run()
  })

  const { refetch } = list
  const { storageKey } = store
  useEffect(() => {
    if (storageKey === null) {
      return
    }

    function sync(event: StorageEvent) {
      if (event.key === null || event.key === storageKey) {
        refetch()
      }
    }

    window.addEventListener('storage', sync)

    return () => window.removeEventListener('storage', sync)
  }, [storageKey, refetch])

  async function show() {
    setOpen(true)
    setChecking(true)
    await refetch({ cancelRefetch: false })
    setChecking(false)
  }

  const retry = () => refetch()

  function load(saved: SimulatorChanges) {
    if (onLoad(saved)) {
      setOpen(false)
    }
  }

  return (
    <>
      <Button size="sm" variant="primary" aria-haspopup="dialog" onClick={show}>
        프리셋
        {list.isSuccess && (
          <span className="num rounded-control bg-canvas px-1 text-xs text-fg">
            {formatNumber(presets.length)}
          </span>
        )}
      </Button>
      {open && (
        <SimulatorWindow title="프리셋" narrow={comparison.narrow} onOpenChange={setOpen}>
          <Tabs.Root defaultValue="list">
            <div className="flex items-center justify-between gap-2">
              <Tabs.List aria-label="프리셋">
                <Tabs.Tab value="list">저장 목록</Tabs.Tab>
                <Tabs.Tab value="compare" disabled={checking || !list.isSuccess || !presets.length}>
                  비교
                </Tabs.Tab>
              </Tabs.List>
              {member && <span className="text-xs text-fg-muted">로그인, 계정 저장</span>}
            </div>
            {!checking && list.isError && (
              <div className="flex items-center justify-between py-3">
                <span role="alert" className="text-sm text-fg-danger">
                  프리셋 조회 실패
                </span>
                <Button size="sm" onClick={retry}>
                  다시 시도
                </Button>
              </div>
            )}
            {edit.isError && (
              <div role="alert" className="py-2 text-sm text-fg-danger">
                프리셋 변경 실패
              </div>
            )}
            {(checking || list.isPending) && (
              <div role="status" className="py-3 text-sm">
                불러오는 중
              </div>
            )}
            {!checking && list.isSuccess && (
              <>
                <Tabs.Panel value="list" keepMounted>
                  {PRESET_SLOTS.map((slot) => {
                    const preset = presets.find((saved) => saved.slotNo === slot)

                    return (
                      <PresetSlot
                        key={`${slot}-${!!preset}`}
                        slot={slot}
                        preset={preset}
                        store={store}
                        context={comparison.context}
                        detail={comparison.detail}
                        changes={changes}
                        load={load}
                        pending={edit.isPending && !edit.variables.rename}
                        change={edit.mutate}
                      />
                    )
                  })}
                </Tabs.Panel>
                <Tabs.Panel value="compare">
                  <PresetComparison {...comparison} store={store} presets={presets} />
                </Tabs.Panel>
              </>
            )}
          </Tabs.Root>
        </SimulatorWindow>
      )}
    </>
  )
}

function PresetSlot({
  slot,
  preset,
  store,
  context,
  detail,
  changes,
  load,
  pending,
  change
}: Pick<Props, 'changes' | 'detail' | 'context'> & {
  slot: Slot
  preset: SimulatorPreset | undefined
  store: Store
  load: (changes: SimulatorChanges) => void
  pending: boolean
  change: (edit: Edit) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [requested, setRequested] = useState<{ name: string } | null>(null)
  const savedName = requested?.name ?? preset?.name ?? ''
  const name = draft ?? savedName
  const label = `프리셋 ${formatNumber(slot)}`

  function changeName(event: ChangeEvent<HTMLInputElement>) {
    setDraft(Array.from(event.target.value).slice(0, PRESET_NAME_LIMIT).join(''))
  }

  function restore() {
    if (preset) {
      load(preset.changes)
    }
  }

  function rename() {
    if (draft === null) {
      return
    }
    const trimmed = draft.trim()
    if (!preset) {
      setDraft(trimmed)

      return
    }
    setDraft(null)
    if (trimmed === savedName) {
      return
    }

    const request = { name: trimmed }
    setRequested(request)
    change({
      rename: true,
      run: async () => {
        try {
          await store.rename(slot, trimmed || null)
        } finally {
          setRequested((latest) => {
            if (latest === request) {
              return null
            }

            return latest
          })
        }
      }
    })
  }

  function finish(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.currentTarget.blur()
    }
  }

  function save() {
    const write = preset ? store.save : store.create
    change({ run: () => write(slot, changes, name.trim() || null) })
  }

  function remove() {
    change({ run: () => store.delete(slot) })
  }

  return (
    <div
      role="group"
      aria-label={label}
      className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 border-b border-line py-4 md:grid-cols-[auto_minmax(0,1fr)_auto] md:gap-4"
    >
      <strong className="num grid size-8 place-items-center rounded-control bg-inset">
        {formatNumber(slot)}
      </strong>
      <div className="min-w-0">
        <TextField size="sm" disabled={pending}>
          <TextFieldInput
            aria-label={`${label} 별명`}
            placeholder={label}
            value={name}
            onChange={changeName}
            onBlur={rename}
            onKeyDown={finish}
          />
        </TextField>
        {preset && <SavedMetrics store={store} preset={preset} context={context} detail={detail} />}
      </div>
      <div className="flex flex-wrap items-center gap-2 max-md:col-start-2">
        {preset ? (
          <>
            <Button size="sm" variant="primary" onClick={restore}>
              불러오기
            </Button>
            <Button size="sm" disabled={pending} onClick={save}>
              덮어쓰기
            </Button>
            <Button size="sm" variant="ghost" disabled={pending} onClick={remove}>
              삭제
            </Button>
          </>
        ) : (
          <Button size="sm" variant="primary" disabled={pending} onClick={save}>
            저장
          </Button>
        )}
      </div>
    </div>
  )
}

function SavedMetrics({
  store,
  preset,
  context,
  detail
}: Pick<Props, 'context' | 'detail'> & {
  store: Store
  preset: SimulatorPreset
}) {
  const { data, isError } = useQuery({ ...store.simulationQuery(preset, context), enabled: false })
  if (isError) {
    return (
      <div role="status" className="mt-1 text-xs text-fg-muted">
        계산 실패
      </div>
    )
  }

  if (!data) {
    return null
  }

  const score = toScoreView({ role: detail.card?.role ?? null, score: data.simulated })

  return (
    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
      <span>
        명성 <CharacterMetric kind="fame" value={data.fame?.simulated ?? null} compact />
      </span>
      <span>
        {score.label}{' '}
        <CharacterMetric
          kind={score.tone === 'buffer' ? 'buff' : 'equipment'}
          value={score.value}
          compact
          approximateNote={score.approximate ? score.description : undefined}
        />
      </span>
    </div>
  )
}
