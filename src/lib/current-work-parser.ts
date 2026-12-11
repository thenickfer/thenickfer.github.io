export interface CurrentWorkPost {
  slug: string
  title: string
  /** ISO calendar date in YYYY-MM-DD format. */
  date: string
  summary?: string
  project?: string
  tags: readonly string[]
  draft: boolean
  body: string
  blocks: readonly MarkdownBlock[]
  sourcePath: string
}

export interface CurrentWorkLoadError {
  sourcePath: string
  message: string
}

export interface CurrentWorkCollection {
  posts: readonly CurrentWorkPost[]
  errors: readonly CurrentWorkLoadError[]
}

export type InlineNode =
  | { type: 'text'; value: string }
  | { type: 'strong'; children: readonly InlineNode[] }
  | { type: 'em'; children: readonly InlineNode[] }
  | { type: 'del'; children: readonly InlineNode[] }
  | { type: 'code'; value: string }
  | { type: 'link'; href: string; children: readonly InlineNode[] }
  | { type: 'image'; src: string; alt: string }

export type MarkdownBlock =
  | { type: 'heading'; level: number; children: readonly InlineNode[] }
  | { type: 'paragraph'; children: readonly InlineNode[] }
  | { type: 'list'; ordered: boolean; items: readonly (readonly InlineNode[])[] }
  | { type: 'blockquote'; blocks: readonly MarkdownBlock[] }
  | { type: 'code'; language?: string; value: string }
  | { type: 'image'; src: string; alt: string }
  | { type: 'hr' }

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const FILENAME_DATE_PREFIX_PATTERN = /^(\d{4}-\d{2}-\d{2})-(.+)$/

function getBaseName(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/')
  const parts = normalized.split('/')
  return parts[parts.length - 1] ?? normalized
}

/** Files prefixed with `_` (such as `_template.md`) or named `README.md` are ignored by the feed. */
export function shouldIgnorePostPath(filePath: string): boolean {
  const baseName = getBaseName(filePath)
  return baseName.startsWith('_') || baseName.toLowerCase() === 'readme.md'
}

export function isValidIsoDate(value: string): boolean {
  const match = value.match(ISO_DATE_PATTERN)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return false
  const parsed = new Date(Date.UTC(year, month - 1, day))
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  )
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

/** Formats an ISO YYYY-MM-DD date in UTC so local timezones never shift the day. */
export function formatPostDate(isoDate: string): string {
  const match = isoDate.match(ISO_DATE_PATTERN)
  if (!match) return isoDate
  const year = match[1]
  const monthIndex = Number(match[2]) - 1
  const day = Number(match[3])
  const month = MONTH_NAMES[monthIndex]
  if (!month) return isoDate
  return `${month} ${day}, ${year}`
}

function unquoteYamlScalar(raw: string): string {
  const trimmed = raw.trim()
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
  ) {
    return trimmed
      .slice(1, -1)
      .replace(/\\"/g, '"')
      .replace(/\\'/g, "'")
      .replace(/\\\\/g, '\\')
  }
  return trimmed
}

function parseInlineArray(raw: string): string[] {
  const inner = raw.slice(1, -1).trim()
  if (!inner) return []
  const items: string[] = []
  let current = ''
  let quote: '"' | "'" | null = null

  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i]!
    if (quote) {
      if (ch === '\\' && i + 1 < inner.length) {
        current += ch + inner[i + 1]!
        i++
        continue
      }
      if (ch === quote) quote = null
      current += ch
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      current += ch
      continue
    }
    if (ch === ',') {
      const value = unquoteYamlScalar(current)
      if (value) items.push(value)
      current = ''
      continue
    }
    current += ch
  }
  const trailing = unquoteYamlScalar(current)
  if (trailing) items.push(trailing)
  return items
}

export type FrontmatterValue = string | string[] | boolean

export interface ParsedFrontmatter {
  attributes: Record<string, FrontmatterValue>
  body: string
}

