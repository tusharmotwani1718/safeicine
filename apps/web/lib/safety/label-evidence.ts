import { z } from "zod";

const labelEndpoint = "https://api.fda.gov/drug/label.json";
const approvedApplication = /^(NDA|ANDA|BLA)\d+$/;
const ingredientName = /^[a-z0-9][a-z0-9 -]{0,99}$/;
const maximumLabels = 2;
const passageLimit = 5000;

// Include the catalog's verified synonyms and PubChem CID 135398735 (rifampin).
const aliases = new Map([
  ["paracetamol", "acetaminophen"],
  ["aspirin", "acetylsalicylic acid"],
  ["amoxicillin", "amoxycillin"],
  ["aluminium hydroxide", "aluminum hydroxide"],
  ["rifampicin", "rifampin"],
]);

const sections = {
  drug_interactions: "Drug interactions",
  contraindications: "Contraindications",
  warnings: "Warnings",
  warnings_and_cautions: "Warnings and precautions",
  dosage_and_administration: "Dosage and administration",
  dosage_forms_and_strengths: "Dosage forms and strengths",
  use_in_specific_populations: "Use in specific populations",
} as const;

const interactionSections = [
  "drug_interactions",
  "contraindications",
  "warnings_and_cautions",
  "warnings",
] as const;
const doseSections = [
  "dosage_and_administration",
  "dosage_forms_and_strengths",
  "use_in_specific_populations",
] as const;
type Section = keyof typeof sections;

const strings = z.array(z.string()).optional();
const labelSchema = z.object({
  id: z.uuid(),
  set_id: z.uuid(),
  version: z.string().optional(),
  effective_time: z.string().regex(/^\d{8}$/),
  openfda: z.object({
    application_number: z.array(z.string()),
    brand_name: strings,
    substance_name: z.array(z.string()),
    route: z.array(z.string()).min(1),
  }),
  drug_interactions: strings,
  contraindications: strings,
  warnings: strings,
  warnings_and_cautions: strings,
  dosage_and_administration: strings,
  dosage_forms_and_strengths: strings,
  use_in_specific_populations: strings,
});
type Label = z.infer<typeof labelSchema>;

type LabelPassage = {
  section: (typeof sections)[Section];
  text: string;
  excerpt: boolean;
};

type LabelEvidence = {
  documentId: string;
  setId: string;
  version: string | null;
  effectiveDate: string;
  url: string;
  product: string;
  activeIngredient: string;
  routes: string[];
  passages: LabelPassage[];
};

export type EvidenceResult = {
  provider: "openFDA";
  jurisdiction: "US";
  applicability: "requires_review";
  status: "found" | "partial" | "not_found" | "unavailable";
  labels: LabelEvidence[];
};

