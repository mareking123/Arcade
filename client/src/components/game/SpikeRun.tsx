import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export default function SpikeRun() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>(0);
  const uiRef = useRef({
    score: 0,
    best: 0,
    charge: 0,
    speed: 0,
    isDead: false,
    started: true,
  });

  // React state for UI updates
  const [hudState, setHudState] = useState({
    score: 0,
    best: Number(localStorage.getItem('spikeRunBest') || '0'),
    speed: 0,
    charge: 0,
    started: true,
    dead: false,
  });

  const [flash, setFlash] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    let W = 0, H = 0, DPR = 1;
    let tPrev = performance.now();
    let bestMeters = Number(localStorage.getItem('spikeRunBest') || '0');

    const state = {
      speed: 0,
      accel: 0,
      distancePx: 0,
      obstacles: [] as any[],
      spawnCooldown: 0,
      lastSpawnType: null as string | null,
      shake: 0,
      started: true,
      dead: false,
    };

    const player = {
      x: 0, y: 0, w: 0, h: 0,
      vy: 0,
      onGround: true,
      coyote: 0,
    };

    const input = {
      down: false,
      downAt: 0,
      hold01: 0,
    };

    const physics = {
      g: 2400,
      minJumpV: -900,
      maxJumpV: -1400,
      maxHoldMs: 420,
      coyoteMs: 90,
    };

    const world = {
      groundY: 0,
      groundThickness: 8,
    };

    const S = () => Math.min(W, H);
    const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    const rand = (a: number, b: number) => a + Math.random() * (b - a);
    const aabb = (ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number) => {
      return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
    };

    function setupScale() {
      const s = S();
      player.w = Math.round(s * 0.065);
      player.h = Math.round(s * 0.065);
      player.x = Math.round(W * 0.22);

      physics.g = s * 4.0;
      physics.minJumpV = -(s * 1.25);
      physics.maxJumpV = -(s * 2.0);
      physics.maxHoldMs = 420;
      physics.coyoteMs = 90;

      world.groundY = Math.round(H * 0.82);
      world.groundThickness = Math.max(5, Math.round(s * 0.012));

      state.speed = s * 0.75;
      state.accel = s * 0.012;
    }

    function reset(fromResize = false) {
      setupScale();
      state.distancePx = 0;
      state.obstacles = [];
      state.spawnCooldown = 0.2;
      state.lastSpawnType = null;
      state.shake = 0;

      player.y = world.groundY - player.h;
      player.vy = 0;
      player.onGround = true;
      player.coyote = physics.coyoteMs;

      input.down = false;
      input.downAt = 0;
      input.hold01 = 0;
      
      state.dead = false;
      
      setHudState(prev => ({ 
        ...prev, 
        charge: 0, 
        dead: false,
        started: true 
      }));
    }

    function meters() {
      return Math.max(0, Math.floor(state.distancePx / (S() * 0.18)));
    }

    function spawnObstacle() {
      const s = S();
      const x0 = W + rand(s * 0.2, s * 0.6);
      const r = Math.random();
      let type = 'block';

      if (state.lastSpawnType === 'pit') {
        type = (r < 0.75) ? 'spike' : 'block';
      } else {
        if (r < 0.58) type = 'spike';
        else if (r < 0.82) type = 'block';
        else type = 'pit';
      }

      if (type === 'spike') {
        const w = Math.round(s * rand(0.06, 0.09));
        const h = Math.round(s * rand(0.055, 0.085));
        state.obstacles.push({ type, x: x0, w, h, y: world.groundY - h });
      } else if (type === 'block') {
        const w = Math.round(s * rand(0.06, 0.10));
        const h = Math.round(s * rand(0.06, 0.12));
        state.obstacles.push({ type, x: x0, w, h, y: world.groundY - h });
      } else {
        const w = Math.round(s * rand(0.12, 0.22));
        state.obstacles.push({ type, x: x0, w });
      }
      state.lastSpawnType = type;

      const gapPx = rand(s * 0.34, s * 0.72) + (state.speed - s * 0.7) * 0.10;
      state.spawnCooldown = clamp(gapPx / state.speed, 0.22, 0.95);
    }

    function groundAtPlayerX() {
      const px = player.x + player.w * 0.5;
      for (const o of state.obstacles) {
        if (o.type !== 'pit') continue;
        if (px >= o.x && px <= o.x + o.w) {
          return H + 2000;
        }
      }
      return world.groundY;
    }

    function die() {
      if (state.dead) return;
      state.dead = true;
      state.shake = 1;
      
      setFlash(true);
      setTimeout(() => setFlash(false), 90);

      const m = meters();
      if (m > bestMeters) {
        bestMeters = m;
        localStorage.setItem('spikeRunBest', String(bestMeters));
        setHudState(prev => ({ ...prev, best: bestMeters }));
      }

      setTimeout(() => {
        reset(false);
      }, 180);
    }

    function draw() {
      if (!ctx) return;
      ctx.fillStyle = '#080808'; 
      ctx.fillRect(0, 0, canvas!.width, canvas!.height);

      if (state.shake > 0) {
        const mag = state.shake * S() * 0.02;
        const dx = (Math.random() - 0.5) * mag;
        const dy = (Math.random() - 0.5) * mag;
        ctx.save();
        ctx.translate(dx, dy);
        state.shake = Math.max(0, state.shake - 0.1);
      }

      ctx.fillStyle = '#f0f4f8'; 
      ctx.fillRect(0, world.groundY, W, world.groundThickness);

      for (const o of state.obstacles) {
        if (o.type === 'pit') {
           ctx.fillStyle = '#080808';
           ctx.fillRect(o.x, world.groundY, o.w, world.groundThickness);
        }
      }

      for (const o of state.obstacles) {
        if (o.type === 'spike') {
          ctx.fillStyle = '#f21b7f'; 
          ctx.beginPath();
          ctx.moveTo(o.x, o.y + o.h);
          ctx.lineTo(o.x + o.w/2, o.y);
          ctx.lineTo(o.x + o.w, o.y + o.h);
          ctx.fill();
        } else if (o.type === 'block') {
          ctx.fillStyle = '#0dcaf0'; 
          ctx.fillRect(o.x, o.y, o.w, o.h);
          ctx.fillStyle = 'rgba(0,0,0,0.3)';
          ctx.fillRect(o.x + 4, o.y + 4, o.w - 8, o.h - 8);
        }
      }

      ctx.fillStyle = '#00ff80'; 
      ctx.fillRect(player.x, player.y, player.w, player.h);
      ctx.fillStyle = '#080808';
      const eyeSize = player.w * 0.2;
      ctx.fillRect(player.x + player.w * 0.6, player.y + player.h * 0.2, eyeSize, eyeSize);

      if (state.shake > 0) ctx.restore();
    }

    function loop() {
      requestRef.current = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min((now - tPrev) / 1000, 0.1);
      tPrev = now;

      if (!state.started || state.dead) {
        draw();
        return;
      }

      state.speed += state.accel * dt;
      state.speed = Math.min(state.speed, S() * 2.1);
      state.distancePx += state.speed * dt;

      state.spawnCooldown -= dt;
      if (state.spawnCooldown <= 0) spawnObstacle();

      state.obstacles.forEach(o => o.x -= state.speed * dt);
      state.obstacles = state.obstacles.filter(o => o.x + (o.w || 0) > -S() * 0.3);

      if (player.onGround) player.coyote = physics.coyoteMs;
      else player.coyote = Math.max(0, player.coyote - dt * 1000);

      if (input.down) {
         const held = clamp((now - input.downAt) / physics.maxHoldMs, 0, 1);
         input.hold01 = held;
         const bar = document.getElementById('charge-bar-inner');
         if (bar) bar.style.width = `${Math.round(held * 100)}%`;
      } else {
         const bar = document.getElementById('charge-bar-inner');
         if (bar && bar.style.width !== '0%') {
             setTimeout(() => { if(!input.down && bar) bar.style.width = '0%'; }, 120);
         }
      }

      player.vy += physics.g * dt;
      player.y += player.vy * dt;

      const ground = groundAtPlayerX();
      
      if (player.y + player.h >= ground) {
        player.y = ground - player.h;
        player.vy = 0;
        player.onGround = true;
      } else {
        player.onGround = false;
      }
      
      const px = player.x + player.w * 0.15;
      const py = player.y + player.h * 0.15;
      const pw = player.w * 0.7;
      const ph = player.h * 0.7;

      for (const o of state.obstacles) {
        if (o.type === 'pit') continue;
        if (aabb(px, py, pw, ph, o.x, o.y, o.w, o.h)) {
          die();
        }
      }
      
      if (player.y > H + 100) {
        die();
      }

      draw();

      const scoreEl = document.getElementById('score-val');
      const speedEl = document.getElementById('speed-val');
      if (scoreEl) scoreEl.textContent = String(meters());
      if (speedEl) speedEl.textContent = String(Math.floor(state.speed));
    }

    function resize() {
      if (!canvas || !ctx) return;
      DPR = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
      W = Math.floor(canvas.clientWidth);
      H = Math.floor(canvas.clientHeight);
      canvas.width = Math.floor(W * DPR);
      canvas.height = Math.floor(H * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      reset(true);
      draw();
    }

    const releaseJump = () => {
      if (state.dead) return;
      const now = performance.now();
      const held = clamp((now - input.downAt) / physics.maxHoldMs, 0, 1);
      
      const canJump = player.onGround || player.coyote > 0;
      if (canJump) {
        const v = lerp(physics.minJumpV, physics.maxJumpV, held);
        player.vy = v;
        player.onGround = false;
        player.coyote = 0;
      }
      input.down = false;
    };

    const onPointerDown = (e: PointerEvent) => {
       e.preventDefault();
       if (state.dead || input.down) return;
       input.down = true;
       input.downAt = performance.now();
    };

    const onPointerUp = (e: PointerEvent) => {
      e.preventDefault();
      if (!input.down) return;
      releaseJump();
    };
    
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        if (!input.down) {
          input.down = true;
          input.downAt = performance.now();
        }
        e.preventDefault();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
       if (e.code === 'Space' || e.code === 'ArrowUp') {
         if (input.down) releaseJump();
         e.preventDefault();
       }
    };

    window.addEventListener('resize', resize);
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    resize();
    requestRef.current = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(requestRef.current);
      window.removeEventListener('resize', resize);
      if (canvas) canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  return (
    <div className="relative w-full h-full bg-black overflow-hidden select-none touch-none">
      <canvas ref={canvasRef} className="w-full h-full block" />
      
      <div className="absolute inset-0 pointer-events-none p-4 safe-top">
        <div className="max-w-3xl mx-auto flex items-start justify-between gap-4">
          <div className="bg-black/60 backdrop-blur-md border border-white/10 rounded-xl p-3 min-w-[120px]">
             <div className="text-[10px] uppercase tracking-[0.2em] text-white/50 font-display">Distance</div>
             <div className="flex items-baseline gap-2 mt-1">
               <span id="score-val" className="text-2xl font-mono font-bold text-primary crt-text">0</span>
               <span className="text-xs text-white/50">m</span>
             </div>
          </div>
          <div className="bg-black/60 backdrop-blur-md border border-white/10 rounded-xl p-3 text-right">
             <div className="text-[10px] uppercase tracking-[0.2em] text-white/50 font-display">Record</div>
             <div className="flex items-baseline gap-2 mt-1 justify-end">
               <span className="text-xl font-mono font-bold text-white crt-text">{hudState.best}</span>
               <span className="text-xs text-white/50">m</span>
             </div>
          </div>
        </div>

        <div className="max-w-3xl mx-auto mt-4 flex items-center justify-between gap-4">
          <div className="bg-black/40 backdrop-blur-sm border border-white/5 rounded-lg px-3 py-2">
             <p className="text-[10px] text-white/60 font-mono">
               TAP = JUMP • HOLD = HIGH JUMP
             </p>
          </div>
          <div className="flex-1 max-w-[200px] bg-black/60 backdrop-blur-md border border-white/10 rounded-xl p-3">
            <div className="flex justify-between text-[10px] uppercase tracking-wider text-white/50 font-display mb-1">
               <span>Charge</span>
               <span id="speed-val" className="font-mono text-accent">0</span>
            </div>
            <div className="h-2 w-full bg-white/5 rounded-full overflow-hidden">
               <div id="charge-bar-inner" className="h-full bg-white w-0 transition-all duration-75 ease-out" />
            </div>
          </div>
        </div>
      </div>

      {flash && (
        <div className="absolute inset-0 bg-destructive/30 pointer-events-none z-50 animate-out fade-out duration-200" />
      )}
      
      <div className="absolute inset-0 pointer-events-none scanlines opacity-20" />
      <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-black/50 via-transparent to-black/20" />
    </div>
  );
}
