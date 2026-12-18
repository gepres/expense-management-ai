# AGENTS.md

Reglas para agentes de código (Codex, Claude Code u otros) en `@gastos/expense-ai`,
la biblioteca que comparten la API (`gastos-backend`) y las Functions
(`gastos-firebase-functions`).

## Versiones: solo desde commits

1. **Cada versión publicada tiene su commit.** Sube `version` en `package.json`, commitea y
   etiqueta (`v0.x.y`) antes de copiar el tarball a los consumidores.
2. **Los consumidores usan el mismo archivo.** `npm pack`, copia el `.tgz` a `vendor/` de los
   dos consumidores, actualiza sus lockfiles y ejecuta `npm run verify:consumers`. Los
   tarballs de la raíz de este repositorio no se versionan.
3. **Ningún consumidor se despliega con una versión que no esté commiteada aquí.**
4. Ver también `AGENTS.md` de cada consumidor: sus despliegues también salen solo de commits.

## Tablero (Foundry · tablero GIYC)

- Un cambio, una tarjeta. Las decisiones sobre modelos o tarifas se registran con
  `record_decision` y esperan a que una persona las acepte.
- `done` lo decide una persona.
