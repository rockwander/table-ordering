// Gemini call that turns a spoken or typed order command into bill operations

import type { VoiceOperation, VoiceParseResult, VoiceUnresolved } from '@/lib/voiceOrder';

const GEMINI_MODEL = 'gemini-3.8-flash';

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
          menu_item_id: { type: 'STRING' },
          quantity: { type: 'INTEGER', nullable: true },
          note: { type: 'STRING', nullable: true },
        },
        required: ['action', 'menu_item_id'],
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

type PromptMenuItem = { id: string; name: string; gujarati_name: string | null; price: number };

function buildPrompt(
  menu: PromptMenuItem[],
  currentItems: CurrentItem[],
  text: string | null
) {
  return `You take order commands for Ramani's Cafe, a South Indian cafe in Gujarat.
Staff speak in English, Hindi, Gujarati or a mix (e.g. "be masala dosa add karo", "ek chaas hatao", "दो इडली और").
Convert the command into operations on the bill.

Rules:
- "add": add items. quantity defaults to 1.
- "remove": take items off. quantity null means remove that item completely.
- "set": make the bill's total quantity of that item exactly this number ("make dosa 3", "idli 2 kar do").
- Understand number words in all three languages (ek/એક/एक=1, be/બે/दो/do=2, tran/ત્રણ/तीन=3, char/ચાર/चार=4, panch/પાંચ/पांच=5, ...).
- Match spoken names to the menu by meaning, transliteration and common short forms (dosa/dosai/ઢોસા/डोसा, idli/idly, chaas/buttermilk/છાશ, filter coffee/coffee).
- When removing or changing an item, prefer the item already on the bill.
- If one phrase could reasonably be several menu items and the bill doesn't settle it, do NOT guess: put it in "unresolved" with the matching menu ids as candidates (best first, at most 5).
- If a phrase matches nothing on the menu, put it in "unresolved" with empty candidates.
- "note" is only for cooking instructions spoken with an add ("less spicy", "no onion"), written in English.
- Only use menu_item_id values from the menu below. Ignore anything that is not an order command.

Menu (id | name | gujarati name | price):
${menu.map((m) => `${m.id} | ${m.name} | ${m.gujarati_name || ''} | ${m.price}`).join('\n')}

Items currently on the bill (menu_item_id | name | quantity):
${currentItems.length ? currentItems.map((i) => `${i.menu_item_id} | ${i.name} | ${i.quantity}`).join('\n') : '(empty)'}
${text ? `\nTyped command: ${text}` : '\nThe command is in the attached audio.'}`;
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
  const parts: object[] = [{ text: buildPrompt(menu, currentItems, text) }];
  if (!text && audio) {
    parts.push({ inline_data: { mime_type: mimeType || 'audio/wav', data: audio } });
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema,
          temperature: 0,
          thinkingConfig: { thinkingLevel: 'low' }, // Keeps voice commands responsive
        },
      }),
    }
  );
  if (!response.ok) {
    throw new Error(`Gemini error ${response.status}: ${await response.text()}`);
  }

  const data = await response.json();
  const raw = data.candidates?.[0]?.content?.parts?.find((p: { text?: string }) => p.text)?.text;
  const parsed = JSON.parse(raw);

  // Keep only ids that exist on the available menu
  const menuIds = new Set(menu.map((m) => m.id));
  return {
    transcript: parsed.transcript || text || '',
    operations: (parsed.operations || []).filter(
      (op: VoiceOperation) => menuIds.has(op.menu_item_id) && ['add', 'remove', 'set'].includes(op.action)
    ),
    unresolved: (parsed.unresolved || []).map((u: VoiceUnresolved) => ({
      phrase: u.phrase,
      quantity: u.quantity > 0 ? u.quantity : 1,
      candidates: (u.candidates || []).filter((id) => menuIds.has(id)).slice(0, 5),
    })),
  };
}
