const { spawn } = require("child_process");
const net = require("net");
const path = require("path");
const JSZip = require("jszip");

const root = path.resolve(__dirname, "..");
const host = "127.0.0.1";

function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on("error", reject);
    server.listen(0, host, () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function waitForServer(baseUrl, timeoutMs = 15000) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    async function poll() {
      try {
        const response = await fetch(`${baseUrl}/api/v1/health`);
        if (response.ok) {
          resolve();
          return;
        }
      } catch {
        // Server is still starting.
      }
      if (Date.now() - startedAt > timeoutMs) {
        reject(new Error(`API did not start within ${timeoutMs}ms`));
        return;
      }
      setTimeout(poll, 100);
    }
    poll();
  });
}

async function requestJson(baseUrl, pathname, options = {}) {
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  const response = await fetch(`${baseUrl}${pathname}`, {
    headers: { ...(isFormData ? {} : { "Content-Type": "application/json" }), ...(options.headers || {}) },
    ...options,
  });
  const body = await response.json();
  if (!response.ok) {
    throw new Error(`${options.method || "GET"} ${pathname} failed: ${response.status} ${JSON.stringify(body)}`);
  }
  return { status: response.status, body };
}

async function requestText(baseUrl, pathname, options = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, options);
  const body = await response.text();
  if (!response.ok) {
    throw new Error(`${options.method || "GET"} ${pathname} failed: ${response.status} ${body}`);
  }
  return { status: response.status, headers: response.headers, body };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function createDocxBuffer(text) {
  const escapeXml = (value) => String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`);
  zip.folder("_rels").file(".rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`);
  zip.folder("word").file("document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body><w:p><w:r><w:t>${escapeXml(text)}</w:t></w:r></w:p></w:body>
</w:document>`);
  return zip.generateAsync({ type: "nodebuffer" });
}

async function createXlsxBuffer(rows) {
  const escapeXml = (value) => String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
  const columnName = (index) => {
    let name = "";
    let value = index + 1;
    while (value > 0) {
      const remainder = (value - 1) % 26;
      name = String.fromCharCode(65 + remainder) + name;
      value = Math.floor((value - 1) / 26);
    }
    return name;
  };
  const sheetData = rows.map((row, rowIndex) => {
    const cells = row.map((cell, columnIndex) => {
      const ref = `${columnName(columnIndex)}${rowIndex + 1}`;
      return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(cell)}</t></is></c>`;
    }).join("");
    return `<row r="${rowIndex + 1}">${cells}</row>`;
  }).join("");
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`);
  zip.folder("_rels").file(".rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`);
  zip.folder("xl").file("workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="Candidates" sheetId="1" r:id="rId1"/></sheets>
</workbook>`);
  zip.folder("xl").folder("_rels").file("workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`);
  zip.folder("xl").folder("worksheets").file("sheet1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${sheetData}</sheetData>
</worksheet>`);
  return zip.generateAsync({ type: "nodebuffer" });
}

async function main() {
  const port = await findFreePort();
  const baseUrl = `http://${host}:${port}`;
  const child = spawn(process.execPath, [path.join(root, "scripts", "serve.js")], {
    cwd: root,
    env: { ...process.env, HOST: host, PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let stderr = "";
  child.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
  });

  try {
    await waitForServer(baseUrl);

    const catalog = await requestJson(baseUrl, "/api/v1");
    assert(catalog.body.base_path === "/api/v1", "catalog should expose base path");
    assert(Array.isArray(catalog.body.endpoints) && catalog.body.endpoints.length >= 10, "catalog should list endpoints");
    const endpointPaths = catalog.body.endpoints.map((endpoint) => `${endpoint.method} ${endpoint.path}`);
    assert(endpointPaths.includes("GET /api/v1/health"), "catalog should include health endpoint");
    assert(endpointPaths.includes("GET /api/v1/openapi.json"), "catalog should include OpenAPI endpoint");
    assert(endpointPaths.includes("GET /api/v1/workspace-schema.json"), "catalog should include workspace schema endpoint");
    assert(endpointPaths.includes("GET /api/v1/project-requirements/{id}/match-results"), "catalog should include match results endpoint");
    assert(endpointPaths.includes("POST /api/v1/match-results/{id}/notes"), "catalog should include human note endpoint");
    assert(endpointPaths.includes("PUT /api/v1/match-results/{id}/review-decision"), "catalog should include review decision endpoint");
    assert(endpointPaths.includes("POST /api/v1/resume-files/parse"), "catalog should include resume file parse endpoint");
    assert(endpointPaths.includes("GET /api/v1/exports/{id}/download"), "catalog should include export download endpoint");
    assert(endpointPaths.includes("POST /api/v1/exports/audit-summary"), "catalog should include audit export endpoint");
    assert(endpointPaths.includes("POST /api/v1/exports/compliance-report"), "catalog should include compliance export endpoint");
    assert(endpointPaths.includes("POST /api/v1/exports/candidate-quality"), "catalog should include quality export endpoint");
    assert(endpointPaths.includes("POST /api/v1/exports/filtered-results"), "catalog should include filtered results export endpoint");
    assert(endpointPaths.includes("POST /api/v1/exports/review-summary"), "catalog should include review summary export endpoint");
    assert(endpointPaths.includes("POST /api/v1/exports/pilot-report"), "catalog should include pilot export endpoint");
    assert(endpointPaths.includes("POST /api/v1/exports/delivery-pack"), "catalog should include delivery export endpoint");

    const openapi = await requestJson(baseUrl, "/api/v1/openapi.json");
    assert(openapi.body.openapi === "3.0.3", "OpenAPI document should use 3.0.3");
    assert(openapi.body.paths["/project-requirements"], "OpenAPI document should include project requirement path");
    assert(openapi.body.paths["/match-results/{id}"], "OpenAPI document should include match detail path");
    assert(openapi.body.paths["/match-results/{id}/notes"], "OpenAPI document should include notes path");
    assert(openapi.body.paths["/match-results/{id}/review-decision"], "OpenAPI document should include review decision path");
    assert(openapi.body.paths["/resume-files/parse"], "OpenAPI document should include resume file parse path");
    assert(openapi.body.paths["/workspace-schema.json"], "OpenAPI document should include workspace schema path");
    assert(openapi.body.components.schemas.WorkspaceState, "OpenAPI document should include workspace state schema");
    assert(openapi.body.components.schemas.WorkspaceState.properties.filters.properties.sortBy, "OpenAPI workspace state should include filters.sortBy");
    assert(openapi.body.paths["/exports/{id}/download"], "OpenAPI document should include export download path");
    assert(openapi.body.paths["/exports/audit-summary"], "OpenAPI document should include audit export path");
    assert(openapi.body.paths["/exports/compliance-report"], "OpenAPI document should include compliance export path");
    assert(openapi.body.paths["/exports/candidate-quality"], "OpenAPI document should include quality export path");
    assert(openapi.body.paths["/exports/filtered-results"], "OpenAPI document should include filtered results export path");
    assert(openapi.body.paths["/exports/review-summary"], "OpenAPI document should include review summary export path");
    assert(openapi.body.paths["/exports/pilot-report"], "OpenAPI document should include pilot export path");
    assert(openapi.body.paths["/exports/delivery-pack"], "OpenAPI document should include delivery export path");

    const workspaceSchema = await requestJson(baseUrl, "/api/v1/workspace-schema.json");
    assert(workspaceSchema.body.properties.workspaceSchemaVersion.const === "0.2.0", "workspace schema should expose version 0.2.0");
    assert(workspaceSchema.body.properties.reviewDecisions, "workspace schema should include review decisions");
    assert(workspaceSchema.body.properties.filters, "workspace schema should include filters");
    assert(workspaceSchema.body.$defs.filters.properties.sortBy, "workspace schema should include filters.sortBy");
    assert(workspaceSchema.body.properties.userRole, "workspace schema should include role field");
    assert(workspaceSchema.body.properties.lastMatchDurationMs, "workspace schema should include match duration field");

    const health = await requestJson(baseUrl, "/api/v1/health");
    assert(health.body.status === "ok", "health status should be ok");

    const requirement = await requestJson(baseUrl, "/api/v1/project-requirements", {
      method: "POST",
      body: JSON.stringify({ title: "Java backend pilot" }),
    });
    assert(requirement.status === 201, "project requirement should be created");
    assert(requirement.body.id, "project requirement id should be returned");

    const projectRequirementId = requirement.body.id;
    const analyzed = await requestJson(baseUrl, `/api/v1/project-requirements/${encodeURIComponent(projectRequirementId)}/analyze`, {
      method: "POST",
      body: JSON.stringify({
        jd_text: "案件名: 公共サービスシステム構築\n【必要スキル】Laravel + Filament、PostgreSQL、日本語流暢、外部API連携\n・作業期間：8～10月\n・勤務地：大森（常駐）",
      }),
    });
    assert(Array.isArray(analyzed.body.criteria) && analyzed.body.criteria.length >= 1, "criteria should be returned for real JD");
    assert(analyzed.body.ai_notice, "AI notice should be returned");

    const confirmedCriteria = await requestJson(baseUrl, `/api/v1/project-requirements/${encodeURIComponent(projectRequirementId)}/criteria`, {
      method: "PUT",
      body: JSON.stringify({ criteria: analyzed.body.criteria, status: "confirmed", actor: "demo-user" }),
    });
    assert(confirmedCriteria.body.confirmed === true, "criteria confirmation should be returned");
    assert(Array.isArray(confirmedCriteria.body.criteria), "confirmed criteria should echo criteria");

    const importJob = await requestJson(baseUrl, "/api/v1/resume-imports", { method: "POST", body: "{}" });
    assert(importJob.status === 202, "resume import should return accepted");
    assert(importJob.body.job_id, "resume import job id should be returned");

    const workbookBuffer = await createXlsxBuffer([
      ["name", "title", "skills"],
      ["Yamada Taro", "Laravel Engineer", "Laravel, Filament, PostgreSQL"],
    ]);
    const formData = new FormData();
    formData.append("file", new Blob([workbookBuffer]), "resume.xlsx");
    const parsedResume = await requestJson(baseUrl, "/api/v1/resume-files/parse", {
      method: "POST",
      body: formData,
    });
    assert(parsedResume.body.file_name === "resume.xlsx", "resume parser should return file name");
    assert(parsedResume.body.text.includes("Laravel"), "resume parser should extract Excel content");

    const docxBuffer = await createDocxBuffer("Word resume content: PostgreSQL and API integration");
    const docxFormData = new FormData();
    docxFormData.append("file", new Blob([docxBuffer]), "resume.docx");
    const parsedDocx = await requestJson(baseUrl, "/api/v1/resume-files/parse", {
      method: "POST",
      body: docxFormData,
    });
    assert(parsedDocx.body.file_name === "resume.docx", "resume parser should return Word file name");
    assert(parsedDocx.body.text.includes("PostgreSQL"), "resume parser should extract Word content");

    const job = await requestJson(baseUrl, `/api/v1/jobs/${encodeURIComponent(importJob.body.job_id)}`);
    assert(job.body.status === "completed", "import job should be completed");
    assert(job.body.type === "resume_import", "import job should include job type");
    assert(job.body.generated_candidates === 0, "API import job should not generate placeholder candidates");
    assert(Array.isArray(job.body.errors), "import job should include errors array");

    const matchRun = await requestJson(baseUrl, "/api/v1/match-runs", {
      method: "POST",
      body: JSON.stringify({
        project_requirement_id: projectRequirementId,
        candidate_scope: { source: "current_workspace" },
        ai_mode: "sanitized_api",
        prompt_version: "match-v0.1",
      }),
    });
    assert(matchRun.status === 202, "match run should return accepted");
    assert(matchRun.body.ai_mode === "sanitized_api", "match run should echo AI mode");
    assert(matchRun.body.prompt_version === "match-v0.1", "match run should echo prompt version");

    const results = await requestJson(baseUrl, `/api/v1/project-requirements/${encodeURIComponent(projectRequirementId)}/match-results`);
    assert(Array.isArray(results.body.results) && results.body.results.length === 0, "match results should be empty without real server-side candidates");

    const note = await requestJson(baseUrl, "/api/v1/match-results/local-test/notes", {
      method: "POST",
      body: JSON.stringify({ text: "Project owner confirmed payment domain follow-up.", actor: "demo-user" }),
    });
    assert(note.status === 201, "human note should be created");
    assert(note.body.match_result_id === "local-test", "human note should return match result id");
    assert(note.body.text.includes("payment domain"), "human note should echo note text");

    const reviewDecision = await requestJson(baseUrl, "/api/v1/match-results/local-test/review-decision", {
      method: "PUT",
      body: JSON.stringify({ decision: "interview", decision_label: "推荐面试", actor: "demo-user" }),
    });
    assert(reviewDecision.body.decision === "interview", "review decision should be saved");
    assert(reviewDecision.body.ai_notice, "review decision should include AI decision-support notice");

    const exportResult = await requestJson(baseUrl, "/api/v1/exports/shortlist", { method: "POST", body: "{}" });
    assert(exportResult.status === 202, "shortlist export should return accepted");
    assert(exportResult.body.download_url, "shortlist export should return download url");

    const shortlistCsv = await requestText(baseUrl, exportResult.body.download_url);
    assert(shortlistCsv.headers.get("content-type").includes("text/csv"), "shortlist download should be CSV");
    assert(shortlistCsv.body.includes("human_review_decision"), "shortlist CSV should include human review decision column");

    const auditExport = await requestJson(baseUrl, "/api/v1/exports/audit-summary", { method: "POST", body: "{}" });
    assert(auditExport.status === 202, "audit export should return accepted");
    const auditCsv = await requestText(baseUrl, auditExport.body.download_url);
    assert(auditCsv.body.includes("api_export_job_created"), "audit CSV should include export audit event");

    const complianceExport = await requestJson(baseUrl, "/api/v1/exports/compliance-report", { method: "POST", body: "{}" });
    assert(complianceExport.status === 202, "compliance export should return accepted");
    const complianceCsv = await requestText(baseUrl, complianceExport.body.download_url);
    assert(complianceCsv.body.includes("redaction_leak_scan"), "compliance CSV should include redaction leak scan");

    const qualityExport = await requestJson(baseUrl, "/api/v1/exports/candidate-quality", { method: "POST", body: "{}" });
    assert(qualityExport.status === 202, "quality export should return accepted");
    const qualityCsv = await requestText(baseUrl, qualityExport.body.download_url);
    assert(qualityCsv.body.includes("score_concentration"), "quality CSV should include score concentration");

    const filteredExport = await requestJson(baseUrl, "/api/v1/exports/filtered-results", { method: "POST", body: "{}" });
    assert(filteredExport.status === 202, "filtered results export should return accepted");
    assert(filteredExport.body.download_url, "filtered results export should return download url");

    const reviewSummaryExport = await requestJson(baseUrl, "/api/v1/exports/review-summary", { method: "POST", body: "{}" });
    assert(reviewSummaryExport.status === 202, "review summary export should return accepted");
    const reviewSummaryCsv = await requestText(baseUrl, reviewSummaryExport.body.download_url);
    assert(reviewSummaryCsv.body.includes("decision_label"), "review summary CSV should include decision label");

    const pilotExport = await requestJson(baseUrl, "/api/v1/exports/pilot-report", { method: "POST", body: "{}" });
    assert(pilotExport.status === 202, "pilot export should return accepted");
    const pilotCsv = await requestText(baseUrl, pilotExport.body.download_url);
    assert(pilotCsv.body.includes("latest_match_duration"), "pilot CSV should include match duration");

    const deliveryExport = await requestJson(baseUrl, "/api/v1/exports/delivery-pack", { method: "POST", body: "{}" });
    assert(deliveryExport.status === 202, "delivery export should return accepted");
    const deliveryCsv = await requestText(baseUrl, deliveryExport.body.download_url);
    assert(deliveryCsv.body.includes("secure-talent-compliance-report.csv"), "delivery CSV should include compliance file entry");
    assert(deliveryCsv.body.includes("secure-talent-filtered-results.csv"), "delivery CSV should include filtered results file entry");
    assert(deliveryCsv.body.includes("secure-talent-review-decision-summary.csv"), "delivery CSV should include review summary file entry");

    console.log("API smoke test passed: API contract is responding.");
  } finally {
    child.kill();
    if (stderr.trim()) {
      process.stderr.write(stderr);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
