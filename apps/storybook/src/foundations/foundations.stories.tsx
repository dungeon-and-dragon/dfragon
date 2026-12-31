import type { Meta, StoryObj } from '@storybook/react-vite'
import themeSource from '@dfragon/design/theme.css?raw'
import {
  AdventureIcon,
  ArrowLineDownIcon,
  ArrowLineUpIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  BlogIcon,
  CaretDoubleLeftIcon,
  CaretDoubleRightIcon,
  ChatTextIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  CloseIcon,
  CopyIcon,
  DiscordLogoIcon,
  DotsSixVerticalIcon,
  DotsThreeIcon,
  EnchantIcon,
  EnchantStatusIcon,
  EnvelopeIcon,
  EpicSoulIcon,
  ExternalLinkIcon,
  EyeIcon,
  EyeSlashIcon,
  FameIcon,
  FilterIcon,
  HeartIcon,
  HomeIcon,
  InfoIcon,
  ListIcon,
  MinusIcon,
  MonitorIcon,
  MoonIcon,
  PinIcon,
  PlusIcon,
  QuestionIcon,
  RefreshIcon,
  SearchIcon,
  SimulatorIcon,
  SlidersIcon,
  SoulPriceIcon,
  SpinnerIcon,
  StarIcon,
  SunIcon,
  TrashIcon,
  TriangleIcon,
  ViewfinderIcon,
  WarningIcon,
  WarningCircleIcon
} from '@dfragon/ui'
import {
  ClassSamples,
  ColorTokens,
  HeightTokens,
  IconSet,
  MotionTokens,
  PrimitiveScale,
  RadiusTokens,
  Section,
  ShadowTokens,
  SpacingTokens,
  SquareTokens,
  TypographyTokens,
  ValueTokens
} from './sections'
import { readThemeTokens, tokensIn } from './theme-tokens'

