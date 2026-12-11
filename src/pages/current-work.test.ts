import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, resolve as resolvePath } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { transformSync } from 'rolldown/utils'

import {
  formatPostDate,
  loadCurrentWorkFromModules,
  parseCurrentWorkPost,
  parseFrontmatter,
  parseInlineNodes,
  parseMarkdownBlocks,
  sanitizeHref,
  shouldIgnorePostPath,
} from '../lib/current-work-parser.ts'

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('current-work-modules.ts') || specifier.endsWith('current-work-modules')) {
      return { url: 'file:///virtual-current-work-modules.mjs', shortCircuit: true }
    }
    if (specifier.endsWith('.css')) {
      return { url: 'file:///virtual-current-work-styles.css', shortCircuit: true }
    }
    if (/\.(svg|png|jpe?g|webp|gif|woff2?)$/i.test(specifier)) {
      return { url: `file:///virtual-asset${specifier.startsWith('/') ? specifier : `/${specifier}`}`, shortCircuit: true }
    }
    if (specifier === 'lenis/react') {
      return { url: 'file:///virtual-lenis-react.mjs', shortCircuit: true }
    }
    if (specifier === '@paper-design/shaders-react') {
      return { url: 'file:///virtual-paper-shaders.mjs', shortCircuit: true }
    }
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL?.startsWith('file://')) {
      const parentDir = dirname(fileURLToPath(context.parentURL))
      for (const candidate of [`${specifier}.tsx`, `${specifier}.ts`, `${specifier}/index.tsx`, `${specifier}/index.ts`]) {
        const resolved = resolvePath(parentDir, candidate)
        try {
          readFileSync(resolved)
          return { url: pathToFileURL(resolved).href, shortCircuit: true }
        } catch {
          // continue checking candidates
        }
      }
    }
    return nextResolve(specifier, context)
  },
  load(url, context, nextLoad) {
    if (url === 'file:///virtual-current-work-modules.mjs') {
      return { format: 'module', source: 'export const rawCurrentWorkModules = {}', shortCircuit: true }
    }
    if (url === 'file:///virtual-current-work-styles.css') {
      return { format: 'module', source: 'export default {}', shortCircuit: true }
    }
    if (url.startsWith('file:///virtual-asset')) {
      return { format: 'module', source: `export default ${JSON.stringify(url.replace('file:///virtual-asset', ''))}`, shortCircuit: true }
    }
    if (url === 'file:///virtual-lenis-react.mjs') {
      return { format: 'module', source: 'export function useLenis() { return null }', shortCircuit: true }
    }
    if (url === 'file:///virtual-paper-shaders.mjs') {
      return {
        format: 'module',
        source: 'export function GrainGradient() { return null }\nexport function LiquidMetal() { return null }\n',
        shortCircuit: true,
      }
    }
    if (url.startsWith('file://') && url.endsWith('.tsx')) {
      const source = readFileSync(fileURLToPath(url), 'utf8')
      const transformed = transformSync(fileURLToPath(url), source, {
        lang: 'tsx',
        jsx: { runtime: 'automatic' },
      })
      return { format: 'module', source: transformed.code, shortCircuit: true }
    }
    return nextLoad(url, context)
  },
})

const { CurrentWorkPage } = await import('./CurrentWorkPage.tsx')
const { HomePage } = await import('./HomePage.tsx')

const repoRoot = resolvePath(dirname(fileURLToPath(import.meta.url)), '../..')

function renderCurrentWork(
  initialEntry: string,
  props: React.ComponentProps<typeof CurrentWorkPage> = {},
): string {
  return renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: [initialEntry] },
      React.createElement(
        Routes,
        null,
        React.createElement(Route, {
          path: '/current-work',
          element: React.createElement(CurrentWorkPage, props),
        }),
        React.createElement(Route, {
          path: '/current-work/:slug',
          element: React.createElement(CurrentWorkPage, props),
        }),
      ),
    ),
  )
}

