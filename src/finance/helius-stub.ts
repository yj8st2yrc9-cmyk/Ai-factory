/** On-chain holder, LP and mint reads need a Helius key. This stub stays disconnected. */
export const HELIUS_CHAIN_ADAPTER = {
  provider: "helius",
  status: "unavailable" as const,
  connected: false,
  credentials: "required" as const,
  execution: "none" as const,
  reason: "Helius richiede una chiave. Nessuna chiave è letta e nessun holder, LP o mint è inventato."
};

export interface HeliusIntegrityReading {
  mintAuthorityRevoked: boolean | null;
  lpLocked: boolean | null;
  top10HolderShare: string | null;
}

export function readHeliusIntegrity(_instrumentId: string): HeliusIntegrityReading {
  return {
    mintAuthorityRevoked: null,
    lpLocked: null,
    top10HolderShare: null
  };
}
