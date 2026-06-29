'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, getToken } from '../lib/api';
import { cart } from '../lib/cart';

export default function CartDrawer() {
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [items, setItems] = useState([]);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        const refresh = () => setItems(cart.items());
        refresh();
        const onOpen = () => { refresh(); setOpen(true); setError(null); };
        window.addEventListener('cart-changed', refresh);
        window.addEventListener('cart-open', onOpen);
        return () => {
            window.removeEventListener('cart-changed', refresh);
            window.removeEventListener('cart-open', onOpen);
        };
    }, []);

    useEffect(() => {
        if (!open) return;
        const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open]);

    const subtotal = items.reduce((s, it) => s + it.price * it.quantity, 0);

    async function placeOrder() {
        setError(null);
        if (!getToken()) {
            setOpen(false);
            router.push('/login');
            return;
        }
        if (items.length === 0) return;
        setSubmitting(true);
        try {
            const payload = items.map((it) => ({
                product_id: it.product_id,
                quantity: it.quantity,
            }));
            const order = await api.createOrder(payload);
            cart.clear();
            setOpen(false);
            router.push(`/orders?placed=${order.id}`);
            router.refresh();
        } catch (err) {
            setError(err.message);
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <>
            <div
                className={`cart-overlay${open ? ' open' : ''}`}
                onClick={() => setOpen(false)}
            />
            <aside className={`cart-drawer${open ? ' open' : ''}`} aria-hidden={!open}>
                <div className="head">
                    <h2>Your cart {items.length > 0 && <span className="muted" style={{ fontWeight: 400, fontSize: 13 }}>({items.length})</span>}</h2>
                    <button className="close" onClick={() => setOpen(false)} aria-label="Close">×</button>
                </div>
                <div className="body">
                    {items.length === 0 ? (
                        <div className="empty">
                            <p>Your cart is empty</p>
                            <p className="muted" style={{ fontSize: 13 }}>Add items from the Products page</p>
                        </div>
                    ) : (
                        items.map((it) => (
                            <div className="cart-item" key={it.product_id}>
                                <div className="top">
                                    <div>
                                        <div className="name">{it.name}</div>
                                        <div className="price">₹{it.price.toFixed(2)} · {it.stock} in stock</div>
                                    </div>
                                    <button className="remove" onClick={() => cart.remove(it.product_id)}>Remove</button>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <div className="qty-control">
                                        <button
                                            onClick={() => cart.setQuantity(it.product_id, it.quantity - 1)}
                                            disabled={it.quantity <= 1}
                                        >−</button>
                                        <span className="qty-val">{it.quantity}</span>
                                        <button
                                            onClick={() => cart.setQuantity(it.product_id, it.quantity + 1)}
                                            disabled={it.quantity >= it.stock}
                                        >+</button>
                                    </div>
                                    <div className="line-total">₹{(it.price * it.quantity).toFixed(2)}</div>
                                </div>
                            </div>
                        ))
                    )}
                </div>
                {items.length > 0 && (
                    <div className="foot">
                        {error && <div className="alert error">{error}</div>}
                        <div className="totals">
                            <span>Total</span>
                            <span>₹{subtotal.toFixed(2)}</span>
                        </div>
                        <button
                            className="btn block lg"
                            onClick={placeOrder}
                            disabled={submitting}
                        >
                            {submitting && <span className="spinner" />}
                            {submitting ? 'Placing order…' : 'Place order'}
                        </button>
                        <p className="helper">Total is computed server-side under transaction</p>
                    </div>
                )}
            </aside>
        </>
    );
}
