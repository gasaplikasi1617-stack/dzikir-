import { handleOwnerAnalyticsRequest, type ApiReqLike, type ApiResLike } from './_analyticsCore';

export default async function handler(req: ApiReqLike, res: ApiResLike) {
  await handleOwnerAnalyticsRequest(req, res);
}
