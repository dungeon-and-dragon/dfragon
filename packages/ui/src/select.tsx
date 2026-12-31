import { Select as BaseSelect } from '@base-ui/react/select'
import {
  type ComponentType,
  type CSSProperties,
  type RefObject,
  createContext,
  useContext,
  useImperativeHandle,
  useMemo,
  useRef
} from 'react'
import { BottomSheetClose, BottomSheetHeader } from './bottom-sheet-header'
import { ChevronDownIcon } from './icons'
import { type ForwardedStyle, type PublicProps, withForwardedStyle } from './public-props'
import { useBottomSheetClose } from './use-bottom-sheet-close'
import { type BottomSheetMotionRef, useBottomSheetMotion } from './use-bottom-sheet-motion'

const SelectActionsContext = createContext<{
  actions: RefObject<BaseSelect.Root.Actions | null>
  motion: BottomSheetMotionRef
} | null>(null)

function SelectRoot<Value, Multiple extends boolean | undefined = false>({
  actionsRef,
  open,
  onOpenChange,
  ...props
}: BaseSelect.Root.Props<Value, Multiple>) {
  const actions = useRef<BaseSelect.Root.Actions>(null)
  const motion = useRef<BottomSheetMotionRef['current']>(null)
  const context = useMemo(() => ({ actions, motion }), [])
  const { popupOpen, closingFromProp } = useBottomSheetClose(open, actions, motion)

  useImperativeHandle(
    actionsRef,
    () => ({
      unmount: () => actions.current?.unmount(),
      close: () => actions.current?.close()
    }),
    []
  )

  function changeOpen(nextOpen: boolean, event: BaseSelect.Root.OpenChangeEventDetails) {
    if (!closingFromProp.current) {
      onOpenChange?.(nextOpen, event)
    }

    if (!nextOpen && !event.isCanceled && motion.current?.retainOnClose()) {
      event.preventUnmountOnClose()
    }
  }

  return (
    <SelectActionsContext value={context}>
      <BaseSelect.Root {...props} open={popupOpen} onOpenChange={changeOpen} actionsRef={actions} />
    </SelectActionsContext>
  )
}

export type SelectTriggerProps = PublicProps<typeof BaseSelect.Trigger> & {
  size?: '2xs' | 'xs' | 'sm' | 'md' | 'lg'
}

function SelectTriggerImpl({
  size = 'sm',
  children,
  className,
  style,
  ...props
}: SelectTriggerProps & ForwardedStyle) {
  return (
    <BaseSelect.Trigger
      {...props}
      {...withForwardedStyle({ className: `select select-${size}` }, { className, style })}
    >
      {children}
      <BaseSelect.Icon className="select-icon">
        <ChevronDownIcon />
      </BaseSelect.Icon>
    </BaseSelect.Trigger>
  )
}

const SelectTrigger: ComponentType<SelectTriggerProps> = SelectTriggerImpl

export type SelectValueProps = PublicProps<typeof BaseSelect.Value>

function SelectValueImpl({ className, style, ...props }: SelectValueProps & ForwardedStyle) {
  return (
    <BaseSelect.Value
      {...props}
      {...withForwardedStyle({ className: 'select-value' }, { className, style })}
    />
  )
}

const SelectValue: ComponentType<SelectValueProps> = SelectValueImpl

export type SelectPopupProps = PublicProps<typeof BaseSelect.Popup> &
  Pick<BaseSelect.Portal.Props, 'container'> &
  Pick<BaseSelect.Positioner.Props, 'side' | 'align' | 'sideOffset'> & {
    columns?: number
    sheet?: boolean
  }

function listGridStyle(columns: number): CSSProperties {
  return { '--listbox-columns': columns } as CSSProperties
}

