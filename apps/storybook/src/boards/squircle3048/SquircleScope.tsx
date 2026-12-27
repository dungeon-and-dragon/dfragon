import { ChipGroup, type ChipGroupItem } from '@dfragon/ui'
import type { ReactNode } from 'react'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import type { SquircleVariant } from './squircle-variants'
import './squircle3048.css'

export function VariantToolbar<Value extends string>({
  title,
  ariaLabel,
  items,
  value,
  onValueChange
}: {
  title: string
  ariaLabel: string
  items: readonly ChipGroupItem<Value>[]
  value: Value
  onValueChange: (value: Value) => void
}): React.JSX.Element {
  return (
    <header className="squircle3048-toolbar">
      <h1 className="squircle3048-toolbar-title">{title}</h1>
      <SegmentedChips>
        <ChipGroup
          aria-label={ariaLabel}
          items={items}
          value={value}
          onValueChange={onValueChange}
        />
      </SegmentedChips>
    </header>
  )
}

export function SquircleVariantCard({
  variant,
  scopeRef,
  bodyClassName,
  children
}: {
  variant: SquircleVariant
  scopeRef?: React.Ref<HTMLDivElement>
  bodyClassName?: string
  children: ReactNode
}): React.JSX.Element {
  const { id, label, shape, tokens } = variant
  const scopeClassName =
    bodyClassName !== undefined ? `squircle3048-scope ${bodyClassName}` : 'squircle3048-scope'

  return (
    <section aria-label={label} className="squircle3048-card">
      <div className="squircle3048-card-head">
        <div className="squircle3048-card-title-row">
          <h2 className="squircle3048-card-title">{label}</h2>
          <span className="badge badge-sm bg-inset text-fg-muted num">{shape}</span>
        </div>
        <dl className="squircle3048-token-list">
          <div className="squircle3048-token-pair">
            <dt>badge</dt>
            <dd>{tokens.badge}</dd>
          </div>
          <div className="squircle3048-token-pair">
            <dt>icon</dt>
            <dd>{tokens.icon}</dd>
          </div>
          <div className="squircle3048-token-pair">
            <dt>control</dt>
            <dd>{tokens.control}</dd>
          </div>
          <div className="squircle3048-token-pair">
            <dt>panel</dt>
            <dd>{tokens.panel}</dd>
          </div>
          <div className="squircle3048-token-pair">
            <dt>portrait</dt>
            <dd>{tokens.portrait}</dd>
          </div>
        </dl>
      </div>
      <div ref={scopeRef} data-squircle-variant={id} className={scopeClassName}>
        {children}
      </div>
    </section>
  )
}
