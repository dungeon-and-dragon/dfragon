const BOARD_WIDTHS = [390, 375, 720, 1280, 1320, 1440, 1600] as const

type BoardWidth = (typeof BOARD_WIDTHS)[number]

const options = Object.fromEntries(
  BOARD_WIDTHS.map((width) => [
    `board${width}`,
    { name: `보드 ${width}`, styles: { width: `${width}px`, height: '100%' } }
  ])
)

export const boardParameters = {
  layout: 'fullscreen',
  controls: { disable: true },
  viewport: { options }
}

export function boardViewport(width: BoardWidth) {
  return { viewport: { value: `board${width}`, isRotated: false } }
}