describe('Current Work file parser and Markdown engine', () => {
  it('parses frontmatter, infers dates from filenames, ignores templates/README, filters drafts, and sorts newest-first', () => {
    assert.equal(shouldIgnorePostPath('../content/current-work/_template.md'), true)
    assert.equal(shouldIgnorePostPath('../content/current-work/README.md'), true)
    assert.equal(shouldIgnorePostPath('../content/current-work/2026-12-11-update.md'), false)

    const collection = loadCurrentWorkFromModules({
      '../content/current-work/README.md': '# Guide',
      '../content/current-work/_template.md': '---\ntitle: Template\ndate: 2026-12-11\n---\nBody',
      '../content/current-work/2026-11-05-older-update.md': [
        '---',
        'title: Older benchmark run',
        'tags:',
        '  - systems',
        '  - reliability',
        'project: NSESD',
        '---',
        'Ran ECC fault injection across 4,000 cycles.',
      ].join('\n'),
      '../content/current-work/2026-12-10-newer-update.md': [
        '---',
        'title: Newer pipeline notes',
        'date: 2026-12-10',
        'tags: [ai, tooling]',
        'summary: Measured CI/CD latency for LLM evaluation jobs.',
        '---',
        'Cut evaluation runtime by 35% using cached embeddings.',
      ].join('\n'),
      '../content/current-work/2026-12-11-wip-draft.md': [
        '---',
        'title: Unpublished draft',
        'date: 2026-12-11',
        'draft: true',
        '---',
        'Draft body.',
      ].join('\n'),
    })

    assert.equal(collection.errors.length, 0)
    assert.equal(collection.posts.length, 2)
    assert.deepEqual(
      collection.posts.map((p) => p.slug),
      ['newer-update', 'older-update'],
    )
    assert.equal(collection.posts[0]?.date, '2026-12-10')
    assert.deepEqual(collection.posts[0]?.tags, ['ai', 'tooling'])
    assert.equal(collection.posts[1]?.date, '2026-11-05')
    assert.equal(collection.posts[1]?.project, 'NSESD')
    assert.deepEqual(collection.posts[1]?.tags, ['systems', 'reliability'])
    assert.equal(formatPostDate('2026-12-10'), 'Dec 10, 2026')
  })

  it('reports clear errors for malformed frontmatter, invalid dates, missing titles, and duplicate slugs', () => {
    const missingTitle = parseCurrentWorkPost('2026-12-10-no-title.md', '---\ndate: 2026-12-10\n---\nBody')
    assert.ok('error' in missingTitle)

    const badDate = parseCurrentWorkPost('bad-date.md', '---\ntitle: Bad date\ndate: 2026-02-30\n---\nBody')
    assert.ok('error' in badDate)

    const unclosed = parseCurrentWorkPost('unclosed.md', '---\ntitle: Unclosed\nBody without closing fence')
    assert.ok('error' in unclosed)

    const duplicate = loadCurrentWorkFromModules({
      '../content/current-work/2026-12-01-same.md': '---\ntitle: First\n---\nOne',
      '../content/current-work/2026-12-02-same.md': '---\ntitle: Second\n---\nTwo',
    })
    assert.equal(duplicate.posts.length, 1)
    assert.equal(duplicate.errors.length, 1)
    assert.match(duplicate.errors[0]!.message, /Duplicate slug/)
  })

  it('parses Markdown blocks and inline syntax while sanitizing unsafe link protocols', () => {
    assert.equal(sanitizeHref('https://github.com/thenickfer'), 'https://github.com/thenickfer')
    assert.equal(sanitizeHref('javascript:alert(1)'), null)
    assert.equal(sanitizeHref('data:text/html,boom'), null)
    assert.equal(sanitizeHref('#/links'), '#/links')

    const fm = parseFrontmatter('---\ntitle: "Quoted: title"\n---\nBody')
    assert.equal(fm.attributes.title, 'Quoted: title')

    const blocks = parseMarkdownBlocks([
      '## Results',
      '',
      'Tested **ECC** with `hamming_74` and [GitHub](https://github.com/thenickfer) plus [bad](javascript:alert(1)).',
      '',
      '- First item with *italic* text',
      '- Second item',
      '',
      '1. Ordered one',
      '2. Ordered two',
      '',
      '> Quoted note on AI reliability.',
      '',
      '```ts',
      'const ok = true',
      '```',
      '',
      '---',
    ].join('\n'))

    assert.deepEqual(
      blocks.map((b) => b.type),
      ['heading', 'paragraph', 'list', 'list', 'blockquote', 'code', 'hr'],
    )

    const inlineWithBlockedLink = parseInlineNodes('See [click](javascript:alert(1)) here')
    assert.equal(inlineWithBlockedLink.some((node) => node.type === 'link'), false)
  })
})

