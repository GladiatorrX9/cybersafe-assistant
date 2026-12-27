/** A small seam between the agent loop and the model, so tests can run the loop with a scripted model. */
import { ApiError, FunctionCallingConfigMode, GoogleGenAI, ThinkingLevel, type Content, type Part } from "@google/genai";

export type { Content, Part };

export interface Call {
  id: string;
  name: string;
  args: unknown;
}

export interface Turn {
  text: string;
  calls: Call[];
  /** The model's message exactly as it came back. It must be replayed unchanged, thought signatures included. */
  raw: Content;
  tokens: number;
  model: string;
}

export interface Model {
  step(o: { system: string; tools: unknown[]; history: Content[]; mustCall: boolean; signal: AbortSignal; prefer?: string }): Promise<Turn>;
}

export class ModelError extends Error {
  code: "busy" | "limit" | "model" | "declined" | "unheard";
  constructor(code: ModelError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

/** Google documents this value for replaying history that another model wrote. */
const FOREIGN_SIGNATURE = "skip_thought_signature_validator";
const foreign = (history: Content[]): Content[] =>
  history.map((c) => (c.role === "model" ? { ...c, parts: c.parts?.map((p) => (p.thoughtSignature ? { ...p, thoughtSignature: FOREIGN_SIGNATURE } : p)) } : c));

export function gemini(apiKey: string, models: string[]): Model {
  const ai = new GoogleGenAI({ apiKey });
  return {
    async step({ system, tools, history, mustCall, signal, prefer }) {
      const order = prefer && models.includes(prefer) ? [prefer, ...models.filter((m) => m !== prefer)] : models;
      let limited = 0;
      for (const model of order) {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const res = await ai.models.generateContent({
              model,
              contents: prefer && prefer !== model ? foreign(history) : history,
              config: {
                systemInstruction: system,
                tools: [{ functionDeclarations: tools as never }],
                toolConfig: { functionCallingConfig: { mode: mustCall ? FunctionCallingConfigMode.ANY : FunctionCallingConfigMode.VALIDATED } },
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                maxOutputTokens: 8192,
                abortSignal: signal,
              },
            });
            const raw = res.candidates?.[0]?.content;
            if (res.promptFeedback?.blockReason) throw new ModelError("declined", "The model declined this message.");
            if (!raw?.parts?.length) {
              if (attempt === 0) continue;
              throw new ModelError("model", "The model returned nothing.");
            }
            const calls = raw.parts.flatMap((p, i) => (p.functionCall?.name ? [{ id: p.functionCall.id ?? `call_${i}`, name: p.functionCall.name, args: p.functionCall.args ?? {} }] : []));
            const text = raw.parts.filter((p) => p.text && !p.thought).map((p) => p.text).join(" ").trim();
            return { text, calls, raw, tokens: res.usageMetadata?.totalTokenCount ?? 0, model };
          } catch (e) {
            if (e instanceof ModelError || signal.aborted) throw e;
            const status = e instanceof ApiError ? e.status : 0;
            if (status === 429) {
              limited++;
              break; // this model's quota is used up for now, so try the next one
            }
            if (status === 401 || status === 403) throw new ModelError("model", "The model key was refused.");
            if (status === 404 || status === 400) break;
            if (attempt === 1) break;
            await new Promise((r) => setTimeout(r, 900));
          }
        }
      }
      throw limited ? new ModelError("limit", "The free model quota is used up for now.") : new ModelError("busy", "The model is not answering right now.");
    },
  };
}
