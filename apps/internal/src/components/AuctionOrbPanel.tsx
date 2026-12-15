import { ENCHANT_GRADE_SLOTS } from '@dfragon/lib/enchant-grades'
import { Button } from '@dfragon/ui'
import { type FormEvent, useState } from 'react'
import { OpsRequestFailure } from '#ops-api/ops-client'
import {
  ORB_CONTENTS,
  type AuctionOrb,
  type OrbDraft,
  type OrbSource,
  type LabItemGroup,
  type LabItemDetail
} from '#ops-api/ops-schemas'
import {
  useAuctionOrbs,
  useSaveAuctionOrb,
  useLabItems,
  useLabItemDetails
} from '#ops-app/ops-queries'
import { CATEGORY_NAMES, ROLE_NAMES } from './lab-item-names'
import { FIELD_INPUT } from './panel-classes'
import { IconInput, ICON_SIZE } from './lab-fields'

type Content = OrbSource['content']
type Kind = OrbSource['kind']
const CONTENTS = { michaela: '미카엘라', diregie: '디레지에', antienbi: '안티엔바이' }
const KINDS = { normal: '콘텐츠 일반', special: '콘텐츠 특별', hard: '하드', event: '하드 이벤트' }
const OPTIONS: Record<Content, Kind[]> = {
  michaela: ['hard', 'normal', 'event'],
  diregie: ['hard', 'special'],
  antienbi: ['normal', 'special']
}
const FIELD = `${FIELD_INPUT} field-box-sm min-w-0`
const LABEL = 'flex min-w-0 flex-col gap-2 text-xs text-fg-muted'
function sourceFor(content: Content): OrbSource {
  const kind = OPTIONS[content][0]

  return { content, kind, stage: 'unknown', startsOn: null, endsOn: null }
}

function SourceRow({
  row,
  change,
  remove
}: {
  row: OrbSource
  change: (row: OrbSource) => void
  remove: () => void
}) {
  function handleContent(event: React.ChangeEvent<HTMLSelectElement>) {
    change(sourceFor(event.target.value as Content))
  }

  function handleKind(event: React.ChangeEvent<HTMLSelectElement>) {
    selectKind(event.target.value as Kind)
  }

  function handleStage(event: React.ChangeEvent<HTMLSelectElement>) {
    change({ ...row, stage: event.target.value as OrbSource['stage'] })
  }

  function handleStart(event: React.ChangeEvent<HTMLInputElement>) {
    change({ ...row, startsOn: event.target.value })
  }

  function handleEnd(event: React.ChangeEvent<HTMLInputElement>) {
    change({ ...row, endsOn: event.target.value })
  }

  function selectKind(kind: Kind) {
    const source = sourceFor(row.content)
    change({ ...source, kind })
  }

  return (
    <div className="grid grid-cols-2 items-end gap-3 border-t border-line py-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
      <label className={LABEL}>
        콘텐츠
        <select className={FIELD} value={row.content} onChange={handleContent}>
          {ORB_CONTENTS.map((id) => (
            <option key={id} value={id}>
              {CONTENTS[id]}
            </option>
          ))}
        </select>
      </label>
      <label className={LABEL}>
        경매
        <select className={FIELD} value={row.kind} onChange={handleKind}>
          {OPTIONS[row.content].map((kind) => (
            <option key={kind} value={kind}>
              {KINDS[kind]}
            </option>
          ))}
        </select>
      </label>
      <label className={LABEL}>
        지급 단계
        <select className={FIELD} value={row.stage} onChange={handleStage}>
          <option value="unknown">미확인</option>
          <option value="max">최대</option>
        </select>
      </label>
      <Button type="button" size="sm" variant="ghost" onClick={remove}>
        삭제
      </Button>
      {row.kind === 'event' && (
        <>
          <label className={LABEL}>
            시작일
            <input
              className={FIELD}
              type="date"
              required
              value={row.startsOn ?? ''}
              onChange={handleStart}
            />
          </label>
          <label className={LABEL}>
            종료일
            <input
              className={FIELD}
              type="date"
              required
              value={row.endsOn ?? ''}
              onChange={handleEnd}
            />
          </label>
        </>
      )}
    </div>
  )
}

function cardOptions(groups: LabItemGroup[]) {
  return groups.flatMap((group) => {
    const slot = ENCHANT_GRADE_SLOTS.find((value) => value === group.category)
    const role = group.role

    if (!slot || (role !== 'dealer' && role !== 'buffer')) {
      return []
    }

    return group.items
      .filter((item) => item.itemName.endsWith(' 카드'))
      .map(({ itemName }) => ({ slot, role: role as AuctionOrb['role'], cardName: itemName }))
  })
}

