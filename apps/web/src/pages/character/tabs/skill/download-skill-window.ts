import {
  type SkillIconImage,
  type SkillMarks,
  type SkillWindow,
  skillMarkOf,
  type UpgradeType
} from '#entities/catalog'

// 화면 폭에 따라 PNG 크기가 달라지지 않도록 조회용 스킬 창의 가장 넓은 배치를 사용한다.
const TREE_WIDTH = 576
const ROW_HEIGHT = 56
const BORDER_WIDTH = 1
const ROW_LABEL_WIDTH = 36
const END_SPACE = 4
const COLUMN_WIDTH = (TREE_WIDTH - 2 * BORDER_WIDTH - ROW_LABEL_WIDTH - END_SPACE) / 11
const TILE_SIZE = 28
const ICON_SIZE = 36
const ICON_SCALE = ICON_SIZE / TILE_SIZE
const FONT_SIZE = 12
const LEVEL_GAP = 4
const PADDING = 8
const UPGRADE_GAP = 16
const UPGRADE_WIDTH = 240
const UPGRADE_HEADING_HEIGHT = 24
const UPGRADE_ROW_HEIGHT = 88
const UPGRADE_OPTION_HEIGHT = 22
const UPGRADE_OPTION_GAP = 4
const UPGRADE_MARK_SIZE = 16
const LOGO_WIDTH = 136
const LOGO_HEIGHT = 32
const UPGRADE_SECTIONS = [
  { kind: 'evolution', heading: '스킬 개화' },
  { kind: 'enhancement', heading: '스킬 강화' }
] as const

type UpgradeOption = Readonly<{
  type: UpgradeType
  label: string
  mark: string
  selected: boolean
}>

type PickedUpgrade = Readonly<{
  name: string
  icon: SkillIconImage
  options: readonly UpgradeOption[]
}>

type PickedUpgrades = Readonly<Record<keyof SkillMarks, readonly PickedUpgrade[]>>

type UpgradeOptionArt = UpgradeOption & { markImage: HTMLImageElement }
type UpgradeArt = PickedUpgrade & { sprite: HTMLImageElement; options: UpgradeOptionArt[] }
type UpgradeSection = { heading: string; rows: UpgradeArt[] }

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Could not load skill art'))
    image.src = src
  })
}

function cachedImageLoader(): (src: string) => Promise<HTMLImageElement> {
  const images = new Map<string, Promise<HTMLImageElement>>()

  return (src) => {
    const existing = images.get(src)
    if (existing !== undefined) {
      return existing
    }
    const image = loadImage(src)
    images.set(src, image)

    return image
  }
}

