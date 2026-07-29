# Secure Talent Match AI

Local environment setup: see `docs/development/10-local-environment-setup.md`.

Secure Talent Match AI は、案件要件 / JD、履歴書、職務経歴書、ATS CSV をもとに、説明可能な候補者ショートリストを作成するローカル優先の MVP ワークスペースです。

## 現在の機能

- 案件要件 / JD 入力と AI 条件解析のシミュレーション。
- マッチング重みの人手調整と要件条件の確認。
- 履歴書インポート、解析、マスキング、登録進捗のシミュレーション。
- CSV / TXT / JSON のブラウザ内読み取りと候補者プロフィール生成。
- ATS CSV テンプレートのダウンロードと CSV フィールドプレビュー。
- 候補者の推薦レベル、ショートリスト、人工判断による絞り込み。
- 現在の絞り込み結果、ショートリスト、比較表、面接準備表、監査サマリー、コンプライアンスレポートの CSV 書き出し。
- 候補者詳細、スコア内訳、強み、ギャップ、リスク、証拠表示。
- 候補者プロフィール補正と人手確認メモの保存。
- AI 処理設定、マスキングプレビュー、API 接続確認。
- ワークスペース JSON の書き出し / インポート / サンプルダウンロード。
- HR 採用責任者、案件責任者、監査閲覧者の基本ロール表示。
- 120 件のサンプル候補者を使ったパイロットデモ一括準備。

AI の出力は採用判断の補助として扱います。自動採用、自動見送り、合格 / 不合格の確定判断には使用しません。

## 起動方法

プロジェクトルートでローカルサーバーを起動します。

```powershell
npm start
```

起動後、次の URL を開きます。

```text
http://127.0.0.1:4173/
```

API も同じサーバーで提供されます。

- `http://127.0.0.1:4173/api/v1`
- `http://127.0.0.1:4173/api/v1/openapi.json`
- `http://127.0.0.1:4173/api/v1/workspace-schema.json`
- `http://127.0.0.1:4173/api/v1/sample-workspace.json`
- `http://127.0.0.1:4173/api/v1/health`

環境変数、AI 接続、SQLite / PostgreSQL 初期化 SQL は [docs/development/10-environment-configuration.md](docs/development/10-environment-configuration.md) を参照してください。

## ローカル自動チェック

主要な画面ノード、アプリロジック、API、workspace schema をまとめて確認します。

```powershell
npm test
```

構文だけを確認する場合:

```powershell
npm run check
```

API だけを確認する場合:

```powershell
npm run test:api
```

workspace JSON Schema とサンプルだけを確認する場合:

```powershell
npm run test:workspace
```

## 機能検証手順

手動の機能検証は [docs/development/09-functional-verification-ja.md](docs/development/09-functional-verification-ja.md) を参照してください。

## 開発ドキュメント

MVP 開発ドキュメントは `docs/development/` にあります。

- `00-overview.md`
- `01-requirements.md`
- `02-architecture.md`
- `03-data-model.md`
- `04-api-spec.md`
- `05-ai-matching-design.md`
- `06-security-privacy.md`
- `07-implementation-roadmap.md`
- `08-test-plan.md`
- `09-functional-verification-ja.md`
- `10-environment-configuration.md`
- `openapi.v0.1.json`
- `workspace-schema.v0.2.json`
- `sample-workspace.v0.2.json`

データベース初期化 SQL は `database/` にあります。

## 次の開発候補

- 現在の静的データをバックエンド API に接続する。
- PDF / Word の実解析フローを追加し、CSV フィールドマッピングを設定可能にする。
- SQLite と監査ログ永続化を追加する。
- Ollama と FAISS / Chroma によるローカル LLM / ベクトル検索を接続する。
- 匿名化した日本語の履歴書 / 職務経歴書サンプルで解析とスコアリングの評価セットを作る。
