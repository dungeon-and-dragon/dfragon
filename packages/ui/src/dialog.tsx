import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import { type ComponentType, createContext, useContext } from 'react'
import { type ForwardedStyle, type PublicProps, withForwardedStyle } from './public-props'

export type DialogPopupProps = PublicProps<typeof BaseDialog.Popup> &
  Pick<BaseDialog.Portal.Props, 'container'>

const ModalContext = createContext(true)

function Root<Payload>({ modal = true, ...props }: BaseDialog.Root.Props<Payload>) {
  return (
    <ModalContext value={modal === true}>
      <BaseDialog.Root {...props} modal={modal} />
    </ModalContext>
  )
}

function createDialog(variant: 'drawer' | 'dialog') {
  function PopupImpl({ container, className, style, ...props }: DialogPopupProps & ForwardedStyle) {
    const modal = useContext(ModalContext)

    return (
      <BaseDialog.Portal container={container}>
        {modal && <BaseDialog.Backdrop className={`${variant}-backdrop`} />}
        <BaseDialog.Popup
          {...props}
          {...withForwardedStyle({ className: `${variant}-panel` }, { className, style })}
        />
      </BaseDialog.Portal>
    )
  }

  const Popup: ComponentType<DialogPopupProps> = PopupImpl

  return {
    Root,
    Trigger: BaseDialog.Trigger,
    Popup,
    Title: BaseDialog.Title,
    Description: BaseDialog.Description,
    Close: BaseDialog.Close
  }
}

export const Drawer = createDialog('drawer')
export const Dialog = createDialog('dialog')
