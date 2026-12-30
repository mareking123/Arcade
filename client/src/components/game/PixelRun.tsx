import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const COLORS = [
  { name: "červená", hex: "#ef4444" },
  { name: "modrá", hex: "#3b82f6" },
  { name: "zelená", hex: "#22c55e" },
  { name: "žlutá", hex: "#eab308" },
  { name: "fialová", hex: "#a855f7" },
  { name: "oranžová", hex: "#f97316" },
  { name: "růžová", hex: "#ec4899" },
  { name: "tyrkysová", hex: "#14b8a6" },
];

const DIFFICULTIES = {
  easy: { size: 20, baseTime: 7, timeReduction: 0.3 },
  medium: { size: 30, baseTime: 7, timeReduction: 0.3 },
  hard: { size: 40, baseTime: 7, timeReduction: 0.3 },
};

type Difficulty = keyof typeof DIFFICULTIES;
type Cell = { x: number; y: number; color: string; isTarget: boolean };
type TargetColor = (typeof COLORS)[number];

function readBestTimes(): Record<string, number> {
  try {
    const stored = JSON.parse(window.localStorage.getItem("pixelRunBestTimes") || "{}");
    return stored && typeof stored === "object" ? stored : {};
  } catch {
    return {};
  }
}

export default function PixelRun() {
  const [screen, setScreen] = useState<"menu" | "game" | "gameover">("menu");
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [grid, setGrid] = useState<Cell[]>([]);
  const [playerPos, setPlayerPos] = useState({ x: 0, y: 0 });
  const [targetColor, setTargetColor] = useState<TargetColor | null>(null);
  const [round, setRound] = useState(1);
  const [timeLeft, setTimeLeft] = useState(0);
  const [bestTimes, setBestTimes] = useState<Record<string, number>>(readBestTimes);

  useEffect(() => {
    try { window.localStorage.setItem("pixelRunBestTimes", JSON.stringify(bestTimes)); } catch { /* Storage can be disabled. */ }
  }, [bestTimes]);

  useEffect(() => {
    if (screen !== "game") return;
    const timer = window.setInterval(() => {
      setTimeLeft(previous => Math.max(0, Number((previous - 0.1).toFixed(1))));
    }, 100);
    return () => window.clearInterval(timer);
  }, [screen, round]);

  useEffect(() => {
    if (screen !== "game" || timeLeft > 0) return;
    setScreen("gameover");
    setBestTimes(previous => ({ ...previous, [difficulty]: Math.max(previous[difficulty] || 0, round - 1) }));
  }, [screen, timeLeft, difficulty, round]);

  const initRound = (diff: Difficulty, currentRound: number) => {
    const config = DIFFICULTIES[diff];
    const size = config.size;
    const time = Math.max(3, config.baseTime - (currentRound - 1) * config.timeReduction);
    const target = COLORS[Math.floor(Math.random() * COLORS.length)];
    const totalCells = size * size;
    const coloredPixelCount = Math.max(1, Math.floor(size * 0.8));
    const positions = Array.from({ length: totalCells }, (_, index) => index);

    for (let i = positions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [positions[i], positions[j]] = [positions[j], positions[i]];
    }

    const coloredPositions = new Set(positions.slice(0, coloredPixelCount));
    const newGrid: Cell[] = [];
    let targetPlaced = false;

    for (let index = 0; index < totalCells; index++) {
      const x = index % size;
      const y = Math.floor(index / size);
      let color = "#1f2937";
      let isTarget = false;

      if (coloredPositions.has(index)) {
        if (!targetPlaced || Math.random() < 0.3) {
          color = target.hex;
          isTarget = true;
          targetPlaced = true;
        } else {
          const otherColors = COLORS.filter(item => item.hex !== target.hex);
          color = otherColors[Math.floor(Math.random() * otherColors.length)].hex;
        }
      }
      newGrid.push({ x, y, color, isTarget });
    }

    // This fallback is defensive: every round always contains at least one target cell.
    if (!targetPlaced && newGrid.length > 0) {
      const index = Math.floor(Math.random() * newGrid.length);
      newGrid[index] = { ...newGrid[index], color: target.hex, isTarget: true };
    }

    setTargetColor(target);
    setGrid(newGrid);
    setPlayerPos({ x: Math.floor(size / 2), y: Math.floor(size / 2) });
    setTimeLeft(time);
  };

  const startGame = (diff: Difficulty) => {
    setDifficulty(diff);
    setRound(1);
    initRound(diff, 1);
    setScreen("game");
  };

  const movePlayer = (dx: number, dy: number) => {
    if (screen !== "game") return;
    const size = DIFFICULTIES[difficulty].size;
    const newX = Math.max(0, Math.min(size - 1, playerPos.x + dx));
    const newY = Math.max(0, Math.min(size - 1, playerPos.y + dy));
    const cell = grid[newY * size + newX];

    if (cell && cell.color === targetColor?.hex) {
      const nextRound = round + 1;
      setRound(nextRound);
      initRound(difficulty, nextRound);
      return;
    }
    setPlayerPos({ x: newX, y: newY });
  };

  if (screen === "menu") {
    return (
      <div className="flex h-full flex-col items-center justify-center overflow-y-auto bg-gray-950 p-4 font-sans">
        <h1 className="mb-2 text-center font-display text-5xl font-bold tracking-tight text-transparent bg-gradient-to-r from-pink-500 via-purple-500 to-indigo-500 bg-clip-text">PIXEL RUN</h1>
        <p className="mb-8 font-mono text-lg text-gray-400">Find the neon pixel!</p>
        <div className="w-full max-w-sm space-y-3">
          {Object.entries(DIFFICULTIES).map(([key, config]) => (
            <button key={key} onClick={() => startGame(key as Difficulty)} className={cn(
              "w-full rounded-xl border border-white/10 py-4 text-xl font-bold shadow-lg transition-all hover:border-white/20 active:scale-95",
              key === "easy" ? "bg-emerald-600" : key === "medium" ? "bg-orange-600" : "bg-rose-600",
            )}>
              {key === "easy" ? "🌱 Easy" : key === "medium" ? "🔥 Medium" : "💀 Hard"} ({config.size}×{config.size})
            </button>
          ))}
        </div>
        <div className="mt-8 grid w-full max-w-sm grid-cols-3 gap-3">
          {(["easy", "medium", "hard"] as const).map(level => (
            <div key={level} className="rounded-lg border border-white/5 bg-white/5 p-2 text-center">
              <p className="text-[10px] uppercase tracking-widest text-gray-500">{level}</p>
              <p className="font-mono font-bold text-white">{bestTimes[level] || 0}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (screen === "gameover") {
    return (
      <div className="flex h-full flex-col items-center justify-center bg-gray-950 p-4">
        <h2 className="mb-2 font-display text-4xl font-bold text-white">TIME&apos;S UP!</h2>
        <div className="mb-6 w-full max-w-sm rounded-2xl border border-white/10 bg-white/5 p-6 text-center">
          <p className="mb-1 text-sm uppercase tracking-widest text-gray-400">Score</p>
          <p className="mb-4 font-mono text-5xl font-bold text-primary">{round - 1}</p>
          <div className="flex justify-between border-t border-white/10 pt-4 text-xs text-gray-500">
            <span>Difficulty: {difficulty}</span><span>Best: {bestTimes[difficulty] || Math.max(0, round - 1)}</span>
          </div>
        </div>
        <div className="w-full max-w-sm space-y-3">
          <button onClick={() => startGame(difficulty)} className="w-full rounded-xl bg-primary py-4 text-xl font-bold text-primary-foreground shadow-lg shadow-primary/20 transition-transform active:scale-95">Play Again</button>
          <button onClick={() => setScreen("menu")} className="w-full rounded-xl bg-white/5 py-4 text-lg font-bold text-white transition-transform active:scale-95">Main Menu</button>
        </div>
      </div>
    );
  }

  const size = DIFFICULTIES[difficulty].size;

  return (
    <div className="flex h-full min-h-0 flex-col bg-gray-950">
      {/* The centered target sits below BACK TO MENU, so the two never cover one another. */}
      <div className="relative grid shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b border-white/10 bg-white/5 px-4 pb-3 pt-14 backdrop-blur-md sm:pt-12">
        <div />
        <div className="flex min-w-[112px] flex-col items-center">
          <p className="mb-2 font-display text-[10px] uppercase tracking-[0.3em] text-gray-400">Target Color</p>
          <div
            className="h-16 w-16 rounded-xl border-2 border-white/80 shadow-[0_0_24px_currentColor] sm:h-[76px] sm:w-[76px]"
            style={{ backgroundColor: targetColor?.hex, color: targetColor?.hex }}
            aria-label={`Cílová barva: ${targetColor?.name || ""}`}
          />
          <p className="mt-2 font-mono text-xs font-bold uppercase tracking-widest text-white">{targetColor?.name || "—"}</p>
          <p className="mt-1 font-mono text-[10px] text-gray-500">ROUND {round}</p>
        </div>
        <div className="justify-self-end text-right">
          <p className="font-display text-[10px] uppercase tracking-widest text-gray-500">Time</p>
          <p className={cn("font-mono text-2xl font-bold sm:text-3xl", timeLeft < 2 ? "animate-pulse text-rose-500" : "text-yellow-400")}>
            {timeLeft.toFixed(1)}
          </p>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center p-2">
        <div
          className="grid aspect-square overflow-hidden rounded-lg border border-white/10 bg-white/5"
          style={{ gridTemplateColumns: `repeat(${size}, 1fr)`, width: "min(88vw, 60vh)", gap: "1px" }}
        >
          {grid.map((cell, index) => (
            <div
              key={index}
              className={cn("relative h-full w-full transition-colors duration-200", cell.x === playerPos.x && cell.y === playerPos.y && "z-10 ring-2 ring-inset ring-white bg-white/40")}
              style={{ backgroundColor: cell.color }}
            >
              {cell.x === playerPos.x && cell.y === playerPos.y && (
                <div className="absolute inset-0 flex items-center justify-center text-[min(2vw,10px)]">👆</div>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="shrink-0 border-t border-white/10 bg-white/5 px-4 pb-4 pt-3">
        <div className="mx-auto grid max-w-[260px] grid-cols-3 gap-2">
          <div />
          <button onClick={() => movePlayer(0, -1)} className="flex aspect-square items-center justify-center rounded-xl border border-white/10 bg-white/5 text-2xl transition-all active:scale-95 active:bg-white/20">⬆️</button>
          <div />
          <button onClick={() => movePlayer(-1, 0)} className="flex aspect-square items-center justify-center rounded-xl border border-white/10 bg-white/5 text-2xl transition-all active:scale-95 active:bg-white/20">⬅️</button>
          <button onClick={() => movePlayer(0, 1)} className="flex aspect-square items-center justify-center rounded-xl border border-white/10 bg-white/5 text-2xl transition-all active:scale-95 active:bg-white/20">⬇️</button>
          <button onClick={() => movePlayer(1, 0)} className="flex aspect-square items-center justify-center rounded-xl border border-white/10 bg-white/5 text-2xl transition-all active:scale-95 active:bg-white/20">➡️</button>
        </div>
      </div>
    </div>
  );
}
