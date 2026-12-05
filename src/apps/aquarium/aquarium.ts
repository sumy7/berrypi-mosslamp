import { fishSprites, type Facing, type FishSprite } from "./fish.ts";

type Point = { x: number; y: number };
type Effect = Point & { age: number };
type FoodDrop = Effect & { companyDelay: number; firstApproachAt?: number };
type Pellet = Point & { origin: FoodDrop; age: number; drift: number; sink: number };
type Approach = { pellet: Pellet; facing: Facing };
type Fish = Point & {
  facing: Facing;
  depth: number;
  species: keyof typeof fishSprites;
  sprite: FishSprite;
  cruiseSpeed: number;
  chaseSpeed: number;
  foodRange: number;
  reactionTime: number;
  turnAt: number;
  chewUntil: number;
  target?: Approach;
};

const pelletLifetime = 9;
const maxPellets = 40;
const school = [
  { x: 0.28, y: 0.43, facing: 1, species: "goldfish", cruiseSpeed: 0.075, chaseSpeed: 0.29, foodRange: 0.34 },
  { x: 0.76, y: 0.60, facing: -1, species: "clownfish", cruiseSpeed: 0.100, chaseSpeed: 0.34, foodRange: 0.30 },
  { x: 0.59, y: 0.25, facing: -1, species: "angelfish", cruiseSpeed: 0.065, chaseSpeed: 0.24, foodRange: 0.25 },
  { x: 0.19, y: 0.68, facing: 1, species: "guppy", cruiseSpeed: 0.125, chaseSpeed: 0.38, foodRange: 0.21 },
] as const;
const scatter = [-2.2, 1.2, -0.7, 2.4, 0];

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function distanceSquared(a: Point, b: Point) {
  // A terminal row is roughly twice as tall as a column is wide.
  return (a.x - b.x) ** 2 + (2 * (a.y - b.y)) ** 2;
}

function edgeMargin(fish: Fish) {
  return (fish.sprite.width + 1) / 2;
}

function mouthX(fish: Fish, facing: Facing) {
  return fish.x + facing * (fish.sprite.width - 1) / 2;
}

export class Aquarium {
  width = 0;
  height = 0;
  time = 0;
  readonly fish: Fish[];
  readonly pellets: Pellet[] = [];
  ripples: Effect[] = [];
  bites: Effect[] = [];

  constructor(private readonly random = Math.random) {
    const vary = (value: number) => value * (0.85 + random() * 0.30);
    this.fish = school.map((fish) => ({
      ...fish,
      depth: fish.y,
      sprite: fishSprites[fish.species][0],
      cruiseSpeed: vary(fish.cruiseSpeed),
      chaseSpeed: vary(fish.chaseSpeed),
      foodRange: vary(fish.foodRange),
      reactionTime: 0.15 + random() * 0.55,
      turnAt: this.nextTurn(),
      chewUntil: 0,
    }));
  }

  get floor() {
    return this.height - 2;
  }

  resize(width: number, height: number) {
    if (width === this.width && height === this.height) return;
    const points = new Set<Point>([...this.fish, ...this.ripples, ...this.bites]);
    const targets = this.fish.flatMap(({ target }) => target ? [target.pellet] : []);
    for (const pellet of [...this.pellets, ...targets]) {
      points.add(pellet);
      points.add(pellet.origin);
    }
    for (const point of points) {
      point.x *= width / (this.width || 1);
      point.y *= height / (this.height || 1);
    }
    this.width = width;
    this.height = height;
    const maxWidth = Math.floor(width / 3);
    const maxRows = this.floor + 1;
    for (const fish of this.fish) {
      const sprites = fishSprites[fish.species];
      fish.sprite = sprites.find((sprite) => sprite.width <= maxWidth && sprite.right[0].length <= maxRows)
        ?? sprites[sprites.length - 1];
      const margin = edgeMargin(fish);
      fish.x = clamp(fish.x, -margin, width - 1 + margin);
    }
  }

