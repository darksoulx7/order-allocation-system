const express = require('express');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { createProduct, listProducts } = require('../services/productService');

const router = express.Router();

router.get('/', async (req, res, next) => {
    try {
        const page = Number.parseInt(req.query.page, 10);
        const limit = Number.parseInt(req.query.limit, 10);
        const q = typeof req.query.q === 'string' ? req.query.q : undefined;
        const result = await listProducts({
            q,
            page: Number.isFinite(page) ? page : undefined,
            limit: Number.isFinite(limit) ? limit : undefined,
        });
        res.json(result);
    } catch (err) {
        next(err);
    }
});

// Admin-only: create product. Token must carry is_admin = true.
router.post('/', requireAuth, requireAdmin, async (req, res, next) => {
    try {
        const product = await createProduct(req.body || {});
        res.status(201).json(product);
    } catch (err) {
        next(err);
    }
});

module.exports = router;
