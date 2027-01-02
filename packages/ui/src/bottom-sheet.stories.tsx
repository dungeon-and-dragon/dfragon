import type { Meta, StoryObj } from '@storybook/react-vite'
import { useRef, useState } from 'react'
import { BottomSheet } from './bottom-sheet'
import { Button } from './button'

function BottomSheetExample({ initiallyOpen = false }: { initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen)
  const trigger = useRef<HTMLButtonElement>(null)

  function openSheet() {
    setOpen(true)
  }

  function closeSheet() {
    setOpen(false)
  }

  return (
    <>
      <Button ref={trigger} onClick={openSheet}>
        상세 보기
      </Button>
      <BottomSheet
        open={open}
        onOpenChange={setOpen}
        title="장비 상세"
        description="반지"
        finalFocus={trigger}
        footer={
          <Button variant="primary" size="lg" onClick={closeSheet}>
            확인
          </Button>
        }
      >
        <p className="m-0 text-sm">광휘를 머금은 눈동자</p>
      </BottomSheet>
    </>
  )
}

const meta = {
  title: 'Components/BottomSheet',
  component: BottomSheetExample,
  globals: { viewport: { value: 'phone', isRotated: false } }
} satisfies Meta<typeof BottomSheetExample>

export default meta

type Story = StoryObj<typeof meta>

export const Playground: Story = {}

export const Open: Story = {
  args: { initiallyOpen: true }
}
