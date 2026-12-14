/**
 * The AI helpers, through Claude.
 *
 *   readCv            a CV (PDF or photo) -> a DRAFT profile the worker
 *                     reviews before anything is saved.
 *   lookAtProofPhoto  a photo of finished work -> flags for the reviewer.
 *
 * Applicant ranking went with hiring on 2026-12-14 (AZM HR has its own
 * platform).
 *
 * OFF UNTIL CONFIGURED. With no ANTHROPIC_API_KEY secret the routes answer
 * 503 AI_OFF, and everything else works as before. Read lazily, like sms.ts:
 * Workers only fill process.env once a request is running.
 *
 * This module takes plain data, never the prisma client, so the pure parts
 * (briefs, result checks) are tested directly.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

/** The default model for these calls. AI_MODEL overrides it without a deploy of code. */
const DEFAULT_MODEL = "claude-opus-5-5";

export function aiEnabled(): boolean {
  return (process.env.ANTHROPIC_API_KEY || "").length > 0;
}

function client(): Anthropic {
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 2, timeout: 120_000 });
}

function model(): string {
  return process.env.AI_MODEL || DEFAULT_MODEL;
}

/** A refusal or an unparseable answer, said plainly for the caller. */
export class AiUnavailable extends Error {
  code = "AI_FAILED";
}

/**
 * One structured call. Server-side fallbacks ("default") re-run a declined
 * request on Anthropic's recommended model instead of returning the refusal.
 */
async function structured<T extends z.ZodType>(
  schema: T,
  system: string,
  content: Anthropic.Beta.BetaContentBlockParam[],
  effort: "low" | "medium" | "high"
): Promise<z.infer<T>> {
  const res = await client().beta.messages.parse({
    model: model(),
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system,
    output_config: { effort, format: betaZodOutputFormat(schema) },
    messages: [{ role: "user", content }],
  });
  if (res.stop_reason === "refusal") throw new AiUnavailable("The AI declined to read this. Fill it in by hand.");
  if (res.stop_reason === "max_tokens" || !res.parsed_output) {
    throw new AiUnavailable("The AI's answer was incomplete. Try again.");
  }
  return res.parsed_output as z.infer<T>;
}

/* ── CV reading ───────────────────────────────────────────────────────── */

const CvSchema = z.object({
  headline: z.string().describe("One line, e.g. 'Retail supervisor, 5 years in FMCG'. Empty if unclear."),
  bio: z.string().describe("Two to four plain sentences in the first person, from the CV only. Empty if nothing to say."),
  experience: z.array(
    z.object({
      title: z.string(),
      company: z.string(),
      location: z.string().describe("Empty if not stated."),
      startDate: z.string().describe("YYYY-MM, or YYYY-01 if only the year is given. Empty if unknown."),
      endDate: z.string().describe("YYYY-MM; empty if this is the current job."),
      description: z.string().describe("What they did, short. Empty if not stated."),
    })
  ),
  education: z.array(
    z.object({
      institution: z.string(),
      qualification: z.string().describe("e.g. 'B.Sc', 'HND', 'WAEC/SSCE', 'OND'"),
      field: z.string().describe("Empty if not stated."),
      startYear: z.number().int().describe("0 if unknown."),
      endYear: z.number().int().describe("0 if unknown."),
    })
  ),
  skills: z.array(z.string()).describe("Short skill names stated or clearly shown in the CV, at most 15."),
});
export type CvDraft = z.infer<typeof CvSchema>;

const CV_SYSTEM = `You turn a job seeker's CV into the fields of their Hiring profile on AfriZone, a Nigerian work platform.
Copy facts from the CV; never invent employers, dates, qualifications or skills. When something isn't in the CV, leave the field empty (or 0 for years).
Keep the person's own wording where you can, tidy spelling and capitals, and write the bio in the first person.
If the document is not a CV, return empty fields and empty lists.`;

export const CV_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;

export async function readCv(bytes: Uint8Array, mimeType: string): Promise<CleanCv> {
  const data = Buffer.from(bytes).toString("base64");
  const doc: Anthropic.Beta.BetaContentBlockParam =
    mimeType === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } }
      : {
          type: "image",
          source: { type: "base64", media_type: mimeType as "image/jpeg" | "image/png" | "image/webp", data },
        };
  const draft = await structured(CvSchema, CV_SYSTEM, [doc, { type: "text", text: "Fill in the Hiring profile from this CV." }], "low");
  return cleanCvDraft(draft);
}

const yearOk = (y: number) => (y >= 1950 && y <= new Date().getFullYear() + 6 ? y : null);
const monthOk = (s: string) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(s.trim()) ? s.trim() : "");

