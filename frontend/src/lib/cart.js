'use client';

const KEY = 'cart';

function read() {
    if (typeof window === 'undefined') return [];
    try {
        return JSON.parse(window.localStorage.getItem(KEY) || '[]');
    } catch {
        return [];
    }
}

function write(items) {
    window.localStorage.setItem(KEY, JSON.stringify(items));
    window.dispatchEvent(new Event('cart-changed'));
}

export const cart = {
    items: read,
    count() {
        return read().reduce((sum, it) => sum + it.quantity, 0);
    },
    add(product, qty = 1) {
        const items = read();
        const existing = items.find((it) => it.product_id === product.id);
        if (existing) {
            existing.quantity = Math.min(existing.quantity + qty, product.stock);
        } else {
            items.push({
                product_id: product.id,
                name: product.name,
                price: Number(product.price),
                stock: product.stock,
                quantity: Math.min(qty, product.stock),
            });
        }
        write(items);
    },
    setQuantity(productId, qty) {
        const items = read();
        const it = items.find((x) => x.product_id === productId);
        if (!it) return;
        if (qty <= 0) {
            write(items.filter((x) => x.product_id !== productId));
        } else {
            it.quantity = Math.min(qty, it.stock);
            write(items);
        }
    },
    remove(productId) {
        write(read().filter((x) => x.product_id !== productId));
    },
    clear() {
        write([]);
    },
};
