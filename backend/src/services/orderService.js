const { pool, withTransaction } = require('../db/pool');
const { HttpError } = require('../middleware/error');

function normalizeItems(items) {
    if (!Array.isArray(items) || items.length === 0) {
        throw new HttpError(400, 'items must be a non-empty array');
    }
    // Merge duplicate product_ids and validate.
    const merged = new Map();
    for (const it of items) {
        const pid = Number(it?.product_id);
        const qty = Number(it?.quantity);
        if (!Number.isInteger(pid) || pid <= 0) {
            throw new HttpError(400, 'product_id must be a positive integer');
        }
        if (!Number.isInteger(qty) || qty <= 0) {
            throw new HttpError(400, 'quantity must be a positive integer');
        }
        merged.set(pid, (merged.get(pid) || 0) + qty);
    }
    return [...merged.entries()].map(([product_id, quantity]) => ({
        product_id,
        quantity,
    }));
}

async function createOrder({ userId, items }) {
    const normalized = normalizeItems(items);

    // Lock in deterministic id-ascending order to avoid deadlocks
    // when two concurrent orders touch overlapping products.
    const productIds = normalized
        .map((i) => i.product_id)
        .sort((a, b) => a - b);

    return withTransaction(async (client) => {
        const { rows: products } = await client.query(
            `SELECT id, name, price, stock
             FROM products
             WHERE id = ANY($1::bigint[]) AND is_deleted = FALSE
             ORDER BY id ASC
             FOR UPDATE`,
            [productIds],
        );

        if (products.length !== productIds.length) {
            throw new HttpError(404, 'one or more products not found');
        }

        const byId = new Map(products.map((p) => [Number(p.id), p]));
        let total = 0;
        const itemRows = [];

        for (const { product_id, quantity } of normalized) {
            const p = byId.get(product_id);
            if (p.stock < quantity) {
                throw new HttpError(
                    409,
                    `insufficient stock for product ${product_id} (have ${p.stock}, need ${quantity})`,
                );
            }
            const unitPrice = Number(p.price);
            total += unitPrice * quantity;
            itemRows.push({ product_id, product_name: p.name, quantity, unitPrice });
        }

        // Decrement stock with a guard predicate as belt-and-suspenders.
        for (const { product_id, quantity } of normalized) {
            const { rowCount } = await client.query(
                `UPDATE products
                 SET stock = stock - $1
                 WHERE id = $2 AND stock >= $1`,
                [quantity, product_id],
            );
            if (rowCount !== 1) {
                throw new HttpError(409, `stock changed for product ${product_id}`);
            }
        }

        const { rows: orderRows } = await client.query(
            `INSERT INTO orders (user_id, total_price, status)
             VALUES ($1, $2, 'PENDING')
             RETURNING id, status, total_price, created_at`,
            [userId, total],
        );
        const order = orderRows[0];

        // Bulk insert items via unnest for a single round trip.
        await client.query(
            `INSERT INTO order_items (order_id, product_id, quantity, unit_price)
             SELECT $1, p, q, u
             FROM UNNEST($2::bigint[], $3::int[], $4::numeric[]) AS t(p, q, u)`,
            [
                order.id,
                itemRows.map((r) => r.product_id),
                itemRows.map((r) => r.quantity),
                itemRows.map((r) => r.unitPrice),
            ],
        );

        return {
            id: order.id,
            status: order.status,
            total_price: Number(order.total_price),
            created_at: order.created_at,
            items: itemRows.map((r) => ({
                product_id: r.product_id,
                product_name: r.product_name,
                quantity: r.quantity,
                unit_price: r.unitPrice,
            })),
        };
    });
}

