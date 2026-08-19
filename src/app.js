const APP_VERSION = "0.3.0";
const STORAGE_KEY = "secureTalentMatchDesktopState";
const DEFAULT_INTEGRATION_SETTINGS = {
  email: {
    host: "",
    port: 993,
    secure: true,
    user: "",
    pass: "",
    folder: "INBOX",
    limit: 20,
  },
  ai: {
    provider: "deepseek",
    apiKey: "",
    baseUrl: "https://api.deepseek.com",
    model: "deepseek-chat",
    timeoutMs: 30000,
  },
};

function cloneDefaultIntegrationSettings() {
  return JSON.parse(JSON.stringify(DEFAULT_INTEGRATION_SETTINGS));
}

const state = {
  view: "matching",
  selectedMatchId: "",
  integrationSettings: cloneDefaultIntegrationSettings(),
  filters: {
    caseStatus: "active",
    talentStatus: "active",
    matchType: "all",
    matchCandidate: "",
    matchKeyword: "",
    matchScore: "all",
  },
  cases: [
    {
      id: "case-001",
      title: "決済プラットフォーム Java バックエンド案件",
      source: "PC版 WeChat / SES案件速報",
      receivedAt: "09:12",
      expiresInHours: 7,
      urgency: 92,
      budget: "75,000円 / 日",
      location: "東京 / 週2出社",
      contractType: "業務委託",
      status: "new",
      archived: false,
      skills: ["Java", "Spring Boot", "Payment", "AWS"],
      summary: "決済基盤の追加開発。金融または決済システム経験、Spring Boot、AWS 運用経験を重視。",
    },
    {
      id: "case-002",
      title: "SaaS 管理画面 React 改修案件",
      source: "メール / recruiting@company.example",
      receivedAt: "10:24",
      expiresInHours: 18,
      urgency: 78,
      budget: "65,000円 / 日",
      location: "フルリモート",
      contractType: "準委任",
      status: "new",
      archived: false,
      skills: ["React", "TypeScript", "Dashboard", "API"],
      summary: "管理画面の UI 改修と API 連携。短期での立ち上がりと日本語での仕様確認が必要。",
    },
    {
      id: "case-003",
      title: "社内ナレッジ検索 AI Chatbot 案件",
      source: "PC版 WeChat / 日本向けIT案件共有",
      receivedAt: "11:05",
      expiresInHours: 30,
      urgency: 86,
      budget: "80,000円 / 日",
      location: "大阪 / リモート可",
      contractType: "業務委託",
      status: "new",
      archived: false,
      skills: ["Python", "LLM", "RAG", "Azure"],
      summary: "社内文書検索とチャットボット構築。RAG、ベクトルDB、Azure の実装経験を重視。",
    },
  ],
  talents: [
    {
      id: "talent-001",
      name: "佐藤 蓮",
      role: "Java Backend Engineer",
      availability: "稼働待ち / 来週面談可",
      status: "available",
      archived: false,
      proposalHistory: [],
      skills: ["Java", "Spring Boot", "AWS", "Payment"],
      rate: "70,000円 / 日",
      note: "決済システム 5 年。日本語での顧客定例と障害対応の経験あり。",
    },
    {
      id: "talent-002",
      name: "田中 美咲",
      role: "Frontend Engineer",
      availability: "稼働待ち / 即日提案可",
      status: "available",
      archived: false,
      proposalHistory: [],
      skills: ["React", "TypeScript", "Design System", "API"],
      rate: "62,000円 / 日",
      note: "管理画面、ダッシュボード、デザインシステムの実装経験が豊富。",
    },
    {
      id: "talent-003",
      name: "鈴木 翔",
      role: "AI Application Engineer",
      availability: "稼働待ち / 8月下旬開始可",
      status: "available",
      archived: false,
      proposalHistory: [],
      skills: ["Python", "LLM", "RAG", "Azure"],
      rate: "78,000円 / 日",
      note: "RAG、ベクトル検索、Azure OpenAI を使った社内検索の実装経験あり。",
    },
  ],
  matches: [],
};

const viewTitles = {
  matching: "マッチング優先リスト",
  "match-detail": "マッチング詳細",
  capture: "案件取り込み",
  cases: "案件一覧",
  candidates: "候補者一覧",
  settings: "設定",
};

function $(selector) {
  return document.querySelector(selector);
}

function $all(selector) {
  return [...document.querySelectorAll(selector)];
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function textIncludes(value, query) {
  const needle = String(query || "").trim().toLowerCase();
  if (!needle) return true;
  return String(value || "").toLowerCase().includes(needle);
}

function matchSearchText(caseItem, talent, match) {
  return [
    caseItem?.title,
    caseItem?.source,
    caseItem?.location,
    caseItem?.budget,
    caseItem?.summary,
    caseItem?.rawText,
    ...(caseItem?.skills || []),
    talent?.name,
    talent?.role,
    talent?.availability,
    talent?.rate,
    talent?.note,
    talent?.resumeRawText,
    ...(talent?.skills || []),
    ...(match?.reasons || []),
    ...(match?.confirmationPoints || []),
  ].filter(Boolean).join("\n");
}

function showToast(message) {
  const toast = $("#toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove("is-visible"), 2400);
}

function integrationAvailable() {
  return Boolean(window.secureTalentDesktop?.readEmailCases && window.secureTalentDesktop?.readWechatCases);
}

function aiCaseParserAvailable() {
  return Boolean(window.secureTalentDesktop?.parseCaseText && state.integrationSettings.ai.apiKey);
}

function setIntegrationStatus(message, logs = []) {
  const status = $("#integration-status span");
  const log = $("#integration-log");
  if (status) status.textContent = message;
  if (log) log.innerHTML = logs.map((item) => `<div>${escapeHtml(item)}</div>`).join("");
}

function saveState() {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
    cases: state.cases,
    talents: state.talents,
    matches: state.matches,
    integrationSettings: state.integrationSettings,
    filters: state.filters,
    selectedMatchId: state.selectedMatchId,
    savedAt: new Date().toISOString(),
  }));
}

