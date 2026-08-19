# Secure Talent Match AI

Secure Talent Match AI is a Japanese-market HR / SES proposal support desktop app.

It reads IMAP mail folders, monitors authorized PC WeChat windows for new visible messages, supports pasted chat history import, matches project cases with available candidates, and shows only proposal-ready `案件 x 候補者` combinations to HR.

## Main Screens

- `マッチング`: Default screen. Shows high-value case-candidate combinations first.
- `案件取り込み`: Configure PC WeChat new-message monitor, IMAP mail folder, AI-first case parsing, fallback keywords, and pasted chat history import.
- `案件一覧`: Review imported cases, status, archive, and filters.
- `候補者一覧`: Import resumes, review available candidates, status, archive, and proposal history.
- `設定`: Local operation and reading policy.

## Run

```powershell
npm install
npm start
```

Browser preview:

```powershell
npm run start:web
```

## Test

```powershell
npm test
```

Syntax check:

```powershell
npm run check
```

## IMAP Configuration

Set these values in `.env` or your shell environment:

```text
MAIL_IMAP_HOST=imap.example.com
MAIL_IMAP_PORT=993
MAIL_IMAP_SECURE=true
MAIL_IMAP_USER=recruiting@example.com
MAIL_IMAP_PASSWORD=app-password
MAIL_IMAP_FOLDER=INBOX
MAIL_IMAP_LIMIT=20
```

## AI Case Parsing And Proposal Generation

When HR selects a `案件 x 候補者` match, the right-side confirmation panel shows:

- 案件原文
- 履歴書原文
- AI提案文

If DeepSeek-compatible settings are configured, case ingestion uses AI first to decide whether text is a real project case and to extract the title, required skills, budget, location, contract type, urgency, and summary. The same settings also let `AIで提案文を生成` create a personalized Japanese proposal from the selected case source text and candidate resume source text.

```text
DEEPSEEK_API_KEY=your-api-key
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-chat
DEEPSEEK_TIMEOUT_MS=30000
```

If the AI key is not configured or an AI call fails, the app falls back to the existing local keyword/rule parser and clearly reports that fallback was used.

## Resume Import

Use `候補者一覧` -> `履歴書を取り込む`.

Electron desktop mode supports:

- `.txt`
- `.md`
- `.csv`
- `.json`
- `.docx`
- `.xlsx`

The imported raw resume text is saved as `履歴書原文` and is used when generating personalized AI proposal text.

## WeChat New-Message Monitoring

The WeChat reader is Windows-only and targets PC WeChat windows that HR has opened and authorized by chat name. It is intended for new or currently visible messages, not full historical chat extraction.

Long WeChat history should be copied from WeChat and pasted into `チャット履歴貼り付け`. This is faster and more reliable than OCR for long conversations.

No account bypass or hidden background extraction is implemented.