  feed(x: number, y: number) {
    if (!this.width) return;
    const splash: FoodDrop = {
      x: clamp(x, 0, this.width - 1),
      y: clamp(y, 0, this.height - 1),
      age: 0,
      companyDelay: this.random() < 0.4 ? 0.9 + this.random() * 0.7 : Infinity,
    };
    this.ripples.push(splash);
    if (this.ripples.length > 8) this.ripples.shift();

    for (const [index, offset] of scatter.entries()) {
      this.pellets.push({
        x: clamp(splash.x + offset, 0, this.width - 1),
        y: clamp(splash.y + (index % 2) * 0.35, 0, this.floor),
        origin: splash,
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

    this.assignFood();
    for (const [index, fish] of this.fish.entries()) {
      if (!fish.target) this.swim(fish, index, seconds);
      else if (this.time >= fish.chewUntil) this.pursue(fish, fish.target, seconds);
    }

    for (const effect of [...this.ripples, ...this.bites]) effect.age += seconds;
    this.ripples = this.ripples.filter(({ age }) => age < 0.85);
    this.bites = this.bites.filter(({ age }) => age < 0.48);
  }

  private assignFood() {
    for (const fish of this.fish) {
      if (fish.target && this.time >= fish.chewUntil && !this.pellets.includes(fish.target.pellet)) {
        fish.target = undefined;
      }
    }

    const requests = this.fish.flatMap((fish) => {
      if (fish.target) return [];
      const request = this.nearestPellet(fish);
      return request ? [request] : [];
    }).sort((a, b) => a.gap - b.gap);

    for (const { fish, approach } of requests) {
      if (this.canApproach(fish, approach)) {
        fish.target = approach;
        approach.pellet.origin.firstApproachAt ??= this.time;
      }
    }
  }

  private canApproach(fish: Fish, { pellet, facing }: Approach) {
    const spacingSquared = clamp(this.width * 0.15, 10, 16) ** 2;
    let leader: Fish | undefined;
    for (const other of this.fish) {
      if (!other.target) continue;
      const reserved = other.target.pellet;
      if (distanceSquared(pellet.origin, reserved.origin) < spacingSquared || distanceSquared(pellet, reserved) < spacingSquared) {
        if (leader) return false;
        leader = other;
      }
    }
    if (!leader?.target) return true;

    const reserved = leader.target.pellet;
    const { origin } = reserved;
    if (origin !== pellet.origin || facing === leader.target.facing
      || this.time < (origin.firstApproachAt ?? this.time) + origin.companyDelay) return false;

    // The two fish face inward, with a gap between their mouths even at their destinations.
    const visitorLimit = Math.max(facing * mouthX(fish, facing), facing * pellet.x);
    const leaderLimit = Math.min(facing * mouthX(leader, leader.target.facing), facing * reserved.x);
    return leaderLimit - visitorLimit >= 4;
  }

  private nearestPellet(fish: Fish) {
    let nearest: Approach | undefined;
    let bestGap = (Math.max(32, this.width) * fish.foodRange) ** 2;
    for (const pellet of this.pellets) {
      const gap = distanceSquared(pellet, fish);
      if (pellet.age < fish.reactionTime || gap >= bestGap) continue;
      const offset = pellet.x - fish.x;
      const facing = Math.abs(offset) < 1.4 ? fish.facing : offset < 0 ? -1 : 1;
      const approach = { pellet, facing };
      if (this.canApproach(fish, approach)) {
        nearest = approach;
        bestGap = gap;
      }
    }
    return nearest && { fish, approach: nearest, gap: bestGap };
  }

  private pursue(fish: Fish, { pellet, facing }: Approach, seconds: number) {
    fish.facing = facing;
    const dx = pellet.x - mouthX(fish, facing);
    const dy = pellet.y - fish.y;
    const distance = Math.hypot(dx, 2 * dy);
    if (distance < 1.5) {
      this.pellets.splice(this.pellets.indexOf(pellet), 1);
      this.bites.push({ x: pellet.x, y: pellet.y, age: 0 });
      // Keep the spot reserved briefly while the fish eats.
      fish.chewUntil = this.time + 0.24;
      return;
    }
    const speed = Math.max(44, this.width) * fish.chaseSpeed;
    const step = Math.min(1, speed * seconds / distance);
    const margin = edgeMargin(fish);
    fish.x = clamp(fish.x + dx * step, -margin, this.width - 1 + margin);
    fish.y += dy * step;
  }

  private nextTurn() {
    return this.time + 4 + this.random() * 12;
  }

  private swim(fish: Fish, index: number, seconds: number) {
    const margin = edgeMargin(fish);
    const lastColumn = this.width - 1;
    if (fish.x <= -margin || fish.x >= lastColumn + margin) {
      fish.facing = fish.x <= -margin ? 1 : -1;
      fish.turnAt = this.nextTurn();
    } else if (this.time >= fish.turnAt && fish.x >= 0 && fish.x <= lastColumn) {
      fish.facing = fish.facing === 1 ? -1 : 1;
      fish.turnAt = this.nextTurn();
    }
    const speed = Math.max(36, this.width) * fish.cruiseSpeed;
    fish.x = clamp(fish.x + fish.facing * speed * seconds, -margin, lastColumn + margin);
    const sway = Math.sin(this.time * (0.9 + index * 0.13) + index) * this.height * 0.075;
    const { halfHeight } = fish.sprite;
    const depth = clamp(this.height * fish.depth + sway, halfHeight, this.floor - halfHeight);
    fish.y += (depth - fish.y) * Math.min(1, seconds * 1.35);
  }
}
