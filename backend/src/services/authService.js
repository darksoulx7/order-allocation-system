const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { pool } = require('../db/pool');
const { HttpError } = require('../middleware/error');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function signup({ name, email, password, is_admin }) {
    if (!name || typeof name !== 'string' || !name.trim()) {
        throw new HttpError(400, 'name is required');
    }
    if (!email || !EMAIL_RE.test(email)) {
        throw new HttpError(400, 'valid email is required');
    }
    if (!password || password.length < 6) {
        throw new HttpError(400, 'password must be at least 6 characters');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    try {
        const { rows } = await pool.query(
            `INSERT INTO users (name, email, password, is_admin)
             VALUES ($1, $2, $3, $4)
             RETURNING id, name, email, is_admin, created_at`,
            [name.trim(), email.toLowerCase(), passwordHash, Boolean(is_admin)],
        );
        return rows[0];
    } catch (err) {
        if (err.code === '23505') {
            throw new HttpError(409, 'email already registered');
        }
        throw err;
    }
}

async function login({ email, password }) {
    if (!email || !password) {
        throw new HttpError(400, 'email and password are required');
    }
    const { rows } = await pool.query(
        `SELECT id, name, email, password, is_admin FROM users WHERE email = $1`,
        [email.toLowerCase()],
    );
    const user = rows[0];
    if (!user) throw new HttpError(401, 'invalid credentials');

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) throw new HttpError(401, 'invalid credentials');

    const token = jwt.sign(
        { user_id: user.id, is_admin: user.is_admin },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '1h' },
    );
    return {
        token,
        user: {
            id: user.id,
            name: user.name,
            email: user.email,
            is_admin: user.is_admin,
        },
    };
}

module.exports = { signup, login };
