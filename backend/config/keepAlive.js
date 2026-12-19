/**
 * Keep-alive pinger for Render's free tier.
 *
 * Render spins a free web service down after 15 minutes without inbound
 * traffic. This pings the service's own public /health URL on an interval so
 * the request arrives through Render's proxy and counts as inbound traffic.
 *
 * Runs only when a public URL is known:
 *   - RENDER_EXTERNAL_URL is set automatically by Render
 *   - KEEP_ALIVE_URL overrides it (any host)
 * Set KEEP_ALIVE_DISABLED=true to turn it off.
 *
 * Extra URLs (comma-separated) in KEEP_ALIVE_EXTRA_URLS are pinged too, e.g. the
 * Python service's /health. Note: Render gives 750 free instance hours per
 * workspace per month, which covers ONE service running 24/7, not two.
 */

const DEFAULT_INTERVAL_MINUTES = 10;

async function ping(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "keep-alive" },
    });
    if (!res.ok) {
      console.warn(`[keep-alive] ${url} -> HTTP ${res.status}`);
    }
  } catch (err) {
    console.warn(`[keep-alive] ${url} failed: ${err.message}`);
  } finally {
    clearTimeout(timeout);
  }
}

export function startKeepAlive() {
  if (String(process.env.KEEP_ALIVE_DISABLED).toLowerCase() === "true") return;

  const baseUrl = (process.env.KEEP_ALIVE_URL || process.env.RENDER_EXTERNAL_URL || "").replace(/\/$/, "");
  const extraUrls = (process.env.KEEP_ALIVE_EXTRA_URLS || "")
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean);

  const urls = [...(baseUrl ? [`${baseUrl}/health`] : []), ...extraUrls];
  if (!urls.length) return;

  const minutes = Number(process.env.KEEP_ALIVE_INTERVAL_MINUTES) || DEFAULT_INTERVAL_MINUTES;
  const timer = setInterval(() => urls.forEach(ping), minutes * 60 * 1000);
  timer.unref();

  console.log(`✓ Keep-alive pinging every ${minutes} min: ${urls.join(", ")}`);
}
