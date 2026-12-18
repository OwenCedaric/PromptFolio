import { PagesContext, jsonResponse, requireAuth } from '../../../server/cf';

export const onRequestPost = async (context: PagesContext) => {
  const authError = requireAuth(context);
  if (authError) return jsonResponse({ valid: false, error: 'Unauthorized' }, authError.status);
  return jsonResponse({ valid: true });
};

export const onRequestGet = onRequestPost;
