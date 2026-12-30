import type { ComponentPropsWithoutRef } from 'react'

// 데스크톱에서는 칸의 테두리 1px과 안쪽 여백 8px만큼 왼쪽으로 내밀어 이름 글자가 칸이 없는 글자와 같은 세로줄에 오게 한다.
const fieldClass =
  'field-inline h-8 min-w-0 flex-1 basis-0 rounded-badge px-2 py-0 text-sm font-semibold text-ellipsis text-fg placeholder:font-normal sm:-ml-[9px]'

export type NameFieldProps = Omit<ComponentPropsWithoutRef<'input'>, 'size' | 'disabled'> & {
  vacant?: boolean
}

export function NameField({ vacant = false, ...inputProps }: NameFieldProps): React.JSX.Element {
  return <input {...inputProps} className={fieldClass} data-quiet={vacant ? undefined : true} />
}
