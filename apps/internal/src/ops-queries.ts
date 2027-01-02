import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult
} from '@tanstack/react-query'
import { createContext, use } from 'react'
import type {
  ContentClearSettingChange,
  LabCandidateQuery,
  LabCurrencyDraft,
  LabItemDetailDraft,
  OpsClient,
  PatchSkillLevelCapChange,
  PatchSkillQuery,
  PatchSkillVisibilityChange
} from '#ops-api/ops-client'
import type { LabItemGroup, SearchFilterChoices } from '#ops-api/ops-schemas'

export const REFRESH_INTERVAL_MS = 1_000

const JOBS_KEY = ['jobs'] as const
const MEMBERS_KEY = ['members'] as const
const QUEUES_KEY = ['queues'] as const
const COLLECTION_KEY = ['collection'] as const
const STATS_SETTING_KEY = ['stats-settings'] as const
const CONTENT_CLEAR_SETTINGS_KEY = ['content-clear-settings'] as const
const LAB_ITEMS_KEY = ['lab-items'] as const
const LAB_CURRENCIES_KEY = ['lab-currencies'] as const
const LAB_ITEM_DETAILS_KEY = ['lab-item-details'] as const
const LAB_CANDIDATES_KEY = ['lab-candidates'] as const
const LAB_CANDIDATE_EXCLUSIONS_KEY = [...LAB_CANDIDATES_KEY, 'exclusions'] as const
const PROFESSION_RECIPES_KEY = ['profession-recipes'] as const
const SEARCH_FILTERS_KEY = ['search-filters'] as const
const PATCH_SKILLS_KEY = ['patch-skills'] as const
const SKILL_WINDOW_KEY = ['skill-window'] as const

export const OpsClientContext = createContext<OpsClient | null>(null)

function useOpsClient(): OpsClient {
  const client = use(OpsClientContext)
  if (client === null) {
    throw new Error('OpsClientContext가 없습니다.')
  }

  return client
}

export function useJobs() {
  const client = useOpsClient()

  return useQuery({
    queryKey: JOBS_KEY,
    queryFn: client.readJobs,
    refetchInterval: REFRESH_INTERVAL_MS
  })
}

export function useMembers(page: number) {
  const client = useOpsClient()

  return useQuery({
    queryKey: [...MEMBERS_KEY, page],
    queryFn: () => client.readMembers(page)
  })
}

export function useRunHistory() {
  const client = useOpsClient()

  return useInfiniteQuery({
    queryKey: [...JOBS_KEY, 'runs'],
    queryFn: ({ pageParam }) => client.readRuns(pageParam),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (page) => page.nextBefore,
    refetchInterval: REFRESH_INTERVAL_MS
  })
}

export function useQueues() {
  const client = useOpsClient()

  return useQuery({
    queryKey: QUEUES_KEY,
    queryFn: client.readQueues,
    refetchInterval: REFRESH_INTERVAL_MS
  })
}

export function useCollection() {
  const client = useOpsClient()

  return useQuery({
    queryKey: COLLECTION_KEY,
    queryFn: client.readCollection,
    refetchInterval: REFRESH_INTERVAL_MS
  })
}

export function useStatsSetting() {
  const client = useOpsClient()
  const queryClient = useQueryClient()
  const setting = useQuery({ queryKey: STATS_SETTING_KEY, queryFn: client.readStatsSetting })
  const save = useMutation({
    mutationFn: client.updateStatsSetting,
    onSuccess: (saved) => {
      queryClient.setQueryData(STATS_SETTING_KEY, saved)

      return queryClient.invalidateQueries({ queryKey: STATS_SETTING_KEY })
    }
  })

  return { setting, save }
}

export function useContentClearSettings() {
  const client = useOpsClient()

  return useQuery({
    queryKey: CONTENT_CLEAR_SETTINGS_KEY,
    queryFn: client.readContentClearSettings,
    refetchInterval: REFRESH_INTERVAL_MS
  })
}

// 소유자가 체크를 바꾸는 동안 목록이 바뀌지 않게 주기적으로 다시 읽지 않는다.
export function useLabItems() {
  const client = useOpsClient()

  return useQuery({ queryKey: LAB_ITEMS_KEY, queryFn: client.readLabItems })
}

type RunRequest = { name: string; args: Record<string, unknown> }

export function useRequestRun(): UseMutationResult<void, Error, RunRequest> {
  const client = useOpsClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ name, args }: RunRequest) => client.requestRun(name, args),
    onSettled: () => queryClient.invalidateQueries({ queryKey: JOBS_KEY })
  })
}

type PauseChange = { name: string; paused: boolean }

export function useSetPaused(): UseMutationResult<void, Error, PauseChange> {
  const client = useOpsClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ name, paused }: PauseChange) => client.setPaused(name, paused),
    onSettled: () => queryClient.invalidateQueries({ queryKey: JOBS_KEY })
  })
}

