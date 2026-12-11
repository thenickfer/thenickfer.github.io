import { Fragment } from 'react'
import { Link } from 'react-router-dom'

import { siteContent } from '../content/site'
import { parseInlineNodes, type InlineNode, type MarkdownBlock } from '../lib/current-work-parser'
import { buildRel, navigateFromNonRootPathname } from '../lib/links'
import { Abbreviated } from './Abbr'

const identityUrls = new Set(
  siteContent.contacts.filter((contact) => contact.identity).map((contact) => contact.href),
)

function isExternalHttpUrl(href: string): boolean {
  return /^https?:\/\//i.test(href)
}

function renderInlineNodes(nodes: readonly InlineNode[], allowAbbr: boolean): React.ReactNode {
  return nodes.map((node, index) => {
    const key = `${node.type}-${index}`
    switch (node.type) {
      case 'text':
        return (
          <Fragment key={key}>
            {allowAbbr ? <Abbreviated>{node.value}</Abbreviated> : node.value}
          </Fragment>
        )
      case 'strong':
        return <strong key={key}>{renderInlineNodes(node.children, allowAbbr)}</strong>
      case 'em':
        return <em key={key}>{renderInlineNodes(node.children, allowAbbr)}</em>
      case 'del':
        return <del key={key}>{renderInlineNodes(node.children, allowAbbr)}</del>
      case 'code':
        return (
          <code key={key} className="current-work-inline-code">
            {node.value}
          </code>
        )
      case 'image':
        return (
          <img
            key={key}
            className="current-work-inline-image"
            src={node.src}
            alt={node.alt}
            loading="lazy"
          />
        )
      case 'link': {
        if (node.href.startsWith('#/')) {
          return (
            <Link
              key={key}
              className="current-work-prose-link"
              to={node.href.slice(1)}
              onClick={(event) => navigateFromNonRootPathname(event, node.href)}
            >
              {renderInlineNodes(node.children, false)}
            </Link>
          )
        }
        const external = isExternalHttpUrl(node.href)
        const rel = buildRel({
          external,
          identity: identityUrls.has(node.href),
        })
        return (
          <a
            key={key}
            className="current-work-prose-link"
            href={node.href}
            target={external ? '_blank' : undefined}
            rel={rel}
          >
            {renderInlineNodes(node.children, false)}
            {external ? <span aria-hidden="true"> ↗</span> : null}
          </a>
        )
      }
    }
  })
}

function renderHeading(level: number, minLevel: number, children: readonly InlineNode[], key: string): React.ReactNode {
  const clamped = Math.min(6, Math.max(minLevel, level))
  const content = renderInlineNodes(children, false)
  switch (clamped) {
    case 2:
      return <h2 key={key} className="current-work-prose-h2">{content}</h2>
    case 3:
      return <h3 key={key} className="current-work-prose-h3">{content}</h3>
    case 4:
      return <h4 key={key} className="current-work-prose-h4">{content}</h4>
    case 5:
      return <h5 key={key} className="current-work-prose-h4">{content}</h5>
    default:
      return <h6 key={key} className="current-work-prose-h4">{content}</h6>
  }
}

function renderBlocks(
  blocks: readonly MarkdownBlock[],
  headingOffset: number,
  minHeadingLevel: number,
  keyPrefix: string,
): React.ReactNode {
  return blocks.map((block, index) => {
    const key = `${keyPrefix}-${block.type}-${index}`
    switch (block.type) {
      case 'heading':
        return renderHeading(block.level + headingOffset, minHeadingLevel, block.children, key)
      case 'paragraph':
        return <p key={key}>{renderInlineNodes(block.children, true)}</p>
      case 'list':
        return block.ordered ? (
          <ol key={key} className="current-work-list current-work-list--ordered">
            {block.items.map((item, itemIndex) => (
              <li key={`${key}-item-${itemIndex}`}>{renderInlineNodes(item, true)}</li>
            ))}
          </ol>
        ) : (
          <ul key={key} className="current-work-list current-work-list--unordered">
            {block.items.map((item, itemIndex) => (
              <li key={`${key}-item-${itemIndex}`}>{renderInlineNodes(item, true)}</li>
            ))}
          </ul>
        )
      case 'blockquote':
        return (
          <blockquote key={key} className="current-work-blockquote">
            {renderBlocks(block.blocks, headingOffset, minHeadingLevel, key)}
          </blockquote>
        )
      case 'code':
        return (
          <pre key={key} className="current-work-code-block" data-language={block.language ?? undefined}>
            <code>{block.value}</code>
          </pre>
        )
      case 'image':
        return (
          <figure key={key} className="current-work-figure">
            <img className="current-work-image" src={block.src} alt={block.alt} loading="lazy" />
            {block.alt ? <figcaption className="current-work-figcaption">{block.alt}</figcaption> : null}
          </figure>
        )
      case 'hr':
        return <hr key={key} className="current-work-divider" />
    }
  })
}

export interface MarkdownContentProps {
  blocks: readonly MarkdownBlock[]
  /** Offset added to Markdown heading levels (e.g. 1 so `##` renders as `<h3>` under an `<h2>` post title). */
  headingLevelOffset?: number
  /** Minimum rendered HTML heading level (default 3 in feed view, 2 in single-post view). */
  minHeadingLevel?: number
}

export function MarkdownInline({ text, allowAbbr = true }: { text: string; allowAbbr?: boolean }) {
  return <>{renderInlineNodes(parseInlineNodes(text), allowAbbr)}</>
}

export function MarkdownContent({
  blocks,
  headingLevelOffset = 1,
  minHeadingLevel = 3,
}: MarkdownContentProps) {
  return <div className="current-work-prose">{renderBlocks(blocks, headingLevelOffset, minHeadingLevel, 'md')}</div>
}
