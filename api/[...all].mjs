let cachedApp = null;

export default async function handler(req, res) {
  try {
    if (!cachedApp) {
      const mod = await import('./_server.mjs');
      cachedApp = await mod.createApp();
    }
    return cachedApp(req, res);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        ok: false,
        stage: 'vercel_handler_boot',
        error: err?.message || String(err),
        code: err?.code,
        stack: err?.stack?.split('\n').slice(0, 8),
      })
    );
  }
}
