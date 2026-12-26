import { describe, it, expect } from "vitest";
import {
  wrapIndex,
  stepDirection,
  scrollSteps,
  segmentFor,
  stripStart,
  fitSize,
  arcPath,
  arcRest,
  ARC_REST,
} from "../components/ui/dish-orbit-carousel";

describe("DishOrbitCarousel helpers", () => {
  it("wrapIndex handles positive, negative, and zero counts", () => {
    expect(wrapIndex(0, 5)).toBe(0);
    expect(wrapIndex(-1, 5)).toBe(4);
    expect(wrapIndex(6, 5)).toBe(1);
    expect(wrapIndex(3, 0)).toBe(0);
  });

  it("stepDirection chooses the shorter way round", () => {
    expect(stepDirection(0, 1, 5)).toBe(1);
    expect(stepDirection(0, 4, 5)).toBe(-1);
    expect(stepDirection(4, 0, 5)).toBe(1);
  });

  it("scrollSteps and segmentFor handle looping", () => {
    expect(scrollSteps(5, true)).toBe(5);
    expect(scrollSteps(5, false)).toBe(4);
    expect(segmentFor(0, 4, 5, true)).toBe(5);
    expect(segmentFor(2, 4, 5, true)).toBe(2);
  });

  it("stripStart keeps active thumbnail in view", () => {
    expect(stripStart(0, 5, 4)).toBe(0);
    expect(stripStart(3, 5, 4)).toBe(1);
    expect(stripStart(1, 3, 4)).toBe(0);
  });

  it("fitSize clamps font size to width", () => {
    expect(fitSize(4, 56, 330, 0.56)).toBe(56);
    expect(fitSize(20, 56, 330, 0.56)).toBeLessThan(56);
  });

  it("arcPath and arcRest produce valid SVG path and spans", () => {
    expect(arcRest(0)).toEqual(ARC_REST[0]);
    expect(arcRest(4)).toEqual(ARC_REST[0]);
    const d = arcPath(50, 98, 299, -450, 650, 118);
    expect(d.startsWith("M")).toBe(true);
    expect(d.endsWith("Z")).toBe(true);
  });
});
