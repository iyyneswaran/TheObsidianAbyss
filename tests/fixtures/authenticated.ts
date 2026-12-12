import {
  createDatabase,
  registerAccount,
} from "../../packages/progression/src/index.js";
import { isolatedTestDatabase } from "./progression.js";
import { test as base, expect, type BrowserContext } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { localPorts } from "../../packages/shared/src/index.js";
export { expect };
export type { Page, Browser, BrowserContext, Locator } from "@playwright/test";

export async function ensureAccount(
  context: BrowserContext,
  webOrigin: string,
) {
  const api = "http://localhost:" + (process.env.API_PORT ?? localPorts.api);
  const session = await context.request.get(api + "/auth/session");
  if ((await session.json())?.permanent) return;
  const database = isolatedTestDatabase();
  if (!database)
    throw new Error("Authenticated browser tests require TEST_DATABASE_URL.");
  const db = createDatabase(database);
  try {
    const token = await registerAccount(
      db,
      "test_" + randomUUID().replaceAll("-", "").slice(0, 16),
      randomUUID(),
    );
    await context.addCookies([
      {
        name: "obsidian_account",
        value: token,
        url: new URL(webOrigin).origin,
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
  } finally {
    await db.$disconnect();
  }
}
export const test = base.extend({
  context: async ({ context, baseURL }, use) => {
    await ensureAccount(context, baseURL!);
    await use(context);
  },
});
