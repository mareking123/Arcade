import { useCallback, useEffect, useRef, useState, type PointerEvent, type MouseEvent } from "react";

type Screen = "menu" | "garage" | "stats" | "playing" | "paused" | "gameover";
type ItemKind = "coin" | "obstacle" | "boost";
type ObstacleStyle = "barrier" | "spikes" | "crates" | "energy";
type RoadItem = {
  id: number;
  lane: number;
  y: number;
  kind: ItemKind;
  color: string;
  style?: ObstacleStyle;
  collected?: boolean;
};
type World = {
  playerX: number;
  items: RoadItem[];
  distance: number;
  runCoins: number;
  elapsed: number;
  spawnTimer: number;
  roadOffset: number;
  nextId: number;
  ended: boolean;
  boostUntil: number;
  steerVisual: number;
};
type Hud = { distance: number; coins: number; speed: number; boosted: boolean };
type RunSummary = { distance: number; coins: number; bonus: number; best: number };
type CarDefinition = {
  id: string;
  name: string;
  color: string;
  glow: string;
  price: number;
  handling: number;
  description: string;
};

const CARS: CarDefinition[] = [
  { id: "starter", name: "STARTER", color: "#22e6b8", glow: "#00ffbd", price: 0, handling: 1.8, description: "Vyvážený vůz pro první jízdy." },
  { id: "phantom", name: "PHANTOM", color: "#b36bff", glow: "#a855f7", price: 150, handling: 1.65, description: "Fialový stroj s klidnějším řízením." },
  { id: "volt", name: "VOLT", color: "#41cfff", glow: "#06b6ff", price: 300, handling: 2.05, description: "Lehký vůz s nejrychlejší reakcí na řízení." },
  { id: "inferno", name: "INFERNO", color: "#ff5b73", glow: "#ff3158", price: 500, handling: 1.9, description: "Výkonný červený speciál." },
];

const PLAYER_Y = 0.75;
const START_SPEED_KMH = 265;
const MAX_SPEED_KMH = 420;
const ACCELERATION_KMH_PER_SECOND = 5.2;
const STORAGE = {
  coins: "neonDriveCoins",
  cars: "neonDriveCars",
  best: "neonDriveBestDistance",
  runs: "neonDriveTotalRuns",
  totalDistance: "neonDriveTotalDistance",
};

function readNumber(key: string, fallback = 0): number {
  try {
    const value = Number(window.localStorage.getItem(key));
    return Number.isFinite(value) && value >= 0 ? value : fallback;
  } catch {
    return fallback;
  }
}

function readOwnedCars(): string[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE.cars) || "[\"starter\"]");
    if (!Array.isArray(value)) return ["starter"];
    return Array.from(new Set(["starter", ...value.filter((id): id is string => typeof id === "string" && CARS.some(car => car.id === id))]));
  } catch {
    return ["starter"];
  }
}

function readSelectedCar(owned: string[]): string {
  try {
    const saved = window.localStorage.getItem("neonDriveSelectedCar");
    return saved && owned.includes(saved) ? saved : "starter";
  } catch {
    return "starter";
  }
}

function makeWorld(): World {
  return {
    playerX: 1,
    items: [],
    distance: 0,
    runCoins: 0,
    elapsed: 0,
    spawnTimer: 0.5,
    roadOffset: Math.random(),
    nextId: 1,
    ended: false,
    boostUntil: 0,
    steerVisual: 0,
  };
}

// Each wave is randomized, but at least one full lane is always left open.
// This keeps every pattern fair and gives the player a clear route through it.
function addWave(world: World) {
  const shuffledLanes = [0, 1, 2].sort(() => Math.random() - 0.5);
  const obstacleCount = world.elapsed > 12 && Math.random() < 0.38 ? 2 : 1;
  const blockedLanes = shuffledLanes.slice(0, obstacleCount);
  const safeLanes = [0, 1, 2].filter(lane => !blockedLanes.includes(lane));
  const obstacleStyles: ObstacleStyle[] = ["barrier", "spikes", "crates", "energy"];
  const obstacleColors = ["#ff477e", "#ff9b48", "#b36bff", "#45dcff"];

  for (const lane of blockedLanes) {
    const style = obstacleStyles[Math.floor(Math.random() * obstacleStyles.length)];
    world.items.push({
      id: world.nextId++,
      lane,
      y: -0.06,
      kind: "obstacle",
      style,
      color: obstacleColors[Math.floor(Math.random() * obstacleColors.length)],
    });
  }

  // Coins are placed only on a lane that is not blocked by this wave.
  const coinLane = safeLanes[Math.floor(Math.random() * safeLanes.length)];
  const coinCount = 3 + Math.floor(Math.random() * 3);
  for (let i = 0; i < coinCount; i++) {
    world.items.push({ id: world.nextId++, lane: coinLane, y: -0.12 - i * 0.078, kind: "coin", color: "#ffd45a" });
  }

  if (safeLanes.length > 1 && Math.random() < 0.2) {
    const extraLane = safeLanes.find(lane => lane !== coinLane);
    if (extraLane !== undefined) {
      world.items.push({ id: world.nextId++, lane: extraLane, y: -0.34, kind: "coin", color: "#ffd45a" });
    }
  }

  if (world.elapsed > 6 && Math.random() < 0.12) {
    const boostLane = safeLanes.find(lane => lane !== coinLane) ?? safeLanes[0];
    world.items.push({ id: world.nextId++, lane: boostLane, y: -0.5, kind: "boost", color: "#31e7ff" });
  }
}

function roadHalfAt(normalizedY: number, width: number): number {
  const t = Math.max(0, Math.min(1, (normalizedY - 0.12) / 0.88));
  return width * (0.145 + 0.29 * t);
}

function roadPoint(lanePosition: number, normalizedY: number, width: number): number {
  return width / 2 + (lanePosition - 1) * (roadHalfAt(normalizedY, width) * 2 / 3);
}

