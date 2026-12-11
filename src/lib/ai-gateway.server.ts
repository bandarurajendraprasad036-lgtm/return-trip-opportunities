import { APICallError, Output, RetryError, generateText, jsonSchema, type ModelMessage } from 'ai';

/**
 * Vercel AI Gateway (via the AI SDK) behind the request/response shape the app's AI features
 * already use, replacing the old Lovable gateway. Authentication is automatic on Vercel.
 */
type TextPart = { type: 'input_text'; text: string };
type ImagePart = { type: 'input_image'; image_url: string; detail?: string };
type InputMessage = { role: 'user' | 'assistant'; content: string | (TextPart | ImagePart)[] };
type JsonFormat = { type: 'json_schema'; name: string; strict?: boolean; schema: Record<string, unknown> };

export type ResponseRequest = {
  model: string;
  instructions?: string;
  input: InputMessage[];
  text?: { format?: JsonFormat };
};

export type ResponseResult = {
  output_text: string;
  output: { type: 'message'; content: { type: 'output_text'; text: string }[] }[];
};

export class GatewayError extends Error {
  constructor(readonly code: 'rate_limited' | 'payment_required' | 'failed', readonly ids: string[] = [], cause?: unknown) {
    super(`AI gateway ${code}`, { cause });
    this.name = 'GatewayError';
  }
}

function toMessage(message: InputMessage): ModelMessage {
  if (message.role === 'assistant') {
    const text = typeof message.content === 'string' ? message.content : message.content.map(part => (part.type === 'input_text' ? part.text : '')).join('\n');
    return { role: 'assistant', content: text };
  }
  if (typeof message.content === 'string') return { role: 'user', content: message.content };
  return {
    role: 'user',
    content: message.content.map(part => part.type === 'input_text'
      ? { type: 'text' as const, text: part.text }
      : { type: 'file' as const, mediaType: 'image', data: part.image_url }),
  };
}

function gatewayError(error: unknown) {
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  const status = APICallError.isInstance(cause) ? cause.statusCode : undefined;
  return new GatewayError(status === 429 ? 'rate_limited' : status === 402 ? 'payment_required' : 'failed', [], error);
}

export async function generateResponse(request: ResponseRequest): Promise<ResponseResult> {
  const format = request.text?.format;
  try {
    const messages = request.input.map(toMessage);
    const text = format
      ? JSON.stringify((await generateText({
          model: request.model,
          ...(request.instructions ? { instructions: request.instructions } : {}),
          messages,
          output: Output.object({ schema: jsonSchema(format.schema), name: format.name }),
        })).output)
      : (await generateText({
          model: request.model,
          ...(request.instructions ? { instructions: request.instructions } : {}),
          messages,
        })).text;
    return { output_text: text, output: [{ type: 'message', content: [{ type: 'output_text', text }] }] };
  } catch (error) {
    throw gatewayError(error);
  }
}
