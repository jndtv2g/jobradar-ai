import { existsSync } from 'node:fs';

// Import this first: the database client reads its address as soon as it loads.
// Next.js loads .env by itself; a plain script must ask. Hosts set variables directly and have no file.
if (existsSync('.env')) process.loadEnvFile('.env');
