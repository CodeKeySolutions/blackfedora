const SEC = 1e3, MIN = 6e4, HOUR = 36e5, DAY = 864e5;
const MAXEN = 100, MAXNE = 40, FEE = 0.05, TURF_MIN = 25, HALF = 36 * HOUR;
const RAW = {
  scrap: { n: "Scrap Iron", v: 8, ab: "Fe" },
  cloth: { n: "Wool Cloth", v: 8, ab: "Wl" },
  leather: { n: "Leather Scraps", v: 10, ab: "Lt" },
  corn: { n: "Corn Mash", v: 6, ab: "Cm" },
  leaf: { n: "Tobacco Leaf", v: 7, ab: "Tb" },
  herb: { n: "Bitter Herbs", v: 7, ab: "Hb" },
  paper: { n: "Rag Paper", v: 6, ab: "Pp" },
  wood: { n: "Walnut Wood", v: 9, ab: "Wd" },
  brass: { n: "Brass Fittings", v: 16, ab: "Br" }
};
const TR = { smith: "Smithing", tailor: "Tailoring", still: "Distilling", roll: "Cigar Rolling", apoth: "Apothecary", forge: "Forgery" };
const REC = {
  knuckles: { n: "Brass Knuckles", t: "smith", lvl: 1, in: { scrap: 3, brass: 1 }, en: 4, sec: 60, v: 60, slot: "weapon", pow: 8, uses: 30 },
  lockpick: { n: "Lockpick Set", t: "smith", lvl: 1, in: { scrap: 2, brass: 1 }, en: 3, sec: 45, v: 45, slot: "tool", pick: 12, uses: 14 },
  blade: { n: "Switchblade", t: "smith", lvl: 3, in: { scrap: 4, wood: 1, brass: 1 }, en: 5, sec: 120, v: 120, slot: "weapon", pow: 14, uses: 40 },
  revolver: { n: "Snub Revolver", t: "smith", lvl: 5, in: { scrap: 6, wood: 2, brass: 3 }, en: 8, sec: 300, v: 380, slot: "weapon", pow: 26, uses: 60 },
  chopper: { n: "Drum Chopper", t: "smith", lvl: 8, in: { revolver: 1, scrap: 8, wood: 3, brass: 4 }, en: 12, sec: 900, v: 1500, slot: "weapon", pow: 45, uses: 80 },
  suit: { n: "Pinstripe Suit", t: "tailor", lvl: 1, in: { cloth: 5 }, en: 4, sec: 90, v: 70, slot: "style", chm: 6, grd: 2, uses: 70 },
  vest: { n: "Quilted Vest", t: "tailor", lvl: 3, in: { cloth: 4, leather: 4 }, en: 6, sec: 200, v: 150, slot: "armor", grd: 12, uses: 50 },
  overcoat: { n: "Lined Overcoat", t: "tailor", lvl: 7, in: { cloth: 8, leather: 4, brass: 3 }, en: 10, sec: 600, v: 700, slot: "armor", grd: 24, chm: 3, uses: 90 },
  whiskey: { n: "Bathtub Whiskey", t: "still", lvl: 1, in: { corn: 3, herb: 1 }, en: 3, sec: 60, v: 40 },
  rye: { n: "Aged Rye", t: "still", lvl: 4, in: { corn: 6, wood: 2, herb: 1 }, en: 6, sec: 400, v: 190 },
  cigar: { n: "Cheap Cigar", t: "roll", lvl: 1, in: { leaf: 3, paper: 1 }, en: 3, sec: 60, v: 36 },
  havana: { n: "Fine Cigar", t: "roll", lvl: 5, in: { leaf: 6, wood: 1, paper: 1 }, en: 6, sec: 300, v: 150 },
  tonic: { n: "Doc's Tonic", t: "apoth", lvl: 1, in: { herb: 3, paper: 1 }, en: 3, sec: 60, v: 38 },
  salve: { n: "Ward Salve", t: "apoth", lvl: 4, in: { herb: 5, cloth: 2, whiskey: 1 }, en: 6, sec: 300, v: 180 },
  papers: { n: "Forged Papers", t: "forge", lvl: 2, in: { paper: 4, brass: 1 }, en: 4, sec: 150, v: 110, slot: "tool" },
  counterfeit: { n: "Counterfeit Cash", t: "forge", lvl: 1, in: { paper: 5, herb: 1 }, en: 5, sec: 300, v: 150, uses: 1 },
  pistol: { n: "Revolver Pistol", t: "smith", lvl: 6, in: { revolver: 2, scrap: 5, brass: 2 }, en: 10, sec: 300, v: 450, slot: "weapon", pow: 28, uses: 60 },
  id_card: { n: "Official ID", t: "forge", lvl: 5, in: { paper: 5, wood: 1, herb: 1 }, en: 7, sec: 300, v: 200, slot: "tool", pick: 15, uses: 20 },
  permit: { n: "Phony Permit", t: "forge", lvl: 4, in: { paper: 3, brass: 2, leaf: 1 }, en: 5, sec: 300, v: 160 }
};
const USE = {
  whiskey: { cd: "drink", en: 20 },
  rye: { cd: "drink", en: 45, ne: 5 },
  cigar: { cd: "smoke", ne: 6 },
  havana: { cd: "smoke", ne: 16 },
  tonic: { cd: "med", hp: 35 },
  salve: { cd: "med", hosp: 40 },
  papers: { jail: 1 },
  permit: { heat: 30 },
  counterfeit: { cd: "use", en: 50 }
};
const CD = { drink: 300, smoke: 240, med: 120 };
const SLOTS = { weapon: "Weapon", armor: "Armor", style: "Style", tool: "Tool" };
const DIST = {
  docks: { n: "The Docks", drops: [["scrap", 45], ["brass", 20], ["cloth", 20], ["wood", 15]], tx: "Cranes, crates and men who count twice." },
  yards: { n: "Stockyards", drops: [["leather", 45], ["herb", 20], ["corn", 20], ["scrap", 15]], tx: "Hides, hooves and cheap herbs." },
  quarter: { n: "Old Quarter", drops: [["cloth", 35], ["paper", 35], ["leaf", 15], ["brass", 15]], tx: "Tailors, printers, and shuttered doors." },
  rail: { n: "Rail Yards", drops: [["scrap", 40], ["wood", 30], ["brass", 15], ["leather", 15]], tx: "Freight cars nobody signed for." },
  market: { n: "Market Row", drops: [["herb", 30], ["leaf", 30], ["corn", 25], ["paper", 15]], tx: "Stalls, shouting, and short weights." },
  river: { n: "Riverside Flats", drops: [["corn", 40], ["herb", 30], ["leaf", 20], ["leather", 10]], tx: "Cornfields down to the mud." }
};
const CRIMES = [
  { id: "pick", n: "Pickpocket the theatre queue", ne: 1, lvl: 1, base: 0.8, cash: [18, 60], xp: 3, heat: 2, jail: [2, 5] },
  { id: "shake", n: "Lean on a shopkeeper", ne: 3, lvl: 1, base: 0.64, cash: [85, 210], xp: 8, heat: 5, jail: [4, 9] },
  { id: "burg", n: "Burgle a townhouse", ne: 4, lvl: 2, base: 0.5, cash: [150, 460], xp: 12, heat: 8, jail: [6, 14], tool: 1, tx: "A lockpick set helps and wears." },
  { id: "boot", n: "Bootleg delivery", ne: 6, lvl: 2, base: 0.75, cash: [60, 100], xp: 14, heat: 6, jail: [8, 16], need: { whiskey: 3 }, mult: 1.7, tx: "Pays for the whiskey you carry. Quality counts." },
  { id: "smoke", n: "Cigar-box racket", ne: 5, lvl: 3, base: 0.75, cash: [50, 90], xp: 12, heat: 5, jail: [6, 12], need: { cigar: 4 }, mult: 1.7, tx: "Pays for the cigars you carry." },
  { id: "ware", n: "Hit a warehouse", ne: 12, lvl: 4, base: 0.42, cash: [1100, 2800], xp: 40, heat: 18, jail: [15, 35], gear: { weapon: 8 }, tool: 1, tx: "Needs a weapon and a lockpick set equipped." },
  { id: "bank", n: "Crack a bank vault", ne: 25, lvl: 8, base: 0.33, cash: [6e3, 15e3], xp: 120, heat: 35, jail: [30, 70], gear: { weapon: 20 }, tool: 1, need: { papers: 1 }, mult: 2, tx: "Needs a serious weapon, a lockpick set and forged papers." }
];
const GOLD_PACKS = {
  pouch: { n: "Pouch of Gold", gold: 100, cents: 199 },
  case: { n: "Cigar Case of Gold", gold: 550, cents: 999, tag: "10% extra" },
  vault: { n: "Strongbox of Gold", gold: 1200, cents: 1999, tag: "20% extra" },
  safe: { n: "Bank Safe of Gold", gold: 3250, cents: 4999, tag: "30% extra" }
};
const GOLD_HOLD = 14 * DAY;
const GOLD_FEE = 0.1;
const TITLES = {
  accountant: "The Accountant",
  silk: "Silk Glove",
  owl: "Night Owl",
  royal: "Dockside Royalty",
  money: "Old Money",
  undertaker: "The Undertaker",
  ghost: "The Ghost",
  cheese: "The Big Cheese",
  beta: "Beta Tester",
  founder: "Founding Member"
};
const STORE_ITEMS = {
  gild: { n: "Gilded Name", gold: 400, kind: "cosmetic", tx: "Your name is printed in gold leaf on the player list, the ranks and street talk. Yours for good." },
  ...Object.fromEntries(Object.entries(TITLES).map(([k, n]) => ["t_" + k, { n: "Title: " + n, gold: 150, kind: "cosmetic", tx: "Shown under your name for everyone to see. Owned for good; switch between your titles any time." }])),
  papers: { n: "New Papers", gold: 250, kind: "service", tx: "Change your alias. Family rolls and the wire use the new name from now on." },
  lawyer: { n: "Mouthpiece", gold: 30, kind: "service", tx: "A sharp lawyer walks you out of jail right now." },
  doctor: { n: "House Call", gold: 30, kind: "service", tx: "A private doctor discharges you from hospital at half life." }
};
STORE_ITEMS["t_beta"].tx = "A special title for beta testers. You can switch between your titles any time.";
STORE_ITEMS["t_beta"].gold = 0;
STORE_ITEMS["t_founder"].tx = "A special title for the city founders. You can switch between your titles any time.";
STORE_ITEMS["t_founder"].gold = 80;
export {
  CD,
  CRIMES,
  DAY,
  DIST,
  FEE,
  GOLD_FEE,
  GOLD_HOLD,
  GOLD_PACKS,
  HALF,
  HOUR,
  MAXEN,
  MAXNE,
  MIN,
  RAW,
  REC,
  SEC,
  SLOTS,
  STORE_ITEMS,
  TITLES,
  TR,
  TURF_MIN,
  USE
};