function loadState() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null");
    if (!saved) return;
    if (Array.isArray(saved.cases)) state.cases = saved.cases.map(normalizeImportedCase);
    if (Array.isArray(saved.talents)) state.talents = saved.talents.map(normalizeTalent);
    if (Array.isArray(saved.matches)) state.matches = saved.matches;
    if (saved.integrationSettings && typeof saved.integrationSettings === "object") {
      state.integrationSettings = {
        email: { ...DEFAULT_INTEGRATION_SETTINGS.email, ...(saved.integrationSettings.email || {}) },
        ai: { ...DEFAULT_INTEGRATION_SETTINGS.ai, ...(saved.integrationSettings.ai || {}) },
      };
    }
    if (saved.filters && typeof saved.filters === "object") state.filters = { ...state.filters, ...saved.filters };
    state.selectedMatchId = saved.selectedMatchId || "";
  } catch (error) {
    console.warn("Unable to restore state", error);
  }
}

function normalizeImportedCase(importedCase) {
  return {
    id: importedCase.id || `case-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: importedCase.title || "新規取り込み案件",
    source: importedCase.source || "外部取り込み",
    receivedAt: importedCase.receivedAt || new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" }),
    expiresInHours: Number(importedCase.expiresInHours || 24),
    urgency: Number(importedCase.urgency || 72),
    budget: importedCase.budget || "要確認",
    location: importedCase.location || "要確認",
    contractType: importedCase.contractType || "要確認",
    status: importedCase.status || (Number(importedCase.expiresInHours || 24) <= 0 ? "expired" : "new"),
    archived: Boolean(importedCase.archived),
    skills: Array.isArray(importedCase.skills) && importedCase.skills.length ? importedCase.skills : ["要確認"],
    summary: importedCase.summary || "外部ソースから案件候補を生成しました。",
    rawText: importedCase.rawText || "",
  };
}

function normalizeTalent(talent) {
  return {
    id: talent.id || `talent-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: talent.name || "候補者",
    role: talent.role || "Engineer",
    availability: talent.availability || "要確認",
    status: talent.status || (/稼働待ち|即日|来週|面談可/.test(talent.availability || "") ? "available" : "paused"),
    archived: Boolean(talent.archived),
    proposalHistory: Array.isArray(talent.proposalHistory) ? talent.proposalHistory : [],
    skills: Array.isArray(talent.skills) && talent.skills.length ? talent.skills : ["要確認"],
    rate: talent.rate || "要確認",
    note: talent.note || "",
    resumeRawText: talent.resumeRawText || talent.note || "",
    resumeSource: talent.resumeSource || "候補者メモ",
    lastUpdatedAt: talent.lastUpdatedAt || "",
  };
}

function addImportedCases(cases, sourceLabel) {
  const normalized = cases.map(normalizeImportedCase);
  const existingKeys = new Set(state.cases.map((item) => `${item.title}|${item.source}|${item.summary}`));
  const fresh = normalized.filter((item) => {
    const key = `${item.title}|${item.source}|${item.summary}`;
    if (existingKeys.has(key)) return false;
    existingKeys.add(key);
    return true;
  });
  state.cases = [...fresh, ...state.cases];
  renderAll();
  showToast(`${sourceLabel}: ${fresh.length}件の案件を追加しました。`);
}

function looksLikeCaseText(text) {
  return /案件|募集|要員|スキル|単価|開始|勤務地|面談|急募|Java|React|Python|AWS|Azure/i.test(String(text || ""));
}

function parseCaseFromPastedText(text) {
  return String(text || "")
    .split(/\n{2,}|(?=案件[:：])|(?=募集[:：])|(?=急募)/)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 20 && looksLikeCaseText(chunk))
    .map((chunk) => normalizeImportedCase({
      title: chunk.split(/\r?\n/).find(Boolean)?.replace(/^案件[:：]\s*/, "").slice(0, 56) || "チャット履歴取り込み案件",
      source: "チャット履歴貼り付け",
      skills: ["Java", "React", "TypeScript", "Python", "AWS", "Azure", "API"].filter((skill) => chunk.toLowerCase().includes(skill.toLowerCase())),
      budget: chunk.match(/(\d{2,3},?\d{3})\s*円/)?.[0] || "要確認",
      location: ["東京", "大阪", "リモート", "在宅", "出社"].filter((word) => chunk.includes(word)).join(" / ") || "要確認",
      expiresInHours: /急募|本日|至急/.test(chunk) ? 8 : 48,
      urgency: /急募|本日|至急/.test(chunk) ? 90 : 74,
      summary: chunk.replace(/\s+/g, " ").slice(0, 180),
      rawText: chunk,
    }));
}

function sharedSkillScore(caseItem, talent) {
  const required = new Set(caseItem.skills.map((skill) => skill.toLowerCase()));
  const owned = talent.skills.map((skill) => skill.toLowerCase());
  const hits = owned.filter((skill) => required.has(skill)).length;
  const coverage = hits / Math.max(1, required.size);
  const urgencyBonus = caseItem.urgency >= 85 ? 4 : 0;
  const availabilityBonus = /即日|来週|稼働待ち|開始可/.test(talent.availability) ? 6 : 0;
  return Math.min(98, Math.round(58 + coverage * 34 + urgencyBonus + availabilityBonus));
}

function matchReasons(caseItem, talent) {
  const required = new Set(caseItem.skills.map((skill) => skill.toLowerCase()));
  const hits = talent.skills.filter((skill) => required.has(skill.toLowerCase()));
  const reasons = [];
  if (hits.length) reasons.push(`必須スキルに近い要素: ${hits.join(" / ")}`);
  if (/稼働待ち|即日|来週/.test(talent.availability)) reasons.push("稼働状況が提案しやすい状態です");
  if (caseItem.expiresInHours <= 24) reasons.push("案件期限が近いため早期提案を推奨します");
  return reasons;
}

function confirmationPoints(caseItem, talent) {
  const points = [];
  if (!talent.skills.some((skill) => /日本語|顧客|定例/i.test(`${skill} ${talent.note}`))) {
    points.push("顧客折衝レベルを事前確認");
  }
  if (caseItem.budget && talent.rate) points.push("単価条件の調整余地を確認");
  if (caseItem.location.includes("出社")) points.push("出社頻度と通勤可否を確認");
  return points.slice(0, 3);
}

