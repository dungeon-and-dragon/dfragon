import { formatNumber } from '@dfragon/lib/number-format'
import {
  BottomSheet,
  Button,
  CloseIcon,
  Dialog,
  IconButton,
  Tabs,
  TextField,
  TextFieldInput
} from '@dfragon/ui'
import { type ReactNode, type ChangeEvent, useState } from 'react'
import { SCORE_TONES, toScoreView } from '#entities/character'
import { CharacterMetric } from '#widgets/character-table'
import { Choice, Delta } from './Controls'
import { amplified, changed, EMPTY, type Draft, type Example, metrics } from './simulator.fixture'

type Slot = { number: number; name: string; draft: Draft | null }

export function initialSlots(worn: Draft, full: boolean): Slot[] {
  return [
    { number: 1, name: '방어구 12증폭', draft: amplified(worn) },
    { number: 2, name: '무기 강화, 풀조율', draft: changed(worn) },
    { number: 3, name: '', draft: full ? { ...worn, avatar: '종결 아바타와 엠블렘' } : null }
  ]
}

export function Window({
  title,
  mobile,
  close,
  children
}: {
  title: string
  mobile: boolean
  close: () => void
  children: ReactNode
}) {
  function openChange(open: boolean) {
    if (!open) {
      close()
    }
  }
  if (mobile) {
    return (
      <BottomSheet title={title} open onOpenChange={openChange}>
        {children}
      </BottomSheet>
    )
  }

  return (
    <Dialog.Root open onOpenChange={openChange}>
      <Dialog.Popup>
        <div className="sim-dialog">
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

type PresetProps = {
  mobile: boolean
  member: boolean
  compare: boolean
  example: Example
  draft: Draft
  slots: Slot[]
  onSlots: (slots: Slot[]) => void
  load: (draft: Draft) => void
  close: () => void
}

export function Presets({
  mobile,
  member,
  compare,
  example,
  draft,
  slots,
  onSlots,
  load,
  close
}: PresetProps) {
  function replace(slot: Slot, patch: Partial<Slot>) {
    onSlots(slots.map((s) => (s === slot ? { ...slot, ...patch } : s)))
  }

  return (
    <Window title="프리셋" mobile={mobile} close={close}>
      <Tabs.Root defaultValue={compare ? 'compare' : 'list'}>
        <div className="flex items-center justify-between gap-2">
          <Tabs.List aria-label="프리셋">
            <Tabs.Tab value="list">저장 목록</Tabs.Tab>
            <Tabs.Tab value="compare" disabled={!slots.some((s) => s.draft)}>
              비교
            </Tabs.Tab>
          </Tabs.List>
          {member && <span className="text-xs text-fg-muted">로그인, 계정 저장</span>}
        </div>
        <Tabs.Panel value="list">
          {slots.map((slot) => {
            const { number, name, draft: saved } = slot
            const data = saved && metrics(example, saved)
            function restore() {
              if (saved) {
                load(saved)
              }
            }
            const rename = (event: ChangeEvent<HTMLInputElement>) =>
              replace(slot, { name: event.target.value })
            const trimName = () => replace(slot, { name: name.trim() })
            const save = () => replace(slot, { draft })
            const remove = () => replace(slot, { draft: null, name: '' })

            return (
              <div className="sim-slot" key={number}>
                <strong className="sim-number num">{number}</strong>
                <div className="min-w-0">
                  <TextField size="sm">
                    <TextFieldInput
                      aria-label={`프리셋 ${number} 별명`}
                      placeholder={`프리셋 ${number}`}
                      maxLength={20}
                      value={name}
                      onChange={rename}
                      onBlur={trimName}
                    />
                  </TextField>
                  {data && (
                    <div className="mt-1 flex items-center gap-3 text-xs num">
                      <span className="text-game-fame">명성 {formatNumber(data.fame)}</span>
                      <span className={SCORE_TONES[example.role]}>
                        {toScoreView(example.detail.card).label} {formatNumber(data.score)}
                      </span>
                    </div>
                  )}
                </div>
                <div className="sim-slot-actions">
                  {saved ? (
                    <>
                      <Button size="sm" variant="primary" onClick={restore}>
                        불러오기
                      </Button>
                      <Button size="sm" onClick={save}>
                        덮어쓰기
                      </Button>
                      <Button size="sm" variant="ghost" onClick={remove}>
                        삭제
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" variant="primary" onClick={save}>
                      저장
                    </Button>
                  )}
                </div>
              </div>
            )
          })}
        </Tabs.Panel>
        <Tabs.Panel value="compare">
          <Comparison mobile={mobile} example={example} slots={slots} />
        </Tabs.Panel>
      </Tabs.Root>
    </Window>
  )
}

function Comparison({ mobile, example, slots }: Pick<PresetProps, 'mobile' | 'example' | 'slots'>) {
  const [base, setBase] = useState(0)
  const [target, setTarget] = useState(0)
  const worn = { number: 0, name: '착용 중', draft: example.worn }
  const saved = slots.flatMap((slot) =>
    slot.draft ? [{ ...slot, draft: slot.draft, name: slot.name || `프리셋 ${slot.number}` }] : []
  )
  if (!saved.length) {
    return null
  }
  const changeTarget = (value: string) => {
    setTarget(Number(value))
    setBase(0)
  }
  const right = saved.find((s) => s.number === target) ?? saved[0]
  const columns = mobile ? [worn, right] : [worn, ...saved]
  const basis = metrics(example, columns.find((s) => s.number === base)?.draft ?? worn.draft)
  const values = columns.map((c) => metrics(example, c.draft))
  const stats = [
    { key: 'fame', label: '명성', kind: 'fame' },
    {
      key: 'score',
      label: toScoreView(example.detail.card).label,
      kind: example.role === 'dealer' ? 'equipment' : 'buff'
    },
    { key: 'buff', label: '버프 강화', kind: null }
  ] as const
  const rows: [string, (d: Draft) => string][] = [
    [
      '무기',
      (d) => {
        const weapon = d.rows[0]
        if (weapon.item === EMPTY) {
          return EMPTY
        }

        return `${weapon.kind} +${weapon.level}`
      }
    ],
    ['증폭', (d) => `${d.rows.filter((r) => r.kind === '증폭').length}부위`],
    ['풀조율', (d) => `${d.rows.filter((r) => r.tune === 3).length}부위`],
    ['태초 결정', (d) => `${d.crystals.filter((c) => c.grade === '태초').length}개`],
    ['진의', (d) => `${d.step}단계`],
    ['아바타', (d) => (d.avatar.startsWith('종결') ? '종결' : '현재 착용')]
  ]

  return (
    <>
      {mobile && (
        <div className="sim-field mt-3">
          비교 대상
          <Choice
            label="비교 대상"
            options={saved.map((s) => String(s.number))}
            value={String(right.number)}
            change={changeTarget}
          />
        </div>
      )}
      <table className="sim-comparison">
        <thead>
          <tr>
            <th>기준 열</th>
            {columns.map((c) => {
              const changeBase = () => setBase(c.number)

              return (
                <th key={c.number}>
                  <div className="mb-2 break-all">{c.name}</div>
                  <Button
                    variant={c.number === base ? 'primary' : 'secondary'}
                    size="sm"
                    aria-pressed={c.number === base}
                    aria-label={`${c.number || '착용 중'} 기준`}
                    onClick={changeBase}
                  >
                    {c.number > 0 && `${c.number} `}
                    {c.number === base ? '기준' : '기준 선택'}
                  </Button>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {stats.map(({ key, label, kind }) => (
            <tr key={key}>
              <th>{label}</th>
              {values.map((v, i) => (
                <td key={columns[i].number}>
                  {kind !== null ? (
                    <CharacterMetric kind={kind} value={v[key]} />
                  ) : (
                    <strong>Lv. {formatNumber(v[key])}</strong>
                  )}
                  <div>
                    <Delta value={v[key] - basis[key]} />
                  </div>
                </td>
              ))}
            </tr>
          ))}
          {rows.map(([label, render]) => (
            <tr key={label}>
              <th>{label}</th>
              {columns.map((c) => (
                <td key={c.number}>{render(c.draft)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
