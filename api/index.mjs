let cachedApp = null;

export default async function handler(req, res) {
  try {
    if (!cachedApp) {
      const mod = await import('./_server.mjs');
      cachedApp = await mod.createApp();
    }
    await new Promise((resolve, reject) => {
      res.once('finish', resolve);
      res.once('close', resolve);
      try {
        cachedApp(req, res, (err) => {
          if (err) reject(err);
          else resolve();
        });
      } catch (e) {
        reject(e);
      }
    });
  } catch (err) {
    if (!res.headersSent) {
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
}
