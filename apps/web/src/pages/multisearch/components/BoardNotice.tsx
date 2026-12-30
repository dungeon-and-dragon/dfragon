export function BoardNotice({ children }: { children: string }): React.JSX.Element {
  return (
    <span
      role="status"
      title={children}
      className="min-w-0 text-xs text-fg-muted max-sm:basis-full max-sm:wrap-anywhere max-sm:empty:hidden sm:truncate"
    >
      {children}
    </span>
  )
}
