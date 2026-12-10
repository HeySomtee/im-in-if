export class AiUnavailable extends Error {}
export class AiRefusal extends AiUnavailable {}
export type ModelReceipt = {
  provider: "OpenAI" | "Anthropic";
  model: string;
  inputTokens: number;
  outputTokens: number;
  fallback: boolean;
};
export type ModelResult = { value: unknown; receipt: ModelReceipt };
export type JsonModel = {
  complete: (
    instructions: string,
    input: unknown,
    schema: Record<string, unknown>,
  ) => Promise<ModelResult>;
  configured: boolean;
};
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
export class Models implements JsonModel {
  private openai: string;
  private anthropic: string;
  private fetcher: typeof fetch;
  configured: boolean;
  constructor(
    options: {
      openai?: string;
      anthropic?: string;
      fetcher?: typeof fetch;
    } = {},
  ) {
    this.openai = options.openai ?? "";
    this.anthropic = options.anthropic ?? "";
    this.fetcher = options.fetcher ?? fetch;
    this.configured = Boolean(this.openai || this.anthropic);
  }
  async complete(
    instructions: string,
    input: unknown,
    schema: Record<string, unknown>,
  ): Promise<ModelResult> {
    const prompt = JSON.stringify(input);
    if (prompt.length > 60_000)
      throw new AiUnavailable(
        "This proposal is too large for one AI request. Use a smaller Opening.",
      );
    const candidates = [
      this.openai ? "OpenAI" : null,
      this.anthropic ? "Anthropic" : null,
    ].filter(Boolean) as ModelReceipt["provider"][];
    if (!candidates.length)
      throw new AiUnavailable(
        "AI is not configured. You can still write and negotiate IFs manually.",
      );
    for (let index = 0; index < candidates.length; index++) {
      const provider = candidates[index],
        model = provider === "OpenAI" ? "gpt-6.2-sol" : "claude-haiku-5-5";
      try {
        const response = await this.fetcher(
          provider === "OpenAI"
            ? "https://api.openai.com/v1/responses"
            : "https://api.anthropic.com/v1/messages",
          {
            method: "POST",
            redirect: "error",
            signal: AbortSignal.timeout(25_000),
            headers:
              provider === "OpenAI"
                ? {
                    "content-type": "application/json",
                    authorization: "Bearer " + this.openai,
                  }
                : {
                    "content-type": "application/json",
                    authorization: "Bearer " + this.anthropic,
                    "anthropic-version": "2026-10-21",
                  },
            body: JSON.stringify(
              provider === "OpenAI"
                ? {
                    model,
                    instructions,
                    input: prompt,
                    reasoning: { effort: "low" },
                    max_output_tokens: 3000,
                    store: false,
                    text: {
                      format: {
                        type: "json_schema",
                        name: "if_result",
                        strict: true,
                        schema,
                      },
                    },
                  }
                : {
                    model,
                    system: instructions,
                    messages: [{ role: "user", content: prompt }],
                    max_tokens: 3000,
                    output_config: { format: { type: "json_schema", schema } },
                  },
            ),
          },
        );
        if (!response.ok)
          throw new AiUnavailable(
            "The AI provider could not complete this request.",
          );
        const body = object(await response.json());
        let text = "";
        if (provider === "OpenAI") {
          const output = Array.isArray(body.output) ? body.output : [];
          for (const item of output) {
            const message = object(item);
            for (const part of Array.isArray(message.content)
              ? message.content
              : []) {
              const content = object(part);
              if (content.type === "refusal")
                throw new AiRefusal(
                  "The assistant could not help with that request. You can edit the terms manually.",
                );
              if (
                content.type === "output_text" &&
                typeof content.text === "string"
              )
                text += content.text;
            }
          }
          if (body.status !== "completed")
            throw new AiUnavailable("The AI response was incomplete.");
        } else {
          if (body.stop_reason === "refusal")
            throw new AiRefusal(
              "The assistant could not help with that request. You can edit the terms manually.",
            );
          if (body.stop_reason !== "end_turn")
            throw new AiUnavailable("The AI response was incomplete.");
          for (const part of Array.isArray(body.content) ? body.content : []) {
            const content = object(part);
            if (content.type === "text" && typeof content.text === "string")
              text += content.text;
          }
        }
        if (!text || text.length > 50_000)
          throw new AiUnavailable("The AI response could not be verified.");
        const usage = object(body.usage),
          tokens = (v: unknown) =>
            typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : 0;
        return {
          value: JSON.parse(text),
          receipt: {
            provider,
            model,
            inputTokens: tokens(usage.input_tokens),
            outputTokens: tokens(usage.output_tokens),
            fallback: index > 0,
          },
        };
      } catch (error) {
        // Refusals are not bypassed through another provider; transport/schema failures may fall back.
        if (error instanceof AiRefusal) throw error;
      }
    }
    throw new AiUnavailable(
      "Both AI providers are unavailable or returned an incomplete response. Try again later; your IFs are unchanged.",
    );
  }
}
