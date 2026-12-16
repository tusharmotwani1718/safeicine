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

## Prescription extraction

Apply `database/005_prescription_extraction.sql` to the Supabase project. Set `OPENAI_API_KEY` in `apps/web/.env.local` and restart the web app. Set `OPENAI_MODEL` if you want to configure a different image-capable model that supports Structured Outputs. The default is `gpt-5.4-mini`.

Open a saved upload and select **Extract details**. The server sends each photo to OpenAI for transcription and saves the result with that photo. You can correct extracted fields and leave uncertain values blank. Saved reviews are stored alongside the original transcription.

## Medicine catalog search

Apply `database/006_medicine_catalog_search.sql` after the catalog and search-index migrations. Within a prescription review, select **Find catalog matches** on a medicine to see candidates and active ingredients. The search uses the current name, strength, and dosage form from that row. Matches are suggestions for review.

Apply `database/007_prescription_verification.sql` to save verification choices. For each medicine, confirm the catalog match and the written name, strength, quantity per dose, and frequency separately, or choose **Not sure**. Select **Save review** to store the choices. Editing a confirmed value clears that confirmation. Editing the name, strength, or dosage form also clears the catalog match for that medicine.

## Current medicines

Apply `database/008_current_medications.sql` after the prescription verification migration. From the dashboard, open **Current medicines**, record whether each prescription medicine is still being taken, and add any over-the-counter or other missing medicines. Choose **Not sure** if a status is unresolved. Select **Confirm current list** after reviewing the available rows. Changes to medicines or their status reopen the list for confirmation.

## Catalog imports and safety demo data

For a fresh catalog, apply `database/001_medical_catalog.sql`, then run the normalization scripts in order and import the generated CSVs:

```sh
bun scripts/normalize-ddinter.ts
bun scripts/normalize-medicines.ts
bun scripts/validate.ts
psql "$DATABASE_URL" -f scripts/ingest.sql
```

Apply the remaining migrations in order. For a catalog that already contains medicine data, apply migrations `009` and `010` directly. The alias migration keeps the DDInter-linked ingredient IDs, records the retired aliases, and updates the references without altering each product’s original composition text.

[Safety demo cases](demo/safety-cases.json) contains synthetic inputs and expected results for a paracetamol duplicate and dose flag, an interaction involving a combination tablet, and a rifampicin interaction that drops out when it is no longer marked as Taking. Migration `010` stores the India-specific Crocin Advance dose reference and the two sourced interaction explanations. The Crocin reference applies to that formulation and the stated population.

## Workspace commands

Run `bun run build`, `bun run lint`, or `bun run check-types` from the root to check all workspaces.

Add a shadcn component from either app. The CLI puts shared components in `packages/ui/src/components`. See the [shadcn monorepo guide](https://ui.shadcn.com/docs/monorepo).

```sh
cd apps/web
bunx --bun shadcn@4.24.1 add button
```

Import shared components with paths such as `@repo/ui/components/button`.
