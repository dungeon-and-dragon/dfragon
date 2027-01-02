import { SimulatorCatalogPanel } from '#ops-components/SimulatorCatalogPanel'
import './ops-layout.css'
import { SitePostsPanel } from '#ops-components/SitePostsPanel'
import { AuctionOrbPanel } from '#ops-components/AuctionOrbPanel'
import { Tabs } from '@dfragon/ui'
import { useQueryClient } from '@tanstack/react-query'
import { CollectionPanel } from '#ops-components/CollectionPanel'
import { ContentClearSettingPanel } from '#ops-components/ContentClearSettingPanel'
import { JobTable } from '#ops-components/JobTable'
import { LabCandidateExclusionPanel } from '#ops-components/LabCandidateExclusionPanel'
import { LabCandidatePanel } from '#ops-components/LabCandidatePanel'
import { LabCurrencyPanel } from '#ops-components/LabCurrencyPanel'
import { LabItemDetailPanel } from '#ops-components/LabItemDetailPanel'
import { LabItemPanel } from '#ops-components/LabItemPanel'
import { MembersPanel } from '#ops-components/MembersPanel'
import { OpsSidebar } from '#ops-components/OpsNavigation'
import { OpsHeader } from '#ops-components/OpsHeader'
import { panelClasses } from '#ops-components/panel-classes'
import { PatchSkillPanel } from '#ops-components/PatchSkillPanel'
import { ProfessionRecipesPanel } from '#ops-components/ProfessionRecipesPanel'
import { QueuePanel } from '#ops-components/QueuePanel'
import { RunHistory } from '#ops-components/RunHistory'
import { SearchFiltersPanel } from '#ops-components/SearchFiltersPanel'
import { StatsSettingsPanel } from '#ops-components/StatsSettingsPanel'
import { useJobs } from './ops-queries'
import type { OpsPageId } from './pages'

// 탭 줄은 구획 하나로 두고, 패널 안의 구획이 각자 가로 선을 긋도록 Root와 Panel은 구획 class를 두지 않는다.
const TAB_LIST = 'px-1 shadow-none'
const TAB_PANEL = 'flex flex-col focus-ring-inset'

function JobsSection(): React.JSX.Element | null {
  const jobs = useJobs()
  if (jobs.data === undefined) {
    if (!jobs.isError) {
      return null
    }

    return (
      <section aria-label="job" className={panelClasses.box}>
        <h2 className="section-title">Job</h2>
        <p role="alert" className="state state-error">
          job 목록을 읽지 못했습니다.
        </p>
      </section>
    )
  }
  const { jobs: list } = jobs.data
  const now = new Date(jobs.dataUpdatedAt)

  return (
    <>
      <JobTable jobs={list} now={now} />
      <RunHistory jobs={list} now={now} />
    </>
  )
}

function OperationsContent(): React.JSX.Element {
  return (
    <>
      <CollectionPanel />
      <Tabs.Root defaultValue="jobs" className="flex flex-col">
        {/* 탭 줄은 넘치면 스스로 스크롤해 그 안에 그린 구획 선이 잘리므로, 구획은 탭 줄을 감싼 상자가 맡는다.
          구획 선과 겹쳐 2px가 되지 않게 탭 줄 자신의 아래 선은 지운다. */}
        <div className="section shrink-0 py-0">
          <Tabs.List aria-label="운영" render={<div className={TAB_LIST} />}>
            <Tabs.Tab value="jobs">Job</Tabs.Tab>
            <Tabs.Tab value="queues">타임라인 queue</Tabs.Tab>
            <Tabs.Tab value="content-clears">클리어 집계</Tabs.Tab>
            <Tabs.Tab value="lab-items">실험실 아이템</Tabs.Tab>
          </Tabs.List>
        </div>
        <Tabs.Panel value="jobs" className={TAB_PANEL}>
          <JobsSection />
        </Tabs.Panel>
        <Tabs.Panel value="queues" className={TAB_PANEL}>
          <QueuePanel />
        </Tabs.Panel>
        <Tabs.Panel value="content-clears" className={TAB_PANEL}>
          <ContentClearSettingPanel />
        </Tabs.Panel>
        <Tabs.Panel value="lab-items" className={TAB_PANEL}>
          <LabCurrencyPanel />
          <LabItemPanel />
          <LabItemDetailPanel />
        </Tabs.Panel>
      </Tabs.Root>
    </>
  )
}

function LabCandidatesContent(): React.JSX.Element {
  return (
    <>
      <LabCandidatePanel />
      <LabCandidateExclusionPanel />
    </>
  )
}

function PageContent({ page }: { page: OpsPageId }): React.JSX.Element {
  switch (page) {
    case 'lab-candidates':
      return <LabCandidatesContent />
    case 'simulator-catalog':
      return <SimulatorCatalogPanel />
    case 'auction-orbs':
      return <AuctionOrbPanel />
    case 'patch-skills':
      return <PatchSkillPanel />
    case 'professions':
      return <ProfessionRecipesPanel />
    case 'site-posts':
      return <SitePostsPanel />
    case 'search-filters':
      return <SearchFiltersPanel />
    case 'stats-settings':
      return <StatsSettingsPanel />
    case 'members':
      return <MembersPanel />
    case 'ops':
      return <OperationsContent />
  }
}

export function OpsScreen({ page }: { page: OpsPageId }): React.JSX.Element {
  const queryClient = useQueryClient()
  const jobs = useJobs()
  const readAt = jobs.data !== undefined ? new Date(jobs.dataUpdatedAt) : undefined

  function handleRefresh(): Promise<void> {
    return queryClient.invalidateQueries()
  }

  return (
    <div className="ops-layout bg-canvas font-sans text-sm text-fg">
      <OpsSidebar page={page} />
      <div className="ops-content">
        <OpsHeader
          page={page}
          workerSeenAt={jobs.data?.workerSeenAt}
          readAt={readAt}
          onRefresh={handleRefresh}
        />
        <main className="page page-wide screen ops-main">
          <PageContent page={page} />
        </main>
      </div>
    </div>
  )
}