describe('CurrentWorkPage rendering, states, semantics, and routing', () => {
  const sampleCollection = loadCurrentWorkFromModules({
    '../content/current-work/2026-12-10-ecc-study.md': [
      '---',
      'title: ECC decoding benchmarks',
      'date: 2026-12-10',
      'project: NSESD',
      'tags: [research, systems]',
      'summary: Measured ECC throughput on embedded targets.',
      '---',
      '## Methodology',
      '',
      'I tested ECC and AI classifiers on hardware traces and pushed notes to [my GitHub](https://github.com/thenickfer).',
      '',
      '- Verified `bit_flip_rate` across 1,000 runs',
      '- Reviewed CI/CD timings with [external docs](https://example.org/docs)',
    ].join('\n'),
    '../content/current-work/2026-11-20-lis-workflow.md': [
      '---',
      'title: Semantic classification pipeline',
      'date: 2026-11-20',
      'project: LiS',
      'tags: [ai, engineering]',
      '---',
      'Built an LLM evaluation workflow at LiS and PUCRS.',
    ].join('\n'),
  })

  it('renders loading, empty, error, and success states cleanly', () => {
    const loadingHtml = renderCurrentWork('/current-work', { posts: [], loading: true })
    assert.match(loadingHtml, /data-testid="current-work-loading"/)
    assert.match(loadingHtml, /data-pixel-loader="true"/)

    const emptyHtml = renderCurrentWork('/current-work', { posts: [], errors: [] })
    assert.match(emptyHtml, /data-testid="current-work-empty"/)
    assert.match(emptyHtml, /No updates published yet/)
    assert.match(emptyHtml, />0 updates</)

    const errorHtml = renderCurrentWork('/current-work', {
      posts: sampleCollection.posts,
      errors: [{ sourcePath: 'broken.md', message: 'Missing required "title" in frontmatter.' }],
    })
    assert.match(errorHtml, /data-testid="current-work-errors"/)
    assert.match(errorHtml, /role="alert"/)
    assert.match(errorHtml, /broken\.md/)
    assert.match(errorHtml, /ECC decoding benchmarks/)

    const feedHtml = renderCurrentWork('/current-work', { posts: sampleCollection.posts })
    assert.match(feedHtml, /data-testid="current-work-feed"/)
    assert.match(feedHtml, />2 updates</)
    assert.match(feedHtml, /ECC decoding benchmarks/)
    assert.match(feedHtml, /Semantic classification pipeline/)
    assert.ok(
      feedHtml.indexOf('ECC decoding benchmarks') < feedHtml.indexOf('Semantic classification pipeline'),
      'Expected newest update first',
    )
    // General index shows compact 1-line news links without summary or body prose
    assert.match(feedHtml, /href="\/current-work\/ecc-study"/)
    assert.match(feedHtml, /href="\/current-work\/lis-workflow"/)
    assert.doesNotMatch(feedHtml, /current-work-entry-summary/)
    assert.doesNotMatch(feedHtml, /current-work-entry-body/)
    assert.doesNotMatch(feedHtml, /Measured.*throughput on embedded targets/)
    assert.doesNotMatch(feedHtml, /<abbr\b/, 'Compact 1-line links must not contain <abbr>')
    assert.doesNotMatch(feedHtml, /cobalt\s*lab/i)
  })

  it('renders single-post permalink route with prose, abbreviations, identity links, adjacent navigation, and handles unknown slugs', () => {
    const singleHtml = renderCurrentWork('/current-work/ecc-study', { posts: sampleCollection.posts })
    assert.match(singleHtml, /data-testid="current-work-single-entry"/)
    assert.match(singleHtml, /<h1[^>]*>ECC decoding benchmarks<\/h1>/)
    assert.match(singleHtml, /data-testid="current-work-all-updates"/)
    assert.match(singleHtml, /data-testid="current-work-older-link"/)
    assert.match(singleHtml, /Semantic classification pipeline/)
    // Abbreviations expanded in pure prose body and summary
    assert.match(singleHtml, /<abbr title="Error Correction Codes">ECC<\/abbr>/)
    assert.match(singleHtml, /<abbr title="Artificial Intelligence">AI<\/abbr>/)
    assert.match(singleHtml, /<abbr title="Continuous Integration and Continuous Delivery">CI\/CD<\/abbr>/)
    // Headings remain free of <abbr> and preserve clean heading hierarchy (## -> h2 under h1 title)
    assert.match(singleHtml, /<h2 class="current-work-prose-h2">Methodology<\/h2>/)
    for (const [, , inner = ''] of singleHtml.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/g)) {
      assert.doesNotMatch(inner, /<abbr\b/)
    }
    // Identity link inside Markdown automatically carries rel="me noopener noreferrer"
    assert.match(
      singleHtml,
      /<a[^>]*href="https:\/\/github\.com\/thenickfer"[^>]*rel="me noopener noreferrer"/,
    )
    // Non-identity external link does not carry rel="me"
    assert.match(
      singleHtml,
      /<a[^>]*href="https:\/\/example\.org\/docs"[^>]*rel="noopener noreferrer"/,
    )

    const missingHtml = renderCurrentWork('/current-work/does-not-exist', { posts: sampleCollection.posts })
    assert.match(missingHtml, /data-testid="current-work-missing-post"/)
    assert.match(missingHtml, /Update not found/)
  })

  it('hides summary on general index and formats inline Markdown links inside summary without empty body divider on full post', () => {
    const summaryOnly = loadCurrentWorkFromModules({
      '../content/current-work/2026-12-07-setup-tool.md': [
        '---',
        'title: Setup tool 0.1 released!',
        'date: 2026-12-07',
        'project: @thenickfer/setup-tool',
        'tags: [tools, dev]',
        'summary: Available at [github](https://github.com/thenickfer/setup-tool) and [npm](https://www.npmjs.com/package/@thenickfer/setup-tool)!',
        'draft: false',
        '---',
      ].join('\n'),
    })
    assert.equal(summaryOnly.errors.length, 0)
    assert.equal(summaryOnly.posts.length, 1)

    const feedHtml = renderCurrentWork('/current-work', { posts: summaryOnly.posts })
    assert.match(feedHtml, /Setup tool 0\.1 released!/)
    assert.match(feedHtml, /href="\/current-work\/setup-tool"/)
    assert.doesNotMatch(feedHtml, /current-work-entry-summary/)
    assert.doesNotMatch(feedHtml, /current-work-entry-body/)
    assert.doesNotMatch(feedHtml, /Available at/)

    const singleHtml = renderCurrentWork('/current-work/setup-tool', { posts: summaryOnly.posts })
    assert.doesNotMatch(singleHtml, /current-work-entry-body/, 'Summary-only post should not render empty body divider')
    assert.match(
      singleHtml,
      /<a class="current-work-prose-link" href="https:\/\/github\.com\/thenickfer\/setup-tool" target="_blank" rel="noopener noreferrer">github<span aria-hidden="true"> ↗<\/span><\/a>/,
    )
    assert.match(
      singleHtml,
      /<a class="current-work-prose-link" href="https:\/\/www\.npmjs\.com\/package\/@thenickfer\/setup-tool" target="_blank" rel="noopener noreferrer">npm<span aria-hidden="true"> ↗<\/span><\/a>/,
    )
  })

  it('wires Current Work into HomePage CTA, SiteNav, App routes, and Vite file auto-discovery', () => {
    const homeHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/'] },
        React.createElement(HomePage),
      ),
    )
    assert.match(homeHtml, /data-testid="hero-current-work-cta"[^>]*href="\/current-work"/)
    assert.match(homeHtml, /href="\/current-work"[^>]*>Current Work<\/a>/)

    const loaderSource = readFileSync(resolvePath(repoRoot, 'src/lib/current-work-modules.ts'), 'utf8')
    assert.match(loaderSource, /import\.meta\.glob<string>\(/)
    assert.match(loaderSource, /'\.\.\/content\/current-work\/\*\.md'/)
    assert.doesNotMatch(loaderSource, /typeof import\.meta\.glob/)

    const appSource = readFileSync(resolvePath(repoRoot, 'src/App.tsx'), 'utf8')
    assert.match(appSource, /path="\/current-work"/)
    assert.match(appSource, /path="\/current-work\/:slug"/)

    // Verify template and README in src/content/current-work are ignored by the loader
    const templateRaw = readFileSync(resolvePath(repoRoot, 'src/content/current-work/_template.md'), 'utf8')
    const readmeRaw = readFileSync(resolvePath(repoRoot, 'src/content/current-work/README.md'), 'utf8')
    const repoFilesCollection = loadCurrentWorkFromModules({
      '../content/current-work/_template.md': templateRaw,
      '../content/current-work/README.md': readmeRaw,
    })
    assert.equal(repoFilesCollection.posts.length, 0)
    assert.equal(repoFilesCollection.errors.length, 0)
  })
})
