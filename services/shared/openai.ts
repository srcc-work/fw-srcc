import { checkRateLimit } from './rateLimiter';

// Lowest-priced current OpenAI model that reads PDFs. There is no free API tier.
const MODEL = () => process.env.OPENAI_MODEL || 'gpt-6-luna';
const DAILY_LIMIT = () => Number(process.env.AI_DAILY_LIMIT_PER_TEACHER) || 40;

export class AiError extends Error { constructor(public status: number, message: string) { super(message); } }

type Part = { type: 'input_text'; text: string } | { type: 'input_file'; filename: string; file_data: string };

/** One request to OpenAI's Responses API. With `schema`, returns parsed JSON; otherwise text. */
export async function askOpenAI(o: { userId: string; instructions: string; content: Part[]; schema?: { name: string; schema: object }; maxOutputTokens: number }): Promise<any> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new AiError(503, 'AI is not set up yet. Ask the office to add the OpenAI key.');
  const quota = await checkRateLimit(`ai:${o.userId}`, DAILY_LIMIT(), 86_400);
  if (!quota.allowed) throw new AiError(429, 'You have used all your AI requests for today. Please try again tomorrow.');
  let res: Response;
  try {
    res = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(150_000),
      body: JSON.stringify({
        model: MODEL(), store: false, instructions: o.instructions, input: [{ role: 'user', content: o.content }], max_output_tokens: o.maxOutputTokens,
        ...(o.schema ? { text: { format: { type: 'json_schema', strict: true, ...o.schema } } } : {}),
      }),
    });
  } catch (err: any) {
    console.error('[OpenAI] request failed:', err.message);
    throw new AiError(504, 'The AI service did not answer in time. Try again, or use a shorter document.');
  }
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error('[OpenAI]', res.status, data.error?.code, data.error?.message);
    if (res.status === 429) throw new AiError(503, 'The AI service is busy or out of credit. Try again shortly.');
    throw new AiError(502, 'The AI service could not process this request.');
  }
  const parts = (data.output ?? []).filter((i: any) => i.type === 'message').flatMap((i: any) => i.content ?? []);
  if (parts.some((p: any) => p.type === 'refusal')) throw new AiError(422, 'The AI declined this request.');
  if (data.status === 'incomplete') throw new AiError(422, 'The answer was too long to finish. Ask for fewer questions or use a shorter document.');
  const text = parts.filter((p: any) => p.type === 'output_text').map((p: any) => p.text).join('');
  if (!text) throw new AiError(502, 'The AI service returned nothing. Please try again.');
  if (!o.schema) return text;
  try { return JSON.parse(text); } catch { throw new AiError(502, 'The AI answer could not be read. Please try again.'); }
}
