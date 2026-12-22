// Gemini call that turns a spoken or typed order command into bill operations

import type { VoiceOperation, VoiceParseResult } from '@/lib/voiceOrder';

const GEMINI_MODEL = 'gemini-3.8-flash';
const MAX_QUANTITY = 50;
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const CACHE_TTL_SECONDS = 3600;

export type CurrentItem = { menu_item_id: string; name: string; quantity: number };

const responseSchema = {
  type: 'OBJECT',
  properties: {
    transcript: { type: 'STRING', description: 'What the speaker said, in the original language and script' },
    operations: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          action: { type: 'STRING', enum: ['add', 'remove', 'set'] },
          item: { type: 'STRING', description: 'Menu item code, e.g. m12' },
          quantity: { type: 'INTEGER', nullable: true },
          note: { type: 'STRING', nullable: true },
        },
        required: ['action', 'item'],
      },
    },
    unresolved: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          phrase: { type: 'STRING' },
          quantity: { type: 'INTEGER' },
          candidates: { type: 'ARRAY', items: { type: 'STRING' } },
        },
        required: ['phrase', 'quantity', 'candidates'],
      },
    },
  },
  required: ['transcript', 'operations', 'unresolved'],
};

type PromptMenuItem = { id: string; name: string; gujarati_name: string | null };

type GeminiOutput = {
  transcript?: string;
  operations?: { action: VoiceOperation['action']; item: string; quantity?: number | null; note?: string | null }[];
  unresolved?: { phrase: string; quantity: number; candidates?: string[] }[];
};

// Items are referred to by short codes (m1, m2, ...) from their menu position instead of UUIDs:
// about half the tokens. Codes are not bare numbers so they can't be confused with quantities.
// Prices are left out; the app prices items itself.
// Instructions and menu come first and stay identical between calls, so Gemini can cache them.
function buildStablePrompt(menu: PromptMenuItem[]) {
  return `You take order commands for Ramani's Cafe, a South Indian cafe in Gujarat.
Staff speak in English, Hindi, Gujarati or a mix (e.g. "be masala dosa add karo", "ek chaas hatao", "दो इडली और").
Convert the command into operations on the bill.

Rules:
- "add": add items. If no quantity is spoken, quantity is null (means 1).
- Quantity is how many of the item are ordered, a small whole number. Words like "less", "ઓછો", "कम" inside a cooking instruction are not quantities.
- "remove": take items off. quantity null means remove that item completely.
- "set": make the bill's total quantity of that item exactly this number ("make dosa 3", "idli 2 kar do").
- Understand number words in all three languages (ek/એક/एक=1, be/બે/दो/do=2, tran/ત્રણ/तीन=3, char/ચાર/चार=4, panch/પાંચ/पांच=5, ...).
- Match spoken names to the menu by meaning, transliteration and common short forms (dosa/dosai/ઢોસા/डोसा, idli/idly, chaas/buttermilk/છાશ, filter coffee/coffee).
- When removing or changing an item, prefer the item already on the bill.
- If one phrase could reasonably be several menu items and the bill doesn't settle it, do NOT guess: put it in "unresolved" with the matching item codes as candidates (best first, at most 5).
- If a phrase matches nothing on the menu, put it in "unresolved" with empty candidates.
- "note" is only for cooking instructions spoken with an add ("less spicy", "no onion"), written in English.
- Only use item codes from the menu below. Ignore anything that is not an order command.

Menu (item code | name | gujarati name):
${menu.map((m, i) => `m${i + 1} | ${m.name} | ${m.gujarati_name || ''}`).join('\n')}`;
}

function buildRequestPrompt(menu: PromptMenuItem[], currentItems: CurrentItem[], text: string | null) {
  const itemCode = new Map(menu.map((m, i) => [m.id, `m${i + 1}`]));
  const onBill = currentItems.filter((i) => itemCode.has(i.menu_item_id));
  return `Items currently on the bill (item code | name | quantity):
${onBill.length ? onBill.map((i) => `${itemCode.get(i.menu_item_id)} | ${i.name} | ${i.quantity}`).join('\n') : '(empty)'}
${text ? `\nTyped command: ${text}` : '\nThe command is in the attached audio.'}`;
}

// Explicit Gemini cache of the instructions + menu, billed at a discount on every call that uses it.
// Kept per server instance and recreated when the menu changes or the cache expires.
let promptCache: { key: string; name: string; expiresAt: number } | null = null;

