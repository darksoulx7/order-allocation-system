const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { rateLimit } = require('../middleware/rateLimit');
const logger = require('../lib/logger');
const {
    createOrder,
    cancelOrder,
    listOrders,
} = require('../services/orderService');

const router = express.Router();

router.use(requireAuth);

// 5 orders / minute / user (bonus requirement).
const orderRateLimit = rateLimit({ windowMs: 60_000, max: 5 });

router.get('/', async (req, res, next) => {
    try {
        const page = Number.parseInt(req.query.page, 10) || 1;
        const limit = Number.parseInt(req.query.limit, 10) || 10;
        const status = typeof req.query.status === 'string' ? req.query.status : undefined;
        const q = typeof req.query.q === 'string' ? req.query.q : undefined;
        const result = await listOrders({
            userId: req.user.id,
            page,
            limit,
            status,
            q,
        });
        res.json(result);
    } catch (err) {
        next(err);
    }
});

router.post('/', orderRateLimit, async (req, res, next) => {
    try {
        const { items } = req.body || {};
        const order = await createOrder({
            userId: req.user.id,
            items,
        });
        logger.info('order.created', {
            order_id: order.id,
            user_id: req.user.id,
            total: order.total_price,
        });
        res.status(201).json(order);
    } catch (err) {
        logger.warn('order.failed', {
            user_id: req.user.id,
            reason: err.message,
            status: err.status || 500,
        });
        next(err);
    }
});

router.patch('/:id/cancel', async (req, res, next) => {
    try {
        const orderId = Number.parseInt(req.params.id, 10);
        if (!Number.isInteger(orderId) || orderId <= 0) {
            return res.status(400).json({ error: 'invalid order id' });
        }
        const result = await cancelOrder({
            userId: req.user.id,
            orderId,
        });
        logger.info('order.cancelled', { order_id: orderId, user_id: req.user.id });
        res.json(result);
    } catch (err) {
        logger.warn('order.cancel_failed', {
            user_id: req.user.id,
            order_id: req.params.id,
            reason: err.message,
        });
        next(err);
    }
});

module.exports = router;
