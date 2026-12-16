# Safeicine

Two Next.js App Router apps in a Bun Turborepo. Both use Tailwind CSS v4 and share a shadcn/ui theme in `packages/ui`.

```sh
bun install
bun run dev
```

- [Web](http://localhost:3001)
- [Docs](http://localhost:3000)

Run `bun run build`, `bun run lint`, or `bun run check-types` from the root to check all workspaces.

Add a shadcn component from either app. The CLI puts shared components in `packages/ui/src/components`. See the [shadcn monorepo guide](https://ui.shadcn.com/docs/monorepo).

```sh
cd apps/web
bunx --bun shadcn@4.24.1 add button
```

Import shared components with paths such as `@repo/ui/components/button`.
