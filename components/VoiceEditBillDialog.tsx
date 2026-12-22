'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import CloseIcon from '@mui/icons-material/Close';
import KeyboardVoiceIcon from '@mui/icons-material/KeyboardVoice';
import { supabase } from '@/lib/supabase';
import { useLanguage } from '@/contexts/LanguageContext';
import MrpNote from '@/components/MrpNote';
import VoiceCommandBar from '@/components/VoiceCommandBar';
import ManualMenuPicker from '@/components/ManualMenuPicker';
import {
  applyOperations,
  getCurrentItemsForPrompt,
  getLineSubtotal,
  getOrderChange,
  getPreviewSummary,
  PreviewOrder,
  toPreviewOrders,
  VoiceMenuItem,
  VoiceOperation,
} from '@/lib/voiceOrder';

interface VoiceEditBillDialogProps {
  open: boolean;
  tableNumber: string | number | null; // null is the Admin Order bill
  onClose: () => void;
  onCommitted: () => void;
}

// Same scope as the unsettled bills on the Live Orders page
async function fetchBillOrders(tableNumber: string | number | null) {
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  let query = supabase
    .from('orders')
    .select('*, order_items (*, menu_items (is_mrp))')
    .neq('status', 'paid')
    .gte('created_at', sevenDaysAgo.toISOString());
  query = tableNumber === null ? query.is('table_number', null) : query.eq('table_number', tableNumber);

  const { data, error } = await query;
  if (error) throw error;
  return toPreviewOrders(data || []);
}

// Detects orders changed by someone else while the preview was open
const fingerprint = (orders: PreviewOrder[]) =>
  orders
    .map((o) => `${o.id}:${o.status}:${o.lines.map((l) => `${l.id}x${l.originalQuantity}`).sort().join(',')}`)
    .sort()
    .join('|');

const statusKey = (status: string) => (status === 'bill_requested' ? 'billRequested' : status);

