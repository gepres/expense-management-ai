/** Contrato común para la web y las funciones. Nunca enviamos un ID libre al proveedor. */
const sonnet = ['claude-sonnet-5-5', 'claude-sonnet-4-6'] as const;
const haiku = ['claude-haiku-5-5', 'claude-haiku-4-5'] as const;
const voice = ['gpt-transcribe', 'gpt-4o-mini-transcribe'] as const;
export const modelCatalog = {
  primary: sonnet, chat: sonnet, analytics: sonnet,
  vision: haiku, helper: haiku, transcribe: voice,
  image: ['gpt-image-2.6-flare', 'gpt-image-2.5-flare'],
  wa_primary: sonnet, wa_vision: haiku, wa_helper: haiku, wa_transcribe: voice,
} as const;
export type RouteKey = keyof typeof modelCatalog;
export const routingDoc = 'aiUsageControl/routing';
export function isRoute(key: unknown): key is RouteKey {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(modelCatalog, key);
}
export function isChoice(key: RouteKey, value: unknown): value is string {
  return typeof value === 'string' && modelCatalog[key].some(x => x === value);
}
export type Routing = { version: number; choices: Partial<Record<RouteKey, string>> };
export function readRouting(raw?: unknown): Routing {
  const doc = raw as Partial<Routing> | undefined;
  const choices: Routing['choices'] = {};
  for (const k of Object.keys(modelCatalog)) {
    if (!isRoute(k)) continue;
    const value = doc?.choices?.[k];
    if (isChoice(k, value)) choices[k] = value;
  }
  return {version: typeof doc?.version === 'number' && Number.isSafeInteger(doc.version) && doc.version >= 0 ? doc.version : 0, choices};
}
export function resolveRoute(key: RouteKey, state: Routing) {
  const [first, second] = modelCatalog[key];
  const model = state.choices[key] === second ? second : first;
  return {model, backup: model === first ? second : first, route: key, version: state.version};
}
export function claudeOptions(model: string) {
  return model.endsWith('-5-5') ? {model, output_config: {effort: 'low' as const}} : {model};
}
export function answerText(blocks: ReadonlyArray<{type:string; text?:string}>): string {
  return blocks.filter(b => b.type === 'text').map(b => b.text ?? '').join('').trim();
}
export function transcriptionOptions(model: string) {
  const prompt = 'Nota de voz en español de Perú sobre gastos, retiros y abonos. Conserva los importes, céntimos, fechas y horas tal como se dicten.';
  return model === 'gpt-transcribe'
    ? {model, prompt, languages: ['es'], keywords: ['Yape', 'Plin', 'soles', 'bolsillo']}
    : {model, prompt, language:'es'};
}
export interface RouteInfo {
  route: RouteKey;
  version: number;
  model: string;
  backupUsed: boolean;
  latencyMs: number;
  primaryStatus?: number;
}
function statusOf(err: unknown) {
  const e = err as { status?: number; code?: string; error?: {code?: string} } | null;
  const status = e?.status;
  const code = e?.code ?? e?.error?.code;
  if (code === 'insufficient_quota' || code === 'billing_hard_limit_reached') return;
  if (status === 404 || status === 408 || status === 429 ||
      (typeof status === 'number' && status >= 500 && status <= 599)) return status;
  if (code === 'model_not_found') return 404;
  if (code === 'ETIMEDOUT' || code === 'ECONNRESET') return 408;
  return;
}
/** Solo se reintenta la petición al proveedor, nunca el registro o el gasto.
 * Cada respuesta se contabiliza con el modelo que la produjo. */
export async function runModel<T>(
  key: RouteKey,
  load: () => Promise<unknown>,
  request: (model:string) => Promise<T>,
): Promise<{value:T; info:RouteInfo}> {
  const state = readRouting(await load());
  const { model, backup, version } = resolveRoute(key, state);
  const start = Date.now();
  let primaryStatus: number | undefined;
  let value: T;
  try {
    value = await request(model);
  } catch (err) {
    primaryStatus = statusOf(err);
    if (!primaryStatus) throw err;
    value = await request(backup);
  }
  return {value, info:{route:key, version, model:primaryStatus ? backup : model,
    backupUsed:!!primaryStatus, latencyMs: Math.max(0, Date.now()-start),
    ...(primaryStatus ? {primaryStatus} : {})}};
}
