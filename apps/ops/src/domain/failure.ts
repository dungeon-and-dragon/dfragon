export type OpsFailureKind =
  | 'auctionOrbConflict'
  | 'sitePostNotFound'
  | 'sitePostConflict'
  | 'sitePostDuplicate'
  | 'statsSettingConflict'
  | 'request'
  | 'mediaType'
  | 'jobNotFound'
  | 'jobAlreadyRunning'
  | 'jobNotScheduled'
  | 'contentClearNotFound'
  | 'labCurrencyNotFound'
  | 'labCurrencyDuplicate'
  | 'labItemIconNotFound'
  | 'labCandidateNotFound'
  | 'labCandidateSnapshotNotFound'
  | 'labCandidateIconNotFound'
  | 'labCandidateInLabItems'
  | 'internal'

export class OpsFailure extends Error {
  readonly kind: OpsFailureKind

  constructor(kind: OpsFailureKind) {
    super(kind)
    this.name = 'OpsFailure'
    this.kind = kind
  }
}
