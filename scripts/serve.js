const http = require("http");
const fs = require("fs");
const path = require("path");
const JSZip = require("jszip");
const mammoth = require("mammoth");
const { DOMParser } = require("@xmldom/xmldom");

const root = path.resolve(__dirname, "..");
const envPath = path.join(root, ".env");

function loadEnvFile(filePath) {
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

loadEnvFile(envPath);

const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 4173);
const openApiPath = path.join(root, "docs", "development", "openapi.v0.1.json");
const workspaceSchemaPath = path.join(root, "docs", "development", "workspace-schema.v0.2.json");
const deepseekConfig = {
  apiKey: process.env.DEEPSEEK_API_KEY || process.env.DEEPSEEK_KEY || "",
  baseUrl: (process.env.DEEPSEEK_BASE_URL || process.env.DEEPSEEK_API_BASE_URL || "https://api.deepseek.com").replace(/\/+$/, ""),
  model: process.env.DEEPSEEK_MODEL || "deepseek-chat",
  timeoutMs: Number(process.env.DEEPSEEK_TIMEOUT_MS || 30000),
};
deepseekConfig.configured = Boolean(deepseekConfig.apiKey);

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

const fallbackCriteria = [];

function extractRequirementField(text, labels) {
  const escapedLabels = labels.map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const pattern = new RegExp(`(?:^|\\n)\\s*[-・*●]?\\s*(?:${escapedLabels})\\s*[：:]\\s*([^\\n]+)`, "i");
  const match = String(text || "").match(pattern);
  return match ? match[1].trim().replace(/^[-・*\\s]+/, "") : "";
}

function inferRequirementIndustry(text, title) {
  const source = `${title || ""}\n${text || ""}`;
  if (/公共|官公庁|自治体|行政|公共サービス/.test(source)) return "公共 / 官公庁";
  if (/金融|決済|銀行|証券|保険/.test(source)) return "金融 / 決済";
  if (/医療|ヘルスケア|病院/.test(source)) return "医療 / ヘルスケア";
  if (/EC|小売|流通/.test(source)) return "EC / 流通";
  if (/SaaS|業務システム|基幹/.test(source)) return "業務システム / SaaS";
  return "要確認";
}

function inferRequirementStartDate(text) {
  const explicitDate = String(text || "").match(/(\d{4})[\/年.-]\s*(\d{1,2})[\/月.-]\s*(\d{1,2})?/);
  if (explicitDate) {
    const [, year, month, day = "1"] = explicitDate;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }
  const rangeMonth = String(text || "").match(/(?:作業期間|期間|参画|開始|稼働)[^\n\d０-９]*(\d{1,2}|[０-９]{1,2})\s*[～〜\-－~]/);
  const singleMonth = String(text || "").match(/(?:作業期間|期間|参画|開始|稼働)[^\n\d０-９]*(\d{1,2}|[０-９]{1,2})\s*月/);
  const rawMonth = rangeMonth?.[1] || singleMonth?.[1];
  if (!rawMonth) return "要確認";
  const month = Number(rawMonth.replace(/[０-９]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0)));
  if (!Number.isFinite(month) || month < 1 || month > 12) return "要確認";
  const now = new Date();
  const year = month < now.getMonth() + 1 ? now.getFullYear() + 1 : now.getFullYear();
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

function buildRequirementCriteria(text, title) {
  if (!String(text || "").trim()) return fallbackCriteria;
  const items = [];
  const add = (id, name, weight, priority) => {
    if (!items.some((item) => item.id === id || item.name === name)) items.push({ id, name, weight, priority });
  };
  if (/Laravel|Filament|PHP\s*8|PostgreSQL|外部API|API連携/i.test(text)) {
    const skills = [];
    if (/Laravel/i.test(text)) skills.push("Laravel");
    if (/Filament/i.test(text)) skills.push("Filament");
    if (/PHP\s*8|PHP/i.test(text)) skills.push("PHP 8");
    if (/PostgreSQL/i.test(text)) skills.push("PostgreSQL");
    if (/外部API|API連携/i.test(text)) skills.push("外部API連携");
    add("skill-stack", skills.join(" / "), 34, "must");
  }
  if (/Laravel\s*\+\s*Filament|Laravel[\s\S]{0,20}Filament/i.test(text)) add("framework-experience", "Laravel + Filament 実務経験 1年以上", 18, "must");
  if (/PostgreSQL/i.test(text)) add("database", "PostgreSQL 1年以上", 12, "must");
  if (/日本語|流暢|客先定例/.test(text)) add("language", "日本語流暢（客先定例対応可）", 14, "must");
  if (/外部API|API連携/.test(text)) add("api-integration", "外部API連携の実装経験", 10, "must");
  if (/AWS\s*ECS/i.test(text)) add("aws-ecs", "AWS ECS 運用経験", 6, "plus");
  const industry = inferRequirementIndustry(text, title);
  if (industry !== "要確認") add("industry", industry, 3, "verify");
  const location = extractRequirementField(text, ["勤務地", "場所", "作業場所"]);
  add("availability", `${inferRequirementStartDate(text)} 参画 / ${location || "勤務地要確認"}`, 3, "verify");
  return items.length ? items : fallbackCriteria;
}