export function useRequeue(): UseMutationResult<number, Error, string | undefined> {
  const client = useOpsClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (failure: string | undefined) => client.requeue(failure),
    onSettled: () => queryClient.invalidateQueries({ queryKey: COLLECTION_KEY })
  })
}

export function useChangeContentClearSetting(): UseMutationResult<
  void,
  Error,
  ContentClearSettingChange
> {
  const client = useOpsClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: client.changeContentClearSetting,
    onSettled: () => queryClient.invalidateQueries({ queryKey: CONTENT_CLEAR_SETTINGS_KEY })
  })
}

export function useReplaceLabItems(): UseMutationResult<void, Error, LabItemGroup> {
  const client = useOpsClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (group: LabItemGroup) => client.replaceLabItems(group),
    onSettled: () => queryClient.invalidateQueries({ queryKey: LAB_ITEMS_KEY })
  })
}

export function useLabCurrencies() {
  const client = useOpsClient()

  return useQuery({ queryKey: LAB_CURRENCIES_KEY, queryFn: client.readLabCurrencies })
}

export function useLabCurrencyIconUrl(): OpsClient['labCurrencyIconUrl'] {
  return useOpsClient().labCurrencyIconUrl
}

type LabCurrencyAddition = LabCurrencyDraft & { icon: string }

export function useAddLabCurrency(): UseMutationResult<void, Error, LabCurrencyAddition> {
  const client = useOpsClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ icon, ...currency }: LabCurrencyAddition) =>
      client.addLabCurrency(currency, icon),
    onSettled: () => queryClient.invalidateQueries({ queryKey: LAB_CURRENCIES_KEY })
  })
}

type LabCurrencyUpdate = LabCurrencyDraft & { id: number; icon: string | undefined }

export function useUpdateLabCurrency(): UseMutationResult<void, Error, LabCurrencyUpdate> {
  const client = useOpsClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, icon, ...currency }: LabCurrencyUpdate) =>
      client.updateLabCurrency(id, currency, icon),
    onSettled: () => queryClient.invalidateQueries({ queryKey: LAB_CURRENCIES_KEY })
  })
}

export function useLabItemDetails() {
  const client = useOpsClient()

  return useQuery({ queryKey: LAB_ITEM_DETAILS_KEY, queryFn: client.readLabItemDetails })
}

export function useLabItemIconUrl(): OpsClient['labItemIconUrl'] {
  return useOpsClient().labItemIconUrl
}

export function useSaveLabItemDetail(): UseMutationResult<void, Error, LabItemDetailDraft> {
  const client = useOpsClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (detail: LabItemDetailDraft) => client.saveLabItemDetail(detail),
    onSettled: () => queryClient.invalidateQueries({ queryKey: LAB_ITEM_DETAILS_KEY })
  })
}

export function useLabCandidates(query: LabCandidateQuery) {
  const client = useOpsClient()

  return useQuery({
    queryKey: [...LAB_CANDIDATES_KEY, query],
    queryFn: () => client.readLabCandidates(query)
  })
}

export function useLabCandidatePriceHistory(itemName: string) {
  const client = useOpsClient()

  return useQuery({
    queryKey: [...LAB_CANDIDATES_KEY, 'history', itemName],
    queryFn: () => client.readLabCandidatePriceHistory(itemName)
  })
}

export function useLabCandidateExclusions() {
  const client = useOpsClient()

  return useQuery({
    queryKey: LAB_CANDIDATE_EXCLUSIONS_KEY,
    queryFn: client.readLabCandidateExclusions
  })
}

export function useExcludeLabCandidate(): UseMutationResult<void, Error, string> {
  const client = useOpsClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (itemName: string) => client.excludeLabCandidate(itemName),
    onSettled: () => queryClient.invalidateQueries({ queryKey: LAB_CANDIDATES_KEY })
  })
}

export function useIncludeLabCandidate(): UseMutationResult<void, Error, string> {
  const client = useOpsClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (itemName: string) => client.includeLabCandidate(itemName),
    onSettled: () => queryClient.invalidateQueries({ queryKey: LAB_CANDIDATE_EXCLUSIONS_KEY })
  })
}

export function useLabCandidateIconUrl(): OpsClient['labCandidateIconUrl'] {
  return useOpsClient().labCandidateIconUrl
}

export function usePatchSkills(query: PatchSkillQuery) {
  const client = useOpsClient()

  return useQuery({
    queryKey: [...PATCH_SKILLS_KEY, query],
    queryFn: () => client.readPatchSkills(query)
  })
}

