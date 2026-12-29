# 공용 UI

웹과 운영 화면이 함께 쓰는 Base UI 기반 컴포넌트 패키지입니다.

## Public API

진입점은 `@dfragon/ui` 하나입니다. 공개 API는 [`src/index.tsx`](src/index.tsx), 예시는 `src/*.stories.tsx`에 있습니다.
`@base-ui/react`, React, React DOM은 peer dependency입니다. 웹과 운영 화면은 source를 직접 참조하므로 라이브러리를 먼저 빌드할 필요가 없습니다.

## 소비 앱의 CSS

라이브러리 빌드에는 CSS가 없습니다. 각 브라우저 진입점에서 [웹의 전역 CSS](../../apps/web/src/app/site.css)처럼 다음 파일을 순서대로 한 번씩 불러옵니다.

1. `tailwindcss/theme.css`
2. `@dfragon/design/theme.css`
3. `@dfragon/design/base.css`
4. `@dfragon/design/components.css`
5. `tailwindcss/utilities.css`

## Command

저장소 루트에서 실행합니다. 개별 테스트 파일은 `test` 대신 Vitest에 직접 전달합니다.

```sh
pnpm --filter @dfragon/storybook dev
pnpm --filter @dfragon/ui lint
pnpm --filter @dfragon/ui test
pnpm --filter @dfragon/ui exec vitest run test/interaction.test.tsx
```

`test`에 포함된 타입 검사와 빌드 도구 테스트는 따로 실행할 수도 있습니다.

```sh
pnpm --filter @dfragon/ui typecheck
pnpm --filter @dfragon/ui test:tooling
```

`build`는 ESM 번들과 타입 선언을 만들고 검증합니다. 기존 산출물만 검사할 때는 `verify:build`를 씁니다.

```sh
pnpm --filter @dfragon/ui build
pnpm --filter @dfragon/ui verify:build
node packages/ui/scripts/verify-build.mjs library packages/ui/dist
node packages/ui/scripts/verify-build.mjs consumer /path/to/output
```

라이브러리 빌드 없이 실행하는 검사는 [스크립트의 격리 조건](scripts/test-consumer-resolution.mjs)에 맞춘 전용 checkout에서 `node --test packages/ui/scripts/test-consumer-resolution.mjs`로 실행합니다.

## 고지

라이브러리, 웹, 운영 화면의 빌드 산출물 `notices`에 [`@dfragon/licenses`](../licenses/README.md)가 기록한 의존성별 라이선스, NOTICE, 모듈과 청크 목록이 있습니다. 절대 경로는 남기지 않습니다. `@dfragon/ui`에는 외부 소스를 복사해 고친 코드가 없어 별도 수정 고지를 두지 않습니다.

## 소비 entry와 실제 UI 확인

공용 UI를 바꾸면 Storybook과 해당 앱(`apps/web`, `apps/internal`) 화면을 브라우저에서 확인합니다.
