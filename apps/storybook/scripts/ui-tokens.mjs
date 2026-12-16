import { fileURLToPath } from 'node:url'
import { changedUiFiles } from './ui-changes.mjs'

const THEME_COLOR = /<meta\b[^>]*\bname\s*=\s*["']theme-color["'][^>]*>/giu
const HTML_COMMENT = /<!--[\s\S]*?-->/gu
const BLOCK_COMMENT = /\/\*[\s\S]*?\*\//gu
const STORY_TITLE = /\btitle\s*:\s*['"]Boards\/[^'"]*['"]/gu
const COMMENT_LINE = /^\s*\/\//u
const NON_NEWLINE = /[^\n]/gu
const COLOR = /(?<![\w/#])#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})(?![\w-])|\brgba?\(\s*\d[^)]*\)/giu
const FONT_SIZE =
  /\btext-\[-?[\d.]+(?:px|rem|em|%)\]|\bfont(?:Size|-size)\s*:\s*['"]?\d[\d.]*(?:px|rem|em|%)?/gu
const SPACING_CLASS = /\b(?:[mp][trblxyse]?|gap(?:-[xy])?|space-[xy])-\[-?[\d.]+(?:px|rem|em|%)\]/gu
const SPACING_STYLE =
  /\b(?:(?:padding|margin)(?:-?(?:top|bottom|left|right))?|(?:(?:row|column)-?)?gap)\s*:\s*['"]?-?(?!0\b(?!\.))\d*\.?\d+(?:px|rem|em|%)?/giu
const RULES = [
  ['색상', COLOR],
  ['글자 크기', FONT_SIZE],
  ['간격', SPACING_CLASS],
  ['간격', SPACING_STYLE]
]

function mask(text) {
  return text.replace(NON_NEWLINE, ' ')
}

export function tokenWarnings({ path, source, lines, added }) {
  if (path.startsWith('apps/storybook/src/boards/') && !added && path.endsWith('.html')) {
    return []
  }

  const content = source
    .replace(HTML_COMMENT, mask)
    .replace(BLOCK_COMMENT, mask)
    .replace(THEME_COLOR, mask)
    .replace(STORY_TITLE, mask)
  const rows = content.split('\n')
  const warnings = []

  for (const line of lines) {
    const row = rows[line - 1]
    if (COMMENT_LINE.test(row)) {
      continue
    }

    for (const [kind, pattern] of RULES) {
      for (const [value] of row.matchAll(pattern)) {
        warnings.push({ path, line, kind, value })
      }
    }
  }

  return warnings
}

if (import.meta.main) {
  const root = fileURLToPath(new URL('../../../', import.meta.url))
  const warnings = changedUiFiles(root, process.argv[2]).flatMap(tokenWarnings)

  for (const { path, line, kind, value } of warnings) {
    console.warn(`${path}:${line} ${kind} ${value} 대신 디자인 토큰을 사용할 수 있는지 확인합니다.`)
  }
}
