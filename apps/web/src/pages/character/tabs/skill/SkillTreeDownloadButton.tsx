import { Button } from '@dfragon/ui'
import { useRef, useState } from 'react'
import {
  type EnhancementRow,
  type EvolutionRow,
  type SkillMarks,
  skillMarkOf,
  type SkillUpgradeBoard,
  type SkillWindow
} from '#entities/catalog'
import { ENHANCEMENT_LABELS } from '#widgets/skill-window'
import { downloadSkillWindow } from './download-skill-window'

function pickedUpgrades(
  rows: readonly (EvolutionRow | EnhancementRow)[],
  marks: SkillMarks,
  kind: keyof SkillMarks
) {
  return rows.flatMap(({ name, icon, picked, branches }) => {
    if (picked === null) {
      return []
    }

    const options = branches.map((branch) => {
      const { type } = branch
      const label =
        'name' in branch && typeof branch.name === 'string' ? branch.name : ENHANCEMENT_LABELS[type]
      const mark = skillMarkOf(marks, kind, type)
      const selected = type === picked

      return { type, label, mark, selected }
    })

    return [{ name, icon, options }]
  })
}

export function SkillTreeDownloadButton({
  skillWindow,
  board
}: {
  skillWindow: SkillWindow
  board: SkillUpgradeBoard | null
}): React.JSX.Element {
  const pending = useRef(false)
  const [status, setStatus] = useState<'idle' | 'downloading' | 'failed'>('idle')

  async function download(): Promise<void> {
    if (pending.current) {
      return
    }
    pending.current = true
    setStatus('downloading')
    try {
      const evolution =
        board !== null ? pickedUpgrades(board.evolutions, board.marks, 'evolution') : []
      const enhancement =
        board !== null ? pickedUpgrades(board.enhancements, board.marks, 'enhancement') : []
      await downloadSkillWindow(skillWindow, { evolution, enhancement })
      setStatus('idle')
    } catch {
      setStatus('failed')
    } finally {
      pending.current = false
    }
  }

  const downloading = status === 'downloading'

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        loading={downloading}
        disabled={downloading}
        onClick={download}
      >
        PNG 다운로드
      </Button>
      {status === 'failed' && (
        <span role="status" className="text-xs text-fg-danger">
          스킬 트리 이미지를 저장하지 못했습니다.
        </span>
      )}
    </div>
  )
}
