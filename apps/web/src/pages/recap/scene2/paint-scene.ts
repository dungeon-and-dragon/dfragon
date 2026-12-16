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
  const senir = { x: width * 0.29 + groundX, y: floor }
  const vishma = { x: width * 0.77 + groundX, y: floor }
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
  const scale = Math.max((width * 1.12) / bitmap.width, height / bitmap.height)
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

function drawParticles(
  context: CanvasRenderingContext2D,
  { width, height }: Viewport,
  frame: SceneFrame,
  progress: number
): void {
  if (!frame.ambientParticles) {
    return
  }

  const count = frame.curtain > 0 ? 144 : 14
  for (let index = 0; index < count; index++) {
    const x = (index * 137 + frame.particleX + index * frame.curtain * 3) % width
    const y =
      (((index * 173 + height - progress * 38 - frame.curtain * 120) % height) + height) % height
    const size = 2 + (index % 4) * frame.curtain
    context.globalAlpha = 0.18 + frame.curtain * 0.53
    context.fillStyle = index % 3 === 0 ? '#c1a8a2' : '#76849c'
    context.fillRect(Math.round(x), Math.round(y), size, size)
  }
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
    const floorWidth = Math.ceil(width * 1.12)
    const floorHeight = Math.round((floor.height / floor.width) * floorWidth)
    const left = Math.round((width - floorWidth) / 2 + ground.x)
    context.drawImage(floor.source, left, ground.y - floorHeight, floorWidth, floorHeight)
  }

  context.fillStyle = '#090a12'
  context.globalAlpha = frame.light + frame.curtain * 0.47
  context.fillRect(0, 0, width, height)
  context.globalAlpha = 1
  drawParticles(context, viewport, frame, progress)
}
