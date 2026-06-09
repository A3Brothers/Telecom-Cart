import { Router } from 'express';
import type { CartController } from '../controllers/cart.controller.js';

export function createCartRouter(controller: CartController): Router {
  const router = Router();

  router.get('/cart', controller.getCart);
  router.post('/cart/items', controller.addItem);
  router.patch('/cart/items/:itemId', controller.updateQuantity);
  router.delete('/cart/items/:itemId', controller.removeItem);
  router.delete('/cart', controller.clearCart);
  router.post('/cart/merge', controller.mergeGuestCart);

  return router;
}