function drawRearCar(ctx: CanvasRenderingContext2D, x: number, y: number, laneWidth: number, color: string, glow: string, steering: number) {
  const carW = laneWidth * 0.70;
  const carH = carW * 1.08;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(steering * 0.055);

  // Ground reflection and underbody neon.
  const floorGlow = ctx.createRadialGradient(0, carH * 0.2, 1, 0, carH * 0.2, carW * 0.85);
  floorGlow.addColorStop(0, `${glow}88`);
  floorGlow.addColorStop(1, `${glow}00`);
  ctx.fillStyle = floorGlow;
  ctx.beginPath();
  ctx.ellipse(0, carH * 0.2, carW * 0.82, carH * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rear tyres, visible outside the bodywork.
  ctx.fillStyle = "#05070c";
  ctx.strokeStyle = "rgba(140,210,255,.35)";
  ctx.lineWidth = Math.max(1.5, carW * 0.018);
  ctx.beginPath();
  ctx.roundRect(-carW * 0.48, -carH * 0.02, carW * 0.17, carH * 0.58, carW * 0.055);
  ctx.roundRect(carW * 0.31, -carH * 0.02, carW * 0.17, carH * 0.58, carW * 0.055);
  ctx.fill();
  ctx.stroke();

  // Wide rear silhouette: the player sees the back of the car, not its roof.
  const body = ctx.createLinearGradient(-carW * 0.4, -carH * 0.4, carW * 0.4, carH * 0.55);
  body.addColorStop(0, "#f4fbff");
  body.addColorStop(0.12, color);
  body.addColorStop(0.55, "#202b42");
  body.addColorStop(1, "#070b15");
  ctx.shadowColor = glow;
  ctx.shadowBlur = 25;
  ctx.fillStyle = body;
  ctx.strokeStyle = glow;
  ctx.lineWidth = Math.max(2, carW * 0.025);
  ctx.beginPath();
  ctx.moveTo(-carW * 0.23, -carH * 0.48);
  ctx.quadraticCurveTo(0, -carH * 0.55, carW * 0.23, -carH * 0.48);
  ctx.lineTo(carW * 0.37, -carH * 0.2);
  ctx.lineTo(carW * 0.48, carH * 0.28);
  ctx.quadraticCurveTo(carW * 0.49, carH * 0.48, carW * 0.34, carH * 0.52);
  ctx.lineTo(-carW * 0.34, carH * 0.52);
  ctx.quadraticCurveTo(-carW * 0.49, carH * 0.48, -carW * 0.48, carH * 0.28);
  ctx.lineTo(-carW * 0.37, -carH * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Rear glass and engine deck.
  ctx.fillStyle = "#061321";
  ctx.strokeStyle = "rgba(167,237,255,.78)";
  ctx.lineWidth = Math.max(1.5, carW * 0.018);
  ctx.beginPath();
  ctx.moveTo(-carW * 0.27, -carH * 0.38);
  ctx.quadraticCurveTo(0, -carH * 0.5, carW * 0.27, -carH * 0.38);
  ctx.lineTo(carW * 0.34, -carH * 0.13);
  ctx.lineTo(-carW * 0.34, -carH * 0.13);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  const glassSheen = ctx.createLinearGradient(0, -carH * 0.48, 0, -carH * 0.14);
  glassSheen.addColorStop(0, "rgba(110,235,255,.4)");
  glassSheen.addColorStop(1, "rgba(40,100,170,.02)");
  ctx.fillStyle = glassSheen;
  ctx.fill();

  ctx.fillStyle = "rgba(5,10,20,.78)";
  ctx.beginPath();
  ctx.roundRect(-carW * 0.36, -carH * 0.08, carW * 0.72, carH * 0.27, carW * 0.05);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.16)";
  ctx.stroke();

  // Wide signature tail-light bar and bright corner lamps.
  ctx.shadowColor = "#ff245d";
  ctx.shadowBlur = 19;
  ctx.fillStyle = "#ff174f";
  ctx.beginPath();
  ctx.roundRect(-carW * 0.39, carH * 0.2, carW * 0.78, carH * 0.075, carH * 0.035);
  ctx.fill();
  ctx.fillStyle = "#fff0f4";
  ctx.fillRect(-carW * 0.37, carH * 0.22, carW * 0.12, carH * 0.025);
  ctx.fillRect(carW * 0.25, carH * 0.22, carW * 0.12, carH * 0.025);
  ctx.shadowBlur = 0;

  // Rear diffuser, exhausts and lower bumper details.
  ctx.fillStyle = "#050912";
  ctx.beginPath();
  ctx.moveTo(-carW * 0.38, carH * 0.31);
  ctx.lineTo(carW * 0.38, carH * 0.31);
  ctx.lineTo(carW * 0.31, carH * 0.49);
  ctx.lineTo(-carW * 0.31, carH * 0.49);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#b9edff";
  ctx.shadowColor = glow;
  ctx.shadowBlur = 10;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * carW * 0.23, carH * 0.43, carW * 0.055, carH * 0.035, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawObstacle(ctx: CanvasRenderingContext2D, x: number, y: number, laneWidth: number, color: string, style: ObstacleStyle = "barrier") {
  const w = laneWidth * 0.78;
  const h = Math.max(9, w * (style === "crates" ? 0.48 : 0.29));
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = color;
  ctx.shadowBlur = 20;

  if (style === "spikes") {
    ctx.fillStyle = "#15101b";
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, w * 0.025);
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h * 0.25, w, h * 0.72, h * 0.12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    for (let i = 0; i < 7; i++) {
      const sx = -w * 0.43 + i * w * 0.143;
      ctx.beginPath();
      ctx.moveTo(sx, h * 0.22);
      ctx.lineTo(sx + w * 0.07, -h * 0.55);
      ctx.lineTo(sx + w * 0.14, h * 0.22);
      ctx.closePath();
      ctx.fill();
    }
  } else if (style === "crates") {
    const boxW = w * 0.29;
    const boxH = h * 0.8;
    for (let i = 0; i < 3; i++) {
      const bx = (i - 1) * w * 0.32;
      const by = i === 1 ? -h * 0.22 : 0;
      ctx.fillStyle = "#121c2d";
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.5, w * 0.02);
      ctx.beginPath();
      ctx.roundRect(bx - boxW / 2, by - boxH / 2, boxW, boxH, boxW * 0.08);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,.55)";
      ctx.beginPath();
      ctx.moveTo(bx - boxW * 0.3, by - boxH * 0.3);
      ctx.lineTo(bx + boxW * 0.3, by + boxH * 0.3);
      ctx.moveTo(bx + boxW * 0.3, by - boxH * 0.3);
      ctx.lineTo(bx - boxW * 0.3, by + boxH * 0.3);
      ctx.stroke();
    }
  } else if (style === "energy") {
    ctx.fillStyle = "rgba(8,18,34,.92)";
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, w * 0.035);
    ctx.beginPath();
    ctx.roundRect(-w * 0.48, -h * 0.48, w * 0.96, h * 0.96, h * 0.15);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(-w * 0.42, -h * 0.08, w * 0.84, h * 0.16);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#f2fdff";
    ctx.lineWidth = Math.max(1, w * 0.012);
    ctx.beginPath();
    ctx.moveTo(-w * 0.36, -h * 0.29);
    ctx.lineTo(w * 0.36, h * 0.29);
    ctx.moveTo(w * 0.36, -h * 0.29);
    ctx.lineTo(-w * 0.36, h * 0.29);
    ctx.stroke();
  } else {
    ctx.fillStyle = "#101a2b";
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, w * 0.03);
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, h * 0.16);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#fff2dc";
    ctx.lineWidth = Math.max(2, w * 0.045);
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * w * 0.17, -h * 0.3);
      ctx.lineTo(i * w * 0.17 - h * 0.28, h * 0.3);
      ctx.stroke();
    }
  }
  ctx.shadowBlur = 0;
  ctx.restore();
}

