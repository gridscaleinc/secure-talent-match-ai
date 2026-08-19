const { execFile } = require("child_process");
const {
  isCaseAiConfigured,
  looksLikeCaseText,
  parseCaseFromText,
  parseCasesFromTextWithAi,
} = require("./case-parser");

function runPowerShell(script) {
  return new Promise((resolve) => {
    execFile("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script], {
      windowsHide: true,
      timeout: 20000,
      maxBuffer: 1024 * 1024 * 4,
    }, (error, stdout, stderr) => {
      if (error) {
        resolve({ ok: false, error: error.message, stderr, stdout });
        return;
      }
      resolve({ ok: true, stdout, stderr });
    });
  });
}

function quotePowerShellString(value) {
  return `'${String(value || "").replace(/'/g, "''")}'`;
}

function normalize(value) {
  return String(value || "").trim().toLowerCase();
}

function titleMatchesChat(title, chatNames) {
  const normalizedTitle = normalize(title);
  return chatNames.some((chat) => normalizedTitle.includes(normalize(chat)));
}

function isWechatWindowTitle(title) {
  const normalizedTitle = normalize(title);
  return normalizedTitle.includes("wechat")
    || normalizedTitle.includes("weixin")
    || normalizedTitle.includes("微信");
}

async function readWechatCases(options = {}) {
  if (process.platform !== "win32") {
    return {
      ok: false,
      source: "wechat",
      status: "unsupported_platform",
      message: "WeChat新着監視は Windows の PC版 WeChat を対象にしています。",
      cases: [],
      logs: [],
    };
  }

  const chatNames = (options.chatNames || process.env.WECHAT_CHAT_NAMES || "")
    .toString()
    .split(/\r?\n|,/)
    .map((name) => name.trim())
    .filter(Boolean);
  if (!chatNames.length) {
    return {
      ok: false,
      source: "wechat",
      status: "not_configured",
      message: "新着監視対象の WeChat チャット名を指定してください。",
      cases: [],
      logs: [],
    };
  }

  const chatNamesLiteral = `@(${chatNames.map(quotePowerShellString).join(",")})`;
  const script = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
$chatNames = ${chatNamesLiteral}
$root = [System.Windows.Automation.AutomationElement]::RootElement
$windows = $root.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
$items = @()
$allWindows = @()
foreach ($window in $windows) {
  $name = $window.Current.Name
  if ([string]::IsNullOrWhiteSpace($name)) { continue }
  $allWindows += $name
  $matched = $false
  foreach ($chat in $chatNames) {
    if ($name -like "*$chat*") { $matched = $true }
  }
  $isWechatWindow = ($name -like "*WeChat*" -or $name -like "*Weixin*" -or $name -like "*微信*")
  if (-not $matched -and -not $isWechatWindow) { continue }
  $textCondition = New-Object System.Windows.Automation.OrCondition(
    (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Text)),
    (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Document))
  )
  $nodes = $window.FindAll([System.Windows.Automation.TreeScope]::Descendants, $textCondition)
  $texts = @()
  foreach ($node in $nodes) {
    $text = $node.Current.Name
    if (-not [string]::IsNullOrWhiteSpace($text) -and $text.Length -gt 2) { $texts += $text }
  }
  $joinedText = (($texts | Select-Object -Unique) -join [Environment]::NewLine)
  $chatMatchedInText = $false
  foreach ($chat in $chatNames) {
    if ($joinedText -like "*$chat*") { $chatMatchedInText = $true }
  }
  if (-not $matched -and -not $chatMatchedInText) {
    $items += [PSCustomObject]@{
      windowTitle = $name
      text = ''
      textCount = $texts.Count
      skippedReason = 'chat_name_not_found_in_title_or_text'
    }
    continue
  }
  $items += [PSCustomObject]@{
    windowTitle = $name
    text = $joinedText
    textCount = $texts.Count
    matchedBy = $(if ($matched) { 'window_title' } else { 'window_text' })
  }
}
[PSCustomObject]@{
  ok = $true
  adapter = 'uiautomation-new-message-monitor'
  requestedChatNames = $chatNames
  allWindowTitles = $allWindows
  windowCount = $items.Count
  readableWindowCount = @($items | Where-Object { -not $_.skippedReason }).Count
  items = $items
} | ConvertTo-Json -Depth 5
`;

  const result = await runPowerShell(script);
  if (!result.ok) {
    return {
      ok: false,
      source: "wechat",
      status: "error",
      message: result.error || "WeChat新着監視に失敗しました。",
      cases: [],
      logs: [result.stderr].filter(Boolean),
    };
  }

  let payload;
  try {
    payload = JSON.parse(result.stdout);
  } catch {
    payload = { items: [] };
  }

  const allWindowTitles = payload.allWindowTitles || [];
  const logs = [
    `指定チャット名: ${chatNames.join(", ")}`,
    `検出したトップレベルウィンドウ: ${allWindowTitles.length}個`,
    `チャット名に一致したウィンドウ: ${payload.windowCount || 0}個`,
    `可読対象のウィンドウ: ${payload.readableWindowCount || 0}個`,
  ];
  if (allWindowTitles.length) {
    logs.push(`ウィンドウ例: ${allWindowTitles.slice(0, 8).join(" / ")}`);
  }
  const cases = [];
  const useAiParser = isCaseAiConfigured(options.aiConfig || {});
  if (useAiParser) logs.push("案件解析: AI解析を優先します。失敗時のみキーワード解析に戻します。");
  for (const item of payload.items || []) {
    const text = String(item.text || "");
    if (item.skippedReason === "chat_name_not_found_in_title_or_text") {
      logs.push(`${item.windowTitle}: WeChat/Weixin ウィンドウは見つかりましたが、設定したチャット名はタイトルにも可読テキストにも見つかりませんでした。textCount=${item.textCount || 0}`);
      continue;
    }
    if (!text.trim()) {
      logs.push(`${item.windowTitle}: テキストを取得できません。長い履歴は「チャット履歴貼り付け」で取り込んでください。`);
      continue;
    }
    logs.push(`${item.windowTitle}: UI Automationで取得できたテキスト ${item.textCount || 0}件 / matchedBy=${item.matchedBy || "unknown"}`);
    if (useAiParser) {
      try {
        cases.push(...await parseCasesFromTextWithAi({
          text,
          source: `PC版 WeChat 新着監視 / ${item.windowTitle}`,
          aiConfig: options.aiConfig || {},
        }));
        continue;
      } catch (error) {
        logs.push(`${item.windowTitle}: AI解析失敗。キーワード解析に切り替えました: ${error.message}`);
      }
    }
    const chunks = text.split(/\n{2,}|(?=案件|募集|急募)/).map((chunk) => chunk.trim()).filter(Boolean);
    for (const chunk of chunks) {
      if (!looksLikeCaseText(chunk, options.keywords || [])) continue;
      cases.push(parseCaseFromText({
        text: chunk,
        subject: "",
        source: `PC版 WeChat 新着監視 / ${item.windowTitle}`,
      }));
    }
  }

  if (!cases.length) {
    logs.push("案件候補は抽出されませんでした。指定チャット名がウィンドウタイトルに含まれていない、またはPC版WeChatがUI Automationに本文を公開していない可能性があります。");
    logs.push("このボタンは継続監視ではなく、現在開いている指定チャットの可読テキスト確認です。過去ログや大量メッセージは貼り付け解析を使ってください。");
  }

  return {
    ok: true,
    source: "wechat",
    status: cases.length ? "completed" : "no_case_text",
    adapter: "uiautomation-new-message-monitor",
    message: `${cases.length}件の新着案件候補を取り込みました。`,
    cases,
    logs,
  };
}

module.exports = {
  readWechatCases,
};
