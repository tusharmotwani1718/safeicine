## Overview

We are building "Safeicine", a health-tech project for an 8 hour hackathon.

This is being built to solve this problem: "In India, one patient often carries prescriptions from 3 doctors, bought at 3 pharmacies
under different brand names. Duplicate salts and dangerous combinations go unnoticed, especially for
elderly patients."

Combinations from different prescriptions can be risky, which go unnoticed while maintaining multiple prescriptions from different pharamecies or doctors.


## Features

These are the features we mainly have to build for:

Must-haves (the working product is judged on these)
- Take photos of one or more prescriptions (printed and handwritten) and extract each medicine: brand, strength, dose and frequency.
- Map every Indian brand name to its salt(s) (e.g. Dolo 650 → paracetamol 650 mg) and detect duplicate salts across prescriptions.
- Flag drug–drug interactions and daily-dose limits exceeded (e.g. total paracetamol over 4 g/day), with severity and a plain-language reason.
- Never guess: when an extraction is uncertain, show the crop of the image and ask the user to confirm instead of silently picking.
- Produce a daily medicine schedule in Hindi + English, with a voice read-out in Hindi.
- Optional Personalised suggestions as per the patient context and details.

We will build the features one at a time instead of all in one go.


## Getting details from Prescription Uploads:

To fetch the details from Prescription Uploads, we will be using Open AI vision model. For each extracted prescritpion, we should have important details like structured data for each prescription, covering the following:

Field	Example
Hospital name	ABC Dental Hospital
Specialization	Dentistry
Prescription date	15 December 2026
Patient age	72
Diagnosis, if written	Dental infection
Raw medicine name	D?lo 650
Possible interpreted name	Dolo 650
Strength	650 mg
Dosage form	Tablet
Quantity per administration	1 tablet
Frequency	1-0-1
Duration	5 days
Food instructions	After food
Raw prescription text	Original transcribed line
Uncertain fields	Medicine name
Image region	Bounding box or line reference
Every missing field should be nullable.

For example, if the doctor has not written whether the medicine should be taken before or after food, the LLM must return null, not infer a common instruction.

Also, preserve both the raw extracted text and the interpreted value. This will be extremely helpful for debugging and displaying evidence to patients.

Also, we must get the prescription details reviewed from the user, once extarcted and allow the user to edit the details too. Like each medicine name or dose the user can edit individually also.

For each medicine name extracted, we will search the name in the medicine database we have (explained below), and generate a confidence score for each extracted detail.

We will be searching the medicine by:

Search for candidates using:
- Case-insensitive exact matching.
- Normalized brand names.
- Fuzzy string similarity.
- Strength matching.
- Dosage form matching.

and using contextual ranking for our results.

For example:
Tab. Dol? 650 is ambigous extracted text

Database candidates
Dolo 650
Ingredient: Paracetamol · 650 mg
Strong candidate

Dolo 500
Ingredient: Paracetamol · 500 mg
Strength mismatch

### Confidence Score of Extractions

The extractions should have a divided confidence score rather than a unified one.

- Medicine name Dolo 65
65%

- Strength 650 mg
98%

- Dose quantity 1 tablet
92%

- Frequency Twice daily
42%

For now, avoid showing the crop area of image prescription in case of uncertainity, we will include them later.

also, when the extraction is uncertain, the user should see a list of options for review:

दवा का सही नाम चुनें
Confirm the medicine name using the medicine strip or packaging.
Dolo 650 — Paracetamol 650 mg
Dolo 500 — Paracetamol 500 mg
पता नहीं / Not sure

दिन में कितनी बार? / Frequency
Once daily / एक बार
Twice daily / दो बार
Three times daily / तीन बार
Not sure / पता नहीं

The most important option here is "I don't know."

Never force the patient to select one of the candidates.



## Medicine Database

Instead of relying on the LLM to decide what could be the correct possible name for extracted medicine text, we can run the search through our database which contains the medicine names generally used in India.

This is A_to_Z_Medicine dataset imported from kaggle to our supabase db.

We have three main tables containing the medicine data

ingredients, medicines and medicine_ingredients.


### Why using ingredient and medicine_ingredients as separate tables:

The idea is to treat an ingredient as a separate entity with its own unique ID.


Table 1: medicines
Stores the pharmaceutical products available under different brand names.
id	brand_name	dosage_form
1	Dolo 650	Tablet
2	Crocin 650	Tablet
3	Combiflam	Tablet
4	Dolo 500	Tablet


Table 2: ingredients
Stores the unique active ingredients in your system.
id	canonical_name	aliases
101	Paracetamol	Acetaminophen
102	Ibuprofen	—
103	Metformin	—
104	Warfarin	—


Notice that Paracetamol exists only once, regardless of how many pharmaceutical products contain it.


Table 3: medicine_ingredients
This is the junction table that establishes the many-to-many relationship and stores strength information.
medicine_id (FK)	ingredient_id (FK)	strength_mg
1	101	650
2	101	650
3	102	400
3	101	325
4	101	500


**Why is strength stored in the junction table?**
Because strength is neither an independent property of the medicine nor an independent property of the ingredient.

Paracetamol does not inherently have a strength of 650 mg.

Dolo 650 contains 650 mg of paracetamol, while Dolo 500 contains 500 mg of paracetamol.

Similarly, Combiflam contains different strengths of two ingredients.

