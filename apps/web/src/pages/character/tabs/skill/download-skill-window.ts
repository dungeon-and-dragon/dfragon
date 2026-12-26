import { type SkillWindow, skillMarkOf } from '#entities/catalog'

// 화면 폭에 따라 PNG 크기가 달라지지 않도록 조회용 스킬 창의 가장 넓은 배치를 사용한다.
const WIDTH = 576
const ROW_HEIGHT = 56
const BORDER_WIDTH = 1
const ROW_LABEL_WIDTH = 36
const END_SPACE = 4
const COLUMN_WIDTH = (WIDTH - 2 * BORDER_WIDTH - ROW_LABEL_WIDTH - END_SPACE) / 11
const TILE_SIZE = 28
const ICON_SIZE = 36
const ICON_SCALE = ICON_SIZE / TILE_SIZE
const EXPORT_SCALE = 2
const FONT_SIZE = 12
const LEVEL_GAP = 4

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Could not load skill art'))
    image.src = src
  })
}

function loadSkillArt({ icons, marks }: SkillWindow) {
  const images = new Map<string, Promise<HTMLImageElement>>()
  function imageOf(src: string): Promise<HTMLImageElement> {
    const existing = images.get(src)
    if (existing !== undefined) {
      return existing
    }
    const image = loadImage(src)
    images.set(src, image)

    return image
  }

  return Promise.all(
    icons.map(async (icon) => {
      const [sprite, evolution, enhancement] = await Promise.all([
        imageOf(icon.icon.sprite),
        icon.evolution !== null ? imageOf(skillMarkOf(marks, 'evolution', icon.evolution)) : null,
        icon.enhancement !== null
          ? imageOf(skillMarkOf(marks, 'enhancement', icon.enhancement))
          : null
      ])

      return { icon, sprite, evolution, enhancement }
    })
  )
}

function windowStyles(canvas: HTMLCanvasElement) {
  canvas.hidden = true
  canvas.style.color = 'var(--color-fg)'
  canvas.style.textDecorationColor = 'var(--color-fg-subtle)'
  canvas.style.borderColor = 'var(--color-line)'
  canvas.style.outlineColor = 'var(--color-signal)'
  document.body.append(canvas)
  try {
    const computed = getComputedStyle(canvas)

    return {
      text: computed.color,
      rowLabel: computed.textDecorationColor,
      line: computed.borderTopColor,
      selection: computed.outlineColor,
      labelFont: `${FONT_SIZE}px ${computed.fontFamily}`,
      numberFont: `${FONT_SIZE}px ${computed.getPropertyValue('--font-mono').trim() || 'monospace'}`
    }
  } finally {
    canvas.remove()
  }
}

// Safari에서도 캔버스의 filter 지원 여부와 관계없이 회색 스킬 아이콘을 그린다.
function grayscaleTile(
  context: CanvasRenderingContext2D,
  sprite: HTMLImageElement,
  x: number,
  y: number
): HTMLCanvasElement {
  context.clearRect(0, 0, TILE_SIZE, TILE_SIZE)
  context.drawImage(sprite, x, y, TILE_SIZE, TILE_SIZE, 0, 0, TILE_SIZE, TILE_SIZE)
  const tile = context.getImageData(0, 0, TILE_SIZE, TILE_SIZE)
  const pixels = tile.data
  for (let index = 0; index < pixels.length; index += 4) {
    const gray = 0.2126 * pixels[index] + 0.7152 * pixels[index + 1] + 0.0722 * pixels[index + 2]
    pixels[index] = gray
    pixels[index + 1] = gray
    pixels[index + 2] = gray
  }
  context.putImageData(tile, 0, 0)

  return context.canvas
}

function pngOf(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) {
        reject(new Error('Could not encode a PNG'))

        return
      }
      resolve(blob)
    }, 'image/png')
  })
}

