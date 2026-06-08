import React from 'react';
import { Sword, ChevronUp, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';

interface VirtualPadProps {
  onDirectionPress: (direction: 'up' | 'down' | 'left' | 'right' | null) => void;
  onAttack: () => void;
}

export const VirtualPad: React.FC<VirtualPadProps> = ({ onDirectionPress, onAttack }) => {
  // We handle pointers down and up
  const handleStart = (dir: 'up' | 'down' | 'left' | 'right') => {
    onDirectionPress(dir);
  };

  const handleEnd = () => {
    onDirectionPress(null);
  };

  return (
    <div className="w-full flex items-end justify-between pointer-events-none select-none">
      
      {/* LEFT SIDE: D-PAD (Movement) */}
      <div className="pointer-events-auto bg-zinc-950/85 border-2 border-zinc-800/85 p-3.5 rounded-2xl shadow-2xl flex items-center justify-center backdrop-blur-md transition-all scale-100 origin-bottom-left">
        <div className="relative w-36 h-36 flex items-center justify-center">
          {/* Center hub */}
          <div className="absolute w-12 h-12 bg-zinc-900 border border-zinc-750 rounded-lg flex items-center justify-center z-10 shadow">
            <div className="w-5 h-5 bg-zinc-950 rounded-full border border-zinc-850"></div>
          </div>

          {/* Up Button */}
          <button
            onPointerDown={() => handleStart('up')}
            onPointerUp={handleEnd}
            onPointerLeave={handleEnd}
            onTouchStart={(e) => { e.preventDefault(); handleStart('up'); }}
            onTouchEnd={(e) => { e.preventDefault(); handleEnd(); }}
            className="absolute top-0.5 w-12 h-13 bg-zinc-800 active:bg-zinc-700 border border-zinc-650 rounded-t-xl flex items-center justify-center text-zinc-300 shadow cursor-pointer active:scale-95 transition-transform"
            id="pad-up"
            aria-label="Arriba"
          >
            <ChevronUp className="w-6 h-6 animate-pulse text-zinc-200" />
          </button>

          {/* Left Button */}
          <button
            onPointerDown={() => handleStart('left')}
            onPointerUp={handleEnd}
            onPointerLeave={handleEnd}
            onTouchStart={(e) => { e.preventDefault(); handleStart('left'); }}
            onTouchEnd={(e) => { e.preventDefault(); handleEnd(); }}
            className="absolute left-0.5 w-13 h-12 bg-zinc-800 active:bg-zinc-700 border border-zinc-650 rounded-l-xl flex items-center justify-center text-zinc-300 shadow cursor-pointer active:scale-95 transition-transform"
            id="pad-left"
            aria-label="Izquierda"
          >
            <ChevronLeft className="w-6 h-6 animate-pulse text-zinc-200" />
          </button>

          {/* Right Button */}
          <button
            onPointerDown={() => handleStart('right')}
            onPointerUp={handleEnd}
            onPointerLeave={handleEnd}
            onTouchStart={(e) => { e.preventDefault(); handleStart('right'); }}
            onTouchEnd={(e) => { e.preventDefault(); handleEnd(); }}
            className="absolute right-0.5 w-13 h-12 bg-zinc-800 active:bg-zinc-700 border border-zinc-650 rounded-r-xl flex items-center justify-center text-zinc-300 shadow cursor-pointer active:scale-95 transition-transform"
            id="pad-right"
            aria-label="Derecha"
          >
            <ChevronRight className="w-6 h-6 animate-pulse text-zinc-200" />
          </button>

          {/* Down Button */}
          <button
            onPointerDown={() => handleStart('down')}
            onPointerUp={handleEnd}
            onPointerLeave={handleEnd}
            onTouchStart={(e) => { e.preventDefault(); handleStart('down'); }}
            onTouchEnd={(e) => { e.preventDefault(); handleEnd(); }}
            className="absolute bottom-0.5 w-12 h-13 bg-zinc-800 active:bg-zinc-700 border border-zinc-650 rounded-b-xl flex items-center justify-center text-zinc-300 shadow cursor-pointer active:scale-95 transition-transform"
            id="pad-down"
            aria-label="Abajo"
          >
            <ChevronDown className="w-6 h-6 animate-pulse text-zinc-200" />
          </button>
        </div>
      </div>

      {/* RIGHT SIDE: Action Attack Button */}
      <div className="pointer-events-auto bg-zinc-950/85 border-2 border-zinc-800/85 p-4 rounded-2xl shadow-2xl flex flex-col items-center gap-1.5 justify-center backdrop-blur-md scale-100 origin-bottom-right">
        <button
          onPointerDown={(e) => {
            e.preventDefault();
            onAttack();
          }}
          onTouchStart={(e) => {
            e.preventDefault();
            onAttack();
          }}
          className="w-24 h-24 bg-red-600 active:bg-red-700 border-[5px] border-red-400 hover:border-red-300 rounded-full flex flex-col items-center justify-center text-white font-bold cursor-pointer shadow-red-900/60 shadow-xl active:scale-90 transition-all duration-75"
          id="btn-virtual-attack"
        >
          <Sword className="w-9 h-9 drop-shadow-md text-red-100 animate-pulse pointer-events-none" />
          <span className="text-[9px] tracking-wider mt-1.5 font-press-start">ATACAR</span>
        </button>
        <div className="text-[7px] text-zinc-500 font-press-start text-center leading-tight">
          ESPACIO
        </div>
      </div>

    </div>
  );
};