const tokens = readThemeTokens(themeSource)
const webTokens = readThemeTokens(themeSource, 'public-web')
const webTokenValues = Object.fromEntries(webTokens.map(({ name, value }) => [name, value]))
const webSampleStyle = {
  colorScheme: 'only light',
  ...webTokenValues
}
const webSurfaces = ['--color-web-outer', '--color-canvas']
const webTypeRoles = [
  ['화면 제목', 'screen-title', '캐릭터 검색'],
  ['섹션 제목', 'text-sm font-semibold text-fg', '장비'],
  ['필터 행 라벨', 'text-xs font-semibold text-fg-muted', '검색 기준'],
  ['입력값', 'text-sm font-normal text-fg', '캐릭터1'],
  ['선택값', 'text-sm font-semibold text-fg', '명성'],
  ['기본값', 'text-sm font-normal text-fg-muted', '무기 전체'],
  ['Placeholder', 'text-sm font-normal text-fg-placeholder', '캐릭터 이름'],
  ['보조 설명', 'text-xs font-normal text-fg-subtle', '마지막 갱신'],
  ['비활성화', 'text-sm font-normal text-fg-disabled', '확인']
] as const
const colorTokens = tokensIn(tokens, 'color')
const primitiveTokens = colorTokens.filter((token) => token.name.startsWith('--gray-'))
const gradientTokens = colorTokens.filter((token) => token.name.startsWith('--gradient-'))
const roleColorTokens = colorTokens.filter((token) => token.name.startsWith('--color-'))
const sizeTokens = tokensIn(tokens, 'size')
const heightTokens = sizeTokens.filter((token) => token.name.startsWith('--height-'))
const containerTokens = sizeTokens.filter((token) => token.name.startsWith('--container-'))
const iconTokens = sizeTokens.filter((token) => token.name.startsWith('--size-'))
const iconSizeTokens = iconTokens.filter((token) => token.name.startsWith('--size-icon-'))
const ICONS = [
  { name: 'AdventureIcon', Icon: AdventureIcon },
  { name: 'ArrowLineDownIcon', Icon: ArrowLineDownIcon },
  { name: 'ArrowLineUpIcon', Icon: ArrowLineUpIcon },
  { name: 'ArrowRightIcon', Icon: ArrowRightIcon },
  { name: 'ArrowUpRightIcon', Icon: ArrowUpRightIcon },
  { name: 'BlogIcon', Icon: BlogIcon },
  { name: 'CaretDoubleLeftIcon', Icon: CaretDoubleLeftIcon },
  { name: 'CaretDoubleRightIcon', Icon: CaretDoubleRightIcon },
  { name: 'ChatTextIcon', Icon: ChatTextIcon },
  { name: 'CheckIcon', Icon: CheckIcon },
  { name: 'ChevronDownIcon', Icon: ChevronDownIcon },
  { name: 'ChevronLeftIcon', Icon: ChevronLeftIcon },
  { name: 'ChevronRightIcon', Icon: ChevronRightIcon },
  { name: 'ChevronUpIcon', Icon: ChevronUpIcon },
  { name: 'CloseIcon', Icon: CloseIcon },
  { name: 'CopyIcon', Icon: CopyIcon },
  { name: 'DiscordLogoIcon', Icon: DiscordLogoIcon },
  { name: 'DotsSixVerticalIcon', Icon: DotsSixVerticalIcon },
  { name: 'DotsThreeIcon', Icon: DotsThreeIcon },
  { name: 'EnchantIcon', Icon: EnchantIcon },
  { name: 'EnchantStatusIcon', Icon: EnchantStatusIcon },
  { name: 'EnvelopeIcon', Icon: EnvelopeIcon },
  { name: 'EpicSoulIcon', Icon: EpicSoulIcon },
  { name: 'ExternalLinkIcon', Icon: ExternalLinkIcon },
  { name: 'EyeIcon', Icon: EyeIcon },
  { name: 'EyeSlashIcon', Icon: EyeSlashIcon },
  { name: 'FameIcon', Icon: FameIcon },
  { name: 'FilterIcon', Icon: FilterIcon },
  { name: 'HeartIcon', Icon: HeartIcon },
  { name: 'HeartIcon filled', Icon: HeartIcon, props: { filled: true } },
  { name: 'HomeIcon', Icon: HomeIcon },
  { name: 'InfoIcon', Icon: InfoIcon },
  { name: 'ListIcon', Icon: ListIcon },
  { name: 'MinusIcon', Icon: MinusIcon },
  { name: 'MonitorIcon', Icon: MonitorIcon },
  { name: 'MoonIcon', Icon: MoonIcon },
  { name: 'PinIcon', Icon: PinIcon },
  { name: 'PinIcon filled', Icon: PinIcon, props: { filled: true } },
  { name: 'PlusIcon', Icon: PlusIcon },
  { name: 'QuestionIcon', Icon: QuestionIcon },
  { name: 'RefreshIcon', Icon: RefreshIcon },
  { name: 'SearchIcon', Icon: SearchIcon },
  { name: 'SimulatorIcon', Icon: SimulatorIcon },
  { name: 'SlidersIcon', Icon: SlidersIcon },
  { name: 'SoulPriceIcon', Icon: SoulPriceIcon },
  { name: 'SpinnerIcon', Icon: SpinnerIcon },
  { name: 'StarIcon', Icon: StarIcon },
  { name: 'StarIcon filled', Icon: StarIcon, props: { filled: true } },
  { name: 'SunIcon', Icon: SunIcon },
  { name: 'TrashIcon', Icon: TrashIcon },
  { name: 'TriangleIcon', Icon: TriangleIcon },
  { name: 'ViewfinderIcon', Icon: ViewfinderIcon },
  { name: 'WarningIcon', Icon: WarningIcon },
  { name: 'WarningCircleIcon', Icon: WarningCircleIcon }
] as const

