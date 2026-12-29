import { formatNumber, numberFormatter } from '@dfragon/lib/number-format'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { NumericInput } from './numeric-input'
import { TextField, TextFieldLabel, TextFieldNumericInput } from './text-field'

const meta = {
  title: 'Components/NumericInput',
  component: NumericInput,
  args: { value: '1234567', onValueChange: () => {} }
} satisfies Meta<typeof NumericInput>

export default meta

type Story = StoryObj<typeof meta>

function AmountFields() {
  const [price, setPrice] = useState('1234567')
  const [change, setChange] = useState('-1234.56')
  const amountFormatter = numberFormatter({ minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const priceText = price === '' ? '' : formatNumber(price) + '골드'
  const changeValue = Number(change)
  const changeText =
    change !== '' && Number.isFinite(changeValue) ? amountFormatter.format(changeValue) : ''

  return (
    <div className="grid max-w-[320px] gap-3">
      <TextField>
        <TextFieldLabel>골드</TextFieldLabel>
        <TextFieldNumericInput value={price} min={0} onValueChange={setPrice} />
      </TextField>
      <output className="num">{priceText}</output>
      <label className="flex items-center gap-2">
        증감
        <NumericInput
          decimal
          value={change}
          onValueChange={setChange}
          render={<input className="field-inline w-full px-2" />}
        />
      </label>
      <output className="num">{changeText}</output>
    </div>
  )
}

export const Amounts: Story = {
  render: () => <AmountFields />
}
