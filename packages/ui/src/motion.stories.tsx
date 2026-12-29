import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button } from './button'
import { Collapsible, MotionChevron } from './collapsible'
import { Dialog, Drawer } from './dialog'
import { Popover } from './popover'
import { Select } from './select'
import { StatusChip } from './status-chip'
import { Tabs } from './tabs'

const meta = {
  title: 'Components/Motion',
  parameters: { layout: 'centered' }
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

function DisclosureExample() {
  return (
    <div className="grid gap-4">
      <Collapsible.Root>
        <Collapsible.Trigger render={<Button variant="ghost" />}>
          <MotionChevron variant="tree" />
          캐릭터 정보
        </Collapsible.Trigger>
        <Collapsible.Panel>
          <div className="p-4 text-sm">장비 점수</div>
        </Collapsible.Panel>
      </Collapsible.Root>
      <Collapsible.Root defaultOpen>
        <Collapsible.Trigger render={<Button />}>
          가격 이력
          <MotionChevron variant="flip" />
        </Collapsible.Trigger>
        <Collapsible.Panel>
          <div className="p-4 text-sm">최근 거래</div>
        </Collapsible.Panel>
      </Collapsible.Root>
    </div>
  )
}

export const Disclosure: Story = {
  name: '접기와 화살표',
  render: DisclosureExample
}

function NavigationExample() {
  return (
    <Drawer.Root>
      <Drawer.Trigger render={<Button />}>메뉴 열기</Drawer.Trigger>
      <Drawer.Popup>
        <div className="grid w-[256px] gap-4 p-4">
          <Drawer.Title className="text-base font-semibold">메뉴</Drawer.Title>
          <Drawer.Close render={<Button />}>닫기</Drawer.Close>
        </div>
      </Drawer.Popup>
    </Drawer.Root>
  )
}

export const Navigation: Story = {
  name: '드로어',
  render: NavigationExample
}

function ConfirmationExample() {
  return (
    <Dialog.Root>
      <Dialog.Trigger render={<Button />}>고정 풀기</Dialog.Trigger>
      <Dialog.Popup>
        <div className="grid gap-4 p-4">
          <Dialog.Title className="text-base font-semibold">고정을 취소하시겠습니까?</Dialog.Title>
          <div className="flex justify-end gap-2">
            <Dialog.Close render={<Button size="sm" />}>유지</Dialog.Close>
            <Dialog.Close render={<Button variant="danger" size="sm" />}>고정 취소</Dialog.Close>
          </div>
        </div>
      </Dialog.Popup>
    </Dialog.Root>
  )
}

export const Confirmation: Story = {
  name: '대화 상자',
  render: ConfirmationExample
}

const servers = [
  { value: 'cain', label: '카인' },
  { value: 'bakal', label: '바칼' }
]

export const Comparison: Story = {
  name: '공용 모션 비교',
  render: () => (
    <div className="grid gap-4">
      <Tabs.Root defaultValue="equipment">
        <Tabs.List aria-label="캐릭터 정보">
          <Tabs.Tab value="equipment">장비</Tabs.Tab>
          <Tabs.Tab value="avatar">아바타</Tabs.Tab>
        </Tabs.List>
      </Tabs.Root>
      <DisclosureExample />
      <div className="flex flex-wrap items-center gap-2">
        <Select.Root items={servers} defaultValue="cain">
          <Select.Trigger aria-label="서버">
            <Select.Value />
          </Select.Trigger>
          <Select.Popup aria-label="서버">
            {servers.map((server) => (
              <Select.Item key={server.value} value={server.value}>
                <Select.ItemText>{server.label}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Root>
        <Popover.Root>
          <Popover.Trigger render={<Button />}>
            옵션 <MotionChevron variant="flip" />
          </Popover.Trigger>
          <Popover.Popup>
            <div className="grid gap-2 p-3">
              <Popover.Title>장비 옵션</Popover.Title>
              <Popover.Close render={<Button size="sm" />}>닫기</Popover.Close>
            </div>
          </Popover.Popup>
        </Popover.Root>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <NavigationExample />
        <ConfirmationExample />
      </div>
      <div className="flex gap-2">
        <StatusChip tone="signal" busy>
          조회 중
        </StatusChip>
        <StatusChip tone="success">완료</StatusChip>
      </div>
    </div>
  )
}
