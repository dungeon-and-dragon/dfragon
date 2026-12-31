import { formatNumber } from '@dfragon/lib/number-format'
import {
  Button,
  Checkbox,
  ChevronRightIcon,
  ChipGroup,
  IconButton,
  ItemDetailCard,
  type ItemDetail,
  NumberField,
  Popover,
  RefreshIcon,
  SearchIcon,
  Select,
  SpinnerIcon,
  StatusChip,
  Switch,
  TextField,
  TextFieldInput,
  ToggleChipGroup,
  Tooltip
} from '@dfragon/ui'
import { type CSSProperties, useState } from 'react'
import { SkillSprite } from '#entities/catalog'
import { ItemIcon, Portrait, RarityBadge, ServerBadge } from '#entities/character'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'
import { previewCharacter } from '#pages/multisearch/api/card-preview.fixture'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { SquircleVariantCard, VariantToolbar } from './SquircleScope'
import {
  MATRIX_PRESET_ITEMS,
  MATRIX_PRESET_VARIANTS,
  type MatrixPreset,
  type SquircleVariant,
  variantOf
} from './squircle-variants'

const SERVERS = [
  { value: 'cain', label: '카인' },
  { value: 'diregie', label: '디레지에' },
  { value: 'siroco', label: '시로코' },
  { value: 'bakal', label: '바칼' }
] as const

const PERIOD_ITEMS = [
  { value: 'half', label: '반년' },
  { value: 'quarter', label: '분기' },
  { value: 'month', label: '한 달' }
] as const

const TIER_ITEMS = [
  { value: 'end', label: '종결' },
  { value: 'near', label: '준종결' },
  { value: 'alt', label: '배럭' }
] as const

const SAMPLE_EQUIPMENT = storyCharacterDetail('dealer').equipment.equipment
const WEAPON_ITEM_ID = SAMPLE_EQUIPMENT[0]?.itemId ?? null
const JACKET_ITEM_ID = SAMPLE_EQUIPMENT[2]?.itemId ?? null
const PANTS_ITEM_ID = SAMPLE_EQUIPMENT[3]?.itemId ?? null
const SAMPLE_ITEM_IDS = {
  weapon: WEAPON_ITEM_ID,
  jacket: JACKET_ITEM_ID,
  pants: PANTS_ITEM_ID
}

const SKILL_SPRITE = './boards/skills-priest.png'

const SAMPLE_SKILLS = [
  { skillId: 1, name: '기본기 숙련', icon: { sprite: SKILL_SPRITE, x: 56, y: 0 } },
  { skillId: 2, name: '세례의 불길', icon: { sprite: SKILL_SPRITE, x: 112, y: 0 } },
  { skillId: 3, name: '참수', icon: { sprite: SKILL_SPRITE, x: 308, y: 0 } },
  { skillId: 4, name: '성화', icon: { sprite: SKILL_SPRITE, x: 28, y: 28 } }
] as const

const SAMPLE_ITEM_DETAIL: ItemDetail = {
  name: '검은 질병의 멸룡검 발뭉',
  rarity: '태초',
  availableLevel: 115,
  typeDetail: '대검',
  fame: 3284,
  status: [
    { name: '물리 공격력', value: '1,692' },
    { name: '힘', value: '128' }
  ],
  explain: '최종 데미지 증가 +12%',
  flavorText: null
}

const SAMPLE_CARD_OPTIONS = {
  slots: ['무기'],
  rows: [
    { name: '모든 속성 강화', value: '+15', emphasized: true },
    { name: '물리 크리티컬', value: '+3%', emphasized: false }
  ]
} as const