function savePng(png: Blob): void {
  const link = document.createElement('a')
  const url = URL.createObjectURL(png)
  link.href = url
  link.download = '스킬트리.png'
  link.hidden = true
  document.body.append(link)
  try {
    link.click()
  } finally {
    link.remove()
    // 브라우저가 다운로드를 시작하기 전에 URL을 해제하면 Safari에서 파일을 읽지 못할 수 있다.
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
  }
}

export async function downloadSkillWindow(skillWindow: SkillWindow): Promise<void> {
  const [art] = await Promise.all([loadSkillArt(skillWindow), document.fonts.ready])
  const height = skillWindow.rows.length * ROW_HEIGHT + 2 * BORDER_WIDTH
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH * EXPORT_SCALE
  canvas.height = height * EXPORT_SCALE
  const context = canvas.getContext('2d')
  const tile = document.createElement('canvas')
  tile.width = TILE_SIZE
  tile.height = TILE_SIZE
  const grayscale = tile.getContext('2d', { willReadFrequently: true })
  if (context === null || grayscale === null) {
    throw new Error('Could not create the skill window canvas')
  }

  const styles = windowStyles(canvas)
  context.scale(EXPORT_SCALE, EXPORT_SCALE)
  context.fillStyle = styles.line
  context.fillRect(0, 0, WIDTH, height)
  context.fillStyle = '#fff'
  context.fillRect(BORDER_WIDTH, BORDER_WIDTH, WIDTH - 2 * BORDER_WIDTH, height - 2 * BORDER_WIDTH)
  context.textAlign = 'center'
  context.textBaseline = 'middle'

  for (const { row, requiredLevel } of skillWindow.rows) {
    const top = BORDER_WIDTH + row * ROW_HEIGHT
    const common = row === 0
    if (!common) {
      context.fillStyle = styles.line
      context.fillRect(BORDER_WIDTH, top, WIDTH - 2 * BORDER_WIDTH, BORDER_WIDTH)
    }
    context.fillStyle = styles.rowLabel
    context.font = common ? styles.labelFont : styles.numberFont
    context.fillText(
      common ? '공용' : (requiredLevel?.toString() ?? ''),
      BORDER_WIDTH + ROW_LABEL_WIDTH / 2,
      top + ROW_HEIGHT / 2
    )
  }

  context.font = styles.numberFont
  for (const { icon, sprite, evolution, enhancement } of art) {
    const center = BORDER_WIDTH + ROW_LABEL_WIDTH + (icon.col + 0.5) * COLUMN_WIDTH
    const left = center - ICON_SIZE / 2
    const top = BORDER_WIDTH + icon.row * ROW_HEIGHT + 2
    const { x, y } = icon.icon
    if (icon.learned) {
      context.drawImage(sprite, x, y, TILE_SIZE, TILE_SIZE, left, top, ICON_SIZE, ICON_SIZE)
    } else {
      context.globalAlpha = 0.3
      context.drawImage(grayscaleTile(grayscale, sprite, x, y), left, top, ICON_SIZE, ICON_SIZE)
      context.globalAlpha = 1
    }

    if (evolution !== null || enhancement !== null) {
      context.strokeStyle = styles.selection
      context.lineWidth = 2
      context.strokeRect(left, top, ICON_SIZE, ICON_SIZE)
    }

    if (evolution !== null) {
      const size = 17 * ICON_SCALE
      context.drawImage(
        evolution,
        center - 8 * ICON_SCALE,
        top + ICON_SIZE + 3 * ICON_SCALE - size,
        size,
        size
      )
    }

    if (enhancement !== null) {
      const size = 18 * ICON_SCALE
      context.drawImage(
        enhancement,
        left + ICON_SIZE + 7 * ICON_SCALE - size,
        top - ICON_SCALE,
        size,
        size
      )
    }

    if (icon.learned && icon.level !== null) {
      context.fillStyle = styles.text
      context.fillText(String(icon.level), center, top + ICON_SIZE + LEVEL_GAP + FONT_SIZE / 2)
    }
  }

  savePng(await pngOf(canvas))
}
