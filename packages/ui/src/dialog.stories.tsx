import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button } from './button'
import { Dialog } from './dialog'

const meta = {
  title: 'Components/Dialog',
  parameters: { layout: 'centered' }
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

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
