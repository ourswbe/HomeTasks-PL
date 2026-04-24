# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.

## HomeTasks Application

Russian-language homework platform with pink/magenta theme. Three roles:
- **ADMIN**: distributes registered students into classes, assigns teachers + subject to classes, manages users
- **TEACHER**: chooses subject at registration, creates tasks (text answer or multiple-choice tests), grades submissions
- **STUDENT**: views assigned tasks, submits answers, sees grades and feedback

### Architecture

- `artifacts/api-server` — Express 5 + Drizzle, port 8080, paths=["/api"]
- `artifacts/hometasks` — React + Vite + wouter + TanStack Query + shadcn/ui, port via `PORT` env, base="/"
- Shared via `@workspace/db`, `@workspace/api-zod`, `@workspace/api-client-react`
- Session auth via `express-session` with `SESSION_SECRET` (cookie, sameSite=lax, httpOnly)
- Frontend uses `credentials:include` patched into `window.fetch` in `lib/queryClient.ts`

### Key files

- API: `src/routes/{auth,admin,classes,subjects,tasks,index}.ts`, `src/lib/{session,auth,subjects}.ts`
- Web: `src/App.tsx`, `src/lib/{queryClient,auth-context,format}.ts`, `src/components/AppShell.tsx`
- Pages: `login`, `register`, `dashboard`, `classes`, `class-detail`, `users`, `tasks`, `task-new`, `task-detail`

### Default admin

`admin@hometasks.local` / `admin123` (seeded via SQL)

### Subjects

15 RU subjects in `src/lib/subjects.ts` (Математика, Физика, Химия, ...)

