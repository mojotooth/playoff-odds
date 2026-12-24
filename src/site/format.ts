import type { Status } from "../engine/proof.ts";
/** Only a proven result may read 100% or 0%. */
export function odds(p: number, s: Status = "open"): string {
  if (s === "clinched") return "100%";
  if (s === "eliminated") return "0%";
  const x = p * 100;
  if (x >= 99.95) return ">99.9%";
  if (x < 0.05) return "<0.1%";
  return x < 1 || x > 99 ? `${x.toFixed(1)}%` : `${Math.round(x)}%`;
}
export const change = (d: number): string => Math.abs(d) < 0.0005 ? "no change" : `${d > 0 ? "up" : "down"} ${(Math.abs(d) * 100).toFixed(1)}`;
export const shortDate = (d: string): string => new Date(`${d}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
export const dayDate = (d: string): string => new Date(`${d}T12:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
export const longDate = (d: string): string => new Date(`${d}T12:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
export const signed = (n: number): string => n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0";
