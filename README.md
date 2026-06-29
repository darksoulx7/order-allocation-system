# Order Allocation System

A mini storefront where an admin can stock products and users can place
orders. The system guarantees that stock cannot be oversold even when many
orders race for the last few units of the same product.

Built with Node.js (Express + raw SQL — no ORM), PostgreSQL, and Next.js
(App Router).

## Stack

- **Backend**: Node.js 18+, Express, `pg`, `bcrypt`, `jsonwebtoken`
- **DB**: PostgreSQL 14
- **Frontend**: Next.js 14 (App Router) + plain CSS (no Tailwind / no UI lib)

## Repo layout

```
backend/
  schema.sql                -- tables, constraints, indexes
  src/
    server.js               -- Express bootstrap + request logging
    db/pool.js              -- pg pool + withTransaction helper
    lib/logger.js           -- JSON structured logger
    middleware/
      auth.js               -- requireAuth + requireAdmin
      rateLimit.js          -- in-memory per-user fixed-window limiter
      error.js              -- HttpError + central error handler
    routes/                 -- auth, products, orders
    services/               -- business logic (transactions live here)
  scripts/
    seed.js                 -- admin + user + 12 sample products
    concurrency-test.js     -- fires 20 parallel orders for stock=5

frontend/
  src/app/
    layout.js, nav.js, cart-drawer.js, page.js
    login/, signup/, products/, orders/, admin/products/
  src/lib/
    api.js                  -- fetch client + JWT decode
    cart.js                 -- localStorage cart with events
```

## Setup

### 1. PostgreSQL

```bash
sudo apt install -y postgresql postgresql-contrib   # if not installed
sudo service postgresql start
sudo -u postgres psql -c "ALTER USER postgres PASSWORD 'postgres';"
sudo -u postgres createdb order_alloc
```

### 2. Schema

```bash
cd backend
PGPASSWORD=postgres psql -h localhost -U postgres -d order_alloc -f schema.sql
```

### 3. Backend

```bash
cd backend
cp .env.example .env
npm install
node scripts/seed.js        # creates admin + user + 12 sample products
npm start                   # listens on http://localhost:4000
```

### 4. Frontend

```bash
cd frontend
npm install
npm run dev                 # http://localhost:3000
```

### 5. Verify concurrency safety

```bash
cd backend
node scripts/concurrency-test.js
# expects:  Succeeded: 5 / Insufficient: 15 / Final stock: 0  /  ✓ PASS
```

## Demo credentials (after seed)

| Role  | Email               | Password   | Can do                                       |
| ----- | ------------------- | ---------- | -------------------------------------------- |
| Admin | `admin@example.com` | `admin123` | Create products + everything a user can do   |
| User  | `user@example.com`  | `user123`  | Browse products, place orders, cancel them   |

## Features

### Authentication

- Signup with `name`, `email`, `password`, and an optional `is_admin` flag.
  Passwords are hashed with bcrypt (cost 10). Email uniqueness is enforced
  by a DB constraint, so duplicate signups fail even under a race.
- Login returns a JWT containing `user_id` and `is_admin`. Default expiry
  is 1 hour, configurable via `JWT_EXPIRES_IN`.
- Order routes are protected by JWT bearer middleware. The `user_id`
  attached to an order is always derived from the token — request bodies
  cannot set it.

### Catalog (products)

- Public listing with **server-side pagination** and **name search**:
  `GET /products?q=mouse&page=1&limit=8`. The page returns
  `{ page, limit, total, total_pages, data }`.
- Admin-only creation: `POST /products` requires the JWT's `is_admin`
  claim. The frontend shows the *Add Product* page only to admins, but
  the server is the source of truth (403 for non-admins).
- Out-of-stock products are surfaced in the UI with a red "Out of stock"
  pill and a disabled Add-to-Cart button.

### Cart and ordering

- Cart lives in the browser's `localStorage`. Add items, change
  quantities, or remove them from the slide-out drawer.
- Placing an order sends every cart line to `POST /orders` and clears the
  cart on success. The backend:
  - opens a transaction,
  - locks each product row with `SELECT … FOR UPDATE` (sorted by id to
    avoid deadlocks),
  - validates stock against the requested quantity,
  - decrements stock with a `WHERE stock >= $qty` guard,
  - computes the order total from product rows (never from the request),
  - inserts the `orders` row and all `order_items` in the same
    transaction.
- If any product has insufficient stock, the whole transaction rolls
  back and the API returns `409 insufficient stock for product X
  (have Y, need Z)`.

### Order history

- `GET /orders?page=&limit=&status=&q=` is **scoped to the authenticated
  user**. Pagination is offset-based with a real `COUNT(*)` query — no
  fetch-all-then-slice.
