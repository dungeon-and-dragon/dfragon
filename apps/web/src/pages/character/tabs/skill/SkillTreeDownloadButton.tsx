import { Button } from '@dfragon/ui'

export function SkillTreeDownloadButton({
  downloading,
  failed,
  onDownload
}: {
  downloading: boolean
  failed: boolean
  onDownload: () => Promise<void>
}): React.JSX.Element {
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        loading={downloading}
        disabled={downloading}
        onClick={onDownload}
      >
        PNG 다운로드
      </Button>
      {failed && (
        <span role="status" className="text-xs text-fg-danger">
          스킬 트리 이미지를 저장하지 못했습니다.
        </span>
      )}
    </>
  )
}
