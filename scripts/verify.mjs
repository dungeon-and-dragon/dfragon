import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync
} from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repositoryRoot = fileURLToPath(new URL('../', import.meta.url))

function pnpm(...args) {
  return ['pnpm', ...args]
}

function workspace(name, ...args) {
  return pnpm('--filter', name, ...args)
}

export const checkJobs = [
  {
    job: 'static',
    commands: [
      pnpm('lint'),
      pnpm('format:check'),
      pnpm('check:writing'),
      pnpm('check:docs'),
      pnpm('check:motion'),
      pnpm('check:ui-numbers')
    ]
  },
  { job: 'tooling', commands: [pnpm('test:tooling')] },
  {
    job: 'packages',
    commands: [
      workspace('@dfragon/licenses', 'test'),
      workspace('@dfragon/lib', 'test'),
      workspace('@dfragon/neople', 'test'),
      workspace('@dfragon/http-server', 'test'),
      workspace('@dfragon/database', 'test'),
      workspace('@dfragon/server-core', 'test'),
      workspace('@dfragon/design', 'test'),
      workspace('@dfragon/ui', 'test')
    ]
  },
  { job: 'api', commands: [workspace('@dfragon/api', 'test')] },
  { job: 'worker', commands: [workspace('@dfragon/worker', 'test')] },
  { job: 'ops', commands: [workspace('@dfragon/ops', 'test')] },
  {
    job: 'web',
    commands: [workspace('@dfragon/web', 'test'), workspace('@dfragon/web', 'build')]
  },
  {
    job: 'internal',
    commands: [workspace('@dfragon/internal', 'test'), workspace('@dfragon/internal', 'build')]
  },
  {
    job: 'storybook',
    commands: [workspace('@dfragon/storybook', 'test'), workspace('@dfragon/storybook', 'build')]
  }
]

const WORKSPACE_ROOTS = ['apps', 'packages']

// package.json에 드러나지 않고 경로로 읽는 의존이다. Storybook은 웹과 운영 화면 source의 story를,
// 웹 테스트는 server-core의 테스트 fixture를, server-core 테스트는 models의 점수 엔진 lock과 그 산출물을 읽는다.
const SOURCE_DEPENDENCIES = {
  '@dfragon/storybook': ['@dfragon/web', '@dfragon/internal'],
  '@dfragon/web': ['@dfragon/server-core'],
  '@dfragon/server-core': ['@dfragon/models']
}

function linkedWorkspaces(manifest) {
  const declared = {
    ...manifest.dependencies,
    ...manifest.devDependencies,
    ...manifest.peerDependencies
  }

  return Object.entries(declared)
    .filter(([, version]) => version.startsWith('workspace:'))
    .map(([name]) => name)
}

export function readWorkspaces(cwd = repositoryRoot) {
  return WORKSPACE_ROOTS.flatMap((root) =>
    readdirSync(join(cwd, root), { withFileTypes: true })
      .filter(
        (entry) => entry.isDirectory() && existsSync(join(cwd, root, entry.name, 'package.json'))
      )
      .map((entry) => {
        const directory = `${root}/${entry.name}`
        const manifestPath = join(cwd, directory, 'package.json')
        const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
        const linked = linkedWorkspaces(manifest)
        const dependencies = [...linked, ...(SOURCE_DEPENDENCIES[manifest.name] ?? [])]
        const buildDependencies = manifest.scripts?.['test:local'] ? linked : null

        return { name: manifest.name, directory, dependencies, buildDependencies }
      })
  )
}

// workspace 밖 파일(lockfile, root 설정, scripts/)은 어느 job에 닿는지 가릴 수 없으므로 null을 돌려 모두 실행하게 한다.
export function affectedWorkspaces(changedFiles, workspaces) {
  const affected = new Set()

  for (const file of changedFiles) {
    const owner = workspaces.find(({ directory }) => file.startsWith(`${directory}/`))

    if (owner === undefined) {
      return null
    }

    affected.add(owner.name)
  }

  let previousSize = 0

  while (affected.size !== previousSize) {
    previousSize = affected.size

    for (const { name, dependencies } of workspaces) {
      if (dependencies.some((dependency) => affected.has(dependency))) {
        affected.add(name)
      }
    }
  }

  return affected
}

function filteredWorkspace([, ...args]) {
  if (args[0] !== '--filter') {
    return null
  }

  return args[1]
}

