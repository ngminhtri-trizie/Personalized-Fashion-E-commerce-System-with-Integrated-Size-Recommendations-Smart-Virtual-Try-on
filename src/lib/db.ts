import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("Thiếu DATABASE_URL");
}

// PGlite shares one backend across connections. Serialize preview queries
// through one pool, including queries from separate Next.js bundles.
const runtime = globalThis as typeof globalThis & { previewPool?: Pool };
export const db =
  process.env.ANALYTICS_PREVIEW === "1"
    ? (runtime.previewPool ??= new Pool({ connectionString, max: 1 }))
    : new Pool({ connectionString });
