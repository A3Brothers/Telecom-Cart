export class CartNotFoundError extends Error {
  readonly code = 'CART_NOT_FOUND';
  readonly statusCode = 404;

  constructor(message = 'Cart not found') {
    super(message);
    this.name = 'CartNotFoundError';
  }
}
