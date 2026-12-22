// Voice order editing: applies parsed voice operations to a bill preview.
// The preview is always derived as base orders + operation list, so nothing touches the DB until commit.

import { OrderStatus } from '@/types';
import { isNewOrder } from '@/lib/orderStatus';
import { getAppDiscount, getMrpAmount } from '@/lib/discount';

export type VoiceMenuItem = {
  id: string;
  name: string;
  gujarati_name?: string | null;
  price: number;
  is_mrp?: boolean | null;
};

export type VoiceOperation = {
  action: 'add' | 'remove' | 'set';
  menu_item_id: string;
  quantity?: number | null; // Omitted on remove means remove all
  note?: string | null;
};

// Spoken phrase the AI could not pin to a single menu item
export type VoiceUnresolved = {
  phrase: string;
  quantity: number;
  candidates: string[]; // menu_item_ids
};

export type VoiceParseResult = {
  transcript: string;
  operations: VoiceOperation[];
  unresolved: VoiceUnresolved[];
};

export type PreviewLine = {
  key: string;
  id: string | null; // order_items.id, null for new lines
  menu_item_id: string | null;
  name: string;
  gujarati_name?: string | null;
  price: number;
  is_mrp: boolean;
  quantity: number;
  originalQuantity: number; // 0 for new lines
  special_instructions: string | null;
};

export type PreviewOrder = {
  key: string;
  id: string | null; // null for an order the commit will create
  status: OrderStatus | null;
  orderNumber: number;
  created_at: string | null;
  storedSubtotal: number; // orders.subtotal as saved, used for unchanged orders
  lines: PreviewLine[];
};

export type OrderChange = 'unchanged' | 'modified' | 'new' | 'removed';

// Order as loaded from Supabase with order_items (*, menu_items (is_mrp))
type DbOrder = {
  id: string;
  status: OrderStatus;
  created_at: string;
  subtotal: number;
  order_items: {
    id: string;
    menu_item_id: string | null;
    name: string;
    gujarati_name?: string | null;
    price: number;
    quantity: number;
    special_instructions: string | null;
    menu_items?: { is_mrp?: boolean | null } | null;
  }[];
};

export function toPreviewOrders(orders: DbOrder[]): PreviewOrder[] {
  // Oldest first, numbered the same way as the Live Orders page
  return [...orders]
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    .map((order, index) => ({
      key: order.id,
      id: order.id,
      status: order.status,
      orderNumber: index + 1,
      created_at: order.created_at,
      storedSubtotal: order.subtotal,
      lines: order.order_items.map((item) => ({
        key: item.id,
        id: item.id,
        menu_item_id: item.menu_item_id,
        name: item.name,
        gujarati_name: item.gujarati_name,
        price: item.price,
        is_mrp: Boolean(item.menu_items?.is_mrp),
        quantity: item.quantity,
        originalQuantity: item.quantity,
        special_instructions: item.special_instructions,
      })),
    }));
}

const cloneOrders = (orders: PreviewOrder[]) =>
  orders.map((order) => ({ ...order, lines: order.lines.map((line) => ({ ...line })) }));

const totalQuantity = (orders: PreviewOrder[], menuItemId: string) =>
  orders.reduce(
    (sum, order) =>
      sum + order.lines.filter((l) => l.menu_item_id === menuItemId).reduce((s, l) => s + l.quantity, 0),
    0
  );

// Additions go to the newest order the kitchen hasn't accepted yet, otherwise to a new order
function getAddTarget(orders: PreviewOrder[]): PreviewOrder {
  for (let i = orders.length - 1; i >= 0; i--) {
    const order = orders[i];
    if (order.id === null || (order.status && isNewOrder({ status: order.status }))) {
      return order;
    }
  }
  const newOrder: PreviewOrder = {
    key: 'new-order',
    id: null,
    status: null,
    orderNumber: orders.length + 1,
    created_at: null,
    storedSubtotal: 0,
    lines: [],
  };
  orders.push(newOrder);
  return newOrder;
}

function addItem(orders: PreviewOrder[], menuItem: VoiceMenuItem, quantity: number, note: string | null) {
  const target = getAddTarget(orders);
  const existing = target.lines.find(
    (l) => l.menu_item_id === menuItem.id && (!note || (l.special_instructions || null) === note)
  );
  if (existing) {
    existing.quantity += quantity;
    return;
  }
  target.lines.push({
    key: `new-${menuItem.id}-${target.lines.length}-${note || ''}`,
    id: null,
    menu_item_id: menuItem.id,
    name: menuItem.name,
    gujarati_name: menuItem.gujarati_name,
    price: menuItem.price, // New lines use the current menu price
    is_mrp: Boolean(menuItem.is_mrp),
    quantity,
    originalQuantity: 0,
    special_instructions: note,
  });
}

// Removes from the newest orders first
function removeItem(orders: PreviewOrder[], menuItemId: string, quantity: number) {
  let remaining = quantity;
  for (let i = orders.length - 1; i >= 0 && remaining > 0; i--) {
    const lines = orders[i].lines;
    for (let j = lines.length - 1; j >= 0 && remaining > 0; j--) {
      const line = lines[j];
      if (line.menu_item_id !== menuItemId || line.quantity === 0) continue;
      const taken = Math.min(line.quantity, remaining);
      line.quantity -= taken;
      remaining -= taken;
    }
  }
}

export function applyOperations(
  base: PreviewOrder[],
  operations: VoiceOperation[],
  menu: VoiceMenuItem[]
): PreviewOrder[] {
  const orders = cloneOrders(base);
  const menuById = new Map(menu.map((item) => [item.id, item]));

  for (const op of operations) {
    const quantity = op.quantity && op.quantity > 0 ? Math.round(op.quantity) : null;
    const current = totalQuantity(orders, op.menu_item_id);

    if (op.action === 'add') {
      const menuItem = menuById.get(op.menu_item_id);
      if (menuItem) addItem(orders, menuItem, quantity ?? 1, op.note || null);
    } else if (op.action === 'remove') {
      removeItem(orders, op.menu_item_id, quantity ?? current);
    } else if (op.action === 'set') {
      const target = op.quantity != null && op.quantity >= 0 ? Math.round(op.quantity) : current;
      if (target > current) {
        const menuItem = menuById.get(op.menu_item_id);
        if (menuItem) addItem(orders, menuItem, target - current, op.note || null);
      } else if (target < current) {
        removeItem(orders, op.menu_item_id, current - target);
      }
    }
  }

  // Drop new lines that were added and then removed again, and new orders left empty
  return orders
    .map((order) => ({ ...order, lines: order.lines.filter((l) => l.id !== null || l.quantity > 0) }))
    .filter((order) => order.id !== null || order.lines.length > 0);
}

export function getOrderChange(order: PreviewOrder): OrderChange {
  if (order.id === null) return 'new';
  if (order.lines.every((l) => l.quantity === 0)) return 'removed';
  if (order.lines.some((l) => l.quantity !== l.originalQuantity)) return 'modified';
  return 'unchanged';
}

export const getLineSubtotal = (order: PreviewOrder) =>
  order.lines.reduce((sum, l) => sum + l.price * l.quantity, 0);

// Mirrors Settle Bill: subtotal is the sum of order subtotals, discount skips MRP items
export function getPreviewSummary(orders: PreviewOrder[], applyDiscount: boolean) {
  const subtotal = orders.reduce(
    (sum, order) => sum + (getOrderChange(order) === 'unchanged' ? order.storedSubtotal : getLineSubtotal(order)),
    0
  );
  const items = orders.flatMap((order) =>
    order.lines.filter((l) => l.quantity > 0).map((l) => ({ price: l.price, quantity: l.quantity, is_mrp: l.is_mrp }))
  );
  const discount = applyDiscount ? getAppDiscount(items) : 0;
  return {
    subtotal,
    mrpAmount: getMrpAmount(items),
    discount,
    total: subtotal - discount,
  };
}

// Compact bill state sent to the AI so it can resolve "make it 3" or "remove the dosa"
export function getCurrentItemsForPrompt(orders: PreviewOrder[]) {
  const byItem = new Map<string, { menu_item_id: string; name: string; quantity: number }>();
  for (const order of orders) {
    for (const line of order.lines) {
      if (!line.menu_item_id || line.quantity === 0) continue;
      const entry = byItem.get(line.menu_item_id) || { menu_item_id: line.menu_item_id, name: line.name, quantity: 0 };
      entry.quantity += line.quantity;
      byItem.set(line.menu_item_id, entry);
    }
  }
  return Array.from(byItem.values());
}
