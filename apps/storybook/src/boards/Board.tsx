interface BoardProps {
  html: string
}

export function Board({ html }: BoardProps) {
  return <div dangerouslySetInnerHTML={{ __html: html }} />
}
