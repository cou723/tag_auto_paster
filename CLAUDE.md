# MDファイル自動タグ付けツール

OpenAI APIを使用して、Markdownファイルの内容に基づいてタグを自動生成し、ファイルに追記するDenoベースのCLIツールです。

## 機能

- 指定ディレクトリ内のMarkdownファイルを自動検出
- OpenAI GPTを使用してコンテンツベースのタグ生成
- タグの自動追記（既存タグがある場合はスキップ）
- Dry-runモード（プレビューのみ）
- ファイル数上限指定
- .envファイル自動読み込み

## 設定

### 環境変数
- `OPENAI_API_KEY`: OpenAI APIキー（必須）

### .envファイル例
```
OPENAI_API_KEY=your_openai_api_key_here
```

## 使用方法

```bash
# ヘルプを表示
deno run --allow-read --allow-write --allow-net --allow-env main.ts --help

# 基本的な使用方法
deno run --allow-read --allow-write --allow-net --allow-env main.ts ./documents

# dry-runモード（変更せずにプレビュー）
deno run --allow-read --allow-write --allow-net --allow-env main.ts --dry-run ./documents

# ファイル数制限
deno run --allow-read --allow-write --allow-net --allow-env main.ts --limit 5 ./documents
```

## テスト実行

```bash
deno test --allow-env --allow-read --allow-write
```

## タスクコマンド

```bash
# 開発モード（ファイル監視）
deno task dev

# 実行
deno task start
```

## 技術スタック

- **Runtime**: Deno
- **CLI引数解析**: @std/cli
- **ファイル操作**: @std/fs、@std/path  
- **環境変数**: @std/dotenv
- **API通信**: Fetch API
- **テスト**: @std/assert

## アーキテクチャ

1. `.env`ファイル自動読み込み
2. CLI引数解析とバリデーション
3. Markdownファイル検索
4. 各ファイルの内容読み取り
5. OpenAI APIでタグ生成
6. タグの追記またはプレビュー表示