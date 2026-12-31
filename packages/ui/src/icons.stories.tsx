import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  AdventureIcon,
  ArrowLineDownIcon,
  ArrowLineUpIcon,
  ArrowUpRightIcon,
  BlogIcon,
  CaretDoubleLeftIcon,
  CaretDoubleRightIcon,
  ChatTextIcon,
  DiscordLogoIcon,
  DotsSixVerticalIcon,
  DotsThreeIcon,
  EnchantIcon,
  EnchantStatusIcon,
  EnvelopeIcon,
  EpicSoulIcon,
  EyeIcon,
  EyeSlashIcon,
  FameIcon,
  FilterIcon,
  HomeIcon,
  InfoIcon,
  ListIcon,
  QuestionIcon,
  SearchIcon,
  SimulatorIcon,
  SlidersIcon,
  SoulPriceIcon,
  SpinnerIcon,
  StarIcon,
  TrashIcon,
  TriangleIcon,
  ViewfinderIcon,
  WarningCircleIcon
} from './icons'

const meta = { title: 'Components/Icons' } satisfies Meta

export default meta

export const Fame: StoryObj<typeof meta> = {
  name: '명성',
  render: () => <FameIcon className="size-icon-sm" />
}

export const Sidebar: StoryObj<typeof meta> = {
  name: '사이드바',
  render: () => (
    <div className="grid gap-3 text-sm">
      <span className="flex items-center gap-2">
        <HomeIcon className="size-icon-sm" />홈
      </span>
      <span className="flex items-center gap-2">
        <SearchIcon className="size-icon-sm" />
        캐릭터 검색
      </span>
      <span className="flex items-center gap-2">
        <FilterIcon className="size-icon-sm" />
        조건 검색
      </span>
      <span className="flex items-center gap-2">
        <AdventureIcon className="size-icon-sm" />
        모험단
      </span>
      <span className="flex items-center gap-2">
        <ViewfinderIcon className="size-icon-sm" />
        멀티서치
      </span>
      <span className="flex items-center gap-2">
        <SimulatorIcon className="size-icon-sm" />
        장비 시뮬레이터
      </span>
      <span className="flex items-center gap-2">
        <EnchantIcon className="size-icon-sm" />
        마법부여
      </span>
      <span className="flex items-center gap-2">
        <EnchantStatusIcon className="size-icon-sm" />
        마부 현황
      </span>
      <span className="flex items-center gap-2">
        <EpicSoulIcon className="size-icon-sm" />
        숨은 에소찾기
      </span>
      <span className="flex items-center gap-2">
        <SoulPriceIcon className="size-icon-sm" />
        소울 결정 가격
      </span>
      <span className="flex items-center gap-2">
        <BlogIcon className="size-icon-sm" />
        블로그
      </span>
    </div>
  )
}

export const Controls: StoryObj<typeof meta> = {
  name: '동작과 상태',
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <ArrowLineDownIcon className="size-icon-sm" />
      <ArrowLineUpIcon className="size-icon-sm" />
      <ArrowUpRightIcon className="size-icon-sm" />
      <CaretDoubleLeftIcon className="size-icon-sm" />
      <CaretDoubleRightIcon className="size-icon-sm" />
      <ChatTextIcon className="size-icon-sm" />
      <DiscordLogoIcon className="size-icon-sm" />
      <DotsSixVerticalIcon className="size-icon-sm" />
      <DotsThreeIcon className="size-icon-sm" />
      <EnvelopeIcon className="size-icon-sm" />
      <EyeIcon className="size-icon-sm" />
      <EyeSlashIcon className="size-icon-sm" />
      <InfoIcon className="size-icon-sm" />
      <ListIcon className="size-icon-sm" />
      <QuestionIcon className="size-icon-sm" />
      <SlidersIcon className="size-icon-sm" />
      <SpinnerIcon className="size-icon-sm" />
      <StarIcon className="size-icon-sm" />
      <StarIcon className="size-icon-sm" filled />
      <TrashIcon className="size-icon-sm" />
      <TriangleIcon className="size-icon-sm" />
      <WarningCircleIcon className="size-icon-sm" />
    </div>
  )
}
