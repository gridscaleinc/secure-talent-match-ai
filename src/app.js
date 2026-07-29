const APP_VERSION = "0.1.0";
const WORKSPACE_SCHEMA_VERSION = "0.2.0";
const STORAGE_KEY = "secureTalentMatchState";
const WORKSPACE_REQUIRED_FIELDS = [
  "appVersion",
  "workspaceSchemaVersion",
  "criteria",
  "validationPoints",
  "candidates",
  "notes",
  "auditLog",
  "reviewDecisions",
  "aiConfig",
  "apiMode",
  "userRole",
  "requirementConfirmed",
  "lastCsvMapping",
  "selectedCandidateId",
];

const state = {
  view: "needs",
  apiMode: false,
  selectedCandidateId: "",
  activeProjectId: "",
  projects: [],
  notes: [],
  interviewPacks: {},
  auditLog: [],
  userRole: "hr",
  reviewDecisions: {},
  shortlistIds: [],
  filters: {
    query: "",
    level: "all",
    reviewDecision: "all",
    sortBy: "total",
    shortlistOnly: false,
  },
  lastCsvMapping: [],
  lastSavedAt: "",
  lastMatchDurationMs: null,
  localStorageClearedAt: "",
  restoredFromStorage: false,
  requirementAnalysisInProgress: false,
  interviewGenerationInProgress: false,
  requirementConfirmed: false,
  aiConfig: {
    model: "ollama-qwen-local",
    promptVersion: "match-v0.1",
    redactionLevel: "standard",
  },
  criteria: [],
  validationPoints: [],
  candidates: [],
};

const viewTitles = {
  needs: "案件要件解析",
  import: "履歴書インポート",
  results: "マッチング結果",
  detail: "候補者詳細",
  interview: "面接質問",
};

const scoreLabels = {
  skill: "スキル適合",
  project: "案件経験",
  industry: "業界経験",
  seniority: "経験年数 / レベル",
  language: "言語力",
  availability: "稼働可否",
};

const criterionDimensionMap = {
  "skill-java": "skill",
  "project-payment": "project",
  industry: "industry",
  seniority: "seniority",
  language: "language",
  availability: "availability",
};

const reviewDecisionOptions = {
  pending: "人手確認待ち",
  interview: "面接へ進める",
  hold: "保留",
  reject: "見送り",
};

const rolePolicies = {
  hr: {
    label: "HR 採用責任者",
    permissions: ["要件解析", "履歴書インポート", "マッチング実行", "候補者レビュー", "すべての書き出し", "ワークスペース管理"],
    allowedActions: ["requirement", "import", "match", "review", "export", "workspace", "auditExport"],
  },
  owner: {
    label: "案件責任者",
    permissions: ["要件確認", "マッチング実行", "候補者レビュー", "面接準備", "結果書き出し"],
    allowedActions: ["requirement", "match", "review", "export", "auditExport"],
  },
  auditor: {
    label: "監査閲覧者",
    permissions: ["結果閲覧", "監査サマリーを書き出し", "コンプライアンスレポートを書き出し", "パイロットレポートを書き出し"],
    allowedActions: ["auditExport"],
  },
};

const roleControlledActions = [
  { selector: "#confirm-requirement", action: "requirement" },
  { selector: "#start-import", action: "import" },
  { selector: "#download-csv-template", action: "import" },
  { selector: "#resume-files", action: "import" },
  { selector: "#run-match", action: "match" },
  { selector: "#clear-filters", action: "review" },
  { selector: "#bulk-review-shortlist", action: "review" },
  { selector: "#clear-shortlist", action: "review" },
  { selector: "#review-decision", action: "review" },
  { selector: "#save-review-decision", action: "review" },
  { selector: "#save-note", action: "review" },
  { selector: "#generate-questions", action: "review" },
  { selector: "#generate-shortlist-interview-pack", action: "review" },
  { selector: "#export-filtered-results", action: "export" },
  { selector: "#export-shortlist", action: "export" },
  { selector: "#export-comparison", action: "export" },
  { selector: "#export-review-summary", action: "export" },
  { selector: "#export-interview-pack", action: "export" },
  { selector: "#export-shortlist-interview-pack", action: "export" },
  { selector: "#export-quality-report", action: "export" },
  { selector: "#export-delivery-pack", action: "export" },
  { selector: "#export-audit", action: "auditExport" },
  { selector: "#export-compliance", action: "auditExport" },
  { selector: "#export-pilot-report", action: "auditExport" },
  { selector: "#export-state", action: "workspace" },
  { selector: "#download-sample-workspace", action: "workspace" },
  { selector: "#import-state-trigger", action: "workspace" },
  { selector: "#clear-local-storage", action: "workspace" },
  { selector: "#prepare-pilot-demo", action: "workspace" },
  { selector: "#reset-demo", action: "workspace" },
  { selector: "#candidate-edit-form input", action: "review" },
  { selector: "#candidate-edit-form textarea", action: "review" },
  { selector: "#candidate-edit-form button", action: "review" },
  { selector: "#model-select", action: "workspace" },
  { selector: "#prompt-version", action: "workspace" },
  { selector: "#redaction-level", action: "workspace" },
  { selector: "#api-mode", action: "workspace" },
];

const statusRows = [
  ["履歴書 / 職務経歴書", "未インポート", "pending"],
  ["ATS CSV", "未インポート", "pending"],
];

function $(selector) {
  return document.querySelector(selector);
}

function $all(selector) {
  return [...document.querySelectorAll(selector)];
}

function on(selector, eventName, handler) {
  const element = $(selector);
  if (element) element.addEventListener(eventName, handler);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function createProjectDraft(overrides = {}) {
  const id = overrides.id || `project-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    apiRequirementId: overrides.apiRequirementId || "",
    title: overrides.title || "",
    jd: overrides.jd || "",
    industry: overrides.industry || "",
    location: overrides.location || "",
    startDate: overrides.startDate || "",
    employmentType: overrides.employmentType || "",
    criteria: Array.isArray(overrides.criteria) ? overrides.criteria : [],
    validationPoints: normalizeValidationPoints(overrides.validationPoints),
    requirementConfirmed: Boolean(overrides.requirementConfirmed),
    shortlistIds: Array.isArray(overrides.shortlistIds) ? overrides.shortlistIds : [],
    reviewDecisions: overrides.reviewDecisions && typeof overrides.reviewDecisions === "object" ? overrides.reviewDecisions : {},
    interviewPacks: overrides.interviewPacks && typeof overrides.interviewPacks === "object" ? overrides.interviewPacks : {},
    selectedCandidateId: overrides.selectedCandidateId || "",
    lastMatchDurationMs: Number.isFinite(overrides.lastMatchDurationMs) ? overrides.lastMatchDurationMs : null,
    updatedAt: overrides.updatedAt || new Date().toISOString(),
  };
}

function ensureProjects() {
  if (!Array.isArray(state.projects)) state.projects = [];
  if (!state.projects.length) {
    state.projects = [
      createProjectDraft({
        title: $("#project-title")?.value?.trim() || "",
        jd: $("#jd-input")?.value || "",
        industry: $("#industry")?.value || "",
        location: $("#location")?.value || "",
        startDate: $("#start-date")?.value || "",
        employmentType: $("#employment-type")?.value || "",
        criteria: state.criteria,
        validationPoints: state.validationPoints,
        requirementConfirmed: state.requirementConfirmed,
        shortlistIds: state.shortlistIds,
        reviewDecisions: state.reviewDecisions,
        interviewPacks: state.interviewPacks,
        selectedCandidateId: state.selectedCandidateId,
        lastMatchDurationMs: state.lastMatchDurationMs,
      }),
    ];
  }
  if (!state.activeProjectId || !state.projects.some((project) => project.id === state.activeProjectId)) {
    state.activeProjectId = state.projects[0].id;
  }
}

function activeProject() {
  ensureProjects();
  return state.projects.find((project) => project.id === state.activeProjectId) || state.projects[0];
}

function activeProjectRequirementId() {
  const project = activeProject();
  return project?.apiRequirementId || project?.id || "prj_demo_001";
}

function syncActiveProjectFromWorkspace() {
  ensureProjects();
  const project = activeProject();
  if (!project) return;
  project.title = $("#project-title")?.value?.trim() || project.title || "";
  project.jd = $("#jd-input")?.value || project.jd || "";
  project.industry = $("#industry")?.value || project.industry || "";
  project.location = $("#location")?.value || project.location || "";
  project.startDate = $("#start-date")?.value || project.startDate || "";
  project.employmentType = $("#employment-type")?.value || project.employmentType || "";
  project.criteria = cloneForStorage(state.criteria);
  project.validationPoints = cloneForStorage(state.validationPoints);
  project.requirementConfirmed = state.requirementConfirmed;
  project.shortlistIds = cloneForStorage(state.shortlistIds);
  project.reviewDecisions = cloneForStorage(state.reviewDecisions);
  project.interviewPacks = cloneForStorage(state.interviewPacks);
  project.selectedCandidateId = state.selectedCandidateId;
  project.lastMatchDurationMs = state.lastMatchDurationMs;
  project.updatedAt = new Date().toISOString();
}

function loadProjectIntoWorkspace(project) {
  if (!project) return;
  state.criteria = cloneForStorage(project.criteria || []);
  state.validationPoints = normalizeValidationPoints(project.validationPoints);
  state.requirementConfirmed = Boolean(project.requirementConfirmed);
  state.shortlistIds = cloneForStorage(project.shortlistIds || []);
  state.reviewDecisions = cloneForStorage(project.reviewDecisions || {});
  state.interviewPacks = cloneForStorage(project.interviewPacks || {});
  state.selectedCandidateId = project.selectedCandidateId || state.candidates[0]?.id || "";
  if (!state.candidates.some((candidate) => candidate.id === state.selectedCandidateId)) {
    state.selectedCandidateId = state.candidates[0]?.id || "";
  }
  state.lastMatchDurationMs = Number.isFinite(project.lastMatchDurationMs) ? project.lastMatchDurationMs : null;
  if ($("#project-title")) $("#project-title").value = project.title || "";
  if ($("#jd-input")) $("#jd-input").value = project.jd || "";
  if ($("#industry")) $("#industry").value = project.industry || "";
  if ($("#location")) $("#location").value = project.location || "";
  if ($("#start-date")) $("#start-date").value = project.startDate || "";
  if ($("#employment-type")) $("#employment-type").value = project.employmentType || "";
}

function renderProjectManager() {
  const select = $("#project-select");
  const count = $("#project-count");
  if (!select) return;
  ensureProjects();
  select.innerHTML = state.projects
    .map((project) => `<option value="${escapeHtml(project.id)}">${escapeHtml(project.title || "未命名案件")}</option>`)
    .join("");
  select.value = state.activeProjectId;
  if (count) count.textContent = `${state.projects.length} 件`;
}

function switchActiveProject(event) {
  syncActiveProjectFromWorkspace();
  state.activeProjectId = event.target.value;
  loadProjectIntoWorkspace(activeProject());
  saveState();
  refreshWorkspaceViews();
  showToast("案件を切り替えました。");
}

function createNewProject() {
  syncActiveProjectFromWorkspace();
  const project = createProjectDraft({ title: `新規案件 ${state.projects.length + 1}` });
  state.projects.unshift(project);
  state.activeProjectId = project.id;
  loadProjectIntoWorkspace(project);
  saveState();
  refreshWorkspaceViews();
  showToast("新しい案件を作成しました。");
}

function updateActiveProjectTitleFromInput() {
  const project = activeProject();
  if (!project) return;
  const title = $("#project-title")?.value.trim() || "";
  project.title = title || project.title || "";
  project.updatedAt = new Date().toISOString();
  renderProjectManager();
}

function setRequirementAnalysisLoading(isLoading, message = "AI \u304c\u6848\u4ef6\u8981\u4ef6\u3092\u89e3\u6790\u3057\u3066\u3044\u307e\u3059...") {
  const form = $("#requirement-form");
  const button = $("#analyze-requirement-button");
  const progress = $("#analysis-progress");
  const progressText = $("#analysis-progress-text");
  const lockedSelectors = [
    "#project-select",
    "#new-project",
    "#project-title",
    "#jd-input",
    "#industry",
    "#location",
    "#start-date",
    "#employment-type",
  ];
  if (form) {
    form.classList.toggle("is-locked", isLoading);
    form.setAttribute("aria-busy", String(isLoading));
  }
  if (button) {
    button.disabled = isLoading;
    button.textContent = isLoading ? "\u89e3\u6790\u4e2d..." : "\u89e3\u6790\u3057\u3066\u6761\u4ef6\u3092\u66f4\u65b0";
  }
  lockedSelectors.forEach((selector) => {
    const element = $(selector);
    if (element) element.disabled = isLoading;
  });
  if (progress) progress.hidden = !isLoading;
  if (progressText) progressText.textContent = message;
}

function setInterviewGenerationLoading(isLoading, message = "AI \u304c\u9762\u63a5\u6e96\u5099\u8868\u3092\u751f\u6210\u3057\u3066\u3044\u307e\u3059...") {
  const progress = $("#interview-progress");
  const progressText = $("#interview-progress-text");
  const primaryButton = $("#generate-questions");
  const shortlistButton = $("#generate-shortlist-interview-pack");
  const exportButton = $("#export-interview-pack");
  const shortlistExportButton = $("#export-shortlist-interview-pack");
  const panel = progress?.closest(".panel");
  if (panel) {
    panel.classList.toggle("is-locked", isLoading);
    panel.setAttribute("aria-busy", String(isLoading));
  }
  if (progress) progress.hidden = !isLoading;
  if (progressText) progressText.textContent = message;
  if (primaryButton) {
    primaryButton.disabled = isLoading;
    primaryButton.textContent = isLoading ? "\u751f\u6210\u4e2d..." : "\u9762\u63a5\u6e96\u5099\u8868\u3092\u751f\u6210";
  }
  if (shortlistButton) {
    shortlistButton.disabled = isLoading;
    shortlistButton.textContent = isLoading
      ? "\u751f\u6210\u4e2d..."
      : "\u30b7\u30e7\u30fc\u30c8\u30ea\u30b9\u30c8\u9762\u63a5\u30d1\u30c3\u30af\u3092\u751f\u6210";
  }
  [exportButton, shortlistExportButton].forEach((button) => {
    if (button) button.disabled = isLoading;
  });
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove("is-visible"), 2600);
}

function cloneForStorage(value) {
  return JSON.parse(JSON.stringify(value));
}

function loadSavedState() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return;
    const parsed = JSON.parse(saved);
    applyWorkspaceState(parsed);
    state.restoredFromStorage = true;
  } catch (error) {
    console.warn("Unable to restore local workspace state", error);
  }
}

function applyWorkspaceState(parsed) {
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Invalid workspace JSON");
  }
  if (Array.isArray(parsed.criteria)) state.criteria = parsed.criteria;
  if (Array.isArray(parsed.validationPoints)) state.validationPoints = normalizeValidationPoints(parsed.validationPoints);
  if (Array.isArray(parsed.candidates)) {
    state.candidates = dedupeCandidateRecords(parsed.candidates.filter(isRealCandidateRecord).map(normalizeCandidateRecord));
  }
  if (Array.isArray(parsed.notes)) state.notes = parsed.notes;
  if (parsed.interviewPacks && typeof parsed.interviewPacks === "object") state.interviewPacks = parsed.interviewPacks;
  if (Array.isArray(parsed.projects)) state.projects = parsed.projects.map((project) => createProjectDraft(project));
  if (parsed.activeProjectId) state.activeProjectId = parsed.activeProjectId;
  if (Array.isArray(parsed.auditLog)) state.auditLog = parsed.auditLog;
  if (parsed.reviewDecisions && typeof parsed.reviewDecisions === "object") {
    state.reviewDecisions = parsed.reviewDecisions;
  }
  if (Array.isArray(parsed.shortlistIds)) {
    const candidateIds = new Set(state.candidates.map((candidate) => candidate.id));
    state.shortlistIds = [...new Set(parsed.shortlistIds)].filter((id) => candidateIds.has(id));
  }
  if (parsed.filters && typeof parsed.filters === "object") {
    state.filters = { ...state.filters, ...parsed.filters };
  }
  if (Array.isArray(parsed.lastCsvMapping)) state.lastCsvMapping = sanitizeCsvMapping(parsed.lastCsvMapping);
  if (parsed.lastSavedAt) state.lastSavedAt = parsed.lastSavedAt;
  if (Number.isFinite(parsed.lastMatchDurationMs)) state.lastMatchDurationMs = parsed.lastMatchDurationMs;
  if (typeof parsed.requirementConfirmed === "boolean") state.requirementConfirmed = parsed.requirementConfirmed;
  if (parsed.aiConfig && typeof parsed.aiConfig === "object") {
    state.aiConfig = { ...state.aiConfig, ...parsed.aiConfig };
  }
  if (typeof parsed.apiMode === "boolean") state.apiMode = parsed.apiMode;
  if (rolePolicies[parsed.userRole]) state.userRole = parsed.userRole;
  if (parsed.selectedCandidateId) state.selectedCandidateId = parsed.selectedCandidateId;
  if (!state.candidates.some((candidate) => candidate.id === state.selectedCandidateId)) {
    state.selectedCandidateId = state.candidates[0]?.id || "";
  }
  ensureProjects();
  loadProjectIntoWorkspace(activeProject());
}

function isRealCandidateRecord(candidate) {
  if (!candidate || typeof candidate !== "object") return false;
  const id = String(candidate.id || "");
  const name = String(candidate.name || "");
  if (/^(cand-[abc]|sample-|api-match_seed_|match_seed_|upload-\d+-sample)/i.test(id)) return false;
  if (/^(Candidate [ABC]|Sample Candidate|Candidate Demo)$/i.test(name)) return false;
  return true;
}

function normalizeCandidateRecord(candidate) {
  const normalized = { ...candidate };
  normalized.strengths = (candidate.strengths || []).map((item) => String(item)
    .replaceAll("Java 相关经验有迹象", "Java 関連経験の記載があります。")
    .replaceAll("可作为历史人才库候选人保留", "過去候補者として確認対象にできます。")
    .replaceAll("领域经验与需求接近", "業務領域の経験が案件に近い可能性があります。")
    .replaceAll("可通过面试确认项目相似度", "面接で案件類似度を確認してください。")
    .replaceAll("语言能力有证据", "言語能力の記載があります。")
    .replaceAll("语言能力待确认", "言語能力は確認してください。"));
  normalized.gaps = (candidate.gaps || []).map((item) => String(item)
    .replaceAll("Spring Boot 深度需确认", "Spring Boot の経験深度を確認してください。")
    .replaceAll("Spring Boot 证据不足", "Spring Boot の証拠が不足しています。")
    .replaceAll("云平台实际职责需确认", "クラウドでの実際の責任範囲を確認してください。")
    .replaceAll("AWS / 云平台经验未确认", "AWS / クラウド経験は未確認です。"));
  normalized.risks = (candidate.risks || []).map((item) => String(item)
    .replaceAll("支付或金融项目证据不足", "決済・金融案件の証拠が不足しています。")
    .replaceAll("日语商务沟通需要确认", "日本語ビジネスコミュニケーションの確認が必要です。")
    .replaceAll("到岗时间未确认", "参画可能時期が未確認です。"));
  normalized.summary = String(candidate.summary || "")
    .replaceAll("上传文件", "アップロードファイル")
    .replaceAll("生成的候选人画像。已根据原文证据进行保守评分，请 HR 复核。", "から作成した候補者プロフィールです。抽出内容と案件要件に基づいて暫定スコアを計算しています。");
  normalized.evidence = candidateDisplayEvidence(normalized);
  return normalized;
}

function normalizeValidationPoint(point) {
  return String(point || "")
    .replaceAll("确认候选人与支付系统项目最接近的真实职责。", "候補者が決済システム案件で担った実際の職責を確認してください。")
    .replaceAll("确认候选人与支付系统项目最接近的真实职责", "候補者が決済システム案件で担った実際の職責を確認してください。")
    .replaceAll("确认到岗时间、东京混合办公和日语沟通可行性。", "参画可能時期、東京でのハイブリッド勤務、日本語コミュニケーションの可否を確認してください。")
    .replaceAll("确认到岗时间、东京混合办公和日语沟通可行性", "参画可能時期、東京でのハイブリッド勤務、日本語コミュニケーションの可否を確認してください。")
    .replaceAll("确认候选人", "候補者を確認")
    .replaceAll("支付系统项目", "決済システム案件")
    .replaceAll("真实职责", "実際の職責")
    .replaceAll("到岗时间", "参画可能時期")
    .replaceAll("东京混合办公", "東京でのハイブリッド勤務")
    .replaceAll("日语沟通", "日本語コミュニケーション")
    .replaceAll("可行性", "可否")
    .replaceAll("确认", "確認");
}

function normalizeValidationPoints(points) {
  return (Array.isArray(points) ? points : [])
    .map(normalizeValidationPoint)
    .map((point) => point.trim())
    .filter(Boolean);
}

function candidateSourceFileName(candidate) {
  const explicit = candidate.sourceFileName || candidate.source_file_name || candidate.fileName || "";
  const evidenceText = candidate.evidence?.find((item) => /\.(docx|xlsx|txt|json|csv)\b/i.test(String(item.text || "")))?.text || "";
  const source = String(explicit || evidenceText).split(" / ")[0].trim();
  return source.replace(/^.*[\\/]/, "");
}

function normalizeDedupeText(value) {
  return String(value || "")
    .normalize("NFKC")
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/^\d+[_\s-]*/, "")
    .replace(/[＿_\s・.,，、。/\\()（）[\]【】「」"'`-]+/g, "")
    .trim()
    .toLowerCase();
}

