import type { Request, Response, NextFunction } from 'express';
import { UnauthorizedError } from '../errors/unauthorized.error.js';
import { ValidationError } from '../errors/validation.error.js';
import type {
  AddItemDTO,
  GuestToken,
  ItemId,
  MergeCartDTO,
  UserId,
} from '../models/cart.js';
import { toGuestToken, toItemId, toSku, toUserId } from '../models/cart.js';
import type { CartService } from '../services/cart.service.js';

interface Identity {
  userId: UserId | null;
  guestToken: GuestToken | null;
}

export class CartController {
  constructor(private readonly cartService: CartService) {}

  getCart = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const identity = this.extractIdentity(req);
      const cart = await this.cartService.getCart(identity.userId, identity.guestToken);
      res.status(200).json(cart);
    } catch (error) {
      next(error);
    }
  };

  addItem = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const identity = this.extractIdentity(req);
      const dto = this.parseAddItemBody(req.body);
      const cart = await this.cartService.addItem(identity.userId, identity.guestToken, dto);
      res.status(201).json(cart);
    } catch (error) {
      next(error);
    }
  };

  updateQuantity = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const identity = this.extractIdentity(req);
      const itemId = this.parseItemId(req.params['itemId']);
      const dto = this.parseUpdateQuantityBody(req.body);
      const cart = await this.cartService.updateQuantity(
        identity.userId,
        identity.guestToken,
        itemId,
        dto,
      );
      res.status(200).json(cart);
    } catch (error) {
      next(error);
    }
  };

  removeItem = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const identity = this.extractIdentity(req);
      const itemId = this.parseItemId(req.params['itemId']);
      const cart = await this.cartService.removeItem(
        identity.userId,
        identity.guestToken,
        itemId,
      );
      res.status(200).json(cart);
    } catch (error) {
      next(error);
    }
  };

  clearCart = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const identity = this.extractIdentity(req);
      await this.cartService.clearCart(identity.userId, identity.guestToken);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  };

  mergeGuestCart = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = this.extractUserOnly(req);
      const dto = this.parseMergeBody(req.body);
      const cart = await this.cartService.mergeGuestCart(userId, dto);
      res.status(200).json(cart);
    } catch (error) {
      next(error);
    }
  };

  private extractIdentity(req: Request): Identity {
    const authHeader = req.header('Authorization');
    console.log('authHeader', authHeader);
    const guestHeader = req.header('X-Guest-Token');
    const hasAuth = authHeader !== undefined && authHeader.length > 0;
    const hasGuest = guestHeader !== undefined && guestHeader.length > 0;

    if (!hasAuth && !hasGuest) {
      throw new UnauthorizedError();
    }
    if (hasAuth && hasGuest) {
      throw new ValidationError('Provide only one auth header');
    }

    if (hasAuth) {
      return { userId: this.parseBearer(authHeader), guestToken: null };
    }

    return { userId: null, guestToken: toGuestToken(guestHeader ?? '') };
  }

  private extractUserOnly(req: Request): UserId {
    const authHeader = req.header('Authorization');
    if (authHeader === undefined || authHeader.length === 0) {
      throw new UnauthorizedError();
    }
    return this.parseBearer(authHeader);
  }

  private parseBearer(header: string): UserId {
    const prefix = 'Bearer ';
    if (!header.startsWith(prefix)) {
      throw new ValidationError('Invalid Authorization header');
    }
    const token = header.slice(prefix.length).trim();
    if (token.length === 0) {
      throw new ValidationError('Invalid Authorization header');
    }
    return toUserId(token);
  }

  private parseAddItemBody(body: unknown): AddItemDTO {
    if (typeof body !== 'object' || body === null) {
      throw new ValidationError('Invalid request body');
    }
    const sku = Reflect.get(body, 'sku');
    const name = Reflect.get(body, 'name');
    const quantity = Reflect.get(body, 'quantity');
    const unitPrice = Reflect.get(body, 'unitPrice');

    if (typeof sku !== 'string' || typeof name !== 'string') {
      throw new ValidationError('Invalid request body');
    }
    if (typeof quantity !== 'number' || typeof unitPrice !== 'number') {
      throw new ValidationError('Invalid request body');
    }

    return {
      sku: toSku(sku),
      name,
      quantity,
      unitPrice,
    };
  }

  private parseUpdateQuantityBody(body: unknown): { quantity: number } {
    if (typeof body !== 'object' || body === null) {
      throw new ValidationError('Invalid request body');
    }
    const quantity = Reflect.get(body, 'quantity');
    if (typeof quantity !== 'number') {
      throw new ValidationError('Invalid request body');
    }
    return { quantity };
  }

  private parseMergeBody(body: unknown): MergeCartDTO {
    if (typeof body !== 'object' || body === null) {
      throw new ValidationError('Invalid request body');
    }
    const guestToken = Reflect.get(body, 'guestToken');
    if (typeof guestToken !== 'string') {
      throw new ValidationError('Invalid guestToken');
    }
    return { guestToken: toGuestToken(guestToken) };
  }

  private parseItemId(param: string | undefined): ItemId {
    if (param === undefined) {
      throw new ValidationError('Invalid itemId');
    }
    return toItemId(param);
  }
}