// 스킬 창 데이터는 바뀌면 직업 파일 이름이 바뀌므로, 직업마다 한 번 받은 뒤 페이지를 닫을 때까지 다시 받지 않는다.
// 받는 동안 표를 기다리게 하므로, 받지 못하면 다시 시도하지 않고 아이콘 없이 표를 보인다.
export function useSkillWindow(jobName: string) {
  const client = useOpsClient()

  return useQuery({
    queryKey: [...SKILL_WINDOW_KEY, jobName],
    queryFn: () => client.readSkillWindow(jobName),
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY
  })
}

export function useSetPatchSkillVisibility(): UseMutationResult<
  void,
  Error,
  PatchSkillVisibilityChange
> {
  const client = useOpsClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: client.setPatchSkillVisibility,
    onSettled: () => queryClient.invalidateQueries({ queryKey: PATCH_SKILLS_KEY })
  })
}

export function useSetPatchSkillLevelCap(): UseMutationResult<
  void,
  Error,
  PatchSkillLevelCapChange
> {
  const client = useOpsClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: client.setPatchSkillLevelCap,
    onSettled: () => queryClient.invalidateQueries({ queryKey: PATCH_SKILLS_KEY })
  })
}

const ORBS_KEY = ['auction-orbs'] as const
export function useAuctionOrbs() {
  const client = useOpsClient()

  return useQuery({ queryKey: ORBS_KEY, queryFn: client.readAuctionOrbs })
}

export function useSaveAuctionOrb() {
  const client = useOpsClient()
  const cache = useQueryClient()

  return useMutation({
    mutationFn: client.saveAuctionOrb,
    onSuccess: () => cache.invalidateQueries({ queryKey: ORBS_KEY })
  })
}

export function useProfessionsCatalog() {
  const client = useOpsClient()

  return useQuery({
    queryKey: ['professions-catalog'],
    queryFn: client.readProfessionsCatalog,
    staleTime: Infinity
  })
}

export function useProfessionRecipes() {
  const client = useOpsClient()

  return useQuery({ queryKey: PROFESSION_RECIPES_KEY, queryFn: client.readProfessionRecipes })
}

export function useSetProfessionRecipeVisibility() {
  const client = useOpsClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: client.setProfessionRecipeVisibility,
    onSettled: () => queryClient.invalidateQueries({ queryKey: PROFESSION_RECIPES_KEY })
  })
}

export function useSearchFilters() {
  const client = useOpsClient()

  return useQuery({ queryKey: SEARCH_FILTERS_KEY, queryFn: client.readSearchFilters })
}

export function useSetSearchFilterVisibility() {
  const client = useOpsClient()
  const cache = useQueryClient()

  return useMutation({
    mutationFn: client.setSearchFilterVisibility,
    onSuccess: async ({ kind, id, option, shown }) => {
      await cache.cancelQueries({ queryKey: SEARCH_FILTERS_KEY })
      cache.setQueryData<SearchFilterChoices>(SEARCH_FILTERS_KEY, (current) => {
        if (current === undefined) {
          return undefined
        }

        const choices = current.choices.map((choice) => {
          const matches = choice.kind === kind && choice.id === id && choice.option === option
          const updated = matches ? { ...choice, shown } : choice

          return updated
        })

        return { choices }
      })
    }
  })
}

const POSTS_KEY = ['site-posts'] as const

export function useSitePosts() {
  const client = useOpsClient()
  const cache = useQueryClient()
  const list = useQuery({ queryKey: POSTS_KEY, queryFn: client.readSitePosts })
  const refresh = () => cache.invalidateQueries({ queryKey: POSTS_KEY, exact: true })
  const visibility = useMutation({ mutationFn: client.setPostVisibility, onSettled: refresh })
  const save = useMutation({ mutationFn: client.savePost, onSettled: refresh })

  return { list, visibility, save }
}

export function useSitePost(id: number) {
  const client = useOpsClient()

  return useQuery({
    queryKey: [...POSTS_KEY, id],
    queryFn: () => client.readSitePost(id),
    gcTime: 0,
    refetchOnWindowFocus: false
  })
}

const SIMULATOR_CATALOG_KEY = ['simulator-catalog'] as const

export function useSimulatorCatalog() {
  const client = useOpsClient()

  return useQuery({ queryKey: SIMULATOR_CATALOG_KEY, queryFn: client.readSimulatorCatalog })
}

export function useSaveSimulatorCatalogItem() {
  const client = useOpsClient()
  const cache = useQueryClient()

  return useMutation({
    mutationFn: client.saveSimulatorCatalogItem,
    onSuccess: () => cache.invalidateQueries({ queryKey: SIMULATOR_CATALOG_KEY })
  })
}

export function useSeedSimulatorCatalog() {
  const client = useOpsClient()
  const cache = useQueryClient()

  return useMutation({
    mutationFn: client.seedSimulatorCatalog,
    onSuccess: () => cache.invalidateQueries({ queryKey: SIMULATOR_CATALOG_KEY })
  })
}
