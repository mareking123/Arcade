import { useCallback, useEffect, useRef, useState, type PointerEvent, type MouseEvent } from "react";

type Screen = "menu" | "garage" | "stats" | "playing" | "paused" | "gameover";
type ItemKind = "coin" | "car" | "barrier" | "boost";
type RoadItem = {
  id: number;
  lane: number;
  y: number;
  kind: ItemKind;
  color: string;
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

const PLAYER_Y = 0.78;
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
    spawnTimer: 0.45,
    roadOffset: 0,
    nextId: 1,
    ended: false,
    boostUntil: 0,
  };
}

function addWave(world: World) {
  const lanes = [0, 1, 2].sort(() => Math.random() - 0.5);
  const obstacleCount = world.elapsed > 14 && Math.random() < 0.34 ? 2 : 1;
  const blocked = new Set(lanes.slice(0, obstacleCount));
  const safeLanes = [0, 1, 2].filter(lane => !blocked.has(lane));

  for (const lane of blocked) {
    world.items.push({
      id: world.nextId++,
      lane,
      y: -0.08,
      kind: Math.random() < 0.68 ? "car" : "barrier",
      color: ["#ff476f", "#ffb84d", "#a879ff", "#58d8ff"][Math.floor(Math.random() * 4)],
    });
  }

  // Mince se objevují pouze v pruzích, které tato vlna nezablokovala.
  const coinLane = safeLanes[Math.floor(Math.random() * safeLanes.length)];
  const coinCount = Math.random() < 0.4 ? 4 : 3;
  for (let i = 0; i < coinCount; i++) {
    world.items.push({ id: world.nextId++, lane: coinLane, y: -0.11 - i * 0.075, kind: "coin", color: "#ffd45a" });
  }

  if (safeLanes.length > 1 && Math.random() < 0.22) {
    const secondLane = safeLanes.find(lane => lane !== coinLane);
    if (secondLane !== undefined) {
      world.items.push({ id: world.nextId++, lane: secondLane, y: -0.3, kind: "coin", color: "#ffd45a" });
    }
  }

  if (world.elapsed > 5 && Math.random() < 0.13) {
    const boostLane = safeLanes.find(lane => lane !== coinLane) ?? safeLanes[0];
    world.items.push({ id: world.nextId++, lane: boostLane, y: -0.42, kind: "boost", color: "#31e7ff" });
  }
}

function roadHalfAt(normalizedY: number, width: number): number {
  const t = Math.max(0, Math.min(1, (normalizedY - 0.12) / 0.88));
  return width * (0.145 + 0.29 * t);
}

function roadPoint(lanePosition: number, normalizedY: number, width: number): number {
  return width / 2 + (lanePosition - 1) * (roadHalfAt(normalizedY, width) * 2 / 3);
}

function drawCar(ctx: CanvasRenderingContext2D, x: number, y: number, laneWidth: number, color: string, glow: string, player = false) {
  const carW = laneWidth * (player ? 0.42 : 0.48);
  const carH = carW * 1.42;
  ctx.save();
  ctx.translate(x, y);

  // Soft ground shadow and neon aura.
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = "#000000";
  ctx.beginPath();
  ctx.ellipse(0, carH * 0.1, carW * 0.66, carH * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.shadowColor = glow;
  ctx.shadowBlur = player ? 24 : 14;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-carW * 0.33, -carH * 0.5);
  ctx.quadraticCurveTo(-carW * 0.39, -carH * 0.4, -carW * 0.43, -carH * 0.16);
  ctx.lineTo(-carW * 0.47, carH * 0.34);
  ctx.quadraticCurveTo(-carW * 0.46, carH * 0.49, -carW * 0.29, carH * 0.5);
  ctx.lineTo(carW * 0.29, carH * 0.5);
  ctx.quadraticCurveTo(carW * 0.46, carH * 0.49, carW * 0.47, carH * 0.34);
  ctx.lineTo(carW * 0.43, -carH * 0.16);
  ctx.quadraticCurveTo(carW * 0.39, -carH * 0.4, carW * 0.33, -carH * 0.5);
  ctx.closePath();
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.fillStyle = "#07101c";
  ctx.beginPath();
  ctx.moveTo(-carW * 0.25, -carH * 0.23);
  ctx.quadraticCurveTo(-carW * 0.2, -carH * 0.38, 0, -carH * 0.4);
  ctx.quadraticCurveTo(carW * 0.2, -carH * 0.38, carW * 0.25, -carH * 0.23);
  ctx.lineTo(carW * 0.2, carH * 0.04);
  ctx.lineTo(-carW * 0.2, carH * 0.04);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(135,226,255,0.34)";
  ctx.fillRect(-carW * 0.18, -carH * 0.2, carW * 0.36, carH * 0.06);

  ctx.fillStyle = "#101522";
  ctx.fillRect(-carW * 0.5, -carH * 0.2, carW * 0.09, carH * 0.34);
  ctx.fillRect(carW * 0.41, -carH * 0.2, carW * 0.09, carH * 0.34);
  ctx.fillRect(-carW * 0.5, carH * 0.27, carW * 0.09, carH * 0.25);
  ctx.fillRect(carW * 0.41, carH * 0.27, carW * 0.09, carH * 0.25);

  if (player) {
    ctx.shadowColor = glow;
    ctx.shadowBlur = 16;
    ctx.fillStyle = "#eaffff";
    ctx.fillRect(-carW * 0.31, -carH * 0.42, carW * 0.2, carH * 0.045);
    ctx.fillRect(carW * 0.11, -carH * 0.42, carW * 0.2, carH * 0.045);
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#ff406b";
    ctx.fillRect(-carW * 0.32, carH * 0.39, carW * 0.2, carH * 0.05);
    ctx.fillRect(carW * 0.12, carH * 0.39, carW * 0.2, carH * 0.05);
  } else {
    ctx.fillStyle = "#fff0c7";
    ctx.fillRect(-carW * 0.31, carH * 0.38, carW * 0.2, carH * 0.05);
    ctx.fillRect(carW * 0.11, carH * 0.38, carW * 0.2, carH * 0.05);
  }
  ctx.restore();
}