- `status` filters by `PENDING`, `COMPLETED`, or `CANCELLED`. Invalid
  values return 400.
- `q` is a case-insensitive product-name search across an order's line
  items. Implemented with an `EXISTS` subquery so orders with multiple
  matching items are not row-multiplied in the count.
- Each item in the response includes the product name (joined from
  `products`), the quantity, and the historical unit price.
- The orders page in the UI lets you combine status + search with
  paginated results, and provides a *Clear filters* button.

### Cancel

- `PATCH /orders/:id/cancel` opens a transaction, locks the order row,
  rejects if the order is already cancelled, then locks each affected
  product row in id order and restores the stock.
- Users can only cancel their own orders — guessing another user's
  order id returns 403.

### Admin

- Admin signup is exposed via a checkbox on the signup page for demo
  purposes. In a production setting this endpoint would itself be
  admin-gated.
- Admins see an extra *Add Product* link in the nav and can reach
  `/admin/products`, where they create products with name, price, and
  initial stock.

### Bonus features (all implemented)

- **Rate limiting** on `POST /orders`: 5 requests per minute per user,
  returning `429` with a `Retry-After` header when exceeded.
- **Soft delete** column on `products` (`is_deleted BOOLEAN`); the
  listing filter respects it.
- **Structured logging** with named events
  (`http.request`, `order.created`, `order.failed`,
  `order.cancelled`, `order.cancel_failed`, `unhandled.error`) emitted as
  JSON in production and pretty lines in development.
- **Additional indexing strategy** documented below.

## API reference

| Method | Path                                              | Auth      | Notes                                                          |
| ------ | ------------------------------------------------- | --------- | -------------------------------------------------------------- |
| POST   | `/auth/signup`                                    | no        | Body: `{ name, email, password, is_admin? }`                   |
| POST   | `/auth/login`                                     | no        | Body: `{ email, password }` → `{ token, user }`                |
| GET    | `/products?q=&page=&limit=`                       | no        | All params optional. Returns paginated envelope.               |
| POST   | `/products`                                       | **admin** | Body: `{ name, price, stock }`                                 |
| GET    | `/orders?page=&limit=&status=&q=`                 | user      | `status` ∈ `PENDING`/`COMPLETED`/`CANCELLED`. `q` matches product names within items. |
| POST   | `/orders`                                         | user      | Body: `{ items: [{ product_id, quantity }] }` (user_id from JWT) |
| PATCH  | `/orders/:id/cancel`                              | user      | —                                                              |

Protected routes expect `Authorization: Bearer <token>`. The user id is
always read from the verified token, never from the request body.
`POST /orders` is rate-limited to **5 requests / minute / user**.

## Schema

- **`users`**: `id`, `name`, `email UNIQUE`, `password` (bcrypt hash),
  `is_admin BOOLEAN`, `created_at`.
- **`products`**: `id`, `name`, `price NUMERIC(12,2) CHECK (>= 0)`,
  `stock INT CHECK (>= 0)`, `is_deleted BOOLEAN`, `created_at`. The
  `stock >= 0` check is a hard backstop — even if the application layer
  had a bug, the DB would reject overselling.
- **`orders`**: `id`, `user_id` FK, `total_price NUMERIC`,
  `status TEXT` constrained to `PENDING | COMPLETED | CANCELLED`,
  `created_at`, `updated_at`. Total price is computed server-side.
- **`order_items`**: `id`, `order_id` FK `ON DELETE CASCADE`,
  `product_id` FK, `quantity INT CHECK (> 0)`, `unit_price NUMERIC`.
  `unit_price` is snapshotted per item so historical orders survive
  future price changes.

## Concurrency model

The hot path is `POST /orders`. Defence is layered:

1. **One transaction wraps the whole flow.** `BEGIN` → lock → validate
   → decrement → insert order → insert items → `COMMIT`. Any failure
   rolls back the entire chain.
2. **Row-level locks via `SELECT … FOR UPDATE`** on every product in
   the order. Concurrent transactions block until the holder commits,
   then re-read the post-commit stock. PostgreSQL's default
   `READ COMMITTED` isolation is enough because `FOR UPDATE` always
   re-reads the latest committed row.
3. **Deterministic lock ordering.** Product ids are sorted ascending
   *before* the `FOR UPDATE`, so two orders touching `{1, 2}` and
   `{2, 1}` both lock in `1 → 2` order. This eliminates the classic
   cross-lock deadlock.
4. **CHECK constraint as a backstop.** `stock >= 0` means the DB itself
   rejects overselling. The `UPDATE … WHERE stock >= $qty` predicate is
   the third belt.
5. **Cancel uses the same pattern.** Lock the order row, reject if
   already cancelled (prevents double-cancel + double-restock under a
   race), then lock each product row in id order and increment stock.

