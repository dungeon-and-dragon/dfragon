# @dfragon/http-server

API, 운영 app, worker의 공통 HTTP 패키지입니다. 소비 앱의 `dependencies`에 `"@dfragon/http-server": "workspace:*"`를 추가합니다.

## 파일

공개 API는 [`src/index.ts`](src/index.ts), Hono 앱 설정은 `src/hono-app.ts`에 있습니다.
공통 헤더, 실패 응답과 access log는 각각 `src/common-headers.ts`, `src/failure-response.ts`, `src/access-log.ts`에 있습니다.

## 검증

```bash
pnpm --filter @dfragon/http-server test
pnpm --filter @dfragon/http-server lint
```

`test`는 `@dfragon/lib`과 이 package를 build한 뒤 `test/*.test.ts`를 compile해 실행합니다.
