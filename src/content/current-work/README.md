# Publishing Current Work updates

Every `.md` file in this directory is picked up automatically by the **Current Work** page (`#/current-work`) at build time. You do not need to edit any component or routing files to publish an update.

## How to publish a new update

1. Create a new file named `YYYY-MM-DD-short-slug.md` (for example `2026-12-11-ecc-fault-injection.md`), or copy `_template.md`.
2. Fill in the frontmatter and write the update in standard Markdown:

```markdown
---
title: Short concrete title
date: 2026-12-11
project: Optional project or lab name
tags: [research, systems]
summary: Optional one-line summary shown under the title.
draft: false
---

Write the update in first person with concrete tools, results, dates, or links.
```

3. Commit and push. The page sorts published posts newest-first by `date` and generates a permalink at `#/current-work/<slug>` automatically.

## Frontmatter fields

- `title` (required): Display title of the update.
- `date` (required unless present as `YYYY-MM-DD-` prefix in the filename): Calendar date in `YYYY-MM-DD` format.
- `project` (optional): Short label for the project, lab, or system.
- `tags` (optional): Inline list (`[systems, research]`) or YAML bullet list. Used for the topic filter bar on `#/current-work`.
- `summary` (optional): Short lead sentence displayed above the body.
- `slug` (optional): Overrides the permalink slug derived from the filename.
- `draft` (optional): Set `draft: true` to keep a file in the repository without publishing it on the site.

## Ignored files

- Files starting with `_` (such as `_template.md`) and `README.md` are always ignored by the site.
