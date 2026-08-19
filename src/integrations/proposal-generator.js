function compact(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function fallbackProposal({ caseItem, talent, match }) {
  return [
    `${caseItem.title} の件で、下記候補者をご提案いたします。`,
    "",
    `候補者: ${talent.name} / ${talent.role}`,
    `マッチングスコア: ${match.score}/100`,
    `稼働状況: ${talent.availability}`,
    `希望単価: ${talent.rate}`,
    `主なスキル: ${talent.skills.join("、")}`,
    "",
    `案件との対応: ${compact(match.reasons?.join("。")) || "案件要件と候補者スキルに一定の一致があります。"}`,
    `候補者補足: ${talent.note}`,
    "",
    `確認事項: ${match.confirmationPoints?.join(" / ") || "面談時に詳細条件をご確認ください。"}`,
    "",
    "ご興味がございましたら、匿名スキルシートの送付および面談日程の調整を進めます。",
  ].join("\n");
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

async function callDeepSeek(prompt, aiConfig = {}) {
  const config = mergeAiConfig(aiConfig);
  if (!config.apiKey) {
    throw new Error("DEEPSEEK_API_KEY is not configured");
  }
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
        temperature: 0.35,
        messages: [
          {
            role: "system",
            content:
              "You write concise Japanese HR/SES client proposal messages. Use only the provided facts. Do not invent experience, certifications, availability, price, client names, or guarantees. Mention confirmation points when information is uncertain.",
          },
          { role: "user", content: prompt },
        ],
      }),
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload.error?.message || payload.message || `HTTP ${response.status}`);
    }
    const content = payload.choices?.[0]?.message?.content;
    if (!content) throw new Error("AI response is empty");
    return content.trim();
  } finally {
    clearTimeout(timeout);
  }
}

function buildPrompt({ caseItem, talent, match }) {
  return [
    "以下の案件原文、候補者履歴書原文、構造化情報、マッチング理由だけを使って、顧客向けの日本語提案文を作成してください。",
    "",
    "要件:",
    "- 300〜500字程度",
    "- SES / IT人材提案の自然な文体",
    "- 案件要件と候補者経験の対応点を具体的に書く",
    "- 不明点は断定せず「確認予定」「要確認」と書く",
    "- 過度な営業表現や採用決定の断定は避ける",
    "",
    "案件構造化情報:",
    JSON.stringify({
      title: caseItem.title,
      source: caseItem.source,
      location: caseItem.location,
      budget: caseItem.budget,
      contractType: caseItem.contractType,
      skills: caseItem.skills,
      summary: caseItem.summary,
    }, null, 2),
    "",
    "案件原文:",
    caseItem.rawText || caseItem.summary || "",
    "",
    "候補者構造化情報:",
    JSON.stringify({
      name: talent.name,
      role: talent.role,
      availability: talent.availability,
      rate: talent.rate,
      skills: talent.skills,
      note: talent.note,
      resumeSource: talent.resumeSource,
      lastUpdatedAt: talent.lastUpdatedAt,
    }, null, 2),
    "",
    "候補者履歴書原文:",
    talent.resumeRawText || talent.note || "",
    "",
    "マッチング理由:",
    (match.reasons || []).join("\n"),
    "",
    "確認事項:",
    (match.confirmationPoints || []).join("\n"),
  ].join("\n");
}

async function generateProposal({ caseItem, talent, match, aiConfig = {} }) {
  const fallback = fallbackProposal({ caseItem, talent, match });
  try {
    const proposal = await callDeepSeek(buildPrompt({ caseItem, talent, match }), aiConfig);
    return {
      ok: true,
      source: "deepseek",
      message: "AI提案文を生成しました。",
      proposal,
    };
  } catch (error) {
    return {
      ok: false,
      source: "fallback",
      message: `AI未設定または生成失敗のためテンプレートで生成しました: ${error.message}`,
      proposal: fallback,
    };
  }
}

module.exports = {
  generateProposal,
  fallbackProposal,
};