function VariantColumn({ variant }: { variant: SquircleVariant }): React.JSX.Element {
  const [scope, setScope] = useState<HTMLDivElement | null>(null)
  const [server, setServer] = useState<string | null>('siroco')
  const [reinforce, setReinforce] = useState(12)
  const [period, setPeriod] = useState<(typeof PERIOD_ITEMS)[number]['value']>('half')
  const [tier, setTier] = useState<(typeof TIER_ITEMS)[number]['value'] | null>('end')
  const [segment, setSegment] = useState<(typeof TIER_ITEMS)[number]['value']>('end')
  const [underline, setUnderline] = useState<(typeof PERIOD_ITEMS)[number]['value']>('half')

  return (
    <SquircleVariantCard
      variant={variant}
      scopeRef={setScope}
      bodyClassName="squircle3048-matrix-body"
    >
      <div className="squircle3048-group">
        <h3 className="squircle3048-group-label">버튼</h3>
        <div className="squircle3048-row">
          <Button size="sm" variant="primary">
            확인
          </Button>
          <Button size="sm" variant="secondary">
            갱신
          </Button>
          <Button size="sm" variant="ghost">
            취소
          </Button>
          <Button size="sm" variant="danger">
            삭제
          </Button>
        </div>
        <div className="squircle3048-row">
          <Button size="md" variant="primary">
            검색
          </Button>
          <Button size="lg" variant="secondary">
            비교
          </Button>
          <Button size="sm" variant="secondary" loading>
            받는 중
          </Button>
          <IconButton size="sm" aria-label="새로고침" icon={<RefreshIcon />} />
          <IconButton size="md" aria-label="검색" icon={<SearchIcon />} />
        </div>
      </div>

      <div className="squircle3048-group">
        <h3 className="squircle3048-group-label">입력, 숫자, 셀렉트</h3>
        <div className="squircle3048-col">
          <TextField size="sm">
            <TextFieldInput aria-label="캐릭터 이름" defaultValue="캐릭터1" />
          </TextField>
          <TextField size="md" invalid>
            <TextFieldInput aria-label="오류 입력" defaultValue="모험단1" />
          </TextField>
          <div className="squircle3048-row">
            <NumberField
              aria-label="강화 수치"
              value={reinforce}
              onValueChange={setReinforce}
              min={0}
              max={20}
              format={{ signDisplay: 'always' }}
            />
            <Select.Root value={server} onValueChange={setServer} items={SERVERS}>
              <Select.Trigger size="sm" aria-label="서버">
                <Select.Value />
              </Select.Trigger>
              <Select.Popup aria-label="서버" container={scope}>
                {SERVERS.map((item) => (
                  <Select.Item key={item.value} value={item.value}>
                    <Select.ItemText>{item.label}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Root>
          </div>
        </div>
      </div>

      <div className="squircle3048-group">
        <h3 className="squircle3048-group-label">작은 요소</h3>
        <div className="squircle3048-row">
          <Checkbox aria-label="선택 안 함" />
          <Checkbox aria-label="선택함" defaultChecked />
          <Checkbox aria-label="비활성 선택" defaultChecked disabled />
          <Switch aria-label="꺼짐" />
          <Switch aria-label="켜짐" defaultChecked />
          <Switch aria-label="비활성 켜짐" defaultChecked disabled />
        </div>
        <div className="squircle3048-row">
          <ServerBadge serverId="cain" />
          <span className="badge bg-inset text-fg-muted">본캐</span>
          <span className="badge badge-sm border border-current text-fg-muted">
            {formatNumber(105)}
          </span>
          <RarityBadge rarity="primordial">태초</RarityBadge>
          <RarityBadge rarity="epic">에픽</RarityBadge>
        </div>
      </div>

      <div className="squircle3048-group">
        <h3 className="squircle3048-group-label">상태 칩, 원형 요소</h3>
        <div className="squircle3048-row">
          <StatusChip tone="success" size="sm">
            연결됨
          </StatusChip>
          <StatusChip tone="warning" size="sm">
            지연
          </StatusChip>
          <StatusChip tone="danger" size="sm">
            실패
          </StatusChip>
          <StatusChip tone="signal" size="sm" busy>
            진행 중
          </StatusChip>
        </div>
        <div className="squircle3048-row">
          <span className="status-dot text-fg-success" aria-label="상태 점" />
          <SpinnerIcon
            className="status-spinner text-signal"
            aria-hidden={false}
            role="img"
            aria-label="스피너"
          />
          <span className="inline-grid size-8 shrink-0 place-items-center rounded-full bg-signal font-semibold text-xs text-on-signal">
            캐1
          </span>
          <button
            type="button"
            aria-label="다음"
            className="inline-flex size-[36px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-line-strong bg-surface text-fg focus-ring"
          >
            <ChevronRightIcon className="size-icon-sm" />
          </button>
          <span className="inline-flex h-control-xs items-center rounded-full border border-line bg-surface px-3 text-xs text-fg-muted">
            원형 배지
          </span>
        </div>
      </div>

      <div className="squircle3048-group">
        <h3 className="squircle3048-group-label">칩, 세그먼트 칩</h3>
        <div className="squircle3048-col">
          <ChipGroup
            aria-label="기간"
            items={PERIOD_ITEMS}
            value={period}
            onValueChange={setPeriod}
          />
          <ToggleChipGroup
            aria-label="등급"
            items={TIER_ITEMS}
            value={tier}
            onValueChange={setTier}
          />
          <SegmentedChips>
            <ChipGroup
              aria-label="세그먼트 등급"
              items={TIER_ITEMS}
              value={segment}
              onValueChange={setSegment}
            />
          </SegmentedChips>
          <SegmentedChips variant="underline">
            <ChipGroup
              aria-label="밑줄 기간"
              items={PERIOD_ITEMS}
              value={underline}
              onValueChange={setUnderline}
            />
          </SegmentedChips>
        </div>
      </div>

      <div className="squircle3048-group">
        <h3 className="squircle3048-group-label">아이콘</h3>
        <div className="squircle3048-row">
          <ItemIcon itemId={null} src="./boards/auction2697/diregie.png" rarity="primordial" />
          <ItemIcon itemId={SAMPLE_ITEM_IDS.weapon} rarity="primordial" />
          <ItemIcon itemId={SAMPLE_ITEM_IDS.jacket} rarity="epic" />
          <ItemIcon itemId={SAMPLE_ITEM_IDS.pants} rarity="legendary" />
          <ItemIcon itemId={null} rarity="unique" />
        </div>
        <div className="squircle3048-row">
          {SAMPLE_SKILLS.map((skill) => (
            <span
              key={skill.skillId}
              className="size-game-icon box-border inline-flex shrink-0 items-center justify-center rounded-icon border border-line-strong bg-inset"
            >
              <SkillSprite icon={skill.icon} label={skill.name} />
            </span>
          ))}
        </div>
      </div>

      <div className="squircle3048-group">
        <h3 className="squircle3048-group-label">초상화</h3>
        <div className="squircle3048-row items-end">
          <span className="portrait portrait-sm">
            <Portrait
              src={previewCharacter.image}
              face={previewCharacter.face}
              jobName={previewCharacter.jobName}
            />
          </span>
          <span className="portrait portrait-md">
            <Portrait
              src={previewCharacter.image}
              face={previewCharacter.face}
              jobName={previewCharacter.jobName}
            />
          </span>
          <span className="portrait portrait-lg">
            <Portrait
              src={previewCharacter.image}
              face={previewCharacter.face}
              jobName={previewCharacter.jobName}
            />
          </span>
        </div>
      </div>

      <div className="squircle3048-group">
        <h3 className="squircle3048-group-label">팝오버, 툴팁, 패널</h3>
        <div className="squircle3048-col">
          <div className="squircle3048-row">
            <Popover.Root>
              <Popover.Trigger render={<Button size="sm" variant="secondary" />}>
                팝오버
              </Popover.Trigger>
              <Popover.Popup container={scope}>
                <div className="confirm-popover">
                  <Popover.Title>고정을 취소하시겠습니까?</Popover.Title>
                  <div className="confirm-popover-actions">
                    <Popover.Close render={<Button size="sm" variant="secondary" />}>
                      유지
                    </Popover.Close>
                    <Popover.Close render={<Button size="sm" variant="primary" />}>
                      취소
                    </Popover.Close>
                  </div>
                </div>
              </Popover.Popup>
            </Popover.Root>
            <Tooltip.Provider>
              <Tooltip.Root>
                <Tooltip.Trigger render={<Button size="sm" variant="secondary" />}>
                  툴팁
                </Tooltip.Trigger>
                <Tooltip.Popup container={scope}>장비 점수 {formatNumber(1_369_647)}</Tooltip.Popup>
              </Tooltip.Root>
            </Tooltip.Provider>
          </div>

          <div className="popover squircle3048-inline-popover">
            <div className="confirm-popover">
              <p className="popover-title">고정을 취소하시겠습니까?</p>
              <div className="confirm-popover-actions">
                <Button size="sm" variant="secondary">
                  유지
                </Button>
                <Button size="sm" variant="primary">
                  고정 취소
                </Button>
              </div>
            </div>
          </div>

          <div className="squircle3048-row">
            <div className="tooltip" role="tooltip">
              장비 점수 {formatNumber(1_369_647)}
            </div>
          </div>

          <div className="tooltip-card tooltip-item squircle3048-inline-tooltip-item">
            <ItemDetailCard
              item={SAMPLE_ITEM_DETAIL}
              icon={
                <ItemIcon
                  itemId={null}
                  src="./boards/auction2697/diregie.png"
                  rarity="primordial"
                />
              }
              card={SAMPLE_CARD_OPTIONS}
            />
          </div>

          <div className="rounded-panel border border-line bg-surface p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-sm">캐릭터1</span>
              <span className="num text-game-fame font-semibold">{formatNumber(136_647)}</span>
            </div>
          </div>
        </div>
      </div>
    </SquircleVariantCard>
  )
}

export function ComponentMatrixBoard(): React.JSX.Element {
  const [preset, setPreset] = useState<MatrixPreset>('all')
  const visibleVariants = MATRIX_PRESET_VARIANTS[preset].map(variantOf)
  const gridStyle = { '--squircle3048-cols': visibleVariants.length } as CSSProperties

  return (
    <div className="squircle3048-board">
      <VariantToolbar
        title="공용 컴포넌트"
        ariaLabel="비교 묶음"
        items={MATRIX_PRESET_ITEMS}
        value={preset}
        onValueChange={setPreset}
      />
      <div className="squircle3048-matrix-grid" style={gridStyle}>
        {visibleVariants.map((variant) => (
          <VariantColumn key={variant.id} variant={variant} />
        ))}
      </div>
    </div>
  )
}
