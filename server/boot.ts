import { bootstrapPersistentDatabase, shutdownPersistentStorage } from './persistence.js';

async function main() {
  try {
    await bootstrapPersistentDatabase();
  } catch (err) {
    console.error('[Boot] Fatal error bootstrapping persistent database:', err);
    process.exit(1);
  }

  // Dynamically import the main Express server AFTER persistent DB is restored to disk
  await import('./index.js');

  const handleSignal = async (sig: string) => {
    console.log(`[Boot] Received ${sig}, flushing database to PostgreSQL...`);
    await shutdownPersistentStorage();
    process.exit(0);
  };

  process.on('SIGTERM', () => {
    void handleSignal('SIGTERM');
  });
  process.on('SIGINT', () => {
    void handleSignal('SIGINT');
  });
}

void main();
