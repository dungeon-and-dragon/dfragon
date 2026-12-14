import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lintSamples } from './fixtures/biome-lint.mjs'
import { cruiseAppSamples } from './fixtures/dependency-cruiser.mjs'

const src = 'apps/api/src'
const CLI_WHITESPACE_PATTERN = /\s+/g

const aliasFiles = []

for (const workspace of ['api', 'ops', 'worker']) {
  for (const folder of ['domain', 'application', 'infrastructure', 'presentation', 'runtime', '']) {
    if (workspace === 'worker' && folder === 'presentation') {
      continue
    }

    aliasFiles.push(`apps/${workspace}/src/${folder ? `${folder}/alias-check` : 'main'}.ts`)
  }
}

for (const source of ['../sibling.js', '../../sibling.js', '../neighbor/file.js']) {
  const sample = importing(source)
  const samples = Object.fromEntries(aliasFiles.map((file) => [file, sample]))
  const diagnostics = await lintSamples(samples)

  for (const file of aliasFiles) {
    test(`Biome: ${file}에서 ${source} import를 거부한다`, () => {
      const reported = diagnostics.get(file)

      assert.equal(reported.length, 1)
      assert.equal(reported[0].category, 'lint/style/noRestrictedImports')
      assert.ok(reported[0].message.includes('#<계층>/...'))
    })
  }
}

function importing(source) {
  return `import { value } from '${source}'\nexport const used = value\n`
}

function typeImporting(source) {
  return `import type { Value } from '${source}'\nexport type Used = Value\n`
}

test('Biome: 상위 폴더의 import type, re-export, 동적 import, side-effect import도 거부한다', async () => {
  const sources = [
    typeImporting('../../domain/value.js'),
    "export { value } from '../../domain/value.js'\n",
    "export const used = import('../../domain/value.js')\n",
    "import '../../domain/value.js'\n"
  ]

  const samples = Object.fromEntries(
    sources.map((source, index) => [`apps/api/src/runtime/parent-${index}.ts`, source])
  )
  const diagnostics = await lintSamples(samples)

  for (const [file, reported] of diagnostics) {
    assert.equal(reported.length, 1, file)
    assert.equal(reported[0].category, 'lint/style/noRestrictedImports')
    assert.ok(reported[0].message.includes('#<계층>/...'))
  }
})

// [계층 파일, import 대상, 메시지에 있어야 할 옮길 위치]
const rejectedImports = [
  ['domain/today-grade/a.ts', '#application/today-grade/service.js', 'application/<기능>/'],
  ['domain/today-grade/e.ts', '#application/today-grade/index.js', 'application/<기능>/'],
  ['domain/today-grade/b.ts', '#infrastructure/neople/today-grade.js', 'infrastructure/'],
  ['domain/today-grade/c.ts', '#presentation/http/today-grade/routes.js', 'presentation/'],
  ['domain/today-grade/d.ts', '#runtime/routes/api.js', 'application/<기능>/'],
  ['domain/today-grade/k.ts', 'hono', 'presentation/http/'],
  ['domain/today-grade/l.ts', 'hono/route', 'presentation/http/'],
  ['domain/today-grade/m.ts', '@hono/node-server', 'runtime/routes/'],
  ['domain/today-grade/g.ts', 'node:crypto', 'infrastructure/'],
  ['domain/today-grade/h.ts', 'node:fs/promises', 'infrastructure/'],
  [
    'domain/today-grade/n.ts',
    '@dfragon/server-core/infrastructure/neople/character-detail.js',
    'infrastructure/'
  ],
  ['application/today-grade/a.ts', '#infrastructure/neople/today-grade.js', 'ports.ts'],
  ['application/today-grade/b.ts', '#presentation/http/today-grade/failures.js', 'ports.ts'],
  ['application/today-grade/c.ts', '#runtime/routes/api.js', '연결은 runtime/에'],
  ['application/today-grade/j.ts', 'hono', 'presentation/http/'],
  ['application/today-grade/k.ts', 'hono/body-limit', 'presentation/http/'],
  ['application/today-grade/l.ts', '@hono/node-server', 'runtime/routes/'],
  ['application/today-grade/e.ts', 'node:fs/promises', 'infrastructure/'],
  ['application/today-grade/f.ts', 'node:http', 'infrastructure/'],
  ['application/today-grade/g.ts', 'ky', 'infrastructure/'],
  [
    'application/today-grade/m.ts',
    '@dfragon/server-core/infrastructure/score/engine.js',
    'ports.ts'
  ],
  [
    'presentation/http/today-grade/c.ts',
    '@dfragon/server-core/infrastructure/neople/character-detail.js',
    'application의 service'
  ],
  [
    'infrastructure/neople/a.ts',
    '#presentation/http/today-grade/failures.js',
    'presentation/http/'
  ],
  ['infrastructure/database/b.ts', '#runtime/api-services.js', '연결은 runtime/에'],
  [
    'presentation/http/today-grade/a.ts',
    '#infrastructure/neople/today-grade.js',
    'application의 service'
  ],
  ['presentation/events/b.ts', '#runtime/api-services.js', '연결은 runtime/에']
]

