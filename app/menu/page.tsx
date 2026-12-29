'use client';

import { useEffect, useState, useTransition, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  Container,
  Box,
  Typography,
  Card,
  CardContent,
  CardMedia,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  TextField,
  InputAdornment,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import SearchIcon from '@mui/icons-material/Search';
import ClearIcon from '@mui/icons-material/Clear';
import Header from '@/components/Header';
import MrpNote from '@/components/MrpNote';
import BannerCarousel from '@/components/BannerCarousel';
import CategoryThumbnails from '@/components/CategoryThumbnails';
import ScrollToTopButton from '@/components/ScrollToTopButton';
import StoryViewer from '@/components/StoryViewer';
import { supabase } from '@/lib/supabase';
import { Category, MenuItem } from '@/types';
import { useCart } from '@/contexts/CartContext';

interface Story {
  id: string;
  category_id: string;
  image_url: string;
  caption: string | null;
  gujarati_caption: string | null;
  display_order: number;
  duration: number;
}

interface HighlightCategory {
  id: string;
  name: string;
  gujarati_name: string | null;
  cover_image_url: string | null;
  display_order: number;
  is_active: boolean;
  highlight_stories?: Story[];
}

function MenuContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const tableNumber = searchParams.get('table');

  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [outstandingOrdersCount, setOutstandingOrdersCount] = useState(0);
  const [outstandingTotal, setOutstandingTotal] = useState(0);
  const [buzzerSending, setBuzzerSending] = useState(false);
  const [buzzerSuccess, setBuzzerSuccess] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedHighlight, setSelectedHighlight] = useState<HighlightCategory | null>(null);
  const [currentVisibleCategory, setCurrentVisibleCategory] = useState<string | null>(null);
  const [showStickyCategory, setShowStickyCategory] = useState(false);
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  // Set by tapping an item banner; scrolled to once the full menu has rendered
  const [scrollToItemId, setScrollToItemId] = useState<string | null>(null);
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);

  // Navigating to the cart runs as a transition so the button can show a spinner until the cart page is ready
  const [isOpeningCart, startOpeningCart] = useTransition();

  // router.push doesn't prefetch, so without this the first tap waits on the cart page loading
  useEffect(() => {
    if (tableNumber) router.prefetch(`/cart?table=${tableNumber}`);
  }, [tableNumber, router]);

  const handlePlaceOrderClick = () => {
    if (isOpeningCart) return;
    startOpeningCart(() => {
      router.push(`/cart?table=${tableNumber}`);
    });
  };

  // Scrolls to a category's section in the full menu, leaving room for the sticky header
  const scrollToCategory = (categoryId: string) => {
    const element = document.querySelector(`[data-category-section="${categoryId}"]`);
    if (element) {
      const elementTop = element.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({
        top: elementTop - 150,
        behavior: 'smooth'
      });
    }
  };

  const handleItemBannerClick = (itemId: string) => {
    // The item may be hidden by a category filter or search, so show the full menu first
    setSelectedCategory('all');
    setSearchQuery('');
    setScrollToItemId(itemId);
  };

  useEffect(() => {
    if (!scrollToItemId) return;
    const element = document.querySelector(`[data-category-section] [data-menu-item="${scrollToItemId}"]`);
    if (element) {
      const elementTop = element.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: elementTop - 150, behavior: 'smooth' });
      setHighlightedItemId(scrollToItemId);
    }
    setScrollToItemId(null);
  }, [scrollToItemId, selectedCategory, searchQuery]);

  useEffect(() => {
    if (!highlightedItemId) return;
    const timer = setTimeout(() => setHighlightedItemId(null), 2500);
    return () => clearTimeout(timer);
  }, [highlightedItemId]);

  const { cartItems, addToCart, updateQuantity, removeFromCart, getCartItemCount } = useCart();

  useEffect(() => {
    if (!tableNumber) {
      router.push('/');
      return;
    }
    fetchMenuData();
    fetchOutstandingOrders();
  }, [tableNumber, router]);

  // Scroll detection for sticky category header
  useEffect(() => {
    if (selectedCategory !== 'all') {
      setShowStickyCategory(false);
      return;
    }

    const handleScroll = () => {
      const categoryElements = document.querySelectorAll('[data-category-section]');
      const scrollPosition = window.scrollY + 200; // Offset for header

      let foundCategory: string | null = null;

      categoryElements.forEach((element) => {
        const rect = element.getBoundingClientRect();
        const elementTop = rect.top + window.scrollY;

        if (scrollPosition >= elementTop && scrollPosition < elementTop + rect.height) {
          foundCategory = element.getAttribute('data-category-section');
        }
      });

      if (foundCategory) {
        setCurrentVisibleCategory(foundCategory);
        setShowStickyCategory(true);
      } else if (window.scrollY < 400) {
        setShowStickyCategory(false);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll(); // Check initial position

    return () => window.removeEventListener('scroll', handleScroll);
  }, [selectedCategory]);

  const fetchMenuData = async () => {
    try {
      // Fetch categories
      const { data: categoriesData, error: categoriesError } = await supabase
        .from('categories')
        .select('*')
        .eq('is_active', true)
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
    } catch (error) {
      console.error('Error fetching menu:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchOutstandingOrders = async () => {
    try {
      const { data: orders, error } = await supabase
        .from('orders')
        .select('id, total')
        .eq('table_number', tableNumber!)
        .neq('status', 'paid')
        .order('created_at', { ascending: true });

      if (error) throw error;

      if (orders && orders.length > 0) {
        setOutstandingOrdersCount(orders.length);
        const total = orders.reduce((sum, order) => sum + order.total, 0);
        setOutstandingTotal(total);
      } else {
        setOutstandingOrdersCount(0);
        setOutstandingTotal(0);
      }
    } catch (error) {
      console.error('Error fetching outstanding orders:', error);
    }
  };

  const filteredItems =
    selectedCategory === 'all'
      ? // For "All Items", show top selling items first
        [...menuItems]
          .filter((item) =>
            searchQuery === '' ||
            item.name.toLowerCase().includes(searchQuery.toLowerCase())
          )
          .sort((a, b) => {
            // Top selling items come first
            if (a.is_top_selling && !b.is_top_selling) return -1;
            if (!a.is_top_selling && b.is_top_selling) return 1;
            // If both are top selling or both are not, maintain display_order
            return a.display_order - b.display_order;
          })
      : // For specific categories, use display_order as-is
        menuItems.filter((item) =>
          item.category_id === selectedCategory &&
          (searchQuery === '' || item.name.toLowerCase().includes(searchQuery.toLowerCase()))
        );

  // Separate top selling items for "All Items" view
  const topSellingItems = selectedCategory === 'all'
    ? filteredItems.filter(item => item.is_top_selling)
    : [];

  const getItemQuantityInCart = (itemId: string) => {
    const cartItem = cartItems.find((ci) => ci.menuItem.id === itemId);
    return cartItem?.quantity || 0;
  };

  const handleQuantityChange = (item: MenuItem, newQuantity: number) => {
    if (newQuantity === 0) {
      removeFromCart(item.id);
    } else {
      updateQuantity(item.id, newQuantity);
    }
  };

  // Group ALL items per category for "All Items" view
  // Show all items in each category (no limit)
  const itemsByCategory = selectedCategory === 'all'
    ? categories.map(category => ({
        category,
        items: filteredItems
          .filter(item => item.category_id === category.id)
          // No slice - show all items
      })).filter(group => group.items.length > 0)
    : [];

  // Regular items for filtered category views
  const regularItems = selectedCategory !== 'all'
    ? filteredItems
    : [];

  const handleBuzzer = async () => {
    if (buzzerSending || !tableNumber) return;

    console.log('📞 Calling waiter for table:', tableNumber);
    setBuzzerSending(true);
    try {
      const { data, error } = await supabase
        .from('buzzer_notifications')
        .insert({
          table_number: tableNumber,
          status: 'active',
          notification_type: 'service_call',
        })
        .select();

      if (error) {
        console.error('❌ Error inserting buzzer notification:', error);
        throw error;
      }

      console.log('✅ Buzzer notification sent:', data);
      setBuzzerSuccess(true);
      setTimeout(() => {
        setBuzzerSuccess(false);
      }, 3000);
    } catch (error) {
      console.error('❌ Error sending buzzer notification:', error);
      alert('Failed to call waiter. Please check the console for errors.');
    } finally {
      setBuzzerSending(false);
    }
  };

  if (!tableNumber) {
    return null;
  }

  if (loading) {
    return (
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: '100vh',
        }}
      >
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', pb: 10 }}>
      <Header
        tableNumber={tableNumber}
        showCart={false}
        outstandingOrdersCount={outstandingOrdersCount}
        outstandingTotal={outstandingTotal}
      />

      {/* Sticky Category Header with Dropdown */}
      {showStickyCategory && currentVisibleCategory && (
        <>
          <Box
            onClick={() => setCategoryDropdownOpen(!categoryDropdownOpen)}
            sx={{
              position: 'fixed',
              top: 64, // Below header
              left: 16,
              right: 180, // Leave space for Call Waiter button
              zIndex: 900, // Below Call Waiter (1000) and StoryViewer (9999)
              backgroundColor: 'primary.main',
              color: 'white',
              py: 1.5,
              px: 2,
              boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
              cursor: 'pointer',
              transition: 'all 0.3s ease',
              borderRadius: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              '&:active': {
                transform: 'scale(0.98)',
              },
            }}
          >
            <Typography variant="body1" fontWeight={700} sx={{ fontSize: '0.95rem', color: 'white' }}>
              {categories.find(cat => cat.id === currentVisibleCategory)?.name || ''}
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <Typography variant="caption" sx={{ opacity: 0.8, fontSize: '0.75rem', color: 'white' }}>
                {categoryDropdownOpen ? '▲' : '▼'}
              </Typography>
            </Box>
          </Box>

          {/* Dropdown Menu */}
          {categoryDropdownOpen && (
            <>
              {/* Backdrop to close dropdown */}
              <Box
                onClick={() => setCategoryDropdownOpen(false)}
                sx={{
                  position: 'fixed',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  zIndex: 899,
                }}
              />

              {/* Dropdown List */}
              <Box
                sx={{
                  position: 'fixed',
                  top: 116, // Below sticky header
                  left: 16,
                  right: 180,
                  zIndex: 900,
                  backgroundColor: 'background.paper',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
                  borderRadius: 1,
                  maxHeight: '60vh',
                  overflowY: 'auto',
                }}
              >
                {categories.map((category) => (
                  <Box
                    key={category.id}
                    onClick={() => {
                      scrollToCategory(category.id);
                      setCategoryDropdownOpen(false);
                    }}
                    sx={{
                      py: 2,
                      px: 2,
                      borderBottom: '1px solid',
                      borderColor: 'divider',
                      cursor: 'pointer',
                      backgroundColor: category.id === currentVisibleCategory ? 'primary.main' : 'white',
                      '&:hover': {
                        backgroundColor: category.id === currentVisibleCategory ? 'primary.main' : 'grey.100',
                      },
                      '&:last-child': {
                        borderBottom: 'none',
                      },
                    }}
                  >
                    <Typography
                      variant="body1"
                      fontWeight={category.id === currentVisibleCategory ? 700 : 400}
                      sx={{
                        color: category.id === currentVisibleCategory ? 'white' : 'text.primary'
                      }}
                    >
                      {category.name}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </>
          )}
        </>
      )}

      <Container maxWidth="lg" sx={{ py: 3 }}>
        {/* Banner Carousel */}
        <Box sx={{ mb: 3 }}>
          <BannerCarousel
            availableItemIds={menuItems.map((item) => item.id)}
            onItemBannerClick={handleItemBannerClick}
          />
        </Box>

        {/* Category Thumbnails: tap to jump to that category */}
        <Box sx={{ mb: 3 }}>
          <CategoryThumbnails
            categories={categories.filter((category) =>
              menuItems.some((item) => item.category_id === category.id)
            )}
            onSelect={(categoryId) => {
              // Search hides other items, so clear it to make sure the section is on the page
              setSearchQuery('');
              requestAnimationFrame(() => scrollToCategory(categoryId));
            }}
          />
        </Box>

        <Box sx={{ mb: 3 }}>
          <Typography variant="h4" fontWeight={700}>
            Our Menu
          </Typography>
        </Box>

        {/* Search Bar */}
        {selectedCategory === 'all' && (
          <Box sx={{ mb: 3 }}>
            <TextField
              fullWidth
              variant="outlined"
              placeholder="Search menu items..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
                endAdornment: searchQuery && (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      onClick={() => setSearchQuery('')}
                      edge="end"
                    >
                      <ClearIcon />
                    </IconButton>
                  </InputAdornment>
                ),
              }}
              sx={{
                bgcolor: 'background.paper',
                '& .MuiOutlinedInput-root': {
                  '&:hover fieldset': {
                    borderColor: 'primary.main',
                  },
                },
              }}
            />
          </Box>
        )}

        {/* Menu Items Grid */}
        <Box>
          {/* Top Selling Items Group */}
          {topSellingItems.length > 0 && (
            <Box
              sx={{
                mb: 4,
                p: 2,
                background: 'linear-gradient(#FBF7F0, #FBF7F0) padding-box, linear-gradient(135deg, #FFD700, #FFA500, #FF6B6B, #FF1493) border-box',
                border: '3px solid transparent',
                borderRadius: 2,
              }}
            >
              <Typography variant="h5" fontWeight={700} sx={{ mb: 2, color: 'text.primary' }}>
                Top Selling
              </Typography>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: '1fr',
                    sm: 'repeat(2, 1fr)',
                    md: 'repeat(3, 1fr)',
                  },
                  gap: 3,
                }}
              >
                {topSellingItems.map((item) => (
                  <Card
                    key={item.id}
                    sx={{
                      display: 'flex',
                      flexDirection: 'column',
                      height: '100%',
                      maxWidth: 360,
                      mx: 'auto',
                      width: '100%',
                    }}
                  >
                    {item.image_url && (
                  <CardMedia
                    component="img"
                    height="140"
                    image={item.image_url}
                    alt={item.name}
                    sx={{ objectFit: 'cover', objectPosition: 'center' }}
                  />
                )}
                <CardContent sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', p: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'start', gap: 1, mb: 1, minWidth: 0 }}>
                    <Typography
                      variant="h6"
                      component="div"
                      sx={{
                        flexGrow: 1,
                        fontSize: '1rem',
                        fontWeight: 600,
                        lineHeight: 1.3,
                        minWidth: 0,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        wordBreak: 'break-word',
                      }}
                    >
                      {item.name}
                    </Typography>
                  </Box>
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{
                      mb: 2,
                      flexGrow: 1,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      minHeight: '2.5rem',
                    }}
                  >
                    {item.description || '\u00A0'}
                  </Typography>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 'auto', gap: 1 }}>
                    <Box>
                      <Typography variant="h6" color="primary" fontWeight={700} sx={{ whiteSpace: 'nowrap' }}>
                        ₹{item.price.toFixed(2)}
                      </Typography>
                      {item.is_mrp && <MrpNote />}
                    </Box>
                    {getItemQuantityInCart(item.id) === 0 ? (
                      <Button
                        variant="contained"
                        size="small"
                        startIcon={<AddIcon />}
                        onClick={() => addToCart(item, 1)}
                        sx={{ flexShrink: 0 }}
                      >
                        Add
                      </Button>
                    ) : (
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
                        <IconButton
                          size="small"
                          onClick={() => handleQuantityChange(item, getItemQuantityInCart(item.id) - 1)}
                          color="primary"
                          sx={{
                            bgcolor: 'primary.main',
                            color: 'white',
                            '&:hover': { bgcolor: 'primary.dark' },
                            width: 28,
                            height: 28,
                          }}
                        >
                          <RemoveIcon fontSize="small" />
                        </IconButton>
                        <Typography
                          variant="body1"
                          sx={{
                            minWidth: 32,
                            textAlign: 'center',
                            fontWeight: 600,
                          }}
                        >
                          {getItemQuantityInCart(item.id)}
                        </Typography>
                        <IconButton
                          size="small"
                          onClick={() => handleQuantityChange(item, getItemQuantityInCart(item.id) + 1)}
                          color="primary"
                          sx={{
                            bgcolor: 'primary.main',
                            color: 'white',
                            '&:hover': { bgcolor: 'primary.dark' },
                            width: 28,
                            height: 28,
                          }}
                        >
                          <AddIcon fontSize="small" />
                        </IconButton>
                      </Box>
                    )}
                  </Box>
                </CardContent>
              </Card>
                ))}
              </Box>
            </Box>
          )}

          {/* Regular Items - All items per category */}
          {selectedCategory === 'all' ? (
            <>
              {/* All items from each category */}
              {itemsByCategory.map(({ category, items }) => (
                <Box key={category.id} sx={{ mb: 4 }} data-category-section={category.id}>
                  {/* Category Header */}
                  <Typography
                    variant="h5"
                    fontWeight={700}
                    sx={{
                      mb: 2,
                      p: 2,
                      bgcolor: 'grey.100',
                      borderRadius: 1
                    }}
                  >
                    {category.name}
                  </Typography>

                  {/* Category Items Grid - All items */}
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: {
                        xs: '1fr',
                        sm: 'repeat(2, 1fr)',
                        md: 'repeat(3, 1fr)',
                      },
                      gap: 3,
                    }}
                  >
                    {items.map((item) => (
                      <Card
                        key={item.id}
                        data-menu-item={item.id}
                        sx={{
                          display: 'flex',
                          flexDirection: 'column',
                          height: '100%',
                          maxWidth: 360,
                          mx: 'auto',
                          width: '100%',
                          outline: '3px solid',
                          outlineColor: item.id === highlightedItemId ? 'primary.main' : 'transparent',
                          transition: 'outline-color 0.4s ease',
                        }}
                      >
                        {item.image_url && (
                          <CardMedia
                            component="img"
                            height="140"
                            image={item.image_url}
                            alt={item.name}
                            sx={{ objectFit: 'cover', objectPosition: 'center' }}
                          />
                        )}
                        <CardContent sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', p: 2 }}>
                          <Box sx={{ display: 'flex', alignItems: 'start', gap: 1, mb: 1, minWidth: 0 }}>
                            <Typography
                              variant="h6"
                              component="div"
                              sx={{
                                flexGrow: 1,
                                fontSize: '1rem',
                                fontWeight: 600,
                                lineHeight: 1.3,
                                minWidth: 0,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                wordBreak: 'break-word',
                              }}
                            >
                              {item.name}
                            </Typography>
                          </Box>
                          <Typography
                            variant="body2"
                            color="text.secondary"
                            sx={{
                              mb: 2,
                              flexGrow: 1,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              minHeight: '2.5rem',
                            }}
                          >
                            {item.description || '\u00A0'}
                          </Typography>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 'auto', gap: 1 }}>
                            <Box>
                              <Typography variant="h6" color="primary" fontWeight={700} sx={{ whiteSpace: 'nowrap' }}>
                                ₹{item.price.toFixed(2)}
                              </Typography>
                              {item.is_mrp && <MrpNote />}
                            </Box>
                            {getItemQuantityInCart(item.id) === 0 ? (
                              <Button
                                variant="contained"
                                size="small"
                                startIcon={<AddIcon />}
                                onClick={() => addToCart(item, 1)}
                                sx={{ flexShrink: 0 }}
                              >
                                Add
                              </Button>
                            ) : (
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
                                <IconButton
                                  size="small"
                                  onClick={() => handleQuantityChange(item, getItemQuantityInCart(item.id) - 1)}
                                  color="primary"
                                  sx={{
                                    bgcolor: 'primary.main',
                                    color: 'white',
                                    '&:hover': { bgcolor: 'primary.dark' },
                                    width: 28,
                                    height: 28,
                                  }}
                                >
                                  <RemoveIcon fontSize="small" />
                                </IconButton>
                                <Typography
                                  variant="body1"
                                  sx={{
                                    minWidth: 32,
                                    textAlign: 'center',
                                    fontWeight: 600,
                                  }}
                                >
                                  {getItemQuantityInCart(item.id)}
                                </Typography>
                                <IconButton
                                  size="small"
                                  onClick={() => handleQuantityChange(item, getItemQuantityInCart(item.id) + 1)}
                                  color="primary"
                                  sx={{
                                    bgcolor: 'primary.main',
                                    color: 'white',
                                    '&:hover': { bgcolor: 'primary.dark' },
                                    width: 28,
                                    height: 28,
                                  }}
                                >
                                  <AddIcon fontSize="small" />
                                </IconButton>
                              </Box>
                            )}
                          </Box>
                        </CardContent>
                      </Card>
                    ))}
                  </Box>
                </Box>
              ))}
            </>
          ) : (
            /* Regular Items - Flat view for specific categories */
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: {
                  xs: '1fr',
                  sm: 'repeat(2, 1fr)',
                  md: 'repeat(3, 1fr)',
                },
                gap: 3,
              }}
            >
              {regularItems.map((item) => (
              <Card
                key={item.id}
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  height: '100%',
                  maxWidth: 360,
                  mx: 'auto',
                  width: '100%',
                }}
              >
                {item.image_url && (
                  <CardMedia
                    component="img"
                    height="140"
                    image={item.image_url}
                    alt={item.name}
                    sx={{ objectFit: 'cover', objectPosition: 'center' }}
                  />
                )}
                <CardContent sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', p: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'start', gap: 1, mb: 1, minWidth: 0 }}>
                    <Typography
                      variant="h6"
                      component="div"
                      sx={{
                        flexGrow: 1,
                        fontSize: '1rem',
                        fontWeight: 600,
                        lineHeight: 1.3,
                        minWidth: 0,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        wordBreak: 'break-word',
                      }}
                    >
                      {item.name}
                    </Typography>
                  </Box>
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{
                      mb: 2,
                      flexGrow: 1,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      minHeight: '2.5rem',
                    }}
                  >
                    {item.description || '\u00A0'}
                  </Typography>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 'auto', gap: 1 }}>
                    <Box>
                      <Typography variant="h6" color="primary" fontWeight={700} sx={{ whiteSpace: 'nowrap' }}>
                        ₹{item.price.toFixed(2)}
                      </Typography>
                      {item.is_mrp && <MrpNote />}
                    </Box>
                    {getItemQuantityInCart(item.id) === 0 ? (
                      <Button
                        variant="contained"
                        size="small"
                        startIcon={<AddIcon />}
                        onClick={() => addToCart(item, 1)}
                        sx={{ flexShrink: 0 }}
                      >
                        Add
                      </Button>
                    ) : (
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
                        <IconButton
                          size="small"
                          onClick={() => handleQuantityChange(item, getItemQuantityInCart(item.id) - 1)}
                          color="primary"
                          sx={{
                            bgcolor: 'primary.main',
                            color: 'white',
                            '&:hover': { bgcolor: 'primary.dark' },
                            width: 28,
                            height: 28,
                          }}
                        >
                          <RemoveIcon fontSize="small" />
                        </IconButton>
                        <Typography
                          variant="body1"
                          sx={{
                            minWidth: 32,
                            textAlign: 'center',
                            fontWeight: 600,
                          }}
                        >
                          {getItemQuantityInCart(item.id)}
                        </Typography>
                        <IconButton
                          size="small"
                          onClick={() => handleQuantityChange(item, getItemQuantityInCart(item.id) + 1)}
                          color="primary"
                          sx={{
                            bgcolor: 'primary.main',
                            color: 'white',
                            '&:hover': { bgcolor: 'primary.dark' },
                            width: 28,
                            height: 28,
                          }}
                        >
                          <AddIcon fontSize="small" />
                        </IconButton>
                      </Box>
                    )}
                  </Box>
                </CardContent>
              </Card>
            ))}
          </Box>
          )}
        </Box>

        {(topSellingItems.length === 0 && regularItems.length === 0) && (
          <Box sx={{ textAlign: 'center', py: 8 }}>
            <Typography variant="h6" color="text.secondary">
              No items available in this category
            </Typography>
          </Box>
        )}
      </Container>

      {/* Floating Buzzer Button - Bookmark Style */}
      <Box
        onClick={handleBuzzer}
        sx={{
          position: 'fixed',
          top: { xs: 80, sm: 24 },
          right: 0,
          zIndex: 1000,
          backgroundColor: buzzerSuccess ? 'success.main' : 'error.main',
          color: 'white',
          cursor: buzzerSending ? 'not-allowed' : 'pointer',
          opacity: buzzerSending ? 0.7 : 1,
          px: 2,
          py: 1.5,
          fontSize: { xs: '0.85rem', sm: '0.95rem' },
          fontWeight: 700,
          boxShadow: '-4px 4px 12px rgba(0,0,0,0.3)',
          borderTopLeftRadius: 8,
          borderBottomLeftRadius: 8,
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          minWidth: 140,
          transition: 'all 0.3s ease',
          '&:hover': {
            transform: 'translateX(-4px)',
            boxShadow: '-6px 6px 16px rgba(0,0,0,0.4)',
          },
          '&:active': {
            transform: 'translateX(-2px)',
          },
        }}
      >
        {buzzerSuccess ? <CheckCircleIcon fontSize="small" /> : <NotificationsActiveIcon fontSize="small" />}
        <Box component="span">
          {buzzerSuccess ? 'Called!' : 'Call Waiter'}
        </Box>
      </Box>

      {/* Floating Place Order Button */}
      {getCartItemCount() > 0 && (
        <Button
          variant="contained"
          size="large"
          color="primary"
          onClick={handlePlaceOrderClick}
          aria-busy={isOpeningCart}
          sx={{
            position: 'fixed',
            bottom: 24,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 1000,
            px: 4,
            py: 1.5,
            fontSize: { xs: '1rem', sm: '1.1rem' },
            fontWeight: 700,
            boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
            minWidth: 200,
            whiteSpace: 'nowrap',
          }}
        >
          {/* Label stays in place (hidden) while loading so the button keeps its size */}
          <Box component="span" sx={{ visibility: isOpeningCart ? 'hidden' : 'visible' }}>
            Place Order • {getCartItemCount()} {getCartItemCount() === 1 ? 'item' : 'items'}
          </Box>
          {isOpeningCart && (
            <CircularProgress size={26} color="inherit" sx={{ position: 'absolute' }} />
          )}
        </Button>
      )}

      <ScrollToTopButton />

      {/* Story Viewer Modal */}
      <StoryViewer
        category={selectedHighlight}
        onClose={() => setSelectedHighlight(null)}
      />
    </Box>
  );
}

export default function MenuPage() {
  return (
    <Suspense fallback={<CircularProgress />}>
      <MenuContent />
    </Suspense>
  );
}
