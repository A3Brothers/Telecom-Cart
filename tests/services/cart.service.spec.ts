import { describe, it, expect, jest } from '@jest/globals';
import { productCatalog } from '../../src/catalog/product.catalog.js';
import type { CartClient } from '../../src/clients/cart-client.js';
import { cartConfig } from '../../src/config/cart.config.js';
import { CartItemNotFoundError } from '../../src/errors/cart-item-not-found.error.js';
import { CartLimitExceededError } from '../../src/errors/cart-limit-exceeded.error.js';
import { CartNotFoundError } from '../../src/errors/cart-not-found.error.js';
import { InsufficientStockError } from '../../src/errors/insufficient-stock.error.js';
import { ValidationError } from '../../src/errors/validation.error.js';
import type { Cart, CartId } from '../../src/models/cart.js';
import { toGuestToken, toItemId, toSku, toUserId } from '../../src/models/cart.js';
import { CartService } from '../../src/services/cart.service.js';
import { buildCart, buildCartItem, buildGuestCart } from '../helpers/test-factories.js';

function createMockClient(): jest.Mocked<CartClient> {
  return {
    findByGuestToken: jest.fn(),
    findByUserId: jest.fn(),
    save: jest.fn(async (cart: Cart) => cart),
    delete: jest.fn((_cartId: CartId) => Promise.resolve()),
  };
}