// node: 접두 없는 내장 module은 먼저 node:를 붙이게 해, 붙인 뒤 위 규칙이 계층별로 거부하게 한다.
const bareBuiltinImports = [
  ['domain/today-grade/i.ts', 'fs'],
  ['domain/today-grade/j.ts', 'crypto'],
  ['application/today-grade/h.ts', 'http'],
  ['application/today-grade/i.ts', 'fs/promises'],
  ['infrastructure/database/c.ts', 'fs'],
  ['presentation/http/today-grade/b.ts', 'crypto'],
  ['runtime/builtin.ts', 'fs'],
  ['main.ts', 'fs']
]

const allowedImports = [
  ['domain/today-grade/a.ts', './grade.js'],
  ['domain/today-grade/b.ts', '@dfragon/lib/error-chain'],
  ['domain/today-grade/c.ts', '@dfragon/lib'],
  ['domain/today-grade/d.ts', 'date-fns'],
  ['application/today-grade/a.ts', '#domain/today-grade/failure.js'],
  ['application/today-grade/b.ts', './ports.js'],
  ['application/today-grade/c.ts', 'lru-cache'],
  ['application/today-grade/d.ts', '@dfragon/server-core/domain/score/input.js'],
  ['application/today-grade/e.ts', '@dfragon/server-core/application/character-catalog/service.js'],
  ['runtime/score.ts', '@dfragon/server-core/infrastructure/score/engine.js'],
  ['infrastructure/neople/a.ts', '#application/today-grade/ports.js'],
  ['infrastructure/database/f.ts', '#application/today-grade/repository.js'],
  ['infrastructure/neople/b.ts', '#domain/today-grade/failure.js'],
  ['infrastructure/neople/e.ts', '#domain/today-grade/index.js'],
  ['infrastructure/neople/c.ts', '@dfragon/neople'],
  ['infrastructure/database/d.ts', 'node:fs/promises'],
  ['infrastructure/database/e.ts', 'node:fs'],
  ['presentation/http/today-grade/a.ts', '#application/today-grade/service.js'],
  ['presentation/http/today-grade/j.ts', '#application/today-grade/index.js'],
  ['presentation/http/today-grade/d.ts', 'hono'],
  ['presentation/http/today-grade/e.ts', 'hono/route'],
  ['infrastructure/neople/d.ts', 'hono'],
  ['runtime/hono.ts', '@hono/node-server'],
  ['runtime/api-services.ts', '#infrastructure/neople/today-grade.js'],
  ['runtime/routes/a.ts', '#presentation/http/today-grade/routes.js'],
  ['main.ts', './runtime/application.js']
]

// 앱을 만드는 파일은 경로가 정해져 있어, 파일마다 import 여러 줄을 한 sample에 넣고 줄 번호로 진단을 맞춘다.
const appFiles = {
  'apps/api/src/runtime/api-app.ts': {
    rejected: [
      '#presentation/http/character-search/controller.js',
      '#application/character-search/index.js',
      '#infrastructure/neople/index.js',
      '#infrastructure/build-info.js',
      '#domain/character-failure.js',
      '#application/today-grade/service.js',
      '#application/today-grade/index.js',
      '#infrastructure/neople/today-grade.js',
      '#presentation/http/today-grade/routes.js',
      '#presentation/http/today-grade/index.js',
      '#presentation/http/character-search/failures.js',
      '#presentation/openapi/setup.js',
      './routes-not-allowed.js',
      './hono-app.js'
    ],
    allowed: [
      './routes/api.js',
      '#runtime/routes/api.js',
      '#runtime/api-services.js',
      './api-services.js',
      '#presentation/http/character-failures.js',
      '@dfragon/http-server',
      'hono'
    ]
  },
  'apps/ops/src/runtime/ops-app.ts': {
    rejected: [
      '#application/jobs/ports.js',
      '#domain/failure.js',
      '#presentation/http/jobs/controller.js',
      '#presentation/http/jobs/routes.js',
      './hono-app.js'
    ],
    allowed: [
      '#runtime/routes/ops.js',
      './routes/ops.js',
      '#presentation/http/failures.js',
      '@dfragon/http-server',
      'hono'
    ]
  }
}

function importingAll(sources) {
  const imports = sources.map((source, index) => `import { value${index} } from '${source}'`)
  const values = sources.map((_source, index) => `value${index}`)

  return `${imports.join('\n')}\nexport const used = [${values.join(', ')}]\n`
}

function appSamples(kind) {
  return Object.fromEntries(
    Object.entries(appFiles).map(([file, sources]) => [file, importingAll(sources[kind])])
  )
}

