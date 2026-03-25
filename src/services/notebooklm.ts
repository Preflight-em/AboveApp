/**
 * notebooklm — Explanation service
 *
 * Calls the /explain edge function with a completed flight risk indication
 * and returns a plain-language explanation string, or null on failure.
 *
 * SAFETY CONTRACT:
 *   - This service is called AFTER the risk evaluation is final.
 *   - The explanation has no effect on the indication.
 *   - All failures are silent — the caller hides the explanation section.
 */

import api from "./api";

export interface ExplainParams {
  level: 'green' | 'yellow' | 'red';
  reasons: string[];
}

/**
 * Fetches a plain-language explanation for a completed flight risk indication.
 * Returns null on any error (network, LLM failure, empty response).
 */
export async function fetchFlightExplanation(
  params: ExplainParams,
): Promise<string | null> {
  try {
    const res = await api.post<{ explanation: string }>("/explain", params);

    if (res.error || !res.data?.explanation) return null;

    return res.data.explanation;
  } catch {
    return null;
  }
}
