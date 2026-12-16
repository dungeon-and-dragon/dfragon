import type { SceneBitmap } from './scene-bitmaps'
import type { SceneFrame } from './timeline'

export const SCENE2_FILES = {
  sky: 'bright-sky.webp',
  building: 'scene2-bg.webp',
  ground: 'scene2-fg.webp',
  senir: 'scene2-senir.png',
  senirBack: 'scene2-senir-back.png',
  senirKneel: 'scene2-senir-kneel.png',
  vishma: 'scene2-vishma.png',
  vishmaFade: 'scene2-vishma-fade.png'
} as const

type Sprite = SceneFrame['senir'] | NonNullable<SceneFrame['vishma']>
type Viewport = { width: number; height: number }
type Point = { x: number; y: number }

const LAYER_WIDTH_SCALE = 1.16
const DUST_COUNT = 8
const GLOW_COUNT = 18
const GLOW_COLORS = ['#dfd0c3', '#9ab0cf'] as const

const SPRITES: Record<Sprite, { height: number; foot: number; shadow: number }> = {
  senir: { height: 152, foot: 23 / 102, shadow: 48 },
  senirBack: { height: 164, foot: 0.48, shadow: 48 },
  senirKneel: { height: 77, foot: 96 / 153, shadow: 64 },
  vishma: { height: 196, foot: 134 / 166, shadow: 76 },
  vishmaFade: { height: 124, foot: 139 / 172, shadow: 72 }
}

export function groundPlacement(
  { width, height }: Viewport,
  groundX: number
): { ground: Point; senir: Point; vishma: Point } {
  const floor = height * 0.86
  const senir = { x: width * 0.27 + groundX, y: floor }
  const vishma = { x: width * 0.74 + groundX, y: floor }
  const ground = { x: groundX, y: height }

  return { ground, senir, vishma }
}

function drawCover(
  context: CanvasRenderingContext2D,
  bitmap: SceneBitmap,
  { width, height }: Viewport,
  offset: number,
  alignment: number
): void {
  const scale = Math.max((width * LAYER_WIDTH_SCALE) / bitmap.width, height / bitmap.height)
  const drawWidth = Math.ceil(bitmap.width * scale)
  const drawHeight = Math.ceil(bitmap.height * scale)
  const x = Math.round((width - drawWidth) / 2 + offset)
  const y = Math.round((height - drawHeight) * alignment)
  context.drawImage(bitmap.source, x, y, drawWidth, drawHeight)
}

function drawActor(
  context: CanvasRenderingContext2D,
  bitmap: SceneBitmap | undefined,
  sprite: Sprite,
  { x, y }: Point,
  scale: number
): void {
  if (bitmap === undefined) {
    return
  }

  const { height, foot, shadow } = SPRITES[sprite]
  const drawHeight = Math.round(height * scale)
  const drawWidth = Math.round((bitmap.width / bitmap.height) * drawHeight)
  const left = Math.round(x - foot * drawWidth)
  const bottom = Math.round(y)
  const shade = context.createRadialGradient(0, 0, 0, 0, 0, 1)
  shade.addColorStop(0, '#08090bd9')
  shade.addColorStop(1, '#08090b00')
  context.save()
  context.translate(x, y)
  context.scale(shadow * scale, 6 * scale)
  context.fillStyle = shade
  context.fillRect(-1, -1, 2, 2)
  context.restore()
  context.drawImage(bitmap.source, left, bottom - drawHeight, drawWidth, drawHeight)
}

function drawDust(
  context: CanvasRenderingContext2D,
  { width, height }: Viewport,
  offset: number,
  progress: number
): void {
  context.fillStyle = '#c1c4cc'
  for (let index = 0; index < DUST_COUNT; index++) {
    const shiftedX = index * 137 + offset
    const x = ((shiftedX % width) + width) % width
    const y = height * (0.12 + ((index * 173) % 100) / 125) - progress * 32
    const radius = 1 + (index % 3) * 0.5
    context.globalAlpha = 0.08 + (index % 5) * 0.02
    context.beginPath()
    context.arc(x, y, radius, 0, Math.PI * 2)
    context.fill()
  }

  context.globalAlpha = 1
}

