import { rawCurrentWorkModules } from './current-work-modules.ts'
import {
  loadCurrentWorkFromModules,
  type CurrentWorkCollection,
  type CurrentWorkLoadError,
  type CurrentWorkPost,
} from './current-work-parser.ts'

export type {
  CurrentWorkCollection,
  CurrentWorkLoadError,
  CurrentWorkPost,
  InlineNode,
  MarkdownBlock,
} from './current-work-parser.ts'

export {
  formatPostDate,
  isValidIsoDate,
  loadCurrentWorkFromModules,
  parseCurrentWorkPost,
  parseFrontmatter,
  parseInlineNodes,
  parseMarkdownBlocks,
  sanitizeHref,
  shouldIgnorePostPath,
} from './current-work-parser.ts'

export const currentWorkCollection: CurrentWorkCollection = loadCurrentWorkFromModules(rawCurrentWorkModules)
export const currentWorkPosts: readonly CurrentWorkPost[] = currentWorkCollection.posts
export const currentWorkErrors: readonly CurrentWorkLoadError[] = currentWorkCollection.errors

export function getCurrentWorkPostBySlug(
  slug: string,
  posts: readonly CurrentWorkPost[] = currentWorkPosts,
): CurrentWorkPost | undefined {
  return posts.find((post) => post.slug === slug)
}
