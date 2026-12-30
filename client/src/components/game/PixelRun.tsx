import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const COLORS = [
  { name: 'červená', hex: '#ef4444', bg: 'bg-red-500' },
  { name: 'modrá', hex: '#3b82f6', bg: 'bg-blue-500' },
  { name: 'zelená', hex: '#22c55e', bg: 'bg-green-500' },
  { name: 'žlutá', hex: '#eab308', bg: 'bg-yellow-500' },
  { name: 'fialová', hex: '#a855f7', bg: 'bg-purple-500' },
  { name: 'oranžová', hex: '#f97316', bg: 'bg-orange-500' },
  { name: 'růžová', hex: '#ec4899', bg: 'bg-pink-500' },
  { name: 'tyrkysová', hex: '#14b8a6', bg: 'bg-teal-500' }
];

const DIFFICULTIES = {
  easy: { size: 20, baseTime: 7, timeReduction: 0.3 },
  medium: { size: 30, baseTime: 7, timeReduction: 0.3 },
  hard: { size: 40, baseTime: 7, timeReduction: 0.3 }
};

export default function PixelRun() {
  const [screen, setScreen] = useState<'menu' | 'game' | 'gameover'>('menu');
  const [difficulty, setDifficulty] = useState<keyof typeof DIFFICULTIES>('easy');
  const [grid, setGrid] = useState<any[]>([]);
  const [playerPos, setPlayerPos] = useState({ x: 0, y: 0 });
  const [targetColor, setTargetColor] = useState<any>(null);
  const [round, setRound] = useState(1);
  const [timeLeft, setTimeLeft] = useState(0);
  const [bestTimes, setBestTimes] = useState<any>(() => JSON.parse(localStorage.getItem('pixelRunBestTimes') || '{}'));

  useEffect(() => {
    if (screen !== 'game') return;

    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 0.1) {
          clearInterval(timer);
          setScreen('gameover');
          return 0;
        }
        return Number((prev - 0.1).toFixed(1));
      });
    }, 100);

    return () => clearInterval(timer);
  }, [screen, round]);

  const startGame = (diff: keyof typeof DIFFICULTIES) => {
    setDifficulty(diff);
    setRound(1);
    setScreen('game');
    initRound(diff, 1);
  };

  const initRound = (diff: keyof typeof DIFFICULTIES, currentRound: number) => {
    const config = DIFFICULTIES[diff];
    const size = config.size;
    const time = Math.max(3, config.baseTime - (currentRound - 1) * config.timeReduction);
    setTimeLeft(time);

    const target = COLORS[Math.floor(Math.random() * COLORS.length)];
    setTargetColor(target);

    const newGrid = [];
    const totalCells = size * size;
    // Aim for about 10-15 colored pixels total to make it sparse but balanced
    const coloredPixelCount = Math.floor(size * 0.8); 

    // Create a pool of positions
    const positions = Array.from({ length: totalCells }, (_, i) => i);
    // Shuffle positions
    for (let i = positions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [positions[i], positions[j]] = [positions[j], positions[i]];
    }

    const coloredPositions = new Set(positions.slice(0, coloredPixelCount));

    for (let i = 0; i < totalCells; i++) {
      const x = i % size;
      const y = Math.floor(i / size);
      
      let color = '#1f2937'; // Empty
      let isTarget = false;

      if (coloredPositions.has(i)) {
        // First one is always target, rest are random
        if (newGrid.filter(c => c.isTarget).length === 0) {
          color = target.hex;
          isTarget = true;
        } else {
          // 30% chance of another target, 70% chance of random noise color
          if (Math.random() < 0.3) {
            color = target.hex;
            isTarget = true;
          } else {
            // Pick a different color from the palette
            const otherColors = COLORS.filter(c => c.hex !== target.hex);
            color = otherColors[Math.floor(Math.random() * otherColors.length)].hex;
          }
        }
      }

      newGrid.push({ x, y, color, isTarget });
    }

    setGrid(newGrid);
    setPlayerPos({ x: Math.floor(size / 2), y: Math.floor(size / 2) });
  };

  const movePlayer = (dx: number, dy: number) => {
    if (screen !== 'game') return;
    const size = DIFFICULTIES[difficulty].size;
    setPlayerPos(prev => {
      const newX = Math.max(0, Math.min(size - 1, prev.x + dx));
      const newY = Math.max(0, Math.min(size - 1, prev.y + dy));
      
      const cell = grid.find(c => c.x === newX && c.y === newY);
      if (cell && cell.color === targetColor.hex) {
        setRound(r => {
          initRound(difficulty, r + 1);
          return r + 1;
        });
      }
      
      return { x: newX, y: newY };
    });
  };

  if (screen === 'menu') {
    return (
      <div className="h-full flex flex-col items-center justify-center p-4 bg-gray-950 font-sans">
        <h1 className="text-5xl font-bold mb-2 text-transparent bg-clip-text bg-gradient-to-r from-pink-500 via-purple-500 to-indigo-500 text-center font-display tracking-tight">PIXEL RUN</h1>
        <p className="text-gray-400 mb-8 text-lg font-mono">Find the neon pixel!</p>
        
        <div className="w-full max-w-sm space-y-3">
          {Object.entries(DIFFICULTIES).map(([key, config]) => (
            <button 
              key={key}
              onClick={() => startGame(key as any)}
              className={cn(
                "w-full py-4 rounded-xl font-bold text-xl shadow-lg transition-all active:scale-95 border border-white/10 hover:border-white/20",
                key === 'easy' ? "bg-emerald-600" : key === 'medium' ? "bg-orange-600" : "bg-rose-600"
              )}
            >
              {key === 'easy' ? '🌱 Easy' : key === 'medium' ? '🔥 Medium' : '💀 Hard'} ({config.size}×{config.size})
            </button>
          ))}
        </div>

        <div className="mt-8 grid grid-cols-3 gap-3 w-full max-w-sm">
          {['easy', 'medium', 'hard'].map(d => (
            <div key={d} className="bg-white/5 rounded-lg p-2 text-center border border-white/5">
              <p className="text-gray-500 text-[10px] uppercase tracking-widest">{d}</p>
              <p className="font-mono font-bold text-white">{bestTimes[d] || 0}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (screen === 'gameover') {
    return (
      <div className="h-full flex flex-col items-center justify-center p-4 bg-gray-950">
        <h2 className="text-4xl font-bold mb-2 text-white font-display">TIME'S UP!</h2>
        <div className="bg-white/5 border border-white/10 rounded-2xl p-6 w-full max-w-sm mb-6 text-center">
          <p className="text-gray-400 text-sm mb-1 uppercase tracking-widest">Score</p>
          <p className="text-5xl font-mono font-bold text-primary mb-4">{round - 1}</p>
          <div className="flex justify-between text-xs text-gray-500 border-t border-white/10 pt-4">
            <span>Difficulty: {difficulty}</span>
          </div>
        </div>
        <div className="w-full max-w-sm space-y-3">
          <button onClick={() => startGame(difficulty)} className="w-full py-4 bg-primary text-primary-foreground rounded-xl font-bold text-xl active:scale-95 transition-transform shadow-lg shadow-primary/20">
            Play Again
          </button>
          <button onClick={() => setScreen('menu')} className="w-full py-4 bg-white/5 text-white rounded-xl font-bold text-lg active:scale-95 transition-transform">
            Main Menu
          </button>
        </div>
      </div>
    );
  }

  const size = DIFFICULTIES[difficulty].size;

  return (
    <div className="h-full flex flex-col bg-gray-950">
      <div className="bg-white/5 border-b border-white/10 px-4 py-3 flex items-center justify-between backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div 
            className="w-10 h-10 rounded-lg border-2 border-white shadow-[0_0_15px_currentColor]" 
            style={{ backgroundColor: targetColor?.hex, color: targetColor?.hex }}
          />
          <div>
            <p className="text-[10px] uppercase tracking-widest text-gray-500 font-display">Target</p>
            <p className="font-mono font-bold text-sm">Round {round}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[10px] uppercase tracking-widest text-gray-500 font-display">Time</p>
          <p className={cn("font-mono text-2xl font-bold", timeLeft < 2 ? "text-rose-500 animate-pulse" : "text-yellow-400")}>
            {timeLeft.toFixed(1)}
          </p>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-2">
        <div 
          className="grid gap-px bg-white/5 border border-white/10 rounded-lg overflow-hidden"
          style={{ 
            gridTemplateColumns: `repeat(${size}, 1fr)`,
            width: 'min(90vw, 90vh)',
            aspectRatio: '1/1'
          }}
        >
          {grid.map((cell, i) => (
            <div 
              key={i}
              className={cn(
                "relative w-full h-full transition-colors duration-200",
                cell.x === playerPos.x && cell.y === playerPos.y && "z-10 ring-2 ring-white ring-inset bg-white/40"
              )}
              style={{ backgroundColor: cell.color }}
            >
              {cell.x === playerPos.x && cell.y === playerPos.y && (
                <div className="absolute inset-0 flex items-center justify-center text-[min(2vw,10px)]">👆</div>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="p-6 bg-white/5 border-t border-white/10 pb-12">
        <div className="grid grid-cols-3 gap-2 max-w-[280px] mx-auto">
          <div />
          <button onClick={() => movePlayer(0, -1)} className="aspect-square bg-white/5 rounded-xl border border-white/10 active:bg-white/20 active:scale-95 transition-all flex items-center justify-center text-2xl">⬆️</button>
          <div />
          <button onClick={() => movePlayer(-1, 0)} className="aspect-square bg-white/5 rounded-xl border border-white/10 active:bg-white/20 active:scale-95 transition-all flex items-center justify-center text-2xl">⬅️</button>
          <button onClick={() => movePlayer(0, 1)} className="aspect-square bg-white/5 rounded-xl border border-white/10 active:bg-white/20 active:scale-95 transition-all flex items-center justify-center text-2xl">⬇️</button>
          <button onClick={() => movePlayer(1, 0)} className="aspect-square bg-white/5 rounded-xl border border-white/10 active:bg-white/20 active:scale-95 transition-all flex items-center justify-center text-2xl">➡️</button>
        </div>
      </div>
    </div>
  );
}
