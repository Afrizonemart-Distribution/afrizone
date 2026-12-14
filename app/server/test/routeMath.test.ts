import { describe, it, expect } from "vitest";
import { routeDistance, findStops, cleanPoint } from "../src/services/routeTrips";

const t0 = Date.UTC(2026, 11, 14, 9, 0, 0);
const at = (mins: number) => new Date(t0 + mins * 60000);

describe("route maths", () => {
  it("adds up the distance and drops a GPS jump", () => {
    const pts = [
      { lat: 6.5, lng: 3.35, recordedAt: at(0) },
      { lat: 6.505, lng: 3.35, recordedAt: at(2) }, // ~556 m
      { lat: 7.5, lng: 3.35, recordedAt: at(3) }, // 110 km in a minute: a jump
      { lat: 6.51, lng: 3.35, recordedAt: at(4) }, // ~556 m on
    ];
    const r = routeDistance(pts);
    expect(r.jumps).toBe(1);
    expect(r.metres).toBeGreaterThan(1050);
    expect(r.metres).toBeLessThan(1170);
  });

  it("finds a stop of a few minutes and ignores passing by", () => {
    const pts = [
      { lat: 6.5, lng: 3.35, recordedAt: at(0) },
      { lat: 6.52, lng: 3.35, recordedAt: at(5) },
      { lat: 6.5201, lng: 3.3501, recordedAt: at(8) },
      { lat: 6.5202, lng: 3.35, recordedAt: at(15) },
      { lat: 6.54, lng: 3.35, recordedAt: at(20) },
    ];
    const stops = findStops(pts);
    expect(stops).toHaveLength(1);
    expect(stops[0].minutes).toBe(10);
  });

  it("rejects bad points", () => {
    expect(cleanPoint({ lat: 200, lng: 3, t: t0 })).toBeNull();
    expect(cleanPoint({ lat: 6, lng: 3, t: "nonsense" })).toBeNull();
    expect(cleanPoint({ lat: 6, lng: 3, t: Date.now() + 3600_000 })).toBeNull();
    expect(cleanPoint({ lat: 6, lng: 3, t: t0, mocked: true })?.mocked).toBe(true);
  });
});
