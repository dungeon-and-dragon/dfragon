import { formatNumber } from '@dfragon/lib/number-format'
import { Tooltip } from '@dfragon/ui'
import {
  type SkillLevelAction,
  type SkillMarks,
  type SkillWindow,
  type SkillWindowIcon,
  SkillSprite
} from '#entities/catalog'
import { type SkillAdoptionSource, SkillAdoptionHover } from './SkillAdoptionTooltip'
import { SkillIconMarks } from './SkillIconMarks'

const COMMON_ROW = 0

// 스킬 창은 11열(col 0~10)이다. 아이콘은 직업 sprite에서 28×28씩 잘라 그린다.
const SKILL_WINDOW_COLUMNS = 11
const SKILL_WINDOW_BORDER_WIDTH = 1
const SKILL_WINDOW_MIN_WIDTH = 280

// 칸 길이는 아이콘 28px 기준의 수다. 기본 배치의 넓은 칸(522px 이상)은 36 + 11 × 44 + 테두리를 열 폭에 맞춰 키운다.
// 좁은 칸은 간격을 줄인 26 + 11 × 32 + 6 + 테두리(386px)가 기준이다. 386px보다 좁으면 열 폭에 맞춰 줄이고,
// 386~521px에서는 아이콘을 배율 1로 두고 스킬 열 간격만 늘려 창이 열 폭을 꽉 채운다. 그래서 좁은 칸에서
// 스킬 한 열의 폭은 바깥 열 폭에서 줄 라벨, 끝 여백, 테두리를 뺀 값의 11분의 1이다.
// 좁은 칸의 끝 여백 6은 마지막 열 아이콘 밖으로 7px 나오는 강화 표식이 창 밖으로 넘치지 않게 둔다.
// sprite의 전체 크기를 모르므로 background-size 대신 zoom으로 아이콘 배율을 바꾸는데, zoom은 단위 없는 수만 받아
// tan(atan2())로 길이 비율을 수로 바꾼다. 배율이 열 폭에서 정해져 길이는 CSS 변수로 계산해 style로 준다.
const SKILL_WINDOW_LAYOUT = [
  '[--skill-label-width:26] [--skill-cell-height:42] [--skill-end-space:6]',
  '[--skill-scale:min(1,tan(atan2(100cqi,386px)))]',
  '[--skill-cell-width:calc((100cqi_-_(var(--skill-label-width)_+_var(--skill-end-space)_+_2)_*_var(--skill-scale)_*_1px)_/_11)]',
  '@min-[522px]:[--skill-label-width:36] @min-[522px]:[--skill-cell-height:48] @min-[522px]:[--skill-end-space:0]',
  '@min-[522px]:[--skill-scale:max(1,tan(atan2(100cqi,522px)))]',
  '@min-[522px]:[--skill-cell-width:calc(44px_*_var(--skill-scale))]'
].join(' ')

// 532px에서는 기존 높이를 넘지 않게 두고, 576px까지 아이콘과 행을 각각 8px 키운다.
// 끝 여백은 마지막 열의 아이콘 가운데에서 27px까지 나오는 강화 표식을 수용한다.
const SKILL_WINDOW_READ_LAYOUT = [
  'bg-canvas [&_[data-skill-evolution]]:-bottom-[3px] [&_[data-skill-enhancement]]:-top-[1px]',
  '@max-[522px]:[--skill-cell-gap:2px]',
  '@max-[522px]:[--skill-icon-scale:min(var(--skill-scale),tan(atan2(calc(var(--skill-cell-height)_*_var(--skill-scale)_*_1px_-_12px_-_var(--skill-cell-gap)),28px)))]',
  '@max-[522px]:[&_[data-skill-evolution]]:-bottom-[1px] @max-[522px]:[&_[data-skill-enhancement]]:top-0',
  'sm:@min-[522px]:[--skill-window-width:min(100cqi,576px)]',
  'sm:@min-[522px]:[--skill-growth:tan(atan2(clamp(0px,calc(100cqi_-_532px),44px),44px))]',
  'sm:@min-[522px]:[--skill-scale:1] sm:@min-[522px]:[--skill-icon-scale:calc((28_+_8_*_var(--skill-growth))_/_28)]',
  'sm:@min-[522px]:[--skill-cell-height:calc(48_+_8_*_var(--skill-growth))] sm:@min-[522px]:[--skill-row-label-size:12]',
  'sm:@min-[522px]:[--skill-end-space:4]',
  'sm:@min-[522px]:[--skill-cell-width:calc((var(--skill-window-width)_-_(var(--skill-label-width)_+_var(--skill-end-space)_+_2)_*_1px)_/_11)]'
].join(' ')

const scaled = (length: string | number): string => `calc(${length} * var(--skill-scale) * 1px)`

