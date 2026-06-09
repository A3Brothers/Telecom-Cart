export class CartItemNotFoundError extends Error {
  readonly code = 'CART_ITEM_NOT_FOUND';
  readonly statusCode = 404;

  constructor(message = 'Cart item not found') {
    super(message);
    this.name = 'CartItemNotFoundError';
  }
}