const rejectedSources = Object.fromEntries(
  [...rejectedImports, ...bareBuiltinImports].map(([file, source]) => [
    `${src}/${file}`,
    importing(source)
  ])
)
const allowedSources = Object.fromEntries(
  allowedImports.map(([file, source]) => [`${src}/${file}`, importing(source)])
)
const typeOnlySource = `${src}/domain/today-grade/type-only.ts`
const biomeRejected = await lintSamples({ ...rejectedSources, ...appSamples('rejected') })
const biomeAllowed = await lintSamples({
  ...allowedSources,
  ...appSamples('allowed'),
  [typeOnlySource]: typeImporting('hono')
})

for (const [file, source, destination] of rejectedImports) {
  test(`Biome: ${file}에서 ${source} import를 거부하고 옮길 위치(${destination})를 알린다`, () => {
    const diagnostics = biomeRejected.get(`${src}/${file}`)
    assert.equal(diagnostics.length, 1, JSON.stringify(diagnostics))
    assert.equal(diagnostics[0].category, 'lint/style/noRestrictedImports')
    assert.ok(diagnostics[0].message.includes(destination), diagnostics[0].message)
  })
}

for (const [file, source] of bareBuiltinImports) {
  test(`Biome: ${file}에서 node: 없이 쓴 ${source} import를 거부한다`, () => {
    const diagnostics = biomeRejected.get(`${src}/${file}`)
    assert.equal(diagnostics.length, 1, JSON.stringify(diagnostics))
    assert.equal(diagnostics[0].category, 'lint/style/useNodejsImportProtocol')
  })
}

for (const [file, source] of allowedImports) {
  test(`Biome: ${file}에서 ${source} import를 허용한다`, () => {
    assert.deepEqual(biomeAllowed.get(`${src}/${file}`), [])
  })
}

for (const [file, { rejected, allowed }] of Object.entries(appFiles)) {
  test(`Biome: 앱을 만드는 ${file}에서 route를 모으는 파일이 아닌 기능 파일 import를 거부하고 runtime/routes/를 알린다`, () => {
    const diagnostics = biomeRejected.get(file)
    const reported = diagnostics
      .map(({ category, location }) => [category, location.start.line])
      .sort(([, left], [, right]) => left - right)
    assert.deepEqual(
      reported,
      rejected.map((_source, index) => ['lint/style/noRestrictedImports', index + 1])
    )
    for (const { message } of diagnostics) {
      assert.ok(message.includes('runtime/routes/<app>.ts'), message)
    }
  })

  test(`Biome: 앱을 만드는 ${file}에서 route를 모으는 파일, 공용 실패 표, 공용 HTTP 코드 import를 허용한다`, () => {
    assert.deepEqual(biomeAllowed.get(file), [], allowed.join(', '))
  })
}

test('Biome: domain은 import type이어도 Hono를 가져오지 못한다', () => {
  const diagnostics = biomeAllowed.get(typeOnlySource)
  assert.equal(diagnostics.length, 1, JSON.stringify(diagnostics))
  assert.equal(diagnostics[0].category, 'lint/style/noRestrictedImports')
})

const packageCases = {
  rejected: [
    [
      'src/domain/today-grade/a.ts',
      importing('@dfragon/database'),
      'domain-application-package-value'
    ],
    [
      'src/domain/today-grade/b.ts',
      `export { value } from '@dfragon/neople'\n`,
      'domain-application-package-value'
    ],
    [
      'src/application/today-grade/a.ts',
      importing('@dfragon/neople'),
      'domain-application-package-value'
    ],
    [
      'src/application/today-grade/b.ts',
      `import { type Value, value } from '@dfragon/database'\nexport const used: Value = value\n`,
      'domain-application-package-value'
    ],
    [
      'src/presentation/http/today-grade/a.ts',
      importing('@dfragon/database'),
      'presentation-package-value'
    ]
  ],
  allowed: [
    ['src/domain/today-grade/c.ts', typeImporting('@dfragon/database')],
    ['src/application/today-grade/c.ts', typeImporting('@dfragon/neople')],
    ['src/presentation/http/today-grade/b.ts', typeImporting('@dfragon/neople')],
    ['src/infrastructure/neople/a.ts', importing('@dfragon/neople')],
    ['src/infrastructure/database/a.ts', importing('@dfragon/database')],
    ['src/runtime/api-services.ts', importing('@dfragon/database')],
    ['src/main.ts', importing('@dfragon/neople')]
  ]
}

const cruised = await cruiseAppSamples(
  Object.fromEntries(
    [...packageCases.rejected, ...packageCases.allowed].map(([file, source]) => [file, source])
  )
)

for (const [file, , rule] of packageCases.rejected) {
  test(`dependency-cruiser: ${file}의 package 값 import를 ${rule}로 거부한다`, () => {
    assert.deepEqual(
      cruised.violations.filter(({ from }) => from === file),
      [{ from: file, rule }]
    )
  })
}