function buildMatches() {
  const previous = new Map(state.matches.map((match) => [match.id, match]));
  const activeCases = state.cases.filter((caseItem) => !caseItem.archived && !["expired", "hold"].includes(caseItem.status));
  const activeTalents = state.talents.filter((talent) => !talent.archived && !["working", "paused"].includes(talent.status));
  state.matches = activeCases
    .flatMap((caseItem) =>
      activeTalents.map((talent) => {
        const score = sharedSkillScore(caseItem, talent);
        const id = `${caseItem.id}:${talent.id}`;
        return {
          id,
          caseId: caseItem.id,
          talentId: talent.id,
          score,
          reasons: matchReasons(caseItem, talent),
          confirmationPoints: confirmationPoints(caseItem, talent),
          confirmed: previous.get(id)?.confirmed || false,
          proposalGenerated: previous.get(id)?.proposalGenerated || false,
          proposalText: previous.get(id)?.proposalText || "",
          proposalSource: previous.get(id)?.proposalSource || "",
        };
      })
    )
    .filter((match) => match.score >= 72)
    .sort((a, b) => b.score - a.score);
  if (!state.selectedMatchId || !state.matches.some((match) => match.id === state.selectedMatchId)) {
    state.selectedMatchId = state.matches[0]?.id || "";
  }
}

function caseById(id) {
  return state.cases.find((item) => item.id === id);
}

function talentById(id) {
  return state.talents.find((item) => item.id === id);
}

function selectedMatch() {
  return state.matches.find((item) => item.id === state.selectedMatchId);
}

function caseStatusLabel(status) {
  return {
    new: "新規",
    matching: "マッチング中",
    proposed: "提案済み",
    hold: "保留",
    expired: "期限切れ",
  }[status] || "新規";
}

function talentStatusLabel(status) {
  return {
    available: "稼働待ち",
    proposing: "提案中",
    interview: "面談中",
    working: "稼働中",
    paused: "休止",
  }[status] || "稼働待ち";
}

function setView(view) {
  state.view = view;
  $all(".nav-button").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.view === view);
  });
  $all("[data-view-panel]").forEach((panel) => {
    panel.classList.toggle("is-active", panel.dataset.viewPanel === view);
  });
  const title = $("#view-title");
  if (title) title.textContent = viewTitles[view] || "マッチング優先リスト";
}

function renderMetrics() {
  const values = {
    "#metric-new-cases": state.cases.length,
    "#metric-hot-matches": state.matches.filter((match) => match.score >= 85).length,
    "#metric-proposals": state.matches.filter((match) => match.confirmed).length,
    "#metric-expiring": state.cases.filter((item) => item.expiresInHours <= 24).length,
  };
  Object.entries(values).forEach(([selector, value]) => {
    const element = $(selector);
    if (element) element.textContent = String(value);
  });
}

function renderCases(targetSelector = "#case-list", limit = Infinity) {
  const target = $(targetSelector);
  if (!target) return;
  const filteredCases = state.cases
    .slice()
    .filter((item) => {
      if (targetSelector !== "#case-list") return !item.archived;
      const filter = state.filters.caseStatus;
      if (filter === "all") return true;
      if (filter === "archived") return item.archived;
      if (filter === "active") return !item.archived && item.status !== "expired";
      return !item.archived && item.status === filter;
    })
    .sort((a, b) => a.expiresInHours - b.expiresInHours)
    .slice(0, limit);
  target.innerHTML = filteredCases
    .map((item) => `
      <article class="case-card ${item.expiresInHours <= 24 ? "is-expiring" : ""}">
        <div class="case-title">
          <strong>${escapeHtml(item.title)}</strong>
          <span class="pill">残り ${item.expiresInHours}h</span>
        </div>
        <div class="case-meta">${escapeHtml(item.source)} · ${escapeHtml(item.receivedAt)} · ${escapeHtml(item.location)} · ${escapeHtml(item.budget)} · ${escapeHtml(caseStatusLabel(item.status))}</div>
        <p>${escapeHtml(item.summary)}</p>
        <div class="tag-row">${item.skills.map((skill) => `<span class="tag">${escapeHtml(skill)}</span>`).join("")}</div>
        ${targetSelector === "#case-list" ? `
          <div class="match-actions">
            <button class="secondary-button" type="button" data-case-status="${escapeHtml(item.id)}" data-status="matching">マッチング中</button>
            <button class="secondary-button" type="button" data-case-status="${escapeHtml(item.id)}" data-status="hold">保留</button>
            <button class="secondary-button" type="button" data-archive-case="${escapeHtml(item.id)}">${item.archived ? "戻す" : "アーカイブ"}</button>
            <button class="secondary-button danger-button" type="button" data-delete-case="${escapeHtml(item.id)}">削除</button>
          </div>
        ` : ""}
      </article>
    `)
    .join("") || `<div class="case-card"><strong>表示対象の案件がありません</strong><p>フィルタを変更するか、新しい案件を取り込んでください。</p></div>`;
}

function renderMatches(targetSelector = "#match-list", limit = Infinity) {
  const target = $(targetSelector);
  if (!target) return;
  const matches = filteredMatches().slice(0, limit);
  renderMatchFilterSummary(matches.length, state.matches.length);
  target.innerHTML = matches.map((match) => {
    const caseItem = caseById(match.caseId);
    const talent = talentById(match.talentId);
    if (!caseItem || !talent) return "";
    return `
      <article class="match-card ${match.id === state.selectedMatchId ? "is-selected" : ""}" data-match-id="${escapeHtml(match.id)}">
        <div class="match-title">
          <div>
            <strong>${escapeHtml(caseItem.title)}</strong>
            <div class="match-meta">${escapeHtml(talent.name)} · ${escapeHtml(talent.role)} · ${escapeHtml(talent.availability)}</div>
          </div>
          <span class="score-badge">${match.score}</span>
        </div>
        <p>${escapeHtml(match.reasons[0] || talent.note)}</p>
        <div class="tag-row">
          ${caseItem.skills.map((skill) => `<span class="tag">${escapeHtml(skill)}</span>`).join("")}
        </div>
        <div class="match-actions">
          <button class="secondary-button" type="button" data-select-match="${escapeHtml(match.id)}">詳細</button>
          <button class="primary-button" type="button" data-confirm-match="${escapeHtml(match.id)}">${match.confirmed ? "提案候補" : "提案候補にする"}</button>
          <button class="secondary-button" type="button" data-proposal-match="${escapeHtml(match.id)}">提案文を生成</button>
        </div>
      </article>
    `;
  }).join("") || `<div class="case-card"><strong>該当するマッチングがありません</strong><p>取り込み条件を見直すか、候補者情報を追加してください。</p></div>`;
}

