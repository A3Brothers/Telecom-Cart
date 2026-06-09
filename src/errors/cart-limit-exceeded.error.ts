export class CartLimitExceededError extends Error {
  readonly code = 'CART_LIMIT_EXCEEDED';
  readonly statusCode = 409;

  constructor(message = 'Cart item limit exceeded') {
    super(message);
    this.name = 'CartLimitExceededError';
  }
}
