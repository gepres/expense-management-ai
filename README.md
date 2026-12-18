# @gastos/expense-ai

**Single source of truth** de la lógica IA de extracción **y clasificación**
de gastos, compartida por `gastos-backend` (web) y
`gastos-firebase-functions` (WhatsApp). Es TS **puro** (sin IO): prompts,
config de modelos, parsing/normalización al esquema canónico (español) y el
**ranking de clasificación** contra la taxonomía del usuario.

Lo que **NO** vive aquí: acceso a Firestore, clientes Anthropic/OpenAI y el
`learning_log` (Fase 3). El acceso a datos (categorías/métodos/historial) y
la llamada LLM acotada se **inyectan** desde cada repo vía `ClassifyDeps`.

## API

- `routing` reúne el catálogo de las 11 funciones, `readRouting`, `resolveRoute`, `runModel`, opciones por generación y lectura de bloques. La API y Functions leen `aiUsageControl/routing` y solo admiten pares verificados. Se mide la duración de la consulta al proveedor, incluyendo el respaldo. La escritura de movimientos queda fuera del reintento.
- `usage` calcula tarifas por modelo, caché, audio e imagen. Los costos son estimaciones. La confianza de extracción se expresa de 0 a 100 y `hora` es local en formato HH:mm:ss o nula.
- `models` (compatibilidad con consumidores anteriores): `modelFor`, `modelSupportsEffort`, `modelParams`,
  `transcribeModel` (el entorno se **inyecta** como param, no lee `process.env`).
- `prompts`: `buildReceiptExtractionPrompt()`, `buildVoiceExpensePrompt(transcript, todayISO)`.
- `parse`: `extractJsonBlock`, `parseReceipt`, `parseVoice`, `isExtractionError`.
- `text`: `normalizeForMatching`, `phraseMatches`, `tokenizeForLearning`, `tokenOverlap`.
- `classify`: `classifyExpense(input, deps)` (orquesta orden 1→6) +
  puros `classifyByTaxonomy`, `classifyByHistory`, `categoryIdForTerm`,
  `resolvePaymentMethod`, `resolveCurrency`, `inferVoucherType`.
  Cada repo implementa `ClassifyDeps` (`getCategories`/`getHistory`/`llmClassify`).
- `learninglog`: `buildLearningLogDoc(entry)` — constructor ÚNICO del doc
  `users/{uid}/learning_log` (poda undefined + `tokens`; sin `createdAt`,
  lo añade cada repo). La colección Firestore es la misma para web y
  WhatsApp → el doc debe ser byte-compatible. Tipos `LearningLogEntryInput`,
  `LearningLogDoc`, `LearningLogChannel`.
- `types`: `ReceiptExtraction`, `VoiceExtraction`, `ExtractionError`, `Moneda`,
  `TaxonomyCategory`, `HistoryEntry`, `ClassificationResult`, `ClassifyDeps`.

## Publicar un cambio coordinado

1. Actualiza la versión y ejecuta `npm test` en este repositorio.
2. Usa `npm run sync` para compilar, empaquetar y copiar el archivo a las carpetas vendor de los dos consumidores locales.
3. Instala el archivo desde cada consumidor con `npm install ./vendor/gastos-expense-ai-<versión>.tgz`. Guarda el paquete, el manifiesto y el lockfile.
4. Ejecuta `npm run verify:consumers` aquí. El control verifica la versión, la integridad del lockfile y que la API y el bot tengan los mismos bytes.
5. Prueba ambos proyectos antes de desplegar. Para cambiar el modelo de una función ya disponible, usa Administración → Consumo IA. El historial conserva la versión y el cambio de cada grupo. Para volver al anterior, selecciónalo y confirma.
