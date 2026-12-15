import type { AuctionOrbInput } from '@dfragon/database'
import { OpsFailure } from '#domain/failure.js'
import type { LabItemRepository } from '#application/lab-items/repository.js'
import type { AuctionOrbRepository } from './repository.js'

export class AuctionOrbService {
  constructor(
    private readonly orbs: AuctionOrbRepository,
    private readonly lab: LabItemRepository
  ) {}

  read() {
    return this.orbs.read()
  }

  async save(id: number | null, input: AuctionOrbInput) {
    const groups = await this.lab.readGroups()
    const matches = groups.some(
      ({ category, role, items }) =>
        category === input.slot &&
        role === input.role &&
        items.some(({ itemName }) => itemName === input.cardName)
    )

    if (!matches || !input.cardName.endsWith(' 카드')) {
      throw new OpsFailure('request')
    }

    const saved = await this.orbs.save(id, input)

    if (saved === null) {
      throw new OpsFailure('auctionOrbConflict')
    }

    return saved
  }
}