function filteredMatches() {
  return state.matches.filter((match) => {
    const caseItem = caseById(match.caseId);
    const talent = talentById(match.talentId);
    if (!caseItem || !talent) return false;
    const type = state.filters.matchType || "all";
    if (type === "hot" && match.score < 85) return false;
    if (type === "confirmed" && !match.confirmed) return false;
    const scoreFilter = state.filters.matchScore || "all";
    if (scoreFilter !== "all" && match.score < Number(scoreFilter)) return false;
    if (!textIncludes(talent.name, state.filters.matchCandidate)) return false;
    if (!textIncludes(matchSearchText(caseItem, talent, match), state.filters.matchKeyword)) return false;
    return true;
  });
}

function renderMatchFilterSummary(filteredCount, totalCount) {
  const target = $("#match-filter-summary");
  if (!target) return;
  const candidate = String(state.filters.matchCandidate || "").trim();
  const keyword = String(state.filters.matchKeyword || "").trim();
  const conditions = [];
  if (candidate) conditions.push(`候補者名: ${candidate}`);
  if (keyword) conditions.push(`キーワード: ${keyword}`);
  if (state.filters.matchScore && state.filters.matchScore !== "all") conditions.push(`${state.filters.matchScore}点以上`);
  if (state.filters.matchType === "hot") conditions.push("85点以上");
  if (state.filters.matchType === "confirmed") conditions.push("提案候補");
  target.textContent = `${filteredCount}/${totalCount} 件を表示${conditions.length ? ` / ${conditions.join(" / ")}` : ""}`;
}

function renderTalents() {
  const target = $("#talent-list");
  if (!target) return;
  const talents = state.talents.filter((talent) => {
    const filter = state.filters.talentStatus;
    if (filter === "all") return true;
    if (filter === "archived") return talent.archived;
    if (filter === "active") return !talent.archived && talent.status !== "working" && talent.status !== "paused";
    return !talent.archived && talent.status === filter;
  });
  target.innerHTML = talents.map((talent) => `
    <article class="talent-card">
      <div>
        <strong>${escapeHtml(talent.name)}</strong>
        <span>${escapeHtml(talent.role)} · ${escapeHtml(talentStatusLabel(talent.status))}</span>
      </div>
      <p>${escapeHtml(talent.note)}</p>
      <div class="tag-row">${talent.skills.map((skill) => `<span class="tag">${escapeHtml(skill)}</span>`).join("")}</div>
      <span>${escapeHtml(talent.availability)} · ${escapeHtml(talent.rate)} · 提案履歴 ${talent.proposalHistory.length}件</span>
      <div class="match-actions">
        <button class="secondary-button" type="button" data-talent-status="${escapeHtml(talent.id)}" data-status="available">稼働待ち</button>
        <button class="secondary-button" type="button" data-talent-status="${escapeHtml(talent.id)}" data-status="proposing">提案中</button>
        <button class="secondary-button" type="button" data-talent-status="${escapeHtml(talent.id)}" data-status="interview">面談中</button>
        <button class="secondary-button" type="button" data-archive-talent="${escapeHtml(talent.id)}">${talent.archived ? "戻す" : "アーカイブ"}</button>
      </div>
    </article>
  `).join("") || `<div class="case-card"><strong>表示対象の候補者がいません</strong><p>フィルタを変更するか、候補者を追加してください。</p></div>`;
}

function renderSelectedSummary() {
  const target = $("#selected-match-summary");
  if (!target) return;
  const match = selectedMatch();
  if (!match) {
    target.innerHTML = `<div class="case-card"><strong>マッチングを選択してください</strong></div>`;
    return;
  }
  const caseItem = caseById(match.caseId);
  const talent = talentById(match.talentId);
  target.innerHTML = `
    <div class="selected-summary-card">
      <strong>${escapeHtml(caseItem.title)}</strong>
      <span>${escapeHtml(talent.name)} / ${escapeHtml(talent.role)}</span>
      <div class="tag-row">${match.confirmationPoints.map((point) => `<span class="tag">${escapeHtml(point)}</span>`).join("")}</div>
    </div>
  `;
}

function renderDetailPage() {
  const summary = $("#detail-match-summary");
  const caseRaw = $("#detail-case-raw-text");
  const resumeRaw = $("#detail-resume-raw-text");
  const caseSource = $("#detail-case-source-label");
  const resumeSource = $("#detail-resume-source-label");
  if (!summary || !caseRaw || !resumeRaw) return;
  const match = selectedMatch();
  if (!match) {
    summary.innerHTML = `<div class="case-card"><strong>マッチングを選択してください。</strong></div>`;
    caseRaw.textContent = "";
    resumeRaw.textContent = "";
    if (caseSource) caseSource.textContent = "";
    if (resumeSource) resumeSource.textContent = "";
    return;
  }
  const caseItem = caseById(match.caseId);
  const talent = talentById(match.talentId);
  summary.innerHTML = `
    <div class="selected-summary-card">
      <strong>${escapeHtml(caseItem?.title || "")}</strong>
      <span>${escapeHtml(talent?.name || "")} / ${escapeHtml(talent?.role || "")} / ${match.score}点</span>
      <div class="tag-row">${(match.confirmationPoints || []).map((point) => `<span class="tag">${escapeHtml(point)}</span>`).join("")}</div>
    </div>
  `;
  caseRaw.textContent = sourceText(caseItem?.rawText || caseItem?.summary);
  resumeRaw.textContent = sourceText(talent?.resumeRawText || talent?.note, "履歴書原文が未登録です。候補者メモを確認してください。");
  if (caseSource) caseSource.textContent = caseItem?.source || "";
  if (resumeSource) resumeSource.textContent = talent?.resumeSource || "候補者メモ";
}

function renderProposal() {
  const output = $("#proposal-output");
  if (!output) return;
  const match = selectedMatch();
  if (!match) {
    output.value = "マッチングを選択してください。";
    return;
  }
  const caseItem = caseById(match.caseId);
  const talent = talentById(match.talentId);
  output.value = [
    `${caseItem.title} の件で、下記候補者をご提案いたします。`,
    "",
    `候補者: ${talent.name} / ${talent.role}`,
    `マッチングスコア: ${match.score}/100`,
    `稼働状況: ${talent.availability}`,
    `希望単価: ${talent.rate}`,
    `主なスキル: ${talent.skills.join("、")}`,
    "",
    `推薦理由: ${match.reasons.join("。")}。${talent.note}`,
    "",
    `確認事項: ${match.confirmationPoints.join(" / ") || "面談時に詳細条件をご確認ください。"}`,
    "",
    "ご興味がございましたら、匿名スキルシートの送付および面談日程の調整を進めます。",
  ].join("\n");
}

