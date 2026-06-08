import React, { useState } from 'react';
import { RANKS, getRankFromXp } from '../gameHelpers';
import { UserProfile } from '../useAuth';
import * as Icons from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface RankModalProps {
  profile: UserProfile;
  onClose: () => void;
}

const RANK_DETAILS: Record<string, { title: string; desc: string; perk: string }> = {
  'Hierro': { title: 'Escudero Novato', desc: 'Recién llegado a la fortaleza de entrenamiento.', perk: '🛡️ Defensa básica de recluta' },
  'Bronce': { title: 'Gladiador de Bronce', desc: 'Prestigio templado sobreviviendo a las hordas oscuras.', perk: '🗡️ Incremento de coraje marcial' },
  'Plata': { title: 'Guerrero Plateado', desc: 'Domina el arte letal del contraataque y la agilidad.', perk: '⚡ Recuperación de stamina fluida' },
  'Oro': { title: 'Paladín Dorado', desc: 'Armadura sagrada bendecida por el sol heráldico.', perk: '✨ Aura dorada de fortuna' },
  'Platino': { title: 'Templario de Cristal', desc: 'Tu escudo cristalino repele ráfagas desastrosas.', perk: '🔮 Escudo de vacío astral' },
  'Diamante': { title: 'Soberano del Diamante', desc: 'Filo indestructible capaz de partir bólidos de piedra.', perk: '💎 Daños colaterales agudos' },
  'Esmeralda': { title: 'Guardián del Templo Ancestral', desc: 'Las deidades del bosque imbuyen sabiduría en tus venas.', perk: '🌱 Alquimia curativa vital' },
  'Élite': { title: 'Centinela de la Llama Falsa', desc: 'Tu nombre es vitoreado en el Coliseo de Arena PvP 1vs1.', perk: '🔥 Furia de ceniza destructiva' },
  'Maestro': { title: 'Azote de las Sombras', desc: 'Toda la mazmorra tiembla al unísono con tu firme andar.', perk: '💀 Críticos letales devastadores' },
  'Gran Maestro': { title: 'Señor de la Tormenta Rúnica', desc: 'Canalización de relámpagos arcanos de manera innata.', perk: '🌀 Tempestad de espadas gélidas' },
  'Aspirante': { title: 'Héroe de Constelación', desc: 'Tu alma está ligada a los astros majestuosos del cosmos.', perk: '⭐ Luz sideral del héroe' },
  'Inmortal': { title: 'Inmortal Absoluto', desc: 'La muerte misma retrocede ante tu vigor inquebrantable.', perk: '♾️ Segunda oportunidad del fénix' },
  'Radiante': { title: 'Caminante Celestial', desc: 'Hecho de pura luz estelar purificadora indomable.', perk: '☀️ Brillo divino de juicio' },
  'Legendario': { title: 'Deidad del Coliseo Eterno', desc: 'El Campeón Definitivo de los reinos olvidados.', perk: '👑 Dominio inmortal absoluto' }
};

