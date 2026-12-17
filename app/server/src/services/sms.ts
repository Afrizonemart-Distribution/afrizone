// SMS delivery for worker phone-OTP: env-driven, mirrors services/paystack.ts.
//
// Set SMS_PROVIDER to "termii" or "twilio" plus the matching keys to go live.
// With no provider configured, `enabled` is false and the OTP flow runs in
// SIMULATED mode: nothing is sent over the wire, the code is logged, and the
// request handler returns it as `devCode` (dev only). Master code 123456 also
// works in dev: see routes/authOtp.ts.

// Read lazily, not at module load: Workers only populate process.env from
// bindings once request handling begins, not at pure module-evaluation time -
// reading these eagerly always saw them as unset, permanently forcing
// simulated mode regardless of what's actually configured. See
// src/services/paystack.ts for the same pattern.
function config() {
  return {
    provider: (process.env.SMS_PROVIDER || "").trim().toLowerCase(),
    termiiApiKey: process.env.TERMII_API_KEY || "",
    termiiBase: process.env.TERMII_BASE || "https://api.ng.termii.com",
    twilioAccountSid: process.env.TWILIO_ACCOUNT_SID || "",
    twilioAuthToken: process.env.TWILIO_AUTH_TOKEN || "",
    twilioFrom: process.env.TWILIO_FROM || "",
  };
}

/**
 * Termii wants the number in international form with no "+", e.g.
 * 2348031234567. The app sends +2348031234567, and people type 08031234567:
 * both are turned into the form Termii accepts. Anything else is passed
 * through without the "+".
 */
export function termiiNumber(raw: string): string {
  const digits = String(raw).replace(/\D/g, "");
  if (/^0\d{10}$/.test(digits)) return `234${digits.slice(1)}`;
  if (/^2340\d{10}$/.test(digits)) return `234${digits.slice(4)}`;
  return digits;
}

/**
 * Which Termii routes to try, in order. "dnd" reaches numbers with
 * Do-Not-Disturb on (common in Nigeria, and OTP codes need it); "generic" is
 * the fallback for accounts whose DND route isn't switched on yet.
 * TERMII_CHANNEL overrides the first choice.
 */
export function termiiChannels(): string[] {
  const first = (process.env.TERMII_CHANNEL || "dnd").trim().toLowerCase();
  return Array.from(new Set([first, "generic"]));
}

/**
 * Sender names to try, in order: TERMII_FROM, then TERMII_FROM_FALLBACK.
 * A new name only works once Termii has approved it, so the old approved one
 * stays behind it and codes keep arriving meanwhile. Networks allow at most
 * 11 characters.
 */
export function termiiSenders(): string[] {
  const list = [process.env.TERMII_FROM || "AZMPartTime", process.env.TERMII_FROM_FALLBACK || "Afrizone"];
  return Array.from(new Set(list.map((x) => x.trim()).filter(Boolean)));
}

/** Last 4 digits only: logs must not hold whole phone numbers. */
function tail(n: string): string {
  return `…${n.slice(-4)}`;
}

export const sms = {
  /** True when a real SMS provider is configured. False = simulated (devCode). */
  get enabled(): boolean {
    const c = config();
    if (c.provider === "termii") return c.termiiApiKey.length > 0;
    if (c.provider === "twilio") {
      return c.twilioAccountSid.length > 0 && c.twilioAuthToken.length > 0 && c.twilioFrom.length > 0;
    }
    return false;
  },

  /** Send a 6-digit OTP to `phone`. In sim mode just logs it. */
  async sendOtp(phone: string, code: string): Promise<void> {
    const text = `Your AZM Part Time code is ${code}. It expires in 10 minutes. Never share it with anyone.`;
    if (!this.enabled) {
      console.log(`[sms:sim] OTP for ${phone}: ${code}`);
      return;
    }
    const { provider } = config();
    if (provider === "termii") {
      await this.sendTermii(phone, text);
      return;
    }
    if (provider === "twilio") {
      await this.sendTwilio(phone, text);
      return;
    }
  },

  /**
   * Send any text (job alerts). Returns false when no provider is configured,
   * so the caller can record the message as skipped rather than sent.
   */
  async sendText(phone: string, text: string): Promise<boolean> {
    if (!this.enabled) {
      console.log(`[sms:sim] to ${phone}: ${text}`);
      return false;
    }
    const { provider } = config();
    if (provider === "termii") await this.sendTermii(phone, text);
    else if (provider === "twilio") await this.sendTwilio(phone, text);
    return true;
  },

  /**
   * WhatsApp goes through Termii's WhatsApp channel, which needs a WhatsApp
   * sender Termii has approved (TERMII_WHATSAPP_FROM). Until that is set it is
   * off, and alerts on this channel are recorded as skipped.
   */
  get whatsappEnabled(): boolean {
    const c = config();
    return c.provider === "termii" && c.termiiApiKey.length > 0 && !!process.env.TERMII_WHATSAPP_FROM;
  },

  async sendWhatsapp(phone: string, text: string): Promise<boolean> {
    if (!this.whatsappEnabled) {
      console.log(`[whatsapp:sim] to ${phone}: ${text}`);
      return false;
    }
    const { termiiBase, termiiApiKey } = config();
    const res = await fetch(`${termiiBase}/api/sms/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        to: termiiNumber(phone),
        from: process.env.TERMII_WHATSAPP_FROM,
        sms: text,
        type: "plain",
        channel: "whatsapp",
        api_key: termiiApiKey,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as any;
    if (!res.ok) throw new Error(json.message || `Termii WhatsApp send failed (${res.status})`);
    return true;
  },

  /**
   * Termii answers 200 with { code: "ok", message_id } when it accepted the
   * message. Anything else is a refusal, and its reason is logged (without
   * the number) so a code that never arrives can be traced.
   */
  async sendTermii(phone: string, text: string): Promise<void> {
    const { termiiBase, termiiApiKey } = config();
    const to = termiiNumber(phone);
    let lastError = "Termii send failed";
    for (const from of termiiSenders())
    for (const channel of termiiChannels()) {
      const res = await fetch(`${termiiBase}/api/sms/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to, from, sms: text, type: "plain", channel, api_key: termiiApiKey }),
      });
      const json = (await res.json().catch(() => ({}))) as any;
      const accepted = res.ok && (json.code === "ok" || !!json.message_id);
      if (accepted) {
        console.log(`[sms] termii accepted from ${from} on ${channel} to ${tail(to)}: id ${json.message_id ?? "?"}, balance ${json.balance ?? "?"}`);
        return;
      }
      lastError = json.message || json.error || `Termii send failed (${res.status})`;
      console.error(`[sms] termii refused from ${from} on ${channel} to ${tail(to)}: ${res.status} ${lastError}`);
    }
    throw new Error(lastError);
  },

  async sendTwilio(phone: string, text: string): Promise<void> {
    const { twilioAccountSid, twilioAuthToken, twilioFrom } = config();
    const url = `https://api.twilio.com/2010-04-01/Accounts/${twilioAccountSid}/Messages.json`;
    const body = new URLSearchParams({ To: phone, From: twilioFrom, Body: text });
    const auth = Buffer.from(`${twilioAccountSid}:${twilioAuthToken}`).toString("base64");
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });
    const json = (await res.json().catch(() => ({}))) as any;
    if (!res.ok) {
      throw new Error(json.message || `Twilio send failed (${res.status})`);
    }
  },
};
