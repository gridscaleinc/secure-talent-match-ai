const DEFAULT_SKILLS = [
  "Java",
  "Spring Boot",
  "React",
  "TypeScript",
  "Python",
  "LLM",
  "RAG",
  "Azure",
  "AWS",
  "Kubernetes",
  "PHP",
  "Laravel",
  "Go",
  "Node.js",
  "PostgreSQL",
  "MySQL",
  "API",
];

function compactText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function deepSeekConfig() {
  return {
    apiKey: process.env.DEEPSEEK_API_KEY || process.env.DEEPSEEK_KEY || "",
    baseUrl: (process.env.DEEPSEEK_BASE_URL || process.env.DEEPSEEK_API_BASE_URL || "https://api.deepseek.com").replace(/\/+$/, ""),
    model: process.env.DEEPSEEK_MODEL || "deepseek-chat",
    timeoutMs: Number(process.env.DEEPSEEK_TIMEOUT_MS || 30000),
  };
}

function mergeAiConfig(options = {}) {
  const config = { ...deepSeekConfig() };
  if (typeof options.apiKey === "string" && options.apiKey.trim()) config.apiKey = options.apiKey.trim();
  if (typeof options.baseUrl === "string" && options.baseUrl.trim()) config.baseUrl = options.baseUrl.trim().replace(/\/+$/, "");
  if (typeof options.model === "string" && options.model.trim()) config.model = options.model.trim();
  if (Number.isFinite(Number(options.timeoutMs)) && Number(options.timeoutMs) > 0) config.timeoutMs = Number(options.timeoutMs);
  return config;
}

function isCaseAiConfigured(aiConfig = {}) {
  return Boolean(mergeAiConfig(aiConfig).apiKey);
}

function extractJsonObject(text) {
  const raw = String(text || "").trim();
  if (!raw) throw new Error("AI response is empty");
  try {
    return JSON.parse(raw);
  } catch {
    const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) return JSON.parse(fenced[1]);
    const first = raw.indexOf("{");
    const last = raw.lastIndexOf("}");
    if (first !== -1 && last !== -1 && last > first) return JSON.parse(raw.slice(first, last + 1));
    throw new Error("AI response was not valid JSON");
  }
}

async function callCaseAi(messages, aiConfig = {}) {
  const config = mergeAiConfig(aiConfig);
  if (!config.apiKey) throw new Error("DEEPSEEK_API_KEY is not configured");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0.1,
        max_tokens: 2200,
        response_format: { type: "json_object" },
        messages,
      }),
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload.error?.message || payload.message || `HTTP ${response.status}`);
    }
    return extractJsonObject(payload.choices?.[0]?.message?.content);
  } finally {
    clearTimeout(timeout);
  }
}

function detectSkills(text) {
  const lower = text.toLowerCase();
  const detected = DEFAULT_SKILLS.filter((skill) => lower.includes(skill.toLowerCase()));
  if (/決済|payment|金融/i.test(text)) detected.push("Payment");
  if (/管理画面|dashboard/i.test(text)) detected.push("Dashboard");
  return unique(detected).slice(0, 8);
}

function detectBudget(text) {
  const match = text.match(/(?:単価|予算|金額|rate)?\s*[:：]?\s*(\d{2,3}[,.]?\d{3})\s*(?:円|JPY|\/日|日|月|万円)?/i);
  if (!match) return "要確認";
  const amount = match[1].includes(",") ? match[1] : Number(match[1]).toLocaleString("ja-JP");
  return text.includes("月") || text.includes("万円") ? `${amount} / 月` : `${amount}円 / 日`;
}

function detectLocation(text) {
  const locations = ["東京", "大阪", "名古屋", "福岡", "横浜", "リモート", "在宅", "常駐", "出社"];
  const hits = locations.filter((location) => text.includes(location));
  if (!hits.length) return "要確認";
  return unique(hits).join(" / ");
}

function detectContractType(text) {
  if (/準委任/.test(text)) return "準委任";
  if (/業務委託/.test(text)) return "業務委託";
  if (/派遣/.test(text)) return "派遣";
  if (/正社員/.test(text)) return "正社員";
  return "要確認";
}

function detectExpiresInHours(text, fallback = 24) {
  if (/至急|急募|本日|今日中|即日/.test(text)) return 8;
  if (/明日|翌日/.test(text)) return 24;
  if (/今週/.test(text)) return 72;
  return fallback;
}

function inferTitle(text, subject = "") {
  const firstMeaningfulLine = String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line && !/^(お世話|いつも|以下|ご確認)/.test(line));
  const source = subject || firstMeaningfulLine || "新規取り込み案件";
  return compactText(source).slice(0, 56);
}

