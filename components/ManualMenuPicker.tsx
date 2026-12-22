'use client';

import React, { useState } from 'react';
import { Box, Button, Card, CardContent, Chip, CircularProgress, Collapse, Grid, IconButton, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import PlaylistAddIcon from '@mui/icons-material/PlaylistAdd';
import { supabase } from '@/lib/supabase';
import { useLanguage } from '@/contexts/LanguageContext';
import MrpNote from '@/components/MrpNote';

type PickerCategory = { id: string; name: string; gujarati_name?: string | null };

type PickerItem = {
  id: string;
  name: string;
  gujarati_name?: string | null;
  price: number;
  category_id: string | null;
  is_mrp?: boolean | null;
};

// Categories rarely change, so they are fetched once per session, on first expand
let categoriesCache: PickerCategory[] | null = null;

interface ManualMenuPickerProps<T extends PickerItem> {
  menuItems: T[];
  menuLoading?: boolean;
  getQuantity: (menuItemId: string) => number;
  onChange: (menuItem: T, delta: number) => void;
  disabled?: boolean;
}

// Category chips and item grid for adding items by hand; collapsed until "Add Manually" is tapped
export default function ManualMenuPicker<T extends PickerItem>({
  menuItems,
  menuLoading,
  getQuantity,
  onChange,
  disabled,
}: ManualMenuPickerProps<T>) {
  const { language, t } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [categories, setCategories] = useState<PickerCategory[]>(categoriesCache || []);
  const [categoriesLoading, setCategoriesLoading] = useState(false);

  const handleToggle = async () => {
    setExpanded(!expanded);
    if (expanded || categoriesCache) return;

    setCategoriesLoading(true);
    const { data, error } = await supabase.from('categories').select('*').order('display_order');
    if (error) {
      console.error('Error fetching categories:', error);
    } else {
      categoriesCache = data || [];
      setCategories(categoriesCache);
    }
    setCategoriesLoading(false);
  };

  const getName = (item: { name: string; gujarati_name?: string | null }) =>
    language === 'gu' && item.gujarati_name ? item.gujarati_name : item.name;

  const activeCategory = selectedCategory ?? categories[0]?.id ?? null;
  const filteredMenuItems = activeCategory
    ? menuItems.filter((item) => item.category_id === activeCategory)
    : menuItems;

  const stepperSx = {
    bgcolor: 'primary.main',
    color: 'white',
    '&:hover': { bgcolor: 'primary.dark' },
    width: 30,
    height: 30,
  };

  return (
    <Box sx={{ mb: 2 }}>
      <Button
        variant={expanded ? 'text' : 'outlined'}
        startIcon={expanded ? <ExpandLessIcon /> : <PlaylistAddIcon />}
        onClick={handleToggle}
        disabled={disabled}
      >
        {expanded ? t('orderEdit.hideMenu') : t('manual.addManually')}
      </Button>

      <Collapse in={expanded} unmountOnExit>
        {categoriesLoading || (menuLoading && menuItems.length === 0) ? (
          <Box display="flex" justifyContent="center" py={3}>
            <CircularProgress size={28} />
          </Box>
        ) : (
          <Box sx={{ mt: 2 }}>
            {/* Category Tabs */}
            <Box sx={{ mb: 2, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              {categories.map((category) => (
                <Chip
                  key={category.id}
                  label={getName(category)}
                  onClick={() => setSelectedCategory(category.id)}
                  color={activeCategory === category.id ? 'primary' : 'default'}
                  variant={activeCategory === category.id ? 'filled' : 'outlined'}
                />
              ))}
            </Box>

            {/* Menu Items Grid */}
            <Box sx={{ maxHeight: 400, overflowY: 'auto' }}>
              <Grid container spacing={1}>
                {filteredMenuItems.map((item) => {
                  const quantity = getQuantity(item.id);
                  return (
                    <Grid item xs={6} sm={4} key={item.id}>
                      <Card
                        variant="outlined"
                        sx={{
                          cursor: quantity === 0 ? 'pointer' : 'default',
                          '&:hover': { boxShadow: 2 },
                          height: '100%',
                          borderColor: quantity > 0 ? 'primary.main' : undefined,
                        }}
                        onClick={() => {
                          if (quantity === 0 && !disabled) onChange(item, 1);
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
                          {quantity === 0 ? (
                            <Button size="small" startIcon={<AddIcon />} fullWidth variant="outlined" sx={{ mt: 1 }} disabled={disabled}>
                              {t('manual.add')}
                            </Button>
                          ) : (
                            <Box
                              sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 1 }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <IconButton size="small" onClick={() => onChange(item, -1)} disabled={disabled} sx={stepperSx}>
                                <RemoveIcon fontSize="small" />
                              </IconButton>
                              <Typography variant="body1" fontWeight={700} sx={{ minWidth: 32, textAlign: 'center' }}>
                                {quantity}
                              </Typography>
                              <IconButton size="small" onClick={() => onChange(item, 1)} disabled={disabled} sx={stepperSx}>
                                <AddIcon fontSize="small" />
                              </IconButton>
                            </Box>
                          )}
                        </CardContent>
                      </Card>
                    </Grid>
                  );
                })}
              </Grid>
            </Box>
          </Box>
        )}
      </Collapse>
    </Box>
  );
}