function normalize(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function ingredientNames(ingredient: string) {
  const name = normalize(ingredient);
  const alias = aliases.get(name);
  if (alias) return [name, alias].sort();
  for (const [canonical, alternative] of aliases) {
    if (name === alternative) return [name, canonical].sort();
  }
  return ingredientName.test(name) ? [name] : [];
}

export function mentionsIngredient(text: string, ingredient: string) {
  const names = ingredientNames(ingredient);
  return (
    names.length > 0 &&
    new RegExp(`\\b(?:${names.join("|")})\\b`, "i").test(text)
  );
}

async function findLabels(names: string[]): Promise<Label[] | null> {
  if (!names.length) return [];
  const substances = names
    .map((name) => `openfda.substance_name.exact:"${name.toUpperCase()}"`)
    .join(" OR ");
  const url = new URL(labelEndpoint);
  url.searchParams.set(
    "search",
    `(${substances}) AND openfda.application_number:(NDA* OR ANDA* OR BLA*)`,
  );
  url.searchParams.set("limit", "8");
  const key = process.env.OPENFDA_API_KEY?.trim();

  try {
    const response = await fetch(url, {
      headers: key ? { Authorization: `Basic ${btoa(`${key}:`)}` } : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(4000),
      next: { revalidate: 24 * 60 * 60 },
    });
    if (response.status === 404) {
      const body = await response.json();
      return body?.error?.code === "NOT_FOUND" ? [] : null;
    }
    if (!response.ok) return null;

    const body = await response.json();
    if (!Array.isArray(body?.results)) return null;

    const labels: Label[] = [];
    for (const item of body.results as unknown[]) {
      const parsed = labelSchema.safeParse(item);
      if (!parsed.success) continue;
      const { openfda } = parsed.data;
      if (
        openfda.substance_name.length === 1 &&
        openfda.substance_name.every((name) =>
          names.includes(normalize(name)),
        ) &&
        openfda.application_number.some((number) =>
          approvedApplication.test(number),
        )
      ) {
        labels.push(parsed.data);
      }
    }
    return labels;
  } catch {
    return null;
  }
}

function labelPassages(
  label: Label,
  keys: readonly Section[],
  mention?: RegExp,
): LabelPassage[] {
  const passages: LabelPassage[] = [];
  for (const key of keys) {
    const text = label[key]?.join("\n\n").trim();
    if (!text) continue;
    const match = mention?.exec(text);
    if (mention && !match) continue;
    const start = Math.min(
      Math.max(0, (match?.index ?? 0) - passageLimit / 2),
      Math.max(0, text.length - passageLimit),
    );
    passages.push({
      section: sections[key],
      text: text.slice(start, start + passageLimit),
      excerpt: text.length > passageLimit,
    });
  }
  return passages;
}

function selectEvidence(
  labels: Label[],
  getPassages: (label: Label) => LabelPassage[],
) {
  const selected: LabelEvidence[] = [];
  const seen = new Set<string>();
  for (const label of labels) {
    const passages = getPassages(label);
    if (!passages.length) continue;
    const signature = passages.map(({ text }) => text).join("\n\n");
    if (seen.has(label.set_id) || seen.has(signature)) continue;
    seen.add(label.set_id);
    seen.add(signature);
    const { openfda } = label;
    selected.push({
      documentId: label.id,
      setId: label.set_id,
      version: label.version ?? null,
      effectiveDate: label.effective_time.replace(
        /^(\d{4})(\d{2})(\d{2})$/,
        "$1-$2-$3",
      ),
      url: `https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${label.set_id}`,
      product:
        openfda.brand_name?.join(" / ") || openfda.substance_name.join(", "),
      activeIngredient: openfda.substance_name.join(", "),
      routes: openfda.route,
      passages,
    });
    if (selected.length === maximumLabels) break;
  }
  return selected;
}

function evidenceResult(
  labels: LabelEvidence[],
  failed: boolean,
): EvidenceResult {
  let status: EvidenceResult["status"] = labels.length ? "found" : "not_found";
  if (failed) status = labels.length ? "partial" : "unavailable";
  return {
    provider: "openFDA",
    jurisdiction: "US",
    applicability: "requires_review",
    status,
    labels,
  };
}

export async function retrieveInteractionEvidence(
  ingredients: [string, string],
) {
  const first = ingredientNames(ingredients[0]);
  const second = ingredientNames(ingredients[1]);
  if (!first.length || !second.length) return evidenceResult([], false);

  // Query each ingredient independently, then match the counterpart locally.
  const [firstLabels, secondLabels] = await Promise.all([
    findLabels(first),
    findLabels(second),
  ]);
  const mentions = (names: string[]) =>
    new RegExp(`\\b(?:${names.join("|")})\\b`, "i");
  const mentionFirst = mentions(first);
  const mentionSecond = mentions(second);
  const fromFirst = selectEvidence(firstLabels ?? [], (label) =>
    labelPassages(label, interactionSections, mentionSecond),
  );
  const fromSecond = selectEvidence(secondLabels ?? [], (label) =>
    labelPassages(label, interactionSections, mentionFirst),
  );
  return evidenceResult(
    [...fromFirst.slice(0, 1), ...fromSecond, ...fromFirst.slice(1)].slice(
      0,
      maximumLabels,
    ),
    firstLabels === null || secondLabels === null,
  );
}

export async function retrieveDoseEvidence(
  ingredient: string,
  knownRoute: string | null,
) {
  const labels = await findLabels(ingredientNames(ingredient));
  const relevant = selectEvidence(labels ?? [], (label) => {
    if (
      knownRoute &&
      !label.openfda.route.some(
        (route) => normalize(route) === normalize(knownRoute),
      )
    ) {
      return [];
    }
    if (!label.dosage_and_administration?.some((text) => text.trim())) {
      return [];
    }
    return labelPassages(label, doseSections);
  });
  return evidenceResult(relevant, labels === null);
}
