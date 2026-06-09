import type { Cart, CartId, GuestToken, UserId } from '../models/cart.js';

export interface CartClient {
  findByGuestToken(token: GuestToken): Promise<Cart>;
  findByUserId(id: UserId): Promise<Cart>;
  save(cart: Cart): Promise<Cart>;
  delete(cartId: CartId): Promise<void>;
}
