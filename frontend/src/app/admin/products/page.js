'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, decodeToken } from '../../../lib/api';

export default function AdminProductsPage() {
    const router = useRouter();
    const [authorized, setAuthorized] = useState(null);
    const [name, setName] = useState('');
    const [price, setPrice] = useState('');
    const [stock, setStock] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [created, setCreated] = useState(null);

    useEffect(() => {
        const token = decodeToken();
        if (!token) {
            router.push('/login?next=/admin/products');
            return;
        }
        setAuthorized(Boolean(token.is_admin));
    }, [router]);

    async function onSubmit(e) {
        e.preventDefault();
        setError(null);
        setCreated(null);
        setLoading(true);
        try {
            const p = await api.createProduct({
                name,
                price: Number(price),
                stock: Number.parseInt(stock, 10),
            });
            setCreated(p);
            setName(''); setPrice(''); setStock('');
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    if (authorized === null) return <p className="muted">Checking access…</p>;
    if (!authorized) {
        return (
            <div>
                <div className="page-header"><div><h1>Admin only</h1></div></div>
                <div className="alert error">You need an admin account to view this page.</div>
                <button className="btn" onClick={() => router.push('/products')}>Back to products</button>
            </div>
        );
    }

    return (
        <div>
            <div className="page-header">
                <div>
                    <h1>Add new product</h1>
                    <p>Admin-only. Server enforces the role via JWT claim.</p>
                </div>
                <button className="btn secondary" onClick={() => router.push('/products')}>
                    ← Back to catalog
                </button>
            </div>

            <div style={{ maxWidth: 480 }}>
                <form className="auth-card" style={{ margin: 0 }} onSubmit={onSubmit}>
                    <div className="field">
                        <label htmlFor="pname">Product name</label>
                        <input id="pname" value={name} onChange={(e) => setName(e.target.value)} required />
                    </div>
                    <div className="field">
                        <label htmlFor="pprice">Price (₹)</label>
                        <input id="pprice" type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} required />
                    </div>
                    <div className="field">
                        <label htmlFor="pstock">Initial stock</label>
                        <input id="pstock" type="number" min="0" value={stock} onChange={(e) => setStock(e.target.value)} required />
                    </div>
                    {error && <div className="alert error">{error}</div>}
                    {created && (
                        <div className="alert success">
                            Created <strong>{created.name}</strong> (id #{created.id}) with stock {created.stock}.
                        </div>
                    )}
                    <button className="btn block lg" disabled={loading}>
                        {loading && <span className="spinner" />}
                        {loading ? 'Creating…' : 'Create product'}
                    </button>
                </form>
            </div>
        </div>
    );
}
