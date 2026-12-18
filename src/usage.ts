// Tarifas estándar USD. El informe conserva los eventos y su tarifa original.
export type UsageMeasure = {
  provider: 'anthropic' | 'openai';
  model: string;
  inputTokens?: number;
  outputTokens?: number;
  cachedTokens?: number;
  cacheWriteTokens?: number;
  cacheWriteHourTokens?: number;
  audioInputTokens?: number;
  imageInputTokens?: number;
  units?: number;
  unitType?: 'image' | 'audio_seconds';
  estimatedUnits?: boolean;
};
export type Rates = {
  input?: number;
  output?: number;
  read?: number;
  write?: number;
  hour?: number;
  audio?: number;
  image?: number;
  minute?: number;
  perImage?: number;
};
type Overrides = Record<string, string | undefined>;
function value(env: Overrides, key: string, fallback: number): number {
  const raw = env[key]?.trim();
  return raw && Number.isFinite(+raw) && +raw >= 0 ? +raw : fallback;
}
export const usd = (v: number) => Math.round(v * 1e10) / 1e10;
const n = (v?: number | null) => (v && Number.isFinite(v) && v > 0 ? v : 0);

export function ratesFor(p: UsageMeasure, env: Overrides = {}): Rates {
  const id = p.model.trim().replace(/-\d{4}-\d{2}-\d{2}$|-[0-9]{8}$/, '');
  if (p.provider === 'anthropic') {
    const long = n(p.inputTokens) > 100000;
    const rates: Record<string, number[]> = {
      'claude-haiku-4-5': [1, 5, 0.1],
      'claude-sonnet-4': [3, 15, 0.3],
      'claude-sonnet-4-5': [3, 15, 0.3],
      'claude-sonnet-4-6': [3, 15, 0.3],
      'claude-sonnet-5-5': [2, 10, 0.1],
      'claude-haiku-5-5': long ? [0.5, 2.5, 0.05] : [0.1, 0.5, 0.01],
    };
    if (!Object.prototype.hasOwnProperty.call(rates, id)) return {};
    const [base, out, read] = rates[id];
    const input = value(env, 'AI_PRICE_ANTHROPIC_INPUT_PER_1M', base);
    return {
      input,
      output: value(env, 'AI_PRICE_ANTHROPIC_OUTPUT_PER_1M', out),
      read,
      write: input * 1.25,
      hour: input * 2,
    };
  }
  if (id === 'gpt-transcribe')
    return { minute: value(env, 'AI_PRICE_TRANSCRIBE_PER_MIN_USD', 0.0045) };
  if (id === 'whisper-1')
    return { minute: value(env, 'AI_PRICE_WHISPER_PER_MIN_USD', 0.006) };
  if (id === 'gpt-4o-mini-transcribe')
    return { input: 1.25, audio: 3, output: 5, minute: 0.003 };
  if (id === 'gpt-4o-transcribe')
    return { input: 2.5, audio: 6, output: 10, minute: 0.006 };
  if (id === 'gpt-image-1')
    return {
      input: 5,
      image: 10,
      output: 40,
      perImage: value(env, 'AI_PRICE_OPENAI_IMAGE_USD', 0.042),
    };
  if (id === 'gpt-image-1.5')
    return {
      input: 5,
      image: 8,
      output: 32,
      perImage: value(env, 'AI_PRICE_OPENAI_IMAGE_USD', 0.034),
    };
  if (/^gpt-image-2\.[56]-(sunburst|flare)$/.test(id))
    return { input: 5, image: 8, output: 30 };
  if (id === 'gpt-image-2') return { input: 5, image: 4, output: 15 };
  return {};
}

