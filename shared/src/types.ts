// Shared types. Only erasable TypeScript syntax is used (no enums), so Node can run these files directly.

export type Slot = 'weapon' | 'armor' | 'style' | 'tool';
export type CombatApproach = 'assault' | 'ambush' | 'intimidation';
export type OperationRole = 'muscle' | 'supplies' | 'intel';

export interface RawMat { n: string; v: number; ab: string }
export interface Recipe {
  n: string; t: string; lvl: number; in: Record<string, number>; en: number; sec: number; v: number;
  slot?: Slot; pow?: number; pick?: number; grd?: number; chm?: number; uses?: number;
}
export interface UseEffect { cd?: string; en?: number; ne?: number; hp?: number; hosp?: number; jail?: number; heat?: number }
export interface Dist { n: string; drops: [string, number][]; tx: string }
export interface Crime {
  id: string; n: string; ne: number; lvl: number; base: number; cash: [number, number]; xp: number; heat: number;
  jail: [number, number]; tool?: number; need?: Record<string, number>; mult?: number; gear?: { weapon: number }; tx?: string;
}

/** A stack of identical items. Items made by a player carry that player's id (m) and name (mn). */
export interface Item { k: string; q: number; m: string; mn: string; u: number; n: number }
export type Equipped = Omit<Item, 'n'>;
export interface Job { r: string; n: number; done: number; b: number }
export interface Stats { made: number; sold: number; crimes: number; wins: number; earned: number; bestQ: number; bestK: string; mugged: number }
export interface Result { ok: boolean; msg: string }

/** Everything the server stores about one player. Only the server writes it. */
export interface PlayerState {
  v: number; name: string; created: number; seen: number;
  cash: number; bank: number; xp: number; en: number; ne: number; hp: number; heat: number; t: number;
  sk: Record<string, number>; inv: Item[]; eq: Record<Slot, Equipped | null>; q: Job[];
  jail: number; hosp: number; cd: Record<string, number>; dist: string;
  log: { t: number; x: string }[]; st: Stats; lastHit: Record<string, number>;
  art: string;
  stance?: CombatApproach;
  /** Players whose street talk this player hides. */
  ign?: string[];
  /** Gold: the premium currency bought in the store with real money. Players can sell it to each other on the gold market (glist/gbuy), never through send. */
  gold?: number;
  /** Store cosmetics this player owns for good (store item ids, e.g. 'gild', 't_owl'). */
  perks?: string[];
  /** The store title shown under the player's name ('' or a key of TITLES). */
  title?: string;
  /** Gold bought with money that cannot go on the gold market yet (until = end of the hold, ref = purchase id). */
  gh?: GoldHold[];
  /** Gold frozen by staff or by a chargeback: no selling on the gold market and no buying gold. auto = set by a dispute. */
  gfz?: { why: string; ts: number; by?: string; auto?: boolean };
  /** Recent request ids and their results, so a retried request is never applied twice. */
  idem: Record<string, Result>; idemOrder: string[];
}

/** The part of a player everyone can see. */
export interface PubPlayer {
  name: string; lvl: number; cash: number; nw: number; fam: string; ft: string; made: number; sold: number; wins: number;
  bq: number; bk: string; hosp: number; jail: number; grd: number; joined: number; art: string; seen: number;
  /** Store cosmetics: a gilded name and a title key (see TITLES). */
  gild?: boolean; ttl?: string;
}

export interface GoldHold { g: number; until: number; ref: string }
/** Gold offered on the market for cash. The gold is taken from the seller while it is listed. p is the price per gold. */
export interface GoldListing { sid: string; sn: string; n: number; p: number; ts: number }
/** A bundle of gold sold for real money. Prices are in the smallest unit of the store currency (cents). */
export interface GoldPack { n: string; gold: number; cents: number; tag?: string }
/** Something gold buys. kind 'cosmetic' items are kept for good; 'service' items are used up on purchase. */
export interface StoreItem { n: string; gold: number; kind: 'cosmetic' | 'service'; tx: string }

export interface Listing { sid: string; sn: string; k: string; q: number; m: string; mn: string; u: number; n: number; p: number; ts: number }
export interface Order { rid: string; rn: string; k: string; mq: number; n: number; p: number; ts: number }
export interface Bounty { tid: string; tn: string; pid: string; pn: string; amt: number; ts: number }
export interface Family { name: string; tag: string; don: string; dn: string; ts: number; motto: string; crest: string }
export interface Roster { fid: string; uid: string; st: 'm' | 'p'; role: 'don' | 'cap' | 'sol'; ts: number; n: string }
export interface TurfDoc { d: string; uid: string; fid: string; p: number; t: number; operation?: { start: number; role: OperationRole; actions: number } }
export interface FeedEntry { id?: string; ts: number; k: string; x: string; u: string }
/** An article in the Marrow Bay Ledger, written by a newsagent or staff member. */
export interface NewsPost { id?: string; title: string; body: string; by: string; byn: string; ts: number }
/** Somebody knocked out cold today. k: 'mug' (mugged by `by`), 'fight' (beaten back by `by` while trying to mug them), 'job' (botched the job `x`). */
export interface Death { id?: string; u: string; n: string; k: 'mug' | 'fight' | 'job'; by: string; byn: string; w: string; x: string; ts: number }
export interface ChatMsg { id?: string; u: string; n: string; t: string; x: string; ts: number }

/** Private correspondence. Never included in World or public player profiles. */
export interface PrivateMessage { from: string; to: string; fn: string; tn: string; text: string; ts: number; read: boolean }

/** What a client needs to draw the shared city. */
export interface World {
  players: Record<string, PubPlayer>;
  market: Record<string, Listing>;
  orders: Record<string, Order>;
  bounties: Record<string, Bounty>;
  fams: Record<string, Family>;
  roster: Record<string, Roster>;
  turf: Record<string, TurfDoc>;
  feed: FeedEntry[];
  chat: ChatMsg[];
  news: NewsPost[];
  deaths: Death[];
  goldmkt: Record<string, GoldListing>;
}
export type Topic = keyof World;