function OrbIcon({ orb }: { orb: AuctionOrb }) {
  if (!orb.icon) {
    return <span className="size-[28px] shrink-0 bg-inset" aria-hidden="true" />
  }

  return <img width={ICON_SIZE} height={ICON_SIZE} alt="" src={orb.icon} />
}

function OrbEditor({
  orb,
  groups,
  details,
  content,
  close,
  save
}: {
  orb?: AuctionOrb
  groups: LabItemGroup[]
  details: LabItemDetail[]
  content: Content
  close: (id?: number, next?: Content) => void
  save: ReturnType<typeof useSaveAuctionOrb>
}) {
  const cards = cardOptions(groups)
  const [selectedCard, setSelectedCard] = useState<
    Pick<AuctionOrb, 'cardName' | 'slot' | 'role'> | undefined
  >(orb)
  const { cardName: selection, slot, role } = selectedCard ?? {}
  const [rows, setRows] = useState(() => orb?.sources ?? [sourceFor(content)])
  const [icon, setIcon] = useState<string>()
  const cardIndex = cards.findIndex(
    (card) => card.cardName === selection && card.role === role && card.slot === slot
  )
  const card = cards[cardIndex]
  const enchants = details.find((detail) => detail.itemName === card?.cardName)?.card?.enchants
  const max = enchants?.at(-1)

  function handleCard(event: React.ChangeEvent<HTMLSelectElement>) {
    setSelectedCard(cards[Number(event.target.value)])
  }

  function addSource() {
    setRows([...rows, sourceFor(content)])
  }

  function cancel() {
    close(orb?.id)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!card || !rows.length || save.isPending) {
      return
    }

    const form = new FormData(event.currentTarget)
    const name = String(form.get('name')).trim()
    const itemId = String(form.get('itemId')).trim() || null
    const id = orb?.id ?? null
    const draft: OrbDraft = { id, name, itemId, ...card, sources: rows, icon }
    const next = rows.some((row) => row.content === content) ? content : rows[0].content
    save.mutate(draft, {
      onSuccess: (result) => close(result.id, next)
    })
  }

  const conflict = save.error instanceof OpsRequestFailure && save.error.status === 409

  return (
    <form className="min-w-0" onSubmit={submit}>
      <fieldset disabled={save.isPending} className="m-0 min-w-0 border-0 p-0">
        <section className="flex flex-col gap-4 p-6">
          <div className="flex flex-wrap items-center gap-3">
            {orb && <OrbIcon orb={orb} />}
            <h2 className="text-base font-bold">{orb?.name ?? '보주 추가'}</h2>
            <IconInput label="보주 아이콘" onChange={setIcon} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={LABEL}>
              보주 이름
              <input
                name="name"
                className={FIELD}
                required
                maxLength={120}
                defaultValue={orb?.name}
              />
            </label>
            <label className={LABEL}>
              아이템 ID
              <input
                name="itemId"
                className={FIELD}
                pattern="[a-f0-9]{32}"
                placeholder="미확인"
                defaultValue={orb?.itemId ?? ''}
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-[2fr_1fr_1fr]">
            <label className={`${LABEL} max-sm:col-span-2`}>
              실험실 카드
              <select className={FIELD} value={cardIndex} onChange={handleCard}>
                <option value={-1} disabled>
                  {selection || '카드 선택'}
                </option>
                {cards.map((entry, i) => (
                  <option key={i} value={i}>
                    {entry.cardName} ({CATEGORY_NAMES[entry.slot]}, {ROLE_NAMES[entry.role]})
                  </option>
                ))}
              </select>
            </label>
            <label className={LABEL}>
              부위
              <input readOnly className={FIELD} value={slot ? CATEGORY_NAMES[slot] : ''} />
            </label>
            <label className={LABEL}>
              역할
              <input readOnly className={FIELD} value={role ? ROLE_NAMES[role] : ''} />
            </label>
          </div>
          {max && (
            <div className="flex flex-wrap gap-3 bg-surface p-3">
              <strong>카드 +{max.upgrade}</strong>
              {max.status.map(({ name, value }) => `${name} ${value}`).join(', ')}
            </div>
          )}
        </section>
        <section className="border-t border-line p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold">획득처 {rows.length}</h2>
            <Button type="button" size="sm" onClick={addSource}>
              획득처 추가
            </Button>
          </div>
          {rows.map((row, i) => {
            function change(next: OrbSource) {
              setRows(rows.with(i, next))
            }
            function remove() {
              setRows(rows.filter((_, j) => j !== i))
            }

            return <SourceRow key={i} row={row} change={change} remove={remove} />
          })}
        </section>
        {save.isError && (
          <p role="alert" className="px-4 text-fg-danger">
            {conflict
              ? '같은 이름이나 아이템 ID가 이미 있습니다.'
              : '저장하지 못했습니다. 카드, 아이콘, 획득처와 기간을 확인해 주세요.'}
          </p>
        )}
        <div className="flex justify-end gap-2 border-t border-line p-4">
          <Button type="button" onClick={cancel}>
            취소
          </Button>
          <Button type="submit" variant="primary" disabled={!card || !rows.length}>
            저장
          </Button>
        </div>
      </fieldset>
    </form>
  )
}

