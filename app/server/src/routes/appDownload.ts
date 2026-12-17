import { env } from "cloudflare:workers";
import { prisma } from "../prisma";

/**
 * GET /download/android - the Android app (APK) people download from the
 * website, until the app is on Google Play. Every download button on
 * parttime.afrizonemart.com points here with ?src=<which button>, and each
 * download started is counted in AppDownload before the file is sent.
 *
 * Handled outside Express for the same reason as the KYC file route: an R2
 * body is a Web stream, and Express's Node `res` cannot take one.
 *
 * What counts as a download:
 *  - a GET that starts at the first byte. A download manager that resumes,
 *    or splits the file into parts, sends Range requests for the rest of the
 *    file: those are served but not counted again.
 *  - not a link preview. WhatsApp, Telegram, Facebook and the rest fetch a
 *    link the moment it is pasted in a chat. Those are served, not counted.
 *  - HEAD requests are never counted.
 *
 * No IP address is stored. visitorKey is a SHA-256 of the Lagos day, the IP
 * and the browser string, so "unique" counts mean one phone once a day, and
 * nothing links one day's row to the next.
 */

export const APK_KEY = "android/azm-part-time.apk";
/** Written next to the APK on every release: see scripts/release-apk.sh. */
export const LATEST_KEY = "android/latest.json";
const DOWNLOAD_URL = "https://api.parttime.afrizonemart.com/download/android";
const APK_TYPE = "application/vnd.android.package-archive";
const FILE_NAME = "AZM-Part-Time.apk";

const SOURCES = new Set(["hero", "cta", "dock", "qr", "app-page", "nav", "footer", "update"]);

// Link-preview fetchers and crawlers. Matched case-insensitively.
const BOT_UA =
  /bot\b|bot\/|crawler|spider|preview|facebookexternalhit|whatsapp|telegram|slack|discord|skype|linkedin|twitterbot|embedly|curl\/|wget\/|python-requests|headless/i;

export function downloadSource(raw: string | null): string {
  const s = (raw || "").trim().toLowerCase();
  return SOURCES.has(s) ? s : "other";
}

export function isCountedRequest(method: string, range: string | null, ua: string): boolean {
  if (method !== "GET") return false;
  if (range && !/^bytes=0-/i.test(range.trim())) return false;
  if (!ua || BOT_UA.test(ua)) return false;
  return true;
}

