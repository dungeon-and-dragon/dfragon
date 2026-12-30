const TREE_WIDTH = 576
const UPGRADE_WIDTH = 428
const COLUMN_GAP = 16
const PADDING = 8
const LOGO_GAP = 8

function cloneSkillTree(tree: HTMLElement): HTMLDivElement {
  const column = document.createElement('div')
  column.style.containerType = 'inline-size'
  const copy = tree.cloneNode(true)
  if (!(copy instanceof HTMLElement)) {
    throw new Error('Could not copy the skill window')
  }

  // 모바일에서도 화면의 576px 스킬 창과 같은 행, 열과 아이콘 크기로 캡처한다.
  copy.style.setProperty('--skill-scale', '1')
  copy.style.setProperty('--skill-icon-scale', 'calc(36 / 28)')
  copy.style.setProperty('--skill-label-width', '36')
  copy.style.setProperty('--skill-row-label-size', '12')
  copy.style.setProperty('--skill-cell-height', '56')
  copy.style.setProperty('--skill-end-space', '4')
  copy.style.setProperty(
    '--skill-cell-width',
    `calc((${TREE_WIDTH}px - (var(--skill-label-width) + var(--skill-end-space) + 2) * 1px) / 11)`
  )
  column.append(copy)

  return column
}

function cloneUpgrades(
  upgrades: HTMLElement | null,
  selection: 'picked' | 'visible'
): HTMLDivElement {
  const column = document.createElement('div')
  const sections =
    selection === 'visible' ? upgrades?.children : upgrades?.querySelectorAll('section')
  for (const section of sections ?? []) {
    const copy = section.cloneNode(true)
    if (!(copy instanceof HTMLElement)) {
      continue
    }

    if (selection === 'visible') {
      column.append(copy)
      continue
    }
    for (const row of copy.querySelectorAll('li')) {
      if (row.querySelector('[aria-current="true"]') === null) {
        row.remove()
      }
    }
    if (copy.querySelector('li') !== null) {
      column.append(copy)
    }
  }

  return column
}

function captureOf(
  tree: HTMLElement,
  upgrades: HTMLElement | null,
  selection: 'picked' | 'visible'
): HTMLDivElement {
  const capture = document.createElement('div')
  const treeColumn = cloneSkillTree(tree)
  const upgradesColumn = cloneUpgrades(upgrades, selection)
  const hasUpgrades = upgradesColumn.childElementCount > 0
  const logo = document.createElement('img')
  logo.src = '/icons/dfragon-logo.svg'
  logo.width = 136
  logo.height = 32
  logo.alt = ''
  logo.style.display = 'block'
  logo.style.marginLeft = 'auto'
  logo.style.marginTop = `${LOGO_GAP}px`

  capture.className = 'text-sm'
  capture.style.backgroundColor = 'var(--color-canvas)'
  capture.style.boxSizing = 'border-box'
  capture.style.colorScheme = 'only light'
  capture.style.display = 'grid'
  capture.style.alignItems = 'start'
  capture.style.columnGap = `${COLUMN_GAP}px`
  capture.style.gridTemplateColumns = hasUpgrades
    ? `${TREE_WIDTH}px ${UPGRADE_WIDTH}px`
    : `${TREE_WIDTH}px`
  capture.style.padding = `${PADDING}px`
  const width = 2 * PADDING + TREE_WIDTH + (hasUpgrades ? COLUMN_GAP + UPGRADE_WIDTH : 0)
  capture.style.width = `${width}px`
  capture.append(treeColumn)
  if (hasUpgrades) {
    capture.append(upgradesColumn)
  }
  const logoColumn = hasUpgrades ? upgradesColumn : treeColumn
  logoColumn.append(logo)

  return capture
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

export async function downloadSkillWindow(
  tree: HTMLElement,
  upgrades: HTMLElement | null,
  selection: 'picked' | 'visible' = 'picked'
): Promise<void> {
  const capture = captureOf(tree, upgrades, selection)
  const { toBlob } = await import('html-to-image')
  const holder = document.createElement('div')
  holder.inert = true
  holder.setAttribute('aria-hidden', 'true')
  holder.style.position = 'fixed'
  holder.style.right = '100%'
  holder.style.top = '0'
  holder.append(capture)
  const container = tree.closest('main') ?? document.body
  container.append(holder)
  try {
    const images = [...capture.querySelectorAll('img')].map((image) => image.decode())
    await Promise.all([document.fonts.ready, ...images])
    let imageFailed = false
    const png = await toBlob(capture, {
      pixelRatio: 1,
      stabilizationAttempts: 3,
      onEvent: (event) => {
        if (
          event.type === 'warning' &&
          event.diagnostic.code === 'resource-error' &&
          event.diagnostic.kind === 'image'
        ) {
          imageFailed = true
        }
      }
    })
    if (imageFailed) {
      throw new Error('Could not load the skill window images')
    }

    if (png === null) {
      throw new Error('Could not encode the skill window PNG')
    }
    savePng(png)
  } finally {
    holder.remove()
  }
}
