import { useState } from "react";
import SpikeRun from "@/components/game/SpikeRun";
import PixelRun from "@/components/game/PixelRun";

export default function Home() {
  const [activeGame, setActiveGame] = useState<'spike' | 'pixel' | null>(null);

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

  return (
    <div className="w-full h-screen bg-black overflow-hidden flex flex-col items-center justify-center p-6 relative">
      <div className="absolute inset-0 scanlines opacity-10 pointer-events-none" />
      
      <div className="z-10 text-center mb-12 animate-in fade-in slide-in-from-bottom-4 duration-700">
        <h1 className="text-6xl font-display font-black text-white mb-4 tracking-tighter crt-text">
          ARCADE<span className="text-primary">.SYS</span>
        </h1>
        <div className="h-1 w-24 bg-primary mx-auto mb-4" />
        <p className="text-white/40 font-mono text-sm uppercase tracking-[0.3em]">Select Protocol to Initialize</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-4xl z-10">
        {/* Spike Run Card */}
        <button 
          onClick={() => setActiveGame('spike')}
          className="group relative overflow-hidden bg-white/5 border border-white/10 rounded-2xl p-8 text-left transition-all hover:border-primary/50 hover:bg-primary/5 hover:scale-[1.02] active:scale-[0.98]"
        >
          <div className="absolute top-0 right-0 p-4 opacity-20 group-hover:opacity-100 transition-opacity">
            <div className="w-12 h-12 border-2 border-primary rotate-45" />
          </div>
          <h2 className="text-3xl font-display font-bold text-white mb-2 group-hover:text-primary transition-colors">SPIKE RUN</h2>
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
          className="group relative overflow-hidden bg-white/5 border border-white/10 rounded-2xl p-8 text-left transition-all hover:border-secondary/50 hover:bg-secondary/5 hover:scale-[1.02] active:scale-[0.98]"
        >
          <div className="absolute top-0 right-0 p-4 opacity-20 group-hover:opacity-100 transition-opacity">
            <div className="grid grid-cols-2 gap-1">
              <div className="w-4 h-4 bg-secondary" />
              <div className="w-4 h-4 bg-white/20" />
              <div className="w-4 h-4 bg-white/20" />
              <div className="w-4 h-4 bg-secondary" />
            </div>
          </div>
          <h2 className="text-3xl font-display font-bold text-white mb-2 group-hover:text-secondary transition-colors">PIXEL RUN</h2>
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
      </div>

      <footer className="absolute bottom-8 text-white/20 font-mono text-[10px] tracking-widest">
        ESTABLISHED 2026 // ARCADE INTERFACE
      </footer>
    </div>
  );
}
