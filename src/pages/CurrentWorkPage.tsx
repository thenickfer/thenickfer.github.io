import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { MarkdownContent, MarkdownInline } from '../components/MarkdownContent'
import { PixelLoader } from '../components/PixelLoader'
import { StarMark } from '../components/StarMark'
import { siteContent } from '../content/site'
import {
  currentWorkErrors,
  currentWorkPosts,
  formatPostDate,
  getCurrentWorkPostBySlug,
  type CurrentWorkLoadError,
  type CurrentWorkPost,
} from '../lib/current-work'
import { navigateFromNonRootPathname } from '../lib/links'
import '../styles/routes-404-links.css'
import '../styles/current-work.css'

export interface CurrentWorkPageProps {
  /** Optional post list override (defaults to Markdown files discovered in `src/content/current-work/`). */
  posts?: readonly CurrentWorkPost[]
  /** Optional parse/load errors override. */
  errors?: readonly CurrentWorkLoadError[]
  /** Optional loading state override for testing or async wrappers. */
  loading?: boolean
}

function collectTags(posts: readonly CurrentWorkPost[]): string[] {
  const seen = new Set<string>()
  for (const post of posts) {
    for (const tag of post.tags) {
      seen.add(tag)
    }
  }
  return [...seen].sort((a, b) => a.localeCompare(b))
}

function formatUpdateCount(count: number): string {
  return count === 1 ? '1 update' : `${count} updates`
}