/** Trim, cap, and drop what the profile can't hold, before the worker sees it. */
export type CleanCv = ReturnType<typeof cleanCvDraft>;

export function cleanCvDraft(d: CvDraft) {
  const t = (s: string, n: number) => (s ?? "").trim().slice(0, n);
  return {
    headline: t(d.headline, 120),
    bio: t(d.bio, 2000),
    experience: d.experience
      .map((e) => ({
        title: t(e.title, 120),
        company: t(e.company, 120),
        location: t(e.location, 120),
        startDate: monthOk(e.startDate),
        endDate: monthOk(e.endDate),
        description: t(e.description, 2000),
      }))
      .filter((e) => e.title && e.company)
      .slice(0, 30),
    education: d.education
      .map((e) => ({
        institution: t(e.institution, 160),
        qualification: t(e.qualification, 120),
        field: t(e.field, 120),
        startYear: yearOk(e.startYear),
        endYear: yearOk(e.endYear),
      }))
      .filter((e) => e.institution && e.qualification)
      .slice(0, 30),
    skills: [...new Set(d.skills.map((s) => t(s, 60)).filter(Boolean))].slice(0, 15),
  };
}

/* ── Proof-of-work photos ─────────────────────────────────────────────── */

/**
 * A look at one photo of finished work (or a store audit) against what the
 * task asked for. Like the location and time checks in services/evidence.ts,
 * the answer only ever FLAGS a photo for the reviewer: it never refuses a
 * hand-in, holds a payment or marks a worker down.
 */
const ProofSchema = z.object({
  shows_the_work: z
    .enum(["yes", "unclear", "no"])
    .describe("Does this photo plausibly show the work the task describes, done?"),
  concerns: z
    .array(z.string())
    .describe("Up to 3 short sentences a reviewer should check. Empty when there is nothing to point out."),
});
export type ProofAnswer = z.infer<typeof ProofSchema>;

const PROOF_SYSTEM = `You help a reviewer at AfriZone, a Nigerian work platform, check photos workers send as proof that a task was done.
You see one photo and the task it was sent for. Say whether it plausibly shows that work, and list anything the reviewer should look at closely, for example:
- it is a photo of a screen, a printout or another photo, or looks like a downloaded or stock image;
- it is too dark, blurred or cropped to show the work;
- it shows something unrelated to the task, or only part of what was asked;
- visible edits, watermarks or dates that don't fit.
Describe only the photo and the work. Never comment on a person's appearance, and don't guess who anyone is.
Be fair: ordinary phone photos of real work in Nigerian shops, markets, streets and offices are normal. Only raise a concern you can point to in the photo.
Write each concern as one plain sentence a reviewer can check, without hedging words like "possibly".`;

export interface ProofTaskFacts {
  title: string;
  description: string;
  criteria: string[];
  stageLabel: string;
}

/** The task as the model reads it; no names, places or people. */
export function proofBrief(t: ProofTaskFacts): string {
  const lines = [
    `Task: ${t.title.slice(0, 200)}`,
    `What it involves: ${t.description.slice(0, 1500)}`,
    `This photo is for: ${t.stageLabel}`,
  ];
  if (t.criteria.length) lines.push(`Done means:\n${t.criteria.map((c) => `- ${c}`).join("\n")}`);
  return lines.join("\n");
}

export const PROOF_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export async function lookAtProofPhoto(
  task: ProofTaskFacts,
  bytes: Uint8Array,
  mimeType: (typeof PROOF_IMAGE_TYPES)[number]
): Promise<ProofAnswer> {
  const data = Buffer.from(bytes).toString("base64");
  return structured(
    ProofSchema,
    PROOF_SYSTEM,
    [
      { type: "image", source: { type: "base64", media_type: mimeType, data } },
      { type: "text", text: `${proofBrief(task)}\n\nCheck this photo.` },
    ],
    "low"
  );
}

/**
 * The flag sentences for a reviewer, and the verdict stored with the photo.
 * Each starts "AI:" so nobody mistakes a suggestion for a measured check.
 */
export function proofFlags(a: ProofAnswer): { verdict: "OK" | "DOUBT"; flags: string[] } {
  const concerns = (a.concerns ?? [])
    .map((s) => String(s).trim().replace(/\s+/g, " ").slice(0, 200))
    .filter(Boolean)
    .slice(0, 3);
  if (a.shows_the_work === "no" && concerns.length === 0) {
    concerns.push("The photo doesn't seem to show this work");
  } else if (a.shows_the_work === "unclear" && concerns.length === 0) {
    concerns.push("Hard to tell from the photo whether the work was done");
  }
  const flags = concerns.map((c) => `AI: ${c}`);
  return { verdict: flags.length ? "DOUBT" : "OK", flags };
}
