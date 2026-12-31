import type { Icon } from '@phosphor-icons/react/lib'
import { ArrowLineDownIcon as ArrowLineDown } from '@phosphor-icons/react/dist/ssr/ArrowLineDown'
import { ArrowLineUpIcon as ArrowLineUp } from '@phosphor-icons/react/dist/ssr/ArrowLineUp'
import { ArrowRightIcon as ArrowRight } from '@phosphor-icons/react/dist/ssr/ArrowRight'
import { ArrowSquareOutIcon as ArrowSquareOut } from '@phosphor-icons/react/dist/ssr/ArrowSquareOut'
import { ArrowUpRightIcon as ArrowUpRight } from '@phosphor-icons/react/dist/ssr/ArrowUpRight'
import { ArrowsClockwiseIcon as ArrowsClockwise } from '@phosphor-icons/react/dist/ssr/ArrowsClockwise'
import { CaretDoubleLeftIcon as CaretDoubleLeft } from '@phosphor-icons/react/dist/ssr/CaretDoubleLeft'
import { CaretDoubleRightIcon as CaretDoubleRight } from '@phosphor-icons/react/dist/ssr/CaretDoubleRight'
import { CaretDownIcon as CaretDown } from '@phosphor-icons/react/dist/ssr/CaretDown'
import { CaretLeftIcon as CaretLeft } from '@phosphor-icons/react/dist/ssr/CaretLeft'
import { CaretRightIcon as CaretRight } from '@phosphor-icons/react/dist/ssr/CaretRight'
import { CaretUpIcon as CaretUp } from '@phosphor-icons/react/dist/ssr/CaretUp'
import { ChartLineUpIcon as ChartLineUp } from '@phosphor-icons/react/dist/ssr/ChartLineUp'
import { ChatTextIcon as ChatText } from '@phosphor-icons/react/dist/ssr/ChatText'
import { CheckIcon as Check } from '@phosphor-icons/react/dist/ssr/Check'
import { ClipboardTextIcon as ClipboardText } from '@phosphor-icons/react/dist/ssr/ClipboardText'
import { CopyIcon as Copy } from '@phosphor-icons/react/dist/ssr/Copy'
import { DiamondIcon as Diamond } from '@phosphor-icons/react/dist/ssr/Diamond'
import { DiscordLogoIcon as DiscordLogo } from '@phosphor-icons/react/dist/ssr/DiscordLogo'
import { DotsSixVerticalIcon as DotsSixVertical } from '@phosphor-icons/react/dist/ssr/DotsSixVertical'
import { DotsThreeIcon as DotsThree } from '@phosphor-icons/react/dist/ssr/DotsThree'
import { EnvelopeIcon as Envelope } from '@phosphor-icons/react/dist/ssr/Envelope'
import { EyeIcon as Eye } from '@phosphor-icons/react/dist/ssr/Eye'
import { EyeSlashIcon as EyeSlash } from '@phosphor-icons/react/dist/ssr/EyeSlash'
import { FileTextIcon as FileText } from '@phosphor-icons/react/dist/ssr/FileText'
import { FlameIcon as Flame } from '@phosphor-icons/react/dist/ssr/Flame'
import { FunnelIcon as Funnel } from '@phosphor-icons/react/dist/ssr/Funnel'
import { HeartIcon as Heart } from '@phosphor-icons/react/dist/ssr/Heart'
import { HouseIcon as House } from '@phosphor-icons/react/dist/ssr/House'
import { InfoIcon as Info } from '@phosphor-icons/react/dist/ssr/Info'
import { ListIcon as List } from '@phosphor-icons/react/dist/ssr/List'
import { MagicWandIcon as MagicWand } from '@phosphor-icons/react/dist/ssr/MagicWand'
import { MagnifyingGlassIcon as MagnifyingGlass } from '@phosphor-icons/react/dist/ssr/MagnifyingGlass'
import { MinusIcon as Minus } from '@phosphor-icons/react/dist/ssr/Minus'
import { MonitorIcon as Monitor } from '@phosphor-icons/react/dist/ssr/Monitor'
import { MoonIcon as Moon } from '@phosphor-icons/react/dist/ssr/Moon'
import { PlusIcon as Plus } from '@phosphor-icons/react/dist/ssr/Plus'
import { PushPinIcon as PushPin } from '@phosphor-icons/react/dist/ssr/PushPin'
import { QuestionIcon as Question } from '@phosphor-icons/react/dist/ssr/Question'
import { ScanIcon as Scan } from '@phosphor-icons/react/dist/ssr/Scan'
import { SlidersHorizontalIcon as SlidersHorizontal } from '@phosphor-icons/react/dist/ssr/SlidersHorizontal'
import { SpinnerGapIcon as SpinnerGap } from '@phosphor-icons/react/dist/ssr/SpinnerGap'
import { StarIcon as Star } from '@phosphor-icons/react/dist/ssr/Star'
import { SunIcon as Sun } from '@phosphor-icons/react/dist/ssr/Sun'
import { SwordIcon as Sword } from '@phosphor-icons/react/dist/ssr/Sword'
import { TrashIcon as Trash } from '@phosphor-icons/react/dist/ssr/Trash'
import { TriangleIcon as Triangle } from '@phosphor-icons/react/dist/ssr/Triangle'
import { UsersIcon as Users } from '@phosphor-icons/react/dist/ssr/Users'
import { WarningIcon as Warning } from '@phosphor-icons/react/dist/ssr/Warning'
import { WarningCircleIcon as WarningCircle } from '@phosphor-icons/react/dist/ssr/WarningCircle'
import { XIcon as X } from '@phosphor-icons/react/dist/ssr/X'
import type { SVGProps } from 'react'

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'>
export type FillableIconProps = IconProps & { filled?: boolean }

