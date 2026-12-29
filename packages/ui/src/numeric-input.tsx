import { useRender } from '@base-ui/react/use-render'
import { formatNumber } from '@dfragon/lib/number-format'
import {
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
  type ComponentPropsWithRef,
  useLayoutEffect,
  useRef
} from 'react'
import type { ForwardedStyle } from './public-props'

const DRAFT = /^([+-]?)(\d*)(\.\d*)?$/
const NON_DIGIT = /\D/g
const LEADING_ZEROS = /^0+(?=\d)/
const EXPONENT = /e/i

export function setGroupedInput(
  input: HTMLInputElement,
  grouped: string,
  event: Event,
  offset?: number
) {
  const raw = input.value

  if (grouped === raw) {
    return
  }

  const position = input.selectionStart ?? raw.length
  let charactersBefore = offset ?? raw.slice(0, position).replaceAll(',', '').length
  let caret = 0

  while (caret < grouped.length && charactersBefore > 0) {
    if (grouped[caret] !== ',') {
      charactersBefore -= 1
    }
    caret += 1
  }

  const deleteForward = event instanceof InputEvent && event.inputType === 'deleteContentForward'
  if (grouped[caret] === ',' && (deleteForward || raw[position - 1] === ',')) {
    caret += 1
  }

  input.value = grouped
  input.setSelectionRange(caret, caret)
}

type NativeInputProps = Omit<
  ComponentPropsWithRef<'input'>,
  | 'className'
  | 'style'
  | 'value'
  | 'defaultValue'
  | 'onChange'
  | 'type'
  | 'inputMode'
  | 'min'
  | 'max'
  | 'step'
  | 'pattern'
>

export type NumericInputProps = NativeInputProps & {
  value: string | number
  onValueChange: (value: string, valid: boolean) => void
  min?: number
  max?: number
  step?: number | 'any'
  decimal?: boolean
  filterNonDigits?: boolean
  allowInvalidDraft?: boolean
  maxDigits?: number
  render?: useRender.RenderProp
}

function NumericInputImpl({
  value,
  onValueChange,
  min,
  max,
  step,
  decimal = false,
  filterNonDigits = false,
  allowInvalidDraft = false,
  maxDigits,
  render,
  name,
  form,
  disabled,
  readOnly,
  required,
  onBlur,
  onKeyDown,
  ref,
  ...props
}: NumericInputProps & ForwardedStyle) {
  const inputRef = useRef<HTMLInputElement>(null)
  const numberInputRef = useRef<HTMLInputElement | null>(null)
  const raw =
    typeof value === 'number' && EXPONENT.test(String(value))
      ? formatNumber(value).replaceAll(',', '')
      : String(value)
  const display = formatNumber(raw)
  const numeric = raw !== '' && Number.isFinite(Number(raw)) ? Number(raw) : undefined

  function validationInput(text: string): HTMLInputElement {
    const input = numberInputRef.current ?? document.createElement('input')
    if (numberInputRef.current === null) {
      input.type = 'number'
      numberInputRef.current = input
    }

    const defaultStep = decimal ? 'any' : 1
    input.min = min !== undefined ? String(min) : ''
    input.max = max !== undefined ? String(max) : ''
    input.step = String(step ?? defaultStep)
    input.required = required === true || text !== ''
    input.value = text

    return input
  }

  useLayoutEffect(() => {
    const input = inputRef.current
    if (input !== null) {
      input.setCustomValidity(validationInput(raw).validationMessage)
    }
  })

  function numericText(text: string) {
    if (filterNonDigits) {
      return text.replace(NON_DIGIT, '')
    }

    return text.trim().replaceAll(',', '')
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const text = numericText(input.value)
    const parts = DRAFT.exec(text)

    if (parts === null && !allowInvalidDraft) {
      return
    }

    let next = text
    if (parts !== null) {
      const [, sign, integer, fraction = ''] = parts
      const digits = integer.replace(LEADING_ZEROS, '')
      next = sign + digits.slice(0, maxDigits) + fraction

      const position = input.selectionStart ?? input.value.length
      const prefixLength = numericText(input.value.slice(0, position)).length
      const leadingZeros = integer.length - digits.length
      const caret = Math.max(Math.min(prefixLength, sign.length), prefixLength - leadingZeros)
      setGroupedInput(input, formatNumber(next), event.nativeEvent, caret)
    }

    if (next !== raw) {
      onValueChange(next, validationInput(next).validity.valid)
    }
  }

  function handleBlur(event: FocusEvent<HTMLInputElement>) {
    if (EXPONENT.test(raw) && validationInput(raw).validity.valid) {
      const decimalText = formatNumber(Number(raw)).replaceAll(',', '')
      onValueChange(decimalText, true)
    }

    onBlur?.(event)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(event)

    if (
      typeof step !== 'number' ||
      disabled ||
      readOnly ||
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')
    ) {
      return
    }

    event.preventDefault()
    const input = validationInput(raw)

    if (event.key === 'ArrowUp') {
      input.stepUp()
    } else {
      input.stepDown()
    }

    if (input.value !== raw) {
      onValueChange(input.value, input.validity.valid)
    }
  }

  const field = useRender({
    defaultTagName: 'input',
    render,
    ref: [inputRef, ref ?? null],
    props: {
      ...(typeof step === 'number' && {
        role: 'spinbutton',
        'aria-valuemin': min,
        'aria-valuemax': max,
        'aria-valuenow': numeric,
        'aria-valuetext': numeric === undefined ? undefined : display
      }),
      ...props,
      form,
      disabled,
      readOnly,
      required,
      value: display,
      type: 'text',
      inputMode: decimal || min === undefined || min < 0 ? 'decimal' : 'numeric',
      onChange: handleChange,
      onBlur: handleBlur,
      onKeyDown: handleKeyDown
    }
  })

  return (
    <>
      {field}
      {name && <input type="hidden" name={name} form={form} value={raw} disabled={disabled} />}
    </>
  )
}

export const NumericInput: React.ComponentType<NumericInputProps> = NumericInputImpl
