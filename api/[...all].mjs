import { createApp } from './_server.mjs';

let cachedApp = null;

export default async function handler(req, res) {
  if (!cachedApp) {
    cachedApp = await createApp();
  }
  return cachedApp(req, res);
}