**Empirical validation:** `scripts/concurrency-test.js` provisions 20
users, creates a product with `stock=5`, fires 20 parallel single-unit
orders, and asserts that exactly 5 succeed with a final stock of 0.

### Behaviour under heavy load

Lock contention scales with how many concurrent orders touch the same
product row. Orders for disjoint products run in parallel with no
contention. For one very hot product, requests serialise per row —
that's the correct trade-off: we'd rather queue than oversell. If a
hot product became a real bottleneck, the next steps would be (in
order of effort): connection-pool sizing, separating reads from writes,
or a reservation pattern with a short TTL.

## Indexing strategy

| Index                                              | Purpose                                                                                       |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `users.email UNIQUE`                               | Login lookup + race-safe uniqueness                                                           |
| `idx_orders_user_created (user_id, created_at DESC)` | Powers paginated `GET /orders` — covers both the filter and the sort, no in-memory sort     |
| `idx_order_items_order (order_id)`                 | Join + cancel-restore lookup of items, and the inner EXISTS in the orders product-name search |
| `idx_products_active` (partial, `WHERE is_deleted = FALSE`) | Keeps product-list scans small even as soft-deleted rows accumulate                   |
| Primary keys (implicit B-tree)                     | Every `FOR UPDATE` and FK join uses the PK — the lock-acquisition path                       |

Pagination is offset-based with a server-side `COUNT(*)` — no
fetch-all-then-slice. For very large result sets you would switch to
keyset pagination, but for per-user order history offset is the simpler
correct choice.

### Scaling notes (deliberately *not* added at this scale)

1. **Trigram index on `products.name`** for the `q=` search:
   ```sql
   CREATE EXTENSION pg_trgm;
   CREATE INDEX idx_products_name_trgm
       ON products USING GIN (name gin_trgm_ops);
   ```
   At ~12 rows a sequential scan beats GIN. Add this when the catalog
   crosses a few thousand rows or when ILIKE latency becomes
   user-visible.
2. **No index on `orders.status`.** The existing
   `(user_id, created_at DESC)` index already restricts to one user's
   rows; status is a small in-memory filter on that slice. A status
   index would only help admin "global pending orders" queries — which
   we don't have.
3. **EXISTS over JOIN** for the orders product-name search keeps the
   count accurate (an order with 3 matching items is still one row) and
   leverages `idx_order_items_order` for the inner lookup.

## Authentication and roles

- **Signup**: bcrypt hash (cost 10), email lowercased, uniqueness
  enforced by DB. Accepts an optional `is_admin` boolean.
- **Login**: bcrypt compare, JWT signed with `JWT_SECRET`. Payload
  contains `user_id` and `is_admin`. Expires per `JWT_EXPIRES_IN`
  (default `1h`).
- `requireAuth` middleware protects `POST /orders`,
  `PATCH /orders/:id/cancel`, and `POST /products`.
- `requireAdmin` middleware additionally protects `POST /products` —
  returns `403` if the JWT's `is_admin` is not true.
- Cancel additionally verifies the order belongs to the caller, so user
  A cannot cancel user B's orders even with a guessed id.
- The frontend decodes the JWT client-side to gate UI elements, but the
  server is the source of truth.

## Rate limiting

`POST /orders` is rate-limited to **5 requests / minute / user** via an
in-memory fixed-window limiter keyed by the authenticated user id.
Exceeding the limit returns `429` with a `Retry-After` header. For a
multi-instance deployment, swap the in-memory `Map` for Redis.

## Logging

A small structured logger (`src/lib/logger.js`) emits JSON-per-line in
production and pretty lines in development. Named events:

- `http.request` — every incoming request (method + path)
- `order.created` / `order.failed` — both branches of `POST /orders`
- `order.cancelled` / `order.cancel_failed` — both branches of cancel
- `unhandled.error` — anything that escapes to the central error handler

The output is JSON-per-line so it can be piped into any aggregator
(jq, Loki, etc.) without parsing.

## Assumptions

- Orders start as `PENDING`. The `COMPLETED` state exists in the schema
  for future use; this assignment has no fulfilment flow that would
  advance an order out of `PENDING`.
- Soft delete on products is supported at the schema and read-query
  layer but no endpoint currently writes `is_deleted = TRUE`.
- The rate-limit window is in-memory and resets on server restart. For
  production, Redis.
- `is_admin` can be claimed at signup via the UI checkbox — fine for a
  demo. In production an admin-creation endpoint would itself be
  admin-gated.

## What's deliberately not built

- OAuth, refresh tokens, RBAC beyond a single boolean — assignment said
  to keep auth minimal.
- Multi-instance rate limiting (would need Redis).
- A real fulfilment flow that transitions `PENDING → COMPLETED`.
