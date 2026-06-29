require('dotenv').config();
const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const productRoutes = require('./routes/products');
const orderRoutes = require('./routes/orders');
const { errorHandler } = require('./middleware/error');
const logger = require('./lib/logger');

const app = express();
app.use(cors());
app.use(express.json());

app.use((req, _res, next) => {
    logger.info('http.request', { method: req.method, path: req.path });
    next();
});

app.get('/health', (_req, res) => res.json({ ok: true }));

app.use('/auth', authRoutes);
app.use('/products', productRoutes);
app.use('/orders', orderRoutes);

app.use((req, res) => res.status(404).json({ error: 'not found' }));
app.use(errorHandler);

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => {
    logger.info('server.start', { port });
});
