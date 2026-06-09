export class CartExpiredError extends Error {
  readonly code = 'CART_EXPIRED';
  readonly statusCode = 410;

  constructor(message = 'Cart context expired') {
    super(message);
    this.name = 'CartExpiredError';
  }
}
