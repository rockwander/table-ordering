'use client';

import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  IconButton,
  Chip,
  Divider,
  CircularProgress,
  Alert,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import DeleteIcon from '@mui/icons-material/Delete';
import CloseIcon from '@mui/icons-material/Close';
import { supabase } from '@/lib/supabase';
import { useLanguage } from '@/contexts/LanguageContext';
import MrpNote from '@/components/MrpNote';
import VoiceCommandBar from '@/components/VoiceCommandBar';
import { applyOperations, getCurrentItemsForPrompt, PreviewOrder, VoiceOperation } from '@/lib/voiceOrder';

interface MenuItem {
  id: string;
  name: string;
  gujarati_name?: string | null;
  price: number;
  category_id: string;
  is_available: boolean;
  is_mrp?: boolean;
}

interface Category {
  id: string;
  name: string;
  gujarati_name?: string | null;
}

interface CartItem {
  menuItem: MenuItem;
  quantity: number;
  special_instructions: string;
}

interface CreateAdminOrderDialogProps {
  open: boolean;
  onClose: () => void;
  onOrderCreated: () => void;
}

export default function CreateAdminOrderDialog({
  open,
  onClose,
  onOrderCreated,
}: CreateAdminOrderDialogProps) {
  const { language, t } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Cart snapshots before each voice command, for undo
  const [voiceHistory, setVoiceHistory] = useState<{ cart: CartItem[]; transcript: string }[]>([]);

  // Helper function to get name in current language
  const getName = (item: { name: string; gujarati_name?: string | null }) => {
    if (language === 'gu' && item.gujarati_name) {
      return item.gujarati_name;
    }
    return item.name;
  };

  // Load categories and menu items
  useEffect(() => {
    if (open) {
      fetchData();
    }
  }, [open]);

  const fetchData = async () => {
    setLoading(true);
    try {
      // Fetch categories
      const { data: categoriesData, error: categoriesError } = await supabase
        .from('categories')
        .select('*')
        .order('display_order');

      if (categoriesError) throw categoriesError;

      // Fetch menu items
      const { data: itemsData, error: itemsError } = await supabase
        .from('menu_items')
        .select('*')
        .eq('is_available', true)
        .order('display_order');

      if (itemsError) throw itemsError;

      setCategories(categoriesData || []);
      setMenuItems(itemsData || []);

      // Auto-select first category
      if (categoriesData && categoriesData.length > 0) {
        setSelectedCategory(categoriesData[0].id);
      }
    } catch (err: any) {
      console.error('Error fetching menu data:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const getCartQuantity = (menuItemId: string) =>
    cart.find(item => item.menuItem.id === menuItemId)?.quantity || 0;

  const addToCart = (menuItem: MenuItem) => {
    const existingIndex = cart.findIndex(item => item.menuItem.id === menuItem.id);

    if (existingIndex >= 0) {
      updateQuantity(existingIndex, 1);
    } else {
      setCart([...cart, { menuItem, quantity: 1, special_instructions: '' }]);
    }
  };

  // Changes quantity from the menu grid stepper; removes the item at zero
  const changeMenuItemQuantity = (menuItem: MenuItem, delta: number) => {
    const index = cart.findIndex(item => item.menuItem.id === menuItem.id);
    if (index >= 0) {
      updateQuantity(index, delta);
    } else if (delta > 0) {
      addToCart(menuItem);
    }
  };

  const updateQuantity = (index: number, delta: number) => {
    const quantity = cart[index].quantity + delta;

    if (quantity <= 0) {
      setCart(cart.filter((_, i) => i !== index));
    } else {
      setCart(cart.map((item, i) => (i === index ? { ...item, quantity } : item)));
    }
  };

  const removeFromCart = (index: number) => {
    setCart(cart.filter((_, i) => i !== index));
  };

  const updateInstructions = (index: number, instructions: string) => {
    setCart(cart.map((item, i) => (i === index ? { ...item, special_instructions: instructions } : item)));
  };

  // The cart as a single new order, so voice commands share the bill edit logic
  const cartAsOrder = (): PreviewOrder[] =>
    cart.length === 0
      ? []
      : [{
          key: 'new-order',
          id: null,
          status: null,
          orderNumber: 1,
          created_at: null,
          storedSubtotal: 0,
          lines: cart.map((item, index) => ({
            key: `cart-${index}`,
            id: null,
            menu_item_id: item.menuItem.id,
            name: item.menuItem.name,
            gujarati_name: item.menuItem.gujarati_name,
            price: item.menuItem.price,
            is_mrp: Boolean(item.menuItem.is_mrp),
            quantity: item.quantity,
            originalQuantity: 0,
            special_instructions: item.special_instructions || null,
          })),
        }];

  const applyVoiceOperations = (operations: VoiceOperation[], transcript: string) => {
    const menuById = new Map(menuItems.map((item) => [item.id, item]));
    const [order] = applyOperations(cartAsOrder(), operations, menuItems);
    const nextCart = (order?.lines || [])
      .filter((line) => line.quantity > 0 && line.menu_item_id && menuById.has(line.menu_item_id))
      .map((line) => ({
        menuItem: menuById.get(line.menu_item_id!)!,
        quantity: line.quantity,
        special_instructions: line.special_instructions || '',
      }));
    setVoiceHistory([...voiceHistory, { cart, transcript }]);
    setCart(nextCart);
  };

  const undoVoice = () => {
    const last = voiceHistory[voiceHistory.length - 1];
    if (!last) return;
    setCart(last.cart);
    setVoiceHistory(voiceHistory.slice(0, -1));
  };

  const calculateTotal = () => {
    return cart.reduce((sum, item) => sum + (item.menuItem.price * item.quantity), 0);
  };

  const handleCreateOrder = async () => {
    if (cart.length === 0) {
      setError('Please add at least one item to the order');
      return;
    }

    setCreating(true);
    setError(null);

    try {
      const subtotal = calculateTotal();
      const total = subtotal; // No discount at order level - discounts only apply to bills

      // Create order with table_number = NULL for admin orders
      const { data: orderData, error: orderError } = await supabase
        .from('orders')
        .insert({
          table_number: null, // NULL indicates admin order
          subtotal: subtotal,
          total: total,
          status: 'confirmed', // Admin orders start as confirmed
        })
        .select()
        .single();

      if (orderError) throw orderError;

      // Create order items
      const orderItems = cart.map(item => ({
        order_id: orderData.id,
        menu_item_id: item.menuItem.id,
        quantity: item.quantity,
        price: item.menuItem.price,
        name: item.menuItem.name,
        gujarati_name: item.menuItem.gujarati_name,
        special_instructions: item.special_instructions || null,
      }));

      const { error: itemsError } = await supabase
        .from('order_items')
        .insert(orderItems);

      if (itemsError) throw itemsError;

      // Success!
      console.log('✅ Admin order created successfully');
      onOrderCreated();
      handleClose();
    } catch (err: any) {
      console.error('Error creating admin order:', err);
      setError(err.message || 'Failed to create order');
    } finally {
      setCreating(false);
    }
  };

  const handleClose = () => {
    setCart([]);
    setVoiceHistory([]);
    setSelectedCategory(null);
    setError(null);
    onClose();
  };

  const filteredMenuItems = selectedCategory
    ? menuItems.filter(item => item.category_id === selectedCategory)
    : menuItems;

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Box display="flex" justifyContent="space-between" alignItems="center">
          <Typography variant="h6" fontWeight={700}>
            {t('adminOrder.createOrder') || 'Create Admin Order'}
          </Typography>
          <IconButton onClick={handleClose} size="small">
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
            menu={menuItems}
            currentItems={getCurrentItemsForPrompt(cartAsOrder())}
            commands={voiceHistory.map((h) => h.transcript)}
            onOperations={applyVoiceOperations}
            onUndo={undoVoice}
            disabled={creating}
          />
          <Grid container spacing={2}>
            {/* Left Side: Menu Items */}
            <Grid item xs={12} md={7}>
              {/* Category Tabs */}
              <Box sx={{ mb: 2, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                {categories.map((category) => (
                  <Chip
                    key={category.id}
                    label={getName(category)}
                    onClick={() => setSelectedCategory(category.id)}
                    color={selectedCategory === category.id ? 'primary' : 'default'}
                    variant={selectedCategory === category.id ? 'filled' : 'outlined'}
                  />
                ))}
              </Box>

              {/* Menu Items Grid */}
              <Box sx={{ maxHeight: 400, overflowY: 'auto' }}>
                <Grid container spacing={1}>
                  {filteredMenuItems.map((item) => (
                    <Grid item xs={6} key={item.id}>
                      <Card
                        variant="outlined"
                        sx={{
                          cursor: getCartQuantity(item.id) === 0 ? 'pointer' : 'default',
                          '&:hover': { boxShadow: 2 },
                          height: '100%',
                          borderColor: getCartQuantity(item.id) > 0 ? 'primary.main' : undefined,
                        }}
                        onClick={() => {
                          if (getCartQuantity(item.id) === 0) addToCart(item);
                        }}
                      >
                        <CardContent>
                          <Typography variant="body2" fontWeight={600} gutterBottom>
                            {getName(item)}
                          </Typography>
                          <Typography variant="h6" color="primary" fontWeight={700}>
                            ₹{item.price}
                          </Typography>
                          {item.is_mrp && <MrpNote />}
                          {getCartQuantity(item.id) === 0 ? (
                            <Button
                              size="small"
                              startIcon={<AddIcon />}
                              fullWidth
                              variant="outlined"
                              sx={{ mt: 1 }}
                            >
                              Add
                            </Button>
                          ) : (
                            <Box
                              sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 1 }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <IconButton
                                size="small"
                                onClick={() => changeMenuItemQuantity(item, -1)}
                                sx={{
                                  bgcolor: 'primary.main',
                                  color: 'white',
                                  '&:hover': { bgcolor: 'primary.dark' },
                                  width: 30,
                                  height: 30,
                                }}
                              >
                                <RemoveIcon fontSize="small" />
                              </IconButton>
                              <Typography variant="body1" fontWeight={700} sx={{ minWidth: 32, textAlign: 'center' }}>
                                {getCartQuantity(item.id)}
                              </Typography>
                              <IconButton
                                size="small"
                                onClick={() => changeMenuItemQuantity(item, 1)}
                                sx={{
                                  bgcolor: 'primary.main',
                                  color: 'white',
                                  '&:hover': { bgcolor: 'primary.dark' },
                                  width: 30,
                                  height: 30,
                                }}
                              >
                                <AddIcon fontSize="small" />
                              </IconButton>
                            </Box>
                          )}
                        </CardContent>
                      </Card>
                    </Grid>
                  ))}
                </Grid>
              </Box>
            </Grid>

            {/* Right Side: Cart */}
            <Grid item xs={12} md={5}>
              <Typography variant="subtitle1" fontWeight={600} gutterBottom>
                {t('adminOrder.orderItems') || 'Order Items'} ({cart.length})
              </Typography>

              {cart.length === 0 ? (
                <Alert severity="info">
                  {t('adminOrder.noItems') || 'No items added yet'}
                </Alert>
              ) : (
                <Box sx={{ maxHeight: 400, overflowY: 'auto' }}>
                  {cart.map((item, index) => (
                    <Card key={index} variant="outlined" sx={{ mb: 1 }}>
                      <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
                        <Box display="flex" justifyContent="space-between" alignItems="start">
                          <Box flex={1}>
                            <Typography variant="body2" fontWeight={600}>
                              {getName(item.menuItem)}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              ₹{item.menuItem.price} × {item.quantity} = ₹{(item.menuItem.price * item.quantity).toFixed(2)}
                            </Typography>
                            {item.menuItem.is_mrp && <MrpNote />}
                          </Box>
                          <Box display="flex" alignItems="center" gap={0.5}>
                            <IconButton
                              size="small"
                              onClick={() => updateQuantity(index, -1)}
                            >
                              <RemoveIcon fontSize="small" />
                            </IconButton>
                            <Typography variant="body2" fontWeight={600} sx={{ minWidth: 20, textAlign: 'center' }}>
                              {item.quantity}
                            </Typography>
                            <IconButton
                              size="small"
                              onClick={() => updateQuantity(index, 1)}
                            >
                              <AddIcon fontSize="small" />
                            </IconButton>
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => removeFromCart(index)}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Box>
                        </Box>
                        <TextField
                          fullWidth
                          size="small"
                          placeholder={t('adminOrder.specialInstructions') || 'Special instructions (optional)'}
                          value={item.special_instructions}
                          onChange={(e) => updateInstructions(index, e.target.value)}
                          sx={{ mt: 1 }}
                        />
                      </CardContent>
                    </Card>
                  ))}
                </Box>
              )}

              <Divider sx={{ my: 2 }} />

              {/* Cart Summary */}
              <Box>
                <Box display="flex" justifyContent="space-between">
                  <Typography variant="h6" fontWeight={700}>
                    {t('bill.total') || 'Total'}:
                  </Typography>
                  <Typography variant="h6" fontWeight={700} color="primary">
                    ₹{calculateTotal().toFixed(2)}
                  </Typography>
                </Box>
                <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                  {t('voice.previewNotSaved')}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                  Note: Discounts are applied at bill settlement, not on individual orders
                </Typography>
              </Box>
            </Grid>
          </Grid>
          </>
        )}

        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={handleClose} disabled={creating}>
          {t('common.cancel') || 'Cancel'}
        </Button>
        <Button
          variant="contained"
          onClick={handleCreateOrder}
          disabled={creating || cart.length === 0}
        >
          {creating ? (
            <CircularProgress size={24} />
          ) : (
            t('adminOrder.createOrder') || 'Create Order'
          )}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
