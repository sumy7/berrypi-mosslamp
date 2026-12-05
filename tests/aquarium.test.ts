import { expect, test } from "bun:test";
import { Aquarium } from "../src/apps/aquarium/aquarium.ts";

test("each species samples its swimming speed and food sensitivity", () => {
  const slow = new Aquarium(() => 0);
  const fast = new Aquarium(() => 0.99);

  for (const [index, fish] of slow.fish.entries()) {
    expect(fast.fish[index].cruiseSpeed).toBeGreaterThan(fish.cruiseSpeed);
    expect(fast.fish[index].chaseSpeed).toBeGreaterThan(fish.chaseSpeed);
    expect(fast.fish[index].foodRange).toBeGreaterThan(fish.foodRange);
  }
  expect(new Set(slow.fish.map(({ cruiseSpeed }) => cruiseSpeed)).size).toBe(slow.fish.length);
  expect(new Set(slow.fish.map(({ foodRange }) => foodRange)).size).toBe(slow.fish.length);
});

test("fish can turn mid-tank or swim past the edge and return", () => {
  const earlyTurn = new Aquarium(() => 0);
  earlyTurn.resize(84, 22);
  const [goldfish] = earlyTurn.fish;
  for (let frame = 0; frame < 41; frame++) earlyTurn.advance(0.1);
  expect(goldfish.x).toBeGreaterThan(20);
  expect(goldfish.x).toBeLessThan(60);
  expect(goldfish.facing).toBe(-1);

  const lateTurn = new Aquarium(() => 0.99);
  lateTurn.resize(84, 22);
  const [swimmer] = lateTurn.fish;
  swimmer.x = lateTurn.width - 2;
  let farthest = swimmer.x;
  for (let frame = 0; frame < 40; frame++) {
    lateTurn.advance(0.1);
    farthest = Math.max(farthest, swimmer.x);
  }
  expect(farthest - (swimmer.sprite.width - 1) / 2).toBeGreaterThan(lateTurn.width - 1);
  expect(swimmer.x).toBeLessThan(lateTurn.width - 1);
  expect(swimmer.facing).toBe(-1);
});

test("repeated feeding in one spot attracts one fish at a time", () => {
  for (const [width, height] of [[84, 22], [36, 8], [20, 5]]) {
    const tank = new Aquarium(() => 0.5);
    tank.resize(width, height);
    let mostFeeders = 0;
    let ate = false;
    for (let frame = 0; frame < 100; frame++) {
      if (frame % 15 === 0 && frame < 45) tank.feed(width / 2, height / 2);
      tank.advance(0.05);
      mostFeeders = Math.max(mostFeeders, tank.fish.filter(({ target }) => target).length);
      ate ||= tank.bites.length > 0;
    }
    expect(mostFeeders).toBe(1);
    expect(ate).toBe(true);
  }
});

test("a second fish can join later from the opposite side without overlapping", () => {
  const tank = new Aquarium(() => 0);
  tank.resize(84, 22);
  tank.feed(42, 11);

  let firstApproach: number | undefined;
  let secondApproach: number | undefined;
  let closestMouths = Infinity;
  for (let frame = 0; frame < 90; frame++) {
    tank.advance(0.05);
    const feeders = tank.fish.filter(({ target }) => target);
    expect(feeders.length).toBeLessThanOrEqual(2);
    if (feeders.length) firstApproach ??= tank.time;
    if (feeders.length === 2) {
      secondApproach ??= tank.time;
      const [left, right] = feeders.sort((a, b) => a.x - b.x);
      expect(left.facing).toBe(1);
      expect(right.facing).toBe(-1);
      const gap = right.x - left.x - (left.sprite.width + right.sprite.width - 2) / 2;
      closestMouths = Math.min(closestMouths, gap);
    }
  }
  expect(secondApproach).toBeDefined();
  expect((secondApproach ?? 0) - (firstApproach ?? 0)).toBeGreaterThanOrEqual(0.9);
  expect(closestMouths).toBeGreaterThanOrEqual(2);
});

test("fish notice nearby food after a delay and can spread out to separate drops", () => {
  const tank = new Aquarium(() => 0.5);
  tank.resize(84, 22);
  tank.feed(24, 9);
  tank.feed(64, 13);

  tank.advance(0.1);
  expect(tank.fish.every(({ target }) => !target)).toBe(true);
  for (let frame = 0; frame < 4; frame++) tank.advance(0.1);

  const targets = tank.fish.flatMap(({ target }) => target ? [target] : []);
  expect(targets).toHaveLength(2);
  expect(targets.some(({ pellet }) => pellet.x < 30)).toBe(true);
  expect(targets.some(({ pellet }) => pellet.x > 58)).toBe(true);
});