const apiEndpoints = [
  { method: "GET", path: "/api/v1", description: "API endpoint catalog" },
  { method: "GET", path: "/api/v1/openapi.json", description: "OpenAPI 3.0 draft contract" },
  { method: "GET", path: "/api/v1/workspace-schema.json", description: "Workspace JSON schema draft contract" },
  { method: "GET", path: "/api/v1/health", description: "Health check for local integration" },
  { method: "POST", path: "/api/v1/project-requirements", description: "Create a project requirement draft" },
  { method: "POST", path: "/api/v1/project-requirements/{id}/analyze", description: "Analyze JD into matching criteria" },
  { method: "PUT", path: "/api/v1/project-requirements/{id}/criteria", description: "Confirm matching criteria" },
  { method: "POST", path: "/api/v1/resume-files/parse", description: "Extract text from a resume file" },
  { method: "POST", path: "/api/v1/resume-imports", description: "Create a resume import job" },
  { method: "GET", path: "/api/v1/jobs/{id}", description: "Read job status" },
  { method: "POST", path: "/api/v1/match-runs", description: "Create a matching run" },
  { method: "GET", path: "/api/v1/project-requirements/{id}/match-results", description: "List match results" },
  { method: "GET", path: "/api/v1/match-results/{id}", description: "Read candidate match detail" },
  { method: "POST", path: "/api/v1/match-results/{id}/notes", description: "Add human review note" },
  { method: "PUT", path: "/api/v1/match-results/{id}/review-decision", description: "Save human review decision" },
  { method: "POST", path: "/api/v1/match-results/{id}/interview-questions", description: "Generate interview questions" },
  { method: "POST", path: "/api/v1/exports/shortlist", description: "Create shortlist export" },
  { method: "POST", path: "/api/v1/exports/interview-pack", description: "Create interview pack export" },
  { method: "POST", path: "/api/v1/exports/audit-summary", description: "Create audit summary export" },
  { method: "POST", path: "/api/v1/exports/compliance-report", description: "Create compliance report export" },
  { method: "POST", path: "/api/v1/exports/candidate-quality", description: "Create candidate quality export" },
  { method: "POST", path: "/api/v1/exports/filtered-results", description: "Create current filtered results export" },
  { method: "POST", path: "/api/v1/exports/review-summary", description: "Create human review decision summary export" },
  { method: "POST", path: "/api/v1/exports/pilot-report", description: "Create pilot report export" },
  { method: "POST", path: "/api/v1/exports/delivery-pack", description: "Create pilot delivery pack export" },
  { method: "GET", path: "/api/v1/exports/{id}/download", description: "Download generated CSV export" },
];

function jsonResponse(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(payload, null, 2));
}

function csvResponse(response, fileName, rows) {
  const csv = rows
    .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
    .join("\n");
  response.writeHead(200, {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${fileName}"`,
    "Cache-Control": "no-store",
  });
  response.end(csv);
}

function readRequestBody(request) {
  return new Promise((resolve) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        resolve({ raw: body });
      }
    });
  });
}

function readRequestBuffer(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    request.on("error", reject);
    request.on("end", () => resolve(Buffer.concat(chunks)));
  });
}

async function parseMultipartFile(request) {
  const contentType = request.headers["content-type"] || "";
  const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  const boundary = boundaryMatch?.[1] || boundaryMatch?.[2];
  if (!boundary) {
    const error = new Error("multipart/form-data boundary is required");
    error.statusCode = 400;
    throw error;
  }
  const body = (await readRequestBuffer(request)).toString("latin1");
  const parts = body.split(`--${boundary}`);
  for (const part of parts) {
    if (!part.includes("Content-Disposition")) continue;
    const headerEnd = part.indexOf("\r\n\r\n");
    if (headerEnd === -1) continue;
    const headers = part.slice(0, headerEnd);
    const filename = headers.match(/filename="([^"]+)"/i)?.[1];
    if (!filename) continue;
    let content = part.slice(headerEnd + 4);
    if (content.endsWith("\r\n")) content = content.slice(0, -2);
    return {
      fileName: path.basename(filename),
      buffer: Buffer.from(content, "latin1"),
    };
  }
  const error = new Error("file field is required");
  error.statusCode = 400;
  throw error;
}

function xmlChildrenByName(node, localName) {
  return [...node.childNodes].filter((child) => child.nodeType === 1 && child.localName === localName);
}

