import type { DatabaseClient } from './client.js'
import { Prisma } from './generated/prisma/client.js'

export type AuctionOrbSource = {
  content: string
  kind: string
  stage: string
  startsOn: string | null
  endsOn: string | null
}

export type AuctionOrbInput = {
  name: string
  itemId: string | null
  cardName: string
  slot: string
  role: string
  icon?: string
  sources: AuctionOrbSource[]
}

export type AuctionOrb = Omit<AuctionOrbInput, 'icon'> & { id: number; icon: string | null }

export async function readAuctionOrbs(client: DatabaseClient): Promise<AuctionOrb[]> {
  return client.auctionOrb.findMany({
    orderBy: { id: 'asc' },
    include: {
      sources: {
        orderBy: { position: 'asc' },
        select: { content: true, kind: true, stage: true, startsOn: true, endsOn: true }
      }
    }
  })
}

export async function saveAuctionOrb(
  client: DatabaseClient,
  id: number | null,
  { sources, ...orb }: AuctionOrbInput
): Promise<number | null> {
  const create = sources.map((source, position) => ({ ...source, position }))

  try {
    if (id === null) {
      const added = await client.auctionOrb.create({ data: { ...orb, sources: { create } } })

      return added.id
    }

    await client.auctionOrb.update({
      where: { id },
      data: { ...orb, sources: { deleteMany: {}, create } }
    })

    return id
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      ['P2002', 'P2025'].includes(error.code)
    ) {
      return null
    }

    throw error
  }
}
