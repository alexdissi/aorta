import { apiDelete, apiGet, apiPost } from "#/lib/api";
import { aiServerSchema, consentSchema, redirectSchema } from "../schemas/ai.schema";

export const getAiServer = () => apiGet("/ai", aiServerSchema);
export const disconnectAi = (id: string) => apiDelete(`/ai/connections/${encodeURIComponent(id)}`);
export const getConsent = (id: string) =>
	apiGet(`/oauth/requests/${encodeURIComponent(id)}`, consentSchema);
export const approveConsent = (id: string) =>
	apiPost(`/oauth/requests/${encodeURIComponent(id)}/approve`, undefined, redirectSchema);
export const denyConsent = (id: string) =>
	apiPost(`/oauth/requests/${encodeURIComponent(id)}/deny`, undefined, redirectSchema);
