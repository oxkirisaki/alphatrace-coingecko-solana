import { createApp } from './_server.mjs';

let cachedApp = null;

export default async function handler(req, res) {
  try {
    if (!cachedApp) {
      cachedApp = await createApp();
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
      })
    );
  }
}
