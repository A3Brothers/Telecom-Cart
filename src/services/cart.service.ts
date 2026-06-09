import type { ProductCatalog, CatalogProduct } from '../catalog/product.catalog.js';
import type { CartConfig } from '../config/cart.config.js';
import type { CartClient } from '../clients/cart-client.js';
import { CartItemNotFoundError } from '../errors/cart-item-not-found.error.js';
import { CartLimitExceededError } from '../errors/cart-limit-exceeded.error.js';
import { CartNotFoundError } from '../errors/cart-not-found.error.js';
import { InsufficientStockError } from '../errors/insufficient-stock.error.js';
import { ValidationError } from '../errors/validation.error.js';
import type {
  AddItemDTO,
  Cart,
  CartItem,
  CartId,
  GuestToken,
  ItemId,
  MergeCartDTO,
  Sku,
  UpdateQuantityDTO,
  UserId,
} from '../models/cart.js';
import { toCartId, toItemId } from '../models/cart.js';

let cartSeq = 0;
let itemSeq = 0;

function nextCartId(): CartId {
  cartSeq += 1;
  return toCartId(`cart_${cartSeq}`);
}

function nextItemId(): ItemId {
  itemSeq += 1;
  return toItemId(`item_${itemSeq}`);
}

export class CartService {
  constructor(
    private readonly cartClient: CartClient,
    private readonly config: CartConfig,
    private readonly productCatalog: ProductCatalog,
  ) {}

  async getCart(userId: UserId | null, guestToken: GuestToken | null): Promise<Cart> {
    return this.findCart(userId, guestToken);
  }

  async addItem(
    userId: UserId | null,
    guestToken: GuestToken | null,
    dto: AddItemDTO,
  ): Promise<Cart> {
    this.validateQuantity(dto.quantity);
    const product = this.resolveProduct(dto.sku);
    const cart = await this.findOrCreateCart(userId, guestToken);
    const existing = cart.items.find((item) => item.sku === dto.sku);
    const newQuantity = existing ? existing.quantity + dto.quantity : dto.quantity;
    this.assertStock(dto.sku, newQuantity);

    if (existing) {
      existing.quantity = newQuantity;
      existing.name = product.name;
      existing.unitPrice = product.unitPrice;
      existing.lineTotal = this.lineTotal(newQuantity, product.unitPrice);
    } else {
      if (cart.items.length >= this.config.maxCartItems) {
        throw new CartLimitExceededError();
      }
      cart.items.push(this.newItem(dto, product));
    }

    this.recalculateTotals(cart);
    return this.cartClient.save(cart);
  }

  async updateQuantity(
    userId: UserId | null,
    guestToken: GuestToken | null,
    itemId: ItemId,
    dto: UpdateQuantityDTO,
  ): Promise<Cart> {
    this.validateQuantity(dto.quantity);
    const cart = await this.findCart(userId, guestToken);
    const item = this.findItem(cart, itemId);
    this.assertStock(item.sku, dto.quantity);
    item.quantity = dto.quantity;
    item.lineTotal = this.lineTotal(item.quantity, item.unitPrice);
    this.recalculateTotals(cart);
    return this.cartClient.save(cart);
  }

  async removeItem(
    userId: UserId | null,
    guestToken: GuestToken | null,
    itemId: ItemId,
  ): Promise<Cart> {
    const cart = await this.findCart(userId, guestToken);
    const index = cart.items.findIndex((item) => item.itemId === itemId);
    if (index === -1) {
      throw new CartItemNotFoundError();
    }
    cart.items.splice(index, 1);
    this.recalculateTotals(cart);
    return this.cartClient.save(cart);
  }

  async clearCart(userId: UserId | null, guestToken: GuestToken | null): Promise<Cart> {
    const cart = await this.findCart(userId, guestToken);
    cart.items = [];
    this.recalculateTotals(cart);
    return this.cartClient.save(cart);
  }

  async mergeGuestCart(userId: UserId, dto: MergeCartDTO): Promise<Cart> {
    const userCart = await this.cartClient.findByUserId(userId);
    const guestCart = await this.cartClient.findByGuestToken(dto.guestToken);
    this.mergeItems(userCart, guestCart);
    this.recalculateTotals(userCart);
    await this.cartClient.save(userCart);
    await this.cartClient.delete(guestCart.cartId);
    return userCart;
  }

  private async findCart(
    userId: UserId | null,
    guestToken: GuestToken | null,
  ): Promise<Cart> {
    if (userId !== null) {
      return this.cartClient.findByUserId(userId);
    }
    if (guestToken !== null) {
      return this.cartClient.findByGuestToken(guestToken);
    }
    throw new ValidationError('Identity required');
  }

  private async findOrCreateCart(
    userId: UserId | null,
    guestToken: GuestToken | null,
  ): Promise<Cart> {
    try {
      return await this.findCart(userId, guestToken);
    } catch (error) {
      if (error instanceof CartNotFoundError) {
        return this.createCart(userId, guestToken);
      }
      throw error;
    }
  }

  private createCart(userId: UserId | null, guestToken: GuestToken | null): Cart {
    return {
      cartId: nextCartId(),
      userId,
      guestToken,
      currency: this.config.currency,
      context: {
        createdAt: new Date().toISOString(),
        ttlSeconds: this.config.cartTtlSeconds,
      },
      items: [],
      subtotal: 0,
      tax: 0,
      total: 0,
    };
  }

  private newItem(dto: AddItemDTO, product: CatalogProduct): CartItem {
    return {
      itemId: nextItemId(),
      sku: dto.sku,
      name: product.name,
      quantity: dto.quantity,
      unitPrice: product.unitPrice,
      lineTotal: this.lineTotal(dto.quantity, product.unitPrice),
    };
  }

  private resolveProduct(sku: Sku): CatalogProduct {
    const product = this.productCatalog.findBySku(sku);
    if (product === undefined) {
      throw new ValidationError(`Product not found: ${sku}`);
    }
    return product;
  }

  private findItem(cart: Cart, itemId: ItemId): CartItem {
    const item = cart.items.find((i) => i.itemId === itemId);
    if (item === undefined) {
      throw new CartItemNotFoundError();
    }
    return item;
  }

  private mergeItems(userCart: Cart, guestCart: Cart): void {
    for (const guestItem of guestCart.items) {
      const existing = userCart.items.find((i) => i.sku === guestItem.sku);
      if (existing) {
        const qty = Math.max(existing.quantity, guestItem.quantity);
        existing.quantity = qty;
        existing.lineTotal = this.lineTotal(qty, existing.unitPrice);
      } else {
        userCart.items.push({ ...guestItem });
      }
    }
  }

  private validateQuantity(quantity: number): void {
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new ValidationError('Quantity must be an integer >= 1');
    }
  }

  private assertStock(sku: Sku, quantity: number): void {
    const stock = this.config.stockBySku[sku];
    if (stock === undefined || quantity > stock) {
      throw new InsufficientStockError();
    }
  }

  private lineTotal(quantity: number, unitPrice: number): number {
    return this.round(quantity * unitPrice);
  }

  private recalculateTotals(cart: Cart): void {
    cart.subtotal = this.round(
      cart.items.reduce((sum, item) => sum + item.lineTotal, 0),
    );
    cart.tax = this.round(cart.subtotal * this.config.taxRate);
    cart.total = this.round(cart.subtotal + cart.tax);
  }

  private round(value: number): number {
    return Math.round(value * 100) / 100;
  }
}
