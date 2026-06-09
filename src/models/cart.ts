export type CartId = string & { readonly _brand: 'CartId' };
export type ItemId = string & { readonly _brand: 'ItemId' };
export type Sku = string & { readonly _brand: 'Sku' };
export type UserId = string & { readonly _brand: 'UserId' };
export type GuestToken = string & { readonly _brand: 'GuestToken' };

export function isCartId(value: string): value is CartId {
  return value.length > 0;
}

export function isItemId(value: string): value is ItemId {
  return value.length > 0;
}

export function isSku(value: string): value is Sku {
  return value.length > 0;
}

export function isUserId(value: string): value is UserId {
  return value.length > 0;
}

export function isGuestToken(value: string): value is GuestToken {
  return value.length > 0;
}

export function toCartId(value: string): CartId {
  if (!isCartId(value)) {
    throw new Error('Invalid CartId');
  }
  return value;
}

export function toItemId(value: string): ItemId {
  if (!isItemId(value)) {
    throw new Error('Invalid ItemId');
  }
  return value;
}

export function toSku(value: string): Sku {
  if (!isSku(value)) {
    throw new Error('Invalid Sku');
  }
  return value;
}

export function toUserId(value: string): UserId {
  if (!isUserId(value)) {
    throw new Error('Invalid UserId');
  }
  return value;
}

export function toGuestToken(value: string): GuestToken {
  if (!isGuestToken(value)) {
    throw new Error('Invalid GuestToken');
  }
  return value;
}

export interface CartContext {
  createdAt: string;
  ttlSeconds: number;
}

export interface CartItem {
  itemId: ItemId;
  sku: Sku;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Cart {
  cartId: CartId;
  userId: UserId | null;
  guestToken: GuestToken | null;
  currency: 'INR';
  context: CartContext;
  items: CartItem[];
  subtotal: number;
  tax: number;
  total: number;
}

export interface AddItemDTO {
  sku: Sku;
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface UpdateQuantityDTO {
  quantity: number;
}

export interface MergeCartDTO {
  guestToken: GuestToken;
}