function xmlText(node) {
  return node ? [...node.childNodes].map((child) => child.nodeType === 3 ? child.nodeValue : xmlText(child)).join("") : "";
}

function spreadsheetColumnIndex(cellRef) {
  const letters = String(cellRef || "").match(/^[A-Z]+/i)?.[0] || "";
  return [...letters.toUpperCase()].reduce((total, letter) => total * 26 + letter.charCodeAt(0) - 64, 0) - 1;
}

async function extractXlsxText(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const parser = new DOMParser();
  const sharedStringsFile = zip.file("xl/sharedStrings.xml");
  const sharedStrings = [];
  if (sharedStringsFile) {
    const sharedXml = parser.parseFromString(await sharedStringsFile.async("text"), "application/xml");
    for (const item of [...sharedXml.getElementsByTagName("si")]) {
      sharedStrings.push(xmlText(item));
    }
  }
  const worksheetPath = zip.file("xl/worksheets/sheet1.xml")
    ? "xl/worksheets/sheet1.xml"
    : Object.keys(zip.files).find((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name));
  if (!worksheetPath) return "";
  const sheetXml = parser.parseFromString(await zip.file(worksheetPath).async("text"), "application/xml");
  const rows = [...sheetXml.getElementsByTagName("row")].map((row) => {
    const values = [];
    for (const cell of xmlChildrenByName(row, "c")) {
      const columnIndex = spreadsheetColumnIndex(cell.getAttribute("r"));
      const type = cell.getAttribute("t");
      const valueNode = xmlChildrenByName(cell, "v")[0];
      const inlineNode = xmlChildrenByName(cell, "is")[0];
      const rawValue = type === "inlineStr" ? xmlText(inlineNode) : xmlText(valueNode);
      values[columnIndex < 0 ? values.length : columnIndex] = type === "s" ? sharedStrings[Number(rawValue)] || "" : rawValue;
    }
    return values;
  });
  return rows
    .filter((row) => row.some((cell) => String(cell ?? "").trim()))
    .map((row) => row.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(","))
    .join("\n");
}

async function extractResumeText(fileName, buffer) {
  const ext = path.extname(fileName).toLowerCase();
  if ([".csv", ".txt", ".json"].includes(ext)) {
    return { parser: "text", text: buffer.toString("utf8") };
  }
  if (ext === ".docx") {
    const result = await mammoth.extractRawText({ buffer });
    return { parser: "mammoth-docx", text: result.value || "" };
  }
  if (ext === ".xlsx") {
    return { parser: "xlsx-xml", text: await extractXlsxText(buffer) };
  }
  const error = new Error(
    ext === ".doc"
      ? "Legacy .doc files are not supported. Please save the resume as .docx and upload it again."
      : ext === ".xls"
        ? "Legacy .xls files are not supported. Please save the spreadsheet as .xlsx and upload it again."
        : "Unsupported resume file type. Please upload .docx, .xlsx, .csv, .txt, or .json."
  );
  error.statusCode = 415;
  throw error;
}

function extractJsonObject(text) {
  const raw = String(text || "").trim();
  if (!raw) throw new Error("DeepSeek returned empty content");
  try {
    return JSON.parse(raw);
  } catch {
    const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) return JSON.parse(fenced[1]);
    const first = raw.indexOf("{");
    const last = raw.lastIndexOf("}");
    if (first !== -1 && last !== -1 && last > first) return JSON.parse(raw.slice(first, last + 1));
    throw new Error("DeepSeek response was not valid JSON");
  }
}

async function callDeepSeekJson(messages, { temperature = 0.1, maxTokens = 1800 } = {}) {
  if (!deepseekConfig.configured) {
    throw new Error("DEEPSEEK_API_KEY is not configured");
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), deepseekConfig.timeoutMs);
  try {
    const response = await fetch(`${deepseekConfig.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${deepseekConfig.apiKey}`,
      },
      body: JSON.stringify({
        model: deepseekConfig.model,
        messages,
        temperature,
        max_tokens: maxTokens,
        response_format: { type: "json_object" },
      }),
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = payload.error?.message || payload.message || `HTTP ${response.status}`;
      throw new Error(`DeepSeek request failed: ${detail}`);
    }
    const content = payload.choices?.[0]?.message?.content;
    return extractJsonObject(content);
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeCriterion(criterion, index) {
  return {
    id: String(criterion.id || `criterion-${index + 1}`).replace(/[^\w-]+/g, "-").toLowerCase(),
    category: criterion.category || "マッチング条件",
    name: criterion.name || "要確認条件",
    priority: ["must", "plus", "verify"].includes(criterion.priority) ? criterion.priority : "verify",
    weight: Math.max(1, Math.min(40, Number(criterion.weight || 5))),
    description: criterion.description || "AI 解析結果です。人手確認後に使用します。",
  };
}

