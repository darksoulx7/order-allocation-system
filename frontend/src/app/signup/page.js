'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, setToken } from '../../lib/api';

export default function SignupPage() {
    const router = useRouter();
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isAdmin, setIsAdmin] = useState(false);
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(false);

    async function onSubmit(e) {
        e.preventDefault();
        setError(null);
        setLoading(true);
        try {
            await api.signup({ name, email, password, is_admin: isAdmin });
            const { token } = await api.login({ email, password });
            setToken(token);
            router.push('/products');
            router.refresh();
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="auth-card">
            <h1>Create your account</h1>
            <p className="sub">Sign up to start placing orders</p>
            <form onSubmit={onSubmit}>
                <div className="field">
                    <label htmlFor="name">Name</label>
                    <input id="name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
                </div>
                <div className="field">
                    <label htmlFor="email">Email</label>
                    <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
                <div className="field">
                    <label htmlFor="password">Password</label>
                    <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required />
                </div>
                <div className="field checkbox">
                    <input id="isAdmin" type="checkbox" checked={isAdmin} onChange={(e) => setIsAdmin(e.target.checked)} />
                    <label htmlFor="isAdmin">
                        Register as admin
                        <span className="hint">Admin accounts can create products. Regular accounts can only place orders.</span>
                    </label>
                </div>
                {error && <div className="alert error">{error}</div>}
                <button className="btn block lg" disabled={loading}>
                    {loading && <span className="spinner" />}
                    {loading ? 'Creating account…' : 'Create account'}
                </button>
            </form>
            <div className="auth-footer">
                Already have an account? <Link href="/login">Sign in</Link>
            </div>
        </div>
    );
}