test('dependency-cruiser: import type과 infrastructure, runtime, 진입 파일의 값 import는 허용한다', () => {
  const allowedFiles = new Set(packageCases.allowed.map(([file]) => file))
  assert.deepEqual(
    cruised.violations.filter(({ from }) => allowedFiles.has(from)),
    []
  )
})

test('dependency-cruiser: 위반 메시지가 값 import를 둘 위치를 알린다', () => {
  assert.match(
    cruised.text,
    /error domain-application-package-value: src\/domain\/today-grade\/a\.ts/
  )
  assert.ok(cruised.text.includes('infrastructure/database/, infrastructure/neople/'), cruised.text)
  assert.ok(cruised.text.includes('application의 service를 거친다'), cruised.text)
})

test('dependency-cruiser: package 소스를 찾지 못하면 통과시키지 않고 실패한다', async () => {
  const unresolved = await cruiseAppSamples(
    { 'src/domain/today-grade/a.ts': typeImporting('@dfragon/database') },
    { withPackages: false }
  )
  assert.deepEqual(unresolved.violations, [
    { from: 'src/domain/today-grade/a.ts', rule: 'unresolved-package' }
  ])
})

test('dependency-cruiser: 계층 밖 파일은 import 유무와 다른 파일에서의 사용 여부에 관계없이 실패한다', async () => {
  const result = await cruiseAppSamples({
    'src/unlayered.ts': importing('./domain/value.js'),
    'src/imported.ts': 'export const value = 1\n',
    'src/empty.ts': '',
    'src/old-folder/unused.ts': 'export const unused = 1\n',
    'src/main.ts.backup.ts': '',
    'src/character-collector.ts': '',
    'src/domain/value.ts': 'export const value = 1\n',
    'src/runtime/consumer.ts': importing('../imported.js')
  })
  assert.ok(result.exitCode > 0)
  assert.deepEqual(
    result.violations.sort((left, right) => left.from.localeCompare(right.from)),
    [
      { from: 'src/character-collector.ts', rule: 'api-source-location-orphan' },
      { from: 'src/empty.ts', rule: 'api-source-location-orphan' },
      { from: 'src/imported.ts', rule: 'api-source-location-connected' },
      { from: 'src/main.ts.backup.ts', rule: 'api-source-location-orphan' },
      { from: 'src/old-folder/unused.ts', rule: 'api-source-location-orphan' },
      { from: 'src/unlayered.ts', rule: 'api-source-location-connected' }
    ]
  )
  assert.ok(result.text.includes('계층 폴더 밖에는 진입 파일 main.ts만'))
})

test('dependency-cruiser: 진입 파일과 다섯 계층 안의 import 없는 파일은 허용한다', async () => {
  const result = await cruiseAppSamples(
    Object.fromEntries(
      [
        'main.ts',
        'domain/value.ts',
        'application/value.ts',
        'infrastructure/value.ts',
        'presentation/value.ts',
        'runtime/value.ts'
      ].map((file) => [`src/${file}`, ''])
    )
  )
  assert.equal(result.exitCode, 0)
  assert.deepEqual(result.violations, [])
})

const exporting = 'export const value = 1\nexport type Value = number\n'
// 기능 폴더 밖에서 import하는 대상 파일이 있어야 dependency-cruiser가 경로를 풀어 규칙을 적용한다.
const featureFolderTargets = Object.fromEntries(
  [
    'src/application/today-grade/service.ts',
    'src/application/today-grade/repository.ts',
    'src/application/today-grade/ports.ts',
    'src/domain/today-grade/grade.ts',
    'src/presentation/http/today-grade/controller.ts',
    'src/presentation/http/today-grade/index.ts',
    'src/presentation/http/character-failures.ts'
  ].map((file) => [file, exporting])
)
const featureFolderCases = {
  rejected: [
    [
      'src/presentation/http/today-grade/a.ts',
      importing('#application/today-grade/service.js'),
      'feature-folder-index'
    ],
    [
      'src/infrastructure/database/a.ts',
      typeImporting('#domain/today-grade/grade.js'),
      'feature-folder-index'
    ],
    [
      'src/runtime/routes/api.ts',
      importing('#presentation/http/today-grade/controller.js'),
      'feature-folder-index'
    ],
    [
      'src/application/today-grade/index.ts',
      `export { value } from './repository.js'\n`,
      'application-index-contract'
    ]
  ],
  allowed: [
    ['src/presentation/http/today-grade/b.ts', importing('#application/today-grade/index.js')],
    [
      'src/presentation/http/today-grade/c.ts',
      importing('#presentation/http/character-failures.js')
    ],
    ['src/presentation/http/today-grade/d.ts', importing('./controller.js')],
    ['src/application/today-grade/a.ts', importing('./service.js')],
    ['src/infrastructure/database/b.ts', importing('#application/today-grade/repository.js')],
    ['src/infrastructure/neople/a.ts', typeImporting('#application/today-grade/ports.js')],
    ['src/runtime/api-services.ts', importing('#application/today-grade/ports.js')]
  ]
}
const featureFolderCruised = await cruiseAppSamples({
  ...featureFolderTargets,
  ...Object.fromEntries(
    [...featureFolderCases.rejected, ...featureFolderCases.allowed].map(([file, source]) => [
      file,
      source
    ])
  )
})

