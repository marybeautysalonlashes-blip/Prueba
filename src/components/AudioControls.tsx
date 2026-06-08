import React, { useState, useEffect } from 'react';
import { Volume2, VolumeX, Music, ShieldCheck } from 'lucide-react';
import { gameSound } from '../audio';

interface AudioControlsProps {
  onMuteChange?: (isMuted: boolean) => void;
}

export const AudioControls: React.FC<AudioControlsProps> = ({ onMuteChange }) => {
  const [muted, setMuted] = useState(true); // default to muted due to autoplay
  const [musicActive, setMusicActive] = useState(false);

  useEffect(() => {
    // Sync starting audio state
    gameSound.setMute(muted);
    if (onMuteChange) onMuteChange(muted);
  }, []);

  const handleToggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    gameSound.setMute(nextMuted);
    setMusicActive(!nextMuted);
    if (onMuteChange) onMuteChange(nextMuted);
  };

  const handleTestSound = () => {
    if (muted) {
      // Unmute first
      setMuted(false);
      gameSound.setMute(false);
      setMusicActive(true);
      if (onMuteChange) onMuteChange(false);
    }
    // Play a delightful coin sound to prove it
    gameSound.playCoin();
  };

  return (
    <div className="bg-zinc-900 border-2 border-zinc-700 p-3 rounded-lg flex flex-wrap gap-3 items-center justify-between text-xs font-mono text-zinc-300 shadow-md">
      <div className="flex items-center gap-2">
        <button
          onClick={handleToggleMute}
          className={`flex items-center gap-1.5 p-2 rounded border-2 select-none cursor-pointer transition-colors ${
            muted
              ? 'bg-red-950/40 border-red-800 hover:bg-red-950/80 text-red-400'
              : 'bg-emerald-950/40 border-emerald-800 hover:bg-emerald-950/80 text-emerald-400'
          }`}
          title={muted ? "Activar Sonido" : "Silenciar"}
          id="btn-toggle-sound"
        >
          {muted ? <VolumeX className="w-4 h-4 animate-pulse" /> : <Volume2 className="w-4 h-4" />}
          <span>{muted ? 'MUTED' : 'LIVE'}</span>
        </button>

        <span className="text-zinc-500 hidden sm:inline">|</span>

        <button
          onClick={handleTestSound}
          className="bg-yellow-950/30 border-2 border-yellow-800 hover:bg-yellow-900/40 text-yellow-500 px-2 py-1.5 rounded transition-colors select-none cursor-pointer"
          title="Escuchar sonido de prueba"
          id="btn-test-sound"
        >
          🎮 PROBAR AUDIO
        </button>
      </div>

      <div className="flex items-center gap-1 text-[10px] text-zinc-500 bg-black/40 px-2 py-1 rounded">
        <Music className="w-3 h-3 text-indigo-400 shrink-0" />
        <span className="truncate">Sintetizador Chiptune 8-bit Activo</span>
      </div>
    </div>
  );
};
