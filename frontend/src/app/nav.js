'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { decodeToken, setToken } from '../lib/api';
import { cart } from '../lib/cart';

export default function Nav() {
    const router = useRouter();
    const pathname = usePathname();
    const [me, setMe] = useState(null);
    const [count, setCount] = useState(0);

    useEffect(() => {
        const refresh = () => {
            setMe(decodeToken());
            setCount(cart.count());
        };
        refresh();
        window.addEventListener('storage', refresh);
        window.addEventListener('cart-changed', refresh);
        window.addEventListener('auth-changed', refresh);
        return () => {
            window.removeEventListener('storage', refresh);
            window.removeEventListener('cart-changed', refresh);
            window.removeEventListener('auth-changed', refresh);
        };
    }, []);

    function logout() {
        setToken(null);
        cart.clear();
        router.push('/login');
    }

    function openCart() {
        window.dispatchEvent(new Event('cart-open'));
    }

    const linkClass = (href) =>
        `link${pathname === href ? ' active' : ''}`;

    return (
        <nav className="topnav">
            <div className="brand">
                <span className="brand-dot" />
                Order Allocation
            </div>
            <Link href="/products" className={linkClass('/products')}>Products</Link>
            {me && <Link href="/orders" className={linkClass('/orders')}>My Orders</Link>}
            {me?.is_admin && <Link href="/admin/products" className={linkClass('/admin/products')}>Add Product</Link>}
            <span className="spacer" />

            {me && (
                <button className="cart-button" onClick={openCart} aria-label="Open cart">
                    Cart
                    {count > 0 && <span className="cart-count">{count}</span>}
                </button>
            )}

            {me ? (
                <>
                    <span className="user-chip">
                        {me.is_admin && <span className="role-badge">Admin</span>}
                        User #{me.user_id}
                    </span>
                    <button className="btn secondary sm" onClick={logout}>Logout</button>
                </>
            ) : (
                <>
                    <Link href="/login" className="link">Login</Link>
                    <Link href="/signup" className="btn sm">Sign up</Link>
                </>
            )}
        </nav>
    );
}
