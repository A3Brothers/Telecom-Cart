import { CartExpiredError } from '../errors/cart-expired.error.js';
import { CartNotFoundError } from '../errors/cart-not-found.error.js';
import type { Cart, CartId, GuestToken, UserId } from '../models/cart.js';
import type { CartClient } from './cart-client.js';

export class SalesforceCartClient implements CartClient {
  private readonly store = new Map<string, Cart>();

  async findByGuestToken(token: GuestToken): Promise<Cart> {
    const cart = this.findByGuest(token);
    if (cart === undefined) {
      throw new CartNotFoundError();
    }
    this.assertNotExpired(cart);
    return cart;
  }

  async findByUserId(id: UserId): Promise<Cart> {
    const cart = this.findByUser(id);
    if (cart === undefined) {
      throw new CartNotFoundError();
    }
    this.assertNotExpired(cart);
    return cart;
  }

  async save(cart: Cart): Promise<Cart> {
    if (this.store.has(cart.cartId)) {
      this.assertNotExpired(cart);
    }
    this.store.set(cart.cartId, cart);
    return cart;
  }

  async delete(cartId: CartId): Promise<void> {
    this.store.delete(cartId);
  }

  private findByGuest(token: GuestToken): Cart | undefined {
    for (const cart of this.store.values()) {
      if (cart.guestToken === token) {
        return cart;
      }
    }
    return undefined;
  }

  private findByUser(id: UserId): Cart | undefined {
    for (const cart of this.store.values()) {
      if (cart.userId === id) {
        return cart;
      }
    }
    return undefined;
  }

  private assertNotExpired(cart: Cart): void {
    const created = new Date(cart.context.createdAt).getTime();
    const now = Date.now();
    if (now - created > cart.context.ttlSeconds * 1000) {
      throw new CartExpiredError();
    }
  }
}