for (const [file, , rule] of featureFolderCases.rejected) {
  test(`dependency-cruiser: ${file}의 import를 ${rule}로 거부한다`, () => {
    assert.deepEqual(
      featureFolderCruised.violations.filter(({ from }) => from === file),
      [{ from: file, rule }]
    )
  })
}

test('dependency-cruiser: 기능 폴더의 index.js, 같은 폴더 파일, 계층 폴더 바로 아래 파일, repository.ts와 ports.ts import는 허용한다', () => {
  const allowedFiles = new Set(featureFolderCases.allowed.map(([file]) => file))
  assert.deepEqual(
    featureFolderCruised.violations.filter(({ from }) => allowedFiles.has(from)),
    []
  )
})

test('dependency-cruiser: 기능 폴더 안쪽 파일을 직접 import하면 index.js로 가져오라고 알린다', () => {
  assert.ok(
    featureFolderCruised.text
      .replace(CLI_WHITESPACE_PATTERN, ' ')
      .includes("'#application/<기능>/index.js'처럼 가져온다"),
    featureFolderCruised.text
  )
})

test('dependency-cruiser: 실행할 때 생기는 순환 import를 no-circular로 거부한다', async () => {
  const result = await cruiseAppSamples({
    'src/domain/today-grade/a.ts': `import { b } from './b.js'\nexport const a = () => b\n`,
    'src/domain/today-grade/b.ts': `import { a } from './a.js'\nexport const b = () => a\n`
  })
  assert.ok(result.exitCode > 0)
  assert.ok(result.violations.length > 0)
  assert.ok(
    result.violations.every(({ rule }) => rule === 'no-circular'),
    JSON.stringify(result.violations)
  )
})

test('dependency-cruiser: import type만으로 이은 순환은 허용한다', async () => {
  const result = await cruiseAppSamples({
    'src/domain/today-grade/c.ts': `import type { D } from './d.js'\nexport type C = { d?: D }\n`,
    'src/domain/today-grade/d.ts': `import type { C } from './c.js'\nexport type D = { c?: C }\n`
  })
  assert.deepEqual(result.violations, [])
})

// 운영 app도 같은 계층 폴더라 API와 같은 규칙이 걸리는지 대표 사례로 확인한다.
const opsSrc = 'apps/ops/src'
const opsRejectedImports = [
  ['domain/jobs/infra.ts', '#infrastructure/database/jobs.js', 'infrastructure/'],
  ['domain/jobs/http.ts', '#presentation/http/jobs/index.js', 'presentation/'],
  ['domain/jobs/runtime.ts', '#runtime/routes/ops.js', 'application/<기능>/'],
  ['application/jobs/infra.ts', '#infrastructure/database/jobs.js', 'ports.ts'],
  ['application/jobs/runtime.ts', '#runtime/routes/ops.js', '연결은 runtime/에'],
  ['infrastructure/database/http.ts', '#presentation/http/jobs/index.js', 'presentation/http/'],
  ['domain/jobs/a.ts', '#application/jobs/ports.js', 'application/<기능>/'],
  ['domain/jobs/b.ts', 'hono', 'presentation/http/'],
  ['application/jobs/a.ts', '#presentation/http/jobs/routes.js', 'ports.ts'],
  ['application/jobs/b.ts', 'node:fs', 'infrastructure/'],
  ['infrastructure/database/a.ts', '#runtime/application.js', '연결은 runtime/에'],
  ['presentation/http/jobs/a.ts', '#infrastructure/database/jobs.js', 'application의 service'],
  ['presentation/http/jobs/b.ts', '#runtime/application.js', 'application의 service']
]
const opsAllowedImports = [
  ['presentation/http/jobs/d.ts', '#domain/failure.js'],
  ['presentation/http/jobs/e.ts', 'hono'],
  ['presentation/http/jobs/f.ts', './dto.js'],
  ['presentation/http/jobs/g.ts', '#application/jobs/service.js'],
  ['application/jobs/c.ts', './repository.js'],
  ['infrastructure/database/b.ts', '#application/jobs/repository.js'],
  ['runtime/routes/a.ts', '#presentation/http/jobs/routes.js']
]
// Controller가 Repository와 port를 직접 부르지 못하게, 두 app의 presentation에서 값 import와 import type을 모두 막는다.
const presentationContractImports = [
  [`${opsSrc}/presentation/http/jobs/c.ts`, importing('#application/jobs/ports.js')],
  [`${opsSrc}/presentation/http/jobs/i.ts`, typeImporting('#application/jobs/ports.js')],
  [`${src}/presentation/http/today-grade/h.ts`, importing('#application/today-grade/ports.js')],
  [`${src}/presentation/http/today-grade/i.ts`, typeImporting('#application/today-grade/ports.js')],
  [`${opsSrc}/presentation/http/jobs/g.ts`, importing('#application/jobs/repository.js')],
  [`${opsSrc}/presentation/http/jobs/h.ts`, typeImporting('#application/jobs/repository.js')],
  [
    `${src}/presentation/http/today-grade/f.ts`,
    importing('#application/today-grade/repository.js')
  ],
  [
    `${src}/presentation/http/today-grade/g.ts`,
    typeImporting('#application/today-grade/repository.js')
  ]
]
const opsRejectedSources = Object.fromEntries(
  opsRejectedImports.map(([file, source]) => [`${opsSrc}/${file}`, importing(source)])
)
const opsAllowedSources = Object.fromEntries(
  opsAllowedImports.map(([file, source]) => [`${opsSrc}/${file}`, importing(source)])
)
const opsBiomeRejected = await lintSamples({
  ...opsRejectedSources,
  ...Object.fromEntries(presentationContractImports)
})
const opsBiomeAllowed = await lintSamples(opsAllowedSources)

