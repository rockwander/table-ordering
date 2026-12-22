import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { CurrentItem, parseVoiceCommand, warmVoiceCache } from '@/lib/voiceOrderAi';

const MAX_AUDIO_BYTES = 5 * 1024 * 1024;
const MENU_CACHE_MS = 60000;

type MenuRow = { id: string; name: string; gujarati_name: string | null };

// Menu kept in memory briefly so most commands skip a database round trip.
// Order is fixed (name, then id) so the Gemini prompt stays identical and its cache keeps hitting.
let menuCache: { items: MenuRow[]; loadedAt: number } | null = null;

async function getMenu(): Promise<MenuRow[]> {
  if (menuCache && Date.now() - menuCache.loadedAt < MENU_CACHE_MS) {
    return menuCache.items;
  }
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  const { data, error } = await supabase
    .from('menu_items')
    .select('id, name, gujarati_name')
    .eq('is_available', true)
    .order('name')
    .order('id');
  if (error || !data) throw error || new Error('Failed to load menu');
  menuCache = { items: data, loadedAt: Date.now() };
  return data;
}

export async function POST(request: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'GEMINI_API_KEY is not configured' }, { status: 500 });
  }

  // Only signed-in staff can use this route
  const authHeader = request.headers.get('authorization');
  if (!authHeader) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: { audio?: string; mimeType?: string; text?: string; currentItems?: CurrentItem[]; warmup?: boolean };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  const text = body.text?.trim() || null;
  if (!body.warmup && !text && !body.audio) {
    return NextResponse.json({ error: 'Audio or text is required' }, { status: 400 });
  }
  if (body.audio && body.audio.length * 0.75 > MAX_AUDIO_BYTES) {
    return NextResponse.json({ error: 'Recording is too long' }, { status: 413 });
  }

  // Check the user and load the menu at the same time
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { headers: { Authorization: authHeader } } }
  );
  const [userResult, menuResult] = await Promise.allSettled([
    supabase.auth.getUser(authHeader.replace(/^Bearer\s+/i, '')),
    getMenu(),
  ]);
  if (userResult.status !== 'fulfilled' || !userResult.value.data.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (menuResult.status !== 'fulfilled') {
    console.error('Failed to load menu:', menuResult.reason);
    return NextResponse.json({ error: 'Failed to load menu' }, { status: 500 });
  }

  // Sent when a voice dialog opens: loads the menu and Gemini cache before the first command
  if (body.warmup) {
    await warmVoiceCache(apiKey, menuResult.value);
    return NextResponse.json({ ok: true });
  }

  try {
    const result = await parseVoiceCommand({
      apiKey,
      menu: menuResult.value,
      currentItems: body.currentItems || [],
      text,
      audio: body.audio,
      mimeType: body.mimeType,
    });
    return NextResponse.json(result);
  } catch (err) {
    console.error('Voice command parse failed:', err);
    return NextResponse.json({ error: 'Could not understand the command' }, { status: 502 });
  }
}
