import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { priceUsage, messageUsage, audioUsage, imageUsage } from '../usage';

const haiku = { provider: 'anthropic', model: 'claude-haiku-4-5' } as const;
test('diciembre: Haiku 4.5 no tiene la tarifa de Sonnet', () => {
  assert.equal(
    priceUsage({ ...haiku, inputTokens: 51854, outputTokens: 3518 }).cost,
    0.069444,
  );
  assert.equal(
    priceUsage({
      ...haiku,
      model: 'claude-sonnet-4-6',
      inputTokens: 51854,
      outputTokens: 3518,
    }).cost,
    0.208332,
  );
});
test('caché, 1 hora y 5 minutos se suman una sola vez', () => {
  const x = messageUsage({
    input_tokens: 500,
    output_tokens: 50,
    cache_read_input_tokens: 500,
    cache_creation_input_tokens: 100,
    cache_creation: { ephemeral_1h_input_tokens: 20 },
  });
  assert.equal(x.inputTokens, 1100);
  assert.equal(priceUsage({ ...haiku, ...x }).cost, 0.00094);
});
test('Haiku 5.5 aplica el umbral por solicitud y conserva fracciones de microdólar', () => {
  const p = { ...haiku, model: 'claude-haiku-5-5' };
  assert.equal(priceUsage({ ...p, inputTokens: 100000 }).cost, 0.01);
  assert.equal(priceUsage({ ...p, inputTokens: 100001 }).cost, 0.0500005);
  assert.equal(
    priceUsage({ ...p, inputTokens: 1141, outputTokens: 704 }).cost,
    0.0004661,
  );
});
test('GPT-Transcribe se mide por segundos y solo estima si falta duración', () => {
  const p = { provider: 'openai', model: 'gpt-transcribe' } as const;
  assert.deepEqual(
    priceUsage({ ...p, ...audioUsage({ usage: { seconds: 5 } }, 99999) }),
    { cost: 0.000375, basis: 'seconds' },
  );
  assert.equal(
    priceUsage({ ...p, ...audioUsage({}, 15000) }).basis,
    'estimated_seconds',
  );
});
test('4o mini separa audio, texto y salida sin sumar otra vez los minutos', () => {
  const p = { provider: 'openai', model: 'gpt-4o-mini-transcribe' } as const;
  const u = audioUsage(
    {
      usage: {
        input_tokens: 1010,
        output_tokens: 80,
        input_token_details: { audio_tokens: 1000, text_tokens: 10 },
      },
    },
    180000,
  );
  assert.equal(priceUsage({ ...p, ...u }).cost, 0.0034125);
  assert.equal(priceUsage({ ...p, ...audioUsage({}, 180000) }).cost, 0.003);
});
test('la imagen con desglose usa tokens en vez de tarifa plana', () => {
  const p = { provider: 'openai', model: 'gpt-image-1' } as const;
  assert.equal(
    priceUsage({
      ...p,
      ...imageUsage({
        usage: {
          input_tokens: 100,
          output_tokens: 1000,
          input_tokens_details: { image_tokens: 80 },
        },
      }),
    }).cost,
    0.0409,
  );
  assert.equal(priceUsage({ ...p, ...imageUsage({}) }).cost, 0.042);
});
test('modelos sin tarifa no se hacen pasar por Sonnet', () => {
  assert.equal(priceUsage({ ...haiku, model: 'otro' }).basis, 'unknown');
  assert.equal(
    priceUsage(
      { ...haiku, inputTokens: 1 },
      { AI_PRICE_ANTHROPIC_INPUT_PER_1M: 'no' },
    ).cost,
    0.000001,
  );
});
