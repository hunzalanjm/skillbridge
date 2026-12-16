# SkillBridge

SkillBridge is an industry–academia progress tracking and alignment platform. This repository contains the initial application foundation; product features are intentionally not implemented yet.

## Requirements

- Node.js 20.9 or later
- npm

## Getting started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Supabase credentials are not required to run the starter. Copy `.env.example` to `.env.local` and add project credentials only when integrating Supabase.

## Available checks

```bash
npm run lint
npm run typecheck
npm run build
```

## Project structure

```text
src/
  app/          App Router routes, layouts, and route-level styles
  components/   Reusable interface components
  features/     Domain modules (auth, learner, mentor, admin, skills, tasks,
                projects, evidence, evaluations, analytics, industry,
                institutions, notifications, and reports)
  lib/          Shared integrations and libraries
  hooks/        Reusable React hooks
  types/        Shared TypeScript types
  utils/        Small shared utilities
  constants/    Application-wide constants
  config/       Application configuration
  styles/       Shared styles
public/         Static assets
docs/           Project documentation
```

Feature-specific code should live with its domain under `src/features/`. App Router files should compose feature modules and shared components rather than accumulating business logic in route files.

## Supabase

The Supabase SDK and an opt-in client factory are prepared in `src/lib/supabase/`. The factory reads `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` only when explicitly called; no network connection is made by the starter itself.
