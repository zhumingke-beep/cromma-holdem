import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPokerServer } from './server.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3888);
const DATA_DIR = process.env.DATA_DIR ?? path.resolve(__dirname, '../data');

const { server, shutdown } = createPokerServer(DATA_DIR);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n[Cromma Hold'em Server] Listening on http://127.0.0.1:${PORT}`);
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const iface of list ?? []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        console.log(`  LAN / Mobile URL: http://${iface.address}:${PORT}`);
      }
    }
  }
});

let shuttingDown = false;
const onSignal = (sig: string) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n[Cromma Hold'em Server] Received ${sig}, flushing data and shutting down...`);
  void shutdown().finally(() => process.exit(0));
};

process.on('SIGTERM', () => onSignal('SIGTERM'));
process.on('SIGINT', () => onSignal('SIGINT'));
