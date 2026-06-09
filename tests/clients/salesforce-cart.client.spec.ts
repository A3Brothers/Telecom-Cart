import { describe, it, expect, beforeEach } from '@jest/globals';
import { CartExpiredError } from '../../src/errors/cart-expired.error.js';
import { CartNotFoundError } from '../../src/errors/cart-not-found.error.js';
import { SalesforceCartClient } from '../../src/clients/salesforce-cart.client.js';
import { buildCart, buildGuestCart } from '../helpers/test-factories.js';
import { toUserId } from '../../src/models/cart.js';

describe('SalesforceCartClient', () => {
  let client: SalesforceCartClient;

  beforeEach(() => {
    client = new SalesforceCartClient();
  });

  it('findByUserId returns cart when found', async () => {
    const cart = buildCart({ userId: toUserId('user_1') });
    await client.save(cart);
    const found = await client.findByUserId(toUserId('user_1'));
    expect(found.cartId).toBe(cart.cartId);
  });

  it('findByUserId throws CartNotFoundError when not found', async () => {
    await expect(client.findByUserId(toUserId('missing'))).rejects.toThrow(
      CartNotFoundError,
    );
  });

  it('findByGuestToken returns cart when found', async () => {
    const cart = buildGuestCart();
    await client.save(cart);
    const token = cart.guestToken;
    if (token === null) {
      throw new Error('guestToken required');
    }
    const found = await client.findByGuestToken(token);
    expect(found.cartId).toBe(cart.cartId);
  });

  it('findByGuestToken throws CartNotFoundError when not found', async () => {
    const cart = buildGuestCart();
    const token = cart.guestToken;
    if (token === null) {
      throw new Error('guestToken required');
    }
    await expect(client.findByGuestToken(token)).rejects.toThrow(CartNotFoundError);
  });

  it('save creates a new cart', async () => {
    const saved = await client.save(buildCart());
    expect(saved.cartId).toBeDefined();
  });

  it('save updates an existing cart', async () => {
    const cart = buildCart();
    await client.save(cart);
    cart.subtotal = 999;
    const updated = await client.save(cart);
    expect(updated.subtotal).toBe(999);
  });

  it('TTL not elapsed — findByUserId returns cart', async () => {
    const cart = buildCart({
      context: { createdAt: new Date().toISOString(), ttlSeconds: 86400 },
    });
    await client.save(cart);
    const found = await client.findByUserId(cart.userId ?? toUserId('user_001'));
    expect(found.cartId).toBe(cart.cartId);
  });

  it('TTL elapsed — findByUserId throws CartExpiredError', async () => {
    const past = new Date(Date.now() - 2 * 86400 * 1000).toISOString();
    const cart = buildCart({
      context: { createdAt: past, ttlSeconds: 86400 },
    });
    await client.save(cart);
    await expect(
      client.findByUserId(cart.userId ?? toUserId('user_001')),
    ).rejects.toThrow(CartExpiredError);
  });
});
