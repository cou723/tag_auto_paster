import z from "npm:zod";

const TagsResponseSchema = z.union([
    z.array(z.string()), // ["tag1", "tag2"] 形式
    z.object({ error: z.string() }), // {error: "message"} 形式
]);

export async function guessTags(
  title:string,
    content: string,
    maxRetries: number = 3,
    apiKey: string,
    callLLMApi: (prompt: string, apiKey: string) => Promise<Response>,
): Promise<string[]> {
    const prompt = getPrompt(title, content);

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            const response = await callLLMApi(prompt, apiKey);

            if (!response.ok) {
                throw new Error(
                    `OpenAI API エラー: ${response.status} ${response.statusText}`,
                );
            }

            const data = await response.json();
            const responseText = data.choices[0]?.message?.content?.trim() ||
                "";

            // JSONとして解析を試行
            let parsedResponse: unknown;
            try {
                parsedResponse = JSON.parse(responseText);
            } catch (parseError) {
                console.warn(
                    `⚠️  試行 ${attempt}: JSON解析エラー - ${responseText}`,
                );
                if (attempt === maxRetries) {
                    console.error(
                        "❌ 最大試行回数に達しました。パースできないレスポンス:",
                        responseText,
                    );
                    return [];
                }
                continue;
            }

            // Zodでバリデーション
            const validationResult = TagsResponseSchema.safeParse(
                parsedResponse,
            );

            if (!validationResult.success) {
                console.warn(
                    `⚠️  試行 ${attempt}: バリデーションエラー - ${validationResult.error.message}`,
                );
                console.warn(`📝 受信データ:`, parsedResponse);
                if (attempt === maxRetries) {
                    console.error(
                        "❌ 最大試行回数に達しました。バリデーション失敗",
                    );
                    return [];
                }
                continue;
            }

            const validatedResponse = validationResult.data;

            // エラーレスポンスの場合
            if (
                typeof validatedResponse === "object" &&
                "error" in validatedResponse
            ) {
                console.warn(`⚠️  APIからのエラー: ${validatedResponse.error}`);
                return [];
            }

            // 成功レスポンスの場合
            if (Array.isArray(validatedResponse)) {
                console.log(validatedResponse.join(", "));
                return validatedResponse;
            }
        } catch (error) {
            console.error(`❌ 試行 ${attempt} でエラー:`, error);
            if (attempt === maxRetries) {
                console.error(
                    "❌ 最大試行回数に達しました。タグ生成を諦めます",
                );
                return [];
            }

            // 短い待機時間を追加
            await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
        }
    }

    return [];
}

function getPrompt(title:string, file_content: string): string {
    return `この内容の理論で考えるとこの内容にはどんなタグが付きますか？0~3個のタグを考えてください。0個でも構いません。

# 最終版：文章タグづけシステム

基本的にarchive系のタグかmatome系のタグが付きますが、場合によってはタグが付かないことも許可します。
- 分類案
  - archive系タグ 何かしらの出来事の記録
    - arcv_uni: 大学の場合はこれ
    - arcv_diary: 日記の場合はこれ
    - arcv_archive: 上記に当てはまらないarchive系の記事
  - matome系タグ ある程度体系立ててまとめた文章
    - mtm_book: 本を読んだ際のまとめ
    - mtm_think: 考えを深めるためのまとめ
    - mtm_multi: 特定のテーマのために複数のソースからまとめたもの
    - mtm_quickRef: 特定の目的のために短く簡潔にまとめたもの。mtm_multiと比べるとより短く体系的でない

contentに既存のタグが付いている場合がありますが、これらのタグと被っても構いません。これら多古い基準によりつけられた体系的でないタグなので、参考にしてはよいですが、いずれ削除されます。

ファイル名：
${title}

内容：
${file_content}

レスポンスには必ずString[]を返してください。
- 例
  - 本のまとめ：["mtm_book"]
  - 考えを深めるためにつけられたまとめ：["mtm_think"]
  - archive系でもないしmatome系でもない記事：[]`;
}

export function callOpenAiAPI(
    prompt: string,
    apiKey: string,
): Promise<Response> {
    return fetch(
        "https://api.openai.com/v1/chat/completions",
        {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${apiKey}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                model: "gpt-5-mini",
                messages: [
                    {
                        role: "user",
                        content: prompt,
                    },
                ]
            }),
        },
    );
}