// workspace를 고르지 않은 명령(lint, 도구 테스트)은 저장소 전체를 보므로 늘 실행한다.
export function selectJobs(jobs, affected) {
  return jobs
    .map(({ job, commands }) => {
      const selected = commands.filter((command) => {
        const workspace = filteredWorkspace(command)

        return workspace === null || affected.has(workspace)
      })

      return { job, commands: selected }
    })
    .filter(({ commands }) => commands.length > 0)
}

function describeFailure(result) {
  if (result.error) {
    return result.error.message
  }

  if (result.signal) {
    return `signal ${result.signal}`
  }

  return `exit ${result.status}`
}

// Corepack처럼 pnpm을 JavaScript 진입점으로 설치하면 node로 실행해야 한다.
const JAVASCRIPT_ENTRY_PATTERN = /\.[cm]?js$/u

// pnpm script로 시작했으면 그 pnpm을 직접 실행한다. Windows에는 shell 없이 시작할 `pnpm` 실행 파일 없이
// `pnpm.cmd`만 있을 수 있어 git hook에서 `pnpm verify`가 명령을 시작하지 못한다.
function executableOf(file) {
  const pnpmPath = process.env.npm_execpath

  if (file !== 'pnpm' || pnpmPath == null || !basename(pnpmPath).startsWith('pnpm')) {
    return [file]
  }

  if (JAVASCRIPT_ENTRY_PATTERN.test(pnpmPath)) {
    return [process.execPath, pnpmPath]
  }

  return [pnpmPath]
}

function formatDuration(milliseconds) {
  const seconds = Math.round(milliseconds / 1000)
  const minutes = Math.floor(seconds / 60)

  if (minutes === 0) {
    return `${seconds}초`
  }

  return `${minutes}분 ${seconds % 60}초`
}

function describeSkipped(skipped) {
  if (skipped > 0) {
    return `, 이후 명령 ${skipped}개 미실행`
  }

  return ''
}

// Vitest는 기본으로 코어 수보다 하나 적은 worker를 띄운다. 웹 테스트는 절반만 써도 걸리는 시간이 같고,
// 여러 worktree에서 verify가 겹쳐도 코어 수를 크게 넘지 않게 절반으로 줄인다.
// 이 env는 설정의 fileParallelism: false와 maxWorkers보다 앞서므로, 차례로 돌아야 하는 suite는 verify에 넣기 전에 따로 다룬다.
function commandEnv() {
  const half = Math.max(1, Math.floor(availableParallelism() / 2))
  const maxWorkers = process.env.VITEST_MAX_WORKERS ?? String(half)

  return { ...process.env, VITEST_MAX_WORKERS: maxWorkers }
}

function isWorkspaceTest(command) {
  return (
    command.length === 4 &&
    command[0] === 'pnpm' &&
    command[1] === '--filter' &&
    command[3] === 'test'
  )
}

// job끼리 같은 build 산출물을 쓰므로 병렬로 실행하지 않는다.
export function runJobs(jobs, cwd = repositoryRoot) {
  const startedAt = Date.now()
  const failures = []
  let commandCount = 0
  const env = commandEnv()
  const passed = new Set()
  const hasTests = jobs.some(({ commands }) => commands.some(isWorkspaceTest))
  const workspaces = hasTests ? readWorkspaces(cwd) : []

  for (const { job, commands } of jobs) {
    for (const [index, step] of commands.entries()) {
      const name = isWorkspaceTest(step) ? filteredWorkspace(step) : null
      const dependencies = workspaces.find((entry) => entry.name === name)?.buildDependencies
      const ready = dependencies?.every((dependency) => passed.has(dependency))
      const [file, ...args] = ready ? workspace(name, 'test:local') : step
      const command = [file, ...args].join(' ')
      console.log(`\n[verify] ${job}: ${command}`)
      commandCount += 1
      const [executable, ...prefix] = executableOf(file)
      const result = spawnSync(executable, [...prefix, ...args], { cwd, env, stdio: 'inherit' })

      if (result.status !== 0) {
        const reason = describeFailure(result)
        const skipped = commands.length - index - 1
        failures.push({ job, command, reason, skipped })
        console.error(`[verify] 실패 ${job}: ${command} (${reason})`)
        break
      }

      if (name != null) {
        passed.add(name)
      }
    }
  }

  const elapsed = formatDuration(Date.now() - startedAt)

  if (failures.length === 0) {
    console.log(`\n[verify] 통과: job ${jobs.length}개, 명령 ${commandCount}개, ${elapsed}`)

    return 0
  }

  console.error(`\n[verify] 실패한 job ${failures.length}개:`)

  for (const failure of failures) {
    const detail = describeSkipped(failure.skipped)

    console.error(`  ${failure.job}: ${failure.command} (${failure.reason}${detail})`)
  }

  console.error(`[verify] job ${jobs.length}개 중 ${failures.length}개 실패, ${elapsed}`)

  return 1
}

