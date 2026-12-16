// Exact spelling variants and synonyms only. Never strip salts or hydrates.
const groups = [
  { name: "Paracetamol", canonical: "paracetamol", alias: "acetaminophen" },
  { name: "Aspirin", canonical: "aspirin", alias: "acetylsalicylic acid" },
  { name: "Amoxicillin", canonical: "amoxicillin", alias: "amoxycillin" },
  {
    name: "Aluminium hydroxide",
    canonical: "aluminium hydroxide",
    alias: "aluminum hydroxide",
  },
];

const names = new Map(
  groups.flatMap((group) => [
    [group.canonical, group],
    [group.alias, group],
  ]),
);

export function canonicalIngredient(name: string, normalized: string) {
  const match = names.get(normalized);
  return match
    ? { name: match.name, normalizedName: match.canonical }
    : { name, normalizedName: normalized };
}
