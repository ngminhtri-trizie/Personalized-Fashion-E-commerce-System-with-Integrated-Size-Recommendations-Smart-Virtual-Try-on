import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { spawn } from "node:child_process";
import { previewDatabase } from "./preview-db";

const host = "127.0.0.1";

async function selectPort() {
  const preferred = process.env.ANALYTICS_PREVIEW_PORT;
  const port = Number(preferred ?? 3018);
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw Error("Cổng thử nghiệm không hợp lệ");
  for (
    let candidate = port;
    candidate <= Math.min(port + 20, 65535);
    candidate++
  ) {
    const available = await new Promise<boolean>((resolve, reject) => {
      const probe = createServer();
      probe.once("error", (error: NodeJS.ErrnoException) => {
        if (error.code === "EADDRINUSE") resolve(false);
        else reject(error);
      });
      probe.listen(candidate, host, () => probe.close(() => resolve(true)));
    });
    if (available) return candidate;
    if (preferred)
      throw Error(
        "Cổng " +
          port +
          " đang được sử dụng. Bỏ ANALYTICS_PREVIEW_PORT để tự chọn cổng.",
      );
  }
  throw Error("Không tìm thấy cổng trống. Hãy đặt ANALYTICS_PREVIEW_PORT.");
}

async function main() {
  const port = await selectPort();
  console.log("Cổng chạy thử đã chọn: " + port);
  const store = await previewDatabase();
  const server = new PGLiteSocketServer({
    db: store,
    host,
    port: 0,
    maxConnections: 20,
  });
  await server.start();
  try {
    const url = "http://127.0.0.1:" + port;
    Object.assign(process.env, {
      DATABASE_URL: `postgresql://postgres@${server.getServerConn()}/postgres`,
      BETTER_AUTH_URL: url,
      BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
      ANALYTICS_PREVIEW: "1",
    });
    const email = "dashboard@example.org";
    const password = randomBytes(12).toString("hex");
    const { auth } = await import("../../src/lib/auth");
    const { db } = await import("../../src/lib/db");
    try {
      const account = await auth.api.signUpEmail({
        body: { name: "Quản trị thử nghiệm", email, password },
      });
      await store.query(`UPDATE "user" SET role='admin' WHERE id=$1`, [
        account.user.id,
      ]);
    } finally {
      await db.end();
    }
    let stopping = false;
    function next(...args: string[]) {
      const child = spawn(
        process.execPath,
        ["node_modules/next/dist/bin/next", ...args],
        {
          stdio: [
            "inherit",
            args[0] === "start" ? "pipe" : "inherit",
            "inherit",
          ],
        },
      );
      if (child.stdout) {
        child.stdout.pipe(process.stdout, { end: false });
        let output = "";
        child.stdout.on("data", function onStart(chunk: Buffer) {
          output = (output + chunk.toString()).slice(-4096);
          if (!output.includes("Ready in")) return;
          child.stdout?.off("data", onStart);
          console.log(
            "\nBản thử trong bộ nhớ. Tắt tiến trình sẽ xóa dữ liệu thử.\nĐăng nhập tại " +
              url +
              "/login\nEmail: " +
              email +
              "\nMật khẩu tạm: " +
              password +
              "\nSau khi đăng nhập mở " +
              url +
              "/admin/dashboard\n",
          );
        });
      }
      const stop = () => {
        stopping = true;
        child.kill("SIGTERM");
      };
      process.once("SIGTERM", stop);
      process.once("SIGINT", stop);
      return new Promise<void>((resolve, reject) => {
        child.on("error", reject);
        child.once("exit", (code, signal) => {
          process.off("SIGTERM", stop);
          process.off("SIGINT", stop);
          if (code === 0 || stopping) resolve();
          else reject(Error("Next.js dừng với mã " + (signal ?? code)));
        });
      });
    }
    await next("build");
    if (stopping) return;
    await next("start", "-H", host, "-p", String(port));
  } finally {
    await server.stop();
    await store.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
