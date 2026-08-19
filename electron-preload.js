const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("secureTalentDesktop", {
  isElectron: true,
  readEmailCases: (options) => ipcRenderer.invoke("integrations:read-email-cases", options),
  readWechatCases: (options) => ipcRenderer.invoke("integrations:read-wechat-cases", options),
  parseCaseText: (payload) => ipcRenderer.invoke("integrations:parse-case-text", payload),
  generateProposal: (payload) => ipcRenderer.invoke("ai:generate-proposal", payload),
  parseResumeFile: (payload) => ipcRenderer.invoke("integrations:parse-resume-file", payload),
});
