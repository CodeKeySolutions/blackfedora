#!/usr/bin/env node
// Server-side cache generator - runs during npm run build:cache
// Generates a hash of shared/src/data.ts and stores it in manifest.json

import fs from 'fs';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_FILE = path.join(__dirname, '..', 'shared', 'src', 'data.ts');
const MANIFEST_FILE = path.join(__dirname, '..', 'manifest.json');

console.log('[CACHE] Generating game data manifest...');

try {
  // Read the data.ts file content
  const content = fs.readFileSync(DATA_FILE, 'utf-8');
  
  // Compute SHA-256 hash of the content
  const hash = crypto.createHash('sha256').update(content).digest('hex');
  
  // Get file metadata
  const stats = fs.statSync(DATA_FILE);
  
  // Create manifest entry
  const manifest = {
    version: '1.0.0',
    generatedAt: new Date().toISOString(),
    sourceFile: path.relative(__dirname, DATA_FILE),
    hash: hash,
    data: JSON.stringify({
      exports: ['SEC', 'MIN', 'HOUR', 'DAY', 'MAXEN', 'MAXNE', 'FEE', 'TURF_MIN', 'HALF', 'RAW', 'TR', 'REC'],
      recipeCount: 0
    })
  };
  
  // Write manifest
  fs.writeFileSync(MANIFEST_FILE, JSON.stringify(manifest, null, 2) + '\n');
  
  console.log(`[CACHE] ✓ Manifest generated: ${MANIFEST_FILE}`);
  console.log(`[CACHE] ✓ Hash: ${hash}`);
  console.log(`[CACHE] ✓ Source: ${DATA_FILE}`);
  console.log(`[CACHE] ✓ Size: ${stats.size} bytes`);
  
  // Save hash to server process environment for other services
  process.env.GAME_DATA_HASH = hash;
  
  console.log('[CACHE] Game data cache ready');
  
} catch (error) {
  console.error('[CACHE] ✗ Error:', error.message);
  process.exit(1);
}