async function cancelOrder({ userId, orderId }) {
    return withTransaction(async (client) => {
        const { rows } = await client.query(
            `SELECT id, user_id, status
             FROM orders
             WHERE id = $1
             FOR UPDATE`,
            [orderId],
        );
        const order = rows[0];
        if (!order) throw new HttpError(404, 'order not found');
        if (Number(order.user_id) !== Number(userId)) {
            throw new HttpError(403, 'cannot cancel another user\'s order');
        }
        if (order.status === 'CANCELLED') {
            throw new HttpError(409, 'order is already cancelled');
        }
        if (order.status === 'COMPLETED') {
            throw new HttpError(409, 'completed order cannot be cancelled');
        }

        // Lock the product rows we need to restock, ordered to avoid deadlocks.
        const { rows: items } = await client.query(
            `SELECT product_id, quantity
             FROM order_items
             WHERE order_id = $1
             ORDER BY product_id ASC`,
            [orderId],
        );

        for (const { product_id, quantity } of items) {
            await client.query(
                `SELECT id FROM products WHERE id = $1 FOR UPDATE`,
                [product_id],
            );
            await client.query(
                `UPDATE products SET stock = stock + $1 WHERE id = $2`,
                [quantity, product_id],
            );
        }

        await client.query(
            `UPDATE orders
             SET status = 'CANCELLED', updated_at = NOW()
             WHERE id = $1`,
            [orderId],
        );

        return { id: Number(orderId), status: 'CANCELLED' };
    });
}

const VALID_STATUSES = ['PENDING', 'COMPLETED', 'CANCELLED'];

/**
 * Paginated + filterable order listing scoped to the authenticated user.
 *
 * Filters:
 *   - status: one of PENDING / COMPLETED / CANCELLED (case-insensitive). Invalid → 400.
 *   - q:      product-name substring; matches orders containing at least one
 *             item whose product name ILIKE %q%. Uses EXISTS to avoid the
 *             row-multiplication a plain JOIN would cause when an order has
 *             multiple items.
 *
 * The same WHERE predicate is shared by the COUNT(*) and the data query so
 * the reported total can never drift from the rows returned.
 */
async function listOrders({ userId, page, limit, status, q } = {}) {
    const safePage = Math.max(1, Number.isInteger(page) ? page : 1);
    const safeLimit = Math.min(100, Math.max(1, Number.isInteger(limit) ? limit : 10));
    const offset = (safePage - 1) * safeLimit;

    let statusFilter = null;
    if (typeof status === 'string' && status.trim()) {
        const normalized = status.trim().toUpperCase();
        if (!VALID_STATUSES.includes(normalized)) {
            throw new HttpError(
                400,
                `status must be one of ${VALID_STATUSES.join(', ')}`,
            );
        }
        statusFilter = normalized;
    }
    const searchTerm = typeof q === 'string' && q.trim() ? q.trim() : null;

    // $1 user, $2 status (nullable), $3 search term (nullable).
    const whereClause = `
        WHERE o.user_id = $1
          AND ($2::text IS NULL OR o.status = $2)
          AND ($3::text IS NULL OR EXISTS (
                SELECT 1
                FROM order_items oi
                JOIN products p ON p.id = oi.product_id
                WHERE oi.order_id = o.id
                  AND p.name ILIKE '%' || $3 || '%'
              ))
    `;
    const baseParams = [userId, statusFilter, searchTerm];

    const { rows: countRows } = await pool.query(
        `SELECT COUNT(*)::bigint AS total FROM orders o ${whereClause}`,
        baseParams,
    );
    const total = Number(countRows[0].total);

    const { rows } = await pool.query(
        `SELECT o.id, o.status, o.total_price, o.created_at,
                COALESCE(
                    json_agg(
                        json_build_object(
                            'product_id',   oi.product_id,
                            'product_name', p.name,
                            'quantity',     oi.quantity,
                            'unit_price',   oi.unit_price
                        )
                        ORDER BY oi.id
                    ) FILTER (WHERE oi.id IS NOT NULL),
                    '[]'::json
                ) AS items
         FROM orders o
         LEFT JOIN order_items oi ON oi.order_id = o.id
         LEFT JOIN products p ON p.id = oi.product_id
         ${whereClause}
         GROUP BY o.id
         ORDER BY o.created_at DESC, o.id DESC
         LIMIT $4 OFFSET $5`,
        [...baseParams, safeLimit, offset],
    );

    return {
        page: safePage,
        limit: safeLimit,
        total,
        total_pages: Math.max(1, Math.ceil(total / safeLimit)),
        data: rows.map((r) => ({
            ...r,
            total_price: Number(r.total_price),
        })),
    };
}

module.exports = { createOrder, cancelOrder, listOrders };
