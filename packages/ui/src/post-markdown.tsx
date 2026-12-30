import {
  isSitePostLink,
  parseSiteMarkdown,
  type MarkdownToken,
  type MarkdownTokens
} from '@dfragon/lib/site-posts'
import { Children, type ReactNode } from 'react'
import { TableScroll } from './table-scroll'

function renderItem(item: MarkdownTokens.ListItem): ReactNode {
  return <li>{renderTokens(item.tokens)}</li>
}

function renderTableCell(cell: MarkdownTokens.TableCell, index: number): ReactNode {
  const content = renderTokens(cell.tokens)
  const style = cell.align ? { textAlign: cell.align } : undefined

  if (cell.header) {
    return (
      <th key={index} scope="col" style={style}>
        {content}
      </th>
    )
  }

  return (
    <td key={index} style={style}>
      {content}
    </td>
  )
}

function renderTableRow(row: MarkdownTokens.TableCell[], index: number): ReactNode {
  return <tr key={index}>{row.map(renderTableCell)}</tr>
}

function renderToken(token: MarkdownToken): ReactNode {
  switch (token.type) {
    case 'paragraph':
      return <p>{renderTokens(token.tokens)}</p>
    case 'heading':
      return <h3>{renderTokens(token.tokens)}</h3>
    case 'strong':
      return <strong>{renderTokens(token.tokens)}</strong>
    case 'em':
      return <em>{renderTokens(token.tokens)}</em>
    case 'del':
      return <del>{renderTokens(token.tokens)}</del>
    case 'blockquote':
      return <blockquote>{renderTokens(token.tokens)}</blockquote>
    case 'br':
      return <br />
    case 'hr':
      return <hr />
    case 'code':
      return (
        <pre>
          <code>{token.text}</code>
        </pre>
      )
    case 'codespan':
      return <code>{token.text}</code>
    case 'link': {
      const label = renderTokens(token.tokens)

      if (!isSitePostLink(token.href)) {
        return label
      }

      return (
        <a href={token.href} rel="noreferrer">
          {label}
        </a>
      )
    }
    case 'list': {
      const items = Children.toArray(token.items.map(renderItem))

      if (token.ordered) {
        return <ol start={token.start || 1}>{items}</ol>
      }

      return <ul>{items}</ul>
    }
    case 'table':
      return (
        <TableScroll>
          <table className="table table-wrap">
            <thead>
              <tr>{token.header.map(renderTableCell)}</tr>
            </thead>
            <tbody>{token.rows.map(renderTableRow)}</tbody>
          </table>
        </TableScroll>
      )
    case 'space':
    case 'def':
      return null
    case 'text':
      if (token.tokens) {
        return renderTokens(token.tokens)
      }

      return token.text
    case 'image':
    case 'escape':
      return token.text
    default:
      return token.raw
  }
}

function renderTokens(tokens: MarkdownToken[] = []): ReactNode {
  return Children.toArray(tokens.map(renderToken))
}

export function postSections(source: string) {
  const sections: { id: string; title: string; body: ReactNode }[] = []
  let body: MarkdownToken[] = []
  let title = ''

  function finish() {
    if (title || body.length) {
      const id = 'section-' + (sections.length + 1)
      const content = renderTokens(body)

      sections.push({ id, title, body: content })
    }
  }

  try {
    const { tokens } = parseSiteMarkdown(source)

    for (const token of tokens) {
      if (token.type === 'heading' && token.depth <= 2) {
        finish()
        title = token.text
        body = []
      } else {
        body.push(token)
      }
    }

    finish()

    return sections
  } catch {
    return [{ id: 'section-1', title: '', body: source }]
  }
}

export function PostMarkdown({ source }: { source: string }) {
  return (
    <>
      {postSections(source).map(({ id, title, body }) => (
        <section key={id}>
          {title && <h2 id={id}>{title}</h2>}
          {body}
        </section>
      ))}
    </>
  )
}
