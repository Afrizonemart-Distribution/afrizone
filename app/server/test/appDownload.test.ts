import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { SELF, env } from "cloudflare:test";
import { prisma } from "../src/prisma";
import { APK_KEY, LATEST_KEY, downloadSource, isCountedRequest, parseLatest } from "../src/routes/appDownload";

const PHONE = "Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";
const APK = new Uint8Array(1000).map((_, i) => i % 251);

async function download(path: string, headers: Record<string, string> = {}, method = "GET") {
  const res = await SELF.fetch(`http://local.test${path}`, { method, headers: { "user-agent": PHONE, ...headers } });
  const bytes = method === "HEAD" ? new Uint8Array() : new Uint8Array(await res.arrayBuffer());
  return { res, bytes };
}

/** The count is written after the response (waitUntil), so give it a moment. */
async function countSoon(expected: number): Promise<number> {
  let n = 0;
  for (let i = 0; i < 40; i++) {
    n = await prisma.appDownload.count();
    if (n >= expected) break;
    await new Promise((r) => setTimeout(r, 25));
  }
  return n;
}

describe("APK download from the website", () => {
  beforeAll(async () => {
    await (env as unknown as { RELEASES: R2Bucket }).RELEASES.put(APK_KEY, APK);
  });
  beforeEach(async () => {
    await prisma.appDownload.deleteMany();
  });

  it("sends the APK and counts it with the button it came from", async () => {
    const { res, bytes } = await download("/download/android?src=hero");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/vnd.android.package-archive");
    expect(res.headers.get("content-disposition")).toContain("AZM-Part-Time.apk");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(bytes.length).toBe(APK.length);
    expect(await countSoon(1)).toBe(1);
    const row = await prisma.appDownload.findFirstOrThrow();
    expect(row.platform).toBe("android");
    expect(row.source).toBe("hero");
    expect(row.visitorKey).toMatch(/^[0-9a-f]{24}$/);
  });

  it("serves a resumed part without counting it again", async () => {
    const { res, bytes } = await download("/download/android", { range: "bytes=500-" });
    expect(res.status).toBe(206);
    expect(res.headers.get("content-range")).toBe(`bytes 500-999/${APK.length}`);
    expect(bytes.length).toBe(500);
    await new Promise((r) => setTimeout(r, 200));
    expect(await prisma.appDownload.count()).toBe(0);
  });

  it("does not count WhatsApp link previews or HEAD requests", async () => {
    await download("/download/android", { "user-agent": "WhatsApp/2.24.1 A" });
    await download("/download/android", {}, "HEAD");
    await new Promise((r) => setTimeout(r, 200));
    expect(await prisma.appDownload.count()).toBe(0);
  });

  it("gives the same visitor key to the same phone on the same day", async () => {
    await download("/download/android?src=qr");
    await download("/download/android?src=cta");
    expect(await countSoon(2)).toBe(2);
    const keys = new Set((await prisma.appDownload.findMany()).map((r) => r.visitorKey));
    expect(keys.size).toBe(1);
  });
});

describe("download counting rules", () => {
  it("keeps only known buttons as the source", () => {
    expect(downloadSource("QR")).toBe("qr");
    expect(downloadSource("<script>")).toBe("other");
    expect(downloadSource(null)).toBe("other");
  });

  it("counts a fresh GET from a phone, nothing else", () => {
    expect(isCountedRequest("GET", null, PHONE)).toBe(true);
    expect(isCountedRequest("GET", "bytes=0-", PHONE)).toBe(true);
    expect(isCountedRequest("GET", "bytes=10-", PHONE)).toBe(false);
    expect(isCountedRequest("HEAD", null, PHONE)).toBe(false);
    expect(isCountedRequest("GET", null, "")).toBe(false);
    expect(isCountedRequest("GET", null, "TelegramBot (like TwitterBot)")).toBe(false);
    expect(isCountedRequest("GET", null, "facebookexternalhit/1.1")).toBe(false);
  });
});

describe("newest Android build for the in-app update prompt", () => {
  const bucket = () => (env as unknown as { RELEASES: R2Bucket }).RELEASES;

  it("answers 404 before any release note exists", async () => {
    await bucket().delete(LATEST_KEY);
    const res = await SELF.fetch("http://local.test/api/app/android");
    expect(res.status).toBe(404);
  });

  it("returns the release with a counted download link", async () => {
    await bucket().put(
      LATEST_KEY,
      JSON.stringify({ versionCode: 5, versionName: "1.0.3", minVersionCode: 3, notes: "Faster sign-in." })
    );
    const res = await SELF.fetch("http://local.test/api/app/android");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      versionCode: 5,
      versionName: "1.0.3",
      minVersionCode: 3,
      notes: "Faster sign-in.",
      url: "https://api.parttime.afrizonemart.com/download/android?src=update",
    });
  });

  it("never asks for a minimum above the newest build, and rejects a broken note", () => {
    expect(parseLatest({ versionCode: 4, minVersionCode: 9 })?.minVersionCode).toBe(4);
    expect(parseLatest({ versionCode: "x" })).toBeNull();
    expect(parseLatest(null)).toBeNull();
  });

  it("counts a download from the update prompt as 'update'", () => {
    expect(downloadSource("update")).toBe("update");
  });
});
