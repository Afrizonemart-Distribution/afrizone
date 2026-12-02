/**
 * Signing requests to AfriZoneMart (MART_INTEGRATION.md §2).
 *
 * Only payouts (services/martPayout.ts) talk back to Mart now. The delivery
 * reports and the customer OTP check that used to live here went when Part
 * Time stopped doing deliveries (2026-12-02).
 *
 * SEPARATE SECRET FROM THE INBOUND ONE. §2: one shared secret means a leak
 * either side compromises both directions.
 */
import crypto from "crypto";

/**
 * Read lazily, not at module load. Workers only populate process.env from
 * bindings once request handling begins; reading eagerly sees them unset
 * permanently. Same pattern as paystack.ts and smileIdentity.ts.
 */
export function config() {
  return {
    base: (process.env.MART_BASE_URL || "").replace(/\/+$/, ""),
    secret: process.env.MART_OUTBOUND_SECRET || "",
  };
}

/**
 * The same envelope Mart sends us, in the other direction, signed the same way:
 * HMAC-SHA256 over "{timestamp}.{rawBody}", with the timestamp INSIDE the
 * signed string rather than merely alongside it.
 */
export function sign(body: string, secret: string): { timestamp: string; signature: string } {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");
  return { timestamp, signature };
}
