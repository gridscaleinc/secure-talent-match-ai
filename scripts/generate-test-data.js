const fs = require("fs");
const path = require("path");
const JSZip = require("jszip");

const root = path.resolve(__dirname, "..");
const outRoot = path.join(root, "docs", "test data");

const projects = [
  {
    id: "public-laravel-omori",
    title: "公共サービスシステム構築",
    industry: "公共 / 官公庁",
    location: "大森",
    period: "2026年8月から10月",
    contract: "SES / 準委任",
    skills: ["Laravel", "Filament", "PHP 8", "PostgreSQL", "外部API連携", "日本語流暢"],
    plus: ["AWS ECS 運用"],
  },
  {
    id: "fintech-java-payment",
    title: "決済プラットフォーム刷新",
    industry: "金融 / 決済",
    location: "日本橋",
    period: "2026年9月開始",
    contract: "業務委託",
    skills: ["Java", "Spring Boot", "REST API", "MySQL", "決済業務", "日本語ビジネス"],
    plus: ["AWS", "PCI DSS 知識"],
  },
  {
    id: "healthcare-react-node",
    title: "医療予約 SaaS 機能拡張",
    industry: "医療 / ヘルスケア",
    location: "品川",
    period: "2026年8月中旬開始",
    contract: "準委任",
    skills: ["React", "Node.js", "TypeScript", "PostgreSQL", "外部API連携"],
    plus: ["医療ドメイン経験"],
  },
  {
    id: "ec-python-data",
    title: "EC 需要予測データ基盤",
    industry: "EC / 流通",
    location: "豊洲",
    period: "2026年10月開始",
    contract: "業務委託",
    skills: ["Python", "SQL", "BigQuery", "ETL", "データ可視化"],
    plus: ["Vertex AI", "小売データ分析"],
  },
  {
    id: "saas-sre-aws",
    title: "SaaS 基盤 SRE 支援",
    industry: "業務システム / SaaS",
    location: "渋谷",
    period: "即日から長期",
    contract: "業務委託",
    skills: ["AWS", "ECS", "Terraform", "Datadog", "障害対応", "日本語ビジネス"],
    plus: ["SOC2 運用"],
  },
  {
    id: "mobile-flutter",
    title: "店舗スタッフ向けモバイルアプリ開発",
    industry: "小売 / 店舗運営",
    location: "新宿",
    period: "2026年9月から12月",
    contract: "派遣",
    skills: ["Flutter", "Dart", "Firebase", "REST API", "アジャイル開発"],
    plus: ["店舗業務理解"],
  },
  {
    id: "salesforce-crm",
    title: "CRM 統合 Salesforce 改修",
    industry: "営業支援 / CRM",
    location: "東京駅",
    period: "2026年8月開始",
    contract: "準委任",
    skills: ["Salesforce", "Apex", "Visualforce", "外部API連携", "要件定義"],
    plus: ["Sales Cloud 認定"],
  },
  {
    id: "security-zero-trust",
    title: "社内ゼロトラスト移行支援",
    industry: "セキュリティ",
    location: "六本木",
    period: "2026年10月から",
    contract: "業務委託",
    skills: ["認証基盤", "IdP", "SAML", "Azure AD", "ネットワーク設計"],
    plus: ["CISSP", "監査対応"],
  },
  {
    id: "legacy-modernization",
    title: "基幹システムモダナイズ",
    industry: "製造 / 基幹",
    location: "横浜",
    period: "2026年9月開始",
    contract: "SES / 準委任",
    skills: ["Java", "Struts", "Spring Boot", "Oracle", "移行設計"],
    plus: ["製造業務知識"],
  },
  {
    id: "ai-chatbot",
    title: "社内ナレッジ AI チャット導入",
    industry: "社内 DX",
    location: "大手町",
    period: "2026年8月開始",
    contract: "業務委託",
    skills: ["LLM", "RAG", "Python", "Vector DB", "Azure OpenAI", "セキュリティレビュー"],
    plus: ["社内問い合わせ運用"],
  },
  {
    id: "game-backend",
    title: "オンラインゲーム課金基盤改修",
    industry: "ゲーム / 課金",
    location: "秋葉原",
    period: "2026年11月開始",
    contract: "準委任",
    skills: ["Go", "gRPC", "Redis", "MySQL", "高負荷 API", "課金処理"],
    plus: ["ゲーム運用経験"],
  },
  {
    id: "hr-analytics",
    title: "人材分析ダッシュボード開発",
    industry: "HR Tech",
    location: "池袋",
    period: "2026年9月開始",
    contract: "業務委託",
    skills: ["Vue.js", "Laravel", "PostgreSQL", "BI", "権限管理"],
    plus: ["人事データ取扱い"],
  },
];

