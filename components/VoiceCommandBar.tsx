'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, CircularProgress, IconButton, LinearProgress, TextField, Typography } from '@mui/material';
import MicIcon from '@mui/icons-material/Mic';
import StopIcon from '@mui/icons-material/Stop';
import SendIcon from '@mui/icons-material/Send';
import UndoIcon from '@mui/icons-material/Undo';
import { supabase } from '@/lib/supabase';
import { useLanguage } from '@/contexts/LanguageContext';
import { useVoiceRecorder } from '@/hooks/useVoiceRecorder';
import type { VoiceMenuItem, VoiceOperation, VoiceParseResult, VoiceUnresolved } from '@/lib/voiceOrder';

interface VoiceCommandBarProps {
  menu: VoiceMenuItem[];
  currentItems: { menu_item_id: string; name: string; quantity: number }[];
  commands: string[]; // Transcripts of applied commands, newest last
  onOperations: (operations: VoiceOperation[], transcript: string) => void;
  onUndo: () => void;
  disabled?: boolean;
}

export default function VoiceCommandBar({
  menu,
  currentItems,
  commands,
  onOperations,
  onUndo,
  disabled,
}: VoiceCommandBarProps) {
  const { language, t } = useLanguage();
  const { supported, recording, start, stop } = useVoiceRecorder();
  // Where a spoken command is: preparing the recording, then waiting for the AI
  const [stage, setStage] = useState<'idle' | 'preparing' | 'understanding'>('idle');
  const processing = stage !== 'idle';
  const awaitingRecordingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [unresolved, setUnresolved] = useState<VoiceUnresolved[]>([]);

  const menuById = new Map(menu.map((item) => [item.id, item]));
  const getName = (item: VoiceMenuItem) => (language === 'gu' && item.gujarati_name ? item.gujarati_name : item.name);

  const postVoiceOrder = async (body: object) => {
    const { data: { session } } = await supabase.auth.getSession();
    return fetch('/api/voice-order', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
      },
      body: JSON.stringify(body),
    });
  };

  // Recording stopped (by tap or time limit): show progress while the audio is prepared
  useEffect(() => {
    if (!recording && awaitingRecordingRef.current) setStage('preparing');
  }, [recording]);

  // Warm the server's menu and AI prompt cache while staff are still deciding what to say
  useEffect(() => {
    postVoiceOrder({ warmup: true }).catch(() => {});
  }, []);

  const sendCommand = async (payload: { audio?: string; mimeType?: string; text?: string }) => {
    setStage('understanding');
    setError(null);
    try {
      const response = await postVoiceOrder({ ...payload, currentItems });
      const result: VoiceParseResult & { error?: string } = await response.json();
      if (!response.ok) throw new Error(result.error || 'Voice command failed');

      setUnresolved(result.unresolved);
      if (result.operations.length > 0) {
        onOperations(result.operations, result.transcript);
      } else if (result.unresolved.length === 0) {
        setError(`${t('voice.nothingUnderstood')}${result.transcript ? `: "${result.transcript}"` : ''}`);
      }
    } catch (err: any) {
      console.error('Voice command error:', err);
      setError(err.message || t('voice.failed'));
    } finally {
      setStage('idle');
    }
  };

  const handleMic = async () => {
    if (recording) {
      stop();
      return;
    }
    setError(null);
    try {
      const finished = await start();
      awaitingRecordingRef.current = true;
      const result = await finished;
      awaitingRecordingRef.current = false;
      if ('audio' in result) {
        await sendCommand({ audio: result.audio, mimeType: 'audio/wav' });
      } else {
        setStage('idle');
        setError(t(result.error === 'noSpeech' ? 'voice.noSpeech' : 'voice.noAudio'));
      }
    } catch (err) {
      console.error('Microphone error:', err);
      awaitingRecordingRef.current = false;
      setStage('idle');
      setError(t('voice.micDenied'));
    }
  };

  const handleText = async () => {
    if (!text.trim()) return;
    await sendCommand({ text: text.trim() });
    setText('');
  };

  const pickCandidate = (entry: VoiceUnresolved, menuItemId: string) => {
    onOperations([{ action: 'add', menu_item_id: menuItemId, quantity: entry.quantity }], entry.phrase);
    setUnresolved((prev) => prev.filter((u) => u !== entry));
  };

  const busy = processing || disabled;

  return (
    <Box sx={{ p: 1.5, mb: 2, borderRadius: 2, border: 1, borderColor: recording ? 'error.main' : 'divider' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <IconButton
          onClick={handleMic}
          disabled={!supported || (busy && !recording)}
          title={recording ? t('voice.stop') : t('voice.speak')}
          sx={{
            width: 48,
            height: 48,
            bgcolor: recording ? 'error.main' : 'primary.main',
            color: 'white',
            '&:hover': { bgcolor: recording ? 'error.dark' : 'primary.dark' },
            '&.Mui-disabled': { bgcolor: 'action.disabledBackground' },
          }}
        >
          {processing ? <CircularProgress size={22} color="inherit" /> : recording ? <StopIcon /> : <MicIcon />}
        </IconButton>
        <TextField
          size="small"
          fullWidth
          placeholder={
            recording
              ? t('voice.listening')
              : stage === 'preparing'
                ? t('voice.preparing')
                : stage === 'understanding'
                  ? t('voice.understanding')
                  : t('voice.placeholder')
          }
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !busy && handleText()}
          disabled={busy || recording}
        />
        <IconButton onClick={handleText} disabled={busy || recording || !text.trim()} title={t('voice.send')}>
          <SendIcon />
        </IconButton>
      </Box>

      {processing && <LinearProgress sx={{ mt: 1, borderRadius: 1 }} />}

      {!supported && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
          {t('voice.unsupported')}
        </Typography>
      )}

      {commands.length > 0 && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1 }}>
          <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>
            {t('voice.lastCommand')}: “{commands[commands.length - 1]}” ({commands.length})
          </Typography>
          <Button size="small" startIcon={<UndoIcon />} onClick={onUndo} disabled={busy}>
            {t('voice.undo')}
          </Button>
        </Box>
      )}

      {unresolved.map((entry, index) => (
        <Alert key={index} severity="warning" sx={{ mt: 1 }} onClose={() => setUnresolved((prev) => prev.filter((u) => u !== entry))}>
          <Typography variant="body2">
            {entry.candidates.length > 0 ? t('voice.whichItem') : t('voice.notOnMenu')}: “{entry.phrase}”
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.5 }}>
            {entry.candidates.map((id) => {
              const item = menuById.get(id);
              return item ? (
                <Chip
                  key={id}
                  size="small"
                  label={`${entry.quantity} × ${getName(item)} · ₹${item.price}`}
                  onClick={() => pickCandidate(entry, id)}
                />
              ) : null;
            })}
          </Box>
        </Alert>
      ))}

      {error && (
        <Alert severity="error" sx={{ mt: 1 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
    </Box>
  );
}
