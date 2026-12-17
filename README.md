# Safeicine

Two Next.js App Router apps in a Bun Turborepo. Both use Tailwind CSS v4 and share shadcn/ui components in `packages/ui`. Customize the web app's theme directly in `apps/web/app/globals.css`.

## Local development

Use Bun 1.4.5 or later and a Supabase project for Auth, Storage, and the medicine catalog. The extraction workflow also needs an OpenAI API key. If you already have a configured Supabase project with the catalog and migrations through `012`, you can connect to it from your local web app.

1. Run `bun install` from the repository root.
2. For a fresh checkout, copy [`apps/web/.env.example`](apps/web/.env.example) to `apps/web/.env.local`. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the same Supabase project. Set `OPENAI_API_KEY` for prescription extraction. The optional `OPENAI_MODEL` overrides the default `gpt-5.4-mini` and must support image input and Structured Outputs.
3. In Supabase Auth, enable email sign-ups and turn off **Confirm email** for the hackathon test flow. For a new project, also follow [Fresh Supabase setup](#fresh-supabase-setup). [Supabase Auth settings](https://supabase.com/docs/guides/auth/general-configuration)
4. From the repository root, run `bun run dev`. Open [Web](http://localhost:3001) and create a test account, or open [Docs](http://localhost:3000). Restart the dev server after editing the environment file.

To start only the web app, run `bun run dev` from `apps/web`.

## Fresh Supabase setup

Install the PostgreSQL client (`psql`). From the Supabase **Connect** panel, copy the direct connection string or use **Session pooler** if your network requires IPv4. Export it as `DATABASE_URL` in the terminal that will run the import. The [root environment template](.env.example) shows the format. Use the same project as the web app's URL and key. [Supabase psql guide](https://supabase.com/docs/guides/database/psql)

The source CSVs are kept outside Git. Place them at these paths before importing:

| Source file                                                                                                                                                      | Local path                                                                       |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `A_Z_medicines_dataset_of_India.csv` from [Kaggle's A-Z Medicine Dataset of India](https://www.kaggle.com/datasets/shudhanshusingh/az-medicine-dataset-of-india) | `datasets/raw/kaggle_medicines.csv`                                              |
| `ddinter_downloads_code_A.csv` and the matching files for **B, D, H, L, P, R, V** from [DDInter 2.0 downloads](https://ddinter2.scbdd.com/download/)             | `datasets/raw/ddinter/code_A.csv`, `code_B.csv`, and so on in the same directory |

Run the following from the repository root against an empty Supabase project. The import uses the CSVs generated in `datasets/normalized/`.

```sh
(
  set -e
  : "${DATABASE_URL:?Export the Supabase Postgres connection string first}"

  psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f database/001_medical_catalog.sql
  bun scripts/normalize-ddinter.ts
  bun scripts/normalize-medicines.ts
  bun scripts/validate.ts
  psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f scripts/ingest.sql

  for migration in database/00[2-9]_*.sql database/01[0-2]_*.sql; do
    psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f "$migration"
  done
)
```

For an existing project, apply only the missing migrations in numerical order. Migration `009` standardizes ingredient aliases, `010` adds the demo dose reference and interaction explanations, [`011`](database/011_safety_engine_catalog.sql) exposes the catalog data used by the safety check, and [`012`](database/012_patient_profiles.sql) adds the private patient health questionnaire.

## Test the web workflow

On the signed-in dashboard, open **Patient profile** to enter and save the optional health questionnaire. Reopen it to check that your answers were retained.

1. On the signed-in dashboard, choose one or more synthetic prescription photos and click **Save photos**. Use JPEG, PNG, or WebP files up to 6 MB each. Reopen the batch under **Saved uploads**.
2. Click **Extract details**. OpenAI transcribes each photo. Compare the output with the photo, correct any errors, and select **Find catalog matches**. Confirm the matching product and the written name, strength, quantity per dose, and frequency separately. Choose **Not sure** for uncertain fields. Click **Save review**. Editing a verified value clears its confirmation. Editing the name, strength, or dosage form also clears the catalog match.
3. Open **Current medicines**, set the status for each prescription medicine, and use **Add a medicine** for any other medicines. Select **Confirm current list**. Changes to medicines or their status reopen the list for confirmation.
4. Click **Check medication safety**. The adult dose check uses the saved age, liver and kidney answers, and clinician-set limits where available. Answer any follow-up questions and rerun the check. Use the [profile-aware demo walkthrough](#profile-aware-safety-demo) or the [original synthetic cases](demo/safety-cases.json) for sample results.
5. Open **View daily schedule** from the confirmed Current medicines list. The [dedicated schedule page](http://localhost:3001/dashboard/schedule) shows all medicines marked Taking, including entries that still need review. For an interval such as `every 8 hours`, enter a **Confirmed start time** and click **Show times**. Click **Listen in Hindi**, then **Stop audio**. Playback requires an [on-device Hindi voice](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService).

To review the evidence behind an interaction or dose finding, click **Explain finding** within the safety results. Select **Use my saved health profile for explanations** first to include relevant context from the questionnaire. The dose check reads its applicability answers from the signed-in profile independently of this setting.

### Profile-aware safety demo

Use a fresh test account so unrelated medicine entries and pending prescription reviews stay out of the check. The amounts below are synthetic test inputs.

1. **Applicable adult label.** Save age **45** and answer **No** for kidney disease, liver disease and clinician-set medication or dose limits. In **Current medicines**, use **Add a medicine** and confirm each exact catalog match. Set both medicines to **Taking**, with dosage form **Tablet** and quantity **1 tablet**. Enter **Dolo 650 Tablet**, strength **650 mg**, frequency **3 times daily**, and **Crocin Advance Tablet**, strength **500 mg**, frequency **5 times daily**. Click **Confirm current list**, then **Check medication safety**. Expect a duplicate Paracetamol finding and **Above the label reference**, with a test total of **4,450 mg in 24 hours** against the **4,000 mg** Crocin Advance adult label reference. The saved-profile notice appears without an age or health follow-up question. [Crocin Advance product leaflet](https://www.crocin.com/content/dam/cf-consumer-healthcare/panadol/en_in/adult/productshots/pdfs/Crocin-advance-Product-Info.pdf#page=1)
2. **Individual review.** Keep those medicine entries and change **Kidney disease** to **Yes** in **Patient profile**. Save and run the safety check again. Expect the duplicate finding and **Couldn’t assess** with an individual-review message and the product label link in the 24-hour dose section.
3. **Flag with insufficient evidence.** Set **Crocin Advance Tablet** to **Not taking**, leave **Dolo 650 Tablet** as **Taking**, and add **Cetzine Tablet** (**10 mg**, **Tablet**) as **Taking**. Select its exact catalog match. Reconfirm the list, run the safety check and click **Explain finding** for **Paracetamol + Cetirizine**. Expect **Severity unknown** and a warning to consult a doctor or pharmacist. If the label lookup finds no supporting passage, the explanation reports insufficient evidence and the flag stays visible. Public label coverage can change. [openFDA drug labeling](https://open.fda.gov/apis/drug/label/)

## Medication safety evidence

The signed-in `POST /api/medications/safety` endpoint accepts an optional `evidence` field alongside its existing `snapshot` and `patient` fields. Request one catalog interaction using `{ "kind": "interaction", "ingredients": ["Apixaban", "Rifampicin"] }` or one identified ingredient using `{ "kind": "dose", "ingredient": "Paracetamol" }`. Use the ingredient names from the safety check or medicine catalog. The requested finding must belong to the confirmed current list.

The response adds U.S. label references with DailyMed links, label versions and selected passages. An interaction passage names the other ingredient and requires review to determine what the label says about the combination. Dose passages require review for the specific product, indication and patient. The evidence status describes lookup coverage. The existing safety findings remain in effect. [openFDA drug labeling](https://open.fda.gov/apis/drug/label/)

The lookup sends individual catalog ingredient names to openFDA and filters for the other ingredient locally. Set the optional server-side `OPENFDA_API_KEY` in `apps/web/.env.local` for higher request quotas. [openFDA API limits](https://open.fda.gov/apis/authentication/)

For an explanation, add `"explain": { "useProfile": false }` to the same evidence request. Set `useProfile` to true only when the patient selects it. The server sends the catalog finding and source passages to OpenAI. With the patient’s selection, it also includes confirmed health factors such as kidney disease or a broad age group. The request excludes account identifiers, photos, free-text profile answers and lab measurements. The Responses API request uses `store: false`. Set `OPENAI_SAFETY_MODEL` to override the default `gpt-5.4-mini` using a model that supports Structured Outputs. [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data)

The app validates the model’s source selection and renders predefined explanation text. Missing or conflicting evidence leaves the catalog flag in place and directs the patient to a doctor or pharmacist. The dose checker uses the existing applicable product-label rules for numeric comparisons. U.S. product labels are reference material for review. [openFDA drug labeling](https://open.fda.gov/apis/drug/label/)

When the API evaluates a stored dose rule, it resolves the applicability answers against the signed-in profile. Missing saved answers can be confirmed with the request’s `patient` fields. Contradictory answers require review and a fresh check. A positive kidney, liver or clinician-set limit answer puts the patient outside this adult dose reference. Profile read failures withhold the numeric comparison.

## Workspace commands

Run `bun run build`, `bun run lint`, or `bun run check-types` from the root to check all workspaces. Run `bun test apps/web/lib/medications apps/web/lib/profile apps/web/lib/safety` for the schedule, Hindi read-out, profile validation, dose applicability, and label evidence tests.

Add a shadcn component from either app. The CLI puts shared components in `packages/ui/src/components`. See the [shadcn monorepo guide](https://ui.shadcn.com/docs/monorepo).

```sh
cd apps/web
bunx --bun shadcn@4.24.1 add button
```

Import shared components with paths such as `@repo/ui/components/button`.