function drawBarrier(ctx: CanvasRenderingContext2D, x: number, y: number, laneWidth: number, color: string) {
  const w = laneWidth * 0.76;
  const h = Math.max(8, w * 0.31);
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#151a2a";
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, w * 0.035);
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, h * 0.18);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#fff2dc";
  ctx.lineWidth = Math.max(2, w * 0.055);
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(i * w * 0.17, -h * 0.31);
    ctx.lineTo(i * w * 0.17 - h * 0.28, h * 0.31);
    ctx.stroke();
  }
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
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#080a19");
  bg.addColorStop(0.52, "#10102a");
  bg.addColorStop(1, "#03040b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Distant skyline.
  const horizon = height * 0.16;
  for (let i = 0; i < 22; i++) {
    const bw = width / 22;
    const bh = height * (0.055 + ((i * 37) % 9) * 0.012);
    const bx = i * bw - 1;
    ctx.fillStyle = i % 2 ? "#11152b" : "#17142f";
    ctx.fillRect(bx, horizon - bh, bw - 2, bh);
    ctx.fillStyle = i % 3 ? "rgba(0,224,255,0.24)" : "rgba(255,45,190,0.23)";
    for (let wy = horizon - bh + 8; wy < horizon - 4; wy += 13) {
      if ((Math.floor(wy) + i) % 3 !== 0) ctx.fillRect(bx + bw * 0.28, wy, 3, 5);
    }
  }

  const horizonGlow = ctx.createRadialGradient(width / 2, horizon, 4, width / 2, horizon, width * 0.55);
  horizonGlow.addColorStop(0, "rgba(95,48,210,0.3)");
  horizonGlow.addColorStop(1, "rgba(95,48,210,0)");
  ctx.fillStyle = horizonGlow;
  ctx.fillRect(0, 0, width, height * 0.48);

  const topY = height * 0.12;
  const bottomY = height * 1.03;
  const topHalf = width * 0.145;
  const bottomHalf = width * 0.435;
  const road = ctx.createLinearGradient(0, topY, 0, bottomY);
  road.addColorStop(0, "#151a2a");
  road.addColorStop(0.58, "#101522");
  road.addColorStop(1, "#080d17");
  ctx.beginPath();
  ctx.moveTo(width / 2 - topHalf, topY);
  ctx.lineTo(width / 2 + topHalf, topY);
  ctx.lineTo(width / 2 + bottomHalf, bottomY);
  ctx.lineTo(width / 2 - bottomHalf, bottomY);
  ctx.closePath();
  ctx.fillStyle = road;
  ctx.fill();

  // Neon road shoulders.
  ctx.save();
  ctx.shadowBlur = 19;
  ctx.shadowColor = "#00dfff";
  ctx.strokeStyle = "rgba(0,220,255,0.85)";
  ctx.lineWidth = Math.max(2, width * 0.003);
  ctx.beginPath();
  ctx.moveTo(width / 2 - topHalf, topY);
  ctx.lineTo(width / 2 - bottomHalf, bottomY);
  ctx.moveTo(width / 2 + topHalf, topY);
  ctx.lineTo(width / 2 + bottomHalf, bottomY);
  ctx.stroke();
  ctx.restore();

  // Three-lane road markings; their dash spacing animates towards the player.
  for (let divider = -1; divider <= 1; divider += 2) {
    for (let i = 0; i < 13; i++) {
      const p = ((i / 13 + world.roadOffset) % 1);
      const y = topY + p * (bottomY - topY);
      const half = topHalf + p * (bottomHalf - topHalf);
      const x = width / 2 + divider * (half * 2 / 3);
      const dash = 3 + p * height * 0.055;
      ctx.save();
      ctx.shadowColor = "#9b7bff";
      ctx.shadowBlur = 8;
      ctx.strokeStyle = `rgba(174,151,255,${0.25 + p * 0.5})`;
      ctx.lineWidth = 1 + p * 2.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, Math.min(bottomY, y + dash));
      ctx.stroke();
      ctx.restore();
    }
  }

  // Roadside light streaks.
  for (let i = 0; i < 8; i++) {
    const p = ((i / 8 + world.roadOffset * 0.7) % 1);
    const y = topY + p * (bottomY - topY);
    const half = topHalf + p * (bottomHalf - topHalf);
    const len = 5 + p * 23;
    ctx.strokeStyle = i % 2 ? "rgba(255,49,188,0.34)" : "rgba(0,217,255,0.34)";
    ctx.lineWidth = 1 + p * 2;
    ctx.beginPath();
    ctx.moveTo(width / 2 - half - 8 - p * 18, y);
    ctx.lineTo(width / 2 - half - 8 - p * 18, y + len);
    ctx.moveTo(width / 2 + half + 8 + p * 18, y);
    ctx.lineTo(width / 2 + half + 8 + p * 18, y + len);
    ctx.stroke();
  }

  const sortedItems = [...world.items].sort((a, b) => a.y - b.y);
  for (const item of sortedItems) {
    if (item.collected) continue;
    const y = topY + item.y * (bottomY - topY);
    const laneWidth = roadHalfAt(item.y, width) * 2 / 3;
    const x = roadPoint(item.lane, item.y, width);
    if (item.kind === "coin") drawCoin(ctx, x, y, laneWidth);
    else if (item.kind === "boost") drawBoost(ctx, x, y, laneWidth);
    else if (item.kind === "barrier") drawBarrier(ctx, x, y, laneWidth, item.color);
    else drawCar(ctx, x, y, laneWidth, item.color, item.color, false);
  }

  const playerScreenY = topY + PLAYER_Y * (bottomY - topY);
  const playerLaneWidth = roadHalfAt(PLAYER_Y, width) * 2 / 3;
  const playerX = roadPoint(world.playerX, PLAYER_Y, width);
  drawCar(ctx, playerX, playerScreenY, playerLaneWidth, selectedCar.color, selectedCar.glow, true);

  // Light streaks behind the player's car intensify with speed.
  ctx.save();
  ctx.globalAlpha = Math.min(0.5, 0.12 + world.elapsed * 0.006);
  ctx.strokeStyle = selectedCar.glow;
  ctx.lineWidth = 2;
  for (let i = -1; i <= 1; i++) {
    const x = playerX + i * playerLaneWidth * 0.32;
    ctx.beginPath();
    ctx.moveTo(x, playerScreenY + height * 0.09);
    ctx.lineTo(x, playerScreenY + height * (0.12 + (world.elapsed % 0.4) * 0.12));
    ctx.stroke();
  }
  ctx.restore();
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
  const [hud, setHud] = useState<Hud>({ distance: 0, coins: 0, speed: 160, boosted: false });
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
    setHud({ distance: 0, coins: 0, speed: 160, boosted: false });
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
      const intensity = Math.min(1, world.elapsed / 95);
      const boosted = world.elapsed < world.boostUntil;
      const travelSpeed = 0.24 + intensity * 0.12 + (boosted ? 0.09 : 0);
      const distanceRate = (34 + intensity * 25) * (boosted ? 1.3 : 1);
      world.distance += distanceRate * dt;
      world.roadOffset = (world.roadOffset + dt * (0.38 + intensity * 0.35)) % 1;

      const steering = (inputRef.current.right ? 1 : 0) - (inputRef.current.left ? 1 : 0);
      world.playerX = Math.max(0, Math.min(2, world.playerX + steering * selectedCar.handling * dt));

      world.spawnTimer -= dt;
      if (world.spawnTimer <= 0) {
        addWave(world);
        world.spawnTimer = Math.max(0.72, 1.25 - world.elapsed * 0.0038) * (0.9 + Math.random() * 0.18);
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
        setHud({ distance: Math.floor(world.distance), coins: world.runCoins, speed: Math.floor(160 + intensity * 150 + (boosted ? 55 : 0)), boosted: world.elapsed < world.boostUntil });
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