export default function VoiceEditBillDialog({ open, tableNumber, onClose, onCommitted }: VoiceEditBillDialogProps) {
  const { language, t } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [base, setBase] = useState<PreviewOrder[]>([]);
  const [menu, setMenu] = useState<(VoiceMenuItem & { category_id: string | null })[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string; gujarati_name?: string | null }[]>([]);
  const [commands, setCommands] = useState<{ operations: VoiceOperation[]; transcript: string }[]>([]);
  const [applyDiscount, setApplyDiscount] = useState(true);

  const getName = (item: { name: string; gujarati_name?: string | null }) =>
    language === 'gu' && item.gujarati_name ? item.gujarati_name : item.name;

  useEffect(() => {
    if (!open) return;
    setCommands([]);
    setError(null);
    setNotice(null);
    setApplyDiscount(true);
    loadData();
  }, [open, tableNumber]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [orders, menuResult, categoriesResult] = await Promise.all([
        fetchBillOrders(tableNumber),
        supabase
          .from('menu_items')
          .select('id, name, gujarati_name, price, is_mrp, category_id')
          .eq('is_available', true)
          .order('display_order'),
        supabase.from('categories').select('*').order('display_order'),
      ]);
      if (menuResult.error) throw menuResult.error;
      if (categoriesResult.error) throw categoriesResult.error;
      setBase(orders);
      setMenu(menuResult.data || []);
      setCategories(categoriesResult.data || []);
    } catch (err: any) {
      console.error('Error loading bill:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const preview = useMemo(
    () => applyOperations(base, commands.flatMap((c) => c.operations), menu),
    [base, commands, menu]
  );
  const summary = getPreviewSummary(preview, applyDiscount);
  const originalSummary = getPreviewSummary(base, applyDiscount);
  const hasChanges = preview.some((order) => getOrderChange(order) !== 'unchanged');

  const addCommand = (operations: VoiceOperation[], transcript: string) =>
    setCommands([...commands, { operations, transcript }]);

  const getBillQuantity = (menuItemId: string) =>
    preview.reduce(
      (sum, order) => sum + order.lines.filter((l) => l.menu_item_id === menuItemId).reduce((s, l) => s + l.quantity, 0),
      0
    );

  // Manual taps go through the same operations as voice, so placement and undo behave the same
  const handleManualChange = (item: VoiceMenuItem, delta: number) =>
    addCommand(
      [{ action: delta > 0 ? 'add' : 'remove', menu_item_id: item.id, quantity: Math.abs(delta) }],
      `${delta > 0 ? '+' : '−'}${Math.abs(delta)} ${getName(item)}`
    );

  const handleCommit = async () => {
    setCommitting(true);
    setError(null);
    setNotice(null);
    try {
      // Re-check the bill; if it changed, rebuild the preview on the latest data instead of overwriting
      const latest = await fetchBillOrders(tableNumber);
      if (fingerprint(latest) !== fingerprint(base)) {
        setBase(latest);
        setNotice(t('voice.billChanged'));
        return;
      }

      for (const order of preview) {
        const change = getOrderChange(order);
        if (change === 'unchanged') continue;

        if (change === 'new') {
          const subtotal = getLineSubtotal(order);
          const { data: created, error: orderError } = await supabase
            .from('orders')
            .insert({
              table_number: tableNumber,
              status: 'confirmed', // Same as admin-created orders
              subtotal,
              tax: 0,
              total: subtotal, // No discount at order level - discounts only apply to bills
            })
            .select()
            .single();
          if (orderError) throw orderError;

          const { error: itemsError } = await supabase.from('order_items').insert(
            order.lines.map((line) => ({
              order_id: created.id,
              menu_item_id: line.menu_item_id,
              name: line.name,
              gujarati_name: line.gujarati_name || null,
              price: line.price,
              quantity: line.quantity,
              special_instructions: line.special_instructions,
            }))
          );
          if (itemsError) throw itemsError;
          continue;
        }

        if (change === 'removed') {
          const { error: itemsError } = await supabase.from('order_items').delete().eq('order_id', order.id!);
          if (itemsError) throw itemsError;
          const { error: orderError } = await supabase.from('orders').delete().eq('id', order.id!);
          if (orderError) throw orderError;
          continue;
        }

        // Modified: touch only the lines that changed
        const removedIds = order.lines.filter((l) => l.id && l.quantity === 0).map((l) => l.id!);
        if (removedIds.length > 0) {
          const { error: deleteError } = await supabase.from('order_items').delete().in('id', removedIds);
          if (deleteError) throw deleteError;
        }
        for (const line of order.lines.filter((l) => l.id && l.quantity > 0 && l.quantity !== l.originalQuantity)) {
          const { error: updateError } = await supabase
            .from('order_items')
            .update({ quantity: line.quantity })
            .eq('id', line.id!);
          if (updateError) throw updateError;
        }
        const newLines = order.lines.filter((l) => !l.id && l.quantity > 0);
        if (newLines.length > 0) {
          const { error: insertError } = await supabase.from('order_items').insert(
            newLines.map((line) => ({
              order_id: order.id,
              menu_item_id: line.menu_item_id,
              name: line.name,
              gujarati_name: line.gujarati_name || null,
              price: line.price,
              quantity: line.quantity,
              special_instructions: line.special_instructions,
            }))
          );
          if (insertError) throw insertError;
        }
        const subtotal = getLineSubtotal(order);
        const { error: orderError } = await supabase
          .from('orders')
          .update({ subtotal, total: subtotal, updated_at: new Date().toISOString() })
          .eq('id', order.id!);
        if (orderError) throw orderError;
      }

      onCommitted();
    } catch (err: any) {
      console.error('Error committing voice changes:', err);
      setError(err.message || t('voice.commitFailed'));
      // Some writes may have landed; reload so the preview reflects the DB
      setCommands([]);
      loadData();
    } finally {
      setCommitting(false);
    }
  };

  const changeChip = (order: PreviewOrder) => {
    const change = getOrderChange(order);
    if (change === 'new') return <Chip size="small" color="success" label={t('voice.newOrder')} />;
    if (change === 'modified') return <Chip size="small" color="warning" label={t('voice.edited')} />;
    if (change === 'removed') return <Chip size="small" color="error" label={t('voice.orderRemoved')} />;
    return null;
  };

  const billLabel = tableNumber === null ? t('adminOrder.adminOrder') : `${t('table.number')} ${tableNumber}`;

  return (
    <Dialog open={open} onClose={committing ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Box display="flex" justifyContent="space-between" alignItems="center">
          <Box display="flex" alignItems="center" gap={1}>
            <KeyboardVoiceIcon />
            <Typography variant="h6" fontWeight={700}>
              {t('voice.editBill')} · {billLabel}
            </Typography>
          </Box>
          <IconButton onClick={onClose} size="small" disabled={committing}>
            <CloseIcon />
          </IconButton>
        </Box>
      </DialogTitle>

      <DialogContent dividers>
        {loading ? (
          <Box display="flex" justifyContent="center" py={4}>
            <CircularProgress />
          </Box>
        ) : (
          <>
            <VoiceCommandBar
              menu={menu}
              currentItems={getCurrentItemsForPrompt(preview)}
              commands={commands.map((c) => c.transcript)}
              onOperations={addCommand}
              onUndo={() => setCommands(commands.slice(0, -1))}
              disabled={committing}
            />

            <ManualMenuPicker
              categories={categories}
              menuItems={menu}
              getQuantity={getBillQuantity}
              onChange={handleManualChange}
              disabled={committing}
            />

            {notice && (
              <Alert severity="info" sx={{ mb: 2 }} onClose={() => setNotice(null)}>
                {notice}
              </Alert>
            )}

            {hasChanges && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                {t('voice.previewNotSaved')}
              </Alert>
            )}

            {preview.length === 0 && (
              <Alert severity="info" sx={{ mb: 2 }}>
                {t('voice.emptyBill')}
              </Alert>
            )}

            {preview.map((order) => {
              const change = getOrderChange(order);
              return (
                <Card
                  key={order.key}
                  variant="outlined"
                  sx={{
                    mb: 1.5,
                    borderColor: change === 'new' ? 'success.main' : change === 'modified' ? 'warning.main' : change === 'removed' ? 'error.main' : undefined,
                    opacity: change === 'removed' ? 0.7 : 1,
                  }}
                >
                  <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1, flexWrap: 'wrap' }}>
                      <Typography variant="subtitle2" fontWeight={700}>
                        {t('voice.orderNumber')} #{order.orderNumber}
                      </Typography>
                      {order.status && <Chip size="small" variant="outlined" label={t(`status.${statusKey(order.status)}`)} />}
                      {changeChip(order)}
                    </Box>
                    {order.lines.map((line) => {
                      const removed = line.quantity === 0;
                      const added = line.originalQuantity === 0;
                      const changed = !added && line.quantity !== line.originalQuantity;
                      return (
                        <Box
                          key={line.key}
                          sx={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: 1,
                            py: 0.5,
                            px: 0.5,
                            borderRadius: 1,
                            bgcolor: (theme) =>
                              added ? alpha(theme.palette.success.main, 0.1) : changed ? alpha(theme.palette.warning.main, 0.12) : undefined,
                            color: removed ? 'error.main' : undefined,
                            textDecoration: removed ? 'line-through' : undefined,
                          }}
                        >
                          <Box sx={{ flex: 1 }}>
                            <Typography variant="body2" fontWeight={added || changed ? 700 : 400}>
                              {getName(line)}
                            </Typography>
                            {line.special_instructions && (
                              <Typography variant="caption" color="text.secondary">
                                {t('liveOrders.note')}: {line.special_instructions}
                              </Typography>
                            )}
                            {line.is_mrp && <MrpNote />}
                          </Box>
                          <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>
                            {changed || removed ? `${line.originalQuantity} → ${line.quantity}` : line.quantity} × ₹{line.price.toFixed(2)}
                          </Typography>
                          <Typography variant="body2" fontWeight={600} sx={{ minWidth: 72, textAlign: 'right' }}>
                            ₹{(line.price * line.quantity).toFixed(2)}
                          </Typography>
                        </Box>
                      );
                    })}
                  </CardContent>
                </Card>
              );
            })}

            <Divider sx={{ my: 2 }} />

            {/* Bill summary - same calculation as Settle Bill */}
            <Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                <Typography variant="body2">{t('bill.subtotal')}</Typography>
                <Typography variant="body2">₹{summary.subtotal.toFixed(2)}</Typography>
              </Box>
              <FormControlLabel
                control={<Checkbox checked={applyDiscount} onChange={(e) => setApplyDiscount(e.target.checked)} />}
                label={t('orderEdit.applyDiscount')}
              />
              {summary.mrpAmount > 0 && (
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="body2" color="text.secondary">{t('mrp.itemsExcluded')}</Typography>
                  <Typography variant="body2" color="text.secondary">₹{summary.mrpAmount.toFixed(2)}</Typography>
                </Box>
              )}
              {applyDiscount && (
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="body2" color="success.main" fontWeight={600}>{t('liveOrders.appDiscount')}</Typography>
                  <Typography variant="body2" color="success.main" fontWeight={600}>- ₹{summary.discount.toFixed(2)}</Typography>
                </Box>
              )}
              <Divider sx={{ my: 1 }} />
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <Typography variant="h6" fontWeight={700}>{t('liveOrders.finalAmount')}</Typography>
                <Box sx={{ textAlign: 'right' }}>
                  {hasChanges && (
                    <Typography variant="body2" color="text.secondary" sx={{ textDecoration: 'line-through' }}>
                      ₹{originalSummary.total.toFixed(2)}
                    </Typography>
                  )}
                  <Typography variant="h6" fontWeight={700} color="primary">₹{summary.total.toFixed(2)}</Typography>
                </Box>
              </Box>
            </Box>

            {error && (
              <Alert severity="error" sx={{ mt: 2 }}>
                {error}
              </Alert>
            )}
          </>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose} disabled={committing}>
          {t('common.cancel')}
        </Button>
        <Button variant="contained" onClick={handleCommit} disabled={committing || loading || !hasChanges}>
          {committing ? <CircularProgress size={24} /> : t('voice.commit')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
