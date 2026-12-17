import type { PatientProfileValues } from "@/lib/profile/schema";
import type {
  DoseContext,
  DoseContextIssue,
  DoseQuestion,
  DoseReview,
} from "./types";

const doseQuestions = ["isAdult", "needsIndividualLimit"] as const;

function savedAnswers(profile: PatientProfileValues | null): DoseContext {
  if (!profile) return { isAdult: null, needsIndividualLimit: null };

  const conditions = [
    profile.kidney_disease,
    profile.liver_disease,
    profile.clinician_set_limits,
  ];
  const needsReview = conditions.includes("yes");
  const allAnsweredNo = conditions.every((answer) => answer === "no");
  return {
    isAdult: profile.age_years === null ? null : profile.age_years >= 18,
    needsIndividualLimit: needsReview ? true : allAnsweredNo ? false : null,
  };
}

export function resolveDoseContext(
  answers: DoseContext,
  profile: PatientProfileValues | null,
  profileUnavailable = false,
): {
  patient: DoseContext & { issue?: DoseContextIssue };
  review: DoseReview;
} {
  const saved = savedAnswers(profile);
  const questions: DoseQuestion[] = [];
  const conflicts: DoseReview["conflicts"] = [];
  let usedSavedProfile = false;
  const patient: DoseContext & { issue?: DoseContextIssue } = { ...answers };

  for (const key of doseQuestions) {
    const savedAnswer = saved[key];
    if (savedAnswer === null) {
      questions.push(key);
    } else if (answers[key] !== null && answers[key] !== savedAnswer) {
      conflicts.push({ question: key, savedAnswer });
      patient[key] = null;
    } else {
      patient[key] = savedAnswer;
      usedSavedProfile = true;
    }
  }

  if (profileUnavailable) patient.issue = "profile_unavailable";
  else if (conflicts.length) patient.issue = "applicability_conflict";

  return { patient, review: { usedSavedProfile, questions, conflicts } };
}