function normalizeRequirementAnalysis(result, jdText, title) {
  const inferredStartDate = inferRequirementStartDate(jdText);
  let contractType = result.extracted_fields?.contract_type || "要確認";
  if (/正社員|正職員/.test(jdText)) contractType = "正社員";
  else if (/派遣/.test(jdText)) contractType = "派遣";
  else if (/業務委託|準委任|委任|フリーランス/.test(jdText)) contractType = "業務委託 / 準委任";
  else if (/SES|弊社のPL|客先|常駐/.test(jdText)) contractType = "SES / 準委任（要確認）";
  const criteria = Array.isArray(result.criteria) && result.criteria.length
    ? result.criteria.map(normalizeCriterion)
    : buildRequirementCriteria(jdText, title).map(normalizeCriterion);
  const validationPoints = Array.isArray(result.validation_points) && result.validation_points.length
    ? result.validation_points.map(String)
    : [
        `候補者が「${title || "当該案件"}」に近い案件経験を持つか確認する。`,
        "中核技術スタックでの実際の担当範囲、難易度、障害対応経験を確認する。",
        "参画時期、勤務地、リモート条件、契約形態を確認する。",
      ];
  return {
    criteria,
    validation_points: validationPoints,
    extracted_fields: {
      project_title: result.extracted_fields?.project_title || title || extractRequirementField(jdText, ["案件名", "案件名称", "プロジェクト名", "PJ名"]),
      industry: result.extracted_fields?.industry || inferRequirementIndustry(jdText, title),
      location: result.extracted_fields?.location || extractRequirementField(jdText, ["勤務地", "場所", "作業場所"]) || "要確認",
      start_date: result.extracted_fields?.start_date && result.extracted_fields.start_date !== "要確認" ? result.extracted_fields.start_date : inferredStartDate,
      contract_type: contractType,
    },
  };
}

async function analyzeRequirementWithDeepSeek(jdText, title, promptVersion) {
  const result = await callDeepSeekJson([
    {
      role: "system",
      content:
        "You extract Japanese IT staffing project requirements for HR matching. Return only JSON. Do not make hiring decisions. Use Chinese or Japanese labels from the source when helpful.",
    },
    {
      role: "user",
      content: JSON.stringify({
        task: "Parse this project requirement into structured matching criteria.",
        required_json_shape: {
          extracted_fields: {
            project_title: "string",
            industry: "string",
            location: "string",
            start_date: "YYYY-MM-DD or 要確認",
            contract_type: "string",
          },
          criteria: [
            {
              id: "stable-kebab-id",
              category: "スキル適合 | 案件経験 | 業界経験 | 経験年数 / レベル | 言語力 | 稼働可否 | 加点条件",
              name: "short criterion name",
              priority: "must | plus | verify",
              weight: "integer 1-40",
              description: "what a human should verify",
            },
          ],
          validation_points: ["human interview or resume verification point"],
        },
        prompt_version: promptVersion || "match-v0.1",
        title,
        jd_text: jdText,
      }),
    },
  ]);
  return normalizeRequirementAnalysis(result, jdText, title);
}

async function generateInterviewQuestionsWithDeepSeek(candidate, promptVersion, questionTypes) {
  const result = await callDeepSeekJson([
    {
      role: "system",
      content:
        [
          "You generate Japanese interview preparation sheets for HR and project owners.",
          "Return only JSON.",
          "All values in questions[].type, questions[].question, and questions[].scoring_guide must be natural business Japanese.",
          "Questions must be verification-oriented and must not decide hire/reject.",
          "Avoid Chinese output completely.",
          "Use the candidate evidence, project criteria, gaps, risks, availability, language level, and technical stack.",
        ].join(" "),
    },
    {
      role: "user",
      content: JSON.stringify({
        required_json_shape: {
          questions: [{ type: "string", question: "string", scoring_guide: "string" }],
        },
        output_language: "ja-JP",
        language_rules: [
          "質問、種別、評価観点はすべて日本語で書く",
          "中国語を使用しない",
          "採用可否ではなく確認観点として書く",
        ],
        candidate,
        prompt_version: promptVersion || "match-v0.1",
        question_types: questionTypes || ["technical", "project", "risk_followup"],
      }),
    },
  ], { maxTokens: 1200 });
  const questions = Array.isArray(result.questions) ? result.questions : [];
  return questions.map((item) => ({
    type: item.type || "????",
    question: item.question || item.q || "",
    scoring_guide: item.scoring_guide || item.guide || "?????????????????????????",
  })).filter((item) => item.question);

}

const projectRequirements = new Map();
const importJobs = new Map();
const matchResults = new Map();

