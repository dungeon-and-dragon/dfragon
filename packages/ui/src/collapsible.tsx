import { Collapsible as BaseCollapsible } from '@base-ui/react/collapsible'
import type { ComponentType } from 'react'
import { ChevronDownIcon, type IconProps } from './icons'
import { type ForwardedStyle, type PublicProps, withForwardedStyle } from './public-props'

export type CollapsiblePanelProps = PublicProps<typeof BaseCollapsible.Panel>

function CollapsiblePanelImpl({
  className,
  style,
  ...props
}: CollapsiblePanelProps & ForwardedStyle) {
  return (
    <BaseCollapsible.Panel
      {...props}
      {...withForwardedStyle({ className: 'collapsible-panel' }, { className, style })}
    />
  )
}

const CollapsiblePanel: ComponentType<CollapsiblePanelProps> = CollapsiblePanelImpl

export const Collapsible = {
  Root: BaseCollapsible.Root,
  Trigger: BaseCollapsible.Trigger,
  Panel: CollapsiblePanel
}

export type MotionChevronProps = IconProps & {
  variant: 'tree' | 'flip'
  open?: boolean
}

export function MotionChevron({ variant, open, className, ...props }: MotionChevronProps) {
  const rotation = variant === 'tree' ? 'motion-chevron-tree' : 'motion-chevron-flip'

  return (
    <ChevronDownIcon
      {...props}
      className={className ? `${rotation} ${className}` : rotation}
      data-open={open ? '' : undefined}
    />
  )
}
