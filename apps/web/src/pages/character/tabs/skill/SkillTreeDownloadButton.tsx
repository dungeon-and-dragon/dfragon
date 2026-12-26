import { Button } from '@dfragon/ui'
import { useRef, useState } from 'react'
import type { SkillWindow } from '#entities/catalog'
import { downloadSkillWindow } from './download-skill-window'

export function SkillTreeDownloadButton({
  skillWindow
}: {
  skillWindow: SkillWindow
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
      await downloadSkillWindow(skillWindow)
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