async function visitorKey(ip: string, ua: string, now = new Date()): Promise<string> {
  const lagosDay = new Date(now.getTime() + 3_600_000).toISOString().slice(0, 10);
  const bytes = new TextEncoder().encode(`${lagosDay}|${ip}|${ua}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest).slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
}

function notAvailable(method: string): Response {
  const body =
    "The Android app isn't ready to download yet. Please check back soon at https://parttime.afrizonemart.com";
  return new Response(method === "HEAD" ? null : body, {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export async function handleAndroidDownload(
  request: Request,
  waitUntil: (p: Promise<unknown>) => void
): Promise<Response> {
  const method = request.method;
  if (method !== "GET" && method !== "HEAD") {
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const bucket = (env as { RELEASES?: R2Bucket }).RELEASES;
  if (!bucket) return notAvailable(method);

  const range = request.headers.get("range");
  const obj =
    method === "HEAD"
      ? await bucket.head(APK_KEY)
      : await bucket.get(APK_KEY, range ? { range: request.headers } : {});
  if (!obj) return notAvailable(method);

  const headers = new Headers({
    "Content-Type": APK_TYPE,
    "Content-Disposition": `attachment; filename="${FILE_NAME}"`,
    "Accept-Ranges": "bytes",
    ETag: obj.httpEtag,
    "Last-Modified": obj.uploaded.toUTCString(),
    // Never cached on the way: a cached copy would be a download we never see.
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });

  const ua = request.headers.get("user-agent") || "";
  if (isCountedRequest(method, range, ua)) {
    const url = new URL(request.url);
    const ip = request.headers.get("cf-connecting-ip") || "";
    const country = (request as { cf?: { country?: string } }).cf?.country ?? null;
    waitUntil(
      (async () => {
        try {
          await prisma.appDownload.create({
            data: {
              platform: "android",
              source: downloadSource(url.searchParams.get("src")),
              build: obj.etag.slice(0, 12),
              country: country && /^[A-Z]{2}$/.test(country) ? country : null,
              visitorKey: await visitorKey(ip, ua),
            },
          });
        } catch (err) {
          // A missed count must never cost someone the download.
          console.error("app download count failed", err);
        }
      })()
    );
  }

  if (method === "HEAD") {
    headers.set("Content-Length", String(obj.size));
    return new Response(null, { status: 200, headers });
  }

  const body = (obj as R2ObjectBody).body;
  const r = (obj as R2ObjectBody).range as { offset?: number; length?: number } | undefined;
  if (range && r && typeof r.offset === "number") {
    const length = r.length ?? obj.size - r.offset;
    headers.set("Content-Range", `bytes ${r.offset}-${r.offset + length - 1}/${obj.size}`);
    headers.set("Content-Length", String(length));
    return new Response(body, { status: 206, headers });
  }
  headers.set("Content-Length", String(obj.size));
  return new Response(body, { status: 200, headers });
}

export interface LatestAndroid {
  /** Android versionCode of the APK in the bucket. The app compares its own to this. */
  versionCode: number;
  /** What people see, e.g. "1.0.3". */
  versionName: string;
  /** Builds below this can't keep working: the app blocks until updated. */
  minVersionCode: number;
  /** One or two plain sentences on what changed. */
  notes: string;
  url: string;
}

/** Turn the stored release note into a safe answer, or null if it's missing or broken. */
export function parseLatest(raw: unknown): LatestAndroid | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const versionCode = Number(r.versionCode);
  if (!Number.isInteger(versionCode) || versionCode < 1) return null;
  const min = Number(r.minVersionCode);
  return {
    versionCode,
    versionName: typeof r.versionName === "string" ? r.versionName.slice(0, 40) : String(versionCode),
    minVersionCode: Number.isInteger(min) && min > 0 ? Math.min(min, versionCode) : 1,
    notes: typeof r.notes === "string" ? r.notes.slice(0, 500) : "",
    url: `${DOWNLOAD_URL}?src=update`,
  };
}

/**
 * GET /api/app/android - the newest Android build, so the app can offer the
 * update. Public: it holds nothing but version numbers and a note. Before the
 * first release note is uploaded it answers 404, and the app says nothing.
 */
export async function handleLatestAndroid(): Promise<Response> {
  const bucket = (env as { RELEASES?: R2Bucket }).RELEASES;
  const obj = bucket ? await bucket.get(LATEST_KEY) : null;
  let latest: LatestAndroid | null = null;
  if (obj) {
    try {
      latest = parseLatest(await obj.json());
    } catch {
      latest = null;
    }
  }
  return new Response(JSON.stringify(latest ?? { error: "No release yet" }), {
    status: latest ? 200 : 404,
    headers: {
      "Content-Type": "application/json",
      // Short, so a release reaches phones within minutes.
      "Cache-Control": "public, max-age=300",
    },
  });
}

/** Counts for the admin dashboard. */
export async function downloadStats(monthStart: Date) {
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const [total, thisMonth, last7, uniqueRows, bySource] = await Promise.all([
    prisma.appDownload.count(),
    prisma.appDownload.count({ where: { createdAt: { gte: monthStart } } }),
    prisma.appDownload.count({ where: { createdAt: { gte: weekAgo } } }),
    prisma.appDownload.findMany({ select: { visitorKey: true }, distinct: ["visitorKey"] }),
    prisma.appDownload.groupBy({ by: ["source"], _count: true }),
  ]);
  return {
    total,
    unique: uniqueRows.length,
    thisMonth,
    last7Days: last7,
    bySource: bySource
      .map((r) => ({ source: r.source, count: r._count }))
      .sort((a, b) => b.count - a.count),
  };
}
