export {
  hasAction,
  hasAuthority,
  getScope,
  requireAction,
  requireAuthority,
} from "./permissions";
export {
  getDirectReportIds,
  getSubordinateIds,
  wouldCreateHierarchyCycle,
} from "./hierarchy";
export {
  assertAllowedEmployeeFilter,
  buildScopeFilter,
  clampScope,
  getAllowedEmployeeIds,
  getScopedRecordOrThrow,
  resolveAllowedEmployeeIdsForScope,
  type ScopeFields,
} from "./scopeFilter";