function candidateEvidenceText(candidate) {
  return [
    candidate.name,
    candidate.title,
    candidate.summary,
    ...(candidate.evidence || []).map((item) => item.text),
  ].join("\n");
}

function candidateContactDedupeKey(candidate) {
  const text = candidateEvidenceText(candidate);
  const email = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0]?.toLowerCase();
  if (email) return `email:${email}`;
  const phone = text.match(/(?:\+?\d[\d\s().-]{7,}\d)/)?.[0]?.replace(/\D/g, "");
  if (phone && phone.length >= 8) return `phone:${phone}`;
  return "";
}

function candidateIdentityName(candidate) {
  const sourceFile = candidateSourceFileName(candidate);
  const sourceBase = normalizeDedupeText(sourceFile);
  const rawName = String(candidate.name || "");
  const csvName = rawName.includes(" / ") ? rawName.split(" / ").pop() : "";
  const displayName = normalizeDedupeText(csvName || rawName);
  return displayName || sourceBase;
}

function candidateDedupeKey(candidate) {
  const contactKey = candidateContactDedupeKey(candidate);
  if (contactKey) return contactKey;
  const sourceFile = candidateSourceFileName(candidate);
  const sourceBase = normalizeDedupeText(sourceFile);
  const identityName = candidateIdentityName(candidate);
  const normalizedTitle = normalizeDedupeText(candidate.title);
  if (identityName && normalizedTitle) return `person:${identityName}:${normalizedTitle}`;
  if (/\.(docx|xlsx|txt|json)$/i.test(sourceFile) && sourceBase) return `resume-file:${sourceBase}`;
  return [
    "candidate",
    normalizeDedupeText(candidate.name),
    normalizedTitle,
    normalizeDedupeText(String(candidate.summary || "").slice(0, 160)),
  ].join(":");
}

function sanitizeCsvMapping(mapping) {
  return (Array.isArray(mapping) ? mapping : [])
    .filter((field) => field && String(field.header || "").trim())
    .filter((field) => String(field.header || "").trim().toLowerCase() !== "field")
    .map((field) => ({
      header: String(field.header).trim(),
      mappedTo: field.mappedTo || guessMappedField(String(field.header).trim()),
    }));
}

function dedupeCandidateRecords(candidates) {
  const seen = new Set();
  return candidates.filter((candidate) => {
    const key = candidateDedupeKey(candidate);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function canUseAction(action) {
  return rolePolicies[state.userRole]?.allowedActions.includes(action);
}

function validateWorkspacePayload(parsed) {
  const errors = [];
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { valid: false, errors: ["ファイル内容はワークスペース JSON オブジェクトではありません。"] };
  }
  WORKSPACE_REQUIRED_FIELDS.forEach((field) => {
    if (!(field in parsed)) errors.push(`必須フィールドが不足しています：${field}`);
  });
  ["criteria", "validationPoints", "candidates", "notes", "auditLog", "lastCsvMapping"].forEach((field) => {
    if (field in parsed && !Array.isArray(parsed[field])) errors.push(`フィールド型エラー：${field} は配列である必要があります`);
  });
  ["reviewDecisions", "aiConfig"].forEach((field) => {
    if (field in parsed && (!parsed[field] || typeof parsed[field] !== "object" || Array.isArray(parsed[field]))) {
      errors.push(`フィールド型エラー：${field} はオブジェクトである必要があります`);
    }
  });
  ["apiMode", "requirementConfirmed"].forEach((field) => {
    if (field in parsed && typeof parsed[field] !== "boolean") errors.push(`フィールド型エラー：${field} は boolean である必要があります`);
  });
  if (parsed.userRole && !rolePolicies[parsed.userRole]) errors.push("フィールド値エラー：userRole は hr、owner、auditor のいずれかである必要があります");
  if (parsed.workspaceSchemaVersion && parsed.workspaceSchemaVersion !== WORKSPACE_SCHEMA_VERSION) {
    errors.push(`schema バージョンが一致しません：現在サポートしているのは ${WORKSPACE_SCHEMA_VERSION} です`);
  }
  return { valid: errors.length === 0, errors };
}

function renderWorkspaceImportStatus(result) {
  const target = $("#workspace-import-status");
  if (!target) return;
  if (!result) {
    target.className = "workspace-import-status";
    target.textContent = "外部ワークスペースはまだインポートされていません。";
    return;
  }
  target.className = `workspace-import-status ${result.valid ? "is-ready" : "is-failed"}`;
  target.innerHTML = result.valid
    ? `<strong>インポート検証に成功しました</strong><span>${result.fileName} · schema ${result.schemaVersion} · 候補者 ${result.candidateCount} · メモ ${result.noteCount} · 監査 ${result.auditCount}</span>`
    : `<strong>インポート検証に失敗しました</strong><span>${result.fileName}</span><ul>${result.errors.map((error) => `<li>${error}</li>`).join("")}</ul>`;
}

function renderAutoSaveStatus() {
  const element = $("#auto-save-status");
  if (!element) return;
  const savedText = state.lastSavedAt
    ? new Date(state.lastSavedAt).toLocaleString("ja-JP", { hour12: false })
    : "未保存";
  const hasSavedSnapshot = Boolean(window.localStorage.getItem(STORAGE_KEY));
  const storageText = hasSavedSnapshot
    ? savedText
    : state.localStorageClearedAt
      ? `クリア済み（${new Date(state.localStorageClearedAt).toLocaleString("ja-JP", { hour12: false })}）`
      : savedText;
  const modeText = state.apiMode ? "マスキング API 拡張" : "ローカル優先";
  const roleText = rolePolicies[state.userRole]?.label || rolePolicies.hr.label;
  element.textContent = `自動保存：${storageText} · ${modeText} · ${roleText} · 候補者 ${state.candidates.length} · ショートリスト ${state.shortlistIds.length} · 監査 ${state.auditLog.length}`;
}

function renderRolePermissions() {
  const roleSelect = $("#role-select");
  if (roleSelect) roleSelect.value = state.userRole;
  const policy = rolePolicies[state.userRole] || rolePolicies.hr;
  const list = $("#role-permission-list");
  if (list) {
    list.innerHTML = policy.permissions
      .map((permission) => `<span>${permission}</span>`)
      .join("");
  }
  roleControlledActions.forEach(({ selector, action }) => {
    $all(selector).forEach((element) => {
      element.disabled = !canUseAction(action);
      element.classList.toggle("is-role-locked", element.disabled);
      if (element.disabled) {
        element.title = `${policy.label} 无权执行此操作`;
      } else {
        element.removeAttribute("title");
      }
    });
  });
}

function saveState() {
  syncActiveProjectFromWorkspace();
  state.lastSavedAt = new Date().toISOString();
  const snapshot = {
    appVersion: APP_VERSION,
    workspaceSchemaVersion: WORKSPACE_SCHEMA_VERSION,
    criteria: cloneForStorage(state.criteria),
    validationPoints: cloneForStorage(state.validationPoints),
    projects: cloneForStorage(state.projects),
    activeProjectId: state.activeProjectId,
    candidates: cloneForStorage(state.candidates),
    notes: cloneForStorage(state.notes),
    interviewPacks: cloneForStorage(state.interviewPacks),
    auditLog: cloneForStorage(state.auditLog).slice(0, 200),
    reviewDecisions: cloneForStorage(state.reviewDecisions),
    shortlistIds: cloneForStorage(state.shortlistIds),
    filters: cloneForStorage(state.filters),
    lastCsvMapping: cloneForStorage(sanitizeCsvMapping(state.lastCsvMapping)),
    lastSavedAt: state.lastSavedAt,
    lastMatchDurationMs: state.lastMatchDurationMs,
    requirementConfirmed: state.requirementConfirmed,
    aiConfig: cloneForStorage(state.aiConfig),
    apiMode: state.apiMode,
    userRole: state.userRole,
    selectedCandidateId: state.selectedCandidateId,
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  renderAutoSaveStatus();
}

function recordAudit(action, target, metadata = {}) {
  state.auditLog.unshift({
    time: new Date().toISOString(),
    actor: "demo-user",
    action,
    target,
    mode: state.apiMode ? "sanitized_api" : "local",
    metadata: {
      ...metadata,
      model: state.aiConfig.model,
      promptVersion: state.aiConfig.promptVersion,
      redactionLevel: state.aiConfig.redactionLevel,
    },
  });
  state.auditLog = state.auditLog.slice(0, 200);
  saveState();
  renderAuditTimeline();
  renderApiFlowStatus();
}

function recommendationFromScore(total) {
  if (total >= 80) return { level: "優先確認推奨", levelType: "strong" };
  if (total >= 65) return { level: "面接確認推奨", levelType: "possible" };
  if (total >= 50) return { level: "人手レビュー推奨", levelType: "review" };
  return { level: "優先度低", levelType: "review" };
}

function reviewDecisionFor(candidateId) {
  const value = state.reviewDecisions[candidateId] || "pending";
  return reviewDecisionOptions[value] ? value : "pending";
}

function buildReviewDecisionCounts() {
  return Object.keys(reviewDecisionOptions).reduce((counts, decision) => {
    counts[decision] = state.candidates.filter((candidate) => reviewDecisionFor(candidate.id) === decision).length;
    return counts;
  }, {});
}

function formatDuration(milliseconds) {
  if (!Number.isFinite(milliseconds)) return "未実行";
  if (milliseconds < 1000) return "<1 秒";
  const seconds = Math.round(milliseconds / 1000);
  if (seconds < 60) return `${seconds} 秒`;
  return `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`;
}

function dimensionForCriterion(criterion) {
  if (criterionDimensionMap[criterion.id]) return criterionDimensionMap[criterion.id];
  const source = `${criterion.category || ""} ${criterion.name || ""}`.toLowerCase();
  if (/スキル|skill|技術|php|laravel|filament|postgresql|aws|api/.test(source)) return "skill";
  if (/案件|project|経験|連携|業務|構築|リファクタリング/.test(source)) return "project";
  if (/業界|industry|公共|金融|医療|ec|saas/.test(source)) return "industry";
  if (/年数|seniority|レベル|年以上/.test(source)) return "seniority";
  if (/言語|language|日本語|jlpt/.test(source)) return "language";
  if (/稼働|availability|勤務地|参画|常駐|契約/.test(source)) return "availability";
  return "project";
}

function runLocalMatching(startedAt = Date.now()) {
  const totalWeight = state.criteria.reduce((sum, criterion) => sum + Number(criterion.weight || 0), 0) || 1;
  state.candidates = state.candidates.map((candidate) => {
    const weightedScore = state.criteria.reduce((sum, criterion) => {
      const dimension = dimensionForCriterion(criterion);
      const score = dimension ? candidate.scores[dimension] || 0 : 0;
      return sum + score * Number(criterion.weight || 0);
    }, 0);
    const total = Math.round(weightedScore / totalWeight);
    return {
      ...candidate,
      total,
      ...recommendationFromScore(total),
    };
  });
  state.candidates.sort((a, b) => b.total - a.total);
  state.selectedCandidateId = state.candidates[0]?.id || state.selectedCandidateId;
  renderCandidateList();
  renderCandidateDetail();
  renderRedactionPreview();
  renderComplianceChecks();
  state.lastMatchDurationMs = Date.now() - startedAt;
  saveState();
  recordAudit("match_run_completed", activeProjectRequirementId(), {
    candidateCount: state.candidates.length,
    totalWeight,
    requirementConfirmed: state.requirementConfirmed,
    source: "local",
    durationMs: state.lastMatchDurationMs,
    targetDurationMs: 300000,
    performanceReady: state.lastMatchDurationMs <= 300000,
  });
  renderMatchHistory();
  showToast("現在の重みに基づいてマッチングを再実行しました。");
}

async function runApiMatching(startedAt = Date.now()) {
  renderApiHealthStatus("マッチングタスクを実行中...", "pending");
  const response = await fetch("/api/v1/match-runs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      project_requirement_id: activeProjectRequirementId(),
      candidate_scope: { source: "current_workspace" },
      ai_mode: "sanitized_api",
      prompt_version: state.aiConfig.promptVersion,
    }),
  });
  if (!response.ok) throw new Error(`match-runs HTTP ${response.status}`);
  const job = await response.json();
  recordAudit("api_match_run_created", job.job_id || "job_match_demo", {
    status: job.status,
    projectRequirementId: job.project_requirement_id || activeProjectRequirementId(),
    candidateCount: job.candidate_count || 0,
  });
  await syncApiResults();
  state.lastMatchDurationMs = Date.now() - startedAt;
  recordAudit("match_run_completed", activeProjectRequirementId(), {
    candidateCount: state.candidates.length,
    totalWeight: state.criteria.reduce((sum, criterion) => sum + Number(criterion.weight || 0), 0) || 1,
    requirementConfirmed: state.requirementConfirmed,
    source: "api",
    durationMs: state.lastMatchDurationMs,
    targetDurationMs: 300000,
    performanceReady: state.lastMatchDurationMs <= 300000,
  });
  saveState();
  renderMatchHistory();
    showToast("API マッチングが完了し、候補者結果を同期しました。");
}

async function runMatching() {
  const startedAt = Date.now();
  if (!state.candidates.length) {
    showToast("候補者データがありません。先に実際の履歴書または ATS CSV をインポートしてください。");
    recordAudit("match_run_blocked_no_candidates", "workspace", { requirementConfirmed: state.requirementConfirmed });
    return;
  }
  if (state.apiMode) {
    try {
      await runApiMatching(startedAt);
      return;
    } catch (error) {
      console.warn("Unable to run matching with API", error);
      recordAudit("api_match_run_failed", activeProjectRequirementId(), { message: error.message });
      showToast("API マッチングに失敗したため、ローカルスコアリングで続行しました。");
    }
  }
  runLocalMatching(startedAt);
}

function redactText(text) {
  const redacted = text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[EMAIL]")
    .replace(/\+?\d[\d\s().-]{7,}\d/g, "[PHONE]")
    .replace(/(株式会社|有限会社|合同会社)[^\s,，。]{1,24}/g, "[COMPANY]")
    .replace(/([A-Z][a-z]+)\s([A-Z][a-z]+)/g, "[CANDIDATE_NAME]")
    .replace(/(年収|希望単価|薪资|給与)[:：]?\s?[0-9万万円円,.\s]+/g, "$1 [SALARY]");
  if (state.aiConfig.redactionLevel !== "strict") return redacted;
  return redacted
    .replace(/(project|项目|案件)[:：]?\s?[^\n/。；;]{4,60}/gi, "$1 [PROJECT]")
    .replace(/(client|customer|客户|顧客)[:：]?\s?[^\n/。；;]{2,40}/gi, "$1 [CLIENT]");
}

function detectSensitiveDataLeaks(text) {
  const patterns = [
    { type: "email", pattern: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi },
    { type: "phone", pattern: /\+?\d[\d\s().-]{7,}\d/g },
    { type: "company", pattern: /(株式会社|有限会社|合同会社)[^\s,，。]{1,24}/g },
    { type: "candidate_name", pattern: /\b[A-Z][a-z]+\s[A-Z][a-z]+\b/g },
    { type: "salary", pattern: /(年収|希望単価|薪资|給与)[:：]?\s?[0-9万万円円,.\s]+/g },
  ];
  if (state.aiConfig.redactionLevel === "strict") {
    patterns.push(
      { type: "project", pattern: /(project|项目|案件)[:：]?\s?[^\n/。；;]{4,60}/gi },
      { type: "client", pattern: /(client|customer|客户|顧客)[:：]?\s?[^\n/。；;]{2,40}/gi }
    );
  }
  return patterns.flatMap(({ type, pattern }) =>
    [...String(text || "").matchAll(pattern)]
      .filter((match) => !String(match[0]).startsWith("["))
      .filter((match) => type !== "salary" || /[0-9０-９万万円円]/.test(match[0]))
      .map((match) => ({ type, value: match[0] }))
  );
}

function renderRedactionPreview() {
  const target = $("#redaction-preview");
  if (!target) return;
  const candidate = selectedCandidate();
  if (!candidate) {
    target.textContent = "候補者データはまだありません。";
    return;
  }
  const source = [
    `候補者: ${candidate.name}`,
    `概要: ${candidate.summary}`,
    `リスク: ${candidate.risks.join("；")}`,
    `証拠: ${candidate.evidence.map((item) => item.text).join(" / ")}`,
  ].join("\n");
  target.textContent = redactText(source);
  renderComplianceChecks();
}

