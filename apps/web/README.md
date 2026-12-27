# Web

Next.js 16 frontend on port 3000.

## Stack

- **UI:** [shadcn/ui](https://ui.shadcn.com/) on Base UI + Tailwind CSS v4
- **Forms:** react-hook-form + Zod (schemas from `@repo/contracts`)
- **Data:** SWR
- **Toasts:** Sonner
- **Font:** Manrope

## Development

```bash
npm run dev          # Dev server
npm run build        # Production build
npm run lint         # ESLint
npm test             # Page tests, no services needed
```

## Tests

Page tests are in `test/`, with Vitest and React Testing Library. `renderPage` from `test/render.tsx` renders a page with a fake API. Give it the replies by method and path, such as `'GET /patients': { patients: [] }`. A request with no reply fails the test. See `test/patients-page.test.tsx` for the pattern.

## Add UI components

```bash
npx shadcn@latest add button
npx shadcn@latest add dialog
```

The shadcn MCP server is also configured in [`.mcp.json`](../../.mcp.json) if you'd rather have your AI assistant install components directly.

## Structure

```
app/
  (authenticated)/  # Routes behind login: dashboard, clinics/[clinicId], settings
  auth/             # Magic-link verification callback
  login/            # Public login
components/
  ui/               # shadcn primitives (don't hand-edit)
  app-sidebar.tsx   # The side menu; its links come from lib/navigation.ts
  app-header.tsx    # Menu button, clinic selector, account menu
  page-header.tsx   # Title at the top of every signed-in page
hooks/              # SWR data hooks (one per resource), and use-active-clinic
lib/                # api.ts, active-clinic, format, swr-provider, utils
test/               # Page tests, renderPage and sample data
proxy.ts            # Auth proxy (cookie checks + redirects)
```

## Conventions

See [`../../AGENTS.md`](../../AGENTS.md) for the full set. Highlights:

- Default to server components; opt in to `'use client'` only when needed.
- All API types come from `@repo/contracts`.
- Protected routes go under `app/(authenticated)/`.
- Form schemas are imported from `@repo/contracts` and passed to `zodResolver`.
