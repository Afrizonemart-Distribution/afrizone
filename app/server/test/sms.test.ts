import { describe, it, expect, vi, afterEach } from "vitest";
import { sms, termiiNumber, termiiChannels, termiiSenders } from "../src/services/sms";

describe("Termii phone numbers", () => {
  it("turns every way a Nigerian number arrives into 234…", () => {
    expect(termiiNumber("+2348031234567")).toBe("2348031234567");
    expect(termiiNumber("08031234567")).toBe("2348031234567");
    expect(termiiNumber("+234 0803 123 4567")).toBe("2348031234567");
    expect(termiiNumber("234-803-123-4567")).toBe("2348031234567");
  });

  it("leaves other countries' numbers alone apart from the +", () => {
    expect(termiiNumber("+447700900123")).toBe("447700900123");
  });

  it("sends as AZMPartTime, falling back to the approved Afrizone", () => {
    expect(termiiSenders()).toEqual(["AZMPartTime", "Afrizone"]);
    expect(termiiSenders().every((x) => x.length <= 11)).toBe(true);
  });

  it("tries the DND route first, then generic", () => {
    expect(termiiChannels()).toEqual(["dnd", "generic"]);
  });
});

describe("sending through Termii", () => {
  afterEach(() => vi.restoreAllMocks());

  function reply(status: number, body: unknown) {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  }

  it("sends the number without + and stops at the first route Termii accepts", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(reply(200, { code: "ok", message_id: "m1", balance: 90 }));
    await sms.sendTermii("+2348031234567", "hi");
    expect(f).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String((f.mock.calls[0][1] as RequestInit).body));
    expect(body).toMatchObject({ to: "2348031234567", channel: "dnd", from: "AZMPartTime" });
  });

  it("falls back to generic when the DND route is refused", async () => {
    const f = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(reply(400, { message: "DND route not active" }))
      .mockResolvedValueOnce(reply(200, { code: "ok", message_id: "m2" }));
    await sms.sendTermii("08031234567", "hi");
    expect(f).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String((f.mock.calls[1][1] as RequestInit).body)).channel).toBe("generic");
  });

  it("falls back to the old sender name when the new one isn't approved", async () => {
    const f = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(reply(400, { message: "ApplicationSenderId not found" }))
      .mockResolvedValueOnce(reply(400, { message: "ApplicationSenderId not found" }))
      .mockResolvedValueOnce(reply(200, { code: "ok", message_id: "m3" }));
    await sms.sendTermii("08031234567", "hi");
    expect(JSON.parse(String((f.mock.calls[2][1] as RequestInit).body))).toMatchObject({ from: "Afrizone", channel: "dnd" });
  });

  it("fails with Termii's reason when every route refuses", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockImplementation(async () => reply(400, { message: "ApplicationSenderId not found" }));
    await expect(sms.sendTermii("08031234567", "hi")).rejects.toThrow("ApplicationSenderId not found");
  });

  it("treats a 200 without an ok code as a refusal", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockImplementation(async () => reply(200, { code: "error", message: "Insufficient balance" }));
    await expect(sms.sendTermii("08031234567", "hi")).rejects.toThrow("Insufficient balance");
  });
});
