// Spelling/synonym mappings only. No automatic salt stripping.
// Opt-in after verifying these against a reliable drug terminology source.
export const aliases: Record<string, string> = {
  'paracetamol': 'acetaminophen',
  'amoxycillin': 'amoxicillin',
  'aspirin': 'acetylsalicylic acid',
  'aluminium hydroxide': 'aluminum hydroxide',
};
