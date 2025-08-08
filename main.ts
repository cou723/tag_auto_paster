import { parseArgs } from "jsr:@std/cli/parse-args";
import { walk } from "jsr:@std/fs/walk";
import { resolve } from "jsr:@std/path";
import { load } from "jsr:@std/dotenv";
import { callOpenAiAPI, guessTags } from "./guessTags/index.ts";
import { en } from "npm:zod/v4/locales";

interface Args {
  directory: string;
  "dry-run": boolean;
  limit?: number;
  "max-retries"?: number;
  help: boolean;
  _: string[];
}

async function loadEnvFile(): Promise<void> {
  try {
    const envPath = resolve(".env");
    await Deno.stat(envPath);

    const env = await load({
      envPath,
      export: true,
    });

    console.log("✅ .envファイルを読み込みました");
  } catch (error) {
    if (error instanceof Deno.errors.NotFound) {
      console.log(
        "⚠️  .envファイルが見つかりません（環境変数から読み込みます）",
      );
    } else {
      console.warn(
        "⚠️  .envファイルの読み込みでエラーが発生しました:",
        error.message,
      );
    }
  }
}

async function processMarkdownFile(
  file: { path: string; content: string },
  dryRun: boolean,
  maxRetries: number = 3,
): Promise<void> {
  try {
    const tags = await guessTags(
      file.path.split("/").pop() || "unknown",
      file.content,
      maxRetries,
      Deno.env.get("OPENAI_API_KEY")!,
      callOpenAiAPI,
    );

    // if (tags.length === 0) {
    //   console.log(`⚠️  タグが生成されませんでした: ${tags}`);
    //   return;
    // }

    const tagLine = `${tags.join(", ")}\n`;

    if (dryRun) {
      console.log(`📋 ${file.path} に追加予定のタグ: ${tags.join(", ")}`);
    } else {
      const newContent = tagLine + file.content;
      await Deno.writeTextFile(file.path, newContent);
      console.log(`✅ タグを追加しました: ${file.path} - ${tags.join(", ")}`);
    }
  } catch (error) {
    console.error(`❌ エラー処理中 ${file.path}:`, error);
  }
}

async function readMarkdownFileContents(
  directory: string,
  excludeTags: string[],
  limit?: number,
): Promise<{ path: string; content: string }[]> {
  const files: { path: string; content: string }[] = [];

  try {
    for await (
      const entry of walk(directory, {
        exts: [".md"],
        includeFiles: true,
        includeDirs: false,
      })
    ) {
      if (entry.isFile) {
        const content = await Deno.readTextFile(entry.path);
        if (excludeTags.some((tag) => content.includes(tag))) {
          continue;
        }

        files.push({ path: entry.path, content });
        if (limit && files.length >= limit) {
          break;
        }
      }
    }
  } catch (error) {
    console.error(`ディレクトリの読み取りエラー: ${directory}`, error);
  }

  return files;
}

function showHelp(): void {
  console.log(`
MDファイル自動タグ付けツール

使用方法:
  deno run --allow-read --allow-write --allow-net --allow-env main.ts [オプション] <ディレクトリパス>

オプション:
  --dry-run         ファイルを変更せず、追加されるタグのみを表示
  --limit <数値>    処理するファイル数の上限を指定
  --max-retries <数値>  API呼び出しの最大リトライ回数（デフォルト: 3）
  --help, -h        このヘルプを表示

環境変数:
  OPENAI_API_KEY    OpenAI APIキー（必須）
                   .envファイルまたは環境変数で設定

例:
  # .envファイルを使用する場合
  echo "OPENAI_API_KEY=your_api_key_here" > .env
  deno run --allow-read --allow-write --allow-net --allow-env main.ts ./documents

  # 環境変数を直接指定する場合
  OPENAI_API_KEY=your_api_key deno run --allow-read --allow-write --allow-net --allow-env main.ts ./documents
  deno run --allow-read --allow-write --allow-net --allow-env main.ts --dry-run --limit 5 ./documents
  deno run --allow-read --allow-write --allow-net --allow-env main.ts --max-retries 5 ./documents
`);
}

async function main(): Promise<void> {
  // .envファイルを読み込み
  await loadEnvFile();

  const args = parseArgs(Deno.args, {
    boolean: ["dry-run", "help"],
    string: ["limit", "max-retries"],
    alias: {
      "help": "h",
    },
  });

  if (args.help) {
    showHelp();
    return;
  }

  const directory = args._[0] as string;
  if (!directory) {
    console.error("❌ ディレクトリパスが指定されていません");
    showHelp();
    Deno.exit(1);
  }

  const resolvedDirectory = resolve(directory);

  try {
    const stat = await Deno.stat(resolvedDirectory);
    if (!stat.isDirectory) {
      console.error(
        `❌ 指定されたパスはディレクトリではありません: ${resolvedDirectory}`,
      );
      Deno.exit(1);
    }
  } catch (error) {
    console.error(
      `❌ ディレクトリにアクセスできません: ${resolvedDirectory}`,
      error,
    );
    Deno.exit(1);
  }

  if (!Deno.env.get("OPENAI_API_KEY")) {
    console.error("❌ OPENAI_API_KEY環境変数が設定されていません");
    Deno.exit(1);
  }

  const limit = args.limit ? parseInt(args.limit, 10) : undefined;
  if (args.limit && (isNaN(limit!) || limit! < 1)) {
    console.error("❌ --limit オプションには正の整数を指定してください");
    Deno.exit(1);
  }

  console.log(`🚀 開始: ${resolvedDirectory}`);
  console.log(
    `📊 設定: ${args["dry-run"] ? "ドライラン" : "実行"}, 上限: ${
      limit || "なし"
    }`,
  );

  const fileContents = await readMarkdownFileContents(resolvedDirectory, [
    "arcv_archive",
    "arcv_uni",
    "arcv_daily",
    "mtm_book",
    "mtm_think",
    "mtm_multi",
    "mtm_quickRef",
  ], limit);

  if (fileContents.length === 0) {
    console.log("📝 処理対象のMarkdownファイルが見つかりませんでした");
    return;
  }

  console.log(`📁 ${fileContents.length}個のMarkdownファイルが見つかりました`);

  const maxRetries = args["max-retries"]
    ? parseInt(args["max-retries"], 10)
    : 3;

  for (const fileContent of fileContents) {
    await processMarkdownFile(fileContent, args["dry-run"], maxRetries);
  }

  console.log("🎉 処理完了");
}

if (import.meta.main) {
  main().catch((error) => {
    console.error("❌ 予期しないエラー:", error);
    Deno.exit(1);
  });
}
