/**
 * Seed an admin user, a regular user, and a handful of sample products.
 * Idempotent: re-running won't duplicate rows (uses ON CONFLICT for users
 * and a name-based existence check for products).
 *
 * Usage: node scripts/seed.js
 *
 * Default credentials:
 *   admin@example.com / admin123  (is_admin = true)
 *   user@example.com  / user123   (is_admin = false)
 */
require('dotenv').config();
const bcrypt = require('bcrypt');
const { pool } = require('../src/db/pool');

const USERS = [
    { name: 'Admin',     email: 'admin@example.com', password: 'admin123', is_admin: true },
    { name: 'Demo User', email: 'user@example.com',  password: 'user123',  is_admin: false },
];

const PRODUCTS = [
    { name: 'Wireless Mouse',           price: 1299,  stock: 25 },
    { name: 'Mechanical Keyboard',      price: 4599,  stock: 12 },
    { name: '27" 4K Monitor',           price: 28999, stock: 5  },
    { name: 'USB-C Hub (7-in-1)',       price: 1999,  stock: 40 },
    { name: 'Noise-Cancelling Headset', price: 8999,  stock: 8  },
    { name: 'Webcam 1080p',             price: 2499,  stock: 18 },
    { name: 'Standing Desk Mat',        price: 3499,  stock: 0  },
    { name: 'Ergonomic Chair',          price: 18999, stock: 3  },
    { name: 'Desk Lamp (LED)',          price: 1599,  stock: 30 },
    { name: 'Laptop Stand (Aluminium)', price: 1899,  stock: 22 },
    { name: 'External SSD 1TB',         price: 7499,  stock: 14 },
    { name: 'Smart Power Strip',        price: 1299,  stock: 35 },
];

(async () => {
    try {
        console.log('Seeding users…');
        for (const u of USERS) {
            const hash = await bcrypt.hash(u.password, 10);
            const { rowCount } = await pool.query(
                `INSERT INTO users (name, email, password, is_admin)
                 VALUES ($1, $2, $3, $4)
                 ON CONFLICT (email) DO NOTHING`,
                [u.name, u.email.toLowerCase(), hash, u.is_admin],
            );
            console.log(`  ${u.email} (admin=${u.is_admin}) → ${rowCount ? 'inserted' : 'exists'}`);
        }

        console.log('Seeding products…');
        for (const p of PRODUCTS) {
            const exists = await pool.query(
                `SELECT 1 FROM products WHERE name = $1`,
                [p.name],
            );
            if (exists.rowCount) {
                console.log(`  ${p.name} → exists`);
                continue;
            }
            await pool.query(
                `INSERT INTO products (name, price, stock) VALUES ($1, $2, $3)`,
                [p.name, p.price, p.stock],
            );
            console.log(`  ${p.name} → inserted (₹${p.price}, stock=${p.stock})`);
        }

        console.log('\nDone.\n');
        console.log('Login credentials:');
        console.log('  admin@example.com / admin123  (can create products)');
        console.log('  user@example.com  / user123   (can place orders)');
    } catch (err) {
        console.error('Seed failed:', err);
        process.exit(1);
    } finally {
        await pool.end();
    }
})();
