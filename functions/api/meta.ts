import { PRIVATE_CACHE, PUBLIC_CACHE, PagesContext, isAuthorized, jsonResponse, withEdgeCache } from '../../server/cf';
import { getSiteMeta } from '../../server/meta';

export const onRequestGet = (context: PagesContext) => {
  const authed = isAuthorized(context);
  return withEdgeCache(
    context,
    300,
    async () => {
      try {
        const meta = await getSiteMeta(context.env.DB, authed);
        return jsonResponse(meta, 200, authed ? PRIVATE_CACHE : PUBLIC_CACHE);
      } catch (err) {
        console.error('GET /api/meta error:', err);
        return jsonResponse({ error: 'Failed to load metadata' }, 500);
      }
    },
    authed
  );
};
