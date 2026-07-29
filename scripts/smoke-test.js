const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const htmlPath = path.join(root, "index.html");
const appPath = path.join(root, "src", "app.js");
const stylesPath = path.join(root, "src", "styles.css");
const servePath = path.join(root, "scripts", "serve.js");
const openApiPath = path.join(root, "docs", "development", "openapi.v0.1.json");
const workspaceSchemaPath = path.join(root, "docs", "development", "workspace-schema.v0.2.json");
const sampleWorkspacePath = path.join(root, "docs", "development", "sample-workspace.v0.2.json");

function readFile(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing required file: ${path.relative(root, filePath)}`);
  }
  return fs.readFileSync(filePath, "utf8");
}

function assertIncludes(source, expected, label) {
  if (!source.includes(expected)) {
    throw new Error(`Missing ${label}: ${expected}`);
  }
}

function assertEvery(source, values, label) {
  values.forEach((value) => assertIncludes(source, value, label));
}

const html = readFile(htmlPath);
const app = readFile(appPath);
const styles = readFile(stylesPath);
const serve = readFile(servePath);
const openapi = JSON.parse(readFile(openApiPath));
const workspaceSchema = JSON.parse(readFile(workspaceSchemaPath));
const sampleWorkspace = JSON.parse(readFile(sampleWorkspacePath));

new vm.Script(app, { filename: appPath });
new vm.Script(serve, { filename: servePath });
if (openapi.openapi !== "3.0.3") {
  throw new Error("OpenAPI document should use version 3.0.3");
}
if (workspaceSchema.properties.workspaceSchemaVersion.const !== "0.2.0") {
  throw new Error("Workspace schema version should be 0.2.0");
}
if (sampleWorkspace.workspaceSchemaVersion !== workspaceSchema.properties.workspaceSchemaVersion.const) {
  throw new Error("Sample workspace should match workspace schema version");
}
["apiMode", "userRole", "selectedCandidateId", "filters"].forEach((key) => {
  if (!workspaceSchema.required.includes(key)) {
    throw new Error(`Workspace schema should require ${key}`);
  }
  if (!(key in sampleWorkspace)) {
    throw new Error(`Sample workspace should include ${key}`);
  }
});
["lastSavedAt", "lastMatchDurationMs"].forEach((key) => {
  if (!(key in workspaceSchema.properties)) {
    throw new Error(`Workspace schema should define ${key}`);
  }
  if (!(key in sampleWorkspace)) {
    throw new Error(`Sample workspace should include ${key}`);
  }
});

assertEvery(html, ["src/styles.css", "src/app.js", "toast"], "base page asset");

assertEvery(
  html,
  [
    "requirement-form",
    "project-select",
    "new-project",
    "analyze-requirement-button",
    "analysis-progress",
    "confirm-requirement",
    "readiness-list",
    "criteria-list",
    "validation-points",
    "start-import",
    "resume-files",
    "csv-mapping-preview",
    "candidate-list",
    "active-filter-summary",
    "review-filter",
    "clear-filters",
    "run-match",
    "pilot-match-duration",
    "export-filtered-results",
    "export-shortlist",
    "export-comparison",
    "export-review-summary",
    "comparison-table",
    "match-history-list",
    "export-match-history",
    "bulk-review-shortlist",
    "review-decision-summary",
    "candidate-quality-list",
    "export-quality-report",
    "acceptance-list",
    "candidate-detail",
    "candidate-edit-form",
    "save-note",
    "generate-questions",
    "generate-shortlist-interview-pack",
    "export-shortlist-interview-pack",
    "check-api-health",
    "sync-api-results",
    "api-health-status",
    "api-flow-status",
    "workspace-version",
    "auto-save-status",
    "workspace-import-status",
    "role-select",
    "role-permission-list",
    "export-pilot-report",
    "export-delivery-pack",
    "export-state",
    "import-state-file",
    "clear-local-storage",
  ],
  "MVP DOM node"
);

assertEvery(
  app,
  [
    "function analyzeRequirement",
    "function analyzeRequirementWithApi",
    "function confirmRequirementWithApi",
    "function normalizeRequirementCriteria",
    "function formatDuration",
    "function detectSensitiveDataLeaks",
    "function runLocalMatching",
    "function runApiMatching",
    "function buildApiFlowStatuses",
    "function renderApiFlowStatus",
    "function analyzeScoreConcentration",
    "function buildCandidateQualityChecks",
    "function renderCandidateQualityChecks",
    "function exportCandidateQualityReport",
    "function exportPilotDeliveryPack",
    "function startApiSampleImport",
    "function startImportSimulation",
    "function openResumeFilePicker",
    "function runMatching",
    "function activeFilterLabels",
    "function renderActiveFilterSummary",
    "該当 ${filteredCount}/${state.candidates.length} 名",
    "function currentSortLabel",
    "function applyCandidateSort",
    "並び順：${currentSortLabel()}",
    "function exportFilteredResults",
    "sort_by",
    "function saveReviewDecision",
    "function bulkReviewShortlist",
    "function buildReviewDecisionCounts",
    "function renderReviewDecisionSummary",
    "function applyReviewDecisionSummaryFilter",
    "function exportReviewDecisionSummary",
    "function clearCandidateFilters",
    "clear-empty-filters",
    "function matchRunHistory",
    "function renderMatchHistory",
    "function renderComparisonTable",
    "function exportComparison",
    "function exportMatchHistory",
    "function buildAcceptanceChecks",
    "function renderShortlistInterviewPack",
    "function exportShortlistInterviewPack",
    "function checkApiHealth",
    "function syncApiResults",
    "function candidateFromApiResult",
    "function syncReviewDecisionToApi",
    "function syncHumanNoteToApi",
    "function fetchApiInterviewQuestions",
    "function normalizeInterviewQuestions",
    "function collectDecisionLanguageViolations",
    "function createApiExportJob",
    "function renderWorkspaceVersion",
    "function renderAutoSaveStatus",
    "function validateWorkspacePayload",
    "function renderWorkspaceImportStatus",
    "function renderRolePermissions",
    "function updateUserRole",
    "function exportWorkspaceState",
    "function importWorkspaceState",
    "function clearLocalSavedWorkspace",
  ],
  "core app function"
);

assertEvery(
  app,
  [
    "project_requirement_confirmed",
    "api_project_requirement_analyzed",
    "api_project_requirement_confirmed",
    "resume_files_imported",
    "resume_files_import_failed",
    "match_run_completed",
    "api_match_run_created",
    "shortlist_bulk_review_decision_saved",
    "match_history_exported",
    "shortlist_comparison_exported",
    "shortlist_interview_pack_exported",
    "human_review_decision_synced",
    "human_note_synced",
    "api_interview_questions_generated",
    "api_export_job_created",
    "candidate_filters_cleared",
    "resetSort",
    "filtered_results_exported",
    "candidate_quality_report_exported",
    "pilot_delivery_pack_exported",
    "workspace_state_restored",
    "workspace_state_import_rejected",
    "local_workspace_storage_cleared",
    "user_role_changed",
    "api_health_checked",
    "api_match_results_synced",
    "workspace_state_exported",
  ],
  "audit event"
);

assertEvery(
  app,
  [
    'const WORKSPACE_SCHEMA_VERSION = "0.2.0"',
    "reviewDecisions",
    "reviewDecision",
    "sortBy",
    "review_decision_summary",
    "workspaceSchemaVersion",
    "appVersion",
    "lastSavedAt",
    "lastMatchDurationMs",
    "secureTalentMatchState",
    "localStorageClearedAt",
    "userRole",
    "rolePolicies",
    "roleControlledActions",
    "human_review_decision",
    "ai_recommendation",
    "generatedCandidates",
    "acceptance_",
    "match_performance",
    "latest_match_duration",
    "matchRunHistory",
    "human_decision_boundary",
    "redaction_leak_scan",
    "score_concentration",
    "analyzeScoreConcentration",
    "detectSensitiveDataLeaks",
    "collectDecisionLanguageViolations",
    "自動採用",
    "自動",
  ],
  "pilot data contract"
);

assertEvery(
  styles,
  [
    ".candidate-card",
    ".review-panel",
    ".comparison-table",
    ".match-history-panel",
    ".match-history-item",
    ".api-status-panel",
    ".api-flow-panel",
    ".api-flow-item",
    ".api-actions",
    ".version-line",
    ".save-status-line",
    ".danger-button",
    ".workspace-import-status",
    ".workspace-import-status.is-ready",
    ".workspace-import-status.is-failed",
    ".role-panel",
    ".role-permission-list",
    ".is-role-locked",
    ".acceptance-panel",
    ".quality-panel",
    ".quality-item",
    ".interview-candidate-pack",
    ".toast.is-visible",
  ],
  "UI style hook"
);

assertEvery(
  serve,
  [
    "/api/v1/health",
    "/api/v1/openapi.json",
    "/api/v1/workspace-schema.json",
    "workspaceSchemaPath",
    "apiEndpoints",
    "base_path",
    "/api/v1/project-requirements",
    "/api/v1/resume-files/parse",
    "/api/v1/resume-imports",
    "/api/v1/match-runs",
    "/api/v1/project-requirements/{id}/match-results",
    "/api/v1/match-results/{id}/notes",
    "/api/v1/match-results/{id}/review-decision",
    "/api/v1/exports/shortlist",
    "/api/v1/exports/interview-pack",
    "/api/v1/exports/audit-summary",
    "/api/v1/exports/compliance-report",
    "/api/v1/exports/candidate-quality",
    "/api/v1/exports/filtered-results",
    "/api/v1/exports/review-summary",
    "/api/v1/exports/pilot-report",
    "/api/v1/exports/delivery-pack",
    "/api/v1/exports/{id}/download",
    "csvResponse",
    "AI 出力は判断支援のみです",
  ],
  "API contract"
);

assertEvery(
  JSON.stringify(openapi),
  [
    "Secure Talent Match AI API",
    "/workspace-schema.json",
    "/project-requirements",
    "/match-runs",
    "/project-requirements/{id}/match-results",
    "/match-results/{id}",
    "/match-results/{id}/notes",
    "/match-results/{id}/review-decision",
    "/exports/interview-pack",
    "/exports/audit-summary",
    "/exports/compliance-report",
    "/exports/candidate-quality",
    "/exports/filtered-results",
    "/exports/review-summary",
    "/exports/pilot-report",
    "/exports/delivery-pack",
    "/exports/{id}/download",
    "WorkspaceState",
    "AI outputs are decision support only",
  ],
  "OpenAPI document"
);

assertEvery(
  JSON.stringify(workspaceSchema),
  [
    "Secure Talent Match AI Workspace State",
    "appVersion",
    "workspaceSchemaVersion",
    "candidates",
    "reviewDecisions",
    "aiConfig",
    "apiMode",
    "userRole",
    "lastSavedAt",
    "lastMatchDurationMs",
    "selectedCandidateId",
    "auditLog",
    "human review decision",
    "candidateId",
  ],
  "workspace JSON schema"
);

console.log("Smoke test passed: Secure Talent Match AI MVP shell is wired.");