export const RankModal: React.FC<RankModalProps> = ({ profile, onClose }) => {
  const [showAllRanks, setShowAllRanks] = useState(false);
  
  const xp = profile.xp || 0;
  const rank = getRankFromXp(xp);
  const nextRank = RANKS[RANKS.indexOf(rank) + 1];
  
  const progressMin = rank.minXp;
  const progressMax = nextRank ? nextRank.minXp : rank.minXp + 1000;
  const progress = Math.min(100, Math.max(0, ((xp - progressMin) / (progressMax - progressMin)) * 100));

  // Determine an epic icon based on rank
  const getIconForRank = (rankName: string) => {
    switch (rankName) {
      case 'Hierro': return Icons.Shield;
      case 'Bronce': return Icons.ShieldAlert;
      case 'Plata': return Icons.Swords;
      case 'Oro': return Icons.Medal;
      case 'Platino': return Icons.Gem;
      case 'Diamante': return Icons.Diamond;
      case 'Esmeralda': return Icons.Hexagon;
      case 'Élite': return Icons.Flame;
      case 'Maestro': return Icons.Sword;
      case 'Gran Maestro': return Icons.Crown;
      case 'Aspirante': return Icons.Star;
      case 'Inmortal': return Icons.Zap;
      case 'Radiante': return Icons.Sparkles;
      case 'Legendario': return Icons.Sun;
      default: return Icons.Trophy;
    }
  };

  const IconComponent = getIconForRank(rank.name);
  const details = RANK_DETAILS[rank.name] || { title: 'Guerrero', desc: 'Un héroe misterioso.', perk: 'Aventura legendaria' };

  return (
    <div id="rank-modal-container" className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Dark overlay with blur */}
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/85 backdrop-blur-md" 
        onClick={onClose} 
      />

      {/* Shooting Star Particles Constellation */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none opacity-40">
        {[...Array(15)].map((_, i) => (
          <div 
            key={`star-${i}`} 
            className="shooting-star-particle" 
            style={{ 
              left: `${Math.random() * 100}%`, 
              animationDelay: `${Math.random() * 5}s`,
              animationDuration: `${2 + Math.random() * 4}s`
            }} 
          />
        ))}
      </div>

      <motion.div 
        initial={{ scale: 0.8, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ type: "spring", damping: 15, stiffness: 110 }}
        className="bg-zinc-950/95 border-2 border-zinc-800 rounded-2xl p-8 max-w-md w-full relative overflow-hidden flex flex-col max-h-[90vh] shadow-[0_0_50px_rgba(0,0,0,0.85)]"
      >
        {/* Glow behind the card */}
        <div 
          className="absolute inset-0 opacity-25 pointer-events-none"
          style={{ 
            background: `radial-gradient(circle at top center, ${rank.color}, transparent 65%)` 
          }}
        />

        <div className="flex justify-between items-center mb-6 relative z-10">
          <button
            className="text-zinc-400 hover:text-white transition-colors text-[10px] sm:text-xs font-press-start font-bold tracking-widest uppercase flex items-center gap-2"
            onClick={() => setShowAllRanks(!showAllRanks)}
          >
            {showAllRanks ? <><Icons.ChevronLeft size={16} className="text-zinc-400 animate-pulse" /> VOLVER</> : <><Icons.List size={16} className="text-yellow-500" /> VER TODOS</>}
          </button>
          
          <button 
            className="text-zinc-500 hover:text-white transition-all p-1.5 hover:rotate-90 duration-300" 
            onClick={onClose}
          >
            <Icons.X size={20} />
          </button>
        </div>

        <AnimatePresence mode="wait">
          {!showAllRanks ? (
            <motion.div 
              key="current-rank"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              transition={{ duration: 0.3 }}
              className="flex flex-col flex-1"
            >
              <div className="flex flex-col items-center mb-6 relative z-10">
                <motion.div 
                  animate={{ 
                    boxShadow: [
                      `0 0 25px ${rank.color}60`, 
                      `0 0 60px ${rank.color}a0`, 
                      `0 0 25px ${rank.color}60`
                    ],
                    borderColor: [rank.color, '#ffffff', rank.color]
                  }}
                  transition={{ duration: 2.5, repeat: Infinity }}
                  className="w-32 h-32 rounded-full border-2 flex items-center justify-center mb-5 bg-black/60 relative overflow-hidden" 
                  style={{ color: rank.color }}
                >
                  {/* Subtle rotating glow element */}
                  <div 
                    className="absolute inset-0 opacity-10 animate-spin"
                    style={{ 
                      background: `conic-gradient(from 0deg, transparent, ${rank.color}, transparent)`,
                      animationDuration: '6s'
                    }}
                  />
                  
                  <motion.div
                    animate={{ 
                      scale: [1, 1.08, 1],
                      filter: [
                        `drop-shadow(0 0 10px ${rank.color})`,
                        `drop-shadow(0 0 20px ${rank.color})`,
                        `drop-shadow(0 0 10px ${rank.color})`
                      ]
                    }}
                    transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                  >
                    <IconComponent size={64} />
                  </motion.div>
                </motion.div>

                <p className="text-[9px] font-press-start text-zinc-500 mb-1 tracking-widest">RANGO ACTUAL</p>
                
                <h2 className="text-3xl sm:text-4 text-center font-extrabold tracking-widest uppercase mb-1">
                  <motion.span 
                    animate={{ textShadow: `0 0 25px ${rank.color}` }}
                    transition={{ duration: 2, repeat: Infinity, repeatType: "reverse" }}
                    style={{ color: rank.color }}
                    className="font-press-start font-black text-2xl"
                  >
                    {rank.name}
                  </motion.span>
                </h2>

                <p className="text-yellow-500 text-xs font-semibold tracking-wider uppercase mt-1 px-3 py-1 bg-yellow-500/10 border border-yellow-500/20 rounded-full">
                  🛡️ {details.title}
                </p>

                <p className="text-zinc-300 text-xs text-center font-mono mt-4 max-w-sm italic leading-relaxed px-2">
                  "{details.desc}"
                </p>

                <div className="mt-4 bg-zinc-900/60 border border-zinc-800 p-2.5 rounded-lg w-full flex items-center justify-center gap-2">
                  <span className="text-emerald-400 text-xs font-mono font-bold">{details.perk}</span>
                </div>
              </div>
              
              <div className="relative z-10 w-full mt-auto pt-4 border-t border-zinc-900">
                <div className="flex justify-between items-center text-[10px] font-mono text-zinc-400 mb-2 uppercase tracking-widest">
                  <span className="font-bold text-zinc-300">Progreso: {xp} XP</span>
                  {nextRank ? (
                    <span className="text-zinc-500">Próximo Rango a los {progressMax} XP</span>
                  ) : (
                    <span className="text-yellow-500 animate-pulse font-bold">Rango Máximo</span>
                  )}
                </div>

                <div className="bg-zinc-950 h-5 rounded-lg overflow-hidden border-2 border-zinc-800 relative p-[2px] shadow-2xl">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: `${progress}%` }}
                    transition={{ duration: 1.2, ease: "easeOut", delay: 0.1 }}
                    className="h-full rounded relative"
                    style={{ 
                      background: `linear-gradient(90deg, ${rank.color}, #ffffff)`,
                      boxShadow: `0 0 20px ${rank.color}`
                    }}
                  >
                    <div className="absolute inset-0 bg-white/25 w-full animate-pulse" />
                  </motion.div>
                </div>
                
                {nextRank && (
                  <p className="text-center text-zinc-500 font-mono text-[9px] mt-2 uppercase tracking-wider">
                    Faltan <span style={{ color: rank.color }} className="font-bold">{progressMax - xp} XP</span> para convertirse en <span className="text-white font-bold">{nextRank.name}</span>
                  </p>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div 
              key="all-ranks"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
              className="flex-col relative z-10 flex-1 overflow-y-auto pr-2 custom-scrollbar"
              style={{ maxHeight: '60vh' }}
            >
              <div className="text-center mb-4">
                <h3 className="text-zinc-400 font-press-start text-[10px] tracking-widest uppercase">SENDA DE MAESTRÍA</h3>
                <p className="text-zinc-500 font-mono text-xs mt-1">Sube de rango en el modo PvP 1vs1 del Coliseo</p>
              </div>

              <div className="flex flex-col gap-3">
                {RANKS.map((r, i) => {
                  const CurrentIcon = getIconForRank(r.name);
                  const isCurrent = r.name === rank.name;
                  const isLocked = xp < r.minXp;
                  const itemDetails = RANK_DETAILS[r.name] || { title: 'Caballero', perk: 'Aventura' };
                  
                  return (
                    <motion.div 
                      key={r.name}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.03 }}
                      className={`relative flex items-center p-3 rounded-xl border transition-all duration-300 overflow-hidden ${
                        isCurrent 
                          ? 'border-transparent bg-zinc-900 bg-opacity-90 scale-[1.03] shadow-lg shadow-black' 
                          : isLocked
                            ? 'border-zinc-900 bg-zinc-950/20 opacity-50 grayscale'
                            : 'border-zinc-800 bg-zinc-900/40 hover:bg-zinc-800/60'
                      }`}
                      style={{ 
                        boxShadow: isCurrent ? `0 0 25px ${r.color}35` : 'none',
                        borderColor: isCurrent ? r.color : undefined
                      }}
                    >
                      {isCurrent && (
                        <motion.div 
                          className="absolute inset-0 opacity-10"
                          animate={{ opacity: [0.1, 0.2, 0.1] }}
                          transition={{ duration: 2, repeat: Infinity }}
                          style={{ backgroundColor: r.color }}
                        />
                      )}
                      
                      <div className="w-12 h-12 rounded-full border-2 flex items-center justify-center mr-4 z-10 bg-zinc-950 shrink-0 shadow-inner"
                           style={{ borderColor: isLocked ? '#27272a' : r.color }}>
                        <CurrentIcon size={22} style={{ color: isLocked ? '#52525b' : r.color, filter: isCurrent ? `drop-shadow(0 0 8px ${r.color})` : 'none' }} />
                      </div>
                      
                      <div className="flex-1 z-10 flex flex-col justify-center">
                        <div className="flex items-center gap-2">
                           <h3 className="font-bold uppercase tracking-wider text-sm font-mono" style={{ color: isLocked ? '#52525b' : r.color }}>
                             {r.name}
                           </h3>
                           {isCurrent ? (
                              <span className="text-[8px] font-press-start bg-yellow-500 text-black px-1.5 py-0.5 rounded font-extrabold">TU RANGO</span>
                           ) : isLocked ? (
                              <span className="text-[8px] font-mono text-zinc-600 bg-zinc-950 px-1 rounded uppercase">BLOQUEADO</span>
                           ) : (
                              <span className="text-[8px] font-mono text-emerald-500 bg-emerald-900/20 px-1 rounded uppercase">COMPLETADO</span>
                           )}
                        </div>
                        <p className="text-zinc-500 text-[10px] font-mono mt-0.5">
                          {itemDetails.title} • <span className="text-zinc-400">{r.minXp} XP mínimo</span>
                        </p>
                        {!isLocked && (
                          <p className="text-[9px] text-zinc-400 mt-1 pl-1 border-l border-zinc-700 font-mono">
                            💎 {itemDetails.perk}
                          </p>
                        )}
                      </div>
                    </motion.div>
                  )
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};
