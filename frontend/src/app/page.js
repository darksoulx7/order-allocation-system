import Link from 'next/link';

export default function Home() {
    return (
        <div>
            <section className="hero">
                <h1>Order Allocation System</h1>
                <p>
                    A demo storefront that allocates limited stock safely across
                    concurrent orders. Built on PostgreSQL row locks, atomic
                    transactions, and a clean Next.js frontend.
                </p>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                    <Link href="/products"><button className="btn lg">Shop products</button></Link>
                    <Link href="/login"><button className="btn ghost lg">Sign in</button></Link>
                </div>
            </section>

            <h2 style={{ marginTop: 8, marginBottom: 4 }}>Demo credentials</h2>
            <p className="muted" style={{ marginTop: 0, marginBottom: 16, fontSize: 14 }}>
                Two seeded users — admin can add products, regular user can place orders.
            </p>
            <div className="credentials-strip">
                <div className="cred-card">
                    <div className="role">Admin</div>
                    <div><code>admin@example.com</code> / <code>admin123</code></div>
                    <p className="muted" style={{ margin: '8px 0 0', fontSize: 13 }}>
                        Can create products and place orders.
                    </p>
                </div>
                <div className="cred-card">
                    <div className="role">User</div>
                    <div><code>user@example.com</code> / <code>user123</code></div>
                    <p className="muted" style={{ margin: '8px 0 0', fontSize: 13 }}>
                        Can browse and place orders only.
                    </p>
                </div>
            </div>

            <h2>What makes it safe</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                <div className="cred-card">
                    <strong>Row-level locks</strong>
                    <p className="muted" style={{ margin: '6px 0 0', fontSize: 13 }}>
                        <code>SELECT … FOR UPDATE</code> on every product in the order,
                        in ascending id to prevent deadlocks.
                    </p>
                </div>
                <div className="cred-card">
                    <strong>Atomic transactions</strong>
                    <p className="muted" style={{ margin: '6px 0 0', fontSize: 13 }}>
                        Lock, validate, decrement, insert — all in one BEGIN…COMMIT.
                        Any failure rolls everything back.
                    </p>
                </div>
                <div className="cred-card">
                    <strong>DB-level CHECK</strong>
                    <p className="muted" style={{ margin: '6px 0 0', fontSize: 13 }}>
                        <code>stock &gt;= 0</code> as a backstop — even a bug in app
                        code can&apos;t cause overselling.
                    </p>
                </div>
                <div className="cred-card">
                    <strong>Rate limited</strong>
                    <p className="muted" style={{ margin: '6px 0 0', fontSize: 13 }}>
                        Max 5 orders per minute per authenticated user.
                    </p>
                </div>
            </div>
        </div>
    );
}
