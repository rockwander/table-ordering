import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { CurrentItem, parseVoiceCommand } from '@/lib/voiceOrderAi';

const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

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
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { headers: { Authorization: authHeader } } }
  );
  const { data: { user } } = await supabase.auth.getUser(authHeader.replace(/^Bearer\s+/i, ''));
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: { audio?: string; mimeType?: string; text?: string; currentItems?: CurrentItem[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  const text = body.text?.trim() || null;
  if (!text && !body.audio) {
    return NextResponse.json({ error: 'Audio or text is required' }, { status: 400 });
  }
  if (body.audio && body.audio.length * 0.75 > MAX_AUDIO_BYTES) {
    return NextResponse.json({ error: 'Recording is too long' }, { status: 413 });
  }

  const { data: menu, error: menuError } = await supabase
    .from('menu_items')
    .select('id, name, gujarati_name, price')
    .eq('is_available', true)
    .order('name');
  if (menuError || !menu) {
    return NextResponse.json({ error: 'Failed to load menu' }, { status: 500 });
  }

  try {
    const result = await parseVoiceCommand({
      apiKey,
      menu,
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
