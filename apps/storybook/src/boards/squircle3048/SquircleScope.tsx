import { ChipGroup, type ChipGroupItem } from '@dfragon/ui'
import { type ReactNode, useEffect } from 'react'
import {
  applyPortalVariant,
  hasOpenInteractivePortal,
  type SquircleDisplayOverride,
  type SquircleVariant,
  variantScopeStyle
} from './squircle-variants'
import './squircle3048.css'

export function usePortalVariantSync(variant: SquircleVariant | null): void {
  useEffect(() => {
    applyPortalVariant(variant)

    return () => {
      applyPortalVariant(null)
    }
  }, [variant])
}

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
      <ChipGroup aria-label={ariaLabel} items={items} value={value} onValueChange={onValueChange} />
    </header>
  )
}

export function SquircleVariantCard({
  variant,
  scopeRef,
  bodyClassName,
  displayOverride,
  onActivate,
  children
}: {
  variant: SquircleVariant
  scopeRef?: React.Ref<HTMLDivElement>
  bodyClassName?: string
  displayOverride?: SquircleDisplayOverride
  onActivate?: (variant: SquircleVariant) => void
  children: ReactNode
}): React.JSX.Element {
  const { id, label, shape, tokens } = variant
  const shapeLabel = displayOverride?.shapeLabel ?? shape
  const portraitLabel = displayOverride?.portraitLabel ?? tokens.portrait
  const scopeClassName =
    bodyClassName !== undefined ? `squircle3048-scope ${bodyClassName}` : 'squircle3048-scope'
  const scopeStyle = variantScopeStyle(variant)

  function handleActivate(): void {
    if (onActivate !== undefined) {
      onActivate(variant)
    }
  }

  // 팝오버, 셀렉트, 하단 시트가 열려 있는 동안 다른 카드로 포인터만 스쳐 지나갈 때는 열린 포털의 변형을 유지한다.
  function handlePointerEnter(): void {
    if (hasOpenInteractivePortal()) {
      return
    }

    handleActivate()
  }

  return (
    <section aria-label={label} className="squircle3048-card">
      <div className="squircle3048-card-head">
        <div className="squircle3048-card-title-row">
          <h2 className="squircle3048-card-title">{label}</h2>
          <span className="badge badge-sm bg-inset text-fg-muted num">{shapeLabel}</span>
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
            <dd>{portraitLabel}</dd>
          </div>
        </dl>
      </div>
      <div
        ref={scopeRef}
        data-squircle-variant={id}
        className={scopeClassName}
        style={scopeStyle}
        onPointerEnter={handlePointerEnter}
        onPointerDownCapture={handleActivate}
        onFocusCapture={handleActivate}
      >
        {children}
      </div>
    </section>
  )
}