const meta = {
  title: 'Foundations'
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const Color: Story = {
  render: () => (
    <div className="grid gap-12">
      <Section title="공개 웹 배경">
        <div className="grid gap-3 bg-canvas p-3 text-fg" style={webSampleStyle}>
          {webSurfaces.map((name) => (
            <div key={name} className="flex items-center gap-3">
              <span className="size-8 border border-line" style={{ background: `var(${name})` }} />
              <code className="font-sans text-xs">{name}</code>
            </div>
          ))}
        </div>
      </Section>
      <Section title="원색 단계">
        <PrimitiveScale tokens={primitiveTokens} />
      </Section>
      <Section title="역할 색">
        <ColorTokens tokens={roleColorTokens} all={tokens} />
      </Section>
      <Section title="그라데이션">
        <ColorTokens tokens={gradientTokens} all={tokens} />
      </Section>
    </div>
  )
}

export const Typography: Story = {
  render: () => (
    <div className="grid gap-12">
      <Section title="공개 웹 글자 역할">
        <div className="bg-canvas p-3 font-sans text-fg" style={webSampleStyle}>
          <ClassSamples
            samples={webTypeRoles.map(([name, className, text]) => ({
              name,
              sample: <span className={className}>{text}</span>
            }))}
          />
        </div>
      </Section>
      <Section title="글자">
        <TypographyTokens tokens={tokensIn(tokens, 'typography')} />
      </Section>
    </div>
  )
}

export const Spacing: Story = {
  render: () => (
    <Section title="간격">
      <SpacingTokens tokens={tokensIn(tokens, 'spacing')} />
    </Section>
  )
}

export const Size: Story = {
  render: () => (
    <div className="grid gap-12">
      <Section title="높이">
        <HeightTokens tokens={heightTokens} />
      </Section>
      <Section title="아이콘">
        <SquareTokens tokens={iconTokens} />
      </Section>
      <Section title="컨테이너 폭">
        <ValueTokens tokens={containerTokens} />
      </Section>
    </div>
  )
}

export const Icon: Story = {
  render: () => (
    <Section title="아이콘">
      <IconSet icons={ICONS} sizes={iconSizeTokens} />
    </Section>
  )
}

export const Radius: Story = {
  render: () => (
    <Section title="Radius">
      <RadiusTokens tokens={tokensIn(tokens, 'radius')} />
    </Section>
  )
}

export const Layer: Story = {
  render: () => (
    <Section title="z-index">
      <ValueTokens tokens={tokensIn(tokens, 'layer')} />
    </Section>
  )
}

export const Breakpoint: Story = {
  render: () => (
    <Section title="Breakpoint">
      <ValueTokens tokens={tokensIn(tokens, 'breakpoint')} />
    </Section>
  )
}

export const Shadow: Story = {
  render: () => (
    <Section title="그림자">
      <ShadowTokens tokens={tokensIn(tokens, 'shadow')} />
    </Section>
  )
}

export const Motion: Story = {
  render: () => (
    <Section title="모션">
      <MotionTokens tokens={tokensIn(tokens, 'motion')} />
    </Section>
  )
}

export const NumberText: Story = {
  name: 'Number',
  render: () => (
    <Section title="숫자">
      <ClassSamples
        samples={[
          { name: 'num', sample: <span className="num">98,412</span> },
          {
            name: 'num text-xs',
            sample: <span className="num text-xs text-fg-subtle">Lv 115</span>
          },
          {
            name: 'num font-semibold',
            sample: <span className="num font-semibold text-game-fame">98,412</span>
          }
        ]}
      />
    </Section>
  )
}

export const Stat: Story = {
  render: () => (
    <Section title="요약 숫자와 라벨">
      <ClassSamples
        samples={[
          {
            name: 'stat',
            sample: (
              <dl className="flex gap-8">
                <div className="stat">
                  <dt className="stat-label">클리어율</dt>
                  <dd className="stat-value">82%</dd>
                </div>
                <div className="stat">
                  <dt className="stat-label">명성</dt>
                  <dd className="stat-value text-game-fame">98,412</dd>
                </div>
              </dl>
            )
          },
          { name: 'label', sample: <span className="label">마지막 갱신</span> }
        ]}
      />
    </Section>
  )
}

export const Portrait: Story = {
  render: () => (
    <Section title="초상화 틀">
      <ClassSamples
        samples={[
          { name: 'portrait portrait-sm', sample: <span className="portrait portrait-sm" /> },
          { name: 'portrait portrait-md', sample: <span className="portrait portrait-md" /> },
          { name: 'portrait portrait-lg', sample: <span className="portrait portrait-lg" /> }
        ]}
      />
    </Section>
  )
}

export const Link: Story = {
  render: () => (
    <Section title="텍스트 링크">
      <ClassSamples
        samples={[
          {
            name: 'link',
            sample: (
              <>
                <a className="link font-semibold" href="#link">
                  캐릭터1
                </a>
                <a className="link text-fg-adventure" href="#link">
                  모험단1
                </a>
                <a className="link text-fg-guild" href="#link">
                  길드1
                </a>
              </>
            )
          }
        ]}
      />
    </Section>
  )
}

export const Skeleton: Story = {
  render: () => (
    <Section title="Skeleton">
      <ClassSamples
        samples={[
          { name: 'skeleton portrait-sm', sample: <span className="skeleton portrait-sm" /> },
          { name: 'skeleton-text', sample: <span className="skeleton-text w-[88px]" /> },
          {
            name: 'skeleton-text skeleton-text-xs',
            sample: <span className="skeleton-text skeleton-text-xs w-[40px]" />
          }
        ]}
      />
    </Section>
  )
}
