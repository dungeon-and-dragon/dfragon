import { Button } from '@dfragon/ui'
import { type RefObject, useRef, useState } from 'react'
import { downloadSkillWindow } from './download-skill-window'

export function SkillTreeDownloadButton({
  treeRef,
  upgradesRef
}: {
  treeRef: RefObject<HTMLDivElement | null>
  upgradesRef: RefObject<HTMLDivElement | null>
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
      const tree = treeRef.current?.querySelector<HTMLElement>('[role="group"]')
      if (tree == null) {
        throw new Error('Could not find the skill window')
      }
      await downloadSkillWindow(tree, upgradesRef.current)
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
