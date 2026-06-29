/**
 * Tiny structured logger. JSON-per-line so it can be piped into any
 * aggregator (jq, Loki, etc.) without parsing. Falls back to plain
 * console.log in dev (NODE_ENV !== 'production').
 */
const PRETTY = process.env.NODE_ENV !== 'production';

function emit(level, msg, extra) {
    const record = {
        time: new Date().toISOString(),
        level,
        msg,
        ...extra,
    };
    if (PRETTY) {
        const tag = `[${level.toUpperCase()}]`;
        const extras = extra && Object.keys(extra).length
            ? ' ' + JSON.stringify(extra)
            : '';
        console.log(`${record.time} ${tag} ${msg}${extras}`);
    } else {
        console.log(JSON.stringify(record));
    }
}

module.exports = {
    info: (msg, extra) => emit('info', msg, extra),
    warn: (msg, extra) => emit('warn', msg, extra),
    error: (msg, extra) => emit('error', msg, extra),
};
