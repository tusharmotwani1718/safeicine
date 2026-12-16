# Safeicine

Two Next.js App Router apps in a Bun Turborepo. Both use Tailwind CSS v4 and share a shadcn/ui theme in `packages/ui`.

```sh
bun install
bun run dev
```

- [Web](http://localhost:3001)
- [Docs](http://localhost:3000)

## Supabase Auth

Copy `apps/web/.env.example` to `apps/web/.env.local` and fill in the project URL and publishable key from the Supabase Connect dialog. In the project's Auth settings, enable email sign-ups and turn off **Confirm email** for the hackathon flow. See the [Supabase Auth settings guide](https://supabase.com/docs/guides/auth/general-configuration).

Visit [the web app](http://localhost:3001) to create an account and open the protected dashboard. Restart the dev server after editing the environment file.

For migrations or catalog imports with `psql`, the root `.env.example` shows the `DATABASE_URL` format. Keep the real connection string in your local `.env`.

## Prescription uploads

Apply `database/003_prescription_uploads.sql` and `database/004_prescription_photo_count.sql` in order to the same Supabase project used for Auth. Run each pending migration in the Supabase SQL Editor or with `psql`. The migrations set up the private `prescription-images` bucket and the saved-uploads table.

From the signed-in dashboard, choose or take one or more JPEG, PNG, or WebP photos, up to 6 MB each. The app sends each photo separately and saves them together in one upload. Saved uploads can be reopened from the dashboard.

## Workspace commands

Run `bun run build`, `bun run lint`, or `bun run check-types` from the root to check all workspaces.

Add a shadcn component from either app. The CLI puts shared components in `packages/ui/src/components`. See the [shadcn monorepo guide](https://ui.shadcn.com/docs/monorepo).

```sh
cd apps/web
bunx --bun shadcn@4.24.1 add button
```

Import shared components with paths such as `@repo/ui/components/button`.
