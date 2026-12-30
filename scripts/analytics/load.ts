import { Client } from "pg";
import { seedDemo } from "./seed";
async function main() {
  const connectionString = process.env.ANALYTICS_SEED_URL;
  if (!connectionString)
    throw Error("Cần đặt ANALYTICS_SEED_URL cho CSDL thử nghiệm.");
  const client = new Client({ connectionString });
  await client.connect();
  try {
    if (
      (
        await client.query(
          "SELECT 1 FROM pg_namespace WHERE nspname='analytics_demo'",
        )
      ).rowCount
    ) {
      console.log("Đã có analytics_demo. Giữ nguyên dữ liệu.");
      return;
    }
    await seedDemo((sql, values) => client.query(sql, values));
    console.log("Đã tạo bộ dữ liệu trong analytics_demo.");
  } finally {
    await client.end();
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