const ROW_LABEL_SIZE = {
  width: scaled('var(--skill-label-width)'),
  height: scaled('var(--skill-cell-height)'),
  fontSize: scaled('var(--skill-row-label-size, 11)'),
  lineHeight: scaled(14)
}
const ROW_LINE_BORDER = { borderTop: `${scaled(1)} solid var(--color-line)` }
const ICON_SIZE = {
  width: 'var(--skill-cell-width)',
  height: scaled('var(--skill-cell-height)'),
  gap: `var(--skill-cell-gap, ${scaled(4)})`
}

const rowTop = (row: number): string => scaled(`${row} * var(--skill-cell-height)`)

const SKILL_CELL = 'absolute flex flex-col items-center justify-center'
const SKILL_BUTTON =
  'flex size-full flex-col items-center justify-center border-0 bg-transparent p-0 text-inherit'
// 선택 테두리는 아이콘 경계 안팎 1px씩이다. outline과 box-shadow로 나눠 그리면 Safari에서 zoom 배율이 1이 아닐 때 둘 사이가 벌어져
// outline 하나로 그린다.
const SELECTED_ICON = 'outline-2 -outline-offset-1 outline-solid outline-signal'

function cellPlacement(icon: SkillWindowIcon): React.CSSProperties {
  const left = `calc(${scaled('var(--skill-label-width)')} + ${icon.col} * var(--skill-cell-width))`
  const top = rowTop(icon.row)

  return { ...ICON_SIZE, left, top }
}

function SkillIconImage({
  icon,
  marks,
  selected,
  dim
}: {
  icon: SkillWindowIcon
  marks: SkillMarks | null
  selected: boolean
  dim: boolean
}): React.JSX.Element {
  return (
    // zoom은 아이콘과 함께 개화, 강화 표식과 선택 테두리도 같은 배율로 키운다.
    <span
      className={`relative block select-none ${selected ? SELECTED_ICON : ''}`}
      style={{ zoom: 'var(--skill-icon-scale, var(--skill-scale))' }}
    >
      <SkillSprite icon={icon.icon} label={icon.name} dim={dim} />
      {marks && (
        <SkillIconMarks marks={marks} evolution={icon.evolution} enhancement={icon.enhancement} />
      )}
    </span>
  )
}

type LevelRenderer = (icon: SkillWindowIcon) => React.ReactNode
type SkillTone = 'normal' | 'muted' | 'unlearned'

function SkillIcon({
  icon,
  tone = icon.learned ? 'normal' : 'unlearned',
  showMarks,
  renderLevel,
  source
}: {
  icon: SkillWindowIcon
  tone?: SkillTone
  showMarks: boolean
  renderLevel: LevelRenderer | undefined
  source: SkillAdoptionSource
}): React.JSX.Element {
  const picked = icon.evolution !== null || icon.enhancement !== null

  return (
    <SkillAdoptionHover
      skill={icon}
      source={source}
      trigger={
        <span
          data-skill-id={icon.skillId}
          data-muted={tone === 'muted' || undefined}
          className={`${SKILL_CELL} data-muted:[&_[role=img]]:opacity-45 data-muted:[&>.num]:opacity-70`}
          style={cellPlacement(icon)}
        />
      }
    >
      <SkillIconImage
        icon={icon}
        marks={showMarks ? source.marks : null}
        selected={picked}
        dim={tone === 'unlearned'}
      />
      {renderLevel?.(icon) ?? (
        <span className="num h-[12px] shrink-0 text-xs leading-[12px] font-normal whitespace-nowrap text-fg select-none">
          {icon.learned && icon.level !== null ? formatNumber(icon.level) : ''}
        </span>
      )}
    </SkillAdoptionHover>
  )
}

function SkillWindowFrame({
  skillWindow,
  children,
  layout = 'bg-inset',
  framed = true
}: {
  skillWindow: SkillWindow
  children: React.ReactNode
  layout?: string
  framed?: boolean
}): React.JSX.Element {
  const frame = framed
    ? 'rounded-control border-line max-sm:rounded-none max-sm:border-x-transparent'
    : 'border-transparent'
  const borderWidth = scaled(SKILL_WINDOW_BORDER_WIDTH)
  const width = `calc(${scaled('(var(--skill-label-width) + var(--skill-end-space))')} + ${SKILL_WINDOW_COLUMNS} * var(--skill-cell-width))`
  const height = rowTop(skillWindow.rows.length)

  return (
    // 스킬 창은 최소 폭보다 좁은 칸에서 화면 전체가 아니라 스킬 창만 가로로 스크롤한다.
    // 모바일에서는 SkillWindowColumns 칸의 좌우 여백(p-4)을 음수 margin으로 걷어 화면 폭을 다 쓴다.
    // 좌우 테두리는 폭 계산에 들어가므로 빼지 않고 투명하게만 한다.
    <div className="max-w-full overflow-x-auto @min-[280px]/comparison:overflow-visible max-sm:-mx-4 max-sm:max-w-none">
      <div className="@container" style={{ minWidth: SKILL_WINDOW_MIN_WIDTH }}>
        <div
          role="group"
          aria-label="스킬 창"
          className={`relative shrink-0 border-solid ${frame} ${SKILL_WINDOW_LAYOUT} ${layout}`}
          style={{ borderWidth, width, height }}
        >
          {skillWindow.rows.map(({ row, requiredLevel }) => {
            if (row === COMMON_ROW) {
              return null
            }
            const top = rowTop(row)

            return (
              <div key={row}>
                <div className="absolute inset-x-0 h-0" style={{ ...ROW_LINE_BORDER, top }} />
                <span
                  className="absolute left-0 flex items-center justify-center whitespace-nowrap text-fg-subtle select-none num"
                  style={{ ...ROW_LABEL_SIZE, top }}
                >
                  {requiredLevel !== null ? formatNumber(requiredLevel) : null}
                </span>
              </div>
            )
          })}
          {children}
        </div>
      </div>
    </div>
  )
}

