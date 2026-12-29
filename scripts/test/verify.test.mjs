import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { availableParallelism, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import {
  affectedWorkspaces,
  checkJobs,
  readWorkspaces,
  runJobs,
  selectJobs,
  verify,
  verifyChanged
} from '../verify.mjs'

const run = promisify(execFile)
const script = fileURLToPath(new URL('../verify.mjs', import.meta.url))
const stepScript = fileURLToPath(new URL('./fixtures/verify/step.mjs', import.meta.url))

async function runFixtureJobs(t, jobs) {
  const directory = await mkdtemp(join(tmpdir(), 'verify-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const trace = join(directory, 'trace')
  const commandOf = (name, outcome = '0') => [process.execPath, stepScript, trace, name, outcome]
  const fixtureJobs = jobs.map(({ job, steps }) => {
    const commands = steps.map((step) => commandOf(...step))

    return { job, commands }
  })
  const log = t.mock.method(console, 'log', () => {})
  const error = t.mock.method(console, 'error', () => {})
  const code = runJobs(fixtureJobs, directory)
  const ran = (await readFile(trace, 'utf8')).trim().split('\n')
  const output = (mock) => mock.mock.calls.map((call) => call.arguments.join(' ')).join('\n')
  const stdout = output(log)
  const stderr = output(error)
  const commandText = (...step) => commandOf(...step).join(' ')

  return { code, ran, stdout, stderr, commandText }
}

test('모든 명령이 성공하면 job 순서대로 실행하고 0을 반환한다', async (t) => {
  const result = await runFixtureJobs(t, [
    { job: 'static', steps: [['lint'], ['format']] },
    { job: 'tooling', steps: [['tooling']] }
  ])

  assert.equal(result.code, 0, result.stderr)
  assert.deepEqual(result.ran, ['lint', 'format', 'tooling'])
  assert.match(result.stdout, /\[verify\] 통과: job 2개, 명령 3개/u)
  assert.equal(result.stderr, '')
})

test('실패한 job의 남은 명령은 건너뛰고 다른 job은 계속 실행한 뒤 실패한 명령을 모두 보고한다', async (t) => {
  const result = await runFixtureJobs(t, [
    { job: 'static', steps: [['lint'], ['format', '3'], ['writing'], ['docs']] },
    { job: 'api', steps: [['api-test', 'SIGTERM']] },
    { job: 'web', steps: [['web-test']] }
  ])

  assert.equal(result.code, 1)
  assert.deepEqual(result.ran, ['lint', 'format', 'api-test', 'web-test'])
  assert.ok(
    result.stderr.includes(
      `  static: ${result.commandText('format', '3')} (exit 3, 이후 명령 2개 미실행)\n`
    ),
    result.stderr
  )
  assert.ok(
    result.stderr.includes(
      `  api: ${result.commandText('api-test', 'SIGTERM')} (signal SIGTERM)\n`
    ),
    result.stderr
  )
  assert.doesNotMatch(result.stderr, /web-test/u)
  assert.match(result.stderr, /\[verify\] job 3개 중 2개 실패/u)
})

test('실행 파일을 찾지 못한 명령도 실패로 보고한다', (t) => {
  const error = t.mock.method(console, 'error', () => {})
  t.mock.method(console, 'log', () => {})

  const code = runJobs([{ job: 'missing', commands: [['dfragon-verify-missing-command']] }])
  const output = error.mock.calls.map((call) => call.arguments.join(' ')).join('\n')

  assert.equal(code, 1)
  assert.match(output, /missing: dfragon-verify-missing-command \(.*ENOENT/u)
})

test('pnpm script로 시작하면 PATH 대신 실행 중인 pnpm으로 pnpm 명령을 시작한다', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'verify-pnpm-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const trace = join(directory, 'trace')
  const previous = process.env.npm_execpath
  process.env.npm_execpath = join(dirname(stepScript), 'pnpm.mjs')
  t.after(() => {
    if (previous === undefined) {
      delete process.env.npm_execpath
    } else {
      process.env.npm_execpath = previous
    }
  })
  t.mock.method(console, 'log', () => {})
  t.mock.method(console, 'error', () => {})

  const code = runJobs([
    {
      job: 'static',
      commands: [
        ['pnpm', trace, 'lint', '0'],
        ['pnpm', trace, 'docs', '0']
      ]
    }
  ])

  assert.equal(code, 0)
  assert.deepEqual((await readFile(trace, 'utf8')).trim().split('\n'), ['lint', 'docs'])
})

async function runEnvJob(t) {
  const directory = await mkdtemp(join(tmpdir(), 'verify-env-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const trace = join(directory, 'trace')
  const write = `require('node:fs').writeFileSync(${JSON.stringify(trace)}, process.env.VITEST_MAX_WORKERS)`
  t.mock.method(console, 'log', () => {})
  t.mock.method(console, 'error', () => {})

  runJobs([{ job: 'web', commands: [[process.execPath, '-e', write]] }], directory)

  return readFile(trace, 'utf8')
}

function useEnv(t, name, value) {
  const previous = process.env[name]

  if (value === undefined) {
    delete process.env[name]
  } else {
    process.env[name] = value
  }

  t.after(() => {
    if (previous === undefined) {
      delete process.env[name]
    } else {
      process.env[name] = previous
    }
  })
}

test('VITEST_MAX_WORKERS가 없으면 명령에 1 이상, 코어 수의 절반 이하의 worker 수를 넘긴다', async (t) => {
  useEnv(t, 'VITEST_MAX_WORKERS', undefined)

  const workers = Number(await runEnvJob(t))
  const maxWorkers = Math.max(1, availableParallelism() / 2)

  assert.ok(Number.isInteger(workers), String(workers))
  assert.ok(workers >= 1 && workers <= maxWorkers, String(workers))
})

test('VITEST_MAX_WORKERS를 직접 주면 그 값을 넘긴다', async (t) => {
  useEnv(t, 'VITEST_MAX_WORKERS', '3')

  assert.equal(await runEnvJob(t), '3')
})

const WORKSPACES = [
  { name: 'lib', directory: 'packages/lib', dependencies: [] },
  { name: 'ui', directory: 'packages/ui', dependencies: ['lib'] },
  { name: 'api', directory: 'apps/api', dependencies: ['lib'] },
  { name: 'web', directory: 'apps/web', dependencies: ['ui'] },
  { name: 'storybook', directory: 'apps/storybook', dependencies: ['web'] }
]

test('바뀐 workspace와 그것에 직접, 간접으로 기대는 workspace를 고른다', () => {
  assert.deepEqual([...affectedWorkspaces(['packages/ui/src/Button.tsx'], WORKSPACES)].toSorted(), [
    'storybook',
    'ui',
    'web'
  ])
  assert.deepEqual([...affectedWorkspaces(['apps/api/src/app.ts'], WORKSPACES)], ['api'])
  assert.deepEqual([...affectedWorkspaces([], WORKSPACES)], [])
})

test('저장소의 workspace를 읽을 때 경로로만 읽는 의존을 package.json 의존에 더한다', () => {
  const dependenciesOf = (name) => {
    const workspace = readWorkspaces().find((candidate) => candidate.name === name)

    if (workspace === undefined) {
      return []
    }

    return workspace.dependencies
  }

  assert.ok(dependenciesOf('@dfragon/storybook').includes('@dfragon/web'))
  assert.ok(dependenciesOf('@dfragon/storybook').includes('@dfragon/internal'))
  assert.ok(dependenciesOf('@dfragon/web').includes('@dfragon/server-core'))
  assert.ok(dependenciesOf('@dfragon/server-core').includes('@dfragon/models'))
})

test('workspace 밖 파일이 하나라도 바뀌면 모든 job을 실행하도록 null을 돌려준다', () => {
  for (const file of ['pnpm-lock.yaml', 'biome.json', 'scripts/verify.mjs', 'apps/README.md']) {
    assert.equal(affectedWorkspaces(['apps/web/src/a.ts', file], WORKSPACES), null, file)
  }
})

test('고르지 않은 workspace의 명령과 남은 명령이 없는 job을 빼고, workspace를 고르지 않은 명령은 남긴다', () => {
  const jobs = [
    { job: 'static', commands: [['pnpm', 'lint']] },
    {
      job: 'packages',
      commands: [
        ['pnpm', '--filter', 'lib', 'test'],
        ['pnpm', '--filter', 'ui', 'test']
      ]
    },
    { job: 'api', commands: [['pnpm', '--filter', 'api', 'test']] }
  ]

  assert.deepEqual(selectJobs(jobs, new Set(['ui'])), [
    { job: 'static', commands: [['pnpm', 'lint']] },
    { job: 'packages', commands: [['pnpm', '--filter', 'ui', 'test']] }
  ])
})

test('인자를 주면 검사를 실행하지 않고 사용법과 함께 2로 끝난다', async () => {
  await assert.rejects(run('node', [script, '--database']), (error) => {
    assert.equal(error.code, 2)
    assert.match(
      error.stderr,
      /Usage: node scripts\/verify\.mjs \[--cached \| --reuse-pass \| --changed\[=<base>\]\]$/mu
    )
    assert.doesNotMatch(error.stdout, /\[verify\]/u)

    return true
  })
})

async function createVerifyRepository(t) {
  const directory = await mkdtemp(join(tmpdir(), 'verify-reuse-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const repository = join(directory, 'repo')
  const trace = join(directory, 'trace')
  const git = (...args) => execFileSync('git', args, { cwd: repository, encoding: 'utf8' })
  execFileSync('git', ['init', '-q', '-b', 'main', repository])
  git('config', 'user.email', 'test@example.com')
  git('config', 'user.name', 'test')
  await writeFile(join(repository, 'app.mjs'), 'export const value = 1\n')
  git('add', '-A')
  git('commit', '-q', '-m', 'init')
  t.mock.method(console, 'log', () => {})
  t.mock.method(console, 'error', () => {})
  const jobsWith = (outcome = '0', traceFile = trace) => [
    { job: 'tooling', commands: [[process.execPath, stepScript, traceFile, 'tooling', outcome]] }
  ]
  const ranCount = async () => {
    try {
      return (await readFile(trace, 'utf8')).trim().split('\n').length
    } catch {
      return 0
    }
  }

  return { repository, git, jobsWith, ranCount }
}

test('통과한 내용과 같은 커밋이면 reusePass로 실행할 때 검사를 건너뛴다', async (t) => {
  const { repository, jobsWith, ranCount } = await createVerifyRepository(t)

  assert.equal(verify(jobsWith(), { cwd: repository }), 0)
  assert.equal(verify(jobsWith(), { cwd: repository, reusePass: true }), 0)
  assert.equal(await ranCount(), 1)
})

test('통과 기록이 있어도 reusePass 없이 실행하면 다시 검사한다', async (t) => {
  const { repository, jobsWith, ranCount } = await createVerifyRepository(t)

  verify(jobsWith(), { cwd: repository })
  verify(jobsWith(), { cwd: repository })

  assert.equal(await ranCount(), 2)
})

test('미커밋 상태로 통과한 내용을 그대로 커밋하면 건너뛴다', async (t) => {
  const { repository, git, jobsWith, ranCount } = await createVerifyRepository(t)
  await writeFile(join(repository, 'app.mjs'), 'export const value = 2\n')
  await writeFile(join(repository, 'next.mjs'), 'export const next = 1\n')

  verify(jobsWith(), { cwd: repository })
  git('add', '-A')
  git('commit', '-q', '-m', 'change')
  verify(jobsWith(), { cwd: repository, reusePass: true })

  assert.equal(await ranCount(), 1)
})

test('작업 트리나 커밋 내용이 통과 기록과 다르면 reusePass여도 검사한다', async (t) => {
  const { repository, git, jobsWith, ranCount } = await createVerifyRepository(t)
  verify(jobsWith(), { cwd: repository })

  await writeFile(join(repository, 'app.mjs'), 'export const value = 2\n')
  verify(jobsWith(), { cwd: repository, reusePass: true })
  assert.equal(await ranCount(), 2)

  await writeFile(join(repository, 'app.mjs'), 'export const value = 3\n')
  git('commit', '-q', '-am', 'change')
  verify(jobsWith(), { cwd: repository, reusePass: true })
  assert.equal(await ranCount(), 3)
})

test('미커밋 상태로 통과했어도 커밋하지 않은 채면 reusePass여도 검사한다', async (t) => {
  const { repository, jobsWith, ranCount } = await createVerifyRepository(t)
  await writeFile(join(repository, 'app.mjs'), 'export const value = 2\n')

  verify(jobsWith(), { cwd: repository })
  verify(jobsWith(), { cwd: repository, reusePass: true })

  assert.equal(await ranCount(), 2)
})

test('실패한 검사는 통과로 기록하지 않는다', async (t) => {
  const { repository, jobsWith, ranCount } = await createVerifyRepository(t)

  assert.equal(verify(jobsWith('3'), { cwd: repository }), 1)
  assert.equal(verify(jobsWith(), { cwd: repository, reusePass: true }), 0)
  assert.equal(await ranCount(), 2)
})

test('검사 중에 작업 트리가 바뀌면 통과로 기록하지 않는다', async (t) => {
  const { repository, jobsWith, ranCount } = await createVerifyRepository(t)
  const traceInRepository = join(repository, 'trace')

  verify(jobsWith('0', traceInRepository), { cwd: repository })
  await rm(traceInRepository)
  verify(jobsWith(), { cwd: repository, reusePass: true })

  assert.equal(await ranCount(), 1)
})

async function createChangedRepository(t) {
  const { repository, git, ranCount } = await createVerifyRepository(t)
  const trace = join(dirname(repository), 'trace')
  const workspaceStep = (name) => ['pnpm', '--filter', name, trace, name, '0']
  const libStep = workspaceStep('lib')
  const webStep = workspaceStep('web')
  const apiStep = workspaceStep('api')
  const jobs = [
    { job: 'static', commands: [['pnpm', trace, 'lint', '0']] },
    { job: 'packages', commands: [libStep] },
    { job: 'web', commands: [webStep] },
    { job: 'api', commands: [apiStep] }
  ]
  const ran = async () => (await readFile(trace, 'utf8')).trim().split('\n')

  for (const [path, manifest] of [
    ['packages/lib', { name: 'lib' }],
    ['apps/web', { name: 'web', dependencies: { lib: 'workspace:*' } }],
    ['apps/api', { name: 'api' }]
  ]) {
    await mkdir(join(repository, path), { recursive: true })
    await writeFile(join(repository, path, 'package.json'), JSON.stringify(manifest))
    await writeFile(join(repository, path, 'index.mjs'), 'export const value = 1\n')
  }

  git('add', '-A')
  git('commit', '-q', '-m', 'workspaces')
  git('switch', '-q', '-c', 'work')

  useEnv(t, 'npm_execpath', join(dirname(stepScript), 'pnpm.mjs'))

  return { repository, git, jobs, ran, ranCount }
}

test('--changed는 base 이후 바뀐 workspace와 그것에 기대는 workspace의 job만 실행한다', async (t) => {
  const { repository, git, jobs, ran } = await createChangedRepository(t)
  await writeFile(join(repository, 'packages/lib/index.mjs'), 'export const value = 2\n')
  git('commit', '-q', '-am', 'lib')

  assert.equal(verifyChanged(jobs, { cwd: repository, base: 'main' }), 0)
  assert.deepEqual(await ran(), ['lint', 'lib', 'web'])
})

test('--changed는 base 이후 workspace 밖 파일이 바뀌었으면 모든 job을 실행한다', async (t) => {
  const { repository, git, jobs, ran } = await createChangedRepository(t)
  await writeFile(join(repository, 'apps/api/index.mjs'), 'export const value = 2\n')
  await writeFile(join(repository, 'app.mjs'), 'export const value = 2\n')
  git('commit', '-q', '-am', 'root')

  assert.equal(verifyChanged(jobs, { cwd: repository, base: 'main' }), 0)
  assert.deepEqual(await ran(), ['lint', 'lib', 'web', 'api'])
})

test('--changed로 통과해도 통과를 기록하지 않아 reusePass가 다시 검사한다', async (t) => {
  const { repository, git, jobs, ranCount } = await createChangedRepository(t)
  await writeFile(join(repository, 'apps/api/index.mjs'), 'export const value = 2\n')
  git('commit', '-q', '-am', 'api')

  verifyChanged(jobs, { cwd: repository, base: 'main' })
  verify(jobs, { cwd: repository, reusePass: true })

  assert.equal(await ranCount(), 2 + jobs.length)
})

test('--changed는 커밋하지 않은 새 파일의 workspace도 실행한다', async (t) => {
  const { repository, jobs, ran } = await createChangedRepository(t)
  await writeFile(join(repository, 'apps/api/new.mjs'), 'export const next = 1\n')

  assert.equal(verifyChanged(jobs, { cwd: repository, base: 'main' }), 0)
  assert.deepEqual(await ran(), ['lint', 'api'])
})

test('--changed는 다른 workspace로 옮긴 파일의 옛 workspace도 실행한다', async (t) => {
  const { repository, git, jobs, ran } = await createChangedRepository(t)
  git('mv', 'apps/web/index.mjs', 'apps/api/moved.mjs')
  git('commit', '-q', '-m', 'move')

  assert.equal(verifyChanged(jobs, { cwd: repository, base: 'main' }), 0)
  assert.deepEqual(await ran(), ['lint', 'web', 'api'])
})

test('같은 실행에서 의존 package 테스트가 모두 통과했을 때만 빌드를 재사용한다', async (t) => {
  const { repository } = await createChangedRepository(t)
  const manifest = {
    name: 'api',
    dependencies: { lib: 'workspace:*', core: 'workspace:*' },
    scripts: { 'test:local': 'pnpm build:local && node --test' }
  }

  await writeFile(join(repository, 'apps/api/package.json'), JSON.stringify(manifest))
  await mkdir(join(repository, 'packages/core'))
  await writeFile(join(repository, 'packages/core/package.json'), JSON.stringify({ name: 'core' }))
  const executable = join(dirname(stepScript), 'pnpm-test.mjs')
  useEnv(t, 'npm_execpath', executable)
  useEnv(t, 'FAIL_WORKSPACE', undefined)

  const trace = join(repository, 'commands')
  const job = (name) => ({ job: name, commands: [['pnpm', '--filter', name, 'test']] })
  const runTests = async (names, code) => {
    await writeFile(trace, '')
    const jobs = names.map(job)
    assert.equal(runJobs(jobs, repository), code)

    return (await readFile(trace, 'utf8')).trim().split('\n')
  }

  assert.deepEqual(await runTests(['lib', 'core', 'api'], 0), [
    'lib test',
    'core test',
    'api test:local'
  ])
  assert.deepEqual(await runTests(['lib', 'api'], 0), ['lib test', 'api test'])
  useEnv(t, 'FAIL_WORKSPACE', 'core')
  assert.deepEqual(await runTests(['lib', 'core', 'api'], 1), ['lib test', 'core test', 'api test'])
})

test('마지막 통과 이후 바뀐 파일과 의존 workspace를 검사하고 같은 내용의 커밋에 재사용한다', async (t) => {
  const { repository, git, jobs, ran } = await createChangedRepository(t)
  const cached = () => verify(jobs, { cwd: repository, cached: true })
  assert.equal(cached(), 0)
  await writeFile(join(repository, 'packages/lib/new.mjs'), 'export const next = 1\n')
  assert.equal(cached(), 0)
  assert.equal(cached(), 0)
  git('add', '-A')
  git('commit', '-q', '-m', 'lib')
  assert.equal(verify(jobs, { cwd: repository, reusePass: true }), 0)
  assert.deepEqual(await ran(), ['lint', 'lib', 'web', 'api', 'lint', 'lib', 'web'])

  git('mv', 'packages/lib/new.mjs', 'apps/api/new.mjs')
  git('commit', '-q', '-m', 'move')
  assert.equal(verify(jobs, { cwd: repository, reusePass: true }), 0)
  assert.deepEqual((await ran()).slice(7), ['lint', 'lib', 'web', 'api'])
})

test('push 검사도 직전 통과 이후 바뀐 앱과 공통 검사만 실행한다', async (t) => {
  const { repository, git, jobs, ran } = await createChangedRepository(t)
  const options = { cwd: repository, reusePass: true }
  assert.equal(verify(jobs, options), 0)
  await writeFile(join(repository, 'apps/api/index.mjs'), 'export const value = 2\n')
  git('commit', '-q', '-am', 'api')
  assert.equal(verify(jobs, options), 0)
  assert.deepEqual(await ran(), ['lint', 'lib', 'web', 'api', 'lint', 'api'])
})

test('공통 설정, 패키지 선언, DB 테스트 설정이 바뀌면 전체를 다시 검사한다', async (t) => {
  const { repository, jobs, ran } = await createChangedRepository(t)
  const cached = () => verify(jobs, { cwd: repository, cached: true })
  const all = ['lint', 'lib', 'web', 'api']
  assert.equal(cached(), 0)
  await writeFile(join(repository, 'pnpm-lock.yaml'), 'lockfileVersion: 1\n')
  assert.equal(cached(), 0)
  await writeFile(join(repository, 'apps/web/package.json'), JSON.stringify({ name: 'web' }))
  assert.equal(cached(), 0)
  useEnv(t, 'DFRAGON_TEST_EXAMPLE_PORT', '5001')
  assert.equal(cached(), 0)
  assert.deepEqual(await ran(), [...all, ...all, ...all, ...all])
})

test('전체 검사가 실패하면 같은 내용의 이전 성공도 재사용하지 않는다', async (t) => {
  const { repository, jobsWith, ranCount } = await createVerifyRepository(t)
  assert.equal(verify(jobsWith(), { cwd: repository }), 0)
  assert.equal(verify(jobsWith('3'), { cwd: repository }), 1)
  assert.equal(verify(jobsWith(), { cwd: repository, cached: true }), 0)
  assert.equal(await ranCount(), 3)
})

test('웹 앱 파일만 바뀌어도 공용 모션 검사를 실행한다', () => {
  const affected = affectedWorkspaces(['apps/web/src/App.tsx'], readWorkspaces())
  const jobs = selectJobs(checkJobs, affected)
  const checks = jobs.find(({ job }) => job === 'static').commands

  assert.ok(checks.some(([command, script]) => command === 'pnpm' && script === 'check:motion'))
  assert.ok(!jobs.some(({ job }) => job === 'packages'))
})
