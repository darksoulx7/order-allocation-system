'use client';

import { useCallback, useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, getToken } from '../../lib/api';

const LIMIT = 5;

function OrdersInner() {
    const router = useRouter();
    const sp = useSearchParams();
    const placedId = sp.get('placed');

    const [page, setPage] = useState(1);
    const [status, setStatus] = useState('');     // '' = all
    const [searchInput, setSearchInput] = useState('');
    const [q, setQ] = useState('');               // debounced
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refetching, setRefetching] = useState(false);
    const [error, setError] = useState(null);
    const [cancellingId, setCancellingId] = useState(null);

    // Debounce q
    useEffect(() => {
        const t = setTimeout(() => {
            setQ(searchInput.trim());
            setPage(1);
        }, 300);
        return () => clearTimeout(t);
    }, [searchInput]);

    const load = useCallback(async () => {
        if (!getToken()) {
            router.push('/login?next=/orders');
            return;
        }
        const isFirst = data === null;
        if (isFirst) setLoading(true);
        else setRefetching(true);
        setError(null);
        try {
            const result = await api.listOrders({
                page,
                limit: LIMIT,
                status: status || undefined,
                q: q || undefined,
            });
            setData(result);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
            setRefetching(false);
        }
    }, [page, status, q, router, data]);

    useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [page, status, q]);

    function onStatusChange(s) {
        setStatus(s);
        setPage(1);
    }

    async function onCancel(id) {
        if (!confirm(`Cancel order #${id}? Stock will be restored.`)) return;
        setCancellingId(id);
        setError(null);
        try {
            await api.cancelOrder(id);
            await load();
        } catch (err) {
            setError(err.message);
        } finally {
            setCancellingId(null);
        }
    }

    if (loading && !data) {
        return (
            <div>
                <div className="page-header"><div><h1>My orders</h1></div></div>
                <div className="skeleton" style={{ height: 100, marginBottom: 12 }} />
                <div className="skeleton" style={{ height: 100, marginBottom: 12 }} />
                <div className="skeleton" style={{ height: 100 }} />
            </div>
        );
    }

    if (error && !data) {
        return (
            <div>
                <div className="page-header"><div><h1>My orders</h1></div></div>
                <div className="alert error">{error}</div>
                <button className="btn secondary" onClick={load}>Retry</button>
            </div>
        );
    }

    if (!data) return null;
    const { data: orders, total, total_pages } = data;
    const filtersActive = status || q;

    return (
        <div>
            <div className="page-header">
                <div>
                    <h1>My orders</h1>
                    <p>{total} order{total === 1 ? '' : 's'} {filtersActive ? 'matching filters' : 'total'} · paginated server-side ({LIMIT} per page)</p>
                </div>
                <button className="btn ghost" onClick={() => router.push('/products')}>
                    Continue shopping
                </button>
            </div>

            {placedId && (
                <div className="alert success">
                    ✓ Order #{placedId} placed successfully. Stock has been locked in.
                </div>
            )}

            <div className="filter-bar">
                <div className="search-input">
                    <input
                        type="text"
                        placeholder="Search by product name…"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                    />
                    {refetching && <span className="inline-spinner spinner" />}
                </div>
                <select value={status} onChange={(e) => onStatusChange(e.target.value)}>
                    <option value="">All statuses</option>
                    <option value="PENDING">Pending</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="CANCELLED">Cancelled</option>
                </select>
                {filtersActive && (
                    <button className="btn secondary sm" onClick={() => { setSearchInput(''); setStatus(''); setPage(1); }}>
                        Clear filters
                    </button>
                )}
            </div>

            {error && <div className="alert error">{error}</div>}

            {orders.length === 0 ? (
                <div className="empty-state">
                    <strong>{filtersActive ? 'No orders match your filters' : 'No orders yet'}</strong>
                    {filtersActive
                        ? 'Try a different status or clear the search.'
                        : <>Head over to <a href="/products" style={{ color: 'var(--primary)' }}>Products</a> to place one.</>}
                </div>
            ) : (
                orders.map((o) => (
                    <div className="order-card" key={o.id}>
                        <div className="head">
                            <span className="order-id">Order #{o.id}</span>
                            <span className={`badge ${o.status}`}>{o.status}</span>
                            <span className="date">{new Date(o.created_at).toLocaleString()}</span>
                        </div>
                        <div className="items">
                            {o.items.map((it, idx) => (
                                <div key={idx} className="item-row">
                                    <span>
                                        <strong>{it.product_name || `Product #${it.product_id}`}</strong>
                                        <span className="muted"> × {it.quantity}</span>
                                    </span>
                                    <span className="muted">@ ₹{Number(it.unit_price).toFixed(2)}</span>
                                </div>
                            ))}
                        </div>
                        <div className="foot">
                            <span className="total">Total: ₹{Number(o.total_price).toFixed(2)}</span>
                            {o.status === 'PENDING' && (
                                <button
                                    className="btn danger sm"
                                    onClick={() => onCancel(o.id)}
                                    disabled={cancellingId === o.id}
                                >
                                    {cancellingId === o.id ? 'Cancelling…' : 'Cancel order'}
                                </button>
                            )}
                        </div>
                    </div>
                ))
            )}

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
                    <span className="info">Page {page} of {total_pages} · {total} total</span>
                </div>
            )}
        </div>
    );
}

export default function OrdersPage() {
    return (
        <Suspense fallback={<p className="muted">Loading…</p>}>
            <OrdersInner />
        </Suspense>
    );
}
