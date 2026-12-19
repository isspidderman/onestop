export * from "./types";
export { evaluateCondition, conditionRefs, isEmpty } from "./conditions";
export { validateDefinition, formDefinitionSchema } from "./schema";
export type { DefinitionIssue } from "./schema";
export {
  validateAnswers,
  validateField,
  validateValue,
  computeProgress,
  sanitizeAnswers,
  pruneHidden,
  isFieldVisible,
  isFieldRequired,
  isSectionVisible,
} from "./validate";
export { syncWithProfile, markStudentEdits, resolveMappedValue } from "./mapping";
export { diffDefinitions, migrateAnswers } from "./diff";
export { applyTransforms } from "./transforms";
export { PROFILE_CATALOG, readProfilePath, isKnownProfilePath } from "./profile-catalog";

