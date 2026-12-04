import { fishHalfHeight, minFishLength, type Facing } from "./fish.ts";

type Point = { x: number; y: number };
type Fish = Point & { facing: Facing; depth: number; length: number };
type Pellet = Point & { age: number; drift: number; sink: number };
type Effect = Point & { age: number };

const pelletLifetime = 9;
const maxPellets = 40;
const school = [
  { x: 0.28, y: 0.43, facing: 1, length: 23 },
  { x: 0.76, y: 0.60, facing: -1, length: 11 },
  { x: 0.59, y: 0.25, facing: -1, length: 5 },
  { x: 0.19, y: 0.68, facing: 1, length: 7 },
] as const;
const scatter = [-2.2, 1.2, -0.7, 2.4, 0];

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export class Aquarium {
  width = 0;
  height = 0;
  time = 0;
  readonly fish: Fish[] = school.map((fish) => ({ ...fish, depth: fish.y }));
  readonly pellets: Pellet[] = [];
  ripples: Effect[] = [];
  bites: Effect[] = [];

  get floor() {
    return this.height - 2;
  }

  resize(width: number, height: number) {
    if (width === this.width && height === this.height) return;
    for (const point of [...this.fish, ...this.pellets, ...this.ripples, ...this.bites]) {
      point.x *= width / (this.width || 1);
      point.y *= height / (this.height || 1);
    }
    this.width = width;
    this.height = height;
    const maxLength = Math.max(minFishLength, Math.min(Math.floor(width / 3), height * 2 - 3));
    for (const [index, fish] of this.fish.entries()) fish.length = Math.min(school[index].length, maxLength);
  }

  feed(x: number, y: number) {
    if (!this.width) return;
    const splash = { x: clamp(x, 0, this.width - 1), y: clamp(y, 0, this.height - 1), age: 0 };
    this.ripples.push(splash);
    if (this.ripples.length > 8) this.ripples.shift();

    for (const [index, offset] of scatter.entries()) {
      this.pellets.push({
        x: clamp(splash.x + offset, 0, this.width - 1),
        y: clamp(splash.y + (index % 2) * 0.35, 0, this.floor),
        drift: offset * 0.32,
        sink: 0.75 + index * 0.22,
        age: 0,
      });
    }
    this.pellets.splice(0, Math.max(0, this.pellets.length - maxPellets));
  }

  advance(seconds: number) {
    this.time += seconds;
    for (let index = this.pellets.length - 1; index >= 0; index--) {
      const pellet = this.pellets[index];
      pellet.age += seconds;
      pellet.y = Math.min(this.floor, pellet.y + pellet.sink * seconds);
      pellet.x = clamp(pellet.x + pellet.drift * seconds, 0, this.width - 1);
      if (pellet.age >= pelletLifetime) this.pellets.splice(index, 1);
    }

    for (const [index, fish] of this.fish.entries()) {
      const target = this.nearestPellet(fish);
      if (target) this.pursue(fish, target, seconds);
      else this.swim(fish, index, seconds);
    }

    for (const effect of [...this.ripples, ...this.bites]) effect.age += seconds;
    this.ripples = this.ripples.filter(({ age }) => age < 0.85);
    this.bites = this.bites.filter(({ age }) => age < 0.48);
  }

  private nearestPellet(fish: Fish) {
    let nearest: Pellet | undefined;
    let distance = Infinity;
    for (const pellet of this.pellets) {
      const gap = (pellet.x - fish.x) ** 2 + (2 * (pellet.y - fish.y)) ** 2;
      if (gap < distance) {
        nearest = pellet;
        distance = gap;
      }
    }
    return nearest;
  }

  private pursue(fish: Fish, pellet: Pellet, seconds: number) {
    const offset = pellet.x - fish.x;
    if (Math.abs(offset) > 1.4) fish.facing = offset < 0 ? -1 : 1;
    const mouth = fish.x + fish.facing * (fish.length - 1) / 2;
    const dx = pellet.x - mouth;
    const dy = pellet.y - fish.y;
    // A terminal row is roughly twice as tall as a column is wide.
    const distance = Math.hypot(dx, 2 * dy);
    if (distance < 1.5) {
      this.pellets.splice(this.pellets.indexOf(pellet), 1);
      this.bites.push({ x: pellet.x, y: pellet.y, age: 0 });
      return;
    }
    const step = Math.min(1, Math.max(15, this.width * 0.25) * seconds / distance);
    fish.x = clamp(fish.x + dx * step, 0, this.width - 1);
    fish.y += dy * step;
  }

  private swim(fish: Fish, index: number, seconds: number) {
    const inset = Math.ceil(fish.length / 2);
    const right = this.width - inset - 1;
    if (fish.x <= inset) fish.facing = 1;
    if (fish.x >= right) fish.facing = -1;
    const speed = Math.max(3, this.width * 0.08) * (0.85 + index * 0.12);
    fish.x += fish.facing * speed * seconds;
    const sway = Math.sin(this.time * (0.9 + index * 0.13) + index) * this.height * 0.075;
    const halfHeight = fishHalfHeight(fish.length);
    const depth = clamp(this.height * fish.depth + sway, halfHeight, this.floor - halfHeight);
    fish.y += (depth - fish.y) * Math.min(1, seconds * 1.35);
  }
}
