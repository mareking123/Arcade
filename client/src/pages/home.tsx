import { useState } from "react";
import SpikeRun from "@/components/game/SpikeRun";
import PixelRun from "@/components/game/PixelRun";
import NeonDrive from "@/components/game/NeonDrive";

export default function Home() {
  const [activeGame, setActiveGame] = useState<'spike' | 'pixel' | 'neon' | null>(null);

  if (activeGame === 'spike') {
    return (
      <div className="w-full h-screen bg-black overflow-hidden flex flex-col">
        <button 
          onClick={() => setActiveGame(null)}
          className="fixed top-4 left-4 z-[60] bg-black/60 backdrop-blur-md border border-white/20 text-white/70 px-4 py-2 rounded-full text-xs font-mono hover:text-white hover:border-white transition-all pointer-events-auto"
        >
          ← BACK TO MENU
        </button>
        <SpikeRun />
      </div>
    );
  }

  if (activeGame === 'pixel') {
    return (
      <div className="w-full h-screen bg-black overflow-hidden flex flex-col">
        <button 
          onClick={() => setActiveGame(null)}
          className="fixed top-4 left-4 z-[60] bg-black/60 backdrop-blur-md border border-white/20 text-white/70 px-4 py-2 rounded-full text-xs font-mono hover:text-white hover:border-white transition-all pointer-events-auto"
        >
          ← BACK TO MENU
        </button>
        <PixelRun />
      </div>
    );
  }

  if (activeGame === 'neon') {
    return (
      <div className="w-full h-screen bg-black overflow-hidden flex flex-col">
        <button
          onClick={() => setActiveGame(null)}
          className="fixed top-4 left-4 z-[60] bg-black/60 backdrop-blur-md border border-white/20 text-white/70 px-4 py-2 rounded-full text-xs font-mono hover:text-white hover:border-cyan-300/70 transition-all pointer-events-auto"
        >
          ← BACK TO MENU
        </button>
        <NeonDrive />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen h-auto w-full flex-col items-center justify-center overflow-y-auto bg-black px-5 py-10 xl:h-screen xl:overflow-hidden xl:px-6 xl:py-6">
      <div className="absolute inset-0 scanlines opacity-10 pointer-events-none" />
      
      <div className="z-10 mb-9 text-center animate-in fade-in slide-in-from-bottom-4 duration-700 xl:mb-8">
        <h1 className="text-5xl font-display font-black text-white mb-4 tracking-tighter crt-text sm:text-6xl">
          ARCADE<span className="text-primary">.SYS</span>
        </h1>
        <div className="h-1 w-24 bg-primary mx-auto mb-4" />
        <p className="text-white/40 font-mono text-sm uppercase tracking-[0.3em]">Select Protocol to Initialize</p>
      </div>

      <div className="z-10 grid w-full max-w-7xl grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {/* Spike Run Card */}
        <button 
          onClick={() => setActiveGame('spike')}
          className="group relative min-h-[280px] overflow-hidden rounded-2xl border border-white/10 bg-white/5 p-6 text-left transition-all hover:scale-[1.02] hover:border-primary/50 hover:bg-primary/5 active:scale-[0.98] sm:p-7"
        >
          <div className="absolute top-0 right-0 p-4 opacity-20 group-hover:opacity-100 transition-opacity">
            <div className="w-12 h-12 border-2 border-primary rotate-45" />
          </div>
          <h2 className="text-2xl font-display font-bold text-white mb-2 group-hover:text-primary transition-colors sm:text-3xl">SPIKE RUN</h2>
          <p className="text-white/50 font-mono text-sm leading-relaxed mb-4">High-velocity runner protocol. Dodge obstacles and survive the infinite loop.</p>
          <div className="bg-primary/5 border border-primary/20 rounded-lg p-3 mb-6">
            <p className="text-[10px] text-primary/80 font-mono leading-tight">
              JAK HRÁT: Čím déle přidržíš prst na obrazovce, tím víc po puštění prstu z obrazovky doskočíš
            </p>
          </div>
          <div className="inline-flex items-center gap-2 text-primary text-xs font-bold tracking-widest uppercase">
            Initialize <span className="group-hover:translate-x-1 transition-transform">→</span>
          </div>
        </button>

        {/* Pixel Run Card */}
        <button 
          onClick={() => setActiveGame('pixel')}
          className="group relative min-h-[280px] overflow-hidden rounded-2xl border border-white/10 bg-white/5 p-6 text-left transition-all hover:scale-[1.02] hover:border-secondary/50 hover:bg-secondary/5 active:scale-[0.98] sm:p-7"
        >
          <div className="absolute top-0 right-0 p-4 opacity-20 group-hover:opacity-100 transition-opacity">
            <div className="grid grid-cols-2 gap-1">
              <div className="w-4 h-4 bg-secondary" />
              <div className="w-4 h-4 bg-white/20" />
              <div className="w-4 h-4 bg-white/20" />
              <div className="w-4 h-4 bg-secondary" />
            </div>
          </div>
          <h2 className="text-2xl font-display font-bold text-white mb-2 group-hover:text-secondary transition-colors sm:text-3xl">PIXEL RUN</h2>
          <p className="text-white/50 font-mono text-sm leading-relaxed mb-4">Pattern recognition protocol. Navigate the grid to find the matching neon target.</p>
          <div className="bg-secondary/5 border border-secondary/20 rounded-lg p-3 mb-6">
            <p className="text-[10px] text-secondary/80 font-mono leading-tight">
              JAK HRÁT: Vyber si obtížnost neboli velikost plochy, a pomocí šipek se snažíš dostat na danou barvu zobrazenou vlevo nahoře. Je to na čas (ukazuje se vpravo nahoře) a po každém úspěšném kole se čas lehce sníží
            </p>
          </div>
          <div className="inline-flex items-center gap-2 text-secondary text-xs font-bold tracking-widest uppercase">
            Initialize <span className="group-hover:translate-x-1 transition-transform">→</span>
          </div>
        </button>

        {/* Neon Drive Card */}
        <button
          onClick={() => setActiveGame('neon')}
          className="group relative min-h-[280px] overflow-hidden rounded-2xl border border-white/10 bg-white/5 p-6 text-left transition-all hover:scale-[1.02] hover:border-cyan-300/50 hover:bg-cyan-300/5 active:scale-[0.98] sm:p-7"
        >
          <div className="absolute right-4 top-4 opacity-30 transition-opacity group-hover:opacity-100">
            <div className="relative h-12 w-12">
              <div className="absolute left-1/2 top-1 h-10 w-5 -translate-x-1/2 rounded-t-lg rounded-b-md border border-cyan-300 bg-cyan-300/15 shadow-[0_0_16px_rgba(0,220,255,.55)]" />
              <div className="absolute left-1/2 top-3 h-3 w-3 -translate-x-1/2 rounded-sm bg-cyan-100/70" />
              <div className="absolute -left-1 top-5 h-5 w-1 rounded bg-fuchsia-400 shadow-[0_0_9px_#f0a]" />
              <div className="absolute -right-1 top-5 h-5 w-1 rounded bg-fuchsia-400 shadow-[0_0_9px_#f0a]" />
            </div>
          </div>
          <h2 className="mb-2 font-display text-2xl font-bold text-white transition-colors group-hover:text-cyan-300 sm:text-3xl">NEON DRIVE</h2>
          <p className="mb-4 font-mono text-sm leading-relaxed text-white/50">Neon racing protocol. Dodge traffic, collect coins and survive the endless highway.</p>
          <div className="mb-6 rounded-lg border border-cyan-300/20 bg-cyan-300/5 p-3">
            <p className="font-mono text-[10px] leading-tight text-cyan-100/80">
              JAK HRÁT: Drž šipku doleva nebo doprava (případně A/D) a plynule zatáčej mezi 3 pruhy. Sbírej mince, vyhýbej se autům a překážkám. Čím dál dojedeš, tím rychlejší bude provoz.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-cyan-300">
            Initialize <span className="transition-transform group-hover:translate-x-1">→</span>
          </div>
        </button>
      </div>

      <footer className="relative z-10 mt-8 text-white/20 font-mono text-[10px] tracking-widest xl:absolute xl:bottom-5 xl:mt-0">
        ESTABLISHED 2026 // ARCADE INTERFACE
      </footer>
    </div>
  );
}
