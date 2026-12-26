import { onTestFinished } from 'vitest'

export function stubModal(): void {
  const prototype = HTMLDialogElement.prototype
  const previous = ['showModal', 'close'].map((name) => {
    const descriptor = Object.getOwnPropertyDescriptor(prototype, name)

    return { name, descriptor }
  })

  Object.defineProperties(prototype, {
    showModal: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true
      }
    },
    close: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false
      }
    }
  })
  onTestFinished(() => {
    for (const { name, descriptor } of previous) {
      if (descriptor === undefined) {
        Reflect.deleteProperty(prototype, name)
      } else {
        Object.defineProperty(prototype, name, descriptor)
      }
    }
  })
}
