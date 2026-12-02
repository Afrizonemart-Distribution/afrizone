/**
 * A worker's record, read the same way wherever work is handed out.
 *
 * Used by services/applicantRanking.ts (who is approved first) and
 * services/standing.ts (the badge a Partimer sees). These used to sit in the
 * courier ranking file, which went when Part Time stopped doing deliveries
 * (2026-12-02); the parts about the worker rather than the job stayed.
 */
import { prisma } from "../prisma";

/**
 * Laplace-smoothed: no history reads as 50%, and one cancelled job out of one
 * is not treated the same as ten out of ten.
 */
export function reliabilityScore(completed: number, cancelled: number): number {
  return (completed + 1) / (completed + cancelled + 2);
}

/**
 * A 1-5 scale onto 0-1. Unrated sits at 3.5, the middle of what real ratings
 * look like rather than the middle of the scale.
 */
export function ratingScore(rating: number | null): number {
  return Math.min(1, Math.max(0, ((rating ?? 3.5) - 1) / 4));
}

/**
 * One job in hand halves it, two or more and they should finish what they
 * have. Not an exclusion: in a quiet hour a busy worker is still better than
 * nobody, and the eligibility gate - not this - is what says who may work.
 */
export function loadScore(activeLoad: number): number {
  return activeLoad <= 0 ? 1 : activeLoad === 1 ? 0.5 : 0;
}

const DONE_STATES = ["VERIFIED", "PAID", "CLOSED"];
const LIVE_STATES = ["CLAIMED", "IN_PROGRESS", "REWORK"];

export interface ContractHistory {
  completed: number;
  cancelled: number;
  live: number;
  /** Completed contracts per task category, for "has done this kind of work". */
  completedByCategory: Map<string, number>;
}

export const NO_HISTORY: ContractHistory = {
  completed: 0,
  cancelled: 0,
  live: 0,
  completedByCategory: new Map(),
};

/** History for a whole pool in one query rather than one per worker. */
export async function loadContractHistory(workerIds: string[]): Promise<Map<string, ContractHistory>> {
  const history = new Map<string, ContractHistory>();
  if (workerIds.length === 0) return history;
  const contracts = await prisma.contract.findMany({
    where: { workerId: { in: workerIds } },
    select: { workerId: true, status: true, task: { select: { category: true } } },
  });
  for (const c of contracts) {
    let h = history.get(c.workerId);
    if (!h) {
      h = { completed: 0, cancelled: 0, live: 0, completedByCategory: new Map() };
      history.set(c.workerId, h);
    }
    if (DONE_STATES.includes(c.status)) {
      h.completed += 1;
      const cat = c.task?.category;
      if (cat) h.completedByCategory.set(cat, (h.completedByCategory.get(cat) ?? 0) + 1);
    } else if (c.status === "CANCELLED") h.cancelled += 1;
    else if (LIVE_STATES.includes(c.status)) h.live += 1;
  }
  return history;
}