function collectDecisionLanguageViolations() {
  const blockedPatterns = [
    /AI\s*判定/g,
    /自动\s*(录用|淘汰|拒绝)/g,
    /(录用|淘汰|合格|不合格)\s*(结论|判定|结果)?/g,
    /自動\s*(採用|見送り|不採用|拒否)/g,
    /(採用|見送り|合格|不合格)\s*(結論|判定|結果)?/g,
  ];
  const allowedContext = /(不提供|不做|不得|不出现|禁止|避免|不是|不会|只提供|辅助判断|风险词|禁用表达)/;
  const sources = [
    { area: "page_title", text: $("#view-title")?.textContent || "" },
    { area: "requirement_status", text: `${$("#requirement-status-label")?.textContent || ""} ${$("#requirement-status-copy")?.textContent || ""}` },
    { area: "autosave_status", text: $("#auto-save-status")?.textContent || "" },
    ...state.candidates.flatMap((candidate) => [
      { area: `candidate:${candidate.id}:level`, text: candidate.level || "" },
      { area: `candidate:${candidate.id}:summary`, text: candidate.summary || "" },
      { area: `candidate:${candidate.id}:strengths`, text: (candidate.strengths || []).join("；") },
      { area: `candidate:${candidate.id}:gaps`, text: (candidate.gaps || []).join("；") },
      { area: `candidate:${candidate.id}:risks`, text: (candidate.risks || []).join("；") },
      { area: `candidate:${candidate.id}:evidence`, text: (candidate.evidence || []).map((item) => item.text).join("；") },
    ]),
  ];
  const violations = [];
  sources.forEach((source) => {
    if (!source.text || allowedContext.test(source.text)) return;
    blockedPatterns.forEach((pattern) => {
      const matches = source.text.match(pattern) || [];
      matches.forEach((match) => violations.push({ area: source.area, term: match }));
    });
  });
  return violations;
}

function buildComplianceChecks() {
  const candidates = state.candidates;
  const selected = selectedCandidate();
  const decisionLanguageViolations = collectDecisionLanguageViolations();
  const noAutoDecisionText = decisionLanguageViolations.length === 0;
  const evidenceCoverage = candidates.length
    ? candidates.filter((candidate) => candidate.evidence?.length > 0).length / candidates.length
    : 0;
  const riskFollowupsReady = !selected || Boolean(state.interviewPacks[selected.id]?.questions?.length);
  const shortlistReviewReady =
    state.shortlistIds.length === 0 ||
    state.shortlistIds.every((candidateId) => reviewDecisionFor(candidateId) !== "pending");
  const redactionPreviewText = $("#redaction-preview")?.textContent || "";
  const sensitiveLeaks = detectSensitiveDataLeaks(redactionPreviewText);
  return [
    {
      id: "human_decision_boundary",
      label: "AI 出力は補助判断の表現に限定",
      status: noAutoDecisionText,
      detail: noAutoDecisionText
        ? "画面および候補者テキストに、自動採用・自動見送り・合格判定の表現は見つかりませんでした。"
        : `自動判断と誤解される可能性がある表現が ${decisionLanguageViolations.length} 件あります：${decisionLanguageViolations.slice(0, 3).map((item) => `${item.area}:${item.term}`).join("；")}`,
    },
    {
      id: "shortlist_human_review",
      label: "ショートリストに人手レビュー結果が記録済み",
      status: shortlistReviewReady,
      detail: shortlistReviewReady
        ? "ショートリスト候補者には人工判断が記録されています。"
        : "ショートリスト内に人工確認待ちの候補者が残っています。",
    },
    {
      id: "evidence_traceability",
      label: "候補者判断を証拠へ追跡可能",
      status: evidenceCoverage === 1,
      detail: `${Math.round(evidenceCoverage * 100)}% の候補者に証拠片段があります。`,
    },
    {
      id: "risk_followup",
      label: "リスクを面接追問に展開可能",
      status: riskFollowupsReady,
      detail: riskFollowupsReady ? "現在の候補者の面接準備表にリスク深掘り質問が含まれています。" : "現在の候補者にはリスク深掘り質問が不足しています。",
    },
    {
      id: "requirement_confirmation",
      label: "案件要件は人手確認済み",
      status: state.requirementConfirmed,
      detail: state.requirementConfirmed ? "マッチング入力は確認済みです。" : "現在の要件は草稿、または変更後に未確認です。",
    },
    {
      id: "redaction_visibility",
      label: "API モードのマスキング確認",
      status: !state.apiMode || Boolean($("#redaction-preview")?.textContent.trim()),
      detail: state.apiMode ? `現在のマスキング強度：${state.aiConfig.redactionLevel}` : "現在はローカルモードです。API 用のマスキングプレビューは確認できます。",
    },
    {
      id: "redaction_leak_scan",
      label: "マスキング後の機微情報残留なし",
      status: sensitiveLeaks.length === 0,
      detail: sensitiveLeaks.length
        ? `${sensitiveLeaks.length} 件の残留疑いがあります：${sensitiveLeaks.slice(0, 3).map((item) => item.type).join("、")}`
        : "メール、電話、会社名、報酬などの機微情報残留は見つかりませんでした。",
    },
  ];
}

function buildPilotMetrics() {
  const candidateCount = state.candidates.length;
  const evidenceCount = state.candidates.filter((candidate) => candidate.evidence?.length > 0).length;
  const evidenceCoverage = candidateCount ? Math.round((evidenceCount / candidateCount) * 100) : 0;
  const complianceChecks = buildComplianceChecks();
  const passedCompliance = complianceChecks.filter((check) => check.status).length;
  const latestMatch = state.auditLog.find((event) => event.action === "match_run_completed");
  const latestMatchDurationMs = Number.isFinite(latestMatch?.metadata?.durationMs)
    ? latestMatch.metadata.durationMs
    : state.lastMatchDurationMs;
  const reviewedShortlistCount = state.shortlistIds.filter((candidateId) => reviewDecisionFor(candidateId) !== "pending").length;
  return {
    candidateCount,
    targetMinimum: 50,
    targetMaximum: 200,
    volumeReady: candidateCount >= 50 && candidateCount <= 200,
    evidenceCoverage,
    passedCompliance,
    totalCompliance: complianceChecks.length,
    shortlistCount: state.shortlistIds.length,
    reviewedShortlistCount,
    requirementConfirmed: state.requirementConfirmed,
    latestMatchTime: latestMatch?.time || "",
    latestMatchDurationMs,
    matchPerformanceReady: Number.isFinite(latestMatchDurationMs) && latestMatchDurationMs <= 300000,
  };
}

function duplicateCandidateGroups() {
  const groups = new Map();
  state.candidates.forEach((candidate) => {
    const key = `${candidate.name || ""}|${candidate.title || ""}`.trim().toLowerCase();
    if (!key) return;
    groups.set(key, [...(groups.get(key) || []), candidate]);
  });
  return [...groups.values()].filter((items) => items.length > 1);
}

function analyzeScoreConcentration() {
  const candidates = (state.shortlistIds.length
    ? state.candidates.filter((candidate) => state.shortlistIds.includes(candidate.id))
    : [...state.candidates].sort((a, b) => Number(b.total || 0) - Number(a.total || 0)).slice(0, 5)
  ).filter((candidate) => candidate?.scores);
  const totalWeight = state.criteria.reduce((sum, criterion) => sum + Number(criterion.weight || 0), 0) || 1;
  const maxWeightCriterion = state.criteria.reduce(
    (max, criterion) => (Number(criterion.weight || 0) > Number(max.weight || 0) ? criterion : max),
    { weight: 0, category: "" }
  );
  if (!candidates.length) {
    return { status: false, value: "0 名", detail: "スコア集中度チェックに利用できる候補者がまだありません。" };
  }
  const contributionTotals = {};
  state.criteria.forEach((criterion) => {
    const dimension = criterionDimensionMap[criterion.id];
    if (!dimension) return;
    contributionTotals[dimension] = candidates.reduce(
      (sum, candidate) => sum + Number(candidate.scores[dimension] || 0) * Number(criterion.weight || 0),
      contributionTotals[dimension] || 0
    );
  });
  const totalContribution = Object.values(contributionTotals).reduce((sum, value) => sum + value, 0) || 1;
  const [dominantDimension, dominantContribution = 0] = Object.entries(contributionTotals).sort((a, b) => b[1] - a[1])[0] || [];
  const dominantShare = Math.round((dominantContribution / totalContribution) * 100);
  const maxWeightShare = Math.round((Number(maxWeightCriterion.weight || 0) / totalWeight) * 100);
  const status = dominantShare <= 45 && maxWeightShare <= 50;
  return {
    status,
    value: `${scoreLabels[dominantDimension] || "未識別の評価軸"} ${dominantShare}%`,
    detail: status
      ? `上位 ${candidates.length} 名のスコア寄与は比較的均衡しています。最大重みは ${maxWeightShare}% です。`
      : `重みの人工確認が必要です：${scoreLabels[dominantDimension] || "特定の評価軸"}の寄与が約 ${dominantShare}%、最大単項目の重みが ${maxWeightShare}% です。`,
  };
}

function buildCandidateQualityChecks() {
  const total = state.candidates.length;
  const missingEvidence = state.candidates.filter((candidate) => !candidate.evidence?.length);
  const missingRisks = state.candidates.filter((candidate) => !candidate.risks?.length);
  const lowScore = state.candidates.filter((candidate) => Number(candidate.total || 0) < 50);
  const duplicateGroups = duplicateCandidateGroups();
  const pendingShortlist = state.shortlistIds.filter((candidateId) => reviewDecisionFor(candidateId) === "pending");
  const scoreConcentration = analyzeScoreConcentration();
  return [
    {
      id: "candidate_volume",
      label: "候補者プール数",
      status: total >= 50 && total <= 200,
      value: `${total} 名`,
      detail: total >= 50 && total <= 200 ? "パイロット検証に適した範囲です。" : "マッチング品質の検証には 50-200 名程度を推奨します。",
    },
    {
      id: "evidence_presence",
      label: "証拠片段",
      status: total > 0 && missingEvidence.length === 0,
      value: `${total - missingEvidence.length}/${total}`,
      detail: missingEvidence.length ? `${missingEvidence.length} 名に追跡可能な証拠が不足しています。` : "すべての候補者に証拠片段があります。",
    },
    {
      id: "risk_flags",
      label: "リスク提示",
      status: total > 0 && missingRisks.length === 0,
      value: `${total - missingRisks.length}/${total}`,
      detail: missingRisks.length ? `${missingRisks.length} 名にリスクまたは確認項目が不足しています。` : "すべての候補者にリスクまたは確認項目があります。",
    },
    {
      id: "duplicate_candidates",
      label: "重複候補者",
      status: duplicateGroups.length === 0,
      value: `${duplicateGroups.length} 組`,
      detail: duplicateGroups.length ? "氏名と職種が同じ候補者があります。人工で統合または確認してください。" : "明確な重複候補者は見つかりませんでした。",
    },
    {
      id: "low_score_review",
      label: "低スコア確認",
      status: lowScore.length === 0,
      value: `${lowScore.length} 名`,
      detail: lowScore.length ? "ショートリスト前に除外または証拠補足を検討してください。" : "現在の候補者プールに 50 点未満の候補者はいません。",
    },
    {
      id: "shortlist_review_pending",
      label: "ショートリスト確認待ち",
      status: pendingShortlist.length === 0,
      value: `${pendingShortlist.length} 名`,
      detail: pendingShortlist.length ? "ショートリスト内に人工判断待ちの候補者が残っています。" : "ショートリスト候補者は処理済み、または現在ショートリストがありません。",
    },
    {
      id: "score_concentration",
      label: "スコア軸の集中度",
      status: scoreConcentration.status,
      value: scoreConcentration.value,
      detail: scoreConcentration.detail,
    },
  ];
}

function renderCandidateQualityChecks() {
  const target = $("#candidate-quality-list");
  if (!target) return;
  target.innerHTML = buildCandidateQualityChecks()
        .map(
          (check) => `
        <div class="quality-item ${check.status ? "is-ready" : ""}">
          <strong>${check.status ? "合格" : "要確認"} · ${check.label}</strong>
          <span>${check.value}</span>
          <small>${check.detail}</small>
        </div>
      `
    )
    .join("");
}

function buildAcceptanceChecks() {
  const metrics = buildPilotMetrics();
  return [
    {
      id: "pilot_volume",
      label: "候補者プールが 50-200 名のパイロット範囲内",
      status: metrics.volumeReady,
      detail: `現在の候補者プールは ${metrics.candidateCount} 名です。`,
    },
    {
      id: "requirement_gate",
      label: "案件要件と重みは人手確認済み",
      status: metrics.requirementConfirmed,
      detail: metrics.requirementConfirmed ? "マッチング入力として利用できます。" : "要件画面で条件確認が必要です。",
    },
    {
      id: "match_executed",
      label: "マッチング実行と監査記録",
      status: Boolean(metrics.latestMatchTime),
      detail: metrics.latestMatchTime ? `直近のマッチング：${new Date(metrics.latestMatchTime).toLocaleString("ja-JP")}` : "マッチングはまだ実行されていません。",
    },
    {
      id: "match_performance",
      label: "マッチング所要時間が 5 分以内",
      status: metrics.matchPerformanceReady,
      detail: Number.isFinite(metrics.latestMatchDurationMs)
        ? `直近のマッチング所要時間は ${formatDuration(metrics.latestMatchDurationMs)} です。`
        : "マッチング所要時間はまだ記録されていません。",
    },
    {
      id: "evidence_complete",
      label: "候補者の証拠片段",
      status: metrics.evidenceCoverage === 100,
      detail: `証拠カバレッジ ${metrics.evidenceCoverage}%。`,
    },
    {
      id: "shortlist_reviewed",
      label: "ショートリストの人手レビューが完了",
      status: metrics.shortlistCount > 0 && metrics.reviewedShortlistCount === metrics.shortlistCount,
      detail: `${metrics.reviewedShortlistCount}/${metrics.shortlistCount} 名のショートリスト候補者に人工判断を記録済み。`,
    },
    {
      id: "compliance_ready",
      label: "コンプライアンスチェックがすべて合格",
      status: metrics.passedCompliance === metrics.totalCompliance,
      detail: `${metrics.passedCompliance}/${metrics.totalCompliance} 項目が合格済みです。`,
    },
  ];
}

function renderPilotMetrics() {
  const metrics = buildPilotMetrics();
  const volume = $("#pilot-volume");
  const evidence = $("#pilot-evidence");
  const compliance = $("#pilot-compliance");
  const shortlist = $("#pilot-shortlist");
  const duration = $("#pilot-match-duration");
  if (volume) volume.textContent = `${metrics.candidateCount}/${metrics.targetMinimum}`;
  if (evidence) evidence.textContent = `${metrics.evidenceCoverage}%`;
  if (compliance) compliance.textContent = `${metrics.passedCompliance}/${metrics.totalCompliance}`;
  if (shortlist) shortlist.textContent = String(metrics.shortlistCount);
  if (duration) duration.textContent = formatDuration(metrics.latestMatchDurationMs);
  renderBusinessSummary(metrics);
}

function renderBusinessSummary(metrics = buildPilotMetrics()) {
  const criteriaCount = $("#summary-criteria-count");
  const candidateCount = $("#summary-candidate-count");
  const shortlistCount = $("#summary-shortlist-count");
  const aiMode = $("#summary-ai-mode");
  if (criteriaCount) criteriaCount.textContent = String(state.criteria.length);
  if (candidateCount) candidateCount.textContent = String(metrics.candidateCount);
  if (shortlistCount) shortlistCount.textContent = String(metrics.shortlistCount);
  if (aiMode) aiMode.textContent = state.apiMode || state.auditLog.some((event) => event.action === "api_project_requirement_analyzed") ? "API" : "Local";
}

function renderAcceptanceChecks() {
  const target = $("#acceptance-list");
  if (!target) return;
  target.innerHTML = buildAcceptanceChecks()
        .map(
          (check) => `
        <div class="compliance-item ${check.status ? "is-ready" : ""}">
          <strong>${check.status ? "合格" : "未対応"} · ${check.label}</strong>
          <span>${check.detail}</span>
        </div>
      `
    )
    .join("");
}

function renderComplianceChecks() {
  const target = $("#compliance-list");
  if (!target) return;
  target.innerHTML = buildComplianceChecks()
        .map(
          (check) => `
        <div class="compliance-item ${check.status ? "is-ready" : ""}">
          <strong>${check.status ? "合格" : "要確認"} · ${check.label}</strong>
          <span>${check.detail}</span>
        </div>
      `
    )
    .join("");
  renderPilotMetrics();
  renderAcceptanceChecks();
  renderCandidateQualityChecks();
}

function renderAuditTimeline() {
  const target = $("#audit-timeline");
  if (!target) return;
  const events = state.auditLog.slice(0, 4);
  target.innerHTML = events.length
    ? events
        .map(
          (event) => `
            <div class="audit-item">
              <strong>${event.action}</strong>
              <span>${new Date(event.time).toLocaleString("ja-JP")} · ${event.mode}</span>
            </div>
          `
        )
        .join("")
    : `<div class="audit-item"><span>監査イベントはまだありません。重み変更、ファイルインポート、結果書き出し後に自動記録されます。</span></div>`;
}

function matchRunHistory() {
  return state.auditLog
    .filter((event) => event.action === "match_run_completed")
    .map((event) => ({
      time: event.time,
      mode: event.mode,
      candidateCount: event.metadata?.candidateCount || 0,
      source: event.metadata?.source || "local",
      durationMs: event.metadata?.durationMs,
      totalWeight: event.metadata?.totalWeight || 0,
      requirementConfirmed: Boolean(event.metadata?.requirementConfirmed),
      performanceReady: Boolean(event.metadata?.performanceReady),
    }));
}

function renderMatchHistory() {
  const target = $("#match-history-list");
  if (!target) return;
  const history = matchRunHistory().slice(0, 5);
  target.innerHTML = history.length
    ? history
        .map(
          (item) => `
            <div class="match-history-item ${item.performanceReady ? "is-ready" : ""}">
              <strong>${new Date(item.time).toLocaleString("ja-JP")} · ${item.source}</strong>
              <span>${item.candidateCount} 名 · ${formatDuration(item.durationMs)} · 重み ${item.totalWeight} · ${item.requirementConfirmed ? "要件確認済み" : "要件確認待ち"}</span>
            </div>
          `
        )
        .join("")
    : `<div class="match-history-item"><span>マッチングはまだ実行されていません。</span></div>`;
}

function renderWorkspaceVersion() {
  const target = $("#workspace-version");
  if (!target) return;
  target.textContent = `App v${APP_VERSION} · Workspace schema v${WORKSPACE_SCHEMA_VERSION}`;
  renderAutoSaveStatus();
}

