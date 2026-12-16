import { readFileSync } from 'node:fs'
import { relative, resolve, sep } from 'node:path'
import ts from 'typescript-compiler-api'

const slicePath = /^apps\/web\/src\/((?:entities|features|widgets|pages)\/[^/]+)\/(.+)$/u
const mockApi = /(?:^|\/)api\/[^/]+\.(?:fixture|handlers)\.ts$/u
const sourceExtensions = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.mts']

function moduleName(node) {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
    return node.moduleSpecifier
  }

  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
    return node.argument.literal
  }

  if (ts.isExternalModuleReference(node)) {
    return node.expression
  }

  if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
    return node.arguments[0]
  }
}

export function checkBoardImports(root) {
  const web = resolve(root, 'apps/web')
  const boards = resolve(root, 'apps/storybook/src/boards')
  const paths = resolve(web, 'tsconfig.paths.json')
  const { compilerOptions } = JSON.parse(readFileSync(paths, 'utf8'))
  const options = {
    ...compilerOptions,
    baseUrl: web,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.ReactJSX
  }
  const files = new Set(ts.sys.readDirectory(boards, sourceExtensions))
  if (files.size === 0) {
    throw new Error('검사할 Storybook 보드 소스가 없습니다.')
  }
  const failures = []
  const localPath = (file) => relative(root, file).split(sep).join('/')

  for (const file of files) {
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest)

    function inspect(specifier) {
      const [name] = specifier.text.split('?')
      const { resolvedModule } = ts.resolveModuleName(name, file, options, ts.sys)
      if (!resolvedModule) {
        return
      }

      const target = localPath(resolvedModule.resolvedFileName)
      if (target.startsWith('apps/storybook/src/')) {
        files.add(resolvedModule.resolvedFileName)

        return
      }

      const match = slicePath.exec(target)
      if (!match || match[2] === 'index.ts' || mockApi.test(match[2])) {
        return
      }

      const { line } = source.getLineAndCharacterOfPosition(specifier.getStart(source))
      failures.push(
        `${localPath(file)}:${line + 1} ${specifier.text} 대신 #${match[1]} 공개 API를 사용하세요.`
      )
    }

    function visit(node) {
      const specifier = moduleName(node)
      if (specifier && ts.isStringLiteralLike(specifier)) {
        inspect(specifier)
      }
      ts.forEachChild(node, visit)
    }

    visit(source)
  }

  return failures
}

if (import.meta.main) {
  const failures = checkBoardImports(resolve(import.meta.dirname, '../../..'))
  for (const failure of failures) {
    console.error(failure)
  }
  if (failures.length > 0) {
    process.exitCode = 1
  }
}
