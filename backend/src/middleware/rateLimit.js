/**
 * In-memory per-user fixed-window rate limiter.
 * For a single-instance assignment this is fine; production we will have to use Redis.
 */
const buckets = new Map();

function rateLimit({ windowMs, max }) {
    return (req, res, next) => {
        const key = req.user?.id;
        if (!key) return next();

        const now = Date.now();
        const bucket = buckets.get(key);
        if (!bucket || bucket.resetAt <= now) {
            buckets.set(key, { count: 1, resetAt: now + windowMs });
            return next();
        }
        if (bucket.count >= max) {
            const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
            res.setHeader('Retry-After', String(retryAfter));
            return res.status(429).json({
                error: `rate limit exceeded; retry in ${retryAfter}s`,
            });
        }
        bucket.count += 1;
        next();
    };
}

module.exports = { rateLimit };
