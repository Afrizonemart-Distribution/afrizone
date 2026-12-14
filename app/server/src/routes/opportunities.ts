/**
 * One feed for everything a Partimer can do: quick tasks (fixed or per unit)
 * and hourly work, one shape per item, marked when it matches what the worker
 * said they are open to on their profile.
 *
 *   GET /api/opportunities?type=ALL|TASKS|HOURLY
 *
 * Jobs (hiring) left Part Time on 2026-12-14: AZM HR has its own platform.
 * type=JOBS is still accepted from older app builds and returns nothing.
 */
import { Router, Response, NextFunction } from "express";
import { prisma } from "../prisma";
import { requireAuth, AuthedRequest } from "../auth";
import { openToArray } from "../services/talentProfile";

const router = Router();
router.use(requireAuth);

const wrap =
  (fn: (req: AuthedRequest, res: Response) => Promise<unknown>) =>
  (req: AuthedRequest, res: Response, next: NextFunction) =>
    fn(req, res).catch(next);

export type OpportunityType = "TASKS" | "HOURLY";
const TYPES = ["ALL", "TASKS", "HOURLY", "JOBS"];

router.get(
  "/",
  wrap(async (req, res) => {
    const type = TYPES.includes(String(req.query.type)) ? String(req.query.type) : "ALL";
    const userId = req.user!.id;
    const now = new Date();

    const [user, tasks, myApps] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { openTo: true } }),
      type === "JOBS"
        ? Promise.resolve([])
        : prisma.task.findMany({
            where: {
              status: "OPEN",
              deadline: { gte: now },
              ...(type === "HOURLY" ? { payModel: "HOURLY" } : type === "TASKS" ? { payModel: { in: ["FIXED", "PER_UNIT"] } } : {}),
            },
            orderBy: { createdAt: "desc" },
            take: 200,
          }),
      prisma.application.findMany({ where: { workerId: userId }, select: { taskId: true } }),
    ]);

    const openTo = openToArray(user?.openTo ?? "");
    const appliedTasks = new Set(myApps.map((a) => a.taskId));
    const forYou = (kinds: string[]) => openTo.length > 0 && kinds.some((k) => openTo.includes(k as any));

    const items = [
      ...tasks.map((t) => {
        const itemType: OpportunityType = t.payModel === "HOURLY" ? "HOURLY" : "TASKS";
        return {
          kind: "TASK" as const,
          type: itemType,
          id: t.id,
          title: t.title,
          subtitle: t.category,
          payModel: t.payModel,
          rate: t.rate,
          budget: t.budget,
          unitLabel: t.unitLabel,
          remote: t.locationType === "REMOTE",
          location: t.locationType === "REMOTE" ? "Remote" : t.address,
          closesAt: t.deadline,
          createdAt: t.createdAt,
          applied: appliedTasks.has(t.id),
          stage: null as string | null,
          forYou: forYou([itemType]),
        };
      }),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json({ openTo, items });
  })
);

export default router;
