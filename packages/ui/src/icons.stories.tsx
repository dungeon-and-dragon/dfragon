import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  AdventureIcon,
  BlogIcon,
  EnchantIcon,
  EnchantStatusIcon,
  EpicSoulIcon,
  FameIcon,
  FilterIcon,
  HomeIcon,
  SearchIcon,
  SimulatorIcon,
  SoulPriceIcon,
  ViewfinderIcon
} from './icons'

const meta = { title: 'Components/Icons' } satisfies Meta

export default meta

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
        <FameIcon className="size-icon-sm" />
        명성 통계
      </span>
      <span className="flex items-center gap-2">
        <BlogIcon className="size-icon-sm" />
        블로그
      </span>
    </div>
  )
}
