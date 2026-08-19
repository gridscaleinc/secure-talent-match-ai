const { ImapFlow } = require("imapflow");
const { simpleParser } = require("mailparser");
const {
  isCaseAiConfigured,
  looksLikeCaseText,
  parseCaseFromText,
  parseCaseFromTextWithAi,
} = require("./case-parser");

function envConfig() {
  return {
    host: process.env.MAIL_IMAP_HOST || "",
    port: Number(process.env.MAIL_IMAP_PORT || 993),
    secure: String(process.env.MAIL_IMAP_SECURE || "true") !== "false",
    user: process.env.MAIL_IMAP_USER || "",
    pass: process.env.MAIL_IMAP_PASSWORD || "",
    folder: process.env.MAIL_IMAP_FOLDER || "INBOX",
    limit: Number(process.env.MAIL_IMAP_LIMIT || 20),
  };
}

function validateConfig(config) {
  const missing = [];
  if (!config.host) missing.push("MAIL_IMAP_HOST");
  if (!config.user) missing.push("MAIL_IMAP_USER");
  if (!config.pass) missing.push("MAIL_IMAP_PASSWORD");
  return missing;
}

function uiConfig(options = {}) {
  const config = {};
  ["host", "user", "pass", "folder"].forEach((key) => {
    if (typeof options[key] === "string" && options[key].trim()) config[key] = options[key].trim();
  });
  if (Number.isFinite(Number(options.port)) && Number(options.port) > 0) config.port = Number(options.port);
  if (Number.isFinite(Number(options.limit)) && Number(options.limit) > 0) config.limit = Number(options.limit);
  if (typeof options.secure === "boolean") config.secure = options.secure;
  return config;
}

async function readEmailCases(options = {}) {
  const config = { ...envConfig(), ...uiConfig(options), keywords: options.keywords || [], aiConfig: options.aiConfig || {} };
  const missing = validateConfig(config);
  if (missing.length) {
    return {
      ok: false,
      source: "email",
      status: "not_configured",
      message: `IMAP設定が不足しています: ${missing.join(", ")}`,
      cases: [],
      logs: [],
    };
  }

  const client = new ImapFlow({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: {
      user: config.user,
      pass: config.pass,
    },
    logger: false,
  });

  const logs = [];
  try {
    await client.connect();
    logs.push(`IMAP接続: ${config.host}:${config.port}`);
    const lock = await client.getMailboxLock(config.folder);
    try {
      const mailbox = client.mailbox;
      const total = mailbox.exists || 0;
      const start = Math.max(1, total - config.limit + 1);
      const range = total ? `${start}:*` : "1:*";
      const cases = [];
      const useAiParser = isCaseAiConfigured(config.aiConfig);
      if (useAiParser) logs.push("案件解析: AI解析を優先します。失敗時のみキーワード解析に戻します。");
      if (total) {
        for await (const message of client.fetch(range, { source: true, envelope: true, internalDate: true })) {
          const parsed = await simpleParser(message.source);
          const subject = parsed.subject || message.envelope?.subject || "";
          const body = [parsed.text, parsed.html ? parsed.html.replace(/<[^>]+>/g, " ") : ""].filter(Boolean).join("\n");
          const combined = `${subject}\n${body}`;
          const baseCase = {
            text: body,
            subject,
            source: `メール / ${config.folder}`,
            receivedAt: new Date(parsed.date || message.internalDate || Date.now()).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" }),
          };
          if (useAiParser) {
            try {
              const aiCase = await parseCaseFromTextWithAi({ ...baseCase, text: combined, aiConfig: config.aiConfig });
              if (aiCase) cases.push(aiCase);
              continue;
            } catch (error) {
              logs.push(`AI解析失敗。キーワード解析に切り替えました: ${error.message}`);
            }
          }
          if (!looksLikeCaseText(combined, config.keywords || [])) continue;
          cases.push(parseCaseFromText(baseCase));
        }
      }
      logs.push(`メール確認: ${total}件中 ${cases.length}件を案件候補として抽出`);
      return {
        ok: true,
        source: "email",
        status: "completed",
        message: `${cases.length}件の案件候補を取り込みました。`,
        cases,
        logs,
      };
    } finally {
      lock.release();
    }
  } catch (error) {
    return {
      ok: false,
      source: "email",
      status: "error",
      message: error.message || "メール読み取りに失敗しました。",
      cases: [],
      logs,
    };
  } finally {
    try {
      await client.logout();
    } catch {
      // Ignore logout errors after failed connection attempts.
    }
  }
}

module.exports = {
  readEmailCases,
};
