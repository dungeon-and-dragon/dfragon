import './owned-adventure-notice.css'

export function AdventureNotice({ message }: { message?: string }): React.JSX.Element {
  return (
    <div
      role="status"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-0 top-2 z-popover flex justify-center px-4 md:top-4"
    >
      {message !== undefined && (
        <span className="owned-adventure-notice rounded-panel px-6 py-3 text-center text-[18px]/[24px] font-semibold text-canvas">
          {message}
        </span>
      )}
    </div>
  )
}
