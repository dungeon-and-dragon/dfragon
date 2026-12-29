import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button } from './button'
import { Collapsible, MotionChevron } from './collapsible'
import { Dialog, Drawer } from './dialog'

const meta = {
  title: 'Components/Motion',
  parameters: { layout: 'centered' }
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Disclosure: Story = {
  name: '접기와 화살표',
  render: () => (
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

export const Navigation: Story = {
  name: '드로어',
  render: () => (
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

export const Confirmation: Story = {
  name: '대화 상자',
  render: () => (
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