describe('CartService', () => {
  const userId = toUserId('user_001');
  const guestToken = toGuestToken('guest_abc');

  it('getCart returns cart', async () => {
    const client = createMockClient();
    const cart = buildCart();
    client.findByUserId.mockResolvedValue(cart);
    const service = new CartService(client, cartConfig, productCatalog);
    const result = await service.getCart(userId, null);
    expect(result.cartId).toBe(cart.cartId);
  });

  it('getCart throws CartNotFoundError', async () => {
    const client = createMockClient();
    client.findByUserId.mockRejectedValue(new CartNotFoundError());
    const service = new CartService(client, cartConfig, productCatalog);
    await expect(service.getCart(userId, null)).rejects.toThrow(CartNotFoundError);
  });

  it('addItem adds new SKU as new line', async () => {
    const client = createMockClient();
    const empty = buildCart({ items: [], subtotal: 0, tax: 0, total: 0 });
    client.findByUserId.mockRejectedValue(new CartNotFoundError());
    client.save.mockImplementation(async (c) => c);
    const service = new CartService(client, cartConfig, productCatalog);
    const result = await service.addItem(userId, null, {
      sku: toSku('SKU-A1'),
      quantity: 2,
    });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.quantity).toBe(2);
    expect(result.items[0]?.unitPrice).toBe(499);
    expect(result.items[0]?.name).toBe('Unlimited Plan');
    expect(result.items[0]?.lineTotal).toBe(998);
    expect(result.subtotal).toBe(998);
  });

  it('addItem upserts quantity when SKU exists', async () => {
    const client = createMockClient();
    const cart = buildCart({
      items: [buildCartItem({ sku: toSku('SKU-A1'), quantity: 1, unitPrice: 100, lineTotal: 100 })],
    });
    client.findByUserId.mockResolvedValue(cart);
    const service = new CartService(client, cartConfig, productCatalog);
    const result = await service.addItem(userId, null, {
      sku: toSku('SKU-A1'),
      quantity: 2,
    });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.quantity).toBe(3);
    expect(result.items[0]?.unitPrice).toBe(499);
    expect(result.items[0]?.lineTotal).toBe(1497);
  });

  it('addItem throws InsufficientStockError when quantity exceeds stock', async () => {
    const client = createMockClient();
    client.findByUserId.mockRejectedValue(new CartNotFoundError());
    const service = new CartService(client, cartConfig, productCatalog);
    await expect(
      service.addItem(userId, null, {
        sku: toSku('SKU-A1'),
        quantity: 101,
      }),
    ).rejects.toThrow(InsufficientStockError);
  });

  it('addItem throws CartLimitExceededError when at max items and SKU is new', async () => {
    const client = createMockClient();
    const stockBySku: Record<string, number> = { 'SKU-B2': 100 };
    for (let i = 0; i < 50; i += 1) {
      stockBySku[`SKU-${i}`] = 100;
    }
    const testConfig = { ...cartConfig, stockBySku };
    const items = Array.from({ length: 50 }, (_, i) =>
      buildCartItem({ sku: toSku(`SKU-${i}`), itemId: toItemId(`item_${i}`) }),
    );
    const cart = buildCart({ items });
    client.findByUserId.mockResolvedValue(cart);
    const service = new CartService(client, testConfig, productCatalog);
    await expect(
      service.addItem(userId, null, {
        sku: toSku('SKU-B2'),
        quantity: 1,
      }),
    ).rejects.toThrow(CartLimitExceededError);
  });

  it('addItem throws ValidationError when quantity < 1', async () => {
    const client = createMockClient();
    const service = new CartService(client, cartConfig, productCatalog);
    await expect(
      service.addItem(userId, null, {
        sku: toSku('SKU-A1'),
        quantity: 0,
      }),
    ).rejects.toThrow(ValidationError);
  });

  it('addItem throws ValidationError when SKU is not in catalog', async () => {
    const client = createMockClient();
    client.findByUserId.mockRejectedValue(new CartNotFoundError());
    const service = new CartService(client, cartConfig, productCatalog);
    await expect(
      service.addItem(userId, null, {
        sku: toSku('SKU-UNKNOWN'),
        quantity: 1,
      }),
    ).rejects.toThrow(ValidationError);
  });

  it('addItem uses catalog pricing regardless of stale cart line price on upsert', async () => {
    const client = createMockClient();
    const cart = buildCart({
      items: [
        buildCartItem({
          sku: toSku('SKU-A1'),
          quantity: 1,
          unitPrice: 1,
          lineTotal: 1,
          name: 'Tampered Name',
        }),
      ],
    });
    client.findByUserId.mockResolvedValue(cart);
    const service = new CartService(client, cartConfig, productCatalog);
    const result = await service.addItem(userId, null, {
      sku: toSku('SKU-A1'),
      quantity: 1,
    });
    expect(result.items[0]?.unitPrice).toBe(499);
    expect(result.items[0]?.name).toBe('Unlimited Plan');
    expect(result.items[0]?.lineTotal).toBe(998);
  });

  it('updateQuantity updates quantity correctly', async () => {
    const client = createMockClient();
    const item = buildCartItem({ quantity: 1, unitPrice: 100, lineTotal: 100 });
    const cart = buildCart({ items: [item], subtotal: 100, tax: 18, total: 118 });
    client.findByUserId.mockResolvedValue(cart);
    const service = new CartService(client, cartConfig, productCatalog);
    const result = await service.updateQuantity(userId, null, item.itemId, { quantity: 3 });
    expect(result.items[0]?.quantity).toBe(3);
  });

  it('updateQuantity throws CartItemNotFoundError when itemId not found', async () => {
    const client = createMockClient();
    client.findByUserId.mockResolvedValue(buildCart({ items: [] }));
    const service = new CartService(client, cartConfig, productCatalog);
    await expect(
      service.updateQuantity(userId, null, toItemId('missing'), { quantity: 1 }),
    ).rejects.toThrow(CartItemNotFoundError);
  });

  it('updateQuantity throws ValidationError when quantity < 1', async () => {
    const client = createMockClient();
    const item = buildCartItem();
    client.findByUserId.mockResolvedValue(buildCart({ items: [item] }));
    const service = new CartService(client, cartConfig, productCatalog);
    await expect(
      service.updateQuantity(userId, null, item.itemId, { quantity: 0 }),
    ).rejects.toThrow(ValidationError);
  });

  it('removeItem removes correct item', async () => {
    const client = createMockClient();
    const item = buildCartItem();
    const cart = buildCart({ items: [item] });
    client.findByUserId.mockResolvedValue(cart);
    const service = new CartService(client, cartConfig, productCatalog);
    const result = await service.removeItem(userId, null, item.itemId);
    expect(result.items).toHaveLength(0);
  });

  it('removeItem throws CartItemNotFoundError when itemId not found', async () => {
    const client = createMockClient();
    client.findByUserId.mockResolvedValue(buildCart({ items: [] }));
    const service = new CartService(client, cartConfig, productCatalog);
    await expect(
      service.removeItem(userId, null, toItemId('missing')),
    ).rejects.toThrow(CartItemNotFoundError);
  });

  it('clearCart empties items array', async () => {
    const client = createMockClient();
    const cart = buildCart({ items: [buildCartItem()] });
    client.findByUserId.mockResolvedValue(cart);
    const service = new CartService(client, cartConfig, productCatalog);
    const result = await service.clearCart(userId, null);
    expect(result.items).toHaveLength(0);
  });

  it('mergeGuestCart keeps higher quantity for same SKU', async () => {
    const client = createMockClient();
    const userCart = buildCart({
      items: [buildCartItem({ sku: toSku('SKU-A1'), quantity: 2, lineTotal: 200 })],
    });
    const guestCart = buildGuestCart({
      items: [buildCartItem({ sku: toSku('SKU-A1'), quantity: 5, lineTotal: 500 })],
    });
    client.findByUserId.mockResolvedValue(userCart);
    client.findByGuestToken.mockResolvedValue(guestCart);
    const service = new CartService(client, cartConfig, productCatalog);
    const result = await service.mergeGuestCart(userId, { guestToken });
    expect(result.items[0]?.quantity).toBe(5);
  });

  it('mergeGuestCart copies guest-only SKUs to user cart', async () => {
    const client = createMockClient();
    const userCart = buildCart({ items: [] });
    const guestCart = buildGuestCart({
      items: [buildCartItem({ sku: toSku('SKU-B2') })],
    });
    client.findByUserId.mockResolvedValue(userCart);
    client.findByGuestToken.mockResolvedValue(guestCart);
    const service = new CartService(client, cartConfig, productCatalog);
    const result = await service.mergeGuestCart(userId, { guestToken });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.sku).toBe(toSku('SKU-B2'));
  });

  it('mergeGuestCart deletes guest cart after merge', async () => {
    const client = createMockClient();
    const userCart = buildCart({ items: [] });
    const guestCart = buildGuestCart({ items: [] });
    client.findByUserId.mockResolvedValue(userCart);
    client.findByGuestToken.mockResolvedValue(guestCart);
    const service = new CartService(client, cartConfig, productCatalog);
    await service.mergeGuestCart(userId, { guestToken });
    expect(client.delete).toHaveBeenCalledWith(guestCart.cartId);
  });
});
