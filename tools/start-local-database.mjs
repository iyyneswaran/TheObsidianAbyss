import { existsSync, readFileSync } from "node:fs";
import { mkdir, rmdir } from "node:fs/promises";
import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";
import { resolve, join, sep } from "node:path";
import { createConnection } from "node:net";
import { spawn } from "node:child_process";

const root = fileURLToPath(new URL("../", import.meta.url));
if (existsSync(join(root, ".env"))) loadEnvFile(join(root, ".env"));
if (process.env.DATABASE_URL) {
  const url = new URL(process.env.DATABASE_URL);
  const port = Number(url.port || 5432);
  const reachable = () =>
    new Promise((resolve) => {
      const socket = createConnection({ host: url.hostname, port });
      const finish = (value) => {
        socket.destroy();
        resolve(value);
      };
      socket.setTimeout(1200);
      socket.once("connect", () => finish(true));
      socket.once("error", () => finish(false));
      socket.once("timeout", () => finish(false));
    });
  if (!(await reachable())) {
    const local = join(root, ".postgres-test");
    const pointer = join(local, "cluster-path");
    const executable = join(local, "package", "native", "bin", "pg_ctl.exe");
    const managed =
      process.platform === "win32" &&
      ["localhost", "127.0.0.1"].includes(url.hostname) &&
      port === 55438 &&
      existsSync(pointer) &&
      existsSync(executable);
    if (!managed)
      throw Error(
        "The configured PostgreSQL server is unavailable. Start it before launching development services.",
      );
    const cluster = resolve(readFileSync(pointer, "utf8").trim());
    if (!cluster.toLowerCase().startsWith((resolve(local) + sep).toLowerCase()))
      throw Error(
        "The local database cluster path is outside the project database directory.",
      );
    const lock = join(local, "dev-start.lock");
    let ownsLock = false;
    try {
      try {
        await mkdir(lock);
        ownsLock = true;
      } catch (error) {
        if (error.code !== "EEXIST") throw error;
      }
      if (ownsLock && !(await reachable())) {
        await new Promise((resolve, reject) => {
          const child = spawn(
            executable,
            [
              "start",
              "-D",
              cluster,
              "-l",
              join(local, "postgres.log"),
              "-o",
              "-p 55438 -h 127.0.0.1",
              "-w",
              "-t",
              "30",
            ],
            { windowsHide: true, stdio: "ignore" },
          );
          child.once("error", reject);
          child.once("exit", (code) =>
            code === 0
              ? resolve()
              : reject(
                  Error(
                    "Local PostgreSQL startup failed. Inspect .postgres-test/postgres.log.",
                  ),
                ),
          );
        });
      }
      for (let attempt = 0; attempt < 35 && !(await reachable()); attempt++)
        await new Promise((resolve) => setTimeout(resolve, 1000));
      if (!(await reachable()))
        throw Error(
          "Local PostgreSQL did not become available. Inspect .postgres-test/postgres.log.",
        );
      console.info("Local PostgreSQL is available.");
    } finally {
      if (ownsLock) await rmdir(lock);
    }
  }
}
