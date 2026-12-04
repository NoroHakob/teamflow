# teamflow

B2B SaaS app.

## Stack

- Next.js 16.5 (App Router) + TypeScript
- Tailwind CSS v4 (via `@tailwindcss/turbopack`, no PostCSS config)
- shadcn/ui (Radix UI, Vega preset) + Lucide icons
- Inter font

## Getting started

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev
```

## Scripts

| Script              | Description                      |
| ------------------- | -------------------------------- |
| `npm run dev`       | Start the dev server             |
| `npm run build`     | Production build                 |
| `npm run start`     | Run the production build         |
| `npm run lint`      | Run ESLint                       |
| `npm run typecheck` | Type-check with `tsc --noEmit`   |
