import { expect, it } from "vitest";
import { chatSchema } from "../src/coop.js";
it("accepts trimmed bounded chat without client identity fields", () => {
  expect(chatSchema.parse({ text: "  West gate  " }).text).toBe("West gate");
  for (const body of [
    { text: " " },
    { text: "a".repeat(241) },
    { text: "two\nlines" },
    { text: "hello", name: "King" },
  ])
    expect(chatSchema.safeParse(body).success).toBe(false);
});