export function SkillWindowGrid({
  skillWindow,
  source,
  renderLevel,
  toneOf,
  showMarks = true,
  framed = true
}: {
  skillWindow: SkillWindow
  source: SkillAdoptionSource
  renderLevel?: LevelRenderer
  toneOf?: (icon: SkillWindowIcon) => SkillTone
  showMarks?: boolean
  framed?: boolean
}): React.JSX.Element {
  const layout = framed
    ? `${SKILL_WINDOW_READ_LAYOUT} sm:@min-[522px]:mx-auto`
    : SKILL_WINDOW_READ_LAYOUT

  return (
    <SkillWindowFrame skillWindow={skillWindow} layout={layout} framed={framed}>
      {skillWindow.icons.map((icon) => (
        <SkillIcon
          key={`${icon.col},${icon.row}`}
          icon={icon}
          tone={toneOf?.(icon)}
          showMarks={showMarks}
          source={source}
          renderLevel={renderLevel}
        />
      ))}
    </SkillWindowFrame>
  )
}

export type SkillLevelCell = Readonly<{
  level: number | null
  dim: boolean
  locked: boolean
}>

function SkillLevelButton({
  icon,
  cell,
  marks,
  selected,
  tooltip,
  onPress
}: {
  icon: SkillWindowIcon
  cell: SkillLevelCell
  marks: SkillMarks
  selected: boolean
  tooltip: React.ReactNode
  onPress: (skillId: number, action: SkillLevelAction) => void
}): React.JSX.Element {
  function press(event: React.MouseEvent<HTMLButtonElement>): void {
    onPress(icon.skillId, event.shiftKey ? 'raiseToMax' : 'raise')
  }

  // 게임 스킬창처럼 우클릭은 레벨을 내리므로 브라우저 메뉴를 열지 않는다.
  function pressSecondary(event: React.MouseEvent<HTMLButtonElement>): void {
    event.preventDefault()
    onPress(icon.skillId, event.shiftKey ? 'lowerToMin' : 'lower')
  }

  return (
    // 레벨을 바꾸는 동안 설명을 계속 보이게 눌러도 닫지 않는다. 터치는 안쪽 버튼의 동작이 이기도록 버튼을 감싼 요소를 trigger로 둔다.
    <Tooltip.Root disableHoverablePopup>
      <Tooltip.Trigger
        delay={0}
        closeDelay={0}
        closeOnClick={false}
        render={<span className={SKILL_CELL} style={cellPlacement(icon)} />}
      >
        <button
          type="button"
          aria-pressed={selected}
          aria-label={`${icon.name} ${formatNumber(cell.level ?? 0)}레벨`}
          data-skill-id={icon.skillId}
          className={`${SKILL_BUTTON} ${cell.locked ? 'cursor-default' : 'cursor-pointer'}`}
          style={{ gap: ICON_SIZE.gap }}
          onClick={press}
          onContextMenu={pressSecondary}
        >
          <SkillIconImage icon={icon} marks={marks} selected={selected} dim={cell.dim} />
        </button>
      </Tooltip.Trigger>
      {/* 넓은 설명은 화면 안으로 옮긴다(sticky). align이 center면 뒤집기 전에 옮겨 아이콘을 덮는다. */}
      <Tooltip.Popup side="right" align="start" sticky>
        {tooltip}
      </Tooltip.Popup>
    </Tooltip.Root>
  )
}

export function SkillLevelingGrid({
  skillWindow,
  cellOf,
  tooltipOf,
  selectedSkillId,
  onPress
}: {
  skillWindow: SkillWindow
  cellOf: (icon: SkillWindowIcon) => SkillLevelCell
  tooltipOf: (icon: SkillWindowIcon) => React.ReactNode
  selectedSkillId: number | null
  onPress: (skillId: number, action: SkillLevelAction) => void
}): React.JSX.Element {
  return (
    <SkillWindowFrame skillWindow={skillWindow}>
      {skillWindow.icons.map((icon) => (
        <SkillLevelButton
          key={`${icon.col},${icon.row}`}
          icon={icon}
          cell={cellOf(icon)}
          marks={skillWindow.marks}
          selected={icon.skillId === selectedSkillId}
          tooltip={tooltipOf(icon)}
          onPress={onPress}
        />
      ))}
    </SkillWindowFrame>
  )
}