export function priceUsage(p: UsageMeasure, env: Overrides = {}) {
  const r = ratesFor(p, env);
  const input = n(p.inputTokens),
    output = n(p.outputTokens);
  const amount = (
    cost: number,
    basis: 'tokens' | 'seconds' | 'estimated_seconds' | 'image' | 'unknown',
  ) => ({ cost: usd(cost), basis });
  if (
    p.provider === 'anthropic' &&
    r.input !== undefined &&
    r.output !== undefined
  ) {
    // Anthropic informa tokens de caché por separado. inputTokens incluye todos.
    const read = n(p.cachedTokens),
      write = n(p.cacheWriteTokens),
      hour = Math.min(n(p.cacheWriteHourTokens), write);
    return amount(
      (Math.max(0, input - read - write) * r.input +
        output * r.output +
        read * n(r.read) +
        (write - hour) * n(r.write) +
        hour * n(r.hour)) /
        1e6,
      'tokens',
    );
  }
  if (p.provider === 'openai') {
    if (
      r.input !== undefined &&
      r.output !== undefined &&
      (input || output) &&
      (r.image !== undefined ||
        (r.audio !== undefined && p.audioInputTokens !== undefined))
    ) {
      const audio = n(p.audioInputTokens),
        image = n(p.imageInputTokens);
      return amount(
        (Math.max(0, input - audio - image) * r.input +
          audio * n(r.audio) +
          image * n(r.image) +
          output * r.output) /
          1e6,
        'tokens',
      );
    }
    if (
      p.unitType === 'audio_seconds' &&
      r.minute !== undefined &&
      n(p.units) > 0
    )
      return amount(
        (n(p.units) / 60) * r.minute,
        p.estimatedUnits || r.audio !== undefined
          ? 'estimated_seconds'
          : 'seconds',
      );
    if (p.unitType === 'image' && r.perImage !== undefined)
      return amount(n(p.units ?? 1) * r.perImage, 'image');
  }
  return amount(0, 'unknown');
}

export interface MessageUsage {
  input_tokens?: number;
  output_tokens?: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_creation?: { ephemeral_1h_input_tokens?: number | null } | null;
}
export function messageUsage(u?: MessageUsage) {
  const cachedTokens = n(u?.cache_read_input_tokens),
    cacheWriteTokens = n(u?.cache_creation_input_tokens);
  return {
    inputTokens: n(u?.input_tokens) + cachedTokens + cacheWriteTokens,
    outputTokens: n(u?.output_tokens),
    cachedTokens,
    cacheWriteTokens,
    cacheWriteHourTokens: n(u?.cache_creation?.ephemeral_1h_input_tokens),
  };
}

type ProviderUsage = {
  seconds?: number;
  input_tokens?: number;
  output_tokens?: number;
  input_token_details?: { audio_tokens?: number; text_tokens?: number };
  input_tokens_details?: {
    image_tokens?: number;
    text_tokens?: number;
    audio_tokens?: number;
  };
};
export function audioUsage(response: unknown, bytes: number) {
  const raw = response as { usage?: ProviderUsage; duration?: number };
  const u = raw.usage;
  const seconds = n(u?.seconds) || n(raw.duration);
  const audio =
    u?.input_token_details?.audio_tokens ??
    u?.input_tokens_details?.audio_tokens;
  const details = u?.input_token_details ?? u?.input_tokens_details;
  return {
    inputTokens: n(u?.input_tokens) || n(audio) + n(details?.text_tokens),
    outputTokens: n(u?.output_tokens),
    ...(audio === undefined ? {} : { audioInputTokens: n(audio) }),
    units: seconds || Math.max(1, Math.round(bytes / 3000)),
    estimatedUnits: !seconds,
    unitType: 'audio_seconds' as const,
  };
}
export function imageUsage(response: unknown) {
  const u = (response as { usage?: ProviderUsage }).usage;
  return {
    inputTokens: n(u?.input_tokens),
    outputTokens: n(u?.output_tokens),
    imageInputTokens: n(u?.input_tokens_details?.image_tokens),
    units: 1,
    unitType: 'image' as const,
  };
}
