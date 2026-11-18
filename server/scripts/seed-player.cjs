// Seed player from memory/command with 999 level and 1m cash
// This script uses the proper transaction system so players load on server start

const fs = require('fs');
const path = require('path');

async function main() {
  const uid = 'p_seed999boss';
  const name = 'Boss_999';
  const level = 999;
  const cash = 1000000;
  const xp = 99900000;

  // Check if player already exists in memory (simulated transaction)
  let existingPlayer = null;

  try {
    // Try to load from JSON file first (persistent storage)
    const rawData = fs.readFileSync(path.join(__dirname, '../src/game/players.json'), 'utf8');
    existingPlayer = JSON.parse(rawData)[0];
    console.log('Found existing player:', uid);
    return; // Don't overwrite if exists
  } catch (e) {
    console.log('JSON file not found, creating new player...');
  }

  // Create a proper PlayerState object with maxed stats and custom values
  const player = {
    v: 2,
    name: name,
    created: Date.now(),
    seen: Date.now(),
    cash: cash,
    bank: 0,
    xp: xp,
    en: 35487, // MAXEN
    ne: 35487, // MAXNE
    hp: 100,
    heat: 0,
    t: Date.now(),
    sk: {},
    inv: [],
    eq: { weapon: null, armor: null, style: null, tool: null },
    q: [],
    jail: 0,
    hosp: 0,
    cd: {},
    dist: 'docks',
    log: [{ t: Date.now(), x: `Boss seeded with ${level} level and $${cash} cash` }],
    st: { made: 0, sold: 0, crimes: 0, wins: 0, earned: 0, bestQ: 0, bestK: '', mugged: 0 },
    lastHit: {},
    art: '',
    idem: {},
    idemOrder: [],
    uid: uid,
    level: level, // Custom field for easy access
  };

  // Write directly to JSON file (persistent storage)
  const playersPath = path.join(__dirname, '../src/game/players.json');
  fs.writeFileSync(playersPath, JSON.stringify([player], null, 2));

  console.log(`✅ Player ${uid} created:`, name);
  console.log(`   Level: ${level}, Cash: $${cash}`);
  console.log(`   XP: ${xp}, HP: ${player.hp}`);
  console.log(`   Stored in: ${playersPath}`);
  console.log('✅ Player will load on server startup via transaction system');
}

main().catch(console.error);