async function getCachedPromptName(apiKey: string, stablePrompt: string): Promise<string | null> {
  const key = `${GEMINI_MODEL}:${stablePrompt}`;
  // Leave a minute of margin so a cache never expires mid-request
  if (promptCache && promptCache.key === key && promptCache.expiresAt - 60000 > Date.now()) {
    return promptCache.name;
  }
  try {
    const response = await fetch(`${GEMINI_BASE}/cachedContents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        model: `models/${GEMINI_MODEL}`,
        contents: [{ role: 'user', parts: [{ text: stablePrompt }] }],
        ttl: `${CACHE_TTL_SECONDS}s`,
      }),
    });
    if (!response.ok) throw new Error(`${response.status}: ${await response.text()}`);
    const cache = await response.json();
    promptCache = { key, name: cache.name, expiresAt: Date.now() + CACHE_TTL_SECONDS * 1000 };
    return cache.name;
  } catch (err) {
    console.error('Gemini prompt cache unavailable, sending the full prompt:', err);
    promptCache = null;
    return null;
  }
}

// Creates the prompt cache ahead of the first command, so that command doesn't wait for it
export async function warmVoiceCache(apiKey: string, menu: PromptMenuItem[]) {
  await getCachedPromptName(apiKey, buildStablePrompt(menu));
}

async function generate(apiKey: string, contents: object[], cachedContent: string | null) {
  return fetch(`${GEMINI_BASE}/models/${GEMINI_MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      ...(cachedContent ? { cachedContent } : {}),
      contents,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema,
        temperature: 0,
        thinkingConfig: { thinkingLevel: 'low' }, // Keeps voice commands responsive
      },
    }),
  });
}

export async function parseVoiceCommand({
  apiKey,
  menu,
  currentItems,
  text,
  audio,
  mimeType,
}: {
  apiKey: string;
  menu: PromptMenuItem[];
  currentItems: CurrentItem[];
  text: string | null;
  audio?: string;
  mimeType?: string;
}): Promise<VoiceParseResult> {
  const stablePrompt = buildStablePrompt(menu);
  const requestParts: object[] = [{ text: buildRequestPrompt(menu, currentItems, text) }];
  if (!text && audio) {
    requestParts.push({ inline_data: { mime_type: mimeType || 'audio/wav', data: audio } });
  }

  const cacheName = await getCachedPromptName(apiKey, stablePrompt);
  let response = cacheName
    ? await generate(apiKey, [{ role: 'user', parts: requestParts }], cacheName)
    : null;
  // No cache, or it was rejected (e.g. deleted early): send everything in one request
  if (!response?.ok) {
    if (response) {
      console.error('Cached Gemini request failed, retrying without cache:', response.status, await response.text());
      promptCache = null;
    }
    response = await generate(apiKey, [{ role: 'user', parts: [{ text: stablePrompt }, ...requestParts] }], null);
  }
  if (!response.ok) {
    throw new Error(`Gemini error ${response.status}: ${await response.text()}`);
  }

  const data = await response.json();
  const usage = data.usageMetadata;
  console.log(
    `Voice command tokens: input ${usage?.promptTokenCount} (cached ${usage?.cachedContentTokenCount ?? 0}), output ${usage?.candidatesTokenCount}, thinking ${usage?.thoughtsTokenCount ?? 0}`
  );
  const raw = data.candidates?.[0]?.content?.parts?.find((p: { text?: string }) => p.text)?.text;
  const parsed: GeminiOutput = JSON.parse(raw);

  // Guards against glitches like 1e99; null falls back to the action's default
  const validQuantity = (q: number | null | undefined) =>
    typeof q === 'number' && Number.isInteger(q) && q >= 0 && q <= MAX_QUANTITY ? q : null;

  // Map item codes back to menu ids, dropping any code outside the menu
  const idOf = (code: string) => {
    const match = /^m(\d+)$/i.exec(code?.trim() || '');
    return match ? menu[Number(match[1]) - 1]?.id : undefined;
  };
  return {
    transcript: parsed.transcript || text || '',
    operations: (parsed.operations || [])
      .filter((op) => idOf(op.item) && ['add', 'remove', 'set'].includes(op.action))
      .map((op) => ({ action: op.action, menu_item_id: idOf(op.item)!, quantity: validQuantity(op.quantity), note: op.note ?? null })),
    unresolved: (parsed.unresolved || []).map((u) => ({
      phrase: u.phrase,
      quantity: validQuantity(u.quantity) || 1,
      candidates: (u.candidates || []).map(idOf).filter((id): id is string => Boolean(id)).slice(0, 5),
    })),
  };
}