function setView(view) {
  state.view = view;
  $("#view-title").textContent = viewTitles[view];
  $all(".nav-button").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.view === view);
  });
  $all(".stage").forEach((stage) => {
    stage.classList.toggle("is-active", stage.dataset.stage === view);
  });
  $all(".view").forEach((panel) => {
    panel.classList.toggle("is-active", panel.dataset.viewPanel === view);
  });
  if (view === "detail") renderCandidateDetail();
  if (view === "interview") renderInterviewPack(false);
  renderRedactionPreview();
  renderComplianceChecks();
}

function renderCriteria() {
  const list = $("#criteria-list");
  list.innerHTML = state.criteria
    .map(
      (criterion) => `
        <div class="criterion">
          <div>
            <strong>${criterion.name}</strong>
            <small>${criterion.category} · ${criterion.priority} · ${criterion.description}</small>
          </div>
          <label>
            重み
            <input type="number" min="0" max="100" value="${criterion.weight}" data-weight-id="${criterion.id}" />
          </label>
        </div>
      `
    )
    .join("");
  $("#validation-points").innerHTML = state.validationPoints
    .map(normalizeValidationPoint)
    .map((point) => `<li>${point}</li>`)
    .join("");

  $all("[data-weight-id]").forEach((input) => {
    input.addEventListener("change", (event) => {
      const criterion = state.criteria.find((item) => item.id === event.target.dataset.weightId);
      criterion.weight = Number(event.target.value);
      state.requirementConfirmed = false;
      renderWeightChart();
      renderRequirementStatus();
      saveState();
      recordAudit("criteria_weight_updated", criterion.id, { weight: criterion.weight });
      showToast("重みを更新しました。以降のマッチングでは人手確認後のバージョンを使用します。");
    });
  });
}

function renderRequirementStatus() {
  const label = $("#requirement-status-label");
  const copy = $("#requirement-status-copy");
  const button = $("#confirm-requirement");
  if (!label || !copy || !button) return;
  label.textContent = state.requirementConfirmed ? "要件条件は確認済みです" : "要件条件は未確認です";
  copy.textContent = state.requirementConfirmed
    ? "現在の条件と重みを次回マッチングの入力として使用します。"
    : "AI が解析した条件と重みを確認してから、マッチングに使用してください。";
  button.textContent = state.requirementConfirmed ? "要件条件を再確認" : "要件条件を確認";
  renderReadinessList();
}

function renderReadinessList() {
  const target = $("#readiness-list");
  if (!target) return;
  const checks = [
    {
      label: "JD 已填写",
      ok: Boolean($("#jd-input")?.value.trim()),
    },
    {
      label: "条件は解析済み",
      ok: state.criteria.length > 0,
    },
    {
      label: "重み合計が 0 より大きい",
      ok: state.criteria.reduce((sum, item) => sum + Number(item.weight || 0), 0) > 0,
    },
    {
      label: "候補者プールをマッチング可能",
      ok: state.candidates.length > 0,
    },
    {
      label: "要件は人手確認済み",
      ok: state.requirementConfirmed,
    },
  ];
  target.innerHTML = checks
    .map(
      (check) => `
        <span class="readiness-item ${check.ok ? "is-ready" : ""}">
          <span aria-hidden="true">${check.ok ? "✓" : "!"}</span>
          ${check.label}
        </span>
      `
    )
    .join("");
}

function normalizeRequirementCriteria(criteria) {
  const categoryFallbacks = {
    skill: "スキル適合",
    project: "案件経験",
    industry: "業界経験",
    seniority: "経験年数",
    language: "言語力",
    availability: "稼働可否",
  };
  return (criteria || []).map((criterion, index) => ({
    id: criterion.id || `api-criterion-${index + 1}`,
    category: criterion.category || categoryFallbacks[criterion.id] || "マッチング条件",
    name: criterion.name || "要確認条件",
    priority: criterion.priority || "verify",
    weight: Number(criterion.weight || 0),
    description: criterion.description || "API 解析結果です。人手確認後にマッチングへ使用します。",
  }));
}