for (const [file, source] of presentationContractImports) {
  test(`Biome: ${file}의 ${source.split('\n', 1)[0]}를 거부하고 Service를 받으라고 알린다`, () => {
    const diagnostics = opsBiomeRejected.get(file)
    assert.equal(diagnostics.length, 1, JSON.stringify(diagnostics))
    assert.equal(diagnostics[0].category, 'lint/style/noRestrictedImports')
    assert.ok(diagnostics[0].message.includes('service.ts의 Service'), diagnostics[0].message)
  })
}

for (const [file, source, destination] of opsRejectedImports) {
  test(`Biome: 운영 app의 ${file}에서 ${source} import를 거부하고 옮길 위치(${destination})를 알린다`, () => {
    const diagnostics = opsBiomeRejected.get(`${opsSrc}/${file}`)
    assert.equal(diagnostics.length, 1, JSON.stringify(diagnostics))
    assert.equal(diagnostics[0].category, 'lint/style/noRestrictedImports')
    assert.ok(diagnostics[0].message.includes(destination), diagnostics[0].message)
  })
}

for (const [file, source] of opsAllowedImports) {
  test(`Biome: 운영 app의 ${file}에서 ${source} import를 허용한다`, () => {
    assert.deepEqual(opsBiomeAllowed.get(`${opsSrc}/${file}`), [])
  })
}

const opsPackageCases = {
  rejected: [
    [
      'src/presentation/http/jobs/a.ts',
      importing('@dfragon/database'),
      'presentation-package-value'
    ],
    [
      'src/application/jobs/a.ts',
      importing('@dfragon/database'),
      'domain-application-package-value'
    ]
  ],
  allowed: [
    ['src/presentation/http/jobs/b.ts', typeImporting('@dfragon/database')],
    ['src/application/jobs/b.ts', typeImporting('@dfragon/database')],
    ['src/runtime/application.ts', importing('@dfragon/database')],
    ['src/main.ts', importing('./runtime/application.js')]
  ]
}
const opsCruised = await cruiseAppSamples(
  Object.fromEntries([...opsPackageCases.rejected, ...opsPackageCases.allowed]),
  { app: 'ops' }
)

for (const [file, , rule] of opsPackageCases.rejected) {
  test(`dependency-cruiser: 운영 app의 ${file}에서 package 값 import를 ${rule}로 거부한다`, () => {
    assert.deepEqual(
      opsCruised.violations.filter(({ from }) => from === file),
      [{ from: file, rule }]
    )
  })
}

test('dependency-cruiser: 운영 app의 import type과 runtime, 진입 파일의 값 import는 허용한다', () => {
  const allowedFiles = new Set(opsPackageCases.allowed.map(([file]) => file))
  assert.deepEqual(
    opsCruised.violations.filter(({ from }) => allowedFiles.has(from)),
    []
  )
})

test('dependency-cruiser: 운영 app의 계층 밖 파일은 실패한다', async () => {
  const result = await cruiseAppSamples(
    {
      'src/unlayered.ts': '',
      'src/main.ts': '',
      'src/domain/value.ts': ''
    },
    { app: 'ops' }
  )

  assert.deepEqual(
    result.violations.sort((left, right) => left.from.localeCompare(right.from)),
    [{ from: 'src/unlayered.ts', rule: 'ops-source-location-orphan' }]
  )
})

