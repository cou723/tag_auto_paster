// generateTags関数の新しい実装
async function generateTags(content: string, maxRetries: number = 3): Promise<string[]> {
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY環境変数が設定されていません");
  }

  const prompt = `この内容の理論で考えるとこの内容にはどんなタグが付く？

# 最終版：文章タグづけシステム

## 主要分類（機能別）

**1. Archive（保存系）**
- 起きたことや学んだことを、ほぼそのまま記録
- 例：議事録、授業ノート、読書の要点、日記、行動ログ

**2. Think（思考系）**
- 考えを整理・発展・深化させることが主目的
- 例：分析、考察、アイデア展開、問題解決の思考過程

**3. Quick-ref（参照系）**
- 後で素早く情報を見つけるために整理・構造化
- 例：チートシート、手順書、まとめ、索引

**4. Draft（下書き系）**
- 一時的な作業・校正・推敲のための文章
- 例：投稿前の校正、文章の下書き、一時的な作業メモ

## 判定質問

**Archive**: 「この文章は、起きたことや学んだことを、ほぼそのまま記録していますか？」

**Think**: 「この文章では、考えを整理したり発展させたりしていますか？」

**Quick-ref**: 「この文章は、後で素早く情報を見つけるために整理されていますか？」

**Draft**: 「この文章は一時的な作業や校正のためのものですか？」

## 複数タグ対応
各質問にYes/Noで答えて、該当するものすべてをタグ付け。例：
- **Archive + Think**: 「授業内容＋自分の考察」
- **Think + Quick-ref**: 「思考過程を手順として整理」
- **Draft + Think**: 「投稿文を考えながら推敲」

内容：
${content}

レスポンスには必ず以下の形式で返してください：
- タグがある場合：["Archive", "Think", "Quick-ref", "Draft"] の中から適切なものを選んで配列で返す
- エラーの場合：{"error": "エラーメッセージ"}
- タグが付けられない場合：[]

例: ["Archive", "Think"] または {"error": "分析できませんでした"} または []`;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`🔄 API呼び出し試行 ${attempt}/${maxRetries}`);
      
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-3.5-turbo",
          messages: [
            {
              role: "user",
              content: prompt,
            },
          ],
          max_tokens: 150,
          temperature: 0.7,
        }),
      });

      if (!response.ok) {
        throw new Error(`OpenAI API エラー: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      const responseText = data.choices[0]?.message?.content?.trim() || "";
      
      // JSONとして解析を試行
      let parsedResponse: unknown;
      try {
        parsedResponse = JSON.parse(responseText);
      } catch (parseError) {
        console.warn(`⚠️  試行 ${attempt}: JSON解析エラー - ${responseText}`);
        if (attempt === maxRetries) {
          console.error("❌ 最大試行回数に達しました。パースできないレスポンス:", responseText);
          return [];
        }
        continue;
      }

      // Zodでバリデーション
      const validationResult = TagsResponseSchema.safeParse(parsedResponse);
      
      if (!validationResult.success) {
        console.warn(`⚠️  試行 ${attempt}: バリデーションエラー - ${validationResult.error.message}`);
        console.warn(`📝 受信データ:`, parsedResponse);
        if (attempt === maxRetries) {
          console.error("❌ 最大試行回数に達しました。バリデーション失敗");
          return [];
        }
        continue;
      }

      const validatedResponse = validationResult.data;
      
      // エラーレスポンスの場合
      if (typeof validatedResponse === "object" && "error" in validatedResponse) {
        console.warn(`⚠️  APIからのエラー: ${validatedResponse.error}`);
        return [];
      }

      // 成功レスポンスの場合
      if (Array.isArray(validatedResponse)) {
        console.log(`✅ バリデーション成功 (試行 ${attempt}): [${validatedResponse.join(", ")}]`);
        return validatedResponse;
      }

    } catch (error) {
      console.error(`❌ 試行 ${attempt} でエラー:`, error);
      if (attempt === maxRetries) {
        console.error("❌ 最大試行回数に達しました。タグ生成を諦めます");
        return [];
      }
      
      // 短い待機時間を追加
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }

  return [];
}