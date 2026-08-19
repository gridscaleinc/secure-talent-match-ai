const path = require("path");
const { app, BrowserWindow, ipcMain, shell } = require("electron");
const { readEmailCases } = require("./src/integrations/email-reader");
const { readWechatCases } = require("./src/integrations/wechat-reader");
const { generateProposal } = require("./src/integrations/proposal-generator");
const { parseResumeFile } = require("./src/integrations/resume-reader");
const { isCaseAiConfigured, parseCasesFromTextWithAi } = require("./src/integrations/case-parser");

function loadEnvFile(filePath) {
  const fs = require("fs");
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  content.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) return;
    const key = trimmed.slice(0, separatorIndex).trim();
    let value = trimmed.slice(separatorIndex + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (key && process.env[key] === undefined) process.env[key] = value;
  });
}

loadEnvFile(path.join(__dirname, ".env"));

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1080,
    minHeight: 720,
    title: "Secure Talent Match AI",
    backgroundColor: "#111a43",
    webPreferences: {
      preload: path.join(__dirname, "electron-preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, "index.html"));
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

ipcMain.handle("integrations:read-email-cases", async (_event, options = {}) => {
  return readEmailCases(options);
});

ipcMain.handle("integrations:read-wechat-cases", async (_event, options = {}) => {
  return readWechatCases(options);
});

ipcMain.handle("integrations:parse-case-text", async (_event, payload = {}) => {
  if (!isCaseAiConfigured(payload.aiConfig || {})) {
    return {
      ok: false,
      source: "fallback",
      message: "AI未設定のため、画面側のキーワード解析を使用します。",
      cases: [],
      logs: [],
    };
  }
  try {
    const cases = await parseCasesFromTextWithAi({
      text: payload.text || "",
      source: payload.source || "チャット履歴貼り付け",
      aiConfig: payload.aiConfig || {},
    });
    return {
      ok: true,
      source: "ai",
      message: `${cases.length}件の案件候補をAIで解析しました。`,
      cases,
      logs: ["案件解析: AI解析を使用しました。"],
    };
  } catch (error) {
    return {
      ok: false,
      source: "fallback",
      message: `AI解析に失敗したため、画面側のキーワード解析を使用します: ${error.message}`,
      cases: [],
      logs: [error.message].filter(Boolean),
    };
  }
});

ipcMain.handle("ai:generate-proposal", async (_event, payload = {}) => {
  return generateProposal(payload);
});

ipcMain.handle("integrations:parse-resume-file", async (_event, payload = {}) => {
  return parseResumeFile(payload);
});
