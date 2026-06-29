/**
 * Concurrency stress test.
 * Logs in as the seeded admin, creates a fresh product with N units,
 * fires 2N parallel single-unit orders, and verifies exactly N succeed.
 *
 * Run `node scripts/seed.js` first to create the admin user.
 * Usage: node scripts/concurrency-test.js
 */
const BASE = process.env.BASE || 'http://localhost:4000';
const STOCK = 5;
const PARALLEL = 20;

async function jpost(path, body, token) {
    const res = await fetch(`${BASE}${path}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
}

(async () => {
    // Login as admin to create the product.
    const adminLogin = await jpost('/auth/login', {
        email: 'admin@example.com',
        password: 'admin123',
    });
    if (!adminLogin.ok) {
        console.error('Admin login failed — run `node scripts/seed.js` first.');
        process.exit(1);
    }
    const adminToken = adminLogin.data.token;

    const product = await jpost('/products', {
        name: `Race-${Date.now()}`,
        price: 100,
        stock: STOCK,
    }, adminToken);
    const productId = Number(product.data.id);
    console.log(`Admin created product ${productId} with stock=${STOCK}`);

    // Sign up a fresh racer user (rate limit is per-user; fresh user has full budget).
    const email = `racer-${Date.now()}@example.com`;
    await jpost('/auth/signup', { name: 'Racer', email, password: 'password123' });
    const racerLogin = await jpost('/auth/login', { email, password: 'password123' });
    const racerToken = racerLogin.data.token;

    // Rate limit is 5/min per user — split across multiple users to bypass it.
    // For a clean concurrency test we want pure DB-level contention, so we
    // sign up `PARALLEL` users and have each fire one order.
    console.log(`Provisioning ${PARALLEL} racers…`);
    const tokens = await Promise.all(
        Array.from({ length: PARALLEL }, async (_, i) => {
            const e = `racer-${Date.now()}-${i}@example.com`;
            await jpost('/auth/signup', { name: `r${i}`, email: e, password: 'password123' });
            const r = await jpost('/auth/login', { email: e, password: 'password123' });
            return r.data.token;
        }),
    );

    console.log(`Firing ${PARALLEL} concurrent 1-unit orders…`);
    const results = await Promise.all(
        tokens.map((tok) =>
            jpost('/orders', { items: [{ product_id: productId, quantity: 1 }] }, tok),
        ),
    );

    const ok = results.filter((r) => r.ok).length;
    const insuf = results.filter((r) => /insufficient/i.test(r.data?.error || '')).length;
    const other = results.length - ok - insuf;

    console.log(`Succeeded:        ${ok}   (expected ${STOCK})`);
    console.log(`Insufficient:     ${insuf}   (expected ${PARALLEL - STOCK})`);
    console.log(`Other failures:   ${other}   (expected 0)`);

    const final = await fetch(`${BASE}/products?limit=100`).then((r) => r.json());
    const p = final.data.find((x) => Number(x.id) === productId);
    console.log(`Final stock:      ${p.stock}   (expected 0)`);

    if (ok === STOCK && p.stock === 0 && other === 0) {
        console.log('\n✓ PASS — no overselling, no underselling');
        process.exit(0);
    } else {
        console.log('\n✗ FAIL');
        process.exit(1);
    }
})();