export function AuctionOrbPanel() {
  const orbs = useAuctionOrbs()
  const lab = useLabItems()
  const details = useLabItemDetails()
  const [content, setContent] = useState<Content>('michaela')
  const [selection, setSelection] = useState<number | 'new'>()
  const [revision, setRevision] = useState(0)
  const [saved, setSaved] = useState(false)
  const save = useSaveAuctionOrb()
  const pending = save.isPending

  function clearStatus() {
    setSaved(false)
  }

  if (orbs.isError || lab.isError || details.isError) {
    return (
      <p className="state state-error" role="alert">
        경매 보주 정보를 읽지 못했습니다.
      </p>
    )
  }

  if (!orbs.data || !lab.data || !details.data) {
    return (
      <p className="state" role="status">
        불러오는 중
      </p>
    )
  }

  const items = orbs.data.orbs.filter((orb) => orb.sources.some((row) => row.content === content))
  const selected = items.find((orb) => orb.id === selection) ?? items[0]
  const adding = selection === 'new'

  function addOrb() {
    select('new')
  }

  function select(id?: number | 'new') {
    save.reset()
    setSaved(false)
    setSelection(id)
    setRevision((n) => n + 1)
  }

  function close(id?: number, next?: Content) {
    select(id)

    if (next) {
      setContent(next)
    }

    setSaved(next !== undefined)
  }

  return (
    <>
      <header className="section flex items-center justify-between px-4">
        <h1 className="screen-title">경매 보주 관리</h1>
        {saved && (
          <span role="status" className="text-fg-success">
            저장했습니다.
          </span>
        )}
        <Button variant="primary" disabled={pending || adding} onClick={addOrb}>
          보주 추가
        </Button>
      </header>
      <div className="grid md:grid-cols-[360px_1fr]" onChange={clearStatus}>
        <section className="border-r border-line">
          <div className="chip-group p-4" role="group" aria-label="콘텐츠">
            {ORB_CONTENTS.map((id) => {
              function switchContent() {
                if (id === content) {
                  return
                }
                setContent(id)
                select()
              }

              return (
                <button
                  key={id}
                  className="chip"
                  type="button"
                  disabled={pending}
                  aria-pressed={id === content}
                  data-pressed={id === content ? '' : undefined}
                  onClick={switchContent}
                >
                  {CONTENTS[id]}
                </button>
              )
            })}
          </div>
          {items.length === 0 && <p className="state">등록된 보주가 없습니다.</p>}
          {items.map((orb) => {
            function selectOrb() {
              if (!active) {
                select(orb.id)
              }
            }
            const active = !adding && selected?.id === orb.id
            const unknown = orb.sources
              .filter((row) => row.content === content)
              .some((row) => row.stage === 'unknown')
            const badge = unknown
              ? 'text-fg-warning bg-warning-weak'
              : 'text-fg-success bg-success-weak'
            const tone = active ? 'bg-surface border-l-2 border-l-signal' : ''

            return (
              <button
                key={orb.id}
                disabled={pending}
                type="button"
                aria-pressed={active}
                className={`flex w-full items-center gap-3 border-t border-line p-4 text-left ${tone}`}
                onClick={selectOrb}
              >
                <OrbIcon orb={orb} />
                <span className="grow">
                  <strong>{orb.name}</strong>
                  <span className="block text-xs text-fg-muted">
                    {CATEGORY_NAMES[orb.slot]} / {ROLE_NAMES[orb.role]}
                  </span>
                </span>
                <span className={`badge ${badge}`}>
                  {unknown ? '단계 미확인' : '지급 단계 확정'}
                </span>
              </button>
            )
          })}
        </section>
        {(adding || selected) && (
          <OrbEditor
            key={`${revision}:${selected?.id}`}
            orb={adding ? undefined : selected}
            groups={lab.data.groups}
            details={details.data.details}
            content={content}
            close={close}
            save={save}
          />
        )}
      </div>
    </>
  )
}