export function CurrentWorkPage({
  posts = currentWorkPosts,
  errors = currentWorkErrors,
  loading = false,
}: CurrentWorkPageProps) {
  const { slug } = useParams<{ slug?: string }>()
  const [selectedTag, setSelectedTag] = useState<string | null>(null)

  const allTags = useMemo(() => collectTags(posts), [posts])
  const activeTag = selectedTag && allTags.includes(selectedTag) ? selectedTag : null

  const visiblePosts = useMemo(
    () => (activeTag ? posts.filter((post) => post.tags.includes(activeTag)) : posts),
    [posts, activeTag],
  )

  const activePost = slug ? getCurrentWorkPostBySlug(slug, posts) : undefined
  const activePostIndex = activePost ? posts.findIndex((post) => post.slug === activePost.slug) : -1
  const newerPost = activePostIndex > 0 ? posts[activePostIndex - 1] : undefined
  const olderPost =
    activePostIndex >= 0 && activePostIndex < posts.length - 1 ? posts[activePostIndex + 1] : undefined

  useEffect(() => {
    const previousTitle = document.title
    if (activePost) {
      document.title = `${activePost.title} — Current Work — ${siteContent.profile.name}`
    } else {
      document.title = `Current Work — ${siteContent.profile.name}`
    }
    return () => {
      document.title = previousTitle
    }
  }, [activePost])

  const renderEntryMetadata = (post: CurrentWorkPost) => (
    <>
      <div className="current-work-entry-meta">
        <time className="current-work-entry-date" dateTime={post.date}>
          {formatPostDate(post.date)}
        </time>
        {post.project ? (
          <>
            <span aria-hidden="true">·</span>
            <span className="current-work-entry-project">{post.project}</span>
          </>
        ) : null}
      </div>
      {post.tags.length > 0 ? (
        <ul className="current-work-entry-tags" aria-label="Topics">
          {post.tags.map((tag) => (
            <li key={tag} className="current-work-tag">
              {tag}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  )

  return (
    <div className="page-grid current-work-shell" data-testid="current-work-page">
      <header className="current-work-header-bar">
        <Link
          className="cobalt-brand-link"
          to="/"
          aria-label="Back to main page"
          data-testid="current-work-back-brand"
          onClick={(event) => navigateFromNonRootPathname(event, '#/')}
        >
          <StarMark className="h-4 w-4 text-accent" />
          <span>{siteContent.profile.name}</span>
        </Link>
        <div className="current-work-header-actions">
          <Link
            className="cobalt-secondary-action"
            to="/"
            data-testid="current-work-back-home"
            onClick={(event) => navigateFromNonRootPathname(event, '#/')}
          >
            <span aria-hidden="true">←</span>
            <span>Main page</span>
          </Link>
        </div>
      </header>

      <main className="current-work-main">
        {loading ? (
          <section className="current-work-state-card" aria-label="Loading updates" data-testid="current-work-loading">
            <PixelLoader variant="section" label="Loading updates" />
          </section>
        ) : slug ? (
          <>
            <div className="current-work-back-row">
              <Link
                className="cobalt-secondary-action"
                to="/current-work"
                data-testid="current-work-all-updates"
                onClick={(event) => navigateFromNonRootPathname(event, '#/current-work')}
              >
                <span aria-hidden="true">←</span>
                <span>All updates</span>
              </Link>
            </div>

            {activePost ? (
              <>
                <article
                  className="current-work-entry motion-enter"
                  aria-labelledby="current-work-post-heading"
                  data-testid="current-work-single-entry"
                  data-post-slug={activePost.slug}
                >
                  <header>
                    {renderEntryMetadata(activePost)}
                    <h1 id="current-work-post-heading" className="current-work-entry-title current-work-entry-title--single">
                      {activePost.title}
                    </h1>
                  </header>
                  {activePost.summary ? (
                    <p className="current-work-entry-summary">
                      <MarkdownInline text={activePost.summary} />
                    </p>
                  ) : null}
                  {activePost.blocks.length > 0 ? (
                    <div className="current-work-entry-body">
                      <MarkdownContent blocks={activePost.blocks} headingLevelOffset={0} minHeadingLevel={2} />
                    </div>
                  ) : null}
                </article>

                {newerPost || olderPost ? (
                  <nav className="current-work-single-nav" aria-label="Adjacent updates">
                    {newerPost ? (
                      <Link
                        className="current-work-single-nav-link"
                        to={`/current-work/${newerPost.slug}`}
                        data-testid="current-work-newer-link"
                      >
                        <span className="current-work-single-nav-label">← Newer update</span>
                        <span className="current-work-single-nav-title">{newerPost.title}</span>
                      </Link>
                    ) : (
                      <div />
                    )}
                    {olderPost ? (
                      <Link
                        className="current-work-single-nav-link"
                        to={`/current-work/${olderPost.slug}`}
                        data-testid="current-work-older-link"
                      >
                        <span className="current-work-single-nav-label">Older update →</span>
                        <span className="current-work-single-nav-title">{olderPost.title}</span>
                      </Link>
                    ) : null}
                  </nav>
                ) : null}
              </>
            ) : (
              <section
                className="current-work-state-card current-work-state-card--error"
                role="alert"
                data-testid="current-work-missing-post"
              >
                <h1 className="current-work-state-heading">Update not found</h1>
                <p className="current-work-state-text">
                  No update matches this address. It may have been moved or removed.
                </p>
                <div className="current-work-state-actions">
                  <Link className="cobalt-primary-action" to="/current-work">
                    <span aria-hidden="true">←</span>
                    <span>Back to Current Work</span>
                  </Link>
                </div>
              </section>
            )}
          </>
        ) : (
          <>
            <section className="current-work-intro" aria-labelledby="current-work-heading">
              <div className="current-work-intro-row">
                <h1 id="current-work-heading" className="current-work-title">
                  Current Work
                </h1>
                <p className="current-work-count" data-testid="current-work-count">
                  {formatUpdateCount(visiblePosts.length)}
                </p>
              </div>
              <p className="current-work-subtitle">
                Short updates on my projects and research.
              </p>

              {allTags.length > 0 ? (
                <nav className="current-work-filters" aria-label="Filter updates by topic">
                  <button
                    type="button"
                    className="current-work-filter-button"
                    aria-pressed={activeTag === null}
                    onClick={() => setSelectedTag(null)}
                  >
                    All
                  </button>
                  {allTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      className="current-work-filter-button"
                      aria-pressed={activeTag === tag}
                      onClick={() => setSelectedTag(tag)}
                    >
                      {tag}
                    </button>
                  ))}
                </nav>
              ) : null}
            </section>

            {errors.length > 0 ? (
              <section
                className="current-work-state-card current-work-state-card--error"
                role="alert"
                data-testid="current-work-errors"
              >
                <h2 className="current-work-state-heading">Some update files could not be loaded</h2>
                <ul className="current-work-error-list">
                  {errors.map((err) => (
                    <li key={`${err.sourcePath}-${err.message}`}>
                      {err.sourcePath}: {err.message}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {visiblePosts.length > 0 ? (
              <ol className="current-work-log" data-testid="current-work-feed">
                {visiblePosts.map((post) => (
                  <li key={post.slug}>
                    <Link
                      className="current-work-row"
                      to={`/current-work/${post.slug}`}
                      data-testid="current-work-entry"
                      data-post-slug={post.slug}
                    >
                      <time className="current-work-row-date" dateTime={post.date}>
                        {formatPostDate(post.date)}
                      </time>
                      <span className="current-work-row-title">{post.title}</span>
                      {post.project ? (
                        <span className="current-work-row-project">{post.project}</span>
                      ) : null}
                      <span className="current-work-row-arrow" aria-hidden="true">
                        →
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            ) : (
              <section className="current-work-state-card" data-testid="current-work-empty">
                <h2 className="current-work-state-heading">
                  {activeTag ? `No updates tagged "${activeTag}"` : 'No updates published yet'}
                </h2>
                <p className="current-work-state-text">
                  {activeTag
                    ? 'Clear the topic filter to view all updates.'
                    : 'Project and research updates will appear here as they are published.'}
                </p>
                {activeTag ? (
                  <div className="current-work-state-actions">
                    <button
                      type="button"
                      className="cobalt-secondary-action"
                      onClick={() => setSelectedTag(null)}
                    >
                      Show all updates
                    </button>
                  </div>
                ) : null}
              </section>
            )}
          </>
        )}
      </main>

      <footer className="cobalt-route-footer">
        <span>© {new Date().getFullYear()} {siteContent.profile.name}</span>
      </footer>
    </div>
  )
}

export default CurrentWorkPage