/** Parses simple YAML frontmatter delimited by `---` lines at the top of a Markdown file. */
export function parseFrontmatter(raw: string): ParsedFrontmatter {
  const normalized = raw.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '')
  if (!normalized.startsWith('---\n') && normalized !== '---') {
    return { attributes: {}, body: normalized }
  }

  const lines = normalized.split('\n')
  let closingIndex = -1
  for (let i = 1; i < lines.length; i++) {
    if (lines[i]!.trim() === '---') {
      closingIndex = i
      break
    }
  }

  if (closingIndex === -1) {
    throw new Error('Unclosed frontmatter block (missing closing "---")')
  }

  const frontmatterLines = lines.slice(1, closingIndex)
  const body = lines.slice(closingIndex + 1).join('\n').trim()
  const attributes: Record<string, FrontmatterValue> = {}

  let activeListKey: string | null = null
  for (const line of frontmatterLines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue

    const listMatch = line.match(/^\s*-\s+(.*)$/)
    if (listMatch && activeListKey) {
      const existing = attributes[activeListKey]
      const item = unquoteYamlScalar(listMatch[1] ?? '')
      if (Array.isArray(existing) && item) {
        existing.push(item)
      }
      continue
    }

    const kvMatch = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/)
    if (!kvMatch) {
      activeListKey = null
      continue
    }

    const key = kvMatch[1]!.toLowerCase()
    const rawValue = (kvMatch[2] ?? '').trim()

    if (rawValue === '') {
      attributes[key] = []
      activeListKey = key
      continue
    }

    activeListKey = null
    if (rawValue.startsWith('[') && rawValue.endsWith(']')) {
      attributes[key] = parseInlineArray(rawValue)
    } else if (rawValue === 'true') {
      attributes[key] = true
    } else if (rawValue === 'false') {
      attributes[key] = false
    } else {
      attributes[key] = unquoteYamlScalar(rawValue)
    }
  }

  return { attributes, body }
}

/** Validates URLs used in Markdown links and images to prevent unsafe protocols. */
export function sanitizeHref(rawHref: string): string | null {
  const trimmed = rawHref.trim()
  if (!trimmed) return null
  if (
    trimmed.startsWith('#') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../')
  ) {
    return trimmed
  }
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return trimmed
    }
    return null
  } catch {
    return null
  }
}

function findMatchingBracket(text: string, openIndex: number): number {
  let depth = 0
  for (let i = openIndex; i < text.length; i++) {
    const ch = text[i]
    if (ch === '\\') {
      i++
      continue
    }
    if (ch === '[') depth++
    else if (ch === ']') {
      depth--
      if (depth === 0) return i
    }
  }
  return -1
}

function findClosingParen(text: string, openIndex: number): number {
  let depth = 0
  for (let i = openIndex; i < text.length; i++) {
    const ch = text[i]
    if (ch === '\\') {
      i++
      continue
    }
    if (ch === '(') depth++
    else if (ch === ')') {
      depth--
      if (depth === 0) return i
    }
  }
  return -1
}

function pushText(nodes: InlineNode[], value: string) {
  if (!value) return
  const prev = nodes[nodes.length - 1]
  if (prev && prev.type === 'text') {
    prev.value += value
  } else {
    nodes.push({ type: 'text', value })
  }
}

