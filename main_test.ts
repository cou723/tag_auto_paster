import { assertEquals, assertExists } from "jsr:@std/assert";
import { resolve } from "jsr:@std/path";

Deno.test("parseArgs関数のテスト", async () => {
  const { parseArgs } = await import("jsr:@std/cli/parse-args");

  const testArgs = ["--dry-run", "--limit", "5", "./test"];
  const result = parseArgs(testArgs, {
    boolean: ["dry-run", "help"],
    string: ["limit"],
    alias: { "help": "h" },
  });

  assertEquals(result["dry-run"], true);
  assertEquals(result.limit, "5");
  assertEquals(result._[0], "./test");
});

Deno.test("resolve関数のテスト", () => {
  const testPath = "./documents";
  const resolved = resolve(testPath);

  assertExists(resolved);
  assertEquals(typeof resolved, "string");
});

Deno.test("環境変数チェックのテスト", () => {
  const originalValue = Deno.env.get("OPENAI_API_KEY");

  Deno.env.set("OPENAI_API_KEY", "test-key");
  const testValue = Deno.env.get("OPENAI_API_KEY");
  assertEquals(testValue, "test-key");

  if (originalValue) {
    Deno.env.set("OPENAI_API_KEY", originalValue);
  } else {
    Deno.env.delete("OPENAI_API_KEY");
  }
});

Deno.test(".env読み込み機能のテスト", async () => {
  const { load } = await import("@std/dotenv");

  // テスト用の.envファイル内容をシミュレート
  const testEnvContent = "TEST_VAR=test_value\nANOTHER_VAR=another_value";

  // テスト用一時ファイルを作成
  const tempEnvPath = "./test.env";
  await Deno.writeTextFile(tempEnvPath, testEnvContent);

  try {
    // .envファイルを読み込み
    const env = await load({
      envPath: tempEnvPath,
      export: false, // テストでは環境変数に設定しない
    });

    assertEquals(env.TEST_VAR, "test_value");
    assertEquals(env.ANOTHER_VAR, "another_value");
  } finally {
    // テスト用ファイルを削除
    try {
      await Deno.remove(tempEnvPath);
    } catch {
      // ファイルが存在しない場合は無視
    }
  }
});
