import type { AccountMemberList } from '@dfragon/database'

export interface MemberRepository {
  read(page: number, pageSize: number): Promise<AccountMemberList>
}
