'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, decodeToken, getToken } from '../../lib/api';
import { cart } from '../../lib/cart';

const PAGE_SIZE = 8;

function emojiFor(name) {
    const n = name.toLowerCase();
    if (n.includes('mouse')) return '🖱️';
    if (n.includes('keyboard')) return '⌨️';
    if (n.includes('monitor')) return '🖥️';
    if (n.includes('hub')) return '🔌';
    if (n.includes('headset') || n.includes('headphone')) return '🎧';
    if (n.includes('webcam') || n.includes('camera')) return '📷';
    if (n.includes('mat')) return '🟫';
    if (n.includes('chair')) return '🪑';
    if (n.includes('lamp')) return '💡';
    if (n.includes('stand')) return '📐';
    if (n.includes('ssd') || n.includes('drive')) return '💾';
    if (n.includes('power') || n.includes('strip')) return '🔋';
    return '📦';
}

function stockPill(stock) {
    if (stock === 0) return <span className="stock-pill out">Out of stock</span>;
    if (stock < 5) return <span className="stock-pill low">Only {stock} left</span>;
    return <span className="stock-pill">{stock} in stock</span>;
}

export default function ProductsPage() {
    const router = useRouter();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refetching, setRefetching] = useState(false);
    const [error, setError] = useState(null);

    const [page, setPage] = useState(1);
    const [searchInput, setSearchInput] = useState('');
    const [q, setQ] = useState('');           // debounced value
    const [me, setMe] = useState(null);
    const [addedId, setAddedId] = useState(null);

    useEffect(() => { setMe(decodeToken()); }, []);

    // Debounce search input → q (300 ms)
    useEffect(() => {
        const t = setTimeout(() => {
            setQ(searchInput.trim());
            setPage(1);
        }, 300);
        return () => clearTimeout(t);
    }, [searchInput]);

    const load = useCallback(async () => {
        const isFirst = data === null;
        if (isFirst) setLoading(true);
        else setRefetching(true);
        setError(null);
        try {
            const result = await api.listProducts({ q, page, limit: PAGE_SIZE });
            setData(result);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
            setRefetching(false);
        }
    }, [q, page, data]);

    useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [q, page]);

    function add(product) {
        if (!getToken()) {
            router.push('/login?next=/products');
            return;
        }
        cart.add(product, 1);
        setAddedId(product.id);
        setTimeout(() => setAddedId(null), 1200);
    }

    if (loading) {
        return (
            <div>
                <div className="page-header">
                    <div>
                        <h1>Products</h1>
                        <p>Loading catalog…</p>
                    </div>
                </div>
                <div className="product-grid loading">
                    {Array.from({ length: PAGE_SIZE }).map((_, i) => (
                        <div key={i} className="skeleton-card">
                            <div className="skeleton" style={{ height: 120, marginBottom: 12 }} />
                            <div className="skeleton" style={{ height: 16, width: '70%', marginBottom: 8 }} />
                            <div className="skeleton" style={{ height: 16, width: '40%' }} />
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    if (error && !data) {
        return (
            <div>
                <div className="page-header"><div><h1>Products</h1></div></div>
                <div className="alert error">{error}</div>
                <button className="btn secondary" onClick={load}>Retry</button>
            </div>
        );
    }

    const { data: products, total, total_pages } = data;

    return (
        <div>
            <div className="page-header">
                <div>
                    <h1>Products</h1>
                    <p>
                        {q
                            ? `${total} result${total === 1 ? '' : 's'} for “${q}”`
                            : `${total} item${total === 1 ? '' : 's'} available · click Add to Cart to start an order`}
                    </p>
                </div>
                {me?.is_admin && (
                    <button className="btn ghost" onClick={() => router.push('/admin/products')}>
                        + Add new product
                    </button>
                )}
            </div>

            <div className="filter-bar">
                <div className="search-input">
                    <input
                        type="text"
                        placeholder="Search products by name…"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                    />
                    {refetching && <span className="inline-spinner spinner" />}
                </div>
            </div>

            {error && <div className="alert error">{error}</div>}

            {products.length === 0 ? (
                <div className="empty-state">
                    <strong>No products match your search</strong>
                    {q
                        ? <>Try a different keyword or <button className="btn secondary sm" style={{ marginLeft: 8 }} onClick={() => setSearchInput('')}>Clear search</button></>
                        : 'The catalog is currently empty.'}
                </div>
            ) : (
                <>
                    <div className="product-grid">
                        {products.map((p) => {
                            const stock = p.stock;
                            return (
                                <div className="product-card" key={p.id}>
                                    <div className="thumb">{emojiFor(p.name)}</div>
                                    <h3>{p.name}</h3>
                                    <div className="price-row">
                                        <span className="price">₹{Number(p.price).toFixed(2)}</span>
                                        {stockPill(stock)}
                                    </div>
                                    <button
                                        className="btn block"
                                        disabled={stock === 0 || addedId === p.id}
                                        onClick={() => add(p)}
                                    >
                                        {addedId === p.id ? '✓ Added to cart' : stock === 0 ? 'Out of stock' : 'Add to cart'}
                                    </button>
                                </div>
                            );
                        })}
                    </div>

                    {total_pages > 1 && (
                        <div className="pagination">
                            <button onClick={() => setPage(page - 1)} disabled={page <= 1}>← Prev</button>
                            {Array.from({ length: total_pages }, (_, i) => i + 1).map((n) => (
                                <button
                                    key={n}
                                    className={n === page ? 'active' : ''}
                                    onClick={() => setPage(n)}
                                >
                                    {n}
                                </button>
                            ))}
                            <button onClick={() => setPage(page + 1)} disabled={page >= total_pages}>Next →</button>
                            <span className="info">
                                Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
                            </span>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