function loadSkillArt(
  { icons, marks }: SkillWindow,
  imageOf: (src: string) => Promise<HTMLImageElement>
) {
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

function loadUpgradeArt(
  upgrades: PickedUpgrades,
  imageOf: (src: string) => Promise<HTMLImageElement>
): Promise<UpgradeSection[]> {
  const sections = UPGRADE_SECTIONS.filter(({ kind }) => upgrades[kind].length > 0)

  return Promise.all(
    sections.map(async ({ kind, heading }) => {
      const rows = await Promise.all(
        upgrades[kind].map(async ({ name, icon, options }) => {
          const spriteImage = imageOf(icon.sprite)
          const optionImages = options.map(async (option) => {
            const markImage = await imageOf(option.mark)

            return { ...option, markImage }
          })
          const loadedOptions = Promise.all(optionImages)
          const [sprite, optionArt] = await Promise.all([spriteImage, loadedOptions])

          return { name, icon, sprite, options: optionArt }
        })
      )

      return { heading, rows }
    })
  )
}

function windowStyles(canvas: HTMLCanvasElement) {
  canvas.hidden = true
  canvas.style.colorScheme = 'only light'
  canvas.style.color = 'var(--color-fg)'
  canvas.style.textDecorationColor = 'var(--color-fg-subtle)'
  canvas.style.borderColor = 'var(--color-line)'
  canvas.style.outlineColor = 'var(--color-signal)'
  document.body.append(canvas)
  try {
    const computed = getComputedStyle(canvas)
    const numberFontFamily = computed.getPropertyValue('--font-mono').trim() || 'monospace'
    const sansFontFamily = computed.getPropertyValue('--font-sans').trim() || 'sans-serif'
    const upgradeHeadingFont = `600 14px ${sansFontFamily}`
    const upgradeFont = `400 ${FONT_SIZE}px ${sansFontFamily}`
    const selectedUpgradeFont = `600 ${FONT_SIZE}px ${sansFontFamily}`

    return {
      text: computed.color,
      rowLabel: computed.textDecorationColor,
      line: computed.borderTopColor,
      selection: computed.outlineColor,
      numberFont: `${FONT_SIZE}px ${numberFontFamily}`,
      upgradeHeadingFont,
      upgradeFont,
      selectedUpgradeFont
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

function drawUpgrades(
  context: CanvasRenderingContext2D,
  sections: readonly UpgradeSection[],
  styles: ReturnType<typeof windowStyles>
): void {
  const left = TREE_WIDTH + UPGRADE_GAP
  const textLeft = left + TILE_SIZE + 8
  const nameWidth = UPGRADE_WIDTH - (textLeft - left)
  const markLeft = textLeft + 29
  const optionTextLeft = markLeft + UPGRADE_MARK_SIZE + 4
  const optionTextWidth = left + UPGRADE_WIDTH - optionTextLeft - 6
  let top = 0
  context.textAlign = 'left'
  context.textBaseline = 'middle'

  for (const { heading, rows } of sections) {
    context.font = styles.upgradeHeadingFont
    context.fillStyle = styles.text
    context.fillText(heading, left, UPGRADE_HEADING_HEIGHT / 2 + top)
    top += UPGRADE_HEADING_HEIGHT

    for (const { icon, name, sprite, options } of rows) {
      context.fillStyle = styles.line
      context.fillRect(left, top, UPGRADE_WIDTH, BORDER_WIDTH)
      context.drawImage(
        sprite,
        icon.x,
        icon.y,
        TILE_SIZE,
        TILE_SIZE,
        left,
        top + 6,
        TILE_SIZE,
        TILE_SIZE
      )
      context.font = styles.upgradeFont
      context.fillStyle = styles.text
      context.fillText(name, textLeft, top + 20, nameWidth)

      let optionTop = top + 34
      for (const { type, label, selected, markImage } of options) {
        const middle = optionTop + UPGRADE_OPTION_HEIGHT / 2
        context.strokeStyle = selected ? styles.selection : styles.line
        context.lineWidth = BORDER_WIDTH
        context.strokeRect(
          textLeft + BORDER_WIDTH / 2,
          optionTop + BORDER_WIDTH / 2,
          nameWidth - BORDER_WIDTH,
          UPGRADE_OPTION_HEIGHT - BORDER_WIDTH
        )
        context.font = selected ? styles.selectedUpgradeFont : styles.upgradeFont
        context.fillStyle = selected ? styles.text : styles.rowLabel
        context.fillText(`${type}번`, textLeft + 6, middle)
        context.drawImage(
          markImage,
          markLeft,
          middle - UPGRADE_MARK_SIZE / 2,
          UPGRADE_MARK_SIZE,
          UPGRADE_MARK_SIZE
        )
        context.fillText(label, optionTextLeft, middle, optionTextWidth)
        optionTop += UPGRADE_OPTION_HEIGHT + UPGRADE_OPTION_GAP
      }
      top += UPGRADE_ROW_HEIGHT
    }
    top += UPGRADE_GAP
  }
}

function drawTree(
  context: CanvasRenderingContext2D,
  { rows }: SkillWindow,
  art: Awaited<ReturnType<typeof loadSkillArt>>,
  grayscale: CanvasRenderingContext2D,
  styles: ReturnType<typeof windowStyles>,
  height: number
): void {
  context.fillStyle = styles.line
  context.fillRect(0, 0, TREE_WIDTH, height)
  context.fillStyle = '#fff'
  context.fillRect(
    BORDER_WIDTH,
    BORDER_WIDTH,
    TREE_WIDTH - 2 * BORDER_WIDTH,
    height - 2 * BORDER_WIDTH
  )
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.font = styles.numberFont

  for (const { row, requiredLevel } of rows) {
    if (row === 0) {
      continue
    }
    const top = BORDER_WIDTH + row * ROW_HEIGHT
    context.fillStyle = styles.line
    context.fillRect(BORDER_WIDTH, top, TREE_WIDTH - 2 * BORDER_WIDTH, BORDER_WIDTH)
    context.fillStyle = styles.rowLabel
    context.fillText(
      requiredLevel?.toString() ?? '',
      BORDER_WIDTH + ROW_LABEL_WIDTH / 2,
      top + ROW_HEIGHT / 2
    )
  }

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
}

export async function downloadSkillWindow(
  skillWindow: SkillWindow,
  upgrades: PickedUpgrades
): Promise<void> {
  const imageOf = cachedImageLoader()
  const [art, sections, logo] = await Promise.all([
    loadSkillArt(skillWindow, imageOf),
    loadUpgradeArt(upgrades, imageOf),
    imageOf('/icons/dfragon-logo.svg'),
    document.fonts.ready
  ])
  const treeHeight = skillWindow.rows.length * ROW_HEIGHT + 2 * BORDER_WIDTH
  const upgradeHeight = sections.reduce(
    (height, { rows }) =>
      height + UPGRADE_HEADING_HEIGHT + rows.length * UPGRADE_ROW_HEIGHT + UPGRADE_GAP,
    0
  )
  const width = TREE_WIDTH + (sections.length > 0 ? UPGRADE_GAP + UPGRADE_WIDTH : 0)
  const height =
    sections.length > 0
      ? Math.max(treeHeight, upgradeHeight + LOGO_HEIGHT)
      : treeHeight + UPGRADE_GAP + LOGO_HEIGHT
  const canvas = document.createElement('canvas')
  canvas.width = width + 2 * PADDING
  canvas.height = height + 2 * PADDING
  const context = canvas.getContext('2d')
  const tile = document.createElement('canvas')
  tile.width = TILE_SIZE
  tile.height = TILE_SIZE
  const grayscale = tile.getContext('2d', { willReadFrequently: true })
  if (context === null || grayscale === null) {
    throw new Error('Could not create the skill window canvas')
  }

  const styles = windowStyles(canvas)
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.translate(PADDING, PADDING)
  drawTree(context, skillWindow, art, grayscale, styles, treeHeight)
  drawUpgrades(context, sections, styles)
  context.drawImage(logo, width - LOGO_WIDTH, height - LOGO_HEIGHT, LOGO_WIDTH, LOGO_HEIGHT)

  savePng(await pngOf(canvas))
}