function renderRuntime() {
  const status = $("#runtime-status");
  if (!status) return;
  const isElectron = Boolean(window.secureTalentDesktop?.isElectron);
  status.textContent = `${isElectron ? "Electron デスクトップ版" : "ブラウザプレビュー"} · Version ${APP_VERSION} · 案件 ${state.cases.length} 件 / 候補者 ${state.talents.length} 名`;
}

function renderFilterControls() {
  const caseFilter = $("#case-status-filter");
  const talentFilter = $("#talent-status-filter");
  const matchFilter = $("#match-filter");
  const matchCandidate = $("#match-candidate-search");
  const matchKeyword = $("#match-keyword-search");
  const matchScore = $("#match-score-filter");
  if (caseFilter) caseFilter.value = state.filters.caseStatus;
  if (talentFilter) talentFilter.value = state.filters.talentStatus;
  if (matchFilter) matchFilter.value = state.filters.matchType || "all";
  if (matchCandidate) matchCandidate.value = state.filters.matchCandidate || "";
  if (matchKeyword) matchKeyword.value = state.filters.matchKeyword || "";
  if (matchScore) matchScore.value = state.filters.matchScore || "all";
}

function renderAll() {
  buildMatches();
  renderMetrics();
  renderFilterControls();
  renderCases("#capture-list", 4);
  renderCases("#case-list");
  renderMatches("#match-list");
  renderTalents();
  renderSelectedSummary();
  renderProposal();
  renderDetailPage();
  renderRuntime();
  renderSettingsStatus();
  saveState();
}

function addCase() {
  state.cases.unshift({
    id: `case-${Date.now()}`,
    title: "クラウド基盤 Java / AWS 増員案件",
    source: "PC版 WeChat / 自動読み取りサンプル",
    receivedAt: new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" }),
    expiresInHours: 12,
    urgency: 88,
    budget: "72,000円 / 日",
    location: "東京 / リモート併用",
    contractType: "準委任",
    status: "new",
    archived: false,
    skills: ["Java", "Kubernetes", "AWS", "API"],
    summary: "許可済みのチャットウィンドウから案件らしい投稿を検出し、案件カードとして生成しました。",
  });
  renderAll();
  showToast("サンプル案件を取り込みました。");
}

function addTalent() {
  state.talents.unshift({
    id: `talent-${Date.now()}`,
    name: "新規候補者",
    role: "Cloud Backend Engineer",
    availability: "稼働待ち / 今週面談可",
    status: "available",
    archived: false,
    proposalHistory: [],
    skills: ["Java", "AWS", "API", "Kubernetes"],
    rate: "68,000円 / 日",
    note: "クラウド基盤と API 開発の経験があり、急募案件の初回提案に向いています。",
  });
  renderAll();
  showToast("候補者を追加しました。");
}

function setResumeImportStatus(message) {
  const status = $("#resume-import-status span");
  if (status) status.textContent = message;
}

function inferResumeSkills(text) {
  const skills = ["Java", "Spring Boot", "React", "TypeScript", "Python", "LLM", "RAG", "Azure", "AWS", "Kubernetes", "PHP", "Laravel", "Go", "Node.js", "PostgreSQL", "MySQL", "API"];
  return skills.filter((skill) => String(text || "").toLowerCase().includes(skill.toLowerCase())).slice(0, 10);
}

function inferResumeName(fileName, text) {
  const nameLine = String(text || "").split(/\r?\n/).find((line) => /氏名|名前|Name/i.test(line));
  const extracted = nameLine?.split(/[:：]/).slice(1).join(":").trim();
  return extracted || fileName.replace(/\.[^.]+$/, "").replace(/[_-]/g, " ").slice(0, 32);
}

function inferResumeRate(text) {
  const match = String(text || "").match(/(?:単価|希望単価|rate)?\s*[:：]?\s*(\d{2,3},?\d{3})\s*円?/i);
  return match ? `${match[1].includes(",") ? match[1] : Number(match[1]).toLocaleString("ja-JP")}円 / 日` : "要確認";
}