function drawCoin(ctx: CanvasRenderingContext2D, x: number, y: number, laneWidth: number) {
  const r = Math.max(4, laneWidth * 0.17);
  ctx.save();
  ctx.shadowColor = "#ffc83d";
  ctx.shadowBlur = 22;
  const gradient = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  gradient.addColorStop(0, "#fff7bd");
  gradient.addColorStop(0.42, "#ffd85b");
  gradient.addColorStop(1, "#c87812");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#fff5b2";
  ctx.lineWidth = Math.max(1.5, r * 0.14);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.63, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#9b5b13";
  ctx.font = `bold ${Math.max(8, r * 1.1)}px monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("C", x, y + 0.5);
  ctx.restore();
}

function drawBoost(ctx: CanvasRenderingContext2D, x: number, y: number, laneWidth: number) {
  const r = Math.max(5, laneWidth * 0.18);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.shadowColor = "#23e6ff";
  ctx.shadowBlur = 24;
  ctx.fillStyle = "rgba(14,190,255,0.22)";
  ctx.strokeStyle = "#6df5ff";
  ctx.lineWidth = Math.max(2, r * 0.15);
  ctx.beginPath();
  ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.25);
  ctx.fill();
  ctx.stroke();
  ctx.rotate(-Math.PI / 4);
  ctx.shadowBlur = 10;
  ctx.fillStyle = "#efffff";
  ctx.beginPath();
  ctx.moveTo(r * 0.12, -r * 0.72);
  ctx.lineTo(-r * 0.42, r * 0.02);
  ctx.lineTo(-r * 0.04, r * 0.02);
  ctx.lineTo(-r * 0.18, r * 0.72);
  ctx.lineTo(r * 0.48, -r * 0.12);
  ctx.lineTo(r * 0.1, -r * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawScene(ctx: CanvasRenderingContext2D, width: number, height: number, world: World, selectedCar: CarDefinition) {
  ctx.clearRect(0, 0, width, height);
  const horizon = height * 0.205;
  const speedLevel = Math.min(1, (world.elapsed * ACCELERATION_KMH_PER_SECOND) / (MAX_SPEED_KMH - START_SPEED_KMH));

  // Deep midnight sky with a layered violet/cyan atmospheric glow.
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#030511");
  sky.addColorStop(0.35, "#11102b");
  sky.addColorStop(0.62, "#21113a");
  sky.addColorStop(1, "#030711");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  const atmosphere = ctx.createRadialGradient(width * 0.5, horizon, 0, width * 0.5, horizon, width * 0.7);
  atmosphere.addColorStop(0, "rgba(74,91,255,.34)");
  atmosphere.addColorStop(0.34, "rgba(220,35,190,.15)");
  atmosphere.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = atmosphere;
  ctx.fillRect(0, 0, width, height * 0.7);

  // Stars and distant skyline.
  for (let i = 0; i < 72; i++) {
    const x = ((i * 197.3) % width);
    const y = ((i * 71.7) % Math.max(1, horizon * 0.86));
    const r = i % 9 === 0 ? 1.5 : 0.65;
    ctx.globalAlpha = 0.28 + ((i * 13) % 60) / 100;
    ctx.fillStyle = i % 3 === 0 ? "#ffb8ed" : "#a9eaff";
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 34; i++) {
    const bw = width / 30;
    const bx = i * bw - (i % 2) * bw * 0.35;
    const bh = height * (0.055 + ((i * 19) % 13) * 0.009);
    const by = horizon + height * 0.015 - bh;
    const building = ctx.createLinearGradient(bx, by, bx + bw, horizon);
    building.addColorStop(0, i % 2 ? "#10152c" : "#19112e");
    building.addColorStop(1, "#070b19");
    ctx.fillStyle = building;
    ctx.fillRect(bx, by, bw * 0.94, bh);
    ctx.fillStyle = i % 2 ? "rgba(0,225,255,.5)" : "rgba(255,57,195,.48)";
    ctx.fillRect(bx + bw * 0.12, by + 3, Math.max(1.5, bw * 0.045), bh - 5);
    for (let row = 0; row < 8; row++) for (let col = 0; col < 3; col++) {
      if ((i * 7 + row * 3 + col) % 4 === 0) continue;
      ctx.fillStyle = (i + row + col) % 3 ? "rgba(120,224,255,.5)" : "rgba(255,191,116,.55)";
      ctx.fillRect(bx + bw * (0.3 + col * 0.19), by + 7 + row * Math.max(4, bh / 10), Math.max(1.5, bw * 0.07), Math.max(2, height * 0.004));
    }
  }

  // A glowing sunset disc gives the road a clear vanishing point.
  const discY = horizon + height * 0.025;
  const discR = Math.min(width * 0.105, height * 0.12);
  const discGlow = ctx.createRadialGradient(width / 2, discY, 2, width / 2, discY, discR * 2.8);
  discGlow.addColorStop(0, "rgba(255,91,210,.48)");
  discGlow.addColorStop(1, "rgba(255,40,170,0)");
  ctx.fillStyle = discGlow;
  ctx.beginPath(); ctx.arc(width / 2, discY, discR * 2.8, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(width / 2, discY, discR, Math.PI, 0); ctx.clip();
  const disc = ctx.createLinearGradient(0, discY - discR, 0, discY + discR);
  disc.addColorStop(0, "#ffb0e8"); disc.addColorStop(1, "#fa398f");
  ctx.fillStyle = disc; ctx.fillRect(width / 2 - discR, discY - discR, discR * 2, discR * 2);
  ctx.fillStyle = "rgba(30,13,48,.42)";
  for (let k = 0; k < 5; k++) ctx.fillRect(width / 2 - discR, discY + k * discR * 0.24, discR * 2, Math.max(2, discR * 0.045));
  ctx.restore();

  // Perspective asphalt with a reflective center strip.
  const topY = height * 0.18;
  const bottomY = height * 1.08;
  const topHalf = width * 0.135;
  const bottomHalf = width * 0.49;
  const road = ctx.createLinearGradient(0, topY, 0, bottomY);
  road.addColorStop(0, "#20243a"); road.addColorStop(0.42, "#111a2b"); road.addColorStop(1, "#070b14");
  ctx.beginPath();
  ctx.moveTo(width / 2 - topHalf, topY); ctx.lineTo(width / 2 + topHalf, topY);
  ctx.lineTo(width / 2 + bottomHalf, bottomY); ctx.lineTo(width / 2 - bottomHalf, bottomY);
  ctx.closePath(); ctx.fillStyle = road; ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(width / 2 - topHalf, topY); ctx.lineTo(width / 2 + topHalf, topY);
  ctx.lineTo(width / 2 + bottomHalf, bottomY); ctx.lineTo(width / 2 - bottomHalf, bottomY); ctx.closePath(); ctx.clip();
  const sheen = ctx.createLinearGradient(width / 2 - bottomHalf, 0, width / 2 + bottomHalf, 0);
  sheen.addColorStop(0, "rgba(0,225,255,.09)"); sheen.addColorStop(.5, "rgba(145,160,255,.035)"); sheen.addColorStop(1, "rgba(255,35,190,.09)");
  ctx.fillStyle = sheen; ctx.fillRect(0, topY, width, bottomY - topY);
  // Subtle transverse asphalt reflections moving toward the player.
  for (let i = 0; i < 24; i++) {
    const p = ((i / 24 + world.roadOffset * 1.7) % 1);
    const y = topY + p * (bottomY - topY);
    const half = topHalf + p * (bottomHalf - topHalf);
    ctx.strokeStyle = `rgba(150,190,255,${0.018 + p * 0.045})`;
    ctx.lineWidth = 1 + p * 2;
    ctx.beginPath(); ctx.moveTo(width / 2 - half, y); ctx.lineTo(width / 2 + half, y); ctx.stroke();
  }
  ctx.restore();

  // Neon shoulders and lane dividers.
  ctx.save(); ctx.shadowBlur = 25; ctx.lineWidth = Math.max(2, width * 0.004);
  ctx.shadowColor = "#00eaff"; ctx.strokeStyle = "rgba(0,232,255,.95)";
  ctx.beginPath(); ctx.moveTo(width / 2 - topHalf, topY); ctx.lineTo(width / 2 - bottomHalf, bottomY); ctx.stroke();
  ctx.shadowColor = "#ff35c9"; ctx.strokeStyle = "rgba(255,53,201,.95)";
  ctx.beginPath(); ctx.moveTo(width / 2 + topHalf, topY); ctx.lineTo(width / 2 + bottomHalf, bottomY); ctx.stroke();
  ctx.restore();
  for (let divider = -1; divider <= 1; divider += 2) {
    for (let i = 0; i < 17; i++) {
      const p = ((i / 17 + world.roadOffset * 1.15) % 1);
      const y = topY + p * (bottomY - topY);
      const half = topHalf + p * (bottomHalf - topHalf);
      const x = width / 2 + divider * (half * 2 / 3);
      const dash = 5 + p * height * 0.075;
      ctx.save(); ctx.shadowColor = "#b3baff"; ctx.shadowBlur = 12 + p * 12;
      ctx.strokeStyle = `rgba(191,205,255,${0.28 + p * 0.58})`; ctx.lineWidth = 1.2 + p * 2.2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, Math.min(bottomY, y + dash)); ctx.stroke(); ctx.restore();
    }
  }

  // Tall animated roadside light pylons create stronger depth and speed cues.
  for (let i = 0; i < 12; i++) {
    const p = ((i / 12 + world.roadOffset * 0.9) % 1);
    const y = topY + p * (bottomY - topY);
    const half = topHalf + p * (bottomHalf - topHalf);
    const poleH = 10 + p * 58;
    for (const side of [-1, 1]) {
      const x = width / 2 + side * (half + 10 + p * 34);
      ctx.save(); ctx.shadowBlur = 16 + p * 18;
      ctx.shadowColor = side < 0 ? "#00eaff" : "#ff35c9";
      ctx.strokeStyle = side < 0 ? `rgba(0,230,255,${.22 + p * .7})` : `rgba(255,55,200,${.22 + p * .7})`;
      ctx.lineWidth = 1 + p * 2.5;
      ctx.beginPath(); ctx.moveTo(x, y - poleH * .45); ctx.lineTo(x, y + poleH * .55); ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle; ctx.fillRect(x - 2 - p, y - poleH * .55, 4 + p * 2, 4 + p * 2);
      ctx.restore();
    }
  }

  // Speed streaks remain outside the car and road markings.
  ctx.save(); ctx.globalAlpha = .07 + speedLevel * .2;
  for (let i = 0; i < 26; i++) {
    const x = (i * 83.7) % width;
    const y = (i * height * .093 + world.elapsed * (120 + speedLevel * 260)) % height;
    const len = 12 + (i % 6) * 9;
    ctx.strokeStyle = i % 2 ? "#00eaff" : "#ff4bc8"; ctx.lineWidth = 1 + speedLevel * 1.6;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + len); ctx.stroke();
  }
  ctx.restore();

  // Obstacles, coins and boosts only — no traffic cars are ever drawn.
  const sortedItems = [...world.items].sort((a, b) => a.y - b.y);
  for (const item of sortedItems) {
    if (item.collected) continue;
    const y = topY + item.y * (bottomY - topY);
    const laneWidth = roadHalfAt(item.y, width) * 2 / 3;
    const x = roadPoint(item.lane, item.y, width);
    if (item.kind === "coin") drawCoin(ctx, x, y, laneWidth);
    else if (item.kind === "boost") drawBoost(ctx, x, y, laneWidth);
    else drawObstacle(ctx, x, y, laneWidth, item.color, item.style);
  }

  const playerScreenY = topY + PLAYER_Y * (bottomY - topY);
  const playerLaneWidth = roadHalfAt(PLAYER_Y, width) * 2 / 3;
  const playerX = roadPoint(world.playerX, PLAYER_Y, width);
  drawRearCar(ctx, playerX, playerScreenY, playerLaneWidth, selectedCar.color, selectedCar.glow, world.steerVisual);

  // Long colored reflection behind the car, anchored to its rear lights.
  ctx.save(); ctx.globalAlpha = .25 + speedLevel * .25;
  const reflection = ctx.createLinearGradient(playerX, playerScreenY + 8, playerX, height);
  reflection.addColorStop(0, selectedCar.glow); reflection.addColorStop(.35, "rgba(0,220,255,.12)"); reflection.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = reflection;
  ctx.beginPath(); ctx.moveTo(playerX - playerLaneWidth * .2, playerScreenY + 8);
  ctx.lineTo(playerX + playerLaneWidth * .2, playerScreenY + 8);
  ctx.lineTo(playerX + playerLaneWidth * .48, height); ctx.lineTo(playerX - playerLaneWidth * .48, height);
  ctx.closePath(); ctx.fill(); ctx.restore();

  const vignette = ctx.createRadialGradient(width / 2, height * .48, width * .18, width / 2, height * .48, width * .82);
  vignette.addColorStop(0, "rgba(0,0,0,0)"); vignette.addColorStop(1, "rgba(0,0,9,.55)");
  ctx.fillStyle = vignette; ctx.fillRect(0, 0, width, height);
}

function CarArtwork({ car }: { car: CarDefinition }) {
  return (
    <svg viewBox="0 0 160 220" className="h-28 w-24" style={{ filter: `drop-shadow(0 0 16px ${car.glow})` }} aria-label={`Auto ${car.name}`} role="img">
      <defs>
        <linearGradient id={`body-${car.id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.5" />
          <stop offset="0.25" stopColor={car.color} />
          <stop offset="1" stopColor="#111827" />
        </linearGradient>
      </defs>
      <path d="M52 13 Q80 0 108 13 L124 55 L139 176 Q140 197 119 204 L41 204 Q20 197 21 176 L36 55 Z" fill={`url(#body-${car.id})`} stroke={car.glow} strokeWidth="3" />
      <path d="M50 46 Q80 25 110 46 L121 90 L39 90 Z" fill="#071322" stroke="#b5efff" strokeOpacity=".6" strokeWidth="2" />
      <path d="M40 104 L120 104 L126 157 L34 157 Z" fill="#0a1422" stroke={car.glow} strokeOpacity=".75" strokeWidth="2" />
      <path d="M29 161 L48 161 L45 189 L27 189 Z M112 161 L131 161 L133 189 L115 189 Z" fill="#080b13" />
      <path d="M34 183 L58 183 L57 192 L31 192 Z M102 183 L126 183 L129 192 L103 192 Z" fill="#ff476e" />
      <path d="M42 20 L59 9 L101 9 L118 20" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="3" />
    </svg>
  );
}

