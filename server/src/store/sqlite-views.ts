import type { DatabaseSync } from 'node:sqlite';

// The game stores every collection as JSON rows in one `docs` table (see types.ts). These views lay each
// collection out as a normal table with named columns and readable dates, for browsing the file in a
// tool such as DB Browser for SQLite. The game never reads them. They are rebuilt on every start.
const j = (path: string, alias = 'd') => `json_extract(${alias}.data,'$.${path}')`;

/** Millisecond timestamp to 'YYYY-MM-DD HH:MM:SS' (UTC); 0 or missing becomes NULL. */
const at = (path: string, alias = 'd') => `datetime(nullif(${j(path, alias)},0)/1000,'unixepoch')`;

const from = (coll: string, alias = 'd') => `FROM docs ${alias} WHERE ${alias}.coll='${coll}'`;

const playerName = (idExpr: string) =>
  `(SELECT ${j('name', 'p')} FROM docs p WHERE p.coll='pub' AND p.id=${idExpr})`;

const VIEWS: Record<string, string> = {
  store_purchases: `SELECT d.id AS purchase_id, ${at('ts')} AS started, ${at('paid')} AS paid_at, ${j('st')} AS status, ${j('mode')} AS mode,
      ${j('un')} AS player, ${j('pack')} AS pack, ${j('gold')} AS gold, ${j('cents')} / 100.0 AS price, upper(${j('cur')}) AS currency,
      ${j('rcents')} / 100.0 AS refunded, ${j('rgold')} AS gold_taken_back, ${j('email')} AS email,
      ${j('sid')} AS stripe_session, ${j('pi')} AS stripe_payment, ${j('uid')} AS player_id
    ${from('purchases')}`,
  gold_market: `SELECT d.id AS listing_id, ${j('sn')} AS seller, ${j('n')} AS gold, ${j('p')} AS price_each, ${at('ts')} AS listed,
      ${j('sid')} AS seller_id
    ${from('goldmkt')}`,
  gold_log: `SELECT ${at('ts')} AS at, ${playerName(j('uid'))} AS player, ${j('d')} AS change, ${j('bal')} AS balance, ${j('why')} AS reason,
      ${j('uid')} AS player_id
    ${from('gold')}`,
  accounts: `SELECT d.id AS username, ${j('username')} AS display_username, ${j('uid')} AS player_id,
      ${playerName(j('uid'))} AS character,
      coalesce((SELECT group_concat(r.value, ', ') FROM json_each(d.data,'$.roles') r), '') AS roles,
      ${j('email')} AS email, ${j('verifiedEmail')} AS verified_email, ${j('booze')} AS booze,
      ${j('createdDate')} AS created, ${j('lastLogin')} AS last_login
    ${from('accounts')}`,
  players: `SELECT d.id AS player_id, ${j('name')} AS name,
      (SELECT ${j('username', 'o')} FROM docs o WHERE o.coll='accountOwners' AND o.id=d.id) AS username,
      ${j('lvl', 'pb')} AS level, ${j('cash')} AS cash, ${j('bank')} AS bank, coalesce(${j('gold')},0) AS gold, ${j('nw', 'pb')} AS net_worth, ${j('xp')} AS xp,
      ${j('en')} AS energy, ${j('ne')} AS nerve, ${j('hp')} AS life, ${j('heat')} AS heat, ${j('dist')} AS district,
      ${j('ft', 'pb')} AS family_tag, ${j('st.made')} AS crafted, ${j('st.sold')} AS sold, ${j('st.crimes')} AS crimes,
      ${j('st.wins')} AS fights_won, ${at('jail')} AS jailed_until, ${at('hosp')} AS hospital_until,
      ${at('created')} AS joined, ${at('seen')} AS last_seen
    FROM docs d LEFT JOIN docs pb ON pb.coll='pub' AND pb.id=d.id WHERE d.coll='players'`,
  families: `SELECT d.id AS family_id, ${j('name')} AS name, ${j('tag')} AS tag, ${j('dn')} AS don, ${j('motto')} AS motto,
      (SELECT count(*) FROM docs r WHERE r.coll='roster' AND ${j('fid', 'r')}=d.id AND ${j('st', 'r')}='m') AS members,
      ${at('ts')} AS founded
    ${from('families')}`,
  family_members: `SELECT (SELECT ${j('name', 'f')} FROM docs f WHERE f.coll='families' AND f.id=${j('fid')}) AS family,
      ${j('n')} AS player, ${j('role')} AS role, CASE ${j('st')} WHEN 'm' THEN 'member' ELSE 'applicant' END AS status,
      ${at('ts')} AS since, ${j('fid')} AS family_id, ${j('uid')} AS player_id
    ${from('roster')}`,
  market_listings: `SELECT d.id AS listing_id, ${j('sn')} AS seller, ${j('k')} AS item, ${j('q')} AS quality, ${j('n')} AS quantity,
      ${j('p')} AS price_each, nullif(${j('mn')},'') AS made_by, ${at('ts')} AS listed
    ${from('market')}`,
  buy_orders: `SELECT d.id AS order_id, ${j('rn')} AS buyer, ${j('k')} AS item, ${j('mq')} AS min_quality, ${j('n')} AS quantity,
      ${j('p')} AS price_each, ${at('ts')} AS posted
    ${from('orders')}`,
  bounties: `SELECT d.id AS bounty_id, ${j('tn')} AS target, ${j('pn')} AS posted_by, ${j('amt')} AS amount, ${at('ts')} AS posted
    ${from('bounties')}`,
  turf: `SELECT ${j('d')} AS district, ${playerName(j('uid'))} AS player,
      (SELECT ${j('name', 'f')} FROM docs f WHERE f.coll='families' AND f.id=${j('fid')}) AS family,
      ${j('p')} AS points, ${at('t')} AS updated
    ${from('turf')}`,
  wire_feed: `SELECT ${at('ts')} AS at, ${j('k')} AS kind, ${j('x')} AS text ${from('feed')}`,
  chat: `SELECT d.id AS message_id, ${at('ts')} AS at, ${j('n')} AS player, nullif(${j('t')},'') AS family_tag, ${j('x')} AS message
    ${from('chat')}`,
  sessions: `SELECT ${playerName(j('uid'))} AS player, ${j('uid')} AS player_id, ${at('expires')} AS expires ${from('auth')}`,
  bans_and_mutes: `SELECT ${playerName('d.id')} AS player, k.key AS kind,
      CASE WHEN json_extract(k.value,'$.until') = 0 THEN 'permanent' ELSE datetime(json_extract(k.value,'$.until')/1000,'unixepoch') END AS until,
      json_extract(k.value,'$.reason') AS reason, json_extract(k.value,'$.byn') AS by_staff,
      datetime(json_extract(k.value,'$.ts')/1000,'unixepoch') AS since, d.id AS player_id
    FROM docs d, json_each(d.data) k WHERE d.coll='sanctions'`,
  reports: `SELECT d.id AS report_id, ${at('ts')} AS at, ${j('st')} AS status, ${j('tn')} AS reported, ${j('byn')} AS reported_by,
      ${j('why')} AS what_happened, nullif(${j('text')},'') AS message, ${j('cbn')} AS closed_by, ${j('note')} AS staff_note, ${at('cts')} AS closed_at
    ${from('reports')}`,
  news: `SELECT d.id AS article_id, ${at('ts')} AS published, ${j('byn')} AS reporter, ${j('title')} AS headline, ${j('body')} AS article
    ${from('news')}`,
  deaths: `SELECT ${at('ts')} AS at, ${j('n')} AS victim, CASE ${j('k')} WHEN 'mug' THEN 'mugged' WHEN 'fight' THEN 'beaten back' ELSE 'botched job' END AS how,
      nullif(${j('byn')},'') AS by_player, nullif(${j('w')},'') AS weapon, nullif(${j('x')},'') AS job
    ${from('deaths')}`,
  word_filter: `SELECT w.value AS word FROM docs d, json_each(d.data,'$.words') w WHERE d.coll='settings' AND d.id='filter'`,
  trade_history: `SELECT d.id AS trade_id, ${at('ts')} AS at, ${j('k')} AS kind, ${j('x')} AS what,
      CASE WHEN ${j('undone')} IS NULL THEN NULL ELSE ${j('undone.byn')} || ' (' || ${j('undone.note')} || ')' END AS reversed_by
    ${from('ledger')}`,
  addresses: `SELECT ${j('ip')} AS address, ${playerName(j('uid'))} AS player, ${at('first')} AS first_seen, ${at('last')} AS last_seen,
      (SELECT count(*) - 1 FROM docs o WHERE o.coll='ips' AND ${j('ip', 'o')}=${j('ip')}) AS other_players, ${j('uid')} AS player_id
    ${from('ips')}`,
  banned_addresses: `SELECT d.id AS address, ${j('reason')} AS reason, ${j('byn')} AS by_staff, ${at('ts')} AS since ${from('ipbans')}`,
  mod_log: `SELECT ${at('ts')} AS at, ${j('byn')} AS staff, ${j('a')} AS action, ${j('tn')} AS target, ${j('reason')} AS reason,
      nullif(${j('detail')},'') AS detail
    ${from('modlog')}`,
};

export function createReadableViews(db: DatabaseSync) {
  db.exec(
    Object.entries(VIEWS)
      .map(([name, body]) => `DROP VIEW IF EXISTS ${name}; CREATE VIEW ${name} AS ${body};`)
      .join('\n'),
  );
  // Editing the roles column in the accounts view writes the list back to the account (comma separated).
  db.exec(`DROP TRIGGER IF EXISTS accounts_edit_roles;
    CREATE TRIGGER accounts_edit_roles INSTEAD OF UPDATE OF roles ON accounts BEGIN
      UPDATE docs SET data = json_set(data, '$.roles', json(CASE WHEN trim(coalesce(NEW.roles,'')) = '' THEN '[]'
        ELSE '["' || replace(replace(trim(NEW.roles), ' ', ''), ',', '","') || '"]' END))
      WHERE coll = 'accounts' AND id = OLD.username;
    END;`);
}
