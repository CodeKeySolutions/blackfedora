import type { Tx } from './store/types.ts';

/** What the word filter blocks. Stored in the `settings` collection as `filter`; admins edit it from the Mod tab. */
export interface FilterSettings {
  words: string[];
  links: boolean;
}

export const DEFAULT_WORDS = [
  'fuck',
  'fucker',
  'fucking',
  'motherfucker',
  'shit',
  'bitch',
  'cunt',
  'dick',
  'cock',
  'pussy',
  'whore',
  'slut',
  'bastard',
  'asshole',
  'nigger',
  'nigga',
  'faggot',
  'fag',
  'retard',
  'kike',
  'spic',
  'chink',
  'tranny',
];

const LEET: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
};

/** Lower case, common number/symbol swaps undone, everything but letters dropped: "Sh1t!" -> "shit". */
export const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[013457@$]/g, (ch) => LEET[ch])
    .replace(/[^a-z]/g, '');

export function parseWords(text: unknown): string[] {
  return [
    ...new Set(
      String(text || '')
        .split(/[\s,]+/)
        .map(normalize)
        .filter((w) => w.length >= 2),
    ),
  ]
    .slice(0, 500)
    .sort();
}

export async function filterSettings(transaction: Tx): Promise<FilterSettings> {
  const s = await transaction.get<FilterSettings>('settings', 'filter');
  return s
    ? { words: s.words || [], links: s.links !== false }
    : { words: DEFAULT_WORDS, links: true };
}

const LINK =
  /(https?:\/\/|www\.|discord\.gg|\b[a-z0-9-]+\.(com|net|org|gg|io|xyz|ru|ly|me|co|tv|link|app)\b)/i;

const TOKEN = /[\p{L}\p{N}@$]+/gu;

/** Street talk: blocked words are masked ("f***"), links are refused. */
export function cleanChat(
  text: string,
  s: FilterSettings,
):
  | {
      text: string;
    }
  | {
      error: string;
    } {
  if (s.links && LINK.test(text)) return { error: 'Links are not allowed in street talk.' };
  const words = new Set(s.words);
  return {
    text: text.replace(TOKEN, (tok) =>
      words.has(normalize(tok)) ? tok[0] + '*'.repeat(tok.length - 1) : tok,
    ),
  };
}

/** Names and mottos: refused if any word is blocked, or the whole name spells a blocked word of five letters or more. */
export function blockedName(text: string, s: FilterSettings): boolean {
  const words = new Set(s.words);
  const whole = normalize(text);
  if ((text.match(TOKEN) || []).some((tok) => words.has(normalize(tok)))) return true;
  return s.words.some((w) => w.length >= 5 && whole.includes(w));
}