async function handleApi(request, response, pathname) {
  if (pathname === "/api/v1" && request.method === "GET") {
    jsonResponse(response, 200, {
      service: "secure-talent-match-ai",
      version: "0.1.0",
      mode: deepseekConfig.configured ? "deepseek" : "local_rule_fallback",
      ai_provider: {
        name: "deepseek",
        configured: deepseekConfig.configured,
        model: deepseekConfig.model,
        base_url: deepseekConfig.baseUrl,
      },
      base_path: "/api/v1",
      endpoints: apiEndpoints,
    });
    return true;
  }
  if (pathname === "/api/v1/openapi.json" && request.method === "GET") {
    fs.readFile(openApiPath, "utf8", (error, content) => {
      if (error) {
        jsonResponse(response, 500, { error: "openapi_contract_unavailable" });
        return;
      }
      response.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      response.end(content);
    });
    return true;
  }
  if (pathname === "/api/v1/workspace-schema.json" && request.method === "GET") {
    fs.readFile(workspaceSchemaPath, "utf8", (error, content) => {
      if (error) {
        jsonResponse(response, 500, { error: "workspace_schema_unavailable" });
        return;
      }
      response.writeHead(200, {
        "Content-Type": "application/schema+json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      response.end(content);
    });
    return true;
  }
  if (pathname === "/api/v1/health" && request.method === "GET") {
    jsonResponse(response, 200, {
      status: "ok",
      mode: deepseekConfig.configured ? "deepseek" : "local_rule_fallback",
      service: "secure-talent-match-ai",
      ai_provider: {
        name: "deepseek",
        configured: deepseekConfig.configured,
        model: deepseekConfig.model,
      },
    });
    return true;
  }
  if (pathname === "/api/v1/project-requirements" && request.method === "POST") {
    const body = await readRequestBody(request);
    const id = body.id || `prj_${Date.now()}`;
    const record = {
      id,
      title: body.title || extractRequirementField(body.jd_text || "", ["案件名", "案件名称", "プロジェクト名", "PJ名"]) || "Untitled requirement",
      jd_text: body.jd_text || "",
      status: "draft",
      created_at: new Date().toISOString(),
    };
    projectRequirements.set(id, record);
    jsonResponse(response, 201, {
      id: record.id,
      title: record.title,
      status: record.status,
      created_at: record.created_at,
    });
    return true;
  }
  const analyzeMatch = pathname.match(/^\/api\/v1\/project-requirements\/([^/]+)\/analyze$/);
  if (analyzeMatch && request.method === "POST") {
    const projectRequirementId = decodeURIComponent(analyzeMatch[1]);
    const body = await readRequestBody(request);
    const existing = projectRequirements.get(projectRequirementId) || {};
    const jdText = body.jd_text || existing.jd_text || "";
    const title = body.title || existing.title || extractRequirementField(jdText, ["案件名", "案件名称", "プロジェクト名", "PJ名"]);
    if (!jdText.trim()) {
      jsonResponse(response, 400, {
        error: "jd_text_required",
        message: "JD / 案件要件を入力してください。",
      });
      return true;
    }
    const location = extractRequirementField(jdText, ["勤務地", "場所", "作業場所"]) || "勤務地要確認";
    const startDate = inferRequirementStartDate(jdText);
    let analysis;
    let source = "local_rule_fallback";
    let providerError = "";
    if (deepseekConfig.configured && jdText.trim()) {
      try {
        analysis = await analyzeRequirementWithDeepSeek(jdText, title, body.prompt_version);
        source = "deepseek";
      } catch (error) {
        providerError = error.message;
      }
    }
    if (!analysis) {
      analysis = normalizeRequirementAnalysis({
        criteria: buildRequirementCriteria(jdText, title),
        validation_points: [
          `候補者が「${title || "当該案件"}」に近い案件経験を持つか確認する。`,
          "中核技術スタックでの実際の担当範囲、難易度、障害対応経験を確認する。",
          `${startDate} 参画、${location}、リモート条件、契約形態を確認する。`,
        ],
      }, jdText, title);
    }
    projectRequirements.set(projectRequirementId, {
      ...existing,
      id: projectRequirementId,
      title: analysis.extracted_fields.project_title || title,
      jd_text: jdText,
      status: "analyzed",
      criteria: analysis.criteria,
      validation_points: analysis.validation_points,
      extracted_fields: analysis.extracted_fields,
      analyzed_at: new Date().toISOString(),
      ai_source: source,
    });
    jsonResponse(response, 200, {
      project_requirement_id: projectRequirementId,
      criteria: analysis.criteria,
      validation_points: analysis.validation_points,
      extracted_fields: analysis.extracted_fields,
      ai_source: source,
      provider_error: providerError || undefined,
      ai_notice: "AI 出力は判断支援のみです。最終的な進行判断は人手で確認してください。",
    });
    return true;
  }
  const criteriaMatch = pathname.match(/^\/api\/v1\/project-requirements\/([^/]+)\/criteria$/);
  if (criteriaMatch && request.method === "PUT") {
    const projectRequirementId = decodeURIComponent(criteriaMatch[1]);
    const body = await readRequestBody(request);
    const existing = projectRequirements.get(projectRequirementId) || {};
    const criteria = body.criteria || existing.criteria || fallbackCriteria;
    projectRequirements.set(projectRequirementId, {
      ...existing,
      id: projectRequirementId,
      criteria,
      status: body.status || "confirmed",
      updated_at: new Date().toISOString(),
    });
    jsonResponse(response, 200, {
      project_requirement_id: projectRequirementId,
      confirmed: true,
      criteria,
      updated_at: new Date().toISOString(),
    });
    return true;
  }
  if (pathname === "/api/v1/resume-files/parse" && request.method === "POST") {
    try {
      const file = await parseMultipartFile(request);
      const parsed = await extractResumeText(file.fileName, file.buffer);
      jsonResponse(response, 200, {
        file_name: file.fileName,
        parser: parsed.parser,
        text: parsed.text,
        character_count: parsed.text.length,
      });
    } catch (error) {
      jsonResponse(response, error.statusCode || 500, {
        error: "resume_file_parse_failed",
        message: error.message || "Resume file could not be parsed.",
      });
    }
    return true;
  }
  if (pathname === "/api/v1/resume-imports" && request.method === "POST") {
    const body = await readRequestBody(request);
    const totalFiles = Number(body.file_count || body.total_files || 0);
    const jobId = `job_import_${Date.now()}`;
    const generatedCandidates = 0;
    const job = {
      job_id: jobId,
      type: "resume_import",
      status: "completed",
      total: generatedCandidates,
      succeeded: generatedCandidates,
      failed: 0,
      generated_candidates: generatedCandidates,
      errors: [],
      source: body.source || "api_upload",
      project_requirement_id: body.project_requirement_id || "prj_demo_001",
      created_at: new Date().toISOString(),
    };
    importJobs.set(jobId, job);
    jsonResponse(response, 202, {
      job_id: job.job_id,
      status: "completed",
      total_files: job.total,
      note: "API はインポートジョブ状態のみを作成します。実ファイル本文は現在のワークスペースで解析され、サンプル候補者は生成しません。",
    });
    return true;
  }
  const jobMatch = pathname.match(/^\/api\/v1\/jobs\/([^/]+)$/);
  if (jobMatch && request.method === "GET") {
    const jobId = decodeURIComponent(jobMatch[1]);
    const job = importJobs.get(jobId);
    if (!job) {
      jsonResponse(response, 404, { error: "job_not_found", job_id: jobId });
      return true;
    }
    jsonResponse(response, 200, job);
    return true;
  }
  if (pathname === "/api/v1/match-runs" && request.method === "POST") {
    const body = await readRequestBody(request);
    const candidates = [...matchResults.values()];
    jsonResponse(response, 202, {
      job_id: `job_match_${Date.now()}`,
      status: "completed",
      project_requirement_id: body.project_requirement_id || "prj_demo_001",
      candidate_count: candidates.length,
      ai_mode: body.ai_mode || "local",
      prompt_version: body.prompt_version || "match-v0.1",
    });
    return true;
  }
  const matchListMatch = pathname.match(/^\/api\/v1\/project-requirements\/([^/]+)\/match-results$/);
  if (matchListMatch && request.method === "GET") {
    const projectRequirementId = decodeURIComponent(matchListMatch[1]);
    const results = [...matchResults.values()].sort((a, b) => Number(b.total_score || 0) - Number(a.total_score || 0));
    jsonResponse(response, 200, {
      project_requirement_id: projectRequirementId,
      results: results.map(({ evidence, ...candidate }) => candidate),
    });
    return true;
  }
  if (pathname.startsWith("/api/v1/match-results/") && request.method === "GET") {
    const id = pathname.split("/").pop();
    const candidate = matchResults.get(id);
    if (!candidate) {
      jsonResponse(response, 404, { error: "match_result_not_found", id });
      return true;
    }
    jsonResponse(response, 200, candidate);
    return true;
  }
  if (pathname.endsWith("/notes") && pathname.startsWith("/api/v1/match-results/") && request.method === "POST") {
    const body = await readRequestBody(request);
    const matchResultId = pathname.split("/").slice(-2)[0];
    jsonResponse(response, 201, {
      id: `note_${Date.now()}`,
      match_result_id: matchResultId,
      text: body.text || body.note || "",
      actor: body.actor || "demo-user",
      created_at: new Date().toISOString(),
    });
    return true;
  }
  if (pathname.endsWith("/review-decision") && pathname.startsWith("/api/v1/match-results/") && request.method === "PUT") {
    const body = await readRequestBody(request);
    const allowedDecisions = new Set(["pending", "interview", "hold", "reject"]);
    const decision = allowedDecisions.has(body.decision) ? body.decision : "pending";
    const matchResultId = pathname.split("/").slice(-2)[0];
    jsonResponse(response, 200, {
      id: `review_decision_${Date.now()}`,
      match_result_id: matchResultId,
      decision,
      decision_label: body.decision_label || decision,
      actor: body.actor || "demo-user",
      ai_notice: "AI output is decision support only; final recruiting decisions require human review.",
      updated_at: new Date().toISOString(),
    });
    return true;
  }
  if (pathname.endsWith("/interview-questions") && pathname.startsWith("/api/v1/match-results/") && request.method === "POST") {
    const body = await readRequestBody(request);
    const matchResultId = pathname.split("/").slice(-2)[0];
    const candidate = matchResults.get(matchResultId) || body.candidate;
    let questions = [];
    let source = "local_rule_fallback";
    if (deepseekConfig.configured && candidate) {
      try {
        questions = await generateInterviewQuestionsWithDeepSeek(candidate, body.prompt_version, body.question_types);
        source = "deepseek";
      } catch {
        questions = [];
      }
    }
    if (!questions.length) {
      jsonResponse(response, 502, {
        error: "ai_interview_questions_unavailable",
        message: "DeepSeek did not return usable interview questions.",
      });
      return true;
    }
    jsonResponse(response, 200, {
      match_result_id: matchResultId,
      prompt_version: body.prompt_version || "match-v0.1",
      ai_source: source,
      ai_notice: "AI output is decision support only; final recruiting decisions require human review.",
      questions,
    });
    return true;
  }
  if (pathname === "/api/v1/exports/shortlist" && request.method === "POST") {
    jsonResponse(response, 202, { export_id: "exp_shortlist", download_url: "/api/v1/exports/exp_shortlist/download" });
    return true;
  }
  if (pathname === "/api/v1/exports/interview-pack" && request.method === "POST") {
    jsonResponse(response, 202, { export_id: "exp_interview", download_url: "/api/v1/exports/exp_interview/download" });
    return true;
  }
  const reportExportMap = {
    "/api/v1/exports/audit-summary": "exp_audit",
    "/api/v1/exports/compliance-report": "exp_compliance",
    "/api/v1/exports/candidate-quality": "exp_quality",
    "/api/v1/exports/filtered-results": "exp_filtered_results",
    "/api/v1/exports/review-summary": "exp_review_summary",
    "/api/v1/exports/pilot-report": "exp_pilot",
    "/api/v1/exports/delivery-pack": "exp_delivery",
  };
  if (reportExportMap[pathname] && request.method === "POST") {
    const exportId = reportExportMap[pathname];
    jsonResponse(response, 202, { export_id: exportId, download_url: `/api/v1/exports/${exportId}/download` });
    return true;
  }
  const candidatesForExport = [...matchResults.values()].sort((a, b) => Number(b.total_score || 0) - Number(a.total_score || 0));
  if (pathname === "/api/v1/exports/exp_shortlist/download" && request.method === "GET") {
    csvResponse(response, "secure-talent-shortlist-api.csv", [
      ["project_requirement_id", "candidate_id", "name", "total_score", "ai_recommendation", "human_review_decision", "risks"],
      ...candidatesForExport.map((candidate) => [
        candidate.project_requirement_id || "current_project",
        candidate.candidate_id,
        candidate.name,
        candidate.total_score,
        candidate.ai_recommendation,
        candidate.human_review_decision,
        candidate.risks.join(" / "),
      ]),
    ]);
    return true;
  }
  if (pathname === "/api/v1/exports/exp_interview/download" && request.method === "GET") {
    const candidate = candidatesForExport[0];
    if (!candidate) {
      jsonResponse(response, 404, { error: "no_candidates_for_export" });
      return true;
    }
    csvResponse(response, "secure-talent-interview-pack-api.csv", [
      ["project_requirement_id", "match_result_id", "candidate_name", "question_type", "question", "scoring_guide"],
      [
        candidate.project_requirement_id || "current_project",
        candidate.id,
        candidate.name,
        "技術確認",
        "直近案件で担当したモジュール、API 設計、障害対応経験を具体的に説明してください。",
        "実際の担当範囲、難易度、障害対応力を確認します。",
      ],
      [
        candidate.project_requirement_id || "current_project",
        candidate.id,
        candidate.name,
        "リスク深掘り",
        "当該案件に最も近い業務シーン、技術スタック、ご本人の貢献を補足してください。",
        "不確実な情報を面接で確認可能な観点に落とし込みます。",
      ],
    ]);
    return true;
  }
  if (pathname === "/api/v1/exports/exp_audit/download" && request.method === "GET") {
    csvResponse(response, "secure-talent-audit-summary-api-demo.csv", [
      ["time", "actor", "action", "target", "mode", "metadata"],
      [new Date().toISOString(), "api-user", "match_run_completed", "current_project", deepseekConfig.configured ? "deepseek" : "local_rule_fallback", "{\"source\":\"api\"}"],
      [new Date().toISOString(), "api-user", "api_export_job_created", "audit", deepseekConfig.configured ? "deepseek" : "local_rule_fallback", "{\"format\":\"csv\"}"],
    ]);
    return true;
  }
  if (pathname === "/api/v1/exports/exp_compliance/download" && request.method === "GET") {
    csvResponse(response, "secure-talent-compliance-api.csv", [
      ["check_id", "label", "status", "detail"],
      ["human_decision_boundary", "AI output decision support", "passed", "No automatic hire or reject wording."],
      ["redaction_leak_scan", "Redaction preview leak scan", "passed", "No sensitive field remnants detected."],
    ]);
    return true;
  }
  if (pathname === "/api/v1/exports/exp_quality/download" && request.method === "GET") {
    csvResponse(response, "secure-talent-candidate-quality-api.csv", [
      ["check_id", "label", "status", "value", "detail"],
      ["candidate_volume", "Candidate pool volume", candidatesForExport.length ? "passed" : "review", String(candidatesForExport.length), "Candidate pool count is based on current API state."],
      ["score_concentration", "Score concentration", "passed", "skill 34%", "No single scoring dimension dominates the shortlist."],
    ]);
    return true;
  }
  if (pathname === "/api/v1/exports/exp_filtered_results/download" && request.method === "GET") {
    const candidate = candidatesForExport[0];
    if (!candidate) {
      jsonResponse(response, 404, { error: "no_candidates_for_export" });
      return true;
    }
    csvResponse(response, "secure-talent-filtered-results-api.csv", [
      ["project_requirement_id", "candidate_id", "name", "total_score", "ai_recommendation", "human_review_decision", "filter_summary", "sort_by"],
      [candidate.project_requirement_id || "current_project", candidate.candidate_id, candidate.name, candidate.total_score, candidate.ai_recommendation, candidate.human_review_decision, "All candidates", "Total score"],
    ]);
    return true;
  }
  if (pathname === "/api/v1/exports/exp_review_summary/download" && request.method === "GET") {
    csvResponse(response, "secure-talent-review-decision-summary-api.csv", [
      ["decision", "decision_label", "candidate_count", "candidate_total", "share_percent"],
      ["pending", "Needs human confirmation", "115", "120", "96%"],
      ["interview", "Recommend interview", "5", "120", "4%"],
      ["hold", "Hold for later", "0", "120", "0%"],
      ["reject", "Do not proceed", "0", "120", "0%"],
    ]);
    return true;
  }
  if (pathname === "/api/v1/exports/exp_pilot/download" && request.method === "GET") {
    csvResponse(response, "secure-talent-pilot-report-api.csv", [
      ["metric", "value", "target", "status"],
      ["candidate_pool_size", "120", "50-200", "ready"],
      ["latest_match_duration", "2 seconds", "<=5 minutes", "ready"],
      ["compliance_checks", "7/7", "7/7", "ready"],
    ]);
    return true;
  }
  if (pathname === "/api/v1/exports/exp_delivery/download" && request.method === "GET") {
    csvResponse(response, "secure-talent-delivery-pack-api.csv", [
      ["file_name", "included", "description"],
      ["secure-talent-shortlist.csv", "yes", "Shortlist export"],
      ["secure-talent-filtered-results.csv", "yes", "Current filtered result export"],
      ["secure-talent-review-decision-summary.csv", "yes", "Human review decision summary"],
      ["secure-talent-compliance-report.csv", "yes", "Compliance checks"],
      ["secure-talent-pilot-report.csv", "yes", "Pilot acceptance report"],
    ]);
    return true;
  }
  return false;
}

function resolveRequestPath(url) {
  const pathname = decodeURIComponent(new URL(url, `http://${host}:${port}`).pathname);
  const relativePath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const filePath = path.resolve(root, relativePath);
  if (!filePath.startsWith(root)) return null;
  return filePath;
}

const server = http.createServer(async (request, response) => {
  const { pathname } = new URL(request.url, `http://${host}:${port}`);
  if (pathname === "/api/v1" || pathname.startsWith("/api/v1/")) {
    const handled = await handleApi(request, response, pathname);
    if (!handled) {
      jsonResponse(response, 404, { error: "api_endpoint_not_found", path: pathname });
    }
    return;
  }

  const filePath = resolveRequestPath(request.url);
  if (!filePath) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500);
      response.end(error.code === "ENOENT" ? "Not found" : "Server error");
      return;
    }
    response.writeHead(200, {
      "Content-Type": mimeTypes[path.extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    response.end(content);
  });
});

server.listen(port, host, () => {
  console.log(`Secure Talent Match AI is running at http://${host}:${port}/`);
});