// 기능 폴더 밖에서 import하는 대상 파일이 있어야 dependency-cruiser가 경로를 풀어 규칙을 적용한다.
const opsFeatureFolderTargets = Object.fromEntries(
  [
    'src/application/jobs/service.ts',
    'src/application/jobs/repository.ts',
    'src/application/jobs/ports.ts',
    'src/infrastructure/database/jobs.ts',
    'src/presentation/http/jobs/controller.ts',
    'src/presentation/http/jobs/index.ts',
    'src/presentation/http/failures.ts',
    'src/presentation/http/json-request.ts',
    'src/domain/failure.ts',
    'src/application/queues/ports.ts'
  ].map((file) => [file, exporting])
)
const opsFeatureFolderCases = {
  rejected: [
    [
      'src/presentation/http/jobs/a.ts',
      importing('#application/jobs/service.js'),
      'feature-folder-index'
    ],
    [
      'src/runtime/database.ts',
      typeImporting('#infrastructure/database/jobs.js'),
      'feature-folder-index'
    ],
    [
      'src/runtime/routes/ops.ts',
      importing('#presentation/http/jobs/controller.js'),
      'feature-folder-index'
    ],
    [
      'src/application/jobs/index.ts',
      `export { value } from './repository.js'\n`,
      'application-index-contract'
    ],
    [
      'src/application/queues/index.ts',
      `export type { Value } from './ports.js'\n`,
      'application-index-contract'
    ]
  ],
  allowed: [
    ['src/presentation/http/jobs/b.ts', importing('#application/jobs/index.js')],
    ['src/presentation/http/jobs/c.ts', importing('#presentation/http/failures.js')],
    ['src/presentation/http/jobs/e.ts', importing('#presentation/http/json-request.js')],
    ['src/application/jobs/b.ts', importing('#domain/failure.js')],
    ['src/presentation/http/jobs/d.ts', importing('./controller.js')],
    ['src/application/jobs/a.ts', importing('./service.js')],
    ['src/infrastructure/database/b.ts', importing('#application/jobs/repository.js')],
    ['src/infrastructure/database/c.ts', typeImporting('#application/jobs/ports.js')],
    ['src/runtime/application.ts', importing('#application/jobs/ports.js')]
  ]
}
const opsFeatureFolderCruised = await cruiseAppSamples(
  {
    ...opsFeatureFolderTargets,
    ...Object.fromEntries(
      [...opsFeatureFolderCases.rejected, ...opsFeatureFolderCases.allowed].map(
        ([file, source]) => [file, source]
      )
    )
  },
  { app: 'ops' }
)

for (const [file, , rule] of opsFeatureFolderCases.rejected) {
  test(`dependency-cruiser: 운영 app의 ${file} import를 ${rule}로 거부한다`, () => {
    assert.deepEqual(
      opsFeatureFolderCruised.violations.filter(({ from }) => from === file),
      [{ from: file, rule }]
    )
  })
}

test('dependency-cruiser: 운영 app에서 기능 폴더의 index.js, 같은 폴더 파일, 계층 폴더 바로 아래 파일, repository.ts와 ports.ts import는 허용한다', () => {
  const allowedFiles = new Set(opsFeatureFolderCases.allowed.map(([file]) => file))
  assert.deepEqual(
    opsFeatureFolderCruised.violations.filter(({ from }) => allowedFiles.has(from)),
    []
  )
})

test('dependency-cruiser: 운영 app의 기능 폴더 안쪽 파일을 직접 import하면 index.js로 가져오라고 알린다', () => {
  assert.ok(
    opsFeatureFolderCruised.text
      .replace(CLI_WHITESPACE_PATTERN, ' ')
      .includes("'#application/<기능>/index.js'처럼 가져온다"),
    opsFeatureFolderCruised.text
  )
})

test('dependency-cruiser: 운영 app에서 실행할 때 생기는 순환 import를 no-circular로 거부한다', async () => {
  const result = await cruiseAppSamples(
    {
      'src/application/jobs/a.ts': `import { b } from './b.js'\nexport const a = () => b\n`,
      'src/application/jobs/b.ts': `import { a } from './a.js'\nexport const b = () => a\n`
    },
    { app: 'ops' }
  )

  assert.ok(result.exitCode > 0)
  assert.ok(result.violations.length > 0)
  assert.ok(
    result.violations.every(({ rule }) => rule === 'no-circular'),
    JSON.stringify(result.violations)
  )
})

test('dependency-cruiser: 운영 app의 import type만으로 이은 순환은 허용한다', async () => {
  const result = await cruiseAppSamples(
    {
      'src/application/jobs/c.ts': `import type { D } from './d.js'\nexport type C = { d?: D }\n`,
      'src/application/jobs/d.ts': `import type { C } from './c.js'\nexport type D = { c?: C }\n`
    },
    { app: 'ops' }
  )

  assert.deepEqual(result.violations, [])
})