function parseCaseFromText({ text, subject = "", source = "取り込み", receivedAt = "" }) {
  const rawText = String(text || "");
  const normalized = compactText(rawText);
  const skills = detectSkills(rawText);
  return {
    id: `case-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: inferTitle(rawText, subject),
    source,
    receivedAt: receivedAt || new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" }),
    expiresInHours: detectExpiresInHours(rawText),
    urgency: detectExpiresInHours(rawText) <= 24 ? 88 : 72,
    budget: detectBudget(rawText),
    location: detectLocation(rawText),
    contractType: detectContractType(rawText),
    skills: skills.length ? skills : ["要確認"],
    summary: normalized.slice(0, 180) || "本文から案件候補を生成しました。詳細確認が必要です。",
    rawText: rawText.slice(0, 4000),
  };
}

function normalizeAiCase(aiCase, base) {
  if (!aiCase || aiCase.is_case === false || aiCase.is_project_case === false) return null;
  const fallback = parseCaseFromText(base);
  const rawText = String(base.text || "").slice(0, 4000);
  const skills = Array.isArray(aiCase.skills)
    ? unique(aiCase.skills.map((skill) => compactText(skill)).filter((skill) => skill && skill.length <= 40)).slice(0, 10)
    : [];
  return {
    ...fallback,
    title: compactText(aiCase.title || aiCase.project_title || fallback.title).slice(0, 56) || fallback.title,
    expiresInHours: Number.isFinite(Number(aiCase.expiresInHours || aiCase.expires_in_hours))
      ? Math.max(1, Math.min(240, Math.round(Number(aiCase.expiresInHours || aiCase.expires_in_hours))))
      : fallback.expiresInHours,
    urgency: Number.isFinite(Number(aiCase.urgency))
      ? Math.max(1, Math.min(100, Math.round(Number(aiCase.urgency))))
      : fallback.urgency,
    budget: compactText(aiCase.budget || aiCase.rate || fallback.budget) || "要確認",
    location: compactText(aiCase.location || fallback.location) || "要確認",
    contractType: compactText(aiCase.contractType || aiCase.contract_type || fallback.contractType) || "要確認",
    skills: skills.length ? skills : fallback.skills,
    summary: compactText(aiCase.summary || fallback.summary).slice(0, 220) || fallback.summary,
    rawText,
    parser: "ai",
    aiConfidence: Number.isFinite(Number(aiCase.confidence)) ? Math.max(0, Math.min(1, Number(aiCase.confidence))) : undefined,
  };
}

async function parseCaseFromTextWithAi({ text, subject = "", source = "取り込み", receivedAt = "", aiConfig = {} }) {
  const rawText = String(text || "");
  if (rawText.trim().length < 24) return null;
  const result = await callCaseAi([
    {
      role: "system",
      content:
        "You parse Japanese, Chinese, or English IT staffing project case messages for HR. Return only JSON. Decide if the text is a real project/job case, not a resume, greeting, or unrelated chat. Do not invent missing facts; use 要確認 for unknown fields.",
    },
    {
      role: "user",
      content: JSON.stringify({
        task: "Classify and extract one staffing project case from the text.",
        required_json_shape: {
          is_case: "boolean",
          confidence: "number from 0 to 1",
          title: "short project title",
          budget: "rate or budget, or 要確認",
          location: "location / remote condition, or 要確認",
          contractType: "contract type, or 要確認",
          skills: ["required skills, frameworks, tools, domains"],
          expiresInHours: "integer urgency deadline from now; 24/48/72 if approximate",
          urgency: "integer 1-100",
          summary: "concise case summary for HR",
        },
        subject,
        source,
        text: rawText.slice(0, 8000),
      }),
    },
  ], aiConfig);
  return normalizeAiCase(result, { text: rawText, subject, source, receivedAt });
}

async function parseCasesFromTextWithAi({ text, source = "取り込み", receivedAt = "", aiConfig = {} }) {
  const rawText = String(text || "");
  if (rawText.trim().length < 24) return [];
  const result = await callCaseAi([
    {
      role: "system",
      content:
        "You parse Japanese, Chinese, or English IT staffing chat/email history for HR. Return only JSON. Extract all real project/job cases. Ignore resumes, greetings, unrelated chat, and duplicate fragments. Do not invent missing facts; use 要確認 for unknown fields.",
    },
    {
      role: "user",
      content: JSON.stringify({
        task: "Extract multiple staffing project cases from the text.",
        required_json_shape: {
          cases: [
            {
              is_case: "boolean",
              confidence: "number from 0 to 1",
              title: "short project title",
              budget: "rate or budget, or 要確認",
              location: "location / remote condition, or 要確認",
              contractType: "contract type, or 要確認",
              skills: ["required skills, frameworks, tools, domains"],
              expiresInHours: "integer urgency deadline from now; 24/48/72 if approximate",
              urgency: "integer 1-100",
              summary: "concise case summary for HR",
              evidenceText: "source excerpt for this case",
            },
          ],
        },
        source,
        text: rawText.slice(0, 12000),
      }),
    },
  ], aiConfig);
  const cases = Array.isArray(result.cases) ? result.cases : [];
  return cases
    .map((item) => normalizeAiCase(item, {
      text: item.evidenceText || item.evidence_text || rawText,
      subject: item.title || "",
      source,
      receivedAt,
    }))
    .filter(Boolean);
}

function looksLikeCaseText(text, keywords = []) {
  const source = String(text || "");
  if (source.length < 24) return false;
  const defaultKeywords = ["案件", "募集", "要員", "スキル", "単価", "開始", "勤務地", "面談", "急募"];
  const tokens = unique([...defaultKeywords, ...keywords.map(String)]);
  return tokens.some((token) => token && source.includes(token));
}

module.exports = {
  parseCaseFromText,
  parseCaseFromTextWithAi,
  parseCasesFromTextWithAi,
  looksLikeCaseText,
  isCaseAiConfigured,
};
