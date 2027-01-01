import { Button, Dialog, WarningIcon } from '@dfragon/ui'
import { type RefObject, useRef } from 'react'

export function InvalidSkillCodeDialog({
  finalFocus,
  onClose
}: {
  finalFocus: RefObject<HTMLInputElement | null>
  onClose: () => void
}) {
  const confirm = useRef<HTMLButtonElement>(null)

  function finishChange(open: boolean): void {
    if (!open) {
      onClose()
    }
  }

  return (
    <Dialog.Root defaultOpen onOpenChangeComplete={finishChange}>
      <Dialog.Popup
        initialFocus={confirm}
        finalFocus={finalFocus}
        render={<div className="w-[min(calc(100vw-32px),440px)] p-4" />}
      >
        <Dialog.Title className="flex items-center gap-2 text-base font-semibold text-fg">
          <WarningIcon className="size-icon-md shrink-0 text-fg-danger" />
          잘못된 스킬 코드에요.
        </Dialog.Title>
        <Dialog.Description className="mt-2 text-sm text-fg-muted">
          게임 안에서 스킬 코드를 복사해서 붙여넣어 주세요.
        </Dialog.Description>
        <div className="mt-4 flex justify-end">
          <Dialog.Close render={<Button ref={confirm} type="button" variant="primary" size="sm" />}>
            확인
          </Dialog.Close>
        </div>
      </Dialog.Popup>
    </Dialog.Root>
  )
}
