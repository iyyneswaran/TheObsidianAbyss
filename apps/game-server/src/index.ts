import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import {
  createDatabase,
  ProgressionOutbox,
  readDatabaseUrl,
} from "@obsidian/progression";
import { fileURLToPath } from "node:url";
import { readGuestSecret } from "@obsidian/shared/guest";
import { readConfig } from "./config/env.js";
import { createGameServer } from "./server.js";

const envFile = new URL("../../../.env", import.meta.url);
if (existsSync(envFile)) loadEnvFile(envFile);

const { GAME_PORT, WEB_ORIGIN, PARTY_RECOVERY_SECONDS, PARTY_DROP_LIMIT } =
  readConfig();
const secret = readGuestSecret();
const databaseUrl = readDatabaseUrl();
if (
  process.env.NODE_ENV === "production" &&
  (!secret || !databaseUrl || !process.env.WEB_ORIGIN)
)
  throw Error("Production requires database, signing key and web origin.");
const db = databaseUrl ? createDatabase(databaseUrl) : undefined;
if (db) {
  try {
    await db.$connect();
  } catch {
    throw Error(
      "PostgreSQL is unavailable. Verify DATABASE_URL and start the configured database before the game server.",
    );
  }
}
const outbox = db
  ? new ProgressionOutbox(
      db,
      process.env.PROGRESSION_OUTBOX_DIRECTORY ??
        fileURLToPath(new URL("../../../.progression-outbox", import.meta.url)),
    )
  : undefined;
const { server } = createGameServer(
  true,
  secret
    ? {
        secret,
        webOrigin: WEB_ORIGIN,
        recoverySeconds: PARTY_RECOVERY_SECONDS,
        dropLimit: PARTY_DROP_LIMIT,
        ...(db && outbox ? { progression: { db, outbox } } : {}),
      }
    : undefined,
);
await server.listen(GAME_PORT, process.env.BIND_HOST || "127.0.0.1");
console.info(
  JSON.stringify({
    event: "service.started",
    service: "game",
    port: GAME_PORT,
  }),
);
