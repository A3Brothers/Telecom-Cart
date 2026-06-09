# PROMPTS.md

## Prompt 1 — Full implementation from specs

**Prompt given:**

Read these two files completely before writing a single line of code:

docs/specs/architecture.md
docs/specs/api.md

Implement the full project from these two specs in the exact order below. Do not skip any step. Do not add any file, folder, abstraction, or feature not mentioned in the specs.
Step 1 — Config
Create src/config/cart.config.ts with all values from the config table in architecture.md: cartTtlSeconds, maxCartItems, taxRate, currency, stockBySku. Export a default cartConfig object and a CartConfig type.
Step 2 — Models
Create src/models/cart.ts with all branded types (CartId, ItemId, Sku, UserId, GuestToken), all interfaces (CartContext, CartItem, Cart), and all DTOs (AddItemDTO, UpdateQuantityDTO, MergeCartDTO) exactly as defined in architecture.md. No extra fields.
Step 3 — Error classes
Create all 7 error classes in src/errors/. Each must extend Error with readonly code: string and readonly statusCode: number. Files and codes exactly as in the error table in architecture.md.
Step 4 — Client interface
Create src/clients/cart-client.ts with the CartClient interface exactly as defined in architecture.md. Four methods: findByGuestToken, findByUserId, save, delete.
Step 5 — SalesforceCartClient
Create src/clients/salesforce-cart.client.ts implementing CartClient with an in-memory Map<string, Cart>.

save handles both create and update — no separate create method.
TTL check runs inside every findByGuestToken and findByUserId before returning. TTL check logic: const created = new Date(cart.context.createdAt).getTime(); const now = Date.now(); if (now - created > cart.context.ttlSeconds * 1000) throw new CartExpiredError().
findByGuestToken and findByUserId throw CartNotFoundError if no cart found.
delete removes cart from Map silently if not found.

Step 6 — CartService
Create src/services/cart.service.ts. Constructor accepts cartClient: CartClient and config: CartConfig. Service never imports Express types. Implement these methods:

getCart(userId, guestToken) — finds cart, returns it or throws CartNotFoundError
addItem(userId, guestToken, dto: AddItemDTO) — creates cart implicitly if none exists; checks stock against config.stockBySku; throws InsufficientStockError if exceeded; throws CartLimitExceededError if at config.maxCartItems and SKU is new; upserts if SKU exists; snapshots unitPrice; recalculates totals; saves and returns cart
updateQuantity(userId, guestToken, itemId, dto: UpdateQuantityDTO) — finds cart; finds item or throws CartItemNotFoundError; validates qty >= 1; checks stock; recalculates totals; saves and returns cart
removeItem(userId, guestToken, itemId) — finds cart; removes item or throws CartItemNotFoundError; recalculates totals; saves and returns cart
clearCart(userId, guestToken) — finds cart; empties items; recalculates totals; saves and returns cart
mergeGuestCart(userId, guestToken) — finds both carts; for each guest SKU if same SKU in user cart keep higher quantity else copy line; recalculate totals; save user cart; delete guest cart; return user cart
Private recalculateTotals(cart) — subtotal = sum of lineTotal; tax = round config.taxRate * subtotal to 2dp; total = round subtotal + tax to 2dp

Step 7 — CartController
Create src/controllers/cart.controller.ts. Each method:

Extracts identity from headers: Authorization: Bearer <token> → userId, X-Guest-Token → guestToken. If neither present throw UnauthorizedError. If both present throw ValidationError.
Calls the correct service method with plain values.
Sets HTTP status codes exactly per api.md success status summary.
Never contains business logic.

Step 8 — Routes
Create src/routes/cart.routes.ts. Register exactly these 6 routes, no logic:

GET /cart → controller.getCart
POST /cart/items → controller.addItem
PATCH /cart/items/:itemId → controller.updateQuantity
DELETE /cart/items/:itemId → controller.removeItem
DELETE /cart → controller.clearCart
POST /cart/merge → controller.mergeGuestCart

Step 9 — Middleware
Create src/middleware/error-handler.ts. Single Express error handler registered last. Reads statusCode and code from thrown error. Returns { "error": { "code": "...", "message": "..." } }. Falls back to 500 and INTERNAL_ERROR if no statusCode present.
Step 10 — App and Server
Create src/app.ts: Express app, express.json(), mount cart routes at /api/v1, GET /health returns { "status": "ok" }, register error handler last. Wire dependencies: new SalesforceCartClient() → new CartService(cartClient, cartConfig) → new CartController(cartService).
Create src/server.ts: import app, listen on process.env.PORT or 3000.
Step 11 — Package config
Create package.json with:

