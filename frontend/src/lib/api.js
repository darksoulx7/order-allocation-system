'use client';

const BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export function getToken() {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem('token');
}

export function setToken(token) {
    if (typeof window === 'undefined') return;
    if (token) window.localStorage.setItem('token', token);
    else window.localStorage.removeItem('token');
    window.dispatchEvent(new Event('auth-changed'));
}

export function decodeToken() {
    const t = getToken();
    if (!t) return null;
    try {
        const payload = t.split('.')[1];
        const b64 = payload.replace(/-/g, '+').replace(/_/g, '/');
        const json = atob(b64);
        return JSON.parse(json);
    } catch {
        return null;
    }
}

async function request(path, { method = 'GET', body, auth = false } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (auth) {
        const token = getToken();
        if (!token) throw new Error('Not authenticated');
        headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(`${BASE}${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) {
        const msg = data?.error || `Request failed (${res.status})`;
        const err = new Error(msg);
        err.status = res.status;
        throw err;
    }
    return data;
}

function qs(params) {
    const usp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
        if (v === undefined || v === null || v === '') continue;
        usp.set(k, String(v));
    }
    const s = usp.toString();
    return s ? `?${s}` : '';
}

export const api = {
    signup: (body) => request('/auth/signup', { method: 'POST', body }),
    login: (body) => request('/auth/login', { method: 'POST', body }),
    listProducts: ({ q, page, limit } = {}) =>
        request(`/products${qs({ q, page, limit })}`),
    createProduct: (body) => request('/products', { method: 'POST', body, auth: true }),
    listOrders: ({ page = 1, limit = 10, status, q } = {}) =>
        request(`/orders${qs({ page, limit, status, q })}`, { auth: true }),
    createOrder: (items) =>
        request('/orders', { method: 'POST', body: { items }, auth: true }),
    cancelOrder: (id) =>
        request(`/orders/${id}/cancel`, { method: 'PATCH', auth: true }),
};
