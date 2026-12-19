export type EligibilityOutcome = "meets" | "does_not_meet" | "unknown";

export interface RuleResult {
  description: string;
  outcome: EligibilityOutcome;
  detail?: string;
}

type Rule = { kind: string; params: Record<string, unknown>; description: string };
type Profile = { class12?: Record<string, unknown>; exams?: Record<string, unknown>[] };

/**
 * Indicative eligibility check against the student's profile. It is shown as
 * guidance only; the university makes the final decision. Missing data gives
 * "unknown", never a guess.
 */
export function evaluateEligibility(rules: Rule[], profile: Profile): { overall: EligibilityOutcome; results: RuleResult[] } {
  const c12 = profile.class12 ?? {};
  const results = rules.map((r): RuleResult => {
    switch (r.kind) {
      case "min_class12_percentage": {
        const v = c12.percentage as number | null | undefined;
        if (v == null) return { description: r.description, outcome: "unknown", detail: "Add your Class 12 percentage" };
        return { description: r.description, outcome: v >= Number(r.params.min) ? "meets" : "does_not_meet", detail: `Your Class 12: ${v}%` };
      }
      case "min_pcm_percentage": {
        const v = c12.pcm_percentage as number | null | undefined;
        if (v == null) return { description: r.description, outcome: "unknown", detail: "Add Physics, Chemistry and Mathematics marks" };
        return { description: r.description, outcome: v >= Number(r.params.min) ? "meets" : "does_not_meet", detail: `Your PCM: ${v}%` };
      }
      case "required_streams": {
        const v = c12.stream as string | null | undefined;
        if (!v) return { description: r.description, outcome: "unknown", detail: "Add your Class 12 stream" };
        return { description: r.description, outcome: (r.params.streams as string[]).includes(v) ? "meets" : "does_not_meet" };
      }
      case "required_subjects": {
        const subs = (c12.subjects as { subject: string }[] | undefined) ?? [];
        if (!subs.length) return { description: r.description, outcome: "unknown", detail: "Add subject-wise marks" };
        const have = new Set(subs.map((s) => s.subject.toLowerCase()));
        const ok = (r.params.subjects as string[]).every((s) => have.has(s.toLowerCase()));
        return { description: r.description, outcome: ok ? "meets" : "does_not_meet" };
      }
      case "required_exam": {
        const has = (profile.exams ?? []).some((e) => e.exam === r.params.exam);
        return { description: r.description, outcome: has ? "meets" : "unknown", detail: has ? undefined : "No matching exam in your profile" };
      }
      default:
        return { description: r.description, outcome: "unknown" };
    }
  });
  const overall: EligibilityOutcome = results.some((r) => r.outcome === "does_not_meet") ? "does_not_meet" : results.every((r) => r.outcome === "meets") ? "meets" : "unknown";
  return { overall, results };
}