const CACHED_FLAG = '--cached'
const REUSE_PASS_FLAG = '--reuse-pass'
const PASS_RECORD_PATH = join('dfragon-verify', 'passed-tree')

function git(cwd, args, env = {}) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, ...env } })

  if (result.status !== 0) {
    return null
  }

  return result.stdout.trimEnd()
}

// index 수정 시각이 바뀌면 git이 같은 초에 수정된 파일을 놓치므로 복사본의 시각을 원본과 맞춘다.
function worktreeTree(cwd) {
  const index = git(cwd, ['rev-parse', '--path-format=absolute', '--git-path', 'index'])

  if (index == null) {
    return null
  }

  const directory = mkdtempSync(join(tmpdir(), 'dfragon-verify-'))
  const temporaryIndex = join(directory, 'index')

  try {
    try {
      copyFileSync(index, temporaryIndex)
      const { atime, mtime } = statSync(index)
      utimesSync(temporaryIndex, atime, mtime)
    } catch {
      // 커밋이 없는 저장소처럼 index가 아직 없으면 빈 index에서 시작한다.
    }

    const env = { GIT_INDEX_FILE: temporaryIndex }

    if (git(cwd, ['add', '-A'], env) == null) {
      return null
    }

    return git(cwd, ['write-tree'], env)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

function passRecordFile(cwd) {
  const gitDirectory = git(cwd, ['rev-parse', '--absolute-git-dir'])

  if (gitDirectory == null) {
    return null
  }

  return join(gitDirectory, PASS_RECORD_PATH)
}

const CACHE_INPUTS = [
  'node_modules/.modules.yaml',
  'packages/models/ocr-finetuned/model.onnx',
  'packages/models/ocr-finetuned/characters.txt',
  'packages/models/ocr-finetuned/NOTICE',
  'packages/models/score-engine/dnfscore.dll',
  'packages/models/score-engine/libdnfscore.dylib',
  'packages/models/score-engine/libdnfscore.so'
]
const CACHE_ENV = [
  'NODE_OPTIONS',
  'NODE_ENV',
  'TZ',
  'SOURCE_COMMIT',
  'VITEST_MAX_WORKERS',
  'npm_config_user_agent'
]
const TREE_PATTERN = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u

function cacheContext(cwd) {
  const env = Object.keys(process.env)
    .filter(
      (name) =>
        CACHE_ENV.includes(name) || name.startsWith('DFRAGON_TEST_') || name.startsWith('VITE_')
    )
    .sort()
    .map((name) => [name, process.env[name]])
  const inputs = CACHE_INPUTS.map((path) => {
    const file = join(cwd, path)
    const stat = statSync(file, { throwIfNoEntry: false })

    return [stat?.size, stat?.mtimeMs]
  })
  const context = JSON.stringify([process.version, process.platform, process.arch, env, inputs])

  return createHash('sha256').update(context).digest('hex')
}

function readPassedTree(file, context) {
  try {
    const [tree, previousContext] = readFileSync(file, 'utf8').trim().split(' ')

    if (previousContext === context && TREE_PATTERN.test(tree)) {
      return tree
    }
  } catch {
    return null
  }

  return null
}

function cachedJobs(jobs, cwd, previous, current) {
  if (previous === current) {
    console.log(
      `\n[verify] 같은 내용(tree ${current.slice(0, 12)})을 이미 통과해 검사를 건너뜁니다. 다시 검사하려면 pnpm verify를 실행합니다.`
    )

    return []
  }

  // 두 트리를 비교해야 커밋 전 검사한 파일의 삭제와 이름 변경도 이전 경로까지 확인할 수 있다.
  const diff = git(cwd, [
    'diff-tree',
    '-r',
    '-z',
    '--name-only',
    '--no-renames',
    '--ignore-submodules=none',
    previous,
    current,
    '--'
  ])

  if (!diff) {
    return jobs
  }

  const files = diff.split('\0').filter(Boolean)
  const requiresFullCheck = files.some((path) => {
    const [root] = path.split('/')

    return !WORKSPACE_ROOTS.includes(root) || path.endsWith('/package.json')
  })

  if (requiresFullCheck) {
    return jobs
  }

  const workspaces = readWorkspaces(cwd)
  const affected = affectedWorkspaces(files, workspaces)

  if (affected == null) {
    return jobs
  }

  const selected = selectJobs(jobs, affected)
  const names = selected.map(({ job }) => job).join(', ')
  console.log(`\n[verify] 이전 통과 결과를 재사용하고 다음 job을 실행합니다: ${names}`)

  return selected
}

export function verify(jobs, { cwd = repositoryRoot, reusePass = false, cached = false } = {}) {
  const before = worktreeTree(cwd)
  const file = passRecordFile(cwd)

  if (before == null || file == null) {
    return runJobs(jobs, cwd)
  }

  const context = cacheContext(cwd)
  const canReuse = cached || (reusePass && before === git(cwd, ['rev-parse', 'HEAD^{tree}']))
  const previous = canReuse ? readPassedTree(file, context) : null
  const selected = previous != null ? cachedJobs(jobs, cwd, previous, before) : jobs

  if (selected.length === 0) {
    return 0
  }

  const code = runJobs(selected, cwd)

  if (code !== 0) {
    rmSync(file, { force: true })

    return code
  }

  if (worktreeTree(cwd) === before && cacheContext(cwd) === context) {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, `${before} ${context}\n`)
  }

  return code
}

const CHANGED_FLAG = '--changed'
const DEFAULT_BASE = 'origin/main'

function changedFiles(cwd, base) {
  const mergeBase = git(cwd, ['merge-base', base, 'HEAD'])

  if (mergeBase == null) {
    return null
  }

  // 이름을 바꾼 파일은 옛 경로의 workspace도 영향을 받으므로 두 경로를 모두 받는다.
  const tracked = git(cwd, ['diff', '--name-only', '--no-renames', mergeBase])
  const untracked = git(cwd, ['ls-files', '--others', '--exclude-standard'])

  if (tracked == null || untracked == null) {
    return null
  }

  return [...tracked.split('\n'), ...untracked.split('\n')].filter((file) => file !== '')
}

// 일부 job만 실행하므로 통과를 기록하지 않는다. --reuse-pass는 전체 검사의 통과만 믿는다.
export function verifyChanged(jobs, { cwd = repositoryRoot, base = DEFAULT_BASE } = {}) {
  const files = changedFiles(cwd, base)

  if (files == null) {
    console.error(`[verify] ${base}와 HEAD의 merge-base를 찾지 못했습니다.`)

    return 2
  }

  const affected = affectedWorkspaces(files, readWorkspaces(cwd))

  if (affected === null) {
    console.log(`\n[verify] ${base} 이후 workspace 밖 파일이 바뀌어 모든 job을 실행합니다.`)

    return runJobs(jobs, cwd)
  }

  const selected = selectJobs(jobs, affected)
  const names = selected.map(({ job }) => job).join(', ')
  console.log(`\n[verify] ${base} 이후 바뀐 workspace에 닿는 job만 실행합니다: ${names}`)

  return runJobs(selected, cwd)
}

function main(args) {
  if (args.length === 0) {
    return verify(checkJobs)
  }

  const [flag, ...rest] = args

  if (rest.length === 0 && flag === CACHED_FLAG) {
    return verify(checkJobs, { cached: true })
  }

  if (rest.length === 0 && flag === REUSE_PASS_FLAG) {
    return verify(checkJobs, { reusePass: true })
  }

  if (rest.length === 0 && flag === CHANGED_FLAG) {
    return verifyChanged(checkJobs)
  }

  if (rest.length === 0 && flag.startsWith(`${CHANGED_FLAG}=`)) {
    const base = flag.slice(CHANGED_FLAG.length + 1)

    return verifyChanged(checkJobs, { base })
  }

  console.error(
    `Usage: node scripts/verify.mjs [${CACHED_FLAG} | ${REUSE_PASS_FLAG} | ${CHANGED_FLAG}[=<base>]]`
  )

  return 2
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2))
}