/** Parses inline Markdown formatting (code, links, images, bold, italic, strikethrough). */
export function parseInlineNodes(text: string): InlineNode[] {
  const nodes: InlineNode[] = []
  let i = 0

  while (i < text.length) {
    const ch = text[i]!

    // Escaped punctuation
    if (ch === '\\' && i + 1 < text.length && /[\\`*_{}[\]()#+\-.!~]/.test(text[i + 1]!)) {
      pushText(nodes, text[i + 1]!)
      i += 2
      continue
    }

    // Inline code span
    if (ch === '`') {
      const close = text.indexOf('`', i + 1)
      if (close !== -1) {
        nodes.push({ type: 'code', value: text.slice(i + 1, close) })
        i = close + 1
        continue
      }
    }

    // Inline image: ![alt](src)
    if (ch === '!' && text[i + 1] === '[') {
      const altEnd = findMatchingBracket(text, i + 1)
      if (altEnd !== -1 && text[altEnd + 1] === '(') {
        const urlEnd = findClosingParen(text, altEnd + 1)
        if (urlEnd !== -1) {
          const alt = text.slice(i + 2, altEnd).trim()
          const rawSrc = text.slice(altEnd + 2, urlEnd).trim()
          const safeSrc = sanitizeHref(rawSrc)
          if (safeSrc) {
            nodes.push({ type: 'image', src: safeSrc, alt })
            i = urlEnd + 1
            continue
          }
        }
      }
    }

    // Link: [label](href)
    if (ch === '[') {
      const labelEnd = findMatchingBracket(text, i)
      if (labelEnd !== -1 && text[labelEnd + 1] === '(') {
        const urlEnd = findClosingParen(text, labelEnd + 1)
        if (urlEnd !== -1) {
          const label = text.slice(i + 1, labelEnd)
          const rawHref = text.slice(labelEnd + 2, urlEnd).trim()
          const safeHref = sanitizeHref(rawHref)
          if (safeHref) {
            nodes.push({ type: 'link', href: safeHref, children: parseInlineNodes(label) })
            i = urlEnd + 1
            continue
          }
        }
      }
    }

    // Bold: **text** or __text__
    if ((ch === '*' && text[i + 1] === '*') || (ch === '_' && text[i + 1] === '_')) {
      const marker = text.slice(i, i + 2)
      const close = text.indexOf(marker, i + 2)
      if (close !== -1 && close > i + 2) {
        nodes.push({ type: 'strong', children: parseInlineNodes(text.slice(i + 2, close)) })
        i = close + 2
        continue
      }
    }

    // Strikethrough: ~~text~~
    if (ch === '~' && text[i + 1] === '~') {
      const close = text.indexOf('~~', i + 2)
      if (close !== -1 && close > i + 2) {
        nodes.push({ type: 'del', children: parseInlineNodes(text.slice(i + 2, close)) })
        i = close + 2
        continue
      }
    }

    // Italic: *text* or _text_ (avoid splitting snake_case identifiers on underscores)
    if (ch === '*' || (ch === '_' && (i === 0 || /\s|[([{"']/.test(text[i - 1]!)))) {
      const close = text.indexOf(ch, i + 1)
      const validBoundary =
        ch === '*' ||
        (close !== -1 && (close + 1 === text.length || /[\s.,;:!?)\]}"']/.test(text[close + 1]!)))
      if (close !== -1 && close > i + 1 && validBoundary && text[i + 1] !== ' ') {
        nodes.push({ type: 'em', children: parseInlineNodes(text.slice(i + 1, close)) })
        i = close + 1
        continue
      }
    }

    pushText(nodes, ch)
    i++
  }

  return nodes
}

function isHorizontalRule(line: string): boolean {
  return /^(?:-\s*){3,}$|^(?:\*\s*){3,}$|^(?:_\s*){3,}$/.test(line.trim())
}

function isBlockStarter(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed) return true
  if (/^(`{3,}|~{3,})/.test(trimmed)) return true
  if (/^#{1,6}\s+/.test(trimmed)) return true
  if (/^>\s?/.test(trimmed)) return true
  if (/^[-*+]\s+/.test(trimmed)) return true
  if (/^\d+\.\s+/.test(trimmed)) return true
  if (isHorizontalRule(trimmed)) return true
  return false
}

/** Parses block-level Markdown into a structured AST without emitting raw HTML. */
export function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  const blocks: MarkdownBlock[] = []
  let i = 0

  while (i < lines.length) {
    const rawLine = lines[i]!
    const trimmed = rawLine.trim()

    if (!trimmed) {
      i++
      continue
    }

    // Fenced code block
    const fenceMatch = trimmed.match(/^(`{3,}|~{3,})\s*([A-Za-z0-9_+-]*)\s*$/)
    if (fenceMatch) {
      const fence = fenceMatch[1]!
      const fenceChar = fence[0]!
      const language = fenceMatch[2] || undefined
      const codeLines: string[] = []
      i++
      while (i < lines.length) {
        const candidate = lines[i]!
        if (new RegExp(`^${fenceChar}{${fence.length},}\\s*$`).test(candidate.trim())) {
          i++
          break
        }
        codeLines.push(candidate)
        i++
      }
      blocks.push({ type: 'code', language, value: codeLines.join('\n') })
      continue
    }

    // ATX heading
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+?)\s*#*$/)
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1]!.length,
        children: parseInlineNodes(headingMatch[2]!),
      })
      i++
      continue
    }

    // Horizontal rule
    if (isHorizontalRule(trimmed)) {
      blocks.push({ type: 'hr' })
      i++
      continue
    }

    // Blockquote
    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = []
      while (i < lines.length && /^>\s?/.test(lines[i]!.trim())) {
        quoteLines.push(lines[i]!.trim().replace(/^>\s?/, ''))
        i++
      }
      blocks.push({
        type: 'blockquote',
        blocks: parseMarkdownBlocks(quoteLines.join('\n')),
      })
      continue
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: InlineNode[][] = []
      while (i < lines.length) {
        const itemLine = lines[i]!.trim()
        const match = itemLine.match(/^[-*+]\s+(.*)$/)
        if (!match) break
        const itemParts = [match[1]!]
        i++
        while (i < lines.length && lines[i]!.trim() !== '' && !isBlockStarter(lines[i]!)) {
          itemParts.push(lines[i]!.trim())
          i++
        }
        items.push(parseInlineNodes(itemParts.join(' ')))
      }
      blocks.push({ type: 'list', ordered: false, items })
      continue
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: InlineNode[][] = []
      while (i < lines.length) {
        const itemLine = lines[i]!.trim()
        const match = itemLine.match(/^\d+\.\s+(.*)$/)
        if (!match) break
        const itemParts = [match[1]!]
        i++
        while (i < lines.length && lines[i]!.trim() !== '' && !isBlockStarter(lines[i]!)) {
          itemParts.push(lines[i]!.trim())
          i++
        }
        items.push(parseInlineNodes(itemParts.join(' ')))
      }
      blocks.push({ type: 'list', ordered: true, items })
      continue
    }

    // Standalone image paragraph
    const standaloneImgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/)
    if (standaloneImgMatch) {
      const safeSrc = sanitizeHref(standaloneImgMatch[2]!)
      if (safeSrc) {
        blocks.push({ type: 'image', src: safeSrc, alt: standaloneImgMatch[1]!.trim() })
        i++
        continue
      }
    }

    // Paragraph (join contiguous plain lines)
    const paraLines: string[] = [trimmed]
    i++
    while (i < lines.length && !isBlockStarter(lines[i]!)) {
      paraLines.push(lines[i]!.trim())
      i++
    }
    blocks.push({ type: 'paragraph', children: parseInlineNodes(paraLines.join(' ')) })
  }

  return blocks
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function parseCurrentWorkPost(
  sourcePath: string,
  raw: string,
): { post: CurrentWorkPost } | { error: CurrentWorkLoadError } {
  try {
    const { attributes, body } = parseFrontmatter(raw)
    const baseName = getBaseName(sourcePath).replace(/\.md$/i, '')
    const filenameMatch = baseName.match(FILENAME_DATE_PREFIX_PATTERN)

    const rawTitle = typeof attributes.title === 'string' ? attributes.title.trim() : ''
    if (!rawTitle) {
      return {
        error: {
          sourcePath,
          message: 'Missing required "title" in frontmatter.',
        },
      }
    }

    const rawDate =
      typeof attributes.date === 'string' && attributes.date.trim()
        ? attributes.date.trim()
        : filenameMatch?.[1] ?? ''
    if (!isValidIsoDate(rawDate)) {
      return {
        error: {
          sourcePath,
          message: `Invalid or missing "date" ("${rawDate || 'none'}"). Expected YYYY-MM-DD.`,
        },
      }
    }

    const explicitSlug = typeof attributes.slug === 'string' ? slugify(attributes.slug) : ''
    const derivedSlug = slugify(filenameMatch?.[2] ?? baseName)
    const slug = explicitSlug || derivedSlug || slugify(rawTitle)
    if (!slug) {
      return {
        error: {
          sourcePath,
          message: 'Could not derive a URL slug for this update.',
        },
      }
    }

    const tagsRaw = attributes.tags
    const tags: string[] = Array.isArray(tagsRaw)
      ? [...new Set(tagsRaw.map((t) => t.trim()).filter(Boolean))]
      : typeof tagsRaw === 'string'
        ? [...new Set(tagsRaw.split(',').map((t) => t.trim()).filter(Boolean))]
        : []

    const project = typeof attributes.project === 'string' && attributes.project.trim() ? attributes.project.trim() : undefined
    const summary = typeof attributes.summary === 'string' && attributes.summary.trim() ? attributes.summary.trim() : undefined
    const draft = attributes.draft === true

    return {
      post: {
        slug,
        title: rawTitle,
        date: rawDate,
        summary,
        project,
        tags,
        draft,
        body,
        blocks: parseMarkdownBlocks(body),
        sourcePath,
      },
    }
  } catch (err) {
    return {
      error: {
        sourcePath,
        message: err instanceof Error ? err.message : 'Failed to parse post file.',
      },
    }
  }
}

export function loadCurrentWorkFromModules(modules: Record<string, string>): CurrentWorkCollection {
  const posts: CurrentWorkPost[] = []
  const errors: CurrentWorkLoadError[] = []
  const seenSlugs = new Set<string>()

  for (const [sourcePath, raw] of Object.entries(modules).sort(([a], [b]) => a.localeCompare(b))) {
    if (shouldIgnorePostPath(sourcePath)) continue
    const result = parseCurrentWorkPost(sourcePath, raw)
    if ('error' in result) {
      errors.push(result.error)
      continue
    }
    if (result.post.draft) continue
    if (seenSlugs.has(result.post.slug)) {
      errors.push({
        sourcePath,
        message: `Duplicate slug "${result.post.slug}".`,
      })
      continue
    }
    seenSlugs.add(result.post.slug)
    posts.push(result.post)
  }

  posts.sort((a, b) => {
    const byDate = b.date.localeCompare(a.date)
    if (byDate !== 0) return byDate
    return b.slug.localeCompare(a.slug)
  })

  return { posts, errors }
}
