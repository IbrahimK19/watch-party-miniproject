const { createHmac } = require('node:crypto');
const { windowMs } = require('./state-compaction');

// Browser clients cannot choose Origin. Native integrations still require
// capabilities. In public deployments pin the HTTPS origin at startup.
function originPolicy(env) {
    const expected = env.WATCH_ORIGIN;
    if (expected && (new URL(expected).origin !== expected || !expected.startsWith('https://')))
        throw Error('WATCH_ORIGIN must be an exact HTTPS origin, without trailing slash');
    if (!expected && env.NODE_ENV === 'production')
        throw Error('Set WATCH_ORIGIN before starting in production');
    return ({ origin, req }) => {
        if (expected) return origin === expected;
        if (origin === undefined) return true; // Local CLI harnesses
        return origin === 'http://' + req.headers.host &&
            /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(origin);
    };
}

function iceProvider(env) {
    const urls = value => value ? value.split(',').map(url => url.trim()) : [];
    const stun = urls(env.WATCH_STUN_URLS);
    const turn = urls(env.WATCH_TURN_URLS);
    const secret = env.WATCH_TURN_SECRET;
    if (stun.some(url => !/^stuns?:[^\s/@]+$/i.test(url)) ||
        turn.some(url => !/^turns?:[^\s/@]+$/i.test(url)))
        throw Error('Invalid STUN or TURN URL');
    if (turn.length && (!secret || Buffer.byteLength(secret) < 32))
        throw Error('TURN requires a shared WATCH_TURN_SECRET of at least 32 bytes');
    return peerId => {
        const servers = stun.length ? [{ urls: stun }] : [];
        if (turn.length) {
            // coturn REST format. The shared secret never reaches the browser.
            const username = Math.floor(Date.now() / 1000 + 3600) + ':' + peerId;
            const credential = createHmac('sha1', secret).update(username).digest('base64');
            servers.push({ urls: turn, username, credential });
        }
        return servers;
    };
}

// All outbound application frames use this path, including fan-out. A slow
// consumer must reconnect instead of silently missing ordered transitions.
function send(ws, message) {
    if (ws.readyState !== undefined && ws.readyState !== 1) return;
    const encoded = JSON.stringify(message);
    const bytes = Buffer.byteLength(encoded);
    if (ws.bufferedAmount + bytes > 512 * 1024) {
        ws.close(1013, 'Slow consumer');
        return;
    }
    ws.send(encoded);
    if (ws.traffic) {
        ws.traffic.messagesSent++;
        ws.traffic.bytesSent += bytes;
    }
}

class PingMonitor {
    update(sample, now = performance.now()) {
        if (!Number.isFinite(sample) || sample < 0) return;
        const last = this.current(now);
        this.at = now;
        this.rtt = last.rttMs === null ? sample : 0.65 * last.rttMs + 0.35 * sample;
        // A 10% hysteresis band prevents boundary noise from changing tiers.
        const previous = last.windowMs;
        let tier = windowMs(this.rtt);
        if (last.rttMs !== null) {
            if (this.rtt >= 90 && this.rtt < 110) tier = previous === 250 ? 250 : 1000;
            if (this.rtt >= 270 && this.rtt < 330) tier = previous === 3000 ? 3000 : 1000;
        }
        this.window = tier;
    }
    current(now = performance.now()) {
        if (this.at === undefined || now - this.at > 45000)
            return { rttMs: null, windowMs: 1000 };
        return { rttMs: this.rtt, windowMs: this.window };
    }
}

module.exports = { send, iceProvider, originPolicy, PingMonitor };
