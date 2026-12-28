import type { AccountMemberList } from '@dfragon/database'
import type { MemberRepository } from './repository.js'

const PAGE_SIZE = 50

export class MemberService {
  constructor(private readonly repository: MemberRepository) {}

  read(page: number): Promise<AccountMemberList> {
    return this.repository.read(page, PAGE_SIZE)
  }
}