Strength describes the quantity of a particular ingredient within a particular pharmaceutical product.

## Deciding the risky combination

We have also loaded the risky combinations in our table drug_interactions. We have used DDInter 2.0 medical datasets to load the risky interactions.

The only problem here is this dataset contains the risky combination along with the severity level, but not the reason. We will figure out later a way to resolve the reason.

You can check the strcuture of all these tables in the migration file databases/001_medical_catalog.sql


## Maximum Daily dose detection

We have a separate collection of sourced dosage-limit rules named as ingredient_dose_limits.

Each rule should contain the ingredient, maximum amount, time period, applicable population, route and source.

For the MVP, we curate rules for a limited set of common ingredients rather than trying to automatically derive dose limits for thousands of medicines using an LLM.


We can then show to the patient something like:
"The FDA states a general maximum of 4,000 mg of paracetamol in 24 hours from all sources for adults and those aged 12 and older. Individual limits may be lower depending on patient characteristics, liver health and product instructions."

What if the frequency is unknown?
Do not calculate it as zero.

Return unable to assess daily dose.


## Check for active prescriptions only

Active medication reconciliation
Imagine a patient uploads three prescriptions:
Prescription	Date	Treatment duration
Doctor A	December 1	5 days
Doctor B	December 10	30 days
Doctor C	December 15	7 days
Should the application assume that the patient is still taking all the medicines prescribed by Doctor A?

No.

Otherwise, you will generate unnecessary duplicate and interaction warnings between medicines the patient no longer takes.

Before running the safety engine, ask the patient or caregiver to confirm the current medication list.
Which medicines are you currently taking?
आप अभी कौन-सी दवाएँ ले रहे हैं?

[ ] Prescription 1
1 December · 5-day course

[x] Prescription 2
10 December · 30-day course

[x] Prescription 3
15 December · 7-day course


Also allow users to manually add an over-the-counter medicine that wasn't included in their prescriptions


## Medicine Schedule in Hindi and English

The schedule should be generated programmatically from verified prescription instructions.

Recognize common frequency patterns, while keeping ambiguous abbreviations for manual confirmation.

Prescription notation	Potential interpretation
1-0-0	Morning
0-1-0	Afternoon
0-0-1	Night
1-0-1	Morning and night
1-1-1	Morning, afternoon and night
BD	Twice daily
TDS	Three times daily
SOS	As needed


BD doesn't necessarily mean morning and night in every prescription. Similarly, an instruction such as every eight hours should preserve the required interval rather than being converted into arbitrary meal-based slots.


## What our queries say

I have added the data from the datasets to our supabase db, here are some executed queries and their results:

Query:
SELECT 'ingredients' AS table_name, COUNT(*)
FROM medical.ingredients

UNION ALL

SELECT 'medicines', COUNT(*)
FROM medical.medicines

UNION ALL

SELECT 'medicine_ingredients', COUNT(*)
FROM medical.medicine_ingredients

UNION ALL

SELECT 'drug_interactions', COUNT(*)
FROM medical.drug_interactions;

Result:
| table_name           | count  |
| -------------------- | ------ |
| ingredients          | 2775   |
| medicines            | 253973 |
| medicine_ingredients | 366144 |
| drug_interactions    | 160235 |


Query:
SELECT
    m.name AS medicine,
    i.name AS ingredient,
    mi.strength_value,
    mi.strength_unit,
    mi.basis_value,
    mi.basis_unit
FROM medical.medicines m
JOIN medical.medicine_ingredients mi
    ON m.id = mi.medicine_id
JOIN medical.ingredients i
    ON mi.ingredient_id = i.id
WHERE m.id = 1;

Result:
| medicine                 | ingredient      | strength_value | strength_unit | basis_value | basis_unit |
| ------------------------ | --------------- | -------------- | ------------- | ----------- | ---------- |
| Augmentin 625 Duo Tablet | Amoxycillin     | 500            | mg            | 1           | tablet     |
| Augmentin 625 Duo Tablet | Clavulanic acid | 125            | mg            | 1           | tablet     |


Query:
SET search_path = medical, extensions, public;

SELECT
    id,
    name,
    similarity(
        normalized_name,
        'augmentn 625 tablet'
    ) AS score
FROM medical.medicines
WHERE normalized_name % 'augmentn 625 tablet'
ORDER BY score DESC
LIMIT 10;

Result:
| id    | name                     | score    |
| ----- | ------------------------ | -------- |
| 1     | Augmentin 625 Duo Tablet | 0.666667 |
| 2543  | Augmin 625 Tablet        | 0.652174 |
| 7035  | Augduo 625 Tablet        | 0.583333 |
| 9063  | Augmin 625 LB Tablet     | 0.576923 |
| 13799 | Augliff 625 Tablet       | 0.56     |
| 7043  | Auglife 625 Tablet       | 0.56     |
| 3161  | AC 625 Tablet            | 0.545455 |
| 2531  | Austomentin 625 Tablet   | 0.535714 |
| 4734  | ACL 625 Tablet           | 0.521739 |
| 16140 | Acp 625 Tablet           | 0.521739 |



## Auth

We must also add auth with supabase (normal: email, password with no email verification), this will help us to collect and store user specific details which we will be using for patient specific checks later.


## Tech Stack:

We are using Next JS, TypeScript, ShadCN, Tailwind, Supabase and Bun for this project
