# @dfragon/neople

Neople Open API(`api.neople.co.kr`)와 캐릭터 이미지 서버(`img-api.neople.co.kr`)를 부르는 package입니다.
API, worker와 `@dfragon/server-core`의 `dependencies`에 `"@dfragon/neople": "workspace:*"`를 지정합니다.

## 공개 export

공개 API는 [`src/index.ts`](src/index.ts)에 있습니다. 요청 함수와 origin을 바꾸는 테스트용 client는 테스트에서만 씁니다.

`NeopleRequestFailure`의 `cause`에는 정제하지 않은 원래 오류가 남으므로 응답이나 로그로 그대로 내보내지 않습니다.

## 검증

```bash
pnpm --filter @dfragon/neople test
```

`test`는 `@dfragon/lib`과 이 package를 build한 뒤 `test/*.test.mjs`를 `dist` 대상으로 실행합니다.
