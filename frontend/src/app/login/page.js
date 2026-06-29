'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, setToken } from '../../lib/api';

export default function LoginPage() {
    const router = useRouter();
    const sp = useSearchParams();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(false);

    async function onSubmit(e) {
        e.preventDefault();
        setError(null);
        setLoading(true);
        try {
            const { token } = await api.login({ email, password });
            setToken(token);
            const next = sp.get('next') || '/products';
            router.push(next);
            router.refresh();
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    function fill(role) {
        if (role === 'admin') {
            setEmail('admin@example.com');
            setPassword('admin123');
        } else {
            setEmail('user@example.com');
            setPassword('user123');
        }
    }

    return (
        <div className="auth-card">
            <h1>Welcome back</h1>
            <p className="sub">Sign in to your account</p>
            <form onSubmit={onSubmit}>
                <div className="field">
                    <label htmlFor="email">Email</label>
                    <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
                </div>
                <div className="field">
                    <label htmlFor="password">Password</label>
                    <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                </div>
                {error && <div className="alert error">{error}</div>}
                <button className="btn block lg" disabled={loading}>
                    {loading && <span className="spinner" />}
                    {loading ? 'Signing in…' : 'Sign in'}
                </button>
            </form>
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                <button type="button" className="btn secondary sm" style={{ flex: 1 }} onClick={() => fill('admin')}>Use admin demo</button>
                <button type="button" className="btn secondary sm" style={{ flex: 1 }} onClick={() => fill('user')}>Use user demo</button>
            </div>
            <div className="auth-footer">
                Don&apos;t have an account? <Link href="/signup">Sign up</Link>
            </div>
        </div>
    );
}
