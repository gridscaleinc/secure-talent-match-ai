const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const appPath = path.join(root, "src", "app.js");
const { parseCaseFromText, looksLikeCaseText } = require("../src/integrations/case-parser");
const { fallbackProposal } = require("../src/integrations/proposal-generator");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function loadAppForTesting() {
  const app = fs.readFileSync(appPath, "utf8").replace(/\ninit\(\);\s*$/, "");
  const context = {
    console,
    navigator: { clipboard: { writeText: async () => {} } },
    window: {
      localStorage: {
        getItem: () => null,
        setItem: () => {},
        removeItem: () => {},
      },
      clearTimeout: () => {},
      setTimeout: () => 0,
      location: { reload: () => {} },
      secureTalentDesktop: { isElectron: true },
      confirm: () => true,
    },
    document: {
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {},
    },
  };
  vm.createContext(context);
  vm.runInContext(
    `${app}
globalThis.__test__ = {
  state,
  sharedSkillScore,
  matchReasons,
  confirmationPoints,
  buildMatches,
  caseById,
  talentById,
  confirmMatch,
  candidateFromResumeFile,
  parseCaseFromPastedText,
  updateCaseStatus,
  toggleCaseArchive,
  deleteCase,
  updateTalentStatus,
  toggleTalentArchive
};`,
    context,
    { filename: appPath }
  );
  return context.__test__;
}

const api = loadAppForTesting();

const importedCase = parseCaseFromText({
  subject: "急募 Java AWS 案件",
  source: "メール / INBOX",
  text: "案件名: 決済基盤 Java案件\n必須スキル: Java Spring Boot AWS\n単価: 75000円\n勤務地: 東京\n開始: 即日",
});
assert(looksLikeCaseText(importedCase.rawText || importedCase.summary), "case parser should identify imported job text");
assert(importedCase.skills.includes("Java") && importedCase.skills.includes("AWS"), "case parser should extract skills for matching");
api.state.cases.unshift(importedCase);

const javaCase = api.state.cases.find((item) => item.skills.includes("Java"));
const javaTalent = api.state.talents.find((item) => item.skills.includes("Payment"));
const reactTalent = api.state.talents.find((item) => item.skills.includes("React"));

assert(api.sharedSkillScore(javaCase, javaTalent) > api.sharedSkillScore(javaCase, reactTalent), "skill overlap should improve match score");
assert(api.matchReasons(javaCase, javaTalent).length > 0, "matching should explain why a candidate fits a case");
assert(api.confirmationPoints(javaCase, javaTalent).length > 0, "matching should provide HR confirmation points");
const fallback = fallbackProposal({ caseItem: javaCase, talent: javaTalent, match: { score: 91, reasons: ["Java experience"], confirmationPoints: ["単価確認"] } });
assert(fallback.includes(javaCase.title) && fallback.includes(javaTalent.name), "fallback proposal should use selected case and talent facts");

api.buildMatches();
assert(api.state.matches.length > 0, "matching should create proposal candidates");
assert(api.state.matches[0].score >= api.state.matches.at(-1).score, "matches should be sorted by score");
assert(api.state.matches.every((match) => match.score >= 72), "low value matches should be hidden from HR");

const firstMatch = api.state.matches[0];
api.confirmMatch(firstMatch.id);
assert(api.state.matches.find((match) => match.id === firstMatch.id).confirmed, "HR confirmation should persist on the selected match");
const confirmedCase = api.caseById(firstMatch.caseId);
const confirmedTalent = api.talentById(firstMatch.talentId);
assert(confirmedCase.status === "proposed", "confirmed case should move to proposed status");
assert(confirmedTalent.status === "proposing", "confirmed talent should move to proposing status");
assert(confirmedTalent.proposalHistory.length > 0, "confirmed talent should keep proposal history");

const pastedCases = api.parseCaseFromPastedText("急募 Java AWS 案件\n単価: 75000円\n勤務地: 東京\n\n募集 React TypeScript 案件\n単価: 65000円\nフルリモート");
assert(pastedCases.length >= 2, "pasted chat history should create multiple case candidates");

api.updateCaseStatus(confirmedCase.id, "hold");
assert(api.caseById(confirmedCase.id).status === "hold", "case management should update status");
api.toggleCaseArchive(confirmedCase.id);
assert(api.caseById(confirmedCase.id).archived, "case management should archive cases");
api.deleteCase(confirmedCase.id);
assert(!api.caseById(confirmedCase.id), "case management should delete cases");
api.updateTalentStatus(confirmedTalent.id, "interview");
assert(api.talentById(confirmedTalent.id).status === "interview", "talent management should update status");
api.toggleTalentArchive(confirmedTalent.id);
assert(api.talentById(confirmedTalent.id).archived, "talent management should archive talents");

const talentCount = api.state.talents.length;
const resumeTalent = api.candidateFromResumeFile("resume.txt", "氏名: 山田 太郎\nJava Spring Boot AWS\n希望単価: 70000円\n稼働待ち");
api.state.talents.unshift(resumeTalent);
assert(api.state.talents.length === talentCount + 1, "resume import flow should create one standby candidate");
assert(resumeTalent.status === "available" && resumeTalent.resumeRawText.includes("Java"), "resume import should preserve raw resume text and available status");

console.log("Logic test passed: Japanese matching-first workflow behaves as expected.");
