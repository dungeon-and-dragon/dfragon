import { Dialog } from '@base-ui/react/dialog'
import { formatNumber } from '@dfragon/lib/number-format'
import { Button, ChevronLeftIcon, ChevronRightIcon, CloseIcon, IconButton } from '@dfragon/ui'
import type { ReactNode } from 'react'
import { ItemName } from '#entities/character'
import type { DungeonLifeCatalog } from './catalog'
import {
  COSTUMES_TAB,
  type Entries,
  type Entry,
  formatLimit,
  formatSeal,
  type Offer,
  type SaleItem
} from './entries'
import { ItemLabel } from './ItemLabel'

type DetailProps = {
  catalog: DungeonLifeCatalog
  entries: Entries
  openEntry: (entry: Entry) => void
  openCrops: () => void
}
type RecipeEntry = Extract<Entry, { kind: 'recipe' }>
type MaterialEntry = Extract<Entry, { kind: 'material' }>
type ShopEntry = Extract<Entry, { kind: 'offer' }>
type Gallery = { index: number; count: number; previous: () => void; next: () => void }
const TITLE_CLASS = 'm-0 text-sm font-semibold'

function DetailLink({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      className="focus-ring-inset link inline-flex min-h-control-xs cursor-pointer items-center gap-1 text-left text-signal"
      onClick={onClick}
    >
      {children}
      <ChevronRightIcon className="size-icon-sm shrink-0" />
    </button>
  )
}

function MetaRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="min-w-0 text-right text-sm">{children}</dd>
    </div>
  )
}

export function SalePrice({
  item,
  entries,
  catalog
}: {
  item: SaleItem
  entries: Entries
  catalog: DungeonLifeCatalog
}) {
  const [amount, currency] = item.price

  if (amount === undefined || currency === undefined) {
    return '—'
  }

  if (currency === '씰') {
    return <span className="num whitespace-nowrap">{formatSeal(amount)}</span>
  }

  const material = entries.materialByName.get(currency)

  return (
    <span className="inline-flex min-w-0 flex-wrap items-center justify-end gap-1">
      {material ? <ItemLabel item={material.item} pics={catalog.pics} compact /> : currency}
      <span className="num whitespace-nowrap">× {formatNumber(amount)}</span>
    </span>
  )
}

function SaleDetails({
  offer,
  shopEntry,
  details
}: {
  offer: Offer
  shopEntry: ShopEntry
  details: DetailProps
}) {
  const { item, seller } = offer

  function openShopEntry() {
    details.openEntry(shopEntry)
  }

  return (
    <dl className="grid gap-2">
      {'level' in item && typeof item.level === 'number' && item.level > 0 && (
        <MetaRow label="제작소">
          <b>Lv. {formatNumber(item.level)} 이상</b>
        </MetaRow>
      )}
      <MetaRow label="판매 NPC">
        <DetailLink onClick={openShopEntry}>{seller}</DetailLink>
      </MetaRow>
      <MetaRow label="구매 가격">
        <SalePrice item={item} {...details} />
      </MetaRow>
      <MetaRow label="구매 제한">{formatLimit(item.limit)}</MetaRow>
    </dl>
  )
}

function Effects({ effect }: { effect: NonNullable<RecipeEntry['item']['effect']> }) {
  return (
    <section className="grid gap-2">
      <h3 className={TITLE_CLASS}>사용 효과</h3>
      <div className="rounded-panel bg-canvas px-3 py-2">
        {effect.values.length > 0 && (
          <dl>
            {effect.values.map(([name, value, duration]) => (
              <div
                key={`${name}-${value}-${duration}`}
                className="flex min-h-control-sm items-center gap-2 border-line not-last:border-b"
              >
                <dt className="grow text-sm">{name}</dt>
                <dd className="font-semibold text-signal">{formatNumber(value)}</dd>
                {duration && <dd className="text-xs text-fg-muted">{duration}</dd>}
              </div>
            ))}
          </dl>
        )}
        {effect.text && <p className="m-0 py-1 text-sm whitespace-pre-line">{effect.text}</p>}
        {effect.note && <p className="m-0 text-xs text-fg-muted">{effect.note}</p>}
      </div>
      {effect.cooldown && (
        <dl>
          <MetaRow label="쿨타임">
            {effect.shared ? `${effect.shared}과 공유, ` : ''}
            {effect.cooldown}
          </MetaRow>
        </dl>
      )}
    </section>
  )
}

