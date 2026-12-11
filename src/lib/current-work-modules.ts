// Vite auto-discovers every Markdown update in src/content/current-work/ at build time.
// Files starting with `_` (such as `_template.md`) and `README.md` are excluded from the bundle.
export const rawCurrentWorkModules: Record<string, string> = import.meta.glob<string>(
  [
    '../content/current-work/*.md',
    '!../content/current-work/_*.md',
    '!../content/current-work/README.md',
  ],
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
)