async function analyzeRequirementWithApi({ title, jd }) {
  const createResponse = await fetch("/api/v1/project-requirements", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title,
      jd_text: jd,
      prompt_version: state.aiConfig.promptVersion,
    }),
  });
  if (!createResponse.ok) throw new Error(`project requirement create HTTP ${createResponse.status}`);
  const created = await createResponse.json();
  const analyzeResponse = await fetch(`/api/v1/project-requirements/${encodeURIComponent(created.id)}/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jd_text: jd,
      prompt_version: state.aiConfig.promptVersion,
    }),
  });
  if (!analyzeResponse.ok) throw new Error(`project requirement analyze HTTP ${analyzeResponse.status}`);
  const analyzed = await analyzeResponse.json();
  return {
    projectRequirementId: analyzed.project_requirement_id || created.id,
    criteria: normalizeRequirementCriteria(analyzed.criteria),
    validationPoints: analyzed.validation_points || analyzed.interview_validation_points || [],
    extractedFields: analyzed.extracted_fields || {},
    aiSource: analyzed.ai_source || "",
    aiNotice: analyzed.ai_notice || "",
  };
}

async function confirmRequirementWithApi() {
  const response = await fetch(`/api/v1/project-requirements/${encodeURIComponent(activeProjectRequirementId())}/criteria`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      criteria: state.criteria,
      status: "confirmed",
      actor: "demo-user",
    }),
  });
  if (!response.ok) throw new Error(`project requirement confirm HTTP ${response.status}`);
  return response.json();
}

async function confirmRequirement() {
  let apiConfirmed = false;
  if (state.apiMode) {
    try {
      const result = await confirmRequirementWithApi();
      apiConfirmed = Boolean(result.confirmed);
      recordAudit("api_project_requirement_confirmed", result.project_requirement_id || activeProjectRequirementId(), {
        criteriaCount: state.criteria.length,
        updatedAt: result.updated_at,
      });
    } catch (error) {
      console.warn("Unable to confirm requirement with API", error);
      recordAudit("api_project_requirement_confirm_failed", activeProjectRequirementId(), { message: error.message });
    }
  }
  state.requirementConfirmed = true;
  syncActiveProjectFromWorkspace();
  saveState();
  recordAudit("project_requirement_confirmed", activeProjectRequirementId(), {
    criteriaCount: state.criteria.length,
    totalWeight: state.criteria.reduce((sum, item) => sum + Number(item.weight || 0), 0),
    apiConfirmed,
  });
  renderRequirementStatus();
  renderComplianceChecks();
  showToast("要件条件を確認しました。マッチングに利用できます。");
}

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

function inferRequirementContract(text) {
  if (/正社員|正職員/.test(text)) return "正社員";
  if (/派遣/.test(text)) return "派遣";
  if (/業務委託|準委任|委任|フリーランス/.test(text)) return "業務委託 / 準委任";
  if (/SES|弊社のPL|客先|常駐/.test(text)) return "SES / 準委任（要確認）";
  return "要確認";
}

function inferRequirementCriteria(text, title) {
  const items = [];
  const add = (id, category, name, priority, weight, description) => {
    if (!items.some((item) => item.id === id || item.name === name)) {
      items.push({ id, category, name, priority, weight, description });
    }
  };
  const has = (pattern) => pattern.test(text);
  const skillNames = [];
  if (has(/Laravel/i)) skillNames.push("Laravel");
  if (has(/Filament/i)) skillNames.push("Filament");
  if (has(/PHP\s*8|PHP/i)) skillNames.push("PHP 8");
  if (has(/PostgreSQL/i)) skillNames.push("PostgreSQL");
  if (has(/外部API|API連携|API連携/i)) skillNames.push("外部API連携");
  if (skillNames.length) {
    add("skill-stack", "スキル適合", skillNames.join(" / "), "must", 34, "必須スキルと実務経験年数を確認します。");
  }
  if (has(/Laravel\s*\+\s*Filament|Laravel[\s\S]{0,20}Filament/i)) {
    add("framework-experience", "経験年数 / レベル", "Laravel + Filament 実務経験 1年以上", "must", 18, "試作済みシステムの機能追加とリファクタリングに対応できる深度を確認します。");
  }
  if (has(/PostgreSQL/i)) {
    add("database", "スキル適合", "PostgreSQL 1年以上", "must", 12, "設計、SQL、既存データ構造の理解を確認します。");
  }
  if (has(/日本語|流暢|客先定例/)) {
    add("language", "言語力", "日本語流暢（客先定例対応可）", "must", 14, "顧客定例で説明、確認、調整ができること。");
  }
  if (has(/外部API|API連携/)) {
    add("api-integration", "案件経験", "外部API連携の実装経験", "must", 10, "認証、エラーハンドリング、連携テストの経験を確認します。");
  }
  if (has(/AWS\s*ECS/i)) {
    add("aws-ecs", "加点条件", "AWS ECS 運用経験", "plus", 6, "尚可条件として運用経験を確認します。");
  }
  const industry = inferRequirementIndustry(text, title);
  if (industry !== "要確認") {
    add("industry", "業界経験", industry, "verify", 3, "案件ドメインの近さを確認します。");
  }
  const location = extractRequirementField(text, ["勤務地", "場所", "作業場所"]);
  const startDate = inferRequirementStartDate(text);
  add("availability", "稼働可否", `${startDate} 参画 / ${location || "勤務地要確認"}`, "verify", 3, "作業期間、勤務地、常駐可否、延長可能性を確認します。");
  return items.length ? items : state.criteria;
}

function applyParsedRequirementFields(rawJd, title) {
  const parsedTitle = extractRequirementField(rawJd, ["案件名", "案件名称", "プロジェクト名", "PJ名"]);
  const location = extractRequirementField(rawJd, ["勤務地", "場所", "作業場所"]);
  if (parsedTitle) $("#project-title").value = parsedTitle;
  $("#industry").value = inferRequirementIndustry(rawJd, parsedTitle || title);
  if (location) $("#location").value = location;
  $("#start-date").value = inferRequirementStartDate(rawJd);
  $("#employment-type").value = inferRequirementContract(rawJd);
}

function applyApiRequirementFields(fields, rawJd, fallbackTitle) {
  const parsedTitle = extractRequirementField(rawJd, ["案件名", "案件名称", "プロジェクト名", "PJ名"]);
  const location = extractRequirementField(rawJd, ["勤務地", "場所", "作業場所"]);
  const apiTitle = fields.project_title || fields.title;
  const apiIndustry = fields.industry;
  const apiLocation = fields.location;
  const apiStartDate = fields.start_date || fields.startDate;
  const apiContractType = fields.contract_type || fields.contractType;
  $("#project-title").value = apiTitle || parsedTitle || fallbackTitle || $("#project-title").value;
  $("#industry").value = apiIndustry || inferRequirementIndustry(rawJd, apiTitle || parsedTitle || fallbackTitle);
  $("#location").value = apiLocation || location || $("#location").value;
  $("#start-date").value = apiStartDate || inferRequirementStartDate(rawJd);
  $("#employment-type").value = apiContractType || inferRequirementContract(rawJd);
}

async function analyzeRequirement(event) {
  event.preventDefault();
  if (state.requirementAnalysisInProgress) return;
  const rawJd = $("#jd-input").value;
  const title = $("#project-title").value.trim();
  if (!rawJd.trim()) {
    showToast("JD / \u6848\u4ef6\u8981\u4ef6\u3092\u5165\u529b\u3057\u3066\u304b\u3089\u89e3\u6790\u3057\u3066\u304f\u3060\u3055\u3044\u3002");
    recordAudit("project_requirement_analyze_blocked_empty_jd", "workspace");
    return;
  }
  state.requirementAnalysisInProgress = true;
  setRequirementAnalysisLoading(true);
  try {
    applyParsedRequirementFields(rawJd, title);
    updateActiveProjectTitleFromInput();
    try {
      const result = await analyzeRequirementWithApi({ title: $("#project-title").value.trim() || title, jd: rawJd });
      applyApiRequirementFields(result.extractedFields, rawJd, title);
      updateActiveProjectTitleFromInput();
      if (result.criteria.length) state.criteria = result.criteria;
      if (result.validationPoints.length) state.validationPoints = normalizeValidationPoints(result.validationPoints);
      state.requirementConfirmed = false;
      const project = activeProject();
      project.apiRequirementId = result.projectRequirementId || project.apiRequirementId;
      syncActiveProjectFromWorkspace();
      renderCriteria();
      renderRequirementStatus();
      renderCandidateList();
      renderComplianceChecks();
      saveState();
      recordAudit("api_project_requirement_analyzed", result.projectRequirementId, {
        title: $("#project-title").value.trim() || title,
        criteriaCount: state.criteria.length,
        validationPointCount: state.validationPoints.length,
        promptVersion: state.aiConfig.promptVersion,
        aiSource: result.aiSource || "api",
      });
      showToast("要件解析が完了しました。");
      return;
    } catch (error) {
      console.warn("Unable to analyze requirement with API", error);
      recordAudit("api_project_requirement_analyze_failed", activeProjectRequirementId(), { message: error.message });
      showToast("API 解析に失敗したため、ローカル解析で条件を更新します。");
    }
    state.criteria = inferRequirementCriteria(rawJd, title);
    state.validationPoints = [
      `${$("#project-title").value.trim() || title || "本案件"}に最も近い候補者の案件経験を確認してください。`,
      "中核技術スタックでの実際の担当範囲、複雑度、障害対応経験を確認してください。",
      "参画可能時期、勤務地、リモート条件、契約形態を確認してください。",
    ];
    state.requirementConfirmed = false;
    syncActiveProjectFromWorkspace();
    renderCriteria();
    renderRequirementStatus();
    renderCandidateList();
    renderComplianceChecks();
    saveState();
    recordAudit("project_requirement_analyzed", activeProjectRequirementId(), { title });
    showToast("要件解析が完了しました。");
  } finally {
    state.requirementAnalysisInProgress = false;
    setRequirementAnalysisLoading(false);
    renderProjectManager();
  }
}

function renderImportStatus(rows = statusRows) {
  $("#import-status").innerHTML = rows
    .map(
      ([file, status, type]) => `
        <div class="status-row">
          <strong>${file}</strong>
          <span>${status}</span>
          <span class="pill ${type === "failed" ? "warning" : type === "succeeded" ? "" : "review"}">${type}</span>
        </div>
      `
    )
    .join("");
}

function renderCsvMappingPreview() {
  const target = $("#csv-mapping-preview");
  if (!target) return;
  const fields = state.lastCsvMapping.filter((field) => field.header && field.header !== "field");
  target.innerHTML = fields.length
    ? fields
        .map(
          (field) => `
            <div class="mapping-item">
              <strong>${field.header}</strong>
              <span>${field.mappedTo}</span>
            </div>
          `
        )
        .join("")
    : `<div class="empty-state"><strong>CSV フィールドはまだありません</strong><p>ATS CSV をインポートすると、直近で識別したヘッダーを表示します。</p></div>`;
}

function openResumeFilePicker() {
  $("#resume-files")?.click();
}

function guessMappedField(header) {
  const normalized = header.toLowerCase();
  if (/name|candidate|氏|名/.test(normalized)) return "\u5019\u88dc\u8005\u540d";
  if (/title|role|position|職|種/.test(normalized)) return "\u8077\u7a2e / \u65b9\u5411\u6027";
  if (/skill|stack|技|能|術/.test(normalized)) return "\u30b9\u30ad\u30eb";
  if (/project|experience|案件|経験/.test(normalized)) return "\u6848\u4ef6\u7d4c\u9a13";
  if (/language|jlpt|語|日本/.test(normalized)) return "\u8a00\u8a9e\u529b";
  if (/availability|start|稼|参|開始/.test(normalized)) return "\u7a3c\u50cd\u53ef\u5426";
  if (/email|mail/.test(normalized)) return "\u30e1\u30fc\u30eb\uff08\u8981\u30de\u30b9\u30ad\u30f3\u30b0\uff09";
  if (/phone|tel/.test(normalized)) return "\u96fb\u8a71\u756a\u53f7\uff08\u8981\u30de\u30b9\u30ad\u30f3\u30b0\uff09";
  return "\u8ffd\u52a0\u78ba\u8a8d\u9805\u76ee";
}

function downloadCsvTemplate() {
  const rows = [
    ["name", "title", "skills", "project_experience", "industry", "years", "language", "availability", "email", "phone"],
  ];
  downloadCsv("secure-talent-ats-template.csv", rows);
  recordAudit("ats_csv_template_downloaded", "import_template", { columns: rows[0].length });
  showToast("ATS CSV 模板已下载。");
}


async function startApiSampleImport() {
  openResumeFilePicker();
}

function startImportSimulation() {
  openResumeFilePicker();
}

function getSortedCandidates() {
  const sort = state.filters.sortBy || "total";
  const query = state.filters.query.trim().toLowerCase();
  return [...state.candidates].filter((candidate) => {
    const haystack = [
      candidate.name,
      candidate.title,
      candidate.summary,
      candidate.level,
      ...candidate.tags,
      ...candidate.strengths,
      ...candidate.gaps,
      ...candidate.risks,
    ]
      .join(" ")
      .toLowerCase();
    const matchesQuery = !query || haystack.includes(query);
    const matchesLevel = state.filters.level === "all" || candidate.level === state.filters.level;
    const matchesReviewDecision =
      state.filters.reviewDecision === "all" || reviewDecisionFor(candidate.id) === state.filters.reviewDecision;
    const matchesShortlist = !state.filters.shortlistOnly || state.shortlistIds.includes(candidate.id);
    return matchesQuery && matchesLevel && matchesReviewDecision && matchesShortlist;
  }).sort((a, b) => {
    if (sort === "total") return b.total - a.total;
    return b.scores[sort] - a.scores[sort];
  });
}

function currentSortLabel() {
  const sort = state.filters.sortBy || "total";
  return sort === "total" ? "総合スコア" : scoreLabels[sort] || "総合スコア";
}

function activeFilterLabels() {
  const labels = [];
  const query = state.filters.query.trim();
  if (query) labels.push(`キーワード：${query}`);
  if (state.filters.level !== "all") labels.push(`推薦レベル：${state.filters.level}`);
  if (state.filters.reviewDecision !== "all") {
    labels.push(`人工判断：${reviewDecisionOptions[state.filters.reviewDecision] || "すべての人工判断"}`);
  }
  if (state.filters.shortlistOnly) labels.push("ショートリストのみ");
  return labels;
}

function renderActiveFilterSummary(filteredCount = null) {
  const target = $("#active-filter-summary");
  if (!target) return;
  const labels = activeFilterLabels();
  const countLabel = Number.isFinite(filteredCount)
    ? `該当 ${filteredCount}/${state.candidates.length} 名`
    : `候補者プール ${state.candidates.length} 名`;
  const filterHtml = labels.length
    ? labels.map((label) => `<strong>${label}</strong>`).join("")
    : `<strong>すべての候補者</strong>`;
  target.innerHTML = `<span>現在の絞り込み</span><strong>${countLabel}</strong>${filterHtml}<strong>並び順：${currentSortLabel()}</strong>`;
}

function renderCandidateList() {
  const list = $("#candidate-list");
  if (!list) return;
  const candidates = getSortedCandidates();
  renderActiveFilterSummary(candidates.length);
  if (!candidates.length) {
    const hasAnyCandidates = state.candidates.length > 0;
    list.innerHTML = `
      <div class="empty-state">
        <strong>${hasAnyCandidates ? "現在の条件に一致する候補者はいません" : "候補者データはまだありません"}</strong>
        <p>${hasAnyCandidates ? "検索キーワード、推薦レベル、または「ショートリストのみ」の条件を緩めてください。" : "履歴書、職務経歴書、または ATS CSV をインポートすると、実データに基づいて候補者一覧を作成します。"}</p>
        ${hasAnyCandidates ? `<button class="secondary-button" type="button" id="clear-empty-filters">絞り込みを解除してすべての候補者を表示</button>` : `<button class="primary-button" type="button" id="open-empty-import">履歴書をインポート</button>`}
      </div>
    `;
    $("#clear-empty-filters")?.addEventListener("click", clearCandidateFilters);
    $("#open-empty-import")?.addEventListener("click", openResumeFilePicker);
    renderShortlistSummary();
    return;
  }
  list.innerHTML = candidates
    .map(
      (candidate) => {
        const isShortlisted = state.shortlistIds.includes(candidate.id);
        const reviewDecision = reviewDecisionFor(candidate.id);
        return `
        <article class="candidate-card ${candidate.id === state.selectedCandidateId ? "is-selected" : ""} ${isShortlisted ? "is-shortlisted" : ""}">
          <span class="score-badge">${candidate.total}</span>
          <span>
            <strong>${candidate.name} · ${candidate.title}</strong>
            <p>${candidate.summary}</p>
            <span class="tag-row">${candidate.tags.map((tag) => `<span class="tag">${tag}</span>`).join("")}</span>
            <span class="decision-line">人工判断：${reviewDecisionOptions[reviewDecision]}</span>
          </span>
          <span class="candidate-actions">
            <span class="pill ${candidate.levelType === "possible" ? "warning" : candidate.levelType === "review" ? "review" : ""}">${candidate.level}</span>
            <button class="secondary-button" type="button" data-candidate-id="${candidate.id}">詳細を見る</button>
            <button class="secondary-button ${isShortlisted ? "is-active" : ""}" type="button" data-shortlist-id="${candidate.id}">
              ${isShortlisted ? "ショートリストから外す" : "ショートリストに追加"}
            </button>
          </span>
        </article>
      `;
      }
    )
    .join("");
  $all("[data-candidate-id]").forEach((button) => {
    button.addEventListener("click", () => {
      state.selectedCandidateId = button.dataset.candidateId;
      recordAudit("candidate_detail_viewed", state.selectedCandidateId);
      renderCandidateList();
      renderRedactionPreview();
      renderComplianceChecks();
      setView("detail");
    });
  });
  $all("[data-shortlist-id]").forEach((button) => {
    button.addEventListener("click", () => toggleShortlist(button.dataset.shortlistId));
  });
  renderShortlistSummary();
  renderComparisonTable();
}

function toggleShortlist(candidateId) {
  const isShortlisted = state.shortlistIds.includes(candidateId);
  state.shortlistIds = isShortlisted
    ? state.shortlistIds.filter((id) => id !== candidateId)
    : [...state.shortlistIds, candidateId];
  saveState();
  recordAudit(isShortlisted ? "candidate_removed_from_shortlist" : "candidate_added_to_shortlist", candidateId);
  renderCandidateList();
  renderComparisonTable();
  showToast(isShortlisted ? "ショートリストから外しました。" : "ショートリストに追加しました。");
}

function clearShortlist() {
  const count = state.shortlistIds.length;
  state.shortlistIds = [];
  saveState();
  recordAudit("shortlist_cleared", activeProjectRequirementId(), { count });
  renderCandidateList();
  renderComparisonTable();
  renderComplianceChecks();
  showToast("ショートリストをクリアしました。");
}

function bulkReviewShortlist() {
  if (!state.shortlistIds.length) {
    showToast("先に候補者をショートリストに追加してください。");
    return;
  }
  state.shortlistIds.forEach((candidateId) => {
    state.reviewDecisions[candidateId] = "interview";
  });
  recordAudit("shortlist_bulk_review_decision_saved", activeProjectRequirementId(), {
    decision: "interview",
    decisionLabel: reviewDecisionOptions.interview,
    count: state.shortlistIds.length,
  });
  renderCandidateList();
  renderCandidateDetail();
  renderComparisonTable();
  renderComplianceChecks();
  renderShortlistSummary();
  saveState();
  showToast(`${state.shortlistIds.length} 名のショートリスト候補者を「面接へ進める」に設定しました。`);
}

function renderShortlistSummary() {
  const shortlistCount = $("#shortlist-count");
  const candidateCount = $("#candidate-count");
  if (shortlistCount) shortlistCount.textContent = String(state.shortlistIds.length);
  if (candidateCount) candidateCount.textContent = String(state.candidates.length);
  renderReviewDecisionSummary();
  renderPilotMetrics();
}

function renderReviewDecisionSummary() {
  const target = $("#review-decision-summary");
  if (!target) return;
  const counts = buildReviewDecisionCounts();
  target.innerHTML = Object.entries(reviewDecisionOptions)
    .map(
      ([decision, label]) => `
        <button class="${state.filters.reviewDecision === decision ? "is-active" : ""}" type="button" data-review-summary-filter="${decision}">
          <span>${label}</span>
          <strong>${counts[decision] || 0}</strong>
        </button>
      `
    )
    .join("");
  $all("[data-review-summary-filter]", target).forEach((button) => {
    button.addEventListener("click", () => applyReviewDecisionSummaryFilter(button.dataset.reviewSummaryFilter));
  });
}

function applyReviewDecisionSummaryFilter(decision) {
  state.filters.reviewDecision = reviewDecisionOptions[decision] ? decision : "all";
  $("#review-filter").value = state.filters.reviewDecision;
  saveState();
  recordAudit("candidate_filters_updated", "results_view", {
    query: state.filters.query,
    level: state.filters.level,
    reviewDecision: state.filters.reviewDecision,
    sortBy: state.filters.sortBy,
    shortlistOnly: state.filters.shortlistOnly,
    source: "review_decision_summary",
  });
  renderCandidateList();
}

function exportReviewDecisionSummary() {
  const counts = buildReviewDecisionCounts();
  const generatedAt = new Date().toISOString();
  const rows = [
    ["decision", "decision_label", "candidate_count", "candidate_total", "share_percent", "generated_at"],
    ...Object.entries(reviewDecisionOptions).map(([decision, label]) => {
      const count = counts[decision] || 0;
      const share = state.candidates.length ? Math.round((count / state.candidates.length) * 100) : 0;
      return [decision, label, count, state.candidates.length, `${share}%`, generatedAt];
    }),
  ];
  downloadCsv("secure-talent-review-decision-summary.csv", rows);
  createApiExportJob("review-summary", {
    project_requirement_id: activeProjectRequirementId(),
    format: "csv",
    candidate_count: state.candidates.length,
    decisions: counts,
  });
  recordAudit("review_decision_summary_exported", "workspace", {
    candidateCount: state.candidates.length,
    decisions: counts,
  });
  showToast("人工判断サマリー CSV を生成しました。");
}

function applyCandidateFilters() {
  state.filters.query = $("#candidate-search").value;
  state.filters.level = $("#level-filter").value;
  state.filters.reviewDecision = $("#review-filter").value;
  state.filters.sortBy = $("#sort-select").value;
  state.filters.shortlistOnly = $("#shortlist-only").checked;
  saveState();
  recordAudit("candidate_filters_updated", "results_view", {
    query: state.filters.query,
    level: state.filters.level,
    reviewDecision: state.filters.reviewDecision,
    sortBy: state.filters.sortBy,
    shortlistOnly: state.filters.shortlistOnly,
  });
  renderCandidateList();
}

function applyCandidateSort() {
  state.filters.sortBy = $("#sort-select").value || "total";
  saveState();
  recordAudit("candidate_filters_updated", "results_view", {
    query: state.filters.query,
    level: state.filters.level,
    reviewDecision: state.filters.reviewDecision,
    sortBy: state.filters.sortBy,
    shortlistOnly: state.filters.shortlistOnly,
    source: "sort_select",
  });
  renderCandidateList();
}

function clearCandidateFilters() {
  state.filters = {
    ...state.filters,
    query: "",
    level: "all",
    reviewDecision: "all",
    sortBy: "total",
    shortlistOnly: false,
  };
  hydrateFilterControls();
  saveState();
  recordAudit("candidate_filters_cleared", "results_view", {
    query: state.filters.query,
    level: state.filters.level,
    reviewDecision: state.filters.reviewDecision,
    sortBy: state.filters.sortBy,
    shortlistOnly: state.filters.shortlistOnly,
    resetSort: true,
  });
  renderCandidateList();
  showToast("絞り込みを解除し、並び順を総合スコアに戻しました。");
}

function hydrateFilterControls() {
  $("#candidate-search").value = state.filters.query || "";
  $("#sort-select").value = state.filters.sortBy || "total";
  $("#level-filter").value = state.filters.level || "all";
  $("#review-filter").value = state.filters.reviewDecision || "all";
  $("#shortlist-only").checked = Boolean(state.filters.shortlistOnly);
}

function hydrateAiConfigControls() {
  $("#model-select").value = state.aiConfig.model;
  $("#prompt-version").value = state.aiConfig.promptVersion;
  $("#redaction-level").value = state.aiConfig.redactionLevel;
}

function updateAiConfig() {
  state.aiConfig = {
    model: $("#model-select").value,
    promptVersion: $("#prompt-version").value.trim() || "match-v0.1",
    redactionLevel: $("#redaction-level").value,
  };
  state.apiMode = state.aiConfig.model === "sanitized-api" || $("#api-mode").checked;
  $("#api-mode").checked = state.apiMode;
  saveState();
  recordAudit("ai_config_updated", "workspace", state.aiConfig);
  renderRedactionPreview();
  renderComplianceChecks();
  showToast("AI 処理設定を更新しました。");
}

function updateUserRole() {
  const selectedRole = $("#role-select")?.value || "hr";
  state.userRole = rolePolicies[selectedRole] ? selectedRole : "hr";
  saveState();
  recordAudit("user_role_changed", "workspace", {
    userRole: state.userRole,
    roleLabel: rolePolicies[state.userRole].label,
  });
  renderRolePermissions();
  showToast(`現在のロールを ${rolePolicies[state.userRole].label} に切り替えました。`);
}

function renderApiHealthStatus(message = "未確認", status = "idle") {
  const target = $("#api-health-status");
  if (!target) return;
  target.textContent = message;
  target.dataset.status = status;
}

function hasAuditAction(actions) {
  return state.auditLog.some((event) => actions.includes(event.action));
}

function buildApiFlowStatuses() {
  return [
    {
      label: "要件解析",
      ready: hasAuditAction(["api_project_requirement_analyzed"]),
      detail: "API 条件抽出",
    },
    {
      label: "要件確認",
      ready: hasAuditAction(["api_project_requirement_confirmed"]),
      detail: "人手確認済みの重み",
    },
    {
      label: "履歴書インポート",
      ready: hasAuditAction(["api_resume_import_job_completed"]),
      detail: "インポートタスク完了",
    },
    {
      label: "マッチング実行",
      ready: hasAuditAction(["api_match_run_created", "api_match_results_synced"]),
      detail: "結果同期済み",
    },
    {
      label: "人手対応",
      ready: hasAuditAction(["human_review_decision_synced", "human_note_synced"]),
      detail: "メモまたは判断を同期済み",
    },
    {
      label: "面接と書き出し",
      ready: hasAuditAction(["api_interview_questions_generated", "api_export_job_created"]),
      detail: "交付物可生成",
    },
  ];
}

function renderApiFlowStatus() {
  const target = $("#api-flow-status");
  if (!target) return;
  target.innerHTML = buildApiFlowStatuses()
    .map(
      (item) => `
        <div class="api-flow-item ${item.ready ? "is-ready" : ""}">
          <span aria-hidden="true">${item.ready ? "✓" : "!"}</span>
          <div>
            <strong>${item.label}</strong>
            <small>${item.ready ? item.detail : "等待 API 模式操作"}</small>
          </div>
        </div>
      `
    )
    .join("");
}

async function checkApiHealth() {
  renderApiHealthStatus("检查中...", "pending");
  try {
    const response = await fetch("/api/v1/health", { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    renderApiHealthStatus(`${payload.status || "ok"} · ${payload.mode || "api"}`, "ready");
    recordAudit("api_health_checked", "api/v1/health", {
      status: payload.status,
      mode: payload.mode,
      service: payload.service,
    });
    showToast("API 连接正常。");
  } catch (error) {
    renderApiHealthStatus("利用不可。ローカルモードは利用できます", "failed");
    recordAudit("api_health_check_failed", "api/v1/health", { message: error.message });
    showToast("API は現在利用できません。ローカルモードは利用できます。");
  }
}

function candidateFromApiResult(detail) {
  const total = Number(detail.total_score || 0);
  const recommendation = recommendationFromScore(total);
  const skills = [detail.title, detail.ai_recommendation]
    .join(" ")
    .split(/[\s/|,，]+/)
    .filter(Boolean)
    .slice(0, 5);
  return {
    id: `api-${detail.id}`,
    name: detail.name || detail.candidate_id || detail.id,
    title: detail.title || "API Candidate",
    level: detail.ai_recommendation || recommendation.level,
    levelType: recommendation.levelType,
    total,
    summary: `API から同期した候補者結果です。AI 推薦は補助判断として扱い、証拠と人工レビュー結論を合わせて確認してください。`,
    scores: {
      skill: Number(detail.scores?.skill || 0),
      project: Number(detail.scores?.project || 0),
      industry: Number(detail.scores?.industry || 0),
      seniority: Number(detail.scores?.seniority || 0),
      language: Number(detail.scores?.language || 0),
      availability: Number(detail.scores?.availability || 0),
    },
    tags: skills.length ? skills : ["API", "Candidate"],
    strengths: (detail.evidence || []).map((item) => item.label).slice(0, 3),
    gaps: ["API 同期結果は、原本履歴書と面接フィードバックで確認してください。"],
    risks: detail.risks?.length ? detail.risks : ["リスク項目は未返却です。人手で確認してください。"],
    evidence: detail.evidence?.length
      ? detail.evidence
      : [{ label: "API", text: "API から証拠片段は返却されていません。" }],
  };
}

function apiMatchResultIdFromCandidateId(candidateId) {
  return String(candidateId || "").replace(/^api-/, "");
}

async function syncReviewDecisionToApi(candidateId, decision) {
  if (!state.apiMode) return;
  const matchResultId = apiMatchResultIdFromCandidateId(candidateId);
  if (!matchResultId) return;
  try {
    const response = await fetch(`/api/v1/match-results/${encodeURIComponent(matchResultId)}/review-decision`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision,
        decision_label: reviewDecisionOptions[decision],
        actor: "demo-user",
      }),
    });
    if (!response.ok) throw new Error(`Review decision sync failed: ${response.status}`);
    const result = await response.json();
    recordAudit("human_review_decision_synced", candidateId, {
      apiMatchResultId: matchResultId,
      decision: result.decision || decision,
      syncedAt: result.updated_at,
    });
  } catch (error) {
    console.warn("Unable to sync review decision to API", error);
    recordAudit("human_review_decision_sync_failed", candidateId, {
      apiMatchResultId: matchResultId,
      decision,
    });
  }
}

async function syncHumanNoteToApi(candidateId, text) {
  if (!state.apiMode) return;
  const matchResultId = apiMatchResultIdFromCandidateId(candidateId);
  if (!matchResultId) return;
  try {
    const response = await fetch(`/api/v1/match-results/${encodeURIComponent(matchResultId)}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        actor: "demo-user",
      }),
    });
    if (!response.ok) throw new Error(`Human note sync failed: ${response.status}`);
    const result = await response.json();
    recordAudit("human_note_synced", candidateId, {
      apiMatchResultId: matchResultId,
      noteId: result.id,
      textLength: text.length,
      syncedAt: result.created_at,
    });
  } catch (error) {
    console.warn("Unable to sync human note to API", error);
    recordAudit("human_note_sync_failed", candidateId, {
      apiMatchResultId: matchResultId,
      textLength: text.length,
    });
  }
}

async function syncApiResults() {
  const projectRequirementId = activeProjectRequirementId();
  renderApiHealthStatus("Syncing...", "pending");
  try {
    const listResponse = await fetch(
      `/api/v1/project-requirements/${encodeURIComponent(projectRequirementId)}/match-results`,
      { headers: { Accept: "application/json" } }
    );
    if (!listResponse.ok) throw new Error(`match-results HTTP ${listResponse.status}`);
    const listPayload = await listResponse.json();
    const results = Array.isArray(listPayload.results) ? listPayload.results : [];
    const details = await Promise.all(
      results.map(async (result) => {
        const response = await fetch(`/api/v1/match-results/${result.id}`, { headers: { Accept: "application/json" } });
        if (!response.ok) throw new Error(`match-result ${result.id} HTTP ${response.status}`);
        return response.json();
      })
    );
    const apiCandidates = details.map((detail) => ({
      ...candidateFromApiResult(detail),
      projectRequirementId,
    }));
    if (!apiCandidates.length) {
      renderApiHealthStatus("No API candidates", "ready");
      recordAudit("api_match_results_empty", projectRequirementId, {
        source: `/api/v1/project-requirements/${projectRequirementId}/match-results`,
      });
      showToast("No API candidates are available for this project.");
      return;
    }
    const nonCurrentApiCandidates = state.candidates.filter(
      (candidate) => !String(candidate.id).startsWith("api-") || candidate.projectRequirementId !== projectRequirementId
    );
    state.candidates = [...apiCandidates, ...nonCurrentApiCandidates];
    state.selectedCandidateId = apiCandidates[0].id;
    renderApiHealthStatus(`Synced ${apiCandidates.length}`, "ready");
    refreshWorkspaceViews();
    saveState();
    recordAudit("api_match_results_synced", projectRequirementId, {
      candidateCount: apiCandidates.length,
      source: `/api/v1/project-requirements/${projectRequirementId}/match-results`,
    });
    showToast(`Synced ${apiCandidates.length} candidates from API.`);
  } catch (error) {
    renderApiHealthStatus("Sync failed", "failed");
    recordAudit("api_match_results_sync_failed", projectRequirementId, { message: error.message });
    showToast("API sync failed. Local data was not changed.");
  }
}

function renderWeightChart() {
  const chart = $("#weight-chart");
  if (!chart) return;
  chart.innerHTML = state.criteria
    .map(
      (criterion) => `
        <div class="weight-row">
          <span class="weight-label"><span>${criterion.category}</span><strong>${criterion.weight}%</strong></span>
          <span class="weight-bar"><span style="width: ${criterion.weight}%"></span></span>
        </div>
      `
    )
    .join("");
}