function drawVishmaGlow(
  context: CanvasRenderingContext2D,
  origin: Point,
  { curtain, transition }: SceneFrame,
  scale: number
): void {
  for (let index = 0; index < GLOW_COUNT; index++) {
    const angle = index * 2.4
    const spread = (12 + (index % 6) * 6 + transition * 24) * scale
    const rise = (54 + transition * (34 + (index % 5) * 9)) * scale
    const x = origin.x + Math.cos(angle) * spread
    const y = origin.y - rise + Math.sin(angle) * spread * 0.6
    const radius = 2 + (index % 5)
    const color = index % 2 === 0 ? GLOW_COLORS[0] : GLOW_COLORS[1]
    const glow = context.createRadialGradient(x, y, 0, x, y, radius)
    glow.addColorStop(0, color)
    glow.addColorStop(1, `${color}00`)
    context.fillStyle = glow
    context.globalAlpha = curtain * 0.34 * (0.64 + (index % 4) * 0.12)
    context.beginPath()
    context.arc(x, y, radius, 0, Math.PI * 2)
    context.fill()
  }

  context.globalAlpha = 1
}

function drawTransitionLight(
  context: CanvasRenderingContext2D,
  { width, height }: Viewport,
  { curtain, light }: SceneFrame
): void {
  context.fillStyle = '#06070d'
  context.globalAlpha = light + curtain * 0.58
  context.fillRect(0, 0, width, height)
  context.globalAlpha = 1
  if (curtain === 0) {
    return
  }

  const centerX = width / 2
  const centerY = height / 2
  const edge = Math.hypot(centerX, centerY)
  const vignette = context.createRadialGradient(
    centerX,
    centerY,
    edge * 0.35,
    centerX,
    centerY,
    edge
  )
  vignette.addColorStop(0, 'rgba(4, 5, 10, 0)')
  vignette.addColorStop(1, 'rgb(4, 5, 10)')
  context.fillStyle = vignette
  context.globalAlpha = curtain * 0.45
  context.fillRect(0, 0, width, height)

  const fog = context.createLinearGradient(0, height, 0, height * 0.42)
  fog.addColorStop(0, '#161d2e')
  fog.addColorStop(1, '#161d2e00')
  context.fillStyle = fog
  context.globalAlpha = curtain * 0.32
  context.fillRect(0, height * 0.42, width, height * 0.58)
  context.globalAlpha = 1
}

export function paintScene2(
  context: CanvasRenderingContext2D,
  viewport: Viewport,
  frame: SceneFrame,
  progress: number,
  bright: boolean,
  get: (file: string) => SceneBitmap | undefined
): void {
  const { width, height } = viewport
  context.imageSmoothingEnabled = false
  const fallback = context.createLinearGradient(0, 0, 0, height)
  fallback.addColorStop(0, '#151a25')
  fallback.addColorStop(1, '#0a0a0b')
  context.fillStyle = fallback
  context.fillRect(0, 0, width, height)

  const sky = get(SCENE2_FILES.sky)
  const building = get(SCENE2_FILES.building)
  if (sky !== undefined) {
    drawCover(context, sky, viewport, frame.skyX, 0.45)
  }

  if (!bright && building !== undefined) {
    context.globalAlpha = sky === undefined ? 1 : 0.95
    drawCover(context, building, viewport, frame.buildingX, 0.76)
    context.globalAlpha = 1
  } else if (!bright) {
    context.fillStyle = fallback
    context.globalAlpha = 0.9
    context.fillRect(0, 0, width, height)
    context.globalAlpha = 1
  }

  const { ground, senir, vishma } = groundPlacement(viewport, frame.groundX)
  const scale = Math.min(width / 375, height / 600)
  drawActor(context, get(SCENE2_FILES[frame.senir]), frame.senir, senir, scale)
  if (frame.vishma !== null) {
    drawActor(context, get(SCENE2_FILES[frame.vishma]), frame.vishma, vishma, scale)
  }

  const floor = get(SCENE2_FILES.ground)
  if (floor !== undefined) {
    const floorWidth = Math.ceil(width * LAYER_WIDTH_SCALE)
    const floorHeight = Math.round((floor.height / floor.width) * floorWidth)
    const left = Math.round((width - floorWidth) / 2 + ground.x)
    context.drawImage(floor.source, left, ground.y - floorHeight, floorWidth, floorHeight)
  }

  drawTransitionLight(context, viewport, frame)

  if (frame.ambientParticles) {
    drawDust(context, viewport, frame.particleX, progress)
    if (frame.curtain > 0) {
      drawVishmaGlow(context, vishma, frame, scale)
    }
  }
}
