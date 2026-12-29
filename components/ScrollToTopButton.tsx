'use client';

import { useEffect, useState } from 'react';
import { Fab, Zoom } from '@mui/material';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import { useLanguage } from '@/contexts/LanguageContext';

// Appears once the page is scrolled past roughly one screen
const SHOW_AFTER_PX = 600;

export default function ScrollToTopButton() {
  const { t } = useLanguage();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const handleScroll = () => setVisible(window.scrollY > SHOW_AFTER_PX);
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <Zoom in={visible}>
      <Fab
        size="small"
        aria-label={t('menu.backToTop')}
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        sx={{
          position: 'fixed',
          // Bottom-right, clear of the centred Place Order button
          bottom: 28,
          right: 16,
          zIndex: 1000,
          bgcolor: 'background.paper',
          color: 'primary.main',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.25)',
          '&:hover': { bgcolor: 'background.paper' },
        }}
      >
        <KeyboardArrowUpIcon />
      </Fab>
    </Zoom>
  );
}
