const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const htmlPath = path.join(root, "index.html");
const appPath = path.join(root, "src", "app.js");
const stylesPath = path.join(root, "src", "styles.css");
const electronMainPath = path.join(root, "electron-main.js");
const electronPreloadPath = path.join(root, "electron-preload.js");
const caseParserPath = path.join(root, "src", "integrations", "case-parser.js");
const emailReaderPath = path.join(root, "src", "integrations", "email-reader.js");
const wechatReaderPath = path.join(root, "src", "integrations", "wechat-reader.js");
const proposalGeneratorPath = path.join(root, "src", "integrations", "proposal-generator.js");
const resumeReaderPath = path.join(root, "src", "integrations", "resume-reader.js");
const packagePath = path.join(root, "package.json");
const openApiPath = path.join(root, "docs", "development", "openapi.v0.1.json");
const workspaceSchemaPath = path.join(root, "docs", "development", "workspace-schema.v0.2.json");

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
const electronMain = readFile(electronMainPath);
const electronPreload = readFile(electronPreloadPath);
const caseParser = readFile(caseParserPath);
const emailReader = readFile(emailReaderPath);
const wechatReader = readFile(wechatReaderPath);
const proposalGenerator = readFile(proposalGeneratorPath);
const resumeReader = readFile(resumeReaderPath);
const pkg = JSON.parse(readFile(packagePath));
const openapi = JSON.parse(readFile(openApiPath));
const workspaceSchema = JSON.parse(readFile(workspaceSchemaPath));

new vm.Script(app, { filename: appPath });
new vm.Script(electronMain, { filename: electronMainPath });
new vm.Script(electronPreload, { filename: electronPreloadPath });
new vm.Script(caseParser, { filename: caseParserPath });
new vm.Script(emailReader, { filename: emailReaderPath });
new vm.Script(wechatReader, { filename: wechatReaderPath });
new vm.Script(proposalGenerator, { filename: proposalGeneratorPath });
new vm.Script(resumeReader, { filename: resumeReaderPath });

if (pkg.main !== "electron-main.js") {
  throw new Error("package.json should point Electron to electron-main.js");
}
if (pkg.scripts.start !== "electron .") {
  throw new Error("npm start should launch the Electron desktop app");
}
if (!pkg.devDependencies?.electron) {
  throw new Error("Electron should be installed as a dev dependency");
}
if (openapi.openapi !== "3.0.3") {
  throw new Error("OpenAPI document should use version 3.0.3");
}
if (workspaceSchema.properties.workspaceSchemaVersion.const !== "0.2.0") {
  throw new Error("Workspace schema version should remain 0.2.0");
}

assertEvery(html, ["src/styles.css", "src/app.js", "toast"], "base page asset");
assertEvery(
  html,
  [
    "マッチング優先リスト",
    "案件取り込み",
    "案件一覧",
    "候補者一覧",
    "設定",
    "案件 × 候補者",
    "提案文",
    "run-match",
    "capture-list",
    "case-list",
    "match-list",
    "talent-list",
    "resume-files",
    "resume-import-status",
    "proposal-output",
    "case-raw-text",
    "resume-raw-text",
    "ai-generation-status",
    "generate-proposal",
    "wechat-chat-names",
    "read-wechat",
    "read-email",
    "chat-history-input",
    "parse-chat-history",
    "case-status-filter",
    "talent-status-filter",
    "integration-status",
    "mailbox",
    "runtime-status",
  ],
  "desktop workflow DOM node"
);

assertEvery(
  app,
  [
    "function buildMatches",
    "function sharedSkillScore",
    "function matchReasons",
    "function confirmationPoints",
    "function renderCases",
    "function renderMatches",
    "function renderTalents",
    "function renderProposal",
    "function importResumeFiles",
    "function candidateFromResumeFile",
    "function inferResumeSkills",
    "function confirmMatch",
    "function generateProposal",
    "function readEmailCasesFromIntegration",
    "function readWechatCasesFromIntegration",
    "function addImportedCases",
    "function parseCaseFromPastedText",
    "function parseChatHistoryInput",
    "function toggleCaseArchive",
    "function deleteCase",
    "function toggleTalentArchive",
    "secureTalentMatchDesktopState",
    "PC版 WeChat",
    "メール",
    "提案文を生成",
  ],
  "desktop app behavior"
);

assertEvery(
  styles,
  [
    ".app-shell",
    ".sidebar",
    ".business-summary",
    ".summary-card",
    ".case-card",
    ".match-card",
    ".talent-card",
    ".proposal-panel",
    ".toast.is-visible",
  ],
  "dashboard style hook"
);

assertEvery(electronMain, ["BrowserWindow", "ipcMain", "readEmailCases", "readWechatCases", "generateProposal", "parseResumeFile", "electron-preload.js"], "Electron main process");
assertEvery(electronPreload, ["contextBridge", "secureTalentDesktop", "isElectron", "readEmailCases", "readWechatCases", "generateProposal", "parseResumeFile"], "Electron preload bridge");
assertEvery(caseParser, ["parseCaseFromText", "looksLikeCaseText", "detectSkills"], "case parser");
assertEvery(emailReader, ["ImapFlow", "simpleParser", "readEmailCases", "MAIL_IMAP_HOST"], "email reader");
assertEvery(wechatReader, ["UIAutomationClient", "readWechatCases", "uiautomation-new-message-monitor", "WECHAT_CHAT_NAMES"], "WeChat reader");
assertEvery(proposalGenerator, ["generateProposal", "fallbackProposal", "DEEPSEEK_API_KEY", "候補者履歴書原文"], "AI proposal generator");
assertEvery(resumeReader, ["parseResumeFile", "mammoth", "extractXlsxText", "docx", "xlsx"], "resume reader");

console.log("Smoke test passed: Japanese matching-first Electron workspace is wired.");