const candidates = [
  ["佐藤 蓮", "Laravel エンジニア", ["Laravel", "Filament", "PHP 8", "PostgreSQL", "外部API連携", "日本語流暢"], "公共サービスの職員向け申請管理システムで、画面追加とリファクタリングを担当。PL と週次で設計レビューを実施。", "2026年8月から稼働可", "大森常駐可"],
  ["田中 美咲", "Java バックエンドエンジニア", ["Java", "Spring Boot", "REST API", "MySQL", "決済"], "カード決済 API の改修、障害調査、性能改善を担当。設計からリリースまで一貫対応。", "2026年9月開始可", "週2出社可"],
  ["鈴木 翔", "React / Node.js エンジニア", ["React", "Node.js", "TypeScript", "PostgreSQL"], "医療予約 SaaS のフロント改修と Node.js API 実装を担当。外部予約 API 連携経験あり。", "即日可", "品川出社可"],
  ["高橋 葵", "データエンジニア", ["Python", "SQL", "BigQuery", "ETL", "Looker"], "EC 需要予測向けデータマート構築、日次 ETL、可視化ダッシュボードを担当。", "2026年10月開始可", "豊洲週3可"],
  ["伊藤 悠真", "SRE / クラウドエンジニア", ["AWS", "ECS", "Terraform", "Datadog", "障害対応"], "SaaS 基盤の ECS 運用、IaC 整備、障害一次対応、監視改善を担当。", "2026年8月後半可", "渋谷常駐相談可"],
  ["渡辺 結衣", "Flutter エンジニア", ["Flutter", "Dart", "Firebase", "REST API"], "店舗スタッフ向け在庫確認アプリで Flutter 実装と Firebase 連携を担当。", "2026年9月開始可", "新宿出社可"],
  ["山本 大輔", "Salesforce エンジニア", ["Salesforce", "Apex", "Visualforce", "外部API連携"], "CRM 統合で Apex バッチ、外部 API 連携、権限設計を担当。", "2026年8月開始可", "東京駅周辺可"],
  ["中村 里奈", "セキュリティエンジニア", ["Azure AD", "SAML", "IdP", "ネットワーク設計"], "ゼロトラスト移行で認証基盤設計、SAML 連携、監査資料作成を担当。", "2026年10月開始可", "六本木出社可"],
  ["小林 直樹", "Java モダナイズエンジニア", ["Java", "Struts", "Spring Boot", "Oracle"], "基幹システムの Struts から Spring Boot への段階移行を担当。", "2026年9月開始可", "横浜常駐可"],
  ["加藤 真央", "AI アプリケーションエンジニア", ["Python", "RAG", "Vector DB", "Azure OpenAI"], "社内ナレッジ検索 RAG の設計、プロンプト評価、セキュリティレビューを担当。", "2026年8月開始可", "大手町週2可"],
  ["吉田 海斗", "Go バックエンドエンジニア", ["Go", "gRPC", "Redis", "MySQL", "高負荷 API"], "ゲーム課金基盤の API 改修、Redis キャッシュ、負荷試験を担当。", "2026年11月開始可", "秋葉原出社可"],
  ["森 花音", "Vue / Laravel エンジニア", ["Vue.js", "Laravel", "PostgreSQL", "BI", "権限管理"], "人材分析ダッシュボードで Vue 画面、Laravel API、権限管理を担当。", "2026年9月開始可", "池袋出社可"],
];

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeText(file, content) {
  fs.writeFileSync(file, content, "utf8");
}

function csvEscape(value) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

function requirementText(project) {
  return [
    `案件名: ${project.title}`,
    `業界: ${project.industry}`,
    `作業内容: 既存または試作済みシステムの機能追加、改善、関係者との定例対応。`,
    "【必要スキル】",
    ...project.skills.map((skill) => `・${skill} 実務経験`),
    "【尚可】",
    ...project.plus.map((skill) => `・${skill}`),
    `作業期間: ${project.period}`,
    "人数: 1名",
    `勤務地: ${project.location}`,
    `契約形態: ${project.contract}`,
  ].join("\n");
}

