import type { StoryObj } from '@storybook/react-vite'

type PlayContext = Pick<
  Parameters<NonNullable<StoryObj['play']>>[0],
  'canvas' | 'canvasElement' | 'userEvent'
>

export async function searchAmplifyCharacter(
  { canvas, canvasElement, userEvent }: PlayContext,
  name: string
) {
  await userEvent.click(await canvas.findByRole('button', { name: '전체 서버 캐릭터 불러오기' }))
  const dialog = canvasElement.ownerDocument.querySelector('[role="dialog"]')
  const input = dialog?.querySelector<HTMLInputElement>('input[aria-label="캐릭터 이름"]')
  if (!dialog || !input) {
    throw new Error('캐릭터 선택 창을 열지 못했습니다.')
  }

  await userEvent.type(input, `${name}{Enter}`)

  return dialog
}

export async function raiseSlotTarget(
  { canvas, canvasElement, userEvent }: PlayContext,
  slotName: string,
  clicks: number
) {
  const settings = canvas.queryByRole('button', { name: '증폭 설정' })
  if (settings) {
    await userEvent.click(settings)
  }
  const sheet = canvasElement.ownerDocument.querySelector('[role="dialog"]')
  const name = `${slotName} 목표 올리기`
  const button = settings
    ? sheet?.querySelector(`button[aria-label="${name}"]`)
    : await canvas.findByRole('button', { name })
  if (!button) {
    throw new Error(`${name} 버튼을 찾지 못했습니다.`)
  }

  for (let count = 0; count < clicks; count++) {
    await userEvent.click(button)
  }

  if (settings) {
    const close = sheet?.querySelector('button[aria-label="닫기"]')
    if (!close) {
      throw new Error('증폭 설정 닫기 버튼을 찾지 못했습니다.')
    }

    await userEvent.click(close)
    await canvas.findByRole('button', { name: '증폭 설정' })
  }
}