export default function NeonDrive() {
  const [screen, setScreen] = useState<Screen>("menu");
  const [totalCoins, setTotalCoins] = useState(() => readNumber(STORAGE.coins));
  const [ownedCars, setOwnedCars] = useState<string[]>(readOwnedCars);
  const [selectedCarId, setSelectedCarId] = useState(() => readSelectedCar(readOwnedCars()));
  const [bestDistance, setBestDistance] = useState(() => readNumber(STORAGE.best));
  const [totalRuns, setTotalRuns] = useState(() => readNumber(STORAGE.runs));
  const [totalDistance, setTotalDistance] = useState(() => readNumber(STORAGE.totalDistance));
  const [hud, setHud] = useState<Hud>({ distance: 0, coins: 0, speed: START_SPEED_KMH, boosted: false });
  const [summary, setSummary] = useState<RunSummary>({ distance: 0, coins: 0, bonus: 0, best: 0 });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<World | null>(null);
  const inputRef = useRef({ left: false, right: false });
  const screenRef = useRef(screen);
  const selectedCar = CARS.find(car => car.id === selectedCarId) || CARS[0];

  useEffect(() => { screenRef.current = screen; }, [screen]);
  useEffect(() => { try { window.localStorage.setItem(STORAGE.coins, String(totalCoins)); } catch { /* Storage can be disabled. */ } }, [totalCoins]);
  useEffect(() => { try { window.localStorage.setItem(STORAGE.cars, JSON.stringify(ownedCars)); } catch { /* Storage can be disabled. */ } }, [ownedCars]);
  useEffect(() => { try { window.localStorage.setItem("neonDriveSelectedCar", selectedCarId); } catch { /* Storage can be disabled. */ } }, [selectedCarId]);
  useEffect(() => { try { window.localStorage.setItem(STORAGE.best, String(bestDistance)); } catch { /* Storage can be disabled. */ } }, [bestDistance]);
  useEffect(() => { try { window.localStorage.setItem(STORAGE.runs, String(totalRuns)); } catch { /* Storage can be disabled. */ } }, [totalRuns]);
  useEffect(() => { try { window.localStorage.setItem(STORAGE.totalDistance, String(totalDistance)); } catch { /* Storage can be disabled. */ } }, [totalDistance]);

  const finishRun = useCallback(() => {
    const world = worldRef.current;
    if (!world || world.ended) return;
    world.ended = true;
    const distance = Math.floor(world.distance);
    const bonus = world.runCoins >= 10 ? 15 : 0;
    const earned = world.runCoins + bonus;
    setSummary({ distance, coins: earned, bonus, best: Math.max(bestDistance, distance) });
    setTotalCoins(current => current + earned);
    setBestDistance(current => Math.max(current, distance));
    setTotalRuns(current => current + 1);
    setTotalDistance(current => current + distance);
    setScreen("gameover");
  }, [bestDistance]);

  const startRun = useCallback(() => {
    worldRef.current = makeWorld();
    inputRef.current = { left: false, right: false };
    setHud({ distance: 0, coins: 0, speed: START_SPEED_KMH, boosted: false });
    setScreen("playing");
  }, []);

  const buyOrSelectCar = (car: CarDefinition) => {
    if (ownedCars.includes(car.id)) {
      setSelectedCarId(car.id);
      return;
    }
    if (totalCoins < car.price) return;
    setTotalCoins(current => current - car.price);
    setOwnedCars(current => [...current, car.id]);
    setSelectedCarId(car.id);
  };

  // Keyboard steering works alongside the on-screen hold buttons.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (["arrowleft", "arrowright", "a", "d", " ", "escape"].includes(key)) event.preventDefault();
      if (screenRef.current === "playing") {
        if (key === "arrowleft" || key === "a") inputRef.current.left = true;
        if (key === "arrowright" || key === "d") inputRef.current.right = true;
      }
      if ((key === " " || key === "escape") && !event.repeat) {
        if (screenRef.current === "playing") {
          inputRef.current = { left: false, right: false };
          setScreen("paused");
        } else if (screenRef.current === "paused") {
          setScreen("playing");
        }
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (key === "arrowleft" || key === "a") inputRef.current.left = false;
      if (key === "arrowright" || key === "d") inputRef.current.right = false;
    };
    const onBlur = () => { inputRef.current = { left: false, right: false }; };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  // The animation loop updates physics and draws the road independently of React renders.
  useEffect(() => {
    if (screen !== "playing") return;
    let animationId = 0;
    let lastFrame = performance.now();
    let hudElapsed = 0;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const frame = (now: number) => {
      const world = worldRef.current;
      if (!world || world.ended) return;
      const dt = Math.min(0.04, Math.max(0, (now - lastFrame) / 1000));
      lastFrame = now;
      world.elapsed += dt;
      const boosted = world.elapsed < world.boostUntil;
      const speedKmh = Math.min(MAX_SPEED_KMH, START_SPEED_KMH + world.elapsed * ACCELERATION_KMH_PER_SECOND);
      const accelerationProgress = (speedKmh - START_SPEED_KMH) / (MAX_SPEED_KMH - START_SPEED_KMH);
      const travelSpeed = 0.32 + accelerationProgress * 0.22 + (boosted ? 0.1 : 0);
      const distanceRate = speedKmh / 3.6 * (boosted ? 1.16 : 1);
      world.distance += distanceRate * dt;
      world.roadOffset = (world.roadOffset + dt * (0.48 + accelerationProgress * 0.72 + (boosted ? 0.18 : 0))) % 1;

      const steering = (inputRef.current.right ? 1 : 0) - (inputRef.current.left ? 1 : 0);
      world.steerVisual += (steering - world.steerVisual) * Math.min(1, dt * 9);
      world.playerX = Math.max(0, Math.min(2, world.playerX + steering * Math.max(2.05, selectedCar.handling * 1.2) * dt));

      world.spawnTimer -= dt;
      if (world.spawnTimer <= 0) {
        addWave(world);
        world.spawnTimer = Math.max(1.0, 1.42 - world.elapsed * 0.003) * (0.94 + Math.random() * 0.12);
      }

      for (const item of world.items) item.y += travelSpeed * dt;
      for (const item of world.items) {
        if (item.collected || Math.abs(item.y - PLAYER_Y) > 0.06) continue;
        const horizontalDistance = Math.abs(world.playerX - item.lane);
        if (horizontalDistance > 0.43) continue;
        if (item.kind === "coin") {
          item.collected = true;
          world.runCoins += 1;
        } else if (item.kind === "boost") {
          item.collected = true;
          world.boostUntil = world.elapsed + 3.5;
        } else {
          finishRun();
          break;
        }
      }
      world.items = world.items.filter(item => item.y < 1.13 && !item.collected);
      if (world.ended) return;

      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.max(1, Math.round(rect.width * dpr));
      const pixelHeight = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawScene(context, rect.width, rect.height, world, selectedCar);

      hudElapsed += dt;
      if (hudElapsed >= 0.1) {
        hudElapsed = 0;
        setHud({ distance: Math.floor(world.distance), coins: world.runCoins, speed: Math.floor(speedKmh + (boosted ? 70 : 0)), boosted: world.elapsed < world.boostUntil });
      }
      animationId = requestAnimationFrame(frame);
    };

    animationId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(animationId);
  }, [screen, selectedCar, finishRun]);

  const bindSteering = (direction: "left" | "right") => ({
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      inputRef.current[direction] = true;
    },
    onPointerUp: (event: PointerEvent<HTMLButtonElement>) => {
      inputRef.current[direction] = false;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    },
    onPointerCancel: () => { inputRef.current[direction] = false; },
    onLostPointerCapture: () => { inputRef.current[direction] = false; },
    onContextMenu: (event: MouseEvent<HTMLButtonElement>) => event.preventDefault(),
  });

  if (screen === "menu") {
    return (
      <div className="relative flex h-full min-h-0 flex-col items-center justify-center overflow-y-auto bg-[#070812] px-5 py-8 text-white">
        <div className="pointer-events-none absolute inset-0 opacity-40" style={{ background: "radial-gradient(ellipse at 50% 35%, rgba(80,35,180,.34), transparent 58%), radial-gradient(ellipse at 15% 80%, rgba(0,190,220,.15), transparent 40%)" }} />
        <div className="relative z-10 w-full max-w-3xl text-center">
          <div className="mb-1 font-mono text-[10px] tracking-[0.55em] text-cyan-300/60">ARCADE.SYS // RACING PROTOCOL 03</div>
          <h1 className="font-display text-5xl font-black tracking-tight sm:text-7xl" style={{ textShadow: "0 0 18px rgba(0,220,255,.55)" }}>
            <span className="text-white">NEON</span><span className="text-cyan-300"> DRIVE</span>
          </h1>
          <div className="mx-auto mt-3 h-1 w-28 bg-gradient-to-r from-cyan-400 via-blue-400 to-fuchsia-500 shadow-[0_0_18px_#00d9ff]" />
          <p className="mt-4 font-mono text-xs uppercase tracking-[0.28em] text-white/45">Midnight highway // Endless run</p>

          <div className="mx-auto mt-7 flex max-w-md items-center justify-center gap-3 rounded-xl border border-amber-300/20 bg-amber-300/5 px-4 py-3 font-mono text-sm text-amber-200">
            <span className="text-xl">◉</span><span>{totalCoins.toLocaleString("cs-CZ")} COINS</span>
            <span className="mx-1 h-5 w-px bg-white/15" />
            <span className="text-white/50">BEST {bestDistance.toLocaleString("cs-CZ")} m</span>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button onClick={startRun} className="rounded-xl border border-cyan-300/50 bg-cyan-300/10 px-5 py-4 font-display text-lg font-bold tracking-widest text-cyan-200 shadow-[0_0_25px_rgba(0,220,255,.12)] transition hover:bg-cyan-300/20 hover:shadow-[0_0_30px_rgba(0,220,255,.25)] active:scale-[.98]">
              ▶ PLAY
            </button>
            <button onClick={() => setScreen("garage")} className="rounded-xl border border-fuchsia-400/30 bg-fuchsia-400/5 px-5 py-4 font-display text-lg font-bold tracking-widest text-fuchsia-200 transition hover:bg-fuchsia-400/15 active:scale-[.98]">
              GARAGE
            </button>
            <button onClick={() => setScreen("stats")} className="rounded-xl border border-white/15 bg-white/5 px-5 py-4 font-display text-lg font-bold tracking-widest text-white/75 transition hover:bg-white/10 active:scale-[.98]">
              STATISTICS
            </button>
          </div>

          <div className="mt-7 grid grid-cols-3 gap-2 text-center font-mono text-[10px] uppercase tracking-wider text-white/40">
            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3"><div className="mb-1 text-cyan-300">3 LANES</div>Free steering</div>
            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3"><div className="mb-1 text-amber-300">COINS</div>Collect & unlock</div>
            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3"><div className="mb-1 text-fuchsia-300">ENDLESS</div>Survive the run</div>
          </div>
        </div>
      </div>
    );
  }

  if (screen === "garage") {
    return (
      <div className="h-full overflow-y-auto bg-[#070812] px-4 py-6 text-white sm:px-8">
        <div className="mx-auto max-w-5xl">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div><p className="font-mono text-[10px] tracking-[0.4em] text-fuchsia-300/65">VEHICLE DATABASE</p><h2 className="font-display text-4xl font-black">GARAGE</h2></div>
            <div className="rounded-lg border border-amber-300/20 bg-amber-300/5 px-4 py-2 font-mono text-sm text-amber-200">◉ {totalCoins.toLocaleString("cs-CZ")} COINS</div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CARS.map(car => {
              const owned = ownedCars.includes(car.id);
              const selected = selectedCarId === car.id;
              return (
                <div key={car.id} className={`flex flex-col items-center rounded-2xl border p-4 text-center transition ${selected ? "border-cyan-300/60 bg-cyan-300/[0.07] shadow-[0_0_22px_rgba(0,220,255,.1)]" : "border-white/10 bg-white/[0.035]"}`}>
                  <div className="mb-2 flex h-32 items-center justify-center"><CarArtwork car={car} /></div>
                  <h3 className="font-display text-xl font-bold tracking-wider" style={{ color: car.color }}>{car.name}</h3>
                  <p className="mt-1 min-h-10 text-xs leading-relaxed text-white/45">{car.description}</p>
                  <div className="my-3 h-px w-full bg-white/10" />
                  <p className="mb-3 font-mono text-[10px] tracking-widest text-white/40">HANDLING {Math.round(Math.min(2, car.handling) / 2 * 100)} / 100</p>
                  <button disabled={selected || (!owned && totalCoins < car.price)} onClick={() => buyOrSelectCar(car)} className={`mt-auto w-full rounded-lg border px-3 py-3 font-mono text-xs font-bold tracking-widest transition disabled:cursor-default ${selected ? "border-cyan-300/30 bg-cyan-300/10 text-cyan-200" : owned ? "border-white/20 bg-white/5 text-white hover:bg-white/10" : totalCoins >= car.price ? "border-amber-300/40 bg-amber-300/10 text-amber-200 hover:bg-amber-300/20" : "border-white/10 bg-white/[0.02] text-white/30"}`}>
                    {selected ? "✓ SELECTED" : owned ? "SELECT CAR" : `◉ ${car.price} COINS`}
                  </button>
                </div>
              );
            })}
          </div>
          <button onClick={() => setScreen("menu")} className="mt-6 rounded-lg border border-white/15 px-5 py-3 font-mono text-xs tracking-widest text-white/65 transition hover:border-white/35 hover:text-white">← BACK</button>
        </div>
      </div>
    );
  }

  if (screen === "stats") {
    return (
      <div className="flex h-full flex-col items-center justify-center bg-[#070812] px-5 py-8 text-white">
        <div className="mb-2 font-mono text-[10px] tracking-[0.45em] text-cyan-300/60">PLAYER RECORD</div>
        <h2 className="font-display text-4xl font-black">STATISTICS</h2>
        <div className="mt-7 grid w-full max-w-lg grid-cols-2 gap-3">
          {[
            ["BEST DISTANCE", `${bestDistance.toLocaleString("cs-CZ")} m`],
            ["TOTAL RUNS", totalRuns.toLocaleString("cs-CZ")],
            ["TOTAL DISTANCE", `${totalDistance.toLocaleString("cs-CZ")} m`],
            ["COINS IN BANK", totalCoins.toLocaleString("cs-CZ")],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-white/10 bg-white/[0.04] p-5 text-center">
              <div className="font-mono text-[10px] tracking-widest text-white/40">{label}</div>
              <div className="mt-2 font-display text-2xl font-bold text-cyan-200">{value}</div>
            </div>
          ))}
        </div>
        <button onClick={() => setScreen("menu")} className="mt-6 rounded-lg border border-white/15 px-5 py-3 font-mono text-xs tracking-widest text-white/65 transition hover:border-white/35 hover:text-white">← BACK</button>
      </div>
    );
  }

  return (
    <div className="relative h-full min-h-0 w-full touch-none overflow-hidden bg-black text-white select-none">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-label="Neon Drive – závodní silnice se třemi pruhy" />

      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 px-3 pt-14 sm:px-6 sm:pt-5">
        <div className="mx-auto flex max-w-3xl items-start justify-center gap-2 sm:gap-3">
          <div className="min-w-0 flex-1 rounded-xl border border-cyan-300/20 bg-[#080d1a]/80 px-2 py-2 text-center backdrop-blur-md sm:px-4">
            <div className="font-mono text-[8px] tracking-widest text-cyan-200/55 sm:text-[10px]">DISTANCE</div>
            <div className="font-display text-lg font-bold tabular-nums text-white sm:text-2xl">{hud.distance}<span className="ml-1 text-[9px] text-white/45">m</span></div>
          </div>
          <div className="min-w-0 flex-1 rounded-xl border border-amber-300/20 bg-[#100e18]/85 px-2 py-2 text-center backdrop-blur-md sm:px-4">
            <div className="font-mono text-[8px] tracking-widest text-amber-200/65 sm:text-[10px]">COINS</div>
            <div className="font-display text-lg font-bold tabular-nums text-amber-200 sm:text-2xl">◉ {hud.coins}</div>
          </div>
          <div className="min-w-0 flex-1 rounded-xl border border-fuchsia-300/20 bg-[#100b1b]/85 px-2 py-2 text-center backdrop-blur-md sm:px-4">
            <div className="font-mono text-[8px] tracking-widest text-fuchsia-200/60 sm:text-[10px]">{hud.boosted ? "⚡ BOOST" : "SPEED"}</div>
            <div className="font-display text-lg font-bold tabular-nums text-fuchsia-100 sm:text-2xl">{hud.speed}<span className="ml-1 text-[9px] text-white/45">km/h</span></div>
          </div>
          <button onClick={() => { inputRef.current = { left: false, right: false }; setScreen("paused"); }} className="pointer-events-auto rounded-xl border border-white/20 bg-black/70 px-3 py-3 font-mono text-[10px] font-bold tracking-widest text-white/80 backdrop-blur-md transition hover:border-cyan-300/50 hover:text-cyan-100">Ⅱ</button>
        </div>
      </div>

      {(screen === "playing" || screen === "paused") && (
        <>
          <div className="pointer-events-none absolute bottom-28 left-0 right-0 text-center font-mono text-[9px] tracking-[0.2em] text-white/40 sm:bottom-32">MISSION: 10 COINS = +15 BONUS // HOLD TO STEER</div>
          <div className="absolute bottom-4 left-0 right-0 z-10 flex items-end justify-center gap-5 px-6 sm:gap-12">
            <button aria-label="Zatáčet doleva" {...bindSteering("left")} className="flex h-20 w-28 items-center justify-center rounded-2xl border border-cyan-300/45 bg-cyan-300/10 text-4xl text-cyan-200 shadow-[0_0_22px_rgba(0,220,255,.13)] transition active:scale-95 active:bg-cyan-300/25 sm:h-24 sm:w-36 sm:text-5xl">←</button>
            <button aria-label="Zatáčet doprava" {...bindSteering("right")} className="flex h-20 w-28 items-center justify-center rounded-2xl border border-fuchsia-300/45 bg-fuchsia-300/10 text-4xl text-fuchsia-200 shadow-[0_0_22px_rgba(245,60,220,.13)] transition active:scale-95 active:bg-fuchsia-300/25 sm:h-24 sm:w-36 sm:text-5xl">→</button>
          </div>
        </>
      )}

      {screen === "paused" && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#050612]/75 px-5 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-cyan-300/30 bg-[#0b1020]/95 p-7 text-center shadow-[0_0_45px_rgba(0,220,255,.12)]">
            <div className="font-mono text-[10px] tracking-[0.4em] text-cyan-200/60">SYSTEM HALTED</div>
            <h2 className="mt-2 font-display text-4xl font-black">PAUSED</h2>
            <button onClick={() => setScreen("playing")} className="mt-6 w-full rounded-lg border border-cyan-300/50 bg-cyan-300/10 py-3 font-display font-bold tracking-widest text-cyan-100 transition hover:bg-cyan-300/20">RESUME</button>
            <button onClick={() => setScreen("menu")} className="mt-3 w-full rounded-lg border border-white/15 bg-white/5 py-3 font-mono text-xs tracking-widest text-white/65 transition hover:text-white">EXIT TO MENU</button>
          </div>
        </div>
      )}

      {screen === "gameover" && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#050612]/80 px-5 backdrop-blur-md">
          <div className="w-full max-w-sm rounded-2xl border border-fuchsia-300/30 bg-[#0b1020]/95 p-6 text-center shadow-[0_0_45px_rgba(240,60,210,.12)]">
            <div className="font-mono text-[10px] tracking-[0.4em] text-fuchsia-200/60">VEHICLE SIGNAL LOST</div>
            <h2 className="mt-2 font-display text-4xl font-black text-white">RUN OVER</h2>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-white/10 bg-white/5 p-3"><div className="font-mono text-[9px] tracking-widest text-white/40">DISTANCE</div><div className="mt-1 font-display text-2xl font-bold text-cyan-200">{summary.distance} m</div></div>
              <div className="rounded-lg border border-amber-300/15 bg-amber-300/5 p-3"><div className="font-mono text-[9px] tracking-widest text-amber-200/55">COINS EARNED</div><div className="mt-1 font-display text-2xl font-bold text-amber-200">◉ {summary.coins}</div></div>
            </div>
            <div className="mt-3 font-mono text-[10px] tracking-widest text-white/45">BEST DISTANCE: {summary.best} m</div>
            {summary.bonus > 0 && <div className="mt-2 font-mono text-[10px] tracking-widest text-emerald-300">MISSION COMPLETE · +{summary.bonus} BONUS COINS</div>}
            <button onClick={startRun} className="mt-5 w-full rounded-lg border border-cyan-300/50 bg-cyan-300/10 py-3 font-display font-bold tracking-widest text-cyan-100 transition hover:bg-cyan-300/20">↻ TRY AGAIN</button>
            <button onClick={() => setScreen("garage")} className="mt-3 w-full rounded-lg border border-fuchsia-300/30 bg-fuchsia-300/5 py-3 font-mono text-xs tracking-widest text-fuchsia-100 transition hover:bg-fuchsia-300/10">VISIT GARAGE</button>
            <button onClick={() => setScreen("menu")} className="mt-3 w-full rounded-lg border border-white/15 bg-white/5 py-3 font-mono text-xs tracking-widest text-white/60 transition hover:text-white">MAIN MENU</button>
          </div>
        </div>
      )}
    </div>
  );
}