function candidateFromResumeFile(fileName, text) {
  const skills = inferResumeSkills(text);
  const role = skills.includes("React") || skills.includes("TypeScript")
    ? "Frontend Engineer"
    : skills.includes("Python") || skills.includes("LLM")
      ? "AI Application Engineer"
      : "Backend Engineer";
  return normalizeTalent({
    id: `talent-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: inferResumeName(fileName, text),
    role,
    availability: /即日|稼働待ち|待機|来週|面談可/.test(text) ? "稼働待ち / 要確認" : "要確認",
    status: "available",
    archived: false,
    proposalHistory: [],
    skills: skills.length ? skills : ["要確認"],
    rate: inferResumeRate(text),
    note: String(text || "").replace(/\s+/g, " ").slice(0, 180),
    resumeRawText: text,
    resumeSource: fileName,
    lastUpdatedAt: new Date().toISOString(),
  });
}

async function importResumeFiles(event) {
  const files = [...event.target.files];
  if (!files.length) return;
  const imported = [];
  const failed = [];
  for (const file of files) {
    try {
      let text = "";
      if (window.secureTalentDesktop?.parseResumeFile) {
        const buffer = await file.arrayBuffer();
        const parsed = await window.secureTalentDesktop.parseResumeFile({
          fileName: file.name,
          buffer,
        });
        if (!parsed.ok) throw new Error(parsed.message || "unsupported file");
        text = parsed.text || "";
      } else {
        if (!/\.(txt|json|csv|md)$/i.test(file.name)) throw new Error("Electron版では docx / xlsx も取り込めます。");
        text = await file.text();
      }
      if (!text.trim()) throw new Error("empty file");
      if (/\.json$/i.test(file.name)) {
        const parsed = JSON.parse(text);
        const records = Array.isArray(parsed) ? parsed : [parsed];
        records.forEach((record) => {
          imported.push(normalizeTalent({
            ...record,
            resumeRawText: record.resumeRawText || JSON.stringify(record, null, 2),
            resumeSource: file.name,
            lastUpdatedAt: new Date().toISOString(),
          }));
        });
      } else if (/\.csv$/i.test(file.name)) {
        text.split(/\r?\n/).slice(1).filter(Boolean).forEach((line, index) => {
          imported.push(candidateFromResumeFile(`${file.name} row ${index + 1}`, line));
        });
      } else {
        imported.push(candidateFromResumeFile(file.name, text));
      }
    } catch {
      failed.push(file.name);
    }
  }
  state.talents = [...imported, ...state.talents];
  renderAll();
  setResumeImportStatus(`${imported.length}名を取り込みました。${failed.length ? `失敗: ${failed.join(", ")}` : ""}`);
  showToast(`${imported.length}名の候補者を取り込みました。`);
  event.target.value = "";
}

function captureKeywords() {
  return ($("#keywords")?.value || "")
    .split(/[,、\s]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function numberFromInput(selector, fallback) {
  const value = Number($(selector)?.value);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function collectIntegrationSettings() {
  return {
    email: {
      host: ($("#setting-email-host")?.value || "").trim(),
      port: numberFromInput("#setting-email-port", DEFAULT_INTEGRATION_SETTINGS.email.port),
      secure: Boolean($("#setting-email-secure")?.checked),
      user: ($("#setting-email-user")?.value || "").trim(),
      pass: $("#setting-email-password")?.value || "",
      folder: ($("#setting-email-folder")?.value || "").trim() || DEFAULT_INTEGRATION_SETTINGS.email.folder,
      limit: numberFromInput("#setting-email-limit", DEFAULT_INTEGRATION_SETTINGS.email.limit),
    },
    ai: {
      provider: $("#setting-ai-provider")?.value || DEFAULT_INTEGRATION_SETTINGS.ai.provider,
      apiKey: $("#setting-ai-api-key")?.value || "",
      baseUrl: ($("#setting-ai-base-url")?.value || "").trim() || DEFAULT_INTEGRATION_SETTINGS.ai.baseUrl,
      model: ($("#setting-ai-model")?.value || "").trim() || DEFAULT_INTEGRATION_SETTINGS.ai.model,
      timeoutMs: numberFromInput("#setting-ai-timeout", DEFAULT_INTEGRATION_SETTINGS.ai.timeoutMs),
    },
  };
}

function applyIntegrationSettingsToForm() {
  const { email, ai } = state.integrationSettings;
  if ($("#setting-email-host")) $("#setting-email-host").value = email.host || "";
  if ($("#setting-email-port")) $("#setting-email-port").value = String(email.port || DEFAULT_INTEGRATION_SETTINGS.email.port);
  if ($("#setting-email-secure")) $("#setting-email-secure").checked = email.secure !== false;
  if ($("#setting-email-user")) $("#setting-email-user").value = email.user || "";
  if ($("#setting-email-password")) $("#setting-email-password").value = email.pass || "";
  if ($("#setting-email-folder")) $("#setting-email-folder").value = email.folder || DEFAULT_INTEGRATION_SETTINGS.email.folder;
  if ($("#setting-email-limit")) $("#setting-email-limit").value = String(email.limit || DEFAULT_INTEGRATION_SETTINGS.email.limit);
  if ($("#setting-ai-provider")) $("#setting-ai-provider").value = ai.provider || DEFAULT_INTEGRATION_SETTINGS.ai.provider;
  if ($("#setting-ai-api-key")) $("#setting-ai-api-key").value = ai.apiKey || "";
  if ($("#setting-ai-base-url")) $("#setting-ai-base-url").value = ai.baseUrl || DEFAULT_INTEGRATION_SETTINGS.ai.baseUrl;
  if ($("#setting-ai-model")) $("#setting-ai-model").value = ai.model || DEFAULT_INTEGRATION_SETTINGS.ai.model;
  if ($("#setting-ai-timeout")) $("#setting-ai-timeout").value = String(ai.timeoutMs || DEFAULT_INTEGRATION_SETTINGS.ai.timeoutMs);
}

function renderSettingsStatus() {
  const status = $("#settings-status span");
  if (!status) return;
  const emailReady = Boolean(state.integrationSettings.email.host && state.integrationSettings.email.user && state.integrationSettings.email.pass);
  const aiReady = Boolean(state.integrationSettings.ai.apiKey);
  status.textContent = `邮箱: ${emailReady ? "已配置" : "未配置"} / AI: ${aiReady ? "已配置" : "未配置"}`;
}

function saveIntegrationSettingsFromForm() {
  state.integrationSettings = collectIntegrationSettings();
  saveState();
  renderSettingsStatus();
  showToast("接入设置已保存。");
}

function clearIntegrationSettings() {
  state.integrationSettings = cloneDefaultIntegrationSettings();
  applyIntegrationSettingsToForm();
  saveState();
  renderSettingsStatus();
  showToast("接入设置已清空。");
}

async function readEmailCasesFromIntegration() {
  if (!integrationAvailable()) {
    setIntegrationStatus("Electronデスクトップ版でのみ利用できます。");
    showToast("メール読み取りはElectron版で実行してください。");
    return;
  }
  setIntegrationStatus("メールを読み取り中...");
  const folderLines = ($("#mailbox")?.value || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const result = await window.secureTalentDesktop.readEmailCases({
    ...state.integrationSettings.email,
    folder: folderLines[0] || undefined,
    keywords: captureKeywords(),
    aiConfig: state.integrationSettings.ai,
  });
  setIntegrationStatus(result.message || "メール読み取りが完了しました。", result.logs || []);
  if (result.cases?.length) addImportedCases(result.cases, "メール");
}

async function readWechatCasesFromIntegration() {
  if (!integrationAvailable()) {
    setIntegrationStatus("Electronデスクトップ版でのみ利用できます。");
    showToast("WeChat読み取りはElectron版で実行してください。");
    return;
  }
  setIntegrationStatus("WeChatの可読性を確認中...");
  const chatNames = ($("#wechat-chat-names")?.value || "")
    .split(/\r?\n|,/)
    .map((line) => line.trim())
    .filter(Boolean);
  const result = await window.secureTalentDesktop.readWechatCases({
    chatNames,
    keywords: captureKeywords(),
    aiConfig: state.integrationSettings.ai,
  });
  setIntegrationStatus(result.message || "WeChat可読性確認が完了しました。", result.logs || []);
  if (result.cases?.length) addImportedCases(result.cases, "WeChat");
}

async function parseChatHistoryInput() {
  const input = $("#chat-history-input");
  const text = input?.value || "";
  if (aiCaseParserAvailable()) {
    setIntegrationStatus("貼り付け内容をAIで解析中...");
    const result = await window.secureTalentDesktop.parseCaseText({
      text,
      source: "チャット履歴貼り付け",
      aiConfig: state.integrationSettings.ai,
    });
    setIntegrationStatus(result.message || "AI解析が完了しました。", result.logs || []);
    if (result.cases?.length) {
      addImportedCases(result.cases, "チャット履歴AI解析");
      if (input) input.value = "";
      return;
    }
  }
  const cases = parseCaseFromPastedText(text);
  if (!cases.length) {
    setIntegrationStatus("貼り付け内容から案件候補を検出できませんでした。");
    showToast("案件らしいテキストが見つかりません。");
    return;
  }
  addImportedCases(cases, "チャット履歴");
  setIntegrationStatus(`${cases.length}件の案件候補を貼り付け内容から生成しました。`);
  if (input) input.value = "";
}

function updateCaseStatus(id, status) {
  const caseItem = state.cases.find((item) => item.id === id);
  if (!caseItem) return;
  caseItem.status = status;
  renderAll();
  showToast(`案件を${caseStatusLabel(status)}に更新しました。`);
}

function toggleCaseArchive(id) {
  const caseItem = state.cases.find((item) => item.id === id);
  if (!caseItem) return;
  caseItem.archived = !caseItem.archived;
  renderAll();
  showToast(caseItem.archived ? "案件をアーカイブしました。" : "案件を戻しました。");
}

function deleteCase(id) {
  const caseItem = state.cases.find((item) => item.id === id);
  if (!caseItem) return;
  const confirmed = window.confirm(`案件「${caseItem.title}」を削除しますか？この操作は元に戻せません。`);
  if (!confirmed) return;
  state.cases = state.cases.filter((item) => item.id !== id);
  state.matches = state.matches.filter((match) => match.caseId !== id);
  state.talents.forEach((talent) => {
    talent.proposalHistory = (talent.proposalHistory || []).filter((history) => history.caseId !== id);
  });
  renderAll();
  showToast("案件を削除しました。");
}

function updateTalentStatus(id, status) {
  const talent = state.talents.find((item) => item.id === id);
  if (!talent) return;
  talent.status = status;
  renderAll();
  showToast(`候補者を${talentStatusLabel(status)}に更新しました。`);
}

function toggleTalentArchive(id) {
  const talent = state.talents.find((item) => item.id === id);
  if (!talent) return;
  talent.archived = !talent.archived;
  renderAll();
  showToast(talent.archived ? "候補者をアーカイブしました。" : "候補者を戻しました。");
}

function confirmMatch(id) {
  const match = state.matches.find((item) => item.id === id);
  if (!match) return;
  match.confirmed = true;
  state.selectedMatchId = id;
  const caseItem = caseById(match.caseId);
  const talent = talentById(match.talentId);
  if (caseItem) caseItem.status = "proposed";
  if (talent) {
    talent.status = "proposing";
    talent.proposalHistory = talent.proposalHistory || [];
    if (!talent.proposalHistory.some((item) => item.caseId === match.caseId)) {
      talent.proposalHistory.unshift({
        caseId: match.caseId,
        caseTitle: caseItem?.title || "",
        proposedAt: new Date().toISOString(),
      });
    }
  }
  renderAll();
  showToast("提案候補に追加しました。");
}

function selectMatch(id) {
  state.selectedMatchId = id;
  renderAll();
}

function openMatchDetail(id) {
  state.selectedMatchId = id;
  renderAll();
  setView("match-detail");
}

function markProposalGenerated(id = state.selectedMatchId) {
  const match = state.matches.find((item) => item.id === id);
  if (match) {
    match.proposalGenerated = true;
    state.selectedMatchId = id;
  }
  renderAll();
  showToast("提案文を生成しました。");
}

async function copyProposal() {
  const value = $("#proposal-output")?.value || "";
  if (!value.trim()) return;
  try {
    await navigator.clipboard.writeText(value);
    showToast("提案文をコピーしました。");
  } catch {
    showToast("この環境では自動コピーできません。");
  }
}

function resetDemo() {
  window.localStorage.removeItem(STORAGE_KEY);
  window.location.reload();
}

function sourceText(value, fallback = "原文が登録されていません。") {
  const text = String(value || "").trim();
  return text || fallback;
}

function localProposalText(caseItem, talent, match) {
  return [
    `${caseItem.title} の件で、下記候補者をご提案いたします。`,
    "",
    `候補者: ${talent.name} / ${talent.role}`,
    `マッチングスコア: ${match.score}/100`,
    `稼働状況: ${talent.availability}`,
    `希望単価: ${talent.rate}`,
    `主なスキル: ${talent.skills.join("、")}`,
    "",
    `案件との対応: ${match.reasons.join("。") || "案件要件と候補者スキルに一致があります。"}`,
    `候補者補足: ${talent.note}`,
    "",
    `確認事項: ${match.confirmationPoints.join(" / ") || "面談時に詳細条件をご確認ください。"}`,
    "",
    "ご興味がございましたら、匿名スキルシートの送付および面談日程の調整を進めます。",
  ].join("\n");
}

function renderConfirmationSources(match = selectedMatch()) {
  const caseRaw = $("#case-raw-text");
  const resumeRaw = $("#resume-raw-text");
  const caseSource = $("#case-source-label");
  const resumeSource = $("#resume-source-label");
  const aiStatus = $("#ai-generation-status");
  if (!caseRaw || !resumeRaw) return;
  if (!match) {
    caseRaw.textContent = "左のマッチングカードを選択してください。";
    resumeRaw.textContent = "左のマッチングカードを選択してください。";
    if (caseSource) caseSource.textContent = "";
    if (resumeSource) resumeSource.textContent = "";
    if (aiStatus) aiStatus.textContent = "未生成";
    return;
  }
  const caseItem = caseById(match.caseId);
  const talent = talentById(match.talentId);
  caseRaw.textContent = sourceText(caseItem?.rawText || caseItem?.summary);
  resumeRaw.textContent = sourceText(talent?.resumeRawText || talent?.note, "履歴書原文が未登録です。候補者メモを確認してください。");
  if (caseSource) caseSource.textContent = caseItem?.source || "";
  if (resumeSource) resumeSource.textContent = talent?.resumeSource || "候補者メモ";
  if (aiStatus) aiStatus.textContent = match.proposalSource === "deepseek" ? "AI生成済み" : match.proposalText ? "テンプレート生成" : "未生成";
}

function renderProposal() {
  const output = $("#proposal-output");
  if (!output) return;
  const match = selectedMatch();
  renderConfirmationSources(match);
  if (!match) {
    output.value = "左のマッチングカードを選択してください。";
    return;
  }
  const caseItem = caseById(match.caseId);
  const talent = talentById(match.talentId);
  output.value = match.proposalText || localProposalText(caseItem, talent, match);
}

async function generateProposal(id = state.selectedMatchId) {
  const match = state.matches.find((item) => item.id === id);
  if (!match) return;
  state.selectedMatchId = id;
  const caseItem = caseById(match.caseId);
  const talent = talentById(match.talentId);
  const button = $("#generate-proposal");
  const detailButton = $("#generate-proposal-detail");
  if (button) {
    button.disabled = true;
    button.textContent = "AI生成中...";
  }
  try {
    if (window.secureTalentDesktop?.generateProposal) {
      const result = await window.secureTalentDesktop.generateProposal({
        caseItem,
        talent,
        match,
        aiConfig: state.integrationSettings.ai,
      });
      match.proposalText = result.proposal || localProposalText(caseItem, talent, match);
      match.proposalSource = result.source || "fallback";
      showToast(result.message || "提案文を生成しました。");
    } else {
      match.proposalText = localProposalText(caseItem, talent, match);
      match.proposalSource = "fallback";
      showToast("Electron版でAI生成できます。現在はテンプレートで生成しました。");
    }
    match.proposalGenerated = true;
    renderAll();
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = "AIで提案文を生成";
    }
    if (detailButton) {
      detailButton.disabled = false;
      detailButton.textContent = "AIで提案文を生成";
    }
  }
}

function bindEvents() {
  $all(".nav-button").forEach((button) => {
    button.addEventListener("click", () => setView(button.dataset.view));
  });
  $("#simulate-sync")?.addEventListener("click", addCase);
  $("#save-sources")?.addEventListener("click", () => showToast("取り込み設定を保存しました。"));
  $("#read-email")?.addEventListener("click", readEmailCasesFromIntegration);
  $("#read-wechat")?.addEventListener("click", readWechatCasesFromIntegration);
  $("#parse-chat-history")?.addEventListener("click", parseChatHistoryInput);
  $("#save-integration-settings")?.addEventListener("click", saveIntegrationSettingsFromForm);
  $("#clear-integration-settings")?.addEventListener("click", clearIntegrationSettings);
  $("#resume-files")?.addEventListener("change", importResumeFiles);
  $("#case-status-filter")?.addEventListener("change", (event) => {
    state.filters.caseStatus = event.target.value;
    renderCases("#case-list");
    saveState();
  });
  $("#talent-status-filter")?.addEventListener("change", (event) => {
    state.filters.talentStatus = event.target.value;
    renderTalents();
    saveState();
  });
  $("#run-match")?.addEventListener("click", () => {
    renderAll();
    showToast("最新情報で再マッチングしました。");
  });
  $("#match-filter")?.addEventListener("change", (event) => {
    state.filters.matchType = event.target.value;
    renderMatches("#match-list");
    saveState();
  });
  $("#match-score-filter")?.addEventListener("change", (event) => {
    state.filters.matchScore = event.target.value;
    renderMatches("#match-list");
    saveState();
  });
  $("#match-candidate-search")?.addEventListener("input", (event) => {
    state.filters.matchCandidate = event.target.value;
    renderMatches("#match-list");
    saveState();
  });
  $("#match-keyword-search")?.addEventListener("input", (event) => {
    state.filters.matchKeyword = event.target.value;
    renderMatches("#match-list");
    saveState();
  });
  $("#clear-match-filters")?.addEventListener("click", () => {
    state.filters.matchType = "all";
    state.filters.matchCandidate = "";
    state.filters.matchKeyword = "";
    state.filters.matchScore = "all";
    renderFilterControls();
    renderMatches("#match-list");
    saveState();
  });
  $("#generate-proposal")?.addEventListener("click", () => generateProposal());
  $("#generate-proposal-detail")?.addEventListener("click", () => generateProposal());
  $("#back-to-matching")?.addEventListener("click", () => setView("matching"));
  $("#copy-proposal")?.addEventListener("click", copyProposal);
  $("#reset-demo")?.addEventListener("click", resetDemo);
  document.addEventListener("click", (event) => {
    const selectId = event.target.closest("[data-select-match]")?.dataset.selectMatch;
    const confirmId = event.target.closest("[data-confirm-match]")?.dataset.confirmMatch;
    const proposalId = event.target.closest("[data-proposal-match]")?.dataset.proposalMatch;
    const caseStatusButton = event.target.closest("[data-case-status]");
    const archiveCaseId = event.target.closest("[data-archive-case]")?.dataset.archiveCase;
    const deleteCaseId = event.target.closest("[data-delete-case]")?.dataset.deleteCase;
    const talentStatusButton = event.target.closest("[data-talent-status]");
    const archiveTalentId = event.target.closest("[data-archive-talent]")?.dataset.archiveTalent;
    const cardId = event.target.closest(".match-card")?.dataset.matchId;
    if (caseStatusButton) updateCaseStatus(caseStatusButton.dataset.caseStatus, caseStatusButton.dataset.status);
    else if (archiveCaseId) toggleCaseArchive(archiveCaseId);
    else if (deleteCaseId) deleteCase(deleteCaseId);
    else if (talentStatusButton) updateTalentStatus(talentStatusButton.dataset.talentStatus, talentStatusButton.dataset.status);
    else if (archiveTalentId) toggleTalentArchive(archiveTalentId);
    else if (selectId) openMatchDetail(selectId);
    else if (confirmId) confirmMatch(confirmId);
    else if (proposalId) generateProposal(proposalId);
    else if (cardId) selectMatch(cardId);
  });
}

function init() {
  loadState();
  applyIntegrationSettingsToForm();
  bindEvents();
  renderAll();
}

init();
