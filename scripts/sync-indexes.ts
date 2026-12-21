import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../src/server/db/connect';
import * as models from '../src/server/models';

interface SyncableModel {
  collection: { collectionName: string };
  syncIndexes: () => Promise<string[]>;
}

function isSyncableModel(value: unknown): value is SyncableModel {
  return (
    typeof value === 'function' &&
    'syncIndexes' in value &&
    typeof (value as { syncIndexes?: unknown }).syncIndexes === 'function' &&
    'collection' in value
  );
}

async function syncAllIndexes() {
  await connectDB();

  const entries: Array<[string, SyncableModel]> = [];
  for (const [name, value] of Object.entries(models)) {
    if (isSyncableModel(value)) {
      entries.push([name, value]);
    }
  }

  for (const [name, model] of entries) {
    const synced = await model.syncIndexes();
    console.log(
      `[sync-indexes] ${name} (${model.collection.collectionName}):`,
      synced
    );
  }

  await mongoose.disconnect();
  console.log(`[sync-indexes] Completed for ${entries.length} models.`);
}

syncAllIndexes().catch((err) => {
  console.error('[sync-indexes] Failed:', err);
  process.exit(1);
});