function icon(Glyph: Icon, weight: 'regular' | 'fill' = 'regular') {
  return function Icon(props: IconProps): React.JSX.Element {
    return <Glyph aria-hidden="true" focusable="false" weight={weight} {...props} />
  }
}

function fillableIcon(Glyph: Icon) {
  return function FillableIcon({ filled, ...props }: FillableIconProps): React.JSX.Element {
    return (
      <Glyph aria-hidden="true" focusable="false" weight={filled ? 'fill' : 'regular'} {...props} />
    )
  }
}

export const AdventureIcon = icon(Users)
export const ArrowLineDownIcon = icon(ArrowLineDown)
export const ArrowLineUpIcon = icon(ArrowLineUp)
export const ArrowRightIcon = icon(ArrowRight)
export const ArrowUpRightIcon = icon(ArrowUpRight)
export const BlogIcon = icon(FileText)
export const CaretDoubleLeftIcon = icon(CaretDoubleLeft)
export const CaretDoubleRightIcon = icon(CaretDoubleRight)
export const ChatTextIcon = icon(ChatText)
export const CheckIcon = icon(Check)
export const ChevronDownIcon = icon(CaretDown)
export const ChevronLeftIcon = icon(CaretLeft)
export const ChevronRightIcon = icon(CaretRight)
export const ChevronUpIcon = icon(CaretUp)
export const CloseIcon = icon(X)
export const CopyIcon = icon(Copy)
export const DiscordLogoIcon = icon(DiscordLogo, 'fill')
export const DotsSixVerticalIcon = icon(DotsSixVertical)
export const DotsThreeIcon = icon(DotsThree)
export const EnchantIcon = icon(MagicWand)
export const EnchantStatusIcon = icon(ClipboardText)
export const EnvelopeIcon = icon(Envelope)
export const EpicSoulIcon = icon(Flame)
export const ExternalLinkIcon = icon(ArrowSquareOut)
export const EyeIcon = icon(Eye)
export const EyeSlashIcon = icon(EyeSlash)
export const FameIcon = icon(ChartLineUp)
export const FilterIcon = icon(Funnel)
export const HeartIcon = fillableIcon(Heart)
export const HomeIcon = icon(House)
export const InfoIcon = icon(Info)
export const ListIcon = icon(List)
export const MinusIcon = icon(Minus)
export const MonitorIcon = icon(Monitor)
export const MoonIcon = icon(Moon)
export const PinIcon = fillableIcon(PushPin)
export const PlusIcon = icon(Plus)
export const QuestionIcon = icon(Question)
export const RefreshIcon = icon(ArrowsClockwise)
export const SearchIcon = icon(MagnifyingGlass)
export const SimulatorIcon = icon(Sword)
export const SlidersIcon = icon(SlidersHorizontal)
export const SoulPriceIcon = icon(Diamond)
export const SpinnerIcon = icon(SpinnerGap)
export const StarIcon = fillableIcon(Star)
export const SunIcon = icon(Sun)
export const TrashIcon = icon(Trash)
export const TriangleIcon = icon(Triangle, 'fill')
export const ViewfinderIcon = icon(Scan)
export const WarningIcon = icon(Warning)
export const WarningCircleIcon = icon(WarningCircle, 'fill')
