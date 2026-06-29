const { pool } = require('../db/pool');
const { HttpError } = require('../middleware/error');

async function createProduct({ name, price, stock }) {
    if (!name || typeof name !== 'string' || !name.trim()) {
        throw new HttpError(400, 'name is required');
    }
    if (typeof price !== 'number' || price < 0) {
        throw new HttpError(400, 'price must be a non-negative number');
    }
    if (!Number.isInteger(stock) || stock < 0) {
        throw new HttpError(400, 'stock must be a non-negative integer');
    }

    const { rows } = await pool.query(
        `INSERT INTO products (name, price, stock)
         VALUES ($1, $2, $3)
         RETURNING id, name, price, stock, created_at`,
        [name.trim(), price, stock],
    );
    return rows[0];
}

/**
 * Paginated + searchable product listing.
 * Returns the same envelope shape as listOrders so the frontend can render
 * either with one pagination component.
 *
 *   { page, limit, total, total_pages, data }
 *
 * Both the COUNT(*) and the data SELECT share the same WHERE predicate
 * (built in `whereClause` + `params`) so total and rows can never drift.
 */
async function listProducts({ q, page, limit } = {}) {
    const safePage = Math.max(1, Number.isInteger(page) ? page : 1);
    const safeLimit = Math.min(100, Math.max(1, Number.isInteger(limit) ? limit : 12));
    const offset = (safePage - 1) * safeLimit;

    const searchTerm = typeof q === 'string' && q.trim() ? q.trim() : null;

    // Param $1 is shared; LIMIT/OFFSET use $2/$3 in the data query only.
    const whereClause = `
        WHERE is_deleted = FALSE
          AND ($1::text IS NULL OR name ILIKE '%' || $1 || '%')
    `;
    const baseParams = [searchTerm];

    const { rows: countRows } = await pool.query(
        `SELECT COUNT(*)::bigint AS total FROM products ${whereClause}`,
        baseParams,
    );
    const total = Number(countRows[0].total);

    const { rows } = await pool.query(
        `SELECT id, name, price, stock, created_at
         FROM products
         ${whereClause}
         ORDER BY id ASC
         LIMIT $2 OFFSET $3`,
        [...baseParams, safeLimit, offset],
    );

    return {
        page: safePage,
        limit: safeLimit,
        total,
        total_pages: Math.max(1, Math.ceil(total / safeLimit)),
        data: rows,
    };
}

module.exports = { createProduct, listProducts };