for (const app of ['api', 'ops']) {
  test(`dependency-cruiser: ${app}의 기능 폴더 사이 alias 실행 순환은 거부하고 import type 순환은 허용한다`, async () => {
    const execution = await cruiseAppSamples(
      {
        'src/domain/a/index.ts': "export { a } from './x.js'\n",
        'src/domain/a/x.ts': "import { b } from '#domain/b/index.js'\nexport const a = () => b\n",
        'src/domain/b/index.ts': "export { b } from './y.js'\n",
        'src/domain/b/y.ts': "import { a } from '#domain/a/index.js'\nexport const b = () => a\n"
      },
      { app }
    )
    const typeOnly = await cruiseAppSamples(
      {
        'src/domain/a/index.ts': "export type { A } from './x.js'\n",
        'src/domain/a/x.ts':
          "import type { B } from '#domain/b/index.js'\nexport type A = { b?: B }\n",
        'src/domain/b/index.ts': "export type { B } from './y.js'\n",
        'src/domain/b/y.ts':
          "import type { A } from '#domain/a/index.js'\nexport type B = { a?: A }\n"
      },
      { app }
    )

    assert.ok(execution.exitCode > 0)
    assert.ok(execution.violations.length > 0)
    assert.ok(
      execution.violations.every(({ rule }) => rule === 'no-circular'),
      JSON.stringify(execution.violations)
    )
    assert.ok(execution.text.includes('src/domain/a/x.ts'), execution.text)
    assert.ok(execution.text.includes('src/domain/b/y.ts'), execution.text)
    assert.equal(typeOnly.exitCode, 0)
    assert.deepEqual(typeOnly.violations, [])
  })
}

const serverCoreTargets = Object.fromEntries(
  [
    'domain/character-timeline/rows.ts',
    'domain/character-timeline/index.ts',
    'domain/seoul-time.ts',
    'application/character-catalog/service.ts',
    'application/character-catalog/index.ts',
    'application/character-timeline/ports.ts',
    'application/content-clears/repository.ts',
    'infrastructure/score/engine.ts',
    'infrastructure/score/index.ts',
    'test/score-fixtures.ts'
  ].map((file) => [`../../packages/server-core/src/${file}`, exporting])
)
const serverCoreCases = {
  rejected: [
    [
      'src/application/history/timeline.ts',
      importing('@dfragon/server-core/domain/character-timeline/rows.js')
    ],
    [
      'src/domain/history/timeline.ts',
      typeImporting('@dfragon/server-core/domain/character-timeline/rows.js')
    ],
    [
      'src/runtime/catalog.ts',
      importing('@dfragon/server-core/application/character-catalog/service.js')
    ],
    ['src/runtime/score.ts', importing('@dfragon/server-core/infrastructure/score/engine.js')]
  ],
  allowed: [
    [
      'src/application/history/timeline-index.ts',
      importing('@dfragon/server-core/domain/character-timeline/index.js')
    ],
    [
      'src/domain/history/timeline-index.ts',
      typeImporting('@dfragon/server-core/domain/character-timeline/index.js')
    ],
    [
      'src/runtime/catalog-index.ts',
      importing('@dfragon/server-core/application/character-catalog/index.js')
    ],
    ['src/runtime/score-index.ts', importing('@dfragon/server-core/infrastructure/score/index.js')],
    ['src/application/history/time.ts', importing('@dfragon/server-core/domain/seoul-time.js')],
    [
      'src/infrastructure/neople/ports.ts',
      typeImporting('@dfragon/server-core/application/character-timeline/ports.js')
    ],
    [
      'src/infrastructure/database/repository.ts',
      typeImporting('@dfragon/server-core/application/content-clears/repository.js')
    ],
    ['src/runtime/fixtures.ts', importing('@dfragon/server-core/test/score-fixtures.js')]
  ]
}
const serverCoreCruised = await cruiseAppSamples(
  {
    ...serverCoreTargets,
    ...Object.fromEntries([...serverCoreCases.rejected, ...serverCoreCases.allowed])
  },
  { app: 'api' }
)

for (const [file] of serverCoreCases.rejected) {
  test(`dependency-cruiser: api의 ${file}에서 server-core 기능 폴더 안쪽 파일 import를 거부한다`, () => {
    assert.ok(serverCoreCruised.exitCode > 0)
    assert.deepEqual(
      serverCoreCruised.violations.filter(({ from }) => from === file),
      [{ from: file, rule: 'server-core-feature-folder-index' }]
    )
  })
}

test('dependency-cruiser: api에서 server-core의 index.js, 계층 폴더 바로 아래 파일, repository.ts, ports.ts, 테스트 fixture import를 허용한다', () => {
  const allowedFiles = new Set(serverCoreCases.allowed.map(([file]) => file))
  assert.deepEqual(
    serverCoreCruised.violations.filter(({ from }) => allowedFiles.has(from)),
    []
  )
})

test('dependency-cruiser: api에서 server-core 안쪽 파일을 직접 import하면 package의 index.js로 가져오라고 알린다', () => {
  assert.ok(
    serverCoreCruised.text.includes('@dfragon/server-core/<계층>/<기능>/index.js'),
    serverCoreCruised.text
  )
})
