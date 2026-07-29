const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const appPath = path.join(root, "src", "app.js");
const sampleWorkspacePath = path.join(root, "docs", "development", "sample-workspace.v0.2.json");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function loadAppForTesting() {
  const app = fs.readFileSync(appPath, "utf8").replace(/\ninit\(\);\s*$/, "");
  const context = {
    console,
    Blob: class Blob {},
    URL: { createObjectURL: () => "blob:test", revokeObjectURL: () => {} },
    window: {
      localStorage: {
        getItem: () => null,
        setItem: () => {},
        removeItem: () => {},
      },
      clearTimeout: () => {},
      setTimeout: () => 0,
      confirm: () => true,
    },
    document: {
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => ({ click: () => {}, remove: () => {} }),
      body: { appendChild: () => {} },
    },
  };
  vm.createContext(context);
  vm.runInContext(
    `${app}
globalThis.__test__ = {
  state,
  validateWorkspacePayload,
  detectSensitiveDataLeaks,
  collectDecisionLanguageViolations,
  analyzeScoreConcentration,
  matchRunHistory,
  dedupeCandidateRecords,
  cleanEvidenceText,
  normalizeCandidateEvidence,
  inferCandidateFromText
};`,
    context,
    { filename: appPath }
  );
  return context.__test__;
}

const api = loadAppForTesting();
const sampleWorkspace = JSON.parse(fs.readFileSync(sampleWorkspacePath, "utf8"));

const validWorkspace = api.validateWorkspacePayload(sampleWorkspace);
assert(validWorkspace.valid, `sample workspace should validate: ${validWorkspace.errors.join("; ")}`);

const invalidWorkspace = api.validateWorkspacePayload({ ...sampleWorkspace, userRole: "admin", candidates: {} });
assert(!invalidWorkspace.valid, "invalid workspace should be rejected");
assert(
  invalidWorkspace.errors.some((error) => error.includes("userRole")) &&
    invalidWorkspace.errors.some((error) => error.includes("candidates")),
  "workspace validation should report role and candidates errors"
);

const leaks = api.detectSensitiveDataLeaks("Contact: jane@example.com / +81 90 1234 5678 / 株式会社テスト / 年収 800万円");
assert(leaks.some((item) => item.type === "email"), "sensitive leak scan should detect email");
assert(leaks.some((item) => item.type === "phone"), "sensitive leak scan should detect phone");
assert(leaks.some((item) => item.type === "company"), "sensitive leak scan should detect company");
assert(leaks.some((item) => item.type === "salary"), "sensitive leak scan should detect salary");
assert(api.detectSensitiveDataLeaks("[EMAIL] [PHONE] [COMPANY] 年収 [SALARY]").length === 0, "redacted placeholders should not be treated as leaks");

api.state.candidates = [
  { id: "risk-1", level: "AI 判定合格", summary: "", strengths: [], gaps: [], risks: [], evidence: [] },
];
let violations = api.collectDecisionLanguageViolations();
assert(violations.length > 0, "decision language scanner should detect automatic decision wording");
api.state.candidates = [
  { id: "safe-1", level: "建议面试确认", summary: "AI 仅提供辅助判断，不提供自动录用。", strengths: [], gaps: [], risks: [], evidence: [] },
];
violations = api.collectDecisionLanguageViolations();
assert(violations.length === 0, "decision language scanner should ignore prohibition/support context");

api.state.criteria = [
  { id: "skill-java", weight: 80, category: "技能" },
  { id: "project-payment", weight: 10, category: "项目" },
  { id: "language", weight: 10, category: "语言" },
];
api.state.shortlistIds = [];
api.state.candidates = [
  { id: "a", total: 90, scores: { skill: 95, project: 60, language: 60 } },
  { id: "b", total: 88, scores: { skill: 92, project: 62, language: 64 } },
];
const concentrated = api.analyzeScoreConcentration();
assert(!concentrated.status, "score concentration should flag over-reliance on one weighted dimension");
assert(concentrated.detail.includes("重みの人工確認"), "score concentration detail should ask for human weight review");

api.state.auditLog = [
  {
    time: "2026-07-23T01:00:00.000Z",
    action: "match_run_completed",
    mode: "local",
    metadata: {
      candidateCount: 120,
      source: "local",
      durationMs: 1800,
      totalWeight: 100,
      requirementConfirmed: true,
      performanceReady: true,
    },
  },
];
const history = api.matchRunHistory();
assert(history.length === 1, "match history should include completed match runs");
assert(history[0].candidateCount === 120 && history[0].performanceReady, "match history should preserve run metadata");

const dedupedResumeCandidates = api.dedupeCandidateRecords([
  { id: "xlsx-1", name: "Resume A", title: "Engineer", summary: "same", evidence: [{ text: "resume.xlsx / row 1" }] },
  { id: "xlsx-2", name: "Resume A", title: "Engineer", summary: "same", evidence: [{ text: "resume.xlsx / row 2" }] },
  { id: "docx-1", name: "01_佐藤_蓮", title: "Laravel Engineer", summary: "docx", evidence: [{ text: "01_佐藤_蓮.docx" }] },
  { id: "json-1", name: "01_佐藤_蓮", title: "Laravel Engineer", summary: "json", evidence: [{ text: "01_佐藤_蓮.json" }] },
  { id: "csv-1", name: "CSV A", title: "Engineer", summary: "same", evidence: [{ text: "ats.csv / row 1" }] },
  { id: "csv-2", name: "CSV B", title: "Engineer", summary: "same", evidence: [{ text: "ats.csv / row 2" }] },
]);
assert(dedupedResumeCandidates.filter((candidate) => /\.xlsx/i.test(candidate.evidence[0].text)).length === 1, "xlsx resume duplicates should collapse to one candidate");
assert(dedupedResumeCandidates.filter((candidate) => /佐藤_蓮/i.test(candidate.evidence[0].text)).length === 1, "same candidate imported from different resume file types should collapse to one candidate");
assert(dedupedResumeCandidates.filter((candidate) => /\.csv/i.test(candidate.evidence[0].text)).length === 2, "csv ATS candidates should remain separate");

const noisyEvidence = api.cleanEvidenceText("field: field: field: field: スタッフ№： field:");
assert(noisyEvidence === "", "empty field-only evidence should be hidden");

const normalizedEvidence = api.normalizeCandidateEvidence([
  { label: "上传文件", text: "resume.docx" },
  { label: "本地解析片段", text: "Laravel PostgreSQL 日本語" },
  { label: "人工确认建议", text: "field: field:" },
]);
assert(normalizedEvidence.length === 2, "meaningless evidence rows should be dropped");

const inferredCandidate = api.inferCandidateFromText("resume.txt", "Laravel Filament PostgreSQL 日本語 顧客定例 AWS ECS", 0);
const candidateJapaneseText = [
  inferredCandidate.summary,
  ...inferredCandidate.strengths,
  ...inferredCandidate.gaps,
  ...inferredCandidate.risks,
  ...inferredCandidate.evidence.map((item) => `${item.label}:${item.text}`),
].join("\n");
assert(!/(上传|本地|人工确认|强项|差距|风险|候选人)/.test(candidateJapaneseText), "inferred candidate profile should not show Chinese UI copy");
assert(inferredCandidate.evidence.some((item) => item.label === "アップロードファイル"), "upload evidence label should be Japanese");

console.log("Logic test passed: core pilot safeguards behave as expected.");
