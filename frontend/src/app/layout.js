import './globals.css';
import Nav from './nav';
import CartDrawer from './cart-drawer';

export const metadata = {
    title: 'Order Allocation',
    description: 'Concurrent-safe order allocation demo',
};

export default function RootLayout({ children }) {
    return (
        <html lang="en">
            <head>
                <link rel="preconnect" href="https://fonts.googleapis.com" />
                <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
                <link
                    href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap"
                    rel="stylesheet"
                />
            </head>
            <body>
                <Nav />
                <main className="container">{children}</main>
                <CartDrawer />
            </body>
        </html>
    );
}
