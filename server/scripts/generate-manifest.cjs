#!/usr/bin/env node
// Server manifest generator - creates a hash of shared/src/data.ts
// Run this when data.ts changes to regenerate the manifest

const fs = require('fs');
const crypto = require('crypto');
const path = require('path');

const DATA_FILE = path.join(__dirname, '../..', 'shared', 'src', 'data.ts');
const MANIFEST_FILE = path.join(__dirname, '../..', 'manifest.json');

async function main() {
  console.log('Generating game data manifest...');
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
        recipeCount: 0 // Will count recipes after loading TypeScript AST
      })
    };
    
    // Write manifest
    fs.writeFileSync(MANIFEST_FILE, JSON.stringify(manifest, null, 2) + '\n');
    
    console.log('Manifest generated:', MANIFEST_FILE);
    console.log('Hash:', hash);
    console.log('Source:', DATA_FILE);
    console.log('Size:', stats.size, 'bytes');
    
    // Save hash to server process environment for other services
    process.env.GAME_DATA_HASH = hash;
    
  } catch (error) {
    console.error('Error generating manifest:', error.message);
    process.exit(1);
  }
}

main();