function SelectPopupImpl({
  container,
  side = 'bottom',
  align = 'start',
  sideOffset = 4,
  columns,
  sheet = false,
  ref,
  children,
  className,
  style,
  'aria-label': label,
  'aria-labelledby': labelledBy,
  ...props
}: SelectPopupProps & ForwardedStyle) {
  const isGrid = columns !== undefined
  const context = useContext(SelectActionsContext)
  const fallbackActions = useRef<BaseSelect.Root.Actions>(null)
  const actions = context?.actions ?? fallbackActions
  const { panel, backdrop, motion } = useBottomSheetMotion(
    sheet ? 'select' : undefined,
    actions,
    ref,
    sheet ? context?.motion : undefined
  )
  const listClassName = [sheet && 'listbox-sheet-body', isGrid && 'listbox-grid']
    .filter(Boolean)
    .join(' ')

  function closeSheet() {
    actions.current?.close()
  }

  return (
    <BaseSelect.Portal container={container}>
      {sheet && <BaseSelect.Backdrop ref={backdrop} className="drawer-backdrop listbox-backdrop" />}
      <BaseSelect.Positioner
        data-sheet={sheet ? '' : undefined}
        alignItemWithTrigger={false}
        side={side}
        align={align}
        sideOffset={sideOffset}
        className="listbox-positioner"
      >
        <BaseSelect.Popup
          {...props}
          ref={sheet ? panel : ref}
          data-sheet-panel={sheet ? '' : undefined}
          {...withForwardedStyle({ className: 'listbox' }, { className, style })}
        >
          {/* Popup은 presentation이고 listbox 역할은 List가 가지므로 이름은 List에 붙인다. */}
          <BaseSelect.List
            aria-label={label}
            aria-labelledby={labelledBy}
            className={listClassName || undefined}
            style={isGrid ? listGridStyle(columns) : undefined}
          >
            {children}
          </BaseSelect.List>
          {/* Base UI는 첫 tabbable 요소에 포커스를 두므로 목록을 닫기 버튼보다 먼저 렌더링한다. */}
          {sheet && (
            <div className="listbox-sheet-header">
              <BottomSheetHeader
                title={label && <h2 className="bottom-sheet-title">{label}</h2>}
                close={<BottomSheetClose onClick={closeSheet} />}
                onDragDismiss={closeSheet}
                motion={motion}
              />
            </div>
          )}
        </BaseSelect.Popup>
      </BaseSelect.Positioner>
    </BaseSelect.Portal>
  )
}

const SelectPopup: ComponentType<SelectPopupProps> = SelectPopupImpl

export type SelectItemProps = PublicProps<typeof BaseSelect.Item>

function SelectItemImpl({
  children,
  className,
  style,
  ...props
}: SelectItemProps & ForwardedStyle) {
  return (
    <BaseSelect.Item
      {...props}
      {...withForwardedStyle({ className: 'listbox-item' }, { className, style })}
    >
      {/* Base UI는 children이 없으면 체크 이모지를 넣으므로 null을 넘긴다. */}
      <BaseSelect.ItemIndicator className="listbox-marker">{null}</BaseSelect.ItemIndicator>
      {children}
    </BaseSelect.Item>
  )
}

const SelectItem: ComponentType<SelectItemProps> = SelectItemImpl

export type SelectGroupLabelProps = PublicProps<typeof BaseSelect.GroupLabel>

function SelectGroupLabelImpl({
  className,
  style,
  ...props
}: SelectGroupLabelProps & ForwardedStyle) {
  return (
    <BaseSelect.GroupLabel
      {...props}
      {...withForwardedStyle({ className: 'listbox-group-label' }, { className, style })}
    />
  )
}

const SelectGroupLabel: ComponentType<SelectGroupLabelProps> = SelectGroupLabelImpl

export type SelectSeparatorProps = PublicProps<typeof BaseSelect.Separator>

function SelectSeparatorImpl({
  className,
  style,
  ...props
}: SelectSeparatorProps & ForwardedStyle) {
  return (
    <BaseSelect.Separator
      {...props}
      {...withForwardedStyle({ className: 'listbox-separator' }, { className, style })}
    />
  )
}

const SelectSeparator: ComponentType<SelectSeparatorProps> = SelectSeparatorImpl

/**
 * 항목 글자는 `Select.ItemText`로 감싸야 trigger의 `Select.Value`에 같은 글자가 보인다.
 */
export const Select = {
  Root: SelectRoot,
  Trigger: SelectTrigger,
  Value: SelectValue,
  Popup: SelectPopup,
  Item: SelectItem,
  ItemText: BaseSelect.ItemText,
  Group: BaseSelect.Group,
  GroupLabel: SelectGroupLabel,
  Separator: SelectSeparator
}