function selectedCandidate() {
  return state.candidates.find((candidate) => candidate.id === state.selectedCandidateId);
}

function splitLines(value) {
  return value
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function renderCandidateEditForm() {
  const candidate = selectedCandidate();
  if (!candidate || !$("#candidate-edit-form")) return;
  $("#edit-name").value = candidate.name;
  $("#edit-title").value = candidate.title;
  $("#edit-tags").value = candidate.tags.join(", ");
  $("#edit-score-skill").value = candidate.scores.skill;
  $("#edit-score-project").value = candidate.scores.project;
  $("#edit-score-industry").value = candidate.scores.industry;
  $("#edit-score-seniority").value = candidate.scores.seniority;
  $("#edit-score-language").value = candidate.scores.language;
  $("#edit-score-availability").value = candidate.scores.availability;
  $("#edit-strengths").value = candidate.strengths.join("\n");
  $("#edit-gaps").value = candidate.gaps.join("\n");
  $("#edit-risks").value = candidate.risks.join("\n");
}

function candidateDisplayEvidence(candidate) {
  return normalizeCandidateEvidence(candidate.evidence).map((item) => ({
    label: item.label === "上传文件" ? "\u30a2\u30c3\u30d7\u30ed\u30fc\u30c9\u30d5\u30a1\u30a4\u30eb"
      : item.label === "本地解析片段" ? "\u89e3\u6790\u672c\u6587"
      : item.label === "人工确认建议" ? "\u78ba\u8a8d\u89b3\u70b9"
      : item.label === "ATS CSV ?" ? "ATS CSV \u884c"
      : item.label,
    text: item.text,
  }));
}

async function saveCandidateEdit(event) {
  event.preventDefault();
  const candidate = selectedCandidate();
  if (!candidate) return;
  const editedCandidateId = candidate.id;
  candidate.name = $("#edit-name").value.trim() || candidate.name;
  candidate.title = $("#edit-title").value.trim() || candidate.title;
  candidate.tags = splitLines($("#edit-tags").value);
  candidate.scores = {
    skill: Number($("#edit-score-skill").value || 0),
    project: Number($("#edit-score-project").value || 0),
    industry: Number($("#edit-score-industry").value || 0),
    seniority: Number($("#edit-score-seniority").value || 0),
    language: Number($("#edit-score-language").value || 0),
    availability: Number($("#edit-score-availability").value || 0),
  };
  candidate.strengths = splitLines($("#edit-strengths").value);
  candidate.gaps = splitLines($("#edit-gaps").value);
  candidate.risks = splitLines($("#edit-risks").value);
  recordAudit("candidate_profile_corrected", candidate.id, {
    name: candidate.name,
    scores: candidate.scores,
  });
  await runMatching();
  state.selectedCandidateId = editedCandidateId;
  renderCandidateList();
  renderCandidateDetail();
  renderCandidateEditForm();
  renderRedactionPreview();
  renderComplianceChecks();
  saveState();
  showToast("候補者プロフィールを保存し、マッチングスコアを再計算しました。");
}

function renderCandidateDetail() {
  const candidate = selectedCandidate();
  const detail = $("#candidate-detail");
  if (!detail) return;
  if (!candidate) {
    detail.innerHTML = `
      <div class="empty-state">
        <strong>候補者を選択してください</strong>
        <p>実際の履歴書または ATS CSV をインポートすると、候補者詳細、証拠ソース、確認メモを表示できます。</p>
        <button class="primary-button" type="button" id="detail-empty-import">履歴書をインポート</button>
      </div>
    `;
    $("#detail-empty-import")?.addEventListener("click", openResumeFilePicker);
    return;
  }
  const displayEvidence = candidateDisplayEvidence(candidate);
  const isShortlisted = state.shortlistIds.includes(candidate.id);
  const reviewDecision = reviewDecisionFor(candidate.id);
  detail.innerHTML = `
    <div class="detail-header">
      <div>
        <p class="eyebrow">${candidate.level}</p>
        <h2>${candidate.name} · ${candidate.title}</h2>
        <p>${candidate.summary}</p>
      </div>
      <span class="score-badge">${candidate.total}</span>
    </div>
    <button class="secondary-button ${isShortlisted ? "is-active" : ""}" type="button" data-detail-shortlist-id="${candidate.id}">
      ${isShortlisted ? "ショートリスト選択済み。クリックで外す" : "ショートリストに追加"}
    </button>
    <div class="review-panel">
      <label for="review-decision">人工レビュー判断</label>
      <div class="review-controls">
        <select id="review-decision">
          ${Object.entries(reviewDecisionOptions)
            .map(([value, label]) => `<option value="${value}" ${reviewDecision === value ? "selected" : ""}>${label}</option>`)
            .join("")}
        </select>
        <button class="secondary-button" type="button" id="save-review-decision">判断を保存</button>
      </div>
      <p>AI はマッチング説明とリスク提示のみを提供します。最終的な進行判断はレビュー担当者が確認します。</p>
    </div>
    <div class="tag-row">${candidate.tags.map((tag) => `<span class="tag">${tag}</span>`).join("")}</div>
    <div class="score-grid">
      ${Object.entries(candidate.scores)
        .map(
          ([key, value]) => `
            <div class="score-item">
              <span>${scoreLabels[key]}</span>
              <strong>${value}</strong>
            </div>
          `
        )
        .join("")}
    </div>
    <div class="split-layout">
      <section>
        <h3>中核マッチングポイント</h3>
        <div class="tag-row">${candidate.strengths.map((item) => `<span class="tag">${item}</span>`).join("")}</div>
      </section>
      <section>
        <h3>ギャップとリスク</h3>
        <div class="tag-row">${[...candidate.gaps, ...candidate.risks]
          .map((item) => `<span class="tag">${item}</span>`)
          .join("")}</div>
      </section>
    </div>
    <h3>証拠ソース</h3>
    <div class="evidence-list">
      ${displayEvidence.length
        ? displayEvidence
          .map(
            (item) => '<div class="evidence-item"><strong>' + item.label + '</strong><p>' + item.text + '</p></div>'
          )
          .join("")
        : '<div class="evidence-item"><strong>\u8a3c\u62e0\u30bd\u30fc\u30b9</strong><p>\u8868\u793a\u3067\u304d\u308b\u8a3c\u62e0\u30bd\u30fc\u30b9\u306f\u3042\u308a\u307e\u305b\u3093\u3002</p></div>'}
    </div>
  `;
  const shortlistButton = detail.querySelector("[data-detail-shortlist-id]");
  shortlistButton.addEventListener("click", () => toggleShortlist(candidate.id));
  detail.querySelector("#save-review-decision").addEventListener("click", () => saveReviewDecision(candidate.id));
  renderNotes();
  renderCandidateEditForm();
}

function saveReviewDecision(candidateId) {
  const decision = $("#review-decision")?.value || "pending";
  state.reviewDecisions[candidateId] = reviewDecisionOptions[decision] ? decision : "pending";
  recordAudit("human_review_decision_saved", candidateId, {
    decision: state.reviewDecisions[candidateId],
    decisionLabel: reviewDecisionOptions[state.reviewDecisions[candidateId]],
  });
  syncReviewDecisionToApi(candidateId, state.reviewDecisions[candidateId]);
  renderCandidateList();
  renderCandidateDetail();
  renderComplianceChecks();
  showToast("人工レビュー判断を保存しました。");
}

function renderNotes() {
  const noteLog = $("#note-log");
  if (!noteLog) return;
  const notes = state.notes.filter((note) => note.candidateId === state.selectedCandidateId);
  noteLog.innerHTML = notes.length
    ? notes.map((note) => `<div class="note-item"><strong>${note.time}</strong><p>${note.text}</p></div>`).join("")
    : `<div class="note-item"><p>人手確認メモはまだありません。</p></div>`;
}

function saveNote() {
  const textarea = $("#human-note");
  const text = textarea.value.trim();
  if (!text) {
    showToast("先にメモ内容を入力してください。");
    return;
  }
  state.notes.unshift({
    candidateId: state.selectedCandidateId,
    text,
    time: new Date().toLocaleString("ja-JP"),
  });
  textarea.value = "";
  recordAudit("human_note_saved", state.selectedCandidateId, { textLength: text.length });
  syncHumanNoteToApi(state.selectedCandidateId, text);
  renderNotes();
  showToast("人手確認メモを保存しました。");
}


function normalizeInterviewQuestions(items) {
  return (items || [])
    .map((item) => ({
      type: item.type || item.question_type || "面接質問",
      q: item.q || item.question || "",
      guide: item.guide || item.scoring_guide || item.rationale || "",
    }))
    .filter((item) => item.q);
}

async function fetchApiInterviewQuestions(candidate) {
  if (!candidate) return null;
  const matchResultId = apiMatchResultIdFromCandidateId(candidate.id);
  if (!matchResultId) return null;
  try {
    const response = await fetch(`/api/v1/match-results/${encodeURIComponent(matchResultId)}/interview-questions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        candidate,
        question_types: ["technical", "project_review", "risk_followup", "language"],
        prompt_version: state.aiConfig.promptVersion,
      }),
    });
    if (!response.ok) throw new Error(`Interview question generation failed: ${response.status}`);
    const result = await response.json();
    const questions = normalizeInterviewQuestions(result.questions || result.items);
    recordAudit("api_interview_questions_generated", candidate.id, {
      apiMatchResultId: matchResultId,
      questionCount: questions.length,
      promptVersion: state.aiConfig.promptVersion,
    });
    return questions.length ? questions : null;
  } catch (error) {
    console.warn("Unable to generate interview questions with API", error);
    recordAudit("api_interview_questions_failed", candidate.id, {
      apiMatchResultId: matchResultId,
      promptVersion: state.aiConfig.promptVersion,
    });
    return null;
  }
}

async function createApiExportJob(kind, payload) {
  if (!state.apiMode) return;
  const exportPaths = {
    shortlist: "/api/v1/exports/shortlist",
    "interview-pack": "/api/v1/exports/interview-pack",
    audit: "/api/v1/exports/audit-summary",
    compliance: "/api/v1/exports/compliance-report",
    quality: "/api/v1/exports/candidate-quality",
    "filtered-results": "/api/v1/exports/filtered-results",
    "review-summary": "/api/v1/exports/review-summary",
    pilot: "/api/v1/exports/pilot-report",
    "delivery-pack": "/api/v1/exports/delivery-pack",
  };
  const path = exportPaths[kind] || exportPaths.shortlist;
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error(`Export job failed: ${response.status}`);
    const result = await response.json();
    recordAudit("api_export_job_created", kind, {
      exportId: result.export_id,
      downloadUrl: result.download_url,
      format: payload.format || "csv",
    });
  } catch (error) {
    console.warn("Unable to create API export job", error);
    recordAudit("api_export_job_failed", kind, {
      format: payload.format || "csv",
    });
  }
}

function shortlistCandidatesForInterview() {
  const shortlist = getSortedCandidates().filter((candidate) => state.shortlistIds.includes(candidate.id));
  return shortlist.length ? shortlist : [];
}

function shortlistCandidatesForComparison() {
  return getSortedCandidates().filter((candidate) => state.shortlistIds.includes(candidate.id));
}

function comparisonRows() {
  return shortlistCandidatesForComparison().map((candidate) => [
    candidate.name,
    candidate.total,
    candidate.scores.skill,
    candidate.scores.project,
    candidate.scores.industry,
    candidate.scores.seniority,
    candidate.scores.language,
    candidate.scores.availability,
    candidate.level,
    reviewDecisionOptions[reviewDecisionFor(candidate.id)],
    candidate.risks.join(" / ") || "明確なリスクなし",
  ]);
}

function renderComparisonTable() {
  const target = $("#comparison-table");
  if (!target) return;
  const rows = comparisonRows();
  if (!rows.length) {
    target.innerHTML = `<div class="empty-state"><strong>ショートリスト比較はまだありません</strong><p>先に候補者をショートリストに追加してください。</p></div>`;
    return;
  }
  const headers = ["候補者", "総合スコア", "スキル", "案件", "業界", "経験年数", "言語", "稼働", "AI 推薦", "人工判断", "リスク"];
  target.innerHTML = `
    <table>
      <thead>
        <tr>${headers.map((header) => `<th>${header}</th>`).join("")}</tr>
      </thead>
      <tbody>
        ${rows
          .map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`)
          .join("")}
      </tbody>
    </table>
  `;
}

async function renderInterviewPack(forceGenerated) {
  const candidate = selectedCandidate();
  const target = $("#interview-pack");
  if (!target) return;
  if (!candidate) {
    target.innerHTML = `
      <div class="question-card">
        <strong>候補者データがありません</strong>
        <p>実際の候補者をインポートしてから、AI 面接準備表を生成してください。</p>
      </div>
    `;
    return;
  }
  if (!forceGenerated) {
    target.innerHTML = `
      <div class="question-card">
        <strong>${candidate.name} の面接質問を生成する準備ができています</strong>
        <p>生成すると、案件要件、マッチング証拠、ギャップ、リスクに基づいて面接準備表を作成します。</p>
      </div>
    `;
    return;
  }
  if (state.interviewGenerationInProgress) return;
  state.interviewGenerationInProgress = true;
  setInterviewGenerationLoading(true, `${candidate.name} \u306e\u9762\u63a5\u6e96\u5099\u8868\u3092\u751f\u6210\u3057\u3066\u3044\u307e\u3059...`);
  target.innerHTML = `
    <div class="question-card">
      <strong>${candidate.name} の面接準備表を生成しています</strong>
      <p>案件要件、マッチング証拠、ギャップ、リスクに基づいて質問を生成します。</p>
    </div>
  `;
  try {
    const questions = await fetchApiInterviewQuestions(candidate);
    if (!questions) {
      target.innerHTML = `
        <div class="question-card">
          <strong>AI 面接質問を生成できませんでした</strong>
          <p>候補者データまたは DeepSeek API 接続を確認してください。失敗時にテンプレート質問は表示しません。</p>
        </div>
      `;
      showToast("AI 面接質問の生成に失敗しました。");
      return;
    }
    state.interviewPacks[candidate.id] = {
      questions,
      generatedAt: new Date().toISOString(),
      source: "api",
    };
    saveState();
    target.innerHTML = questions
      .map(
        (item) => `
          <div class="question-card">
            <span class="pill">${item.type}</span>
            <h3>${item.q}</h3>
            <p>${item.guide}</p>
          </div>
        `
      )
      .join("");
    recordAudit("interview_questions_generated", candidate.id, {
      questionCount: questions.length,
      source: "api",
    });
    renderComplianceChecks();
    showToast("面接準備表を生成しました。");
  } finally {
    state.interviewGenerationInProgress = false;
    setInterviewGenerationLoading(false);
  }
}

async function renderShortlistInterviewPack() {
  const target = $("#interview-pack");
  if (!target) return;
  if (state.interviewGenerationInProgress) return;
  const candidates = shortlistCandidatesForInterview();
  if (!candidates.length) {
    target.innerHTML = `
      <div class="question-card">
        <strong>ショートリスト候補者を選択してください</strong>
        <p>ショートリスト面接パックは、HR または案件責任者が選択した候補者だけを対象に生成します。</p>
      </div>
    `;
    showToast("先に候補者をショートリストに追加してください。");
    return;
  }
  state.interviewGenerationInProgress = true;
  setInterviewGenerationLoading(true, `AI \u304c ${candidates.length} \u540d\u306e\u30b7\u30e7\u30fc\u30c8\u30ea\u30b9\u30c8\u9762\u63a5\u30d1\u30c3\u30af\u3092\u751f\u6210\u3057\u3066\u3044\u307e\u3059...`);
  target.innerHTML = `<div class="question-card"><strong>ショートリスト面接パックを生成中</strong><p>AI が各候補者の証拠に基づいて質問を作成しています。</p></div>`;
  let packs = [];
  try {
    packs = await Promise.all(candidates.map(async (candidate) => ({
      candidate,
      questions: await fetchApiInterviewQuestions(candidate),
    })));
  } finally {
    state.interviewGenerationInProgress = false;
    setInterviewGenerationLoading(false);
  }
  const failed = packs.filter((pack) => !pack.questions?.length);
  if (failed.length) {
    target.innerHTML = `
      <div class="question-card">
        <strong>一部または全ての面接質問を生成できませんでした</strong>
        <p>候補者データまたは DeepSeek API 接続を確認してください。失敗した候補者にはテンプレート質問を表示しません。</p>
      </div>
    `;
    showToast("ショートリスト面接パックの生成に失敗しました。");
    return;
  }
  const questionCount = packs.reduce((sum, pack) => sum + pack.questions.length, 0);
  packs.forEach(({ candidate, questions }) => {
    state.interviewPacks[candidate.id] = {
      questions,
      generatedAt: new Date().toISOString(),
      source: "api",
    };
  });
  saveState();
  target.innerHTML = packs
    .map(({ candidate, questions }) => {
      const decision = reviewDecisionOptions[reviewDecisionFor(candidate.id)];
      const questionHtml = questions
        .map(
          (item) => `
            <div class="question-card compact-question">
              <span class="pill">${item.type}</span>
              <h3>${item.q}</h3>
              <p>${item.guide}</p>
            </div>
          `
        )
        .join("");
      return `
        <section class="interview-candidate-pack">
          <div class="pack-heading">
            <strong>${candidate.name} · ${candidate.title}</strong>
            <span>${candidate.total} 点 · ${candidate.level} · 人工判断：${decision}</span>
          </div>
          ${questionHtml}
        </section>
      `;
    })
    .join("");
  recordAudit("shortlist_interview_pack_generated", activeProjectRequirementId(), {
    candidateCount: candidates.length,
    questionCount,
  });
  renderComplianceChecks();
  showToast(`${candidates.length} 名のショートリスト候補者の面接パックを生成しました。`);
}

function exportShortlist() {
  const selected = state.shortlistIds.length
    ? getSortedCandidates().filter((candidate) => state.shortlistIds.includes(candidate.id))
    : getSortedCandidates().slice(0, 5);
  if (!selected.length) {
    showToast("現在、書き出せる候補者がいません。");
    return;
  }
  const rows = [
    ["project_requirement_id", "candidate_id", "name", "total_score", "ai_recommendation", "human_review_decision", "risks", "generated_at"],
    ...selected.map((candidate) => [
      activeProjectRequirementId(),
      candidate.id,
      candidate.name,
      candidate.total,
      candidate.level,
      reviewDecisionOptions[reviewDecisionFor(candidate.id)],
      candidate.risks.join(" / "),
      new Date().toISOString(),
    ]),
  ];
  downloadCsv("secure-talent-shortlist.csv", rows);
  createApiExportJob("filtered-results", {
    project_requirement_id: activeProjectRequirementId(),
    match_result_ids: selected.map((candidate) => apiMatchResultIdFromCandidateId(candidate.id)),
    format: "csv",
  });
  recordAudit("shortlist_exported", activeProjectRequirementId(), {
    count: rows.length - 1,
    source: state.shortlistIds.length ? "manual_shortlist" : "filtered_top_5_default",
    filters: state.filters,
  });
  showToast("ショートリスト CSV を生成し、書き出し監査に記録しました。");
}

function exportFilteredResults() {
  const selected = getSortedCandidates();
  if (!selected.length) {
    showToast("現在の絞り込み条件では書き出せる候補者がいません。");
    return;
  }
  const generatedAt = new Date().toISOString();
  const filterLabels = activeFilterLabels();
  const sortLabel = currentSortLabel();
  const rows = [
    [
      "project_requirement_id",
      "candidate_id",
      "name",
      "title",
      "total_score",
      "ai_recommendation",
      "human_review_decision",
      "shortlisted",
      "filter_summary",
      "sort_by",
      "risks",
      "generated_at",
    ],
    ...selected.map((candidate) => [
      activeProjectRequirementId(),
      candidate.id,
      candidate.name,
      candidate.title,
      candidate.total,
      candidate.level,
      reviewDecisionOptions[reviewDecisionFor(candidate.id)],
      state.shortlistIds.includes(candidate.id) ? "yes" : "no",
      filterLabels.length ? filterLabels.join(" / ") : "すべての候補者",
      sortLabel,
      candidate.risks.join(" / "),
      generatedAt,
    ]),
  ];
  downloadCsv("secure-talent-filtered-results.csv", rows);
  createApiExportJob("shortlist", {
    project_requirement_id: activeProjectRequirementId(),
    match_result_ids: selected.map((candidate) => apiMatchResultIdFromCandidateId(candidate.id)),
    format: "csv",
    source: "filtered_results",
    filters: state.filters,
    sort_by: sortLabel,
  });
  recordAudit("filtered_results_exported", "results_view", {
    count: rows.length - 1,
    filters: state.filters,
    filterSummary: filterLabels,
    sortBy: sortLabel,
  });
  showToast(`現在の絞り込み結果 CSV を生成しました：${selected.length} 名の候補者。`);
}

function exportComparison() {
  const rows = comparisonRows();
  if (!rows.length) {
    showToast("先に候補者をショートリストに追加してください。");
    return;
  }
  downloadCsv("secure-talent-shortlist-comparison.csv", [
    [
      "candidate_name",
      "total_score",
      "skill_score",
      "project_score",
      "industry_score",
      "seniority_score",
      "language_score",
      "availability_score",
      "ai_recommendation",
      "human_review_decision",
      "risks",
    ],
    ...rows,
  ]);
  recordAudit("shortlist_comparison_exported", activeProjectRequirementId(), {
    count: rows.length,
  });
  showToast(`ショートリスト比較 CSV を生成しました：${rows.length} 名の候補者。`);
}

function exportMatchHistory() {
  const history = matchRunHistory();
  if (!history.length) {
    showToast("マッチングはまだ実行されていないため、書き出せる履歴がありません。");
    return;
  }
  const rows = [
    ["time", "mode", "source", "candidate_count", "duration", "duration_ms", "total_weight", "requirement_confirmed", "performance_ready"],
    ...history.map((item) => [
      item.time,
      item.mode,
      item.source,
      item.candidateCount,
      formatDuration(item.durationMs),
      item.durationMs || "",
      item.totalWeight,
      item.requirementConfirmed ? "yes" : "no",
      item.performanceReady ? "yes" : "no",
    ]),
  ];
  downloadCsv("secure-talent-match-history.csv", rows);
  recordAudit("match_history_exported", "workspace", { count: history.length });
  showToast("マッチング実行履歴 CSV を生成しました。");
}

function exportInterviewPack() {
  const candidate = selectedCandidate();
  if (!candidate) {
    showToast("現在、書き出せる候補者がいません。");
    return;
  }
  const pack = state.interviewPacks[candidate.id];
  if (!pack?.questions?.length) {
    showToast("先に AI 面接準備表を生成してください。未生成のテンプレート質問は書き出しません。");
    return;
  }
  const evidenceSummary = candidate.evidence.map((item) => `${item.label}: ${item.text}`).join(" / ");
  const rows = [
    [
      "project_requirement_id",
      "candidate_id",
      "candidate_name",
      "total_score",
      "ai_recommendation",
      "human_review_decision",
      "question_type",
      "question",
      "scoring_guide",
      "risks",
      "evidence_summary",
      "generated_at",
    ],
    ...pack.questions.map((item) => [
      activeProjectRequirementId(),
      candidate.id,
      candidate.name,
      candidate.total,
      candidate.level,
      reviewDecisionOptions[reviewDecisionFor(candidate.id)],
      item.type,
      item.q,
      item.guide,
      candidate.risks.join(" / "),
      evidenceSummary,
      pack.generatedAt || new Date().toISOString(),
    ]),
  ];
  downloadCsv(`secure-talent-interview-${candidate.id}.csv`, rows);
  createApiExportJob("interview-pack", {
    match_result_id: apiMatchResultIdFromCandidateId(candidate.id),
    format: "csv",
  });
  recordAudit("interview_pack_exported", candidate.id, {
    questionCount: rows.length - 1,
    totalScore: candidate.total,
  });
  showToast("面接準備表 CSV を生成しました。");
}

function exportShortlistInterviewPack() {
  const candidates = shortlistCandidatesForInterview();
  if (!candidates.length) {
    showToast("先に候補者をショートリストに追加してください。");
    return;
  }
  const missingPacks = candidates.filter((candidate) => !state.interviewPacks[candidate.id]?.questions?.length);
  if (missingPacks.length) {
    showToast("先にショートリスト面接パックを AI 生成してください。未生成のテンプレート質問は書き出しません。");
    return;
  }
  const rows = [
    [
      "project_requirement_id",
      "candidate_id",
      "candidate_name",
      "total_score",
      "ai_recommendation",
      "human_review_decision",
      "question_type",
      "question",
      "scoring_guide",
      "risks",
      "evidence_summary",
      "generated_at",
    ],
  ];
  candidates.forEach((candidate) => {
    const evidenceSummary = candidate.evidence.map((item) => `${item.label}: ${item.text}`).join(" / ");
    const pack = state.interviewPacks[candidate.id];
    pack.questions.forEach((item) => {
      rows.push([
        activeProjectRequirementId(),
        candidate.id,
        candidate.name,
        candidate.total,
        candidate.level,
        reviewDecisionOptions[reviewDecisionFor(candidate.id)],
        item.type,
        item.q,
        item.guide,
        candidate.risks.join(" / "),
        evidenceSummary,
        pack.generatedAt || new Date().toISOString(),
      ]);
    });
  });
  downloadCsv("secure-talent-shortlist-interview-pack.csv", rows);
  createApiExportJob("interview-pack", {
    project_requirement_id: activeProjectRequirementId(),
    match_result_ids: candidates.map((candidate) => apiMatchResultIdFromCandidateId(candidate.id)),
    format: "csv",
  });
  recordAudit("shortlist_interview_pack_exported", activeProjectRequirementId(), {
    candidateCount: candidates.length,
    questionCount: rows.length - 1,
  });
  showToast(`ショートリスト面接パック CSV を生成しました：${candidates.length} 名。`);
}

function exportAuditSummary() {
  const rows = [
    ["time", "actor", "action", "target", "mode", "metadata"],
    ...state.auditLog.map((event) => [
      event.time,
      event.actor,
      event.action,
      event.target,
      event.mode,
      JSON.stringify(event.metadata || {}),
    ]),
  ];
  if (rows.length === 1) {
    rows.push([new Date().toISOString(), "demo-user", "export_audit_summary", "workspace", state.apiMode ? "sanitized_api" : "local", "{}"]);
  }
  downloadCsv("secure-talent-audit-summary.csv", rows);
  createApiExportJob("audit", {
    project_requirement_id: activeProjectRequirementId(),
    format: "csv",
    event_count: rows.length - 1,
  });
  recordAudit("audit_summary_exported", "workspace", { count: rows.length - 1 });
  showToast("監査サマリーを生成しました。");
}

function exportComplianceReport() {
  const checks = buildComplianceChecks();
  const rows = [
    ["check_id", "label", "status", "detail", "model", "prompt_version", "redaction_level", "generated_at"],
    ...checks.map((check) => [
      check.id,
      check.label,
      check.status ? "passed" : "needs_review",
      check.detail,
      state.aiConfig.model,
      state.aiConfig.promptVersion,
      state.aiConfig.redactionLevel,
      new Date().toISOString(),
    ]),
  ];
  downloadCsv("secure-talent-compliance-report.csv", rows);
  createApiExportJob("compliance", {
    project_requirement_id: activeProjectRequirementId(),
    format: "csv",
    check_count: checks.length,
  });
  recordAudit("compliance_report_exported", "workspace", {
    passed: checks.filter((check) => check.status).length,
    total: checks.length,
  });
  showToast("コンプライアンスレポート CSV を生成しました。");
}

function exportCandidateQualityReport() {
  const checks = buildCandidateQualityChecks();
  const duplicateGroups = duplicateCandidateGroups();
  const rows = [
    ["check_id", "label", "status", "value", "detail", "candidate_count", "duplicate_groups", "generated_at"],
    ...checks.map((check) => [
      check.id,
      check.label,
      check.status ? "passed" : "needs_review",
      check.value,
      check.detail,
      state.candidates.length,
      duplicateGroups.length,
      new Date().toISOString(),
    ]),
  ];
  downloadCsv("secure-talent-candidate-quality.csv", rows);
  createApiExportJob("quality", {
    project_requirement_id: activeProjectRequirementId(),
    format: "csv",
    check_count: checks.length,
    duplicate_groups: duplicateGroups.length,
  });
  recordAudit("candidate_quality_report_exported", "workspace", {
    passed: checks.filter((check) => check.status).length,
    total: checks.length,
    duplicateGroups: duplicateGroups.length,
  });
  showToast("候補者プール品質 CSV を生成しました。");
}

function exportPilotReport() {
  const metrics = buildPilotMetrics();
  const acceptanceChecks = buildAcceptanceChecks();
  const rows = [
    ["metric", "value", "target", "status", "generated_at"],
    [
      "candidate_pool_size",
      metrics.candidateCount,
      "50-200",
      metrics.volumeReady ? "ready" : "needs_more_data",
      new Date().toISOString(),
    ],
    [
      "evidence_coverage",
      `${metrics.evidenceCoverage}%`,
      "100%",
      metrics.evidenceCoverage === 100 ? "ready" : "needs_review",
      new Date().toISOString(),
    ],
    [
      "compliance_checks",
      `${metrics.passedCompliance}/${metrics.totalCompliance}`,
      `${metrics.totalCompliance}/${metrics.totalCompliance}`,
      metrics.passedCompliance === metrics.totalCompliance ? "ready" : "needs_review",
      new Date().toISOString(),
    ],
    [
      "shortlist_count",
      metrics.shortlistCount,
      ">=1",
      metrics.shortlistCount > 0 ? "ready" : "needs_shortlist",
      new Date().toISOString(),
    ],
    [
      "requirement_confirmed",
      metrics.requirementConfirmed ? "yes" : "no",
      "yes",
      metrics.requirementConfirmed ? "ready" : "needs_confirmation",
      new Date().toISOString(),
    ],
    [
      "latest_match_time",
      metrics.latestMatchTime || "not_run",
      "match run exists",
      metrics.latestMatchTime ? "ready" : "needs_match_run",
      new Date().toISOString(),
    ],
    [
      "latest_match_duration",
      formatDuration(metrics.latestMatchDurationMs),
      "<=5 minutes",
      metrics.matchPerformanceReady ? "ready" : "needs_performance_review",
      new Date().toISOString(),
    ],
    ...acceptanceChecks.map((check) => [
      `acceptance_${check.id}`,
      check.detail,
      "passed",
      check.status ? "ready" : "needs_action",
      new Date().toISOString(),
    ]),
  ];
  downloadCsv("secure-talent-pilot-report.csv", rows);
  createApiExportJob("pilot", {
    project_requirement_id: activeProjectRequirementId(),
    format: "csv",
    metric_count: rows.length - 1,
  });
  recordAudit("pilot_report_exported", "workspace", metrics);
  showToast("试点验收报告 CSV 已生成。");
}

function exportPilotDeliveryPack() {
  const shortlistCount = state.shortlistIds.length || Math.min(getSortedCandidates().length, 5);
  const comparisonCount = comparisonRows().length;
  const interviewCount = shortlistCandidatesForInterview().length;
  const files = [
    "secure-talent-shortlist.csv",
    "secure-talent-filtered-results.csv",
    ...(comparisonCount ? ["secure-talent-shortlist-comparison.csv"] : []),
    "secure-talent-review-decision-summary.csv",
    ...(interviewCount ? ["secure-talent-shortlist-interview-pack.csv"] : []),
    "secure-talent-candidate-quality.csv",
    "secure-talent-compliance-report.csv",
    "secure-talent-pilot-report.csv",
    "secure-talent-audit-summary.csv",
  ];

  exportShortlist();
  if (comparisonCount) exportComparison();
  exportFilteredResults();
  exportReviewDecisionSummary();
  if (interviewCount) exportShortlistInterviewPack();
  exportCandidateQualityReport();
  exportComplianceReport();
  exportPilotReport();
  createApiExportJob("delivery-pack", {
    project_requirement_id: activeProjectRequirementId(),
    format: "csv",
    files,
  });
  recordAudit("pilot_delivery_pack_exported", "workspace", {
    shortlistCount,
    comparisonCount,
    interviewCandidateCount: interviewCount,
    files,
  });
  exportAuditSummary();
  showToast("试点交付包 CSV 已生成。");
}

function exportWorkspaceState() {
  syncActiveProjectFromWorkspace();
  const blob = new Blob([JSON.stringify({
    appVersion: APP_VERSION,
    workspaceSchemaVersion: WORKSPACE_SCHEMA_VERSION,
    criteria: state.criteria,
    validationPoints: state.validationPoints,
    projects: state.projects,
    activeProjectId: state.activeProjectId,
    candidates: state.candidates,
    notes: state.notes,
    auditLog: state.auditLog,
    reviewDecisions: state.reviewDecisions,
    aiConfig: state.aiConfig,
    apiMode: state.apiMode,
    userRole: state.userRole,
    requirementConfirmed: state.requirementConfirmed,
    lastCsvMapping: state.lastCsvMapping,
    lastSavedAt: state.lastSavedAt,
    lastMatchDurationMs: state.lastMatchDurationMs,
    selectedCandidateId: state.selectedCandidateId,
  }, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "secure-talent-workspace.json";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  recordAudit("workspace_state_exported", "workspace", { candidates: state.candidates.length });
  showToast("ワークスペース JSON を書き出しました。");
}


function refreshWorkspaceViews() {
  ensureProjects();
  $("#api-mode").checked = state.apiMode;
  hydrateFilterControls();
  hydrateAiConfigControls();
  renderProjectManager();
  renderWorkspaceVersion();
  renderCriteria();
  renderRequirementStatus();
  renderImportStatus();
  renderCsvMappingPreview();
  renderCandidateList();
  renderComparisonTable();
  renderMatchHistory();
  renderWeightChart();
  renderCandidateDetail();
  renderInterviewPack(false);
  renderRedactionPreview();
  renderComplianceChecks();
  renderAuditTimeline();
  renderApiFlowStatus();
  renderShortlistSummary();
  renderPilotMetrics();
  renderAcceptanceChecks();
  renderCandidateQualityChecks();
  renderRolePermissions();
}

async function importWorkspaceState(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const validation = validateWorkspacePayload(parsed);
    if (!validation.valid) {
      renderWorkspaceImportStatus({ ...validation, fileName: file.name });
      recordAudit("workspace_state_import_rejected", "workspace", {
        fileName: file.name,
        errors: validation.errors,
      });
      showToast("インポート検証に失敗したため、現在のワークスペースは上書きされませんでした。");
      return;
    }
    applyWorkspaceState(parsed);
    saveState();
    recordAudit("workspace_state_imported", "workspace", {
      fileName: file.name,
      candidates: state.candidates.length,
      sourceAppVersion: parsed.appVersion || "unknown",
      sourceSchemaVersion: parsed.workspaceSchemaVersion || "legacy",
    });
    refreshWorkspaceViews();
    renderWorkspaceImportStatus({
      valid: true,
      fileName: file.name,
      schemaVersion: parsed.workspaceSchemaVersion,
      candidateCount: Array.isArray(parsed.candidates) ? parsed.candidates.length : 0,
      noteCount: Array.isArray(parsed.notes) ? parsed.notes.length : 0,
      auditCount: Array.isArray(parsed.auditLog) ? parsed.auditLog.length : 0,
    });
    showToast("ワークスペース JSON をインポートしました。");
  } catch (error) {
    console.warn(error);
    const errors = ["JSON 解析失败，请检查文件内容。"];
    renderWorkspaceImportStatus({ valid: false, fileName: file.name, errors });
    recordAudit("workspace_state_import_failed", "workspace", { fileName: file.name, errors });
    showToast("インポートに失敗しました。JSON ファイル形式を確認してください。");
  } finally {
    event.target.value = "";
  }
}

function downloadCsv(fileName, rows) {
  const csv = rows
    .map((row) =>
      row
        .map((cell) => `"${String(cell).replaceAll('"', '""')}"`)
        .join(",")
    )
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function cleanEvidenceText(value) {
  const text = String(value || "")
    .replace(/\bfield\s*:\s*/gi, "")
    .replace(/\bfield\b/gi, "")
    .replace(/(?:^|\s):+(?=\s|$)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const withoutPunctuation = text.replace(/[\s:：,，.。?？/／|｜\-ー・№#]/g, "");
  if (!withoutPunctuation) return "";
  if (/^(no|number)$/i.test(withoutPunctuation)) return "";
  const hasOnlyMetaText =
    withoutPunctuation.length <= 24 &&
    ["\u767b\u9332", "\u30c8\u30a6\u30ed\u30af", "\u30b9\u30bf\u30c3\u30d5", "\u756a\u53f7", "no"].some((token) =>
      withoutPunctuation.toLowerCase().includes(token)
    );
  if (hasOnlyMetaText) return "";
  return text.slice(0, 320);
}

function normalizeCandidateEvidence(items) {
  return (items || [])
    .map((item) => ({
      label: item.label || "\u8a3c\u62e0\u30bd\u30fc\u30b9",
      text: cleanEvidenceText(item.text),
    }))
    .filter((item) => item.text);
}

function inferCandidateFromText(fileName, text, index) {
  const normalized = `${fileName}\n${text}`.toLowerCase();
  const hasJava = normalized.includes("java");
  const hasSpring = normalized.includes("spring");
  const hasLaravel = normalized.includes("laravel");
  const hasFilament = normalized.includes("filament");
  const hasPayment = normalized.includes("payment") || normalized.includes("\u6c7a\u6e08") || normalized.includes("\u91d1\u878d");
  const hasAws = normalized.includes("aws") || normalized.includes("cloud") || normalized.includes("ecs");
  const hasJapanese = normalized.includes("\u65e5\u672c\u8a9e") || normalized.includes("jlpt") || normalized.includes("japanese") || normalized.includes("\u9867\u5ba2\u5b9a\u4f8b");
  const hasSql = normalized.includes("sql") || normalized.includes("postgresql") || normalized.includes("mysql") || normalized.includes("database");
  const availability = normalized.includes("august") || normalized.includes("8\u6708") || normalized.includes("2026-08") || normalized.includes("\u5373\u65e5") ? 82 : 64;
  const scores = {
    skill: Math.min(96, 42 + (hasJava || hasLaravel ? 22 : 0) + (hasSpring || hasFilament ? 18 : 0) + (hasSql ? 10 : 0) + (hasAws ? 8 : 0)),
    project: Math.min(94, 45 + (hasPayment ? 30 : 0) + (normalized.includes("api") ? 9 : 0)),
    industry: hasPayment ? 84 : 58,
    seniority: normalized.includes("7") || normalized.includes("8") || normalized.includes("senior") ? 82 : 68,
    language: hasJapanese ? 80 : 56,
    availability,
  };
  const total = Math.round(scores.skill * 0.3 + scores.project * 0.25 + scores.industry * 0.15 + scores.seniority * 0.1 + scores.language * 0.1 + scores.availability * 0.1);
  const level = total >= 80 ? "\u512a\u5148\u78ba\u8a8d\u63a8\u5968" : total >= 65 ? "\u9762\u63a5\u78ba\u8a8d\u63a8\u5968" : total >= 50 ? "\u4eba\u624b\u30ec\u30d3\u30e5\u30fc\u63a8\u5968" : "\u512a\u5148\u5ea6\u4f4e";
  const levelType = total >= 80 ? "strong" : total >= 65 ? "possible" : "review";
  const tags = [
    hasLaravel ? "Laravel" : hasJava ? "Java" : "Backend",
    hasFilament ? "Filament" : hasSpring ? "Spring Boot" : "Framework \u8981\u78ba\u8a8d",
    hasPayment ? "\u6c7a\u6e08 / \u91d1\u878d" : "\u696d\u52d9\u9818\u57df \u8981\u78ba\u8a8d",
    hasAws ? "AWS" : "\u30af\u30e9\u30a6\u30c9\u7d4c\u9a13 \u8981\u78ba\u8a8d",
    hasJapanese ? "\u65e5\u672c\u8a9e" : "\u65e5\u672c\u8a9e\u529b \u8981\u78ba\u8a8d",
  ];
  const risks = [];
  if (!hasPayment) risks.push("\u6c7a\u6e08\u30fb\u91d1\u878d\u9818\u57df\u3068\u306e\u8fd1\u3055\u306f\u9762\u63a5\u3067\u78ba\u8a8d\u304c\u5fc5\u8981\u3067\u3059\u3002");
  if (!hasJapanese) risks.push("\u65e5\u672c\u8a9e\u3067\u306e\u9867\u5ba2\u5b9a\u4f8b\u5bfe\u5fdc\u30ec\u30d9\u30eb\u306f\u78ba\u8a8d\u304c\u5fc5\u8981\u3067\u3059\u3002");
  if (availability < 80) risks.push("\u53c2\u753b\u53ef\u80fd\u6642\u671f\u304c\u660e\u78ba\u3067\u306f\u3042\u308a\u307e\u305b\u3093\u3002");
  const evidence = normalizeCandidateEvidence([
    { label: "\u30a2\u30c3\u30d7\u30ed\u30fc\u30c9\u30d5\u30a1\u30a4\u30eb", text: fileName },
    { label: "\u89e3\u6790\u672c\u6587", text },
    { label: "\u78ba\u8a8d\u89b3\u70b9", text: risks.length ? risks.join(" " ) : "\u4e2d\u6838\u60c5\u5831\u306f\u6bd4\u8f03\u7684\u305d\u308d\u3063\u3066\u3044\u307e\u3059\u3002\u9762\u63a5\u3067\u6848\u4ef6\u8cac\u52d9\u3068\u7a3c\u50cd\u53ef\u5426\u3092\u78ba\u8a8d\u3057\u3066\u304f\u3060\u3055\u3044\u3002" },
  ]);
  return {
    id: `upload-${Date.now()}-${index}`,
    name: fileName.replace(/\.[^.]+$/, "").slice(0, 36) || `Uploaded Candidate ${index + 1}`,
    title: hasLaravel ? "Laravel Engineer" : hasJava ? "Java Backend Engineer" : "Imported Candidate",
    level,
    levelType,
    total,
    summary: `\u30a2\u30c3\u30d7\u30ed\u30fc\u30c9\u30d5\u30a1\u30a4\u30eb\u300c${fileName}\u300d\u304b\u3089\u4f5c\u6210\u3057\u305f\u5019\u88dc\u8005\u30d7\u30ed\u30d5\u30a3\u30fc\u30eb\u3067\u3059\u3002\u62bd\u51fa\u5185\u5bb9\u3068\u6848\u4ef6\u8981\u4ef6\u306b\u57fa\u3065\u3044\u3066\u66ab\u5b9a\u30b9\u30b3\u30a2\u3092\u8a08\u7b97\u3057\u3066\u3044\u307e\u3059\u3002`,
    scores,
    tags,
    strengths: [
      hasJava || hasLaravel ? "\u30d0\u30c3\u30af\u30a8\u30f3\u30c9\u958b\u767a\u7d4c\u9a13\u304c\u78ba\u8a8d\u3067\u304d\u307e\u3059\u3002" : "\u8077\u52d9\u7d4c\u6b74\u306e\u8a73\u7d30\u78ba\u8a8d\u304c\u5fc5\u8981\u3067\u3059\u3002",
      hasPayment ? "\u6c7a\u6e08\u30fb\u91d1\u878d\u9818\u57df\u306e\u7d4c\u9a13\u304c\u6848\u4ef6\u306b\u8fd1\u3044\u53ef\u80fd\u6027\u304c\u3042\u308a\u307e\u3059\u3002" : "\u696d\u52d9\u9818\u57df\u306e\u8fd1\u3055\u306f\u9762\u63a5\u3067\u78ba\u8a8d\u3057\u3066\u304f\u3060\u3055\u3044\u3002",
      hasJapanese ? "\u65e5\u672c\u8a9e\u30b3\u30df\u30e5\u30cb\u30b1\u30fc\u30b7\u30e7\u30f3\u306e\u8a18\u8f09\u304c\u3042\u308a\u307e\u3059\u3002" : "\u65e5\u672c\u8a9e\u30b3\u30df\u30e5\u30cb\u30b1\u30fc\u30b7\u30e7\u30f3\u529b\u306f\u78ba\u8a8d\u3057\u3066\u304f\u3060\u3055\u3044\u3002",
    ],
    gaps: [
      hasSpring || hasFilament ? "\u30d5\u30ec\u30fc\u30e0\u30ef\u30fc\u30af\u3067\u306e\u62c5\u5f53\u7bc4\u56f2\u3068\u6df1\u3055\u3092\u78ba\u8a8d\u3057\u3066\u304f\u3060\u3055\u3044\u3002" : "\u6307\u5b9a\u30d5\u30ec\u30fc\u30e0\u30ef\u30fc\u30af\u306e\u5b9f\u52d9\u7d4c\u9a13\u304c\u660e\u78ba\u3067\u306f\u3042\u308a\u307e\u305b\u3093\u3002",
      hasAws ? "\u30af\u30e9\u30a6\u30c9\u904b\u7528\u3067\u306e\u5b9f\u969b\u306e\u8cac\u4efb\u7bc4\u56f2\u3092\u78ba\u8a8d\u3057\u3066\u304f\u3060\u3055\u3044\u3002" : "AWS / \u30af\u30e9\u30a6\u30c9\u904b\u7528\u7d4c\u9a13\u306f\u672a\u78ba\u8a8d\u3067\u3059\u3002",
    ],
    risks,
    evidence,
  };
}

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];
    if (char === '"' && inQuotes && next === '"') {
      cell += '"';
      index += 1;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      row.push(cell.trim());
      cell = "";
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") index += 1;
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

function candidatesFromCsv(fileName, text, fileIndex) {
  const rows = parseCsvRows(text);
  if (rows.length < 2) return [];
  const headerEntries = rows[0]
    .map((header, index) => ({ header: header.trim(), index }))
    .filter((entry) => entry.header && entry.header.toLowerCase() !== "field");
  if (!headerEntries.length) return [];
  state.lastCsvMapping = headerEntries.map(({ header }) => ({
    header,
    mappedTo: guessMappedField(header),
  }));
  return rows.slice(1).filter((row) => row.some(Boolean)).map((row, rowIndex) => {
    const record = headerEntries.map(({ header, index }) => `${header}: ${row[index] || ""}`).join("\n");
    const cleanRecord = cleanEvidenceText(record);
    const name = row[0] || `${fileName} row ${rowIndex + 1}`;
    const candidate = inferCandidateFromText(`${fileName} / ${name}`, record, `${fileIndex}-${rowIndex}`);
    if (cleanRecord) {
      candidate.evidence.unshift({
        label: "ATS CSV \u884c",
        text: cleanRecord,
      });
    }
    return candidate;
  });
}

async function parseResumeFileWithApi(file) {
  const formData = new FormData();
  formData.append("file", file, file.name);
  const response = await fetch("/api/v1/resume-files/parse", {
    method: "POST",
    body: formData,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.message || `File parse failed with HTTP ${response.status}`);
  }
  return result.text || "";
}

async function importSelectedFiles(event) {
  const files = [...event.target.files];
  if (!files.length) return;
  showToast(`Reading ${files.length} resume file(s)...`);
  const imported = [];
  const importRows = [];
  for (const [index, file] of files.entries()) {
    let text = "";
    let generated = [];
    let statusText = "";
    try {
      if (/\.(csv|txt|json)$/i.test(file.name)) {
        text = await file.text();
      } else if (/\.(docx|xlsx)$/i.test(file.name)) {
        text = await parseResumeFileWithApi(file);
      } else if (/\.doc$/i.test(file.name)) {
        throw new Error("Legacy .doc is not supported. Please save it as .docx and upload again.");
      } else if (/\.xls$/i.test(file.name)) {
        throw new Error("Legacy .xls is not supported. Please save it as .xlsx and upload again.");
      } else {
        throw new Error("Supported formats: .docx, .xlsx, .csv, .txt, .json.");
      }
      const canReadText = Boolean(text.trim());
      generated = /\.csv$/i.test(file.name)
        ? candidatesFromCsv(file.name, text, index)
        : canReadText
          ? [inferCandidateFromText(file.name, text, index)]
          : [];
      generated = generated.map((candidate) => ({
        ...candidate,
        sourceFileName: file.name,
      }));
      statusText = generated.length
        ? /\.csv$/i.test(file.name)
          ? `Created ${generated.length} candidate profile(s) from table data.`
          : "Created a candidate profile from resume text. Please review it before use."
        : "No readable resume content was found in this file.";
    } catch (error) {
      statusText = error.message || "Resume file could not be parsed.";
    }
    imported.push(...generated);
    importRows.push([
      file.name,
      statusText,
      generated.length ? "succeeded" : "failed",
    ]);
  }
  if (!imported.length) {
    renderImportStatus(importRows.length ? importRows : files.map((file) => [file.name, "No candidate profile was created.", "failed"]));
    $("#metric-total").textContent = String(files.length);
    $("#metric-success").textContent = "0";
    $("#metric-failed").textContent = String(files.length);
    $("#metric-pending").textContent = "0";
    $("#import-percent").textContent = "100%";
    $("#import-bar").style.width = "100%";
    recordAudit("resume_files_import_failed", "browser_upload", { fileCount: files.length });
    showToast("No candidate profile was created. Please check the uploaded file content.");
    return;
  }
  const candidateCountBeforeImport = state.candidates.length;
  state.candidates = dedupeCandidateRecords([...imported, ...state.candidates]);
  const addedCandidateCount = Math.max(0, state.candidates.length - candidateCountBeforeImport);
  const duplicateCandidateCount = Math.max(0, imported.length - addedCandidateCount);
  state.selectedCandidateId = state.candidates.some((candidate) => candidate.id === imported[0].id)
    ? imported[0].id
    : state.candidates[0]?.id || "";
  recordAudit("resume_files_imported", "browser_upload", {
    fileCount: files.length,
    generatedCandidates: imported.length,
    csvFiles: files.filter((file) => /\.csv$/i.test(file.name)).length,
    excelFiles: files.filter((file) => /\.xlsx$/i.test(file.name)).length,
    wordFiles: files.filter((file) => /\.docx$/i.test(file.name)).length,
    addedCandidates: addedCandidateCount,
    duplicateCandidates: duplicateCandidateCount,
  });
  renderImportStatus(importRows);
  $("#metric-total").textContent = String(files.length);
  $("#metric-success").textContent = String(importRows.filter((row) => row[2] === "succeeded").length);
  $("#metric-failed").textContent = String(importRows.filter((row) => row[2] === "failed").length);
  $("#metric-pending").textContent = "0";
  $("#import-percent").textContent = "100%";
  $("#import-bar").style.width = "100%";
  renderCandidateList();
  renderWeightChart();
  renderCandidateDetail();
  renderCsvMappingPreview();
  renderComplianceChecks();
  saveState();
  showToast(`候補者プロフィールを ${addedCandidateCount} 名追加しました。重複として ${duplicateCandidateCount} 名をスキップしました。`);
}

function clearLocalSavedWorkspace() {
  const confirmed = window.confirm("このブラウザー内の保存済みコピーを削除しますか？現在の画面は保持されますが、次回更新後は空のワークスペースに戻ります。");
  if (!confirmed) return;
  const clearedAt = new Date().toISOString();
  const previousSnapshot = {
    candidates: state.candidates.length,
    notes: state.notes.length,
    auditEvents: state.auditLog.length,
    shortlistCount: state.shortlistIds.length,
    lastSavedAt: state.lastSavedAt || "",
  };
  window.localStorage.removeItem(STORAGE_KEY);
  state.localStorageClearedAt = clearedAt;
  state.lastSavedAt = "";
  state.auditLog.unshift({
    time: clearedAt,
    actor: "demo-user",
    action: "local_workspace_storage_cleared",
    target: "local_storage",
    mode: state.apiMode ? "sanitized_api" : "local",
    metadata: {
      ...previousSnapshot,
      model: state.aiConfig.model,
      promptVersion: state.aiConfig.promptVersion,
      redactionLevel: state.aiConfig.redactionLevel,
    },
  });
  state.auditLog = state.auditLog.slice(0, 200);
  renderAutoSaveStatus();
  renderAuditTimeline();
  renderApiFlowStatus();
  showToast("保存済みコピーを削除しました。現在の画面は引き続き確認でき、次回操作時に再保存されます。");
}

function resetDemoData() {
  window.localStorage.removeItem(STORAGE_KEY);
  window.location.reload();
}


function bindEvents() {
  $all(".nav-button").forEach((button) => {
    button.addEventListener("click", () => setView(button.dataset.view));
  });
  on("#requirement-form", "submit", analyzeRequirement);
  on("#project-select", "change", switchActiveProject);
  on("#new-project", "click", createNewProject);
  on("#project-title", "input", () => {
    updateActiveProjectTitleFromInput();
    saveState();
  });
  on("#confirm-requirement", "click", confirmRequirement);
  on("#start-import", "click", startImportSimulation);
  on("#download-csv-template", "click", downloadCsvTemplate);
  on("#sort-select", "change", applyCandidateSort);
  on("#candidate-search", "input", applyCandidateFilters);
  on("#level-filter", "change", applyCandidateFilters);
  on("#review-filter", "change", applyCandidateFilters);
  on("#shortlist-only", "change", applyCandidateFilters);
  on("#clear-filters", "click", clearCandidateFilters);
  on("#model-select", "change", updateAiConfig);
  on("#prompt-version", "change", updateAiConfig);
  on("#redaction-level", "change", updateAiConfig);
  on("#role-select", "change", updateUserRole);
  on("#check-api-health", "click", checkApiHealth);
  on("#sync-api-results", "click", syncApiResults);
  on("#run-match", "click", runMatching);
  on("#candidate-edit-form", "submit", saveCandidateEdit);
  on("#save-note", "click", saveNote);
  on("#generate-questions", "click", () => renderInterviewPack(true));
  on("#export-interview-pack", "click", exportInterviewPack);
  on("#generate-shortlist-interview-pack", "click", renderShortlistInterviewPack);
  on("#export-shortlist-interview-pack", "click", exportShortlistInterviewPack);
  on("#export-filtered-results", "click", exportFilteredResults);
  on("#export-shortlist", "click", exportShortlist);
  on("#export-comparison", "click", exportComparison);
  on("#export-review-summary", "click", exportReviewDecisionSummary);
  on("#export-match-history", "click", exportMatchHistory);
  on("#export-audit", "click", exportAuditSummary);
  on("#export-compliance", "click", exportComplianceReport);
  on("#export-quality-report", "click", exportCandidateQualityReport);
  on("#export-pilot-report", "click", exportPilotReport);
  on("#export-delivery-pack", "click", exportPilotDeliveryPack);
  on("#export-state", "click", exportWorkspaceState);
  on("#import-state-trigger", "click", () => $("#import-state-file")?.click());
  on("#import-state-file", "change", importWorkspaceState);
  on("#clear-local-storage", "click", clearLocalSavedWorkspace);
  on("#reset-demo", "click", resetDemoData);
  on("#bulk-review-shortlist", "click", bulkReviewShortlist);
  on("#clear-shortlist", "click", clearShortlist);
  on("#resume-files", "change", importSelectedFiles);
  on("#api-mode", "change", (event) => {
    state.apiMode = event.target.checked;
    if (state.apiMode) {
      state.aiConfig.model = "sanitized-api";
      $("#model-select").value = state.aiConfig.model;
    } else if (state.aiConfig.model === "sanitized-api") {
      state.aiConfig.model = "ollama-qwen-local";
      $("#model-select").value = state.aiConfig.model;
    }
    saveState();
    recordAudit("ai_mode_changed", "workspace", { apiMode: state.apiMode });
    showToast(state.apiMode ? "マスキング API 拡張を有効にしました。機微情報は先にプレースホルダーへ置換されます。" : "ローカルモードに切り替えました。");
  });
}

function init() {
  loadSavedState();
  bindEvents();
  refreshWorkspaceViews();
  if (state.restoredFromStorage) {
    recordAudit("workspace_state_restored", "local_storage", {
      candidates: state.candidates.length,
      shortlistCount: state.shortlistIds.length,
      sourceSchemaVersion: WORKSPACE_SCHEMA_VERSION,
    });
    showToast("前回のローカルワークスペースを復元しました。");
  } else {
    renderAutoSaveStatus();
  }
}

init();
