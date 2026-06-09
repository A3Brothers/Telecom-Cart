import express from 'express';
import { productCatalog } from './catalog/product.catalog.js';
import { cartConfig } from './config/cart.config.js';
import { SalesforceCartClient } from './clients/salesforce-cart.client.js';
import { CartController } from './controllers/cart.controller.js';
import { errorHandler } from './middleware/error-handler.js';
import { createCartRouter } from './routes/cart.routes.js';
import { CartService } from './services/cart.service.js';

const cartClient = new SalesforceCartClient();
const cartService = new CartService(cartClient, cartConfig, productCatalog);
const cartController = new CartController(cartService);

export const app = express();

app.use(express.json());
app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});
app.use('/api/v1', createCartRouter(cartController));
app.use(errorHandler);
