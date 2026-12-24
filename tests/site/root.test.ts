import { expect, test } from "vitest";
import type { Game } from "../../src/engine/types.ts";
import { pull } from "../../src/site/RootFor.tsx";
import { useLooks } from "../../src/site/colors.ts";
const g: Game = { id: "DAL-MIN-1", date: "2027-05-08", home: "MIN", away: "DAL" };
test("soccer: what to hope for", () => {
  useLooks("mls");
  const say = (three: [number, number, number], team = "DAL") => pull(g, three, team).text;
  expect(say([0.756, 1, 1])).toBe("Dallas to win or draw");
  expect(say([0.7, 0.9, 0.903])).toBe("Dallas over Minnesota");
  expect(say([0.7, 0.903, 0.9])).toBe("Dallas over Minnesota"); // a gap that small is noise
  expect(say([1, 1, 0.4], "MIN")).toBe("Minnesota to win or draw");
  expect(say([0.4, 0.6, 0.3], "SEA")).toBe("Minnesota and Dallas to draw");
  expect(say([0.4, 0.6, 0.6], "SEA")).toBe("Minnesota not to win");
  expect(say([0.6, 0.5, 0.3], "SEA")).toBe("Minnesota over Dallas");
});