dependencies: express
devDependencies: typescript, tsx, @types/node, @types/express, jest, ts-jest, @types/jest
scripts: dev (tsx watch), build (tsc), start (node dist/server.js), test (jest with --testPathIgnorePatterns=integration)

Create tsconfig.json with strict mode, target ES2022, module NodeNext, outDir dist.
Create jest.config.ts with ts-jest preset, testMatch **/tests/**/*.spec.ts, testPathIgnorePatterns integration.
Create .gitignore ignoring node_modules, dist.
Step 12 — Test helpers
Create tests/helpers/test-factories.ts with:

buildCart(overrides?: Partial<Cart>): Cart — returns a fully typed cart with sensible defaults
buildCartItem(overrides?: Partial<CartItem>): CartItem — returns a fully typed item
buildGuestCart(overrides?: Partial<Cart>): Cart — returns a cart with guestToken set and userId null

Step 13 — Client unit tests
Create tests/clients/salesforce-cart.client.spec.ts using a real SalesforceCartClient instance. Cover:

findByUserId returns cart when found
findByUserId throws CartNotFoundError when not found
findByGuestToken returns cart when found
findByGuestToken throws CartNotFoundError when not found
save creates a new cart
save updates an existing cart
TTL not elapsed — findByUserId returns cart
TTL elapsed — findByUserId throws CartExpiredError

Step 14 — Service unit tests
Create tests/services/cart.service.spec.ts with a jest.fn() mocked CartClient. Cover:

getCart returns cart
getCart throws CartNotFoundError
addItem adds new SKU as new line
addItem upserts quantity when SKU exists
addItem throws InsufficientStockError when quantity exceeds stock
addItem throws CartLimitExceededError when at max items and SKU is new
addItem throws ValidationError when quantity < 1
updateQuantity updates quantity correctly
updateQuantity throws CartItemNotFoundError when itemId not found
updateQuantity throws ValidationError when quantity < 1
removeItem removes correct item
removeItem throws CartItemNotFoundError when itemId not found
clearCart empties items array
mergeGuestCart keeps higher quantity for same SKU
mergeGuestCart copies guest-only SKUs to user cart
mergeGuestCart deletes guest cart after merge

Step 15 — Integration scaffold
Create tests/integration/cart-api.spec.ts with a single describe.skip('cart API integration', () => {}) block. No implementation.
Step 16 — README
Create README.md with:

Setup: npm install
Run dev: npm run dev
Build: npm run build
Test: npm test
Decisions and tradeoffs section: explain implicit cart creation, in-memory TTL simulation, config injection, why stock is not accepted from request body
Known gaps section: integration tests not implemented, no real Salesforce client, no auth token parsing

---

### What I accepted
- The TTL validation and context expiration handling in SalesforceCartClient aligned with the architecture and API specifications, so no changes were required.
- The guest cart merge flow behaved as expected and matched the intended business rules.
- Request validation and error responses were implemented consistently with the API contract and were accepted as is.

### What I edited and why
- Added temporary logging around the authentication flow to verify behavior and troubleshoot requests using two different authentication header keys.
- Identified a limitation where inventory is not validated and product pricing is accepted directly from the client. In a production system, pricing and inventory should be sourced and validated server-side to prevent client-side manipulation.

---

## Prompt 2 — Implement in memory inventory store

**Prompt given:**
Currently the API accepts `unitPrice` from the client request and stores/calculates cart totals using that value. This creates a trust boundary issue because a client can manipulate the price before sending the request.

Refactor the implementation so that pricing is never accepted from the frontend.

Requirements:

1. Remove `unitPrice` from all request DTOs, validation schemas, and API contracts.
2. The client should only send a product identifier (e.g. `sku`, `productCode`, or equivalent) and quantity.
3. Introduce an internal product catalog/store/service that maps product identifiers to product details and pricing.
4. When an item is added to the cart:

   * Validate that the product identifier exists.
   * Fetch the product information internally.
   * Populate the cart item price using the internally managed product data.
   * Ignore any price value provided by the client.
5. Cart totals must always be calculated using server-side pricing.
6. Return a validation error if the requested product identifier does not exist.
7. Update unit tests and integration tests to verify:

   * Client-provided prices are not used.
   * Correct pricing is loaded from the internal catalog.
   * Invalid product identifiers are rejected.
8. Keep the implementation simple and aligned with the existing architecture. Do not introduce a database or external service. An in-memory product catalog is sufficient for this assignment.

Before making changes, identify all places where `unitPrice` enters the system and provide a brief summary of the proposed modifications.


### What I accepted
- Replaced client-supplied pricing with server-side catalog pricing. Product prices are now resolved internally using the product identifier, ensuring cart calculations cannot be manipulated by frontend input.

### What I edited and why
-