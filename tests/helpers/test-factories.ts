import type { Cart, CartItem } from '../../src/models/cart.js';
import {
  toCartId,
  toGuestToken,
  toItemId,
  toSku,
  toUserId,
} from '../../src/models/cart.js';

export function buildCartItem(overrides?: Partial<CartItem>): CartItem {
  const defaults: CartItem = {
    itemId: toItemId('item_default'),
    sku: toSku('SKU-A1'),
    name: 'Unlimited Plan',
    quantity: 1,
    unitPrice: 499,
    lineTotal: 499,
  };
  return { ...defaults, ...overrides };
}

export function buildCart(overrides?: Partial<Cart>): Cart {
  const defaults: Cart = {
    cartId: toCartId('cart_default'),
    userId: toUserId('user_001'),
    guestToken: null,
    currency: 'INR',
    context: {
      createdAt: new Date().toISOString(),
      ttlSeconds: 86400,
    },
    items: [buildCartItem()],
    subtotal: 499,
    tax: 89.82,
    total: 588.82,
  };
  return { ...defaults, ...overrides };
}

export function buildGuestCart(overrides?: Partial<Cart>): Cart {
  return buildCart({
    userId: null,
    guestToken: toGuestToken('guest_abc'),
    ...overrides,
  });
}
