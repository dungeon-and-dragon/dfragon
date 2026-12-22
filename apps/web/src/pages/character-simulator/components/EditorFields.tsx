export function Field({
  label,
  children
}: {
  label: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span className="label">{label}</span>
      {children}
    </div>
  )
}

export function Fields({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <div className="flex flex-col gap-4 p-4 md:p-3">{children}</div>
}
