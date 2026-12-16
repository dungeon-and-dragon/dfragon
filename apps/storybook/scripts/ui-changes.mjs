import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const UI_ROOTS = ['apps/web/src', 'apps/storybook/src/boards']
const UI_SOURCE = /\.(?:[jt]sx?|css|html)$/u
const UI_TEST = /\.(?:test|spec|fixture|handlers)\.[jt]sx?$/u
const DIFF_HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gmu

function addedLines(patch) {
  const lines = new Set()

  for (const [, start, count = '1'] of patch.matchAll(DIFF_HUNK)) {
    for (let offset = 0; offset < Number(count); offset++) {
      lines.add(Number(start) + offset)
    }
  }

  return lines
}

export function changedUiFiles(root, base = 'origin/main') {
  function git(...args) {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
  }

  const since = git('merge-base', '--', base, 'HEAD').trim()
  const diff = ['diff', '--no-color', '--no-ext-diff', '--no-renames', '--diff-filter=AM']
  const changes = git(...diff, '--name-status', '-z', since, '--', ...UI_ROOTS).split('\0')
  const untracked = git('ls-files', '--others', '--exclude-standard', '-z', '--', ...UI_ROOTS)
  const paths = new Map()

  for (let i = 0; i < changes.length - 1; i += 2) {
    paths.set(changes[i + 1], changes[i] === 'A')
  }

  for (const path of untracked.split('\0')) {
    if (path) {
      paths.set(path, true)
    }
  }

  const files = []

  for (const [path, added] of paths) {
    if (!UI_SOURCE.test(path) || UI_TEST.test(path) || path.endsWith('.gen.ts')) {
      continue
    }

    const absolute = resolve(root, path)
    if (!lstatSync(absolute).isFile()) {
      continue
    }

    const source = readFileSync(absolute, 'utf8')
    if (!source) {
      continue
    }

    const lines = added
      ? new Set(source.split('\n').map((_, index) => index + 1))
      : addedLines(git(...diff, '-U0', since, '--', path))

    if (added && source.endsWith('\n')) {
      lines.delete(lines.size)
    }

    if (lines.size > 0) {
      files.push({ path, source, lines, added })
    }
  }

  return files
}
