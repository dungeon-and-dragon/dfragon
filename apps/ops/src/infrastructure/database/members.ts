import { type AccountMemberList, type DatabaseClient, readAccountMembers } from '@dfragon/database'
import type { MemberRepository } from '#application/members/repository.js'

export class DatabaseMemberRepository implements MemberRepository {
  constructor(private readonly client: DatabaseClient) {}

  read(page: number, pageSize: number): Promise<AccountMemberList> {
    return readAccountMembers(this.client, page, pageSize)
  }
}
