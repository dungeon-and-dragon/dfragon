import { attachBoardHeaderSlot } from '#pages/multisearch/hooks/useBoardHeaderPortal'

export function BoardHeaderSlot(): React.JSX.Element {
  return (
    <div
      ref={attachBoardHeaderSlot}
      className="flex min-w-0 grow items-center max-sm:col-span-full max-sm:row-start-2 max-sm:border-t max-sm:border-line"
    />
  )
}
