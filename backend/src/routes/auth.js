const express = require('express');
const { signup, login } = require('../services/authService');

const router = express.Router();

router.post('/signup', async (req, res, next) => {
    try {
        const user = await signup(req.body || {});
        res.status(201).json(user);
    } catch (err) {
        next(err);
    }
});

router.post('/login', async (req, res, next) => {
    try {
        const result = await login(req.body || {});
        res.json(result);
    } catch (err) {
        next(err);
    }
});

module.exports = router;
