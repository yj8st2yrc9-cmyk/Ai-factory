import { addDecimal, divideDecimal, multiplyDecimal } from "./decimal.js";
import type { TapeQuote } from "./market-tape.js";

/** Size-weighted top-of-book price. More size on the bid pulls the microprice toward the ask. */
export function quoteMicroprice(quote: TapeQuote): string | null {
  const bidSize = quote.bids[0]?.size;
  const askSize = quote.asks[0]?.size;
  if (!bidSize || !askSize) return null;
  const weight = addDecimal(bidSize, askSize, 8);
  const weighted = addDecimal(
    multiplyDecimal(quote.ask, bidSize, 8),
    multiplyDecimal(quote.bid, askSize, 8),
    8
  );
  return divideDecimal(weighted, weight, 8);
}
