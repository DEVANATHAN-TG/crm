import fs from "fs";
import path from "path";
import mongoose from "mongoose";

function loadEnvUri(): string | undefined {
  if (process.env.MONGODB_URI) return process.env.MONGODB_URI;

  for (const fileName of [".env.local", ".env"]) {
    const filePath = path.resolve(process.cwd(), fileName);
    if (!fs.existsSync(filePath)) continue;
    const content = fs.readFileSync(filePath, "utf8");
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
      if (key === "MONGODB_URI") return val;
    }
  }
  return undefined;
}

interface DuplicateGroup {
  _id: string;
  count: number;
  ids: string[];
}

async function main(): Promise<void> {
  const uri = loadEnvUri();
  if (!uri) {
    console.error("MONGODB_URI is not defined in environment or .env/.env.local");
    process.exit(1);
  }

  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  if (!db) {
    console.error("Database connection failed");
    process.exit(1);
  }

  const [empDupes, authDupes] = await Promise.all([
    db
      .collection("employees")
      .aggregate<DuplicateGroup>([
        { $group: { _id: { $toLower: "$email" }, count: { $sum: 1 }, ids: { $push: { $toString: "$_id" } } } },
        { $match: { count: { $gt: 1 } } },
      ])
      .toArray(),
    db
      .collection("auth_accounts")
      .aggregate<DuplicateGroup>([
        { $group: { _id: { $toLower: "$email" }, count: { $sum: 1 }, ids: { $push: { $toString: "$_id" } } } },
        { $match: { count: { $gt: 1 } } },
      ])
      .toArray(),
  ]);

  if (empDupes.length === 0 && authDupes.length === 0) {
    console.log("No duplicate emails found across employees or auth_accounts.");
  } else {
    if (empDupes.length > 0) {
      console.log("Duplicate emails in employees:");
      console.table(empDupes);
    }
    if (authDupes.length > 0) {
      console.log("Duplicate emails in auth_accounts:");
      console.table(authDupes);
    }
    process.exitCode = 1;
  }

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