function CostumeGallery({
  src,
  name,
  rarity,
  gallery
}: {
  src: string | undefined
  name: string
  rarity: RecipeEntry['item']['rarity']
  gallery: Gallery
}) {
  const alt = `${name} 착용 모습`
  const canNavigate = gallery.count > 1

  return (
    <Dialog.Root>
      <div className="relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-panel bg-canvas px-2">
        <IconButton
          size="sm"
          aria-label="이전 옷"
          icon={<ChevronLeftIcon />}
          disabled={!canNavigate}
          onClick={gallery.previous}
        />
        {src ? (
          <Dialog.Trigger
            render={
              <button
                type="button"
                className="focus-ring-inset grid min-h-[11rem] w-full cursor-zoom-in place-items-center"
                aria-label="착용 모습 확대"
              />
            }
          >
            <img
              className="h-[11rem] max-w-full object-contain [image-rendering:pixelated]"
              src={src}
              alt={alt}
            />
          </Dialog.Trigger>
        ) : (
          <div className="min-h-[11rem]" />
        )}
        <IconButton
          size="sm"
          aria-label="다음 옷"
          icon={<ChevronRightIcon />}
          disabled={!canNavigate}
          onClick={gallery.next}
        />
        <span className="num pointer-events-none absolute right-2 bottom-2 text-xs text-fg-muted">
          {formatNumber(gallery.index + 1)} / {formatNumber(gallery.count)}
        </span>
      </div>
      <Dialog.Portal>
        {/* 모바일에서는 시트 안에 중첩되어도 확대 창 전용 배경을 표시한다. */}
        <Dialog.Backdrop forceRender className="dialog-backdrop" />
        <Dialog.Popup className="dialog-panel flex max-h-[90dvh] w-[min(100%,32rem)] flex-col border border-line-strong focus:outline-none">
          <div className="section-title">
            <Dialog.Title className="m-0">
              <ItemName name={name} rarity={rarity} />
            </Dialog.Title>
            <span className="section-title-actions">
              <Dialog.Close
                render={<IconButton size="sm" aria-label="확대 닫기" icon={<CloseIcon />} />}
              />
            </span>
          </div>
          <div className="grid min-h-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-2 py-3">
            <IconButton
              size="sm"
              aria-label="이전 옷"
              icon={<ChevronLeftIcon />}
              disabled={!canNavigate}
              onClick={gallery.previous}
            />
            {src ? (
              <img
                className="mx-auto h-[60dvh] max-w-full object-contain [image-rendering:pixelated]"
                src={src}
                alt={alt}
              />
            ) : (
              <div className="h-[60dvh]" />
            )}
            <IconButton
              size="sm"
              aria-label="다음 옷"
              icon={<ChevronRightIcon />}
              disabled={!canNavigate}
              onClick={gallery.next}
            />
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function RecipeDetails({
  entry,
  details,
  gallery
}: {
  entry: RecipeEntry
  details: DetailProps
  gallery: Gallery
}) {
  const recipe = entry.item
  const { catalog, entries, openEntry } = details
  const shopEntry = entries.offersByTarget.get(entry)?.[0]
  const costume = recipe.anim !== undefined ? catalog.costumes[recipe.anim] : undefined

  return (
    <>
      {entry.tab === COSTUMES_TAB && (
        <CostumeGallery src={costume} name={recipe.name} rarity={recipe.rarity} gallery={gallery} />
      )}
      {recipe.effect && <Effects effect={recipe.effect} />}
      <section className="grid min-w-0 gap-2">
        <h3 className={TITLE_CLASS}>제작 재료</h3>
        <ul className="m-0 list-none p-0">
          {Object.entries(recipe.parts).map(([name, count]) => {
            const material = entries.materialByName.get(name)

            function openMaterial() {
              if (material) {
                openEntry(material)
              }
            }

            return (
              <li key={name}>
                {material && (
                  <button
                    type="button"
                    className="focus-ring-inset flex min-h-row w-full cursor-pointer items-center justify-between gap-2 border-b border-line px-1 py-2 text-sm transition-colors hover:bg-inset"
                    onClick={openMaterial}
                  >
                    <ItemLabel item={material.item} pics={catalog.pics} />
                    <span className="num ml-auto shrink-0 whitespace-nowrap">
                      × {formatNumber(count)}
                    </span>
                    <ChevronRightIcon className="size-icon-sm shrink-0 text-fg-muted" />
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      </section>
      {shopEntry && (
        <section className="grid min-w-0 gap-2">
          <h3 className={TITLE_CLASS}>
            <ItemName name={recipe.book.name} rarity={recipe.book.rarity} />
          </h3>
          <SaleDetails offer={shopEntry.offer} shopEntry={shopEntry} details={details} />
        </section>
      )}
    </>
  )
}

function MaterialDetails({ entry, details }: { entry: MaterialEntry; details: DetailProps }) {
  const { item } = entry
  const { catalog, entries, openEntry, openCrops } = details
  const offers = entries.offersByTarget.get(entry) ?? []
  const recipe = entries.recipeByName.get(item.name)
  const related = entries.usedBy.get(item.name) ?? []
  const crop = entries.cropsByName.get(item.name)
  const harvest =
    crop && crop.name !== item.name ? entries.materialByName.get(crop.name) : undefined

  const unlinked = item.src.filter(
    (source) =>
      !offers.some(
        ({ offer }) =>
          source === `${offer.seller} 상점` || source === offer.seller || source === offer.item.name
      )
  )

  function openRecipe() {
    if (recipe) {
      openEntry(recipe)
    }
  }

  function openHarvest() {
    if (harvest) {
      openEntry(harvest)
    }
  }

  return (
    <>
      {item.desc && <p className="m-0 text-sm whitespace-pre-line text-fg-muted">{item.desc}</p>}
      <section className="grid gap-2 border-t border-line pt-3">
        <h3 className={TITLE_CLASS}>획득처</h3>
        <ul className="m-0 grid list-none gap-2 p-0 text-sm">
          {unlinked.map((source) => (
            <li key={source}>{source}</li>
          ))}
          {offers.map((shopEntry) => {
            const packOffer = shopEntry.item.name !== item.name

            function openShopEntry() {
              openEntry(shopEntry)
            }

            return (
              <li
                key={`${shopEntry.offer.seller}-${shopEntry.item.name}`}
                className="flex flex-wrap items-center justify-between gap-1"
              >
                <DetailLink onClick={openShopEntry}>
                  {packOffer ? (
                    <ItemLabel item={shopEntry.item} pics={catalog.pics} compact />
                  ) : (
                    `${shopEntry.offer.seller}${shopEntry.offer.seller === '비밀상점' ? '' : ' 상점'}`
                  )}
                </DetailLink>
                <span className="flex flex-wrap items-center gap-1">
                  {packOffer && crop && <span>{formatNumber(crop.count)}개입</span>}
                  <SalePrice item={shopEntry.item} {...details} />
                </span>
              </li>
            )
          })}
          {offers.length === 0 && unlinked.length === 0 && <li className="text-fg-muted">—</li>}
        </ul>
        {crop && (
          <Button size="sm" onClick={openCrops}>
            작물 효율 보기 <ChevronRightIcon />
          </Button>
        )}
        {recipe && (
          <Button size="sm" onClick={openRecipe}>
            제작법 보기 <ChevronRightIcon />
          </Button>
        )}
      </section>
      {harvest && (
        <section className="grid gap-2 border-t border-line pt-3">
          <h3 className={TITLE_CLASS}>수확 작물</h3>
          <DetailLink onClick={openHarvest}>
            <ItemLabel item={harvest.item} pics={catalog.pics} compact />
          </DetailLink>
        </section>
      )}
      <section className="grid gap-2 border-t border-line pt-3">
        <h3 className={TITLE_CLASS}>
          제작에 사용{' '}
          {related.length > 0 && (
            <span className="section-title-count">{formatNumber(related.length)}개</span>
          )}
        </h3>
        {related.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {related.map((target) => {
              function openUsage() {
                openEntry(target)
              }

              return (
                <button
                  type="button"
                  key={target.item.name}
                  className="focus-ring-inset flex min-h-control-sm cursor-pointer items-center rounded-control border border-line bg-canvas px-2 text-xs transition-colors hover:bg-inset"
                  onClick={openUsage}
                >
                  <ItemLabel item={target.item} pics={catalog.pics} compact />
                </button>
              )
            })}
          </div>
        ) : (
          <p className="m-0 text-xs text-fg-muted">연결된 제작법 없음</p>
        )}
      </section>
    </>
  )
}

function ShopDetails({ entry, details }: { entry: ShopEntry; details: DetailProps }) {
  function openTarget() {
    details.openEntry(entry.offer.target)
  }

  return (
    <>
      <SaleDetails offer={entry.offer} shopEntry={entry} details={details} />
      {entry.item.desc && (
        <p className="m-0 border-t border-line pt-3 text-sm whitespace-pre-line text-fg-muted">
          {entry.item.desc}
        </p>
      )}
      <Button size="sm" variant="primary" onClick={openTarget}>
        {entry.offer.target.kind === 'recipe' ? '제작법 보기' : '도감에서 보기'}{' '}
        <ChevronRightIcon />
      </Button>
    </>
  )
}

export function EntryDetails({
  entry,
  details,
  gallery
}: {
  entry: Entry
  details: DetailProps
  gallery: Gallery
}) {
  return (
    <div className="grid min-w-0 gap-4 p-4">
      <h2 className="m-0 text-base">
        <ItemLabel item={entry.item} pics={details.catalog.pics} />
      </h2>
      {entry.kind === 'recipe' && (
        <RecipeDetails entry={entry} details={details} gallery={gallery} />
      )}
      {entry.kind === 'material' && <MaterialDetails entry={entry} details={details} />}
      {entry.kind === 'offer' && <ShopDetails entry={entry} details={details} />}
    </div>
  )
}
