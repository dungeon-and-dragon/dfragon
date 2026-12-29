# @dfragon/lib

소비 workspace의 `dependencies`에 `"@dfragon/lib": "workspace:*"`를 추가하고 `pnpm --filter @dfragon/lib build`로 빌드합니다.

## 던파 게임 값

소유자가 따로 준비한 JSON을 `data/`에 둡니다. 패키지 기준 경로입니다.

| 입력 | 생성 명령 | 생성 파일 |
| --- | --- | --- |
| 장비 선택지 `data/equipment-variants.dfragon.json`, ID 목록 `data/equipment-variant-ids.json` | `pnpm --filter @dfragon/lib generate:equipment-variants` | `src/equipment-variants.json` |
| 역할, 직업, 전직별 아바타 설정 `data/avatar-preset-observed.json` | `pnpm --filter @dfragon/lib generate:avatar-presets` | `src/avatar-presets.json` |

입력을 바꾸면 `pnpm format`을 실행한 뒤 해당 생성 명령과 [검증](#개발-및-검증)을 실행합니다.
레벨별 아이템 ID는 `src/platinum-items.json`에 직접 추가합니다.

## 던파 캐릭터명 검사

캐릭터명 규칙을 바꾸면 [dfragon-ocr](https://github.com/dungeon-and-dragon/dfragon-ocr)의 `validateDFNickname`과 `cp949Characters` 사본도 갱신합니다.

## 화면 검출

화면 프레임과 기준 이미지는 호출자가 준비합니다. 마을 지구본 템플릿은 웹 앱의 [`town-indicator.png`](../../apps/web/src/features/capture-search/lib/screen-watch/town-indicator.png)입니다. 공대 행 입력과 검증 명령은 [오프라인 평가](../../apps/web/scripts/raid-row-evaluation/README.md)에 있습니다.

## 개발 및 검증

```bash
pnpm --filter @dfragon/lib test
pnpm --filter @dfragon/lib lint
pnpm --filter @dfragon/lib format:check
```

CP949 문자 표(`src/cp949-characters.ts`)는 `pnpm --filter @dfragon/lib generate:cp949` 후 `pnpm format`으로 갱신합니다.
`iconv-lite`의 [라이선스 원문](../licenses/notices/lib/iconv-lite-LICENSE)은 빌드할 때 `dist/notices`와 패키지 루트 `LICENSES`에 복사합니다.
