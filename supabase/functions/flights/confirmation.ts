export type CanonicalFlightStatus =
  | "SAFE_TO_FLY"
  | "FLY_WITH_CAUTION"
  | "DO_NOT_FLY";

export type ConfirmationRow = {
  status: unknown;
  flight_confirmed: unknown;
  flight_confirmed_at: unknown;
  confirmed_against_recommendation: unknown;
};

export type ConfirmationDecision =
  | { ok: true; alreadyConfirmed: true; updates: null }
  | {
      ok: true;
      alreadyConfirmed: false;
      updates: {
        flight_confirmed: true;
        flight_confirmed_at: string;
        confirmed_against_recommendation: boolean;
        updated_at: string;
      };
    }
  | { ok: false; message: string };

export function normalizeStoredStatus(value: unknown): CanonicalFlightStatus | null {
  if (value === "SAFE_TO_FLY" || value === "green") return "SAFE_TO_FLY";
  if (value === "FLY_WITH_CAUTION" || value === "yellow") return "FLY_WITH_CAUTION";
  if (value === "DO_NOT_FLY" || value === "red") return "DO_NOT_FLY";
  return null;
}

/** Pure confirmation rule used by the Edge Function and its unit tests. */
export function decideFlightConfirmation(
  row: ConfirmationRow,
  requestedAgainstRecommendation: boolean,
  confirmedAt: string,
): ConfirmationDecision {
  // Confirmation is terminal. Repeated requests return the stored record unchanged,
  // even if a later caller supplies a different flag.
  if (row.flight_confirmed === true) {
    return { ok: true, alreadyConfirmed: true, updates: null };
  }

  const status = normalizeStoredStatus(row.status);
  if (!status) return { ok: false, message: "Flight has an unsupported persisted status" };

  const mustBeAgainstRecommendation = status === "DO_NOT_FLY";
  if (requestedAgainstRecommendation !== mustBeAgainstRecommendation) {
    return {
      ok: false,
      message: mustBeAgainstRecommendation
        ? "DO_NOT_FLY confirmation requires confirmedAgainstRecommendation=true"
        : `${status} confirmation requires confirmedAgainstRecommendation=false`,
    };
  }

  return {
    ok: true,
    alreadyConfirmed: false,
    updates: {
      flight_confirmed: true,
      flight_confirmed_at: confirmedAt,
      confirmed_against_recommendation: requestedAgainstRecommendation,
      updated_at: confirmedAt,
    },
  };
}