function resumeText(candidate, index) {
  const [name, title, skills, summary, availability, location] = candidate;
  return [
    `氏名: ${name}`,
    `職種: ${title}`,
    `経験年数: ${4 + (index % 6)}年`,
    `スキル: ${skills.join(", ")}`,
    `直近案件: ${summary}`,
    `稼働: ${availability}`,
    `勤務地条件: ${location}`,
    "日本語: 顧客定例、設計レビュー、課題整理に対応可能",
    "確認メモ: 詳細な担当範囲、成果、障害対応経験は面接で確認してください。",
  ].join("\n");
}

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function writeDocx(file, text) {
  const zip = new JSZip();
  const paragraphs = text.split(/\n/).map((line) => `<w:p><w:r><w:t>${escapeXml(line)}</w:t></w:r></w:p>`).join("");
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
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs}</w:body></w:document>`);
  fs.writeFileSync(file, await zip.generateAsync({ type: "nodebuffer" }));
}

function columnName(index) {
  let name = "";
  let value = index + 1;
  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }
  return name;
}

async function writeXlsx(file, rows) {
  const zip = new JSZip();
  const sheetData = rows.map((row, rowIndex) => {
    const cells = row.map((cell, columnIndex) => {
      const ref = `${columnName(columnIndex)}${rowIndex + 1}`;
      return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(cell)}</t></is></c>`;
    }).join("");
    return `<row r="${rowIndex + 1}">${cells}</row>`;
  }).join("");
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
  <sheets><sheet name="Resume" sheetId="1" r:id="rId1"/></sheets>
</workbook>`);
  zip.folder("xl").folder("_rels").file("workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`);
  zip.folder("xl").folder("worksheets").file("sheet1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetData}</sheetData></worksheet>`);
  fs.writeFileSync(file, await zip.generateAsync({ type: "nodebuffer" }));
}

async function main() {
  const dirs = {
    requirementsTxt: path.join(outRoot, "requirements_txt"),
    requirementsJson: path.join(outRoot, "requirements_json"),
    resumesDocx: path.join(outRoot, "resumes_docx"),
    resumesXlsx: path.join(outRoot, "resumes_xlsx"),
    resumesTxt: path.join(outRoot, "resumes_txt"),
    resumesJson: path.join(outRoot, "resumes_json"),
    atsCsv: path.join(outRoot, "ats_csv"),
  };
  Object.values(dirs).forEach(ensureDir);

  projects.forEach((project, index) => {
    const number = String(index + 1).padStart(2, "0");
    writeText(path.join(dirs.requirementsTxt, `${number}_${project.id}.txt`), requirementText(project));
    writeText(path.join(dirs.requirementsJson, `${number}_${project.id}.json`), JSON.stringify(project, null, 2));
  });

  for (const [index, candidate] of candidates.entries()) {
    const number = String(index + 1).padStart(2, "0");
    const safeName = candidate[0].replace(/\s/g, "_");
    const text = resumeText(candidate, index);
    writeText(path.join(dirs.resumesTxt, `${number}_${safeName}.txt`), text);
    writeText(path.join(dirs.resumesJson, `${number}_${safeName}.json`), JSON.stringify({
      name: candidate[0],
      title: candidate[1],
      skills: candidate[2],
      project_summary: candidate[3],
      availability: candidate[4],
      location_preference: candidate[5],
      interview_notes: "担当範囲、成果、リスク対応を面接で確認してください。",
    }, null, 2));
    await writeDocx(path.join(dirs.resumesDocx, `${number}_${safeName}.docx`), text);
    await writeXlsx(path.join(dirs.resumesXlsx, `${number}_${safeName}.xlsx`), [
      ["項目", "内容"],
      ["氏名", candidate[0]],
      ["職種", candidate[1]],
      ["スキル", candidate[2].join(", ")],
      ["直近案件", candidate[3]],
      ["稼働", candidate[4]],
      ["勤務地条件", candidate[5]],
    ]);
  }

  candidates.forEach((candidate, index) => {
    const number = String(index + 1).padStart(2, "0");
    const rows = [
      ["name", "title", "skills", "summary", "availability", "location"],
      candidate,
      candidates[(index + 1) % candidates.length],
      candidates[(index + 2) % candidates.length],
    ];
    writeText(path.join(dirs.atsCsv, `${number}_ats_candidates.csv`), rows.map((row) => row.map((cell) => Array.isArray(cell) ? csvEscape(cell.join(", ")) : csvEscape(cell)).join(",")).join("\n"));
  });

  writeText(path.join(outRoot, "README.md"), [
    "# Secure Talent Match AI test data",
    "",
    "Generated files for functional testing.",
    "",
    "- `requirements_txt`: 12 JD / project requirement text files.",
    "- `requirements_json`: 12 structured project requirement JSON files.",
    "- `resumes_docx`: 12 Word resume files.",
    "- `resumes_xlsx`: 12 Excel resume files. Each file is one candidate resume.",
    "- `resumes_txt`: 12 plain text resume files.",
    "- `resumes_json`: 12 structured resume JSON files.",
    "- `ats_csv`: 12 ATS CSV files. Each CSV contains multiple candidate rows and is intended to test multi-candidate CSV import.",
    "",
    "Legacy `.doc` and `.xls` are intentionally not generated because the product asks users to convert them to `.docx` and `.xlsx`.",
  ].join("\n"));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
