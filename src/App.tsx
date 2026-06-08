/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { 
  ShieldCheck, 
  Flame, 
  Sword, 
  Heart, 
  Trophy, 
  Terminal, 
  RefreshCw, 
  Play, 
  HelpCircle, 
  Sparkles,
  Info,
  Volume2,
  VolumeX,
  LogOut
} from 'lucide-react';
import { gameSound } from './audio';
import { AudioControls } from './components/AudioControls';
import { VirtualPad } from './components/VirtualPad';
import { LobbyCastleCanvas } from './components/LobbyCastleCanvas';
import { ChatOverlay } from './components/ChatOverlay';
import { RankModal } from './components/RankModal';
import { useAuth } from './useAuth';
import { loginWithGoogle, logout, db } from './firebase';
import { query, collection, where, onSnapshot, doc, setDoc, addDoc, getDocs, deleteDoc, orderBy } from 'firebase/firestore';
import { 
  generateDungeonMap, 
  rectCollision, 
  checkTileCollision,
  drawPixelPlayer,
  drawTile,
  drawEnemySprite,
  drawCoin,
  drawChest,
  drawPotion,
  drawTrap,
  drawPortalGate,
  createEnemy,
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  TILE_SIZE,
  COLS,
  ROWS,
  TILE_WALL
} from './gameHelpers';
import { 
  GameStateStatus, 
  PlayerStats, 
  Enemy, 
  EnemyType,
  Chest, 
  Coin, 
  Potion, 
  Portal, 
  Trap, 
  Particle, 
  FloatingText, 
  ShopItem,
  HighScore
} from './types';

// Initial player stats configuration
const INITIAL_STATS: PlayerStats = {
  hp: 120,
  maxHp: 120,
  stamina: 100,
  maxStamina: 100,
  level: 1,
  exp: 0,
  nextLevelExp: 100,
  gold: 40,
  damage: 12,
  defense: 2, // absolute absorption index
  speed: 2.8,
  vampireRate: 0,
  staminaRegen: 1.2,
  weaponTier: 1,
  shieldTier: 0
};

export default function App() {
  const { user, profile, loading, createProfile } = useAuth();
  
  // Game screen and states
  const [gameState, setGameState] = useState<GameStateStatus>('START');
  const [gameMode, setGameMode] = useState<'MAZMORRA' | 'ARENA_BOTS'>('MAZMORRA');
  const [playerStats, setPlayerStats] = useState<PlayerStats>({ ...INITIAL_STATS });
  const [floor, setFloor] = useState<number>(1);
  const [totalScore, setTotalScore] = useState<number>(0);
  const [crtFilter, setCrtFilter] = useState<boolean>(true);
  const [audioMuted, setAudioMuted] = useState<boolean>(true);
  const [highScores, setHighScores] = useState<HighScore[]>([]);
  const [showTutorial, setShowTutorial] = useState<boolean>(false);
  const [bossEnraged, setBossEnraged] = useState<boolean>(false);
  
  // High scores nickname input
  const [playerName, setPlayerName] = useState<string>('HEROE');

  const [playerWins, setPlayerWins] = useState<number>(0);
  const [opponentWins, setOpponentWins] = useState<number>(0);

  // Active ability state and cooldown tracking
  const [selectedAbility, setSelectedAbility] = useState<string | null>(null);
  const [abilityCooldown, setAbilityCooldown] = useState<number>(0);
  const [isInventoryOpen, setIsInventoryOpen] = useState<boolean>(false);
  const [isChatOpen, setIsChatOpen] = useState<boolean>(false);
  const [isRankOpen, setIsRankOpen] = useState<boolean>(false);

  const [partyMembers, setPartyMembers] = useState<Array<{ 
    uid: string; 
    username: string; 
    weaponTier?: number; 
    shieldTier?: number;
    isPartySync?: boolean;
    partyFloor?: number;
    partyX?: number;
    partyY?: number;
    partyFacing?: string;
    pvpHp?: number;
    pvpMaxHp?: number;
    pvpKills?: number;
    pvpState?: string;
  }>>([]);

  // PvP 1vs1 states
  const [isPvP1vs1Active, setIsPvP1vs1Active] = useState<boolean>(false);
  const [pvp1vs1SelfKills, setPvP1vs1SelfKills] = useState<number>(0);
  const [pvp1vs1OpponentKills, setPvP1vs1OpponentKills] = useState<number>(0);
  const [pvpStatusMessage, setPvpStatusMessage] = useState<string>('⚔️ ¡RONDA INDEFINIDA! ⚔️');

  // Matchmaking State
  const [isMatchmaking, setIsMatchmaking] = useState<boolean>(false);
  const [matchmakingTime, setMatchmakingTime] = useState<number>(0);
  const currentMatchRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user || !profile || !profile.partyId) {
      setPartyMembers([]);
      return;
    }
    const q = query(
      collection(db, 'users'),
      where('partyId', '==', profile.partyId)
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const members: any[] = [];
      snapshot.docs.forEach(docSnap => {
        if (docSnap.id !== user.uid) {
          const data = docSnap.data();
          members.push({
            uid: docSnap.id,
            username: data.username || 'AMIGO',
            weaponTier: data.weaponTier || 1,
            shieldTier: data.shieldTier !== undefined ? data.shieldTier : 1,
            isPartySync: !!data.isPartySync,
            partyFloor: data.partyFloor || 1,
            partyX: data.partyX !== undefined ? data.partyX : null,
            partyY: data.partyY !== undefined ? data.partyY : null,
            partyFacing: data.partyFacing || 'right',
            pvpHp: data.pvpHp !== undefined ? data.pvpHp : 100,
            pvpMaxHp: data.pvpMaxHp !== undefined ? data.pvpMaxHp : 100,
            pvpKills: data.pvpKills !== undefined ? data.pvpKills : 0,
            pvpState: data.pvpState || 'idle'
          });
        }
      });
      setPartyMembers(members);
    }, (err) => {
      console.error("Error listening to party members:", err);
    });
    return () => unsubscribe();
  }, [user, profile?.partyId]);

  // PvP Real-Time Match Events and Synchronization Listener
  useEffect(() => {
    if (!user || !profile || !profile.partyId) return;

    const q = query(
      collection(db, 'chats', profile.partyId, 'messages')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const msg = change.doc.data();
          // Process messages created within the last 15 seconds (prevents processing stale historical hits/matches)
          if (msg.createdAt > Date.now() - 15000) {
            if (msg.text === '[PVP_START]') {
              setupPvP1vs1Match();
            } else if (msg.text.startsWith('[PVP_HIT]:')) {
              const parts = msg.text.split(':');
              const targetId = parts[1];
              const damageAmt = parseInt(parts[2], 10);
              const attackerId = msg.senderId;
              
              if (targetId === user.uid) {
                inflictPvPDamage(damageAmt, attackerId);
              }
            } else if (msg.text.startsWith('[PVP_KILLED_BY]:')) {
              const parts = msg.text.split(':');
              const winnerId = parts[1];
              handlePvPDeath(winnerId);
            }
          }
        }
      });
    }, (err) => {
      console.error("Error syncing PvP real-time matches:", err);
    });

    return () => unsubscribe();
  }, [user, profile?.partyId, partyMembers]);

  // Initiate PvP 1v1 match (sent by the lobby leader)
  const initiatePvP1vs1 = async () => {
    if (!profile?.partyId || !user) return;
    try {
      await addDoc(collection(db, 'chats', profile.partyId, 'messages'), {
        text: '[PVP_START]',
        senderId: user.uid,
        createdAt: Date.now()
      });
    } catch (err) {
      console.error("Error writing PvP start event:", err);
    }
  };

  // Configure PvP 1v1 play setup arena and spawn positions
  const setupPvP1vs1Match = () => {
    if (!audioMuted) {
      gameSound.startMusic();
    }

    // Generate procedural standard dungeon map identical to solo mode
    const levelMap = generateDungeonMap(floor);
    gridRef.current = levelMap.grid;
    chestsRef.current = levelMap.chests;
    coinsRef.current = levelMap.coins;
    potionsRef.current = levelMap.potions;
    trapsRef.current = levelMap.traps;
    portalRef.current = { ...levelMap.portal, active: false };

    // Deactivate computer mobs for standard user duels 1vs1
    enemiesRef.current = [];
    bossBouldersRef.current = [];
    particlesRef.current = [];
    batsRef.current = [];
    floatingTextsRef.current = [];

    // Detemine player index: Player alphabetically lesser is P1 (spawns on West side)
    const isP1 = !partyMembers[0] || user?.uid < partyMembers[0].uid;
    
    if (isP1) {
      playerXRef.current = levelMap.spawnPlayerX;
      playerYRef.current = levelMap.spawnPlayerY;
      playerFacingRef.current = 'right';
    } else {
      playerXRef.current = levelMap.portal.x;
      playerYRef.current = levelMap.portal.y;
      playerFacingRef.current = 'left';
    }

    setIsPvP1vs1Active(true);
    setPvP1vs1SelfKills(0);
    setPvP1vs1OpponentKills(0);
    setPvpStatusMessage('⚔️ ¡RONDA INDEFINIDA! PELEAN ⚔️');

    isAttackingRef.current = false;
    attackTimerRef.current = 0;
    attackCooldownRef.current = 0;
    playerHurtCooldownRef.current = 0;
    setBossEnraged(false);

    // Completely heal stats back to Max
    setPlayerStats(prev => {
      const regeneratedStats = { ...prev, hp: prev.maxHp };
      
      if (user) {
        setDoc(doc(db, 'users', user.uid), {
          pvpHp: prev.maxHp,
          pvpMaxHp: prev.maxHp,
          pvpState: 'playing',
          isPartySync: true,
          partyFloor: floor,
          partyX: playerXRef.current,
          partyY: playerYRef.current,
          partyFacing: playerFacingRef.current,
          updatedAt: Date.now()
        }, { merge: true }).catch(err => console.error(err));
      }

      return regeneratedStats;
    });

    setGameState('ABILITY_SELECT');
  };

  // Handle receiving direct sword strike hits in-game
  const inflictPvPDamage = (rawDamage: number, attackerId: string) => {
    const stats = statsLocalRef.current;
    if (stats.hp <= 0) return; // Prevent double jeopardy!

    const mitigation = stats.defense / (stats.defense + 15);
    const absorbed = Math.max(1, Math.round(rawDamage * (1 - mitigation)));

    setPlayerStats(prev => {
      const remainingHp = Math.max(0, prev.hp - absorbed);
      
      if (user) {
        setDoc(doc(db, 'users', user.uid), {
          pvpHp: remainingHp,
          updatedAt: Date.now()
        }, { merge: true }).catch(err => console.error(err));
      }

      return { ...prev, hp: remainingHp };
    });

    gameSound.playHitPlayer();
    playerHurtCooldownRef.current = 20; // 20 frames indicator
    shakeIntensityRef.current = 8;

    spawnSplatterParticles(playerXRef.current + 12, playerYRef.current + 12, '#dc2626', 15);
    addFloatingText(playerXRef.current + 12, playerYRef.current - 12, `-${absorbed} HP`, '#f43f5e');

    if (stats.hp - absorbed <= 0) {
      gameSound.playGameOver();
      
      if (profile?.partyId) {
        addDoc(collection(db, 'chats', profile.partyId, 'messages'), {
          text: `[PVP_KILLED_BY]:${attackerId}`,
          senderId: user?.uid,
          createdAt: Date.now()
        }).catch(err => console.error(err));
      }
    }
  };

  // Process PvP kill feedback across loops
  const handlePvPDeath = (winnerId: string) => {
    const iWon = winnerId === user?.uid;
    
    if (iWon) {
      gameSound.playLevelUp();
      if (user && profile) {
        setDoc(doc(db, 'users', user.uid), {
          pvpKills: (profile.pvpKills || 0) + 1,
          updatedAt: Date.now()
        }, { merge: true }).catch(err => console.error(err));
      }
      setPvP1vs1SelfKills(prev => {
        const nextSelfKills = prev + 1;
        if (nextSelfKills >= 2) {
          setPvpStatusMessage('🏆 ¡CAMPEÓN DEL COLISEO DE GUILD! 🏆');
          addFloatingText(playerXRef.current + 12, playerYRef.current - 15, '🌟 ¡CAMPEÓN ABSOLUTO!', '#f59e0b');
          
          // Set standard game win indicators so final menu matches perfectly
          setPlayerWins(2);
          setOpponentWins(pvp1vs1OpponentKills);
          
          setTimeout(() => {
            setGameState('VICTORY');
          }, 3000);
        } else {
          setPvpStatusMessage(`⚔️ GANASTE LA RONDA (${nextSelfKills}/2) ⚔️`);
          setTimeout(() => {
            resetPvPRound();
          }, 3000);
        }
        return nextSelfKills;
      });
    } else {
      setPvP1vs1OpponentKills(prev => {
        const nextOppKills = prev + 1;
        if (nextOppKills >= 2) {
          setPvpStatusMessage('💀 EL RIVAL HA CONQUISTADO EL COLISEO 💀');
          
          setPlayerWins(pvp1vs1SelfKills);
          setOpponentWins(2);
          
          setTimeout(() => {
            setGameState('GAMEOVER');
          }, 3000);
        } else {
          setPvpStatusMessage(`💀 PERDISTE LA RONDA (${nextOppKills}/2) 💀`);
          setTimeout(() => {
            resetPvPRound();
          }, 3000);
        }
        return nextOppKills;
      });
    }
  };

  // Reset arena position state and HP bars for subsequent matches
  const resetPvPRound = () => {
    const isP1 = !partyMembers[0] || user?.uid < partyMembers[0].uid;
    const levelMap = generateDungeonMap(floor);
    gridRef.current = levelMap.grid;
    chestsRef.current = levelMap.chests;
    coinsRef.current = levelMap.coins;
    potionsRef.current = levelMap.potions;
    trapsRef.current = levelMap.traps;
    portalRef.current = { ...levelMap.portal, active: false };

    enemiesRef.current = [];
    bossBouldersRef.current = [];
    particlesRef.current = [];
    batsRef.current = [];

    if (isP1) {
      playerXRef.current = levelMap.spawnPlayerX;
      playerYRef.current = levelMap.spawnPlayerY;
      playerFacingRef.current = 'right';
    } else {
      playerXRef.current = levelMap.portal.x;
      playerYRef.current = levelMap.portal.y;
      playerFacingRef.current = 'left';
    }

    setPlayerStats(prev => {
      const fullStats = { ...prev, hp: prev.maxHp };
      
      if (user) {
        setDoc(doc(db, 'users', user.uid), {
          pvpHp: prev.maxHp,
          partyX: playerXRef.current,
          partyY: playerYRef.current,
          partyFacing: playerFacingRef.current,
          updatedAt: Date.now()
        }, { merge: true }).catch(err => console.error(err));
      }
      
      return fullStats;
    });

    setPvpStatusMessage('⚔️ ¡RONDA INICIADA! PELEAN ⚔️');
    
    isAttackingRef.current = false;
    attackTimerRef.current = 0;
    attackCooldownRef.current = 0;
    playerHurtCooldownRef.current = 0;
    floatingTextsRef.current = [];
  };

  const handleLobbyEquipChange = async (wTier: number, sTier: number) => {
    if (!user) return;
    try {
      await setDoc(doc(db, 'users', user.uid), {
        weaponTier: wTier,
        shieldTier: sTier,
        updatedAt: Date.now()
      }, { merge: true });
      
      setPlayerStats(prev => ({
        ...prev,
        weaponTier: wTier,
        shieldTier: sTier,
        damage: 12 + (wTier - 1) * 4,
        defense: 2 + sTier * 3
      }));
    } catch (err) {
      console.error("Error saving equipment change:", err);
    }
  };

  const startMatchmaking = async () => {
    if (!user) return;
    setIsMatchmaking(true);
    setMatchmakingTime(0);

    try {
      const q = query(
        collection(db, 'parties'),
        where('isMatchmaking', '==', true)
      );
      const snapshot = await getDocs(q);
      const openMatch = snapshot.docs.find(d => d.data().creatorUid !== user.uid);
      
      if (openMatch) {
         // Join match!
         const matchId = openMatch.id;
         await setDoc(doc(db, 'parties', matchId), {
            isMatchmaking: false,
            p2Uid: user.uid,
            startAt: Date.now()
         }, { merge: true });
         
         await setDoc(doc(db, 'users', user.uid), { partyId: matchId, isPartySync: true }, { merge: true });
         
         // Add p2 to the chat room for the party
         await setDoc(doc(db, 'chats', matchId), {
           participants: [openMatch.data().creatorUid, user.uid],
           updatedAt: Date.now()
         }, { merge: true });

         // Start the game by messaging
         setTimeout(() => {
           addDoc(collection(db, 'chats', matchId, 'messages'), {
             text: '[PVP_START]',
             senderId: user.uid,
             createdAt: Date.now()
           }).catch(console.error);
         }, 1000);
         
      } else {
         // Create one
         const matchRef = await addDoc(collection(db, 'parties'), {
            isMatchmaking: true,
            creatorUid: user.uid,
            createdAt: Date.now()
         });
         
         currentMatchRef.current = matchRef.id;
         
         await setDoc(doc(db, 'chats', matchRef.id), {
           participants: [user.uid],
           updatedAt: Date.now()
         });

         await setDoc(doc(db, 'users', user.uid), { partyId: matchRef.id, isPartySync: true }, { merge: true });
      }
    } catch (e) {
      console.error(e);
      setIsMatchmaking(false);
    }
  };

  const cancelMatchmaking = async () => {
     setIsMatchmaking(false);
     if (currentMatchRef.current) {
        await deleteDoc(doc(db, 'parties', currentMatchRef.current));
        currentMatchRef.current = null;
        if (user) {
          await setDoc(doc(db, 'users', user.uid), { partyId: '' }, { merge: true });
        }
     }
  };

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isMatchmaking) {
      interval = setInterval(() => {
        setMatchmakingTime(prev => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isMatchmaking]);

  // Listener to auto-start if creator
  useEffect(() => {
    if (isMatchmaking && currentMatchRef.current) {
      const unsub = onSnapshot(doc(db, 'parties', currentMatchRef.current), (docSnap) => {
        const data = docSnap.data();
        if (data && data.isMatchmaking === false && data.p2Uid) {
           setIsMatchmaking(false);
           currentMatchRef.current = null;
        }
      });
      return () => unsub();
    }
  }, [isMatchmaking]);

  const handleLeaveParty = async () => {
    if (!user) return;
    try {
      await setDoc(doc(db, 'users', user.uid), {
        partyId: '',
        isPartySync: false,
        updatedAt: Date.now()
      }, { merge: true });
    } catch (err) {
      console.error("Error leaving party:", err);
    }
  };

  const handleTogglePartySync = async () => {
    if (!user || !profile) return;
    try {
      const nextSync = !profile.isPartySync;
      await setDoc(doc(db, 'users', user.uid), {
        isPartySync: nextSync,
        updatedAt: Date.now()
      }, { merge: true });
    } catch (err) {
      console.error("Error toggling party sync:", err);
    }
  };

  // References to keep game loop executing at 60fps without React-re-render stutter
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  
  // References for active physical attributes and dash calculations
  const abilityCooldownFramesRef = useRef<number>(0);
  const ogreModeFramesRef = useRef<number>(0);
  const playerDashTimerRef = useRef<number>(0);
  const playerDashDxRef = useRef<number>(0);
  const playerDashDyRef = useRef<number>(0);
  
  // Game world properties held inside references to maintain real-time tick access
  const playerXRef = useRef<number>(2 * TILE_SIZE);
  const playerYRef = useRef<number>(2 * TILE_SIZE);
  const playerWRef = useRef<number>(24);
  const playerHRef = useRef<number>(26);
  const playerFacingRef = useRef<'left' | 'right' | 'up' | 'down'>('right');
  
  const isAttackingRef = useRef<boolean>(false);
  const attackTimerRef = useRef<number>(0);
  const attackMaxTime = 12; // frame duration of attack swing
  const attackCooldownRef = useRef<number>(0);

  const playerHurtCooldownRef = useRef<number>(0);

  // Position sync tracking refs
  const lastPositionUploadTimeRef = useRef<number>(0);
  const lastUploadedXRef = useRef<number>(0);
  const lastUploadedYRef = useRef<number>(0);
  const lastUploadedFloorRef = useRef<number>(0);
  const lastUploadedFacingRef = useRef<string>('');

  // Entities synced lists
  const gridRef = useRef<number[][]>([]);
  const enemiesRef = useRef<Enemy[]>([]);
  const chestsRef = useRef<Chest[]>([]);
  const coinsRef = useRef<Coin[]>([]);
  const potionsRef = useRef<Potion[]>([]);
  const trapsRef = useRef<Trap[]>([]);
  const portalRef = useRef<Portal>({ x: 0, y: 0, width: 24, height: 24, active: false });
  const particlesRef = useRef<Particle[]>([]);
  const bloodSplatsRef = useRef<{
    x: number;
    y: number;
    points: { dx: number; dy: number; size: number; color: string }[];
  }[]>([]);
  const batsRef = useRef<{ id: string; x: number; y: number; dmgTimer: number; life: number; targetId: string | null }[]>([]);
  const floatingTextsRef = useRef<FloatingText[]>([]);
  const bossBouldersRef = useRef<{ id: string; x: number; y: number; vx: number; vy: number; radius: number; life: number }[]>([]);

  // Camera shake intensity tracker
  const shakeIntensityRef = useRef<number>(0);
  // Animation frame tracker
  const frameCounterRef = useRef<number>(0);

  // Keyboard active mappings
  const keysPressedRef = useRef<{ [key: string]: boolean }>({});
  // Track last PvP hit to prevent spamming
  const lastPvpHitSentRef = useRef<number>(0);
  
  // Keep live references of statistics so loop update has immediate accurate properties
  const statsLocalRef = useRef<PlayerStats>({ ...INITIAL_STATS });

  // Mobile virtual buttons d-pad controller states
  const virtualDirectionRef = useRef<'up' | 'down' | 'left' | 'right' | null>(null);

  // Load high scores on mount
  useEffect(() => {
    const cached = localStorage.getItem('dungeon_knight_scores');
    if (cached) {
      try {
        setHighScores(JSON.parse(cached));
      } catch (e) {
        console.error(e);
      }
    } else {
      const dummies: HighScore[] = [
        { name: 'LUKE', score: 3500, floor: 12, date: '2026-06-05' },
        { name: 'CONAN', score: 2000, floor: 8, date: '2026-06-04' },
        { name: 'XENA', score: 1200, floor: 5, date: '2026-06-01' }
      ];
      localStorage.setItem('dungeon_knight_scores', JSON.stringify(dummies));
      setHighScores(dummies);
    }
  }, []);

  // Update stats reference whenever React state moves
  useEffect(() => {
    statsLocalRef.current = { ...playerStats };
  }, [playerStats]);

  // Handle high scores submission
  const saveHighScore = (finalScore: number, reachedFloor: number) => {
    const fresh: HighScore = {
      name: playerName.toUpperCase().slice(0, 8) || 'CABALLERO',
      score: finalScore,
      floor: reachedFloor,
      date: new Date().toISOString().split('T')[0]
    };
    
    const updated = [...highScores, fresh]
      .sort((a, b) => b.score - a.score)
      .slice(0, 5); // Keep top 5
    
    setHighScores(updated);
    localStorage.setItem('dungeon_knight_scores', JSON.stringify(updated));
  };

  /**
   * Set up key listener arrays
   */
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Prevent scrolling when pressing navigation keys
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      keysPressedRef.current[e.code] = true;

      // Spacebar attacks
      if (e.code === 'Space' && gameState === 'PLAYING') {
        triggerAttack();
      }

      // E or Shift activates active skills
      if ((e.code === 'KeyE' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') && gameState === 'PLAYING') {
        if (selectedAbility === 'impulse_break' || selectedAbility === null) triggerImpulseBreak();
        else if (selectedAbility === 'furia_ogresca') triggerFuriaOgresca();
        else if (selectedAbility === 'vampiric_slash') triggerBatSwarm();
        else if (selectedAbility === 'ice_cube') triggerIceCube();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current[e.code] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [gameState]);

  /**
   * Initializes the procedural floor board, wipes previous debris
   */
  const loadFloorLevel = (nextFloor: number, statsCarrier: PlayerStats) => {
    const levelMap = generateDungeonMap(nextFloor);
    
    gridRef.current = levelMap.grid;
    
    if (gameMode === 'ARENA_BOTS' || isPvP1vs1Active) {
      // In Arena Bots or PvP mode fallback, spawn a scaling bot (and ghosts as support!)
      const bots = [];
      const botCount = isPvP1vs1Active ? 1 : Math.min(1 + Math.floor(nextFloor / 2), 6);
      
      for(let i = 0; i < botCount; i++) {
        bots.push({
          id: `pvp_bot_${Date.now()}_${i}`,
          type: 'PVP_BOT' as EnemyType,
          x: CANVAS_WIDTH - 64 - (i * 30),
          y: CANVAS_HEIGHT / 2 + (i * 30 - 30),
          width: 24,
          height: 26,
          hp: statsCarrier.maxHp * (1 + nextFloor * 0.3), // Scaling HP
          maxHp: statsCarrier.maxHp * (1 + nextFloor * 0.3),
          damage: Math.max(statsCarrier.damage * 0.5, statsCarrier.damage * (nextFloor * 0.15)), // Scaling damage 
          speed: Math.min((statsCarrier.speed - 0.2) + (nextFloor * 0.1), statsCarrier.speed + 0.5), // Getting fast
          color: '#ef4444',
          name: isPvP1vs1Active ? 'RIVAL' : `CABALLERO OSCURO NV.${nextFloor}`,
          facing: 'left' as 'left'|'right',
          animFrame: 0,
          animTimer: 0,
          state: 'chasing' as 'idle' | 'chasing' | 'cooldown' | 'golem_charge',
          stateTimer: 0,
          pointsValue: 1000 * nextFloor,
          goldValue: 50 * nextFloor
        });
      }
      
      // Add ghost supports in higher floors of Arena
      if (!isPvP1vs1Active && nextFloor >= 2) {
         const ghostCount = Math.min(nextFloor + 1, 8);
         for(let i=0; i < ghostCount; i++) {
            bots.push(createEnemy('GHOST', CANVAS_WIDTH - 64, CANVAS_HEIGHT / 2 + 60, nextFloor, `ghost_bot_${i}`));
         }
      }
      
      enemiesRef.current = [];
      // Hack: wait for react batch to avoid ref capture, but we just set directly:
      enemiesRef.current = bots;
      
      chestsRef.current = [];
      coinsRef.current = [];
      potionsRef.current = [];
      trapsRef.current = [];
    } else {
      // MAZMORRA mode
      enemiesRef.current = [...levelMap.enemies];
      chestsRef.current = [...levelMap.chests];
      coinsRef.current = [...levelMap.coins];
      potionsRef.current = [...levelMap.potions];
      trapsRef.current = [...levelMap.traps];
    }

    portalRef.current = { ...levelMap.portal, active: false };
    bossBouldersRef.current = [];
    
    // Clear graphics artifacts
    particlesRef.current = [];
    bloodSplatsRef.current = [];
    batsRef.current = [];
    floatingTextsRef.current = [];
    
    // Position player Knight inside grid spacing safely
    playerXRef.current = levelMap.spawnPlayerX;
    playerYRef.current = levelMap.spawnPlayerY;
    
    // Reset combat statuses
    isAttackingRef.current = false;
    attackTimerRef.current = 0;
    attackCooldownRef.current = 0;
    playerHurtCooldownRef.current = 0;
    setBossEnraged(false);

    // Save state carriers
    setFloor(nextFloor);
    setPlayerStats({ ...statsCarrier });
  };

  /**
   * Start the complete run from Floor 1 - triggers Ability Selector Modal
   */
  const startNewGame = (mode: 'MAZMORRA' | 'ARENA_BOTS') => {
    // Resume audio context first of all
    if (!audioMuted) {
      gameSound.startMusic();
    }
    
    setGameMode(mode);
    setSelectedAbility(null);
    setAbilityCooldown(0);
    abilityCooldownFramesRef.current = 0;
    ogreModeFramesRef.current = 0;
    playerDashTimerRef.current = 0;
    
    setGameState('ABILITY_SELECT');
  };

  /**
   * Starts actual play with selected slot ability
   */
  const selectAbilityAndPlay = (abilityId: string) => {
    setSelectedAbility(abilityId);
    setAbilityCooldown(0);
    abilityCooldownFramesRef.current = 0;
    ogreModeFramesRef.current = 0;
    playerDashTimerRef.current = 0;

    if (isPvP1vs1Active) {
      setGameState('PLAYING');
      addFloatingText(320, 240, '¡BATALLA 1VS1 INICIADA!', '#facc15');
      if (abilityId === 'impulse_break') {
        addFloatingText(320, 300, '¡Presiona E o Shift para Impulse Break!', '#4ade80');
      } else if (abilityId === 'berserker_rage') {
        addFloatingText(320, 300, '¡Presiona E o Shift para Modo Ogro (Crit 100%)!', '#ef4444');
      } else if (abilityId === 'shadow_step') {
        addFloatingText(320, 300, '¡Presiona E o Shift para Dash Sombra!', '#c084fc');
      } else if (abilityId === 'vampiric_bite') {
        addFloatingText(320, 300, '¡Presiona E o Shift para Robar HP!', '#e11d48');
      }
      return; 
    }

    const freshStats = { ...INITIAL_STATS, hp: INITIAL_STATS.maxHp };
    setTotalScore(0);
    setPlayerWins(0);
    setOpponentWins(0);
    setGameState('PLAYING');
    
    // Trigger procedural assets
    loadFloorLevel(1, freshStats);
    
    // Push floating greeting
    addFloatingText(320, 240, '¡PRIMERA RONDA!', '#facc15');
    addFloatingText(320, 270, 'Usa WASD y ESPACIO', '#38bdf8');
    if (abilityId === 'impulse_break') {
      addFloatingText(320, 300, '¡Presiona E o Shift para Impulse Break!', '#4ade80');
    } else if (abilityId === 'furia_ogresca') {
      addFloatingText(320, 300, '¡Presiona E o Shift para la Furia Ogresca!', '#22c55e');
    } else if (abilityId === 'vampiric_slash') {
      addFloatingText(320, 300, '¡Presiona E/Shift para Murciélagos!', '#ef4444');
    } else if (abilityId === 'ice_cube') {
      addFloatingText(320, 300, '¡Presiona E/Shift para Prisión de Hielo!', '#06b6d4');
    }
  };

  /**
   * Sword Attack trigger
   */
  const triggerAttack = () => {
    if (isAttackingRef.current || attackCooldownRef.current > 0) return;
    
    const stats = statsLocalRef.current;
    if (stats.stamina < 22) {
      // No stamina sound indicator
      addFloatingText(
        playerXRef.current + 12,
        playerYRef.current - 10,
        '¡SINS ENERGÍA!',
        '#ef4444'
      );
      gameSound.playHitPlayer();
      return;
    }

    // Trigger slice swing sfx
    gameSound.playSwing();

    // Spend stamina and lock status
    isAttackingRef.current = true;
    attackTimerRef.current = attackMaxTime;
    attackCooldownRef.current = 14; // frame buffer before another swing

    // Subtract stamina in local reference and React hooks
    setPlayerStats(prev => {
      const nextSt = Math.max(0, prev.stamina - 22);
      return { ...prev, stamina: nextSt };
    });

    // Execute physical sword collision intersection sphere query
    executeAttackSweep();
  };

  /**
   * Triggers the chosen Active Ability "Impulse Break"
   */
  const triggerImpulseBreak = () => {
    if (gameState !== 'PLAYING') return;
    if (selectedAbility !== 'impulse_break') return;
    
    if (abilityCooldownFramesRef.current > 0) {
      // Cooldown floating indicator
      addFloatingText(
        playerXRef.current + 6,
        playerYRef.current - 15,
        `¡COOLDOWN: ${Math.ceil(abilityCooldownFramesRef.current / 60)}s!`,
        '#ef4444'
      );
      return;
    }

    // Play retro booster/swoosh synth
    gameSound.playPowerUp();

    // Trigger strong screen shake to emphasize propulsion
    shakeIntensityRef.current = 10;

    // Trigger floating feedback
    addFloatingText(
      playerXRef.current - 10,
      playerYRef.current - 25,
      '💥 ¡IMPULSE BREAK!',
      '#4ade80'
    );

    // Track direction vector of the propulsion
    let dashDirX = 0;
    let dashDirY = 0;

    if (keysPressedRef.current['KeyW'] || keysPressedRef.current['ArrowUp'] || virtualDirectionRef.current === 'up') dashDirY = -1;
    else if (keysPressedRef.current['KeyS'] || keysPressedRef.current['ArrowDown'] || virtualDirectionRef.current === 'down') dashDirY = 1;

    if (keysPressedRef.current['KeyA'] || keysPressedRef.current['ArrowLeft'] || virtualDirectionRef.current === 'left') dashDirX = -1;
    else if (keysPressedRef.current['KeyD'] || keysPressedRef.current['ArrowRight'] || virtualDirectionRef.current === 'right') dashDirX = 1;

    // Default to current facing direction if no movement keys are hold
    if (dashDirX === 0 && dashDirY === 0) {
      if (playerFacingRef.current === 'up') dashDirY = -1;
      else if (playerFacingRef.current === 'down') dashDirY = 1;
      else if (playerFacingRef.current === 'left') dashDirX = -1;
      else if (playerFacingRef.current === 'right') dashDirX = 1;
      else dashDirX = 1;
    }

    // Normalize diagonal vectors so physical distance remains equal in all directions
    if (dashDirX !== 0 && dashDirY !== 0) {
      dashDirX *= 0.7071;
      dashDirY *= 0.7071;
    }

    // Assign dash physics variables: extremely powerful but balanced slide (12 frames at 14 speed = 168 pixels)
    const DASH_SPEED = 14;
    playerDashDxRef.current = dashDirX * DASH_SPEED;
    playerDashDyRef.current = dashDirY * DASH_SPEED;
    playerDashTimerRef.current = 12;

    // Trigger 20 seconds cooldown frame counter (20 * 60 = 1200 frames)
    abilityCooldownFramesRef.current = 1200;
    setAbilityCooldown(20);

    // Spawn massive cloud explosion particles at launch point
    spawnSplatterParticles(playerXRef.current + 12, playerYRef.current + 12, '#22c55e', 20);
    spawnSplatterParticles(playerXRef.current + 12, playerYRef.current + 12, '#ffffff', 10);
  };

  /**
   * Triggers the chosen Active Ability "Furia Ogresca"
   */
  const triggerFuriaOgresca = () => {
    if (gameState !== 'PLAYING') return;
    if (selectedAbility !== 'furia_ogresca') return;
    
    if (abilityCooldownFramesRef.current > 0) {
      addFloatingText(
        playerXRef.current + 6,
        playerYRef.current - 15,
        `¡COOLDOWN: ${Math.ceil(abilityCooldownFramesRef.current / 60)}s!`,
        '#ef4444'
      );
      return;
    }

    gameSound.playPowerUp();
    shakeIntensityRef.current = 20;

    addFloatingText(
      playerXRef.current - 10,
      playerYRef.current - 35,
      '🧌 ¡MODO OGRO!',
      '#22c55e'
    );

    // 15 seconds duration = 900 frames
    ogreModeFramesRef.current = 900;

    // 30 seconds cooldown counter = 1800 frames
    abilityCooldownFramesRef.current = 1800;
    setAbilityCooldown(30);

    spawnSplatterParticles(playerXRef.current + 12, playerYRef.current + 12, '#22c55e', 40);
    spawnSplatterParticles(playerXRef.current + 12, playerYRef.current + 12, '#4ade80', 20);
  };

  /**
   * Triggers the chosen Active Ability "Bat Swarm"
   */
  const triggerBatSwarm = () => {
    if (gameState !== 'PLAYING') return;
    if (selectedAbility !== 'vampiric_slash') return;

    if (abilityCooldownFramesRef.current > 0) {
      addFloatingText(
        playerXRef.current + 6,
        playerYRef.current - 15,
        `¡COOLDOWN: ${Math.ceil(abilityCooldownFramesRef.current / 60)}s!`,
        '#ef4444'
      );
      return;
    }

    gameSound.playShoot();
    shakeIntensityRef.current = 10;
    
    // Launch bats
    for (let i = 0; i < 3; i++) {
        batsRef.current.push({
            id: `bat-${Date.now()}-${i}`,
            x: playerXRef.current + 12,
            y: playerYRef.current + 12,
            dmgTimer: 0,
            life: 600, // 10 seconds (60 frames/sec)
            targetId: null
        });
    }

    // Cooldown 20 seconds
    abilityCooldownFramesRef.current = 1200;
    setAbilityCooldown(20);

    spawnSplatterParticles(playerXRef.current + 12, playerYRef.current + 12, '#ef4444', 20);
  };

  /**
   * Triggers the chosen Active Ability "Ice Cube"
   */
  const triggerIceCube = () => {
    if (gameState !== 'PLAYING') return;
    if (selectedAbility !== 'ice_cube') return;

    if (abilityCooldownFramesRef.current > 0) {
      addFloatingText(
        playerXRef.current + 6,
        playerYRef.current - 15,
        `¡COOLDOWN: ${Math.ceil(abilityCooldownFramesRef.current / 60)}s!`,
        '#06b6d4'
      );
      return;
    }

    // Find the closest enemy
    let closestEnemy = null;
    let minDistance = Infinity;

    enemiesRef.current.forEach(enemy => {
      const dist = Math.hypot((enemy.x - playerXRef.current), (enemy.y - playerYRef.current));
      if (dist < minDistance) {
        minDistance = dist;
        closestEnemy = enemy;
      }
    });

    if (closestEnemy) {
      gameSound.playHitEnemy(); // You can use another sound if available
      shakeIntensityRef.current = 10;
      
      // Freeze for 8 seconds (8 * 60 = 480 frames)
      closestEnemy.frozenTimer = 480;

      addFloatingText(
        closestEnemy.x + closestEnemy.width / 2,
        closestEnemy.y - 15,
        '🧊 ¡CONGELADO!',
        '#06b6d4'
      );

      spawnSplatterParticles(closestEnemy.x + closestEnemy.width / 2, closestEnemy.y + closestEnemy.height / 2, '#06b6d4', 30);
      spawnSplatterParticles(closestEnemy.x + closestEnemy.width / 2, closestEnemy.y + closestEnemy.height / 2, '#bae6fd', 30);

      // Cooldown 20 seconds
      abilityCooldownFramesRef.current = 1200;
      setAbilityCooldown(20);
    } else {
       addFloatingText(
        playerXRef.current + 6,
        playerYRef.current - 15,
        '¡NO HAY ENEMIGOS!',
        '#06b6d4'
      );
    }
  };

  /**
   * Resolve hits for enemies inside weapon sweep directions
   */
  const executeAttackSweep = () => {
    const stats = statsLocalRef.current;
    const px = playerXRef.current;
    const py = playerYRef.current;
    const facing = playerFacingRef.current;

    // Define rectangular weapon bounding boxes relative to facing angles
    const isOgre = ogreModeFramesRef.current > 0;
    let attackBox = { x: px, y: py, width: isOgre ? 48 : 32, height: isOgre ? 48 : 32 };
    const scanRadius = isOgre ? TILE_SIZE + 24 : TILE_SIZE + 6;

    if (facing === 'right') {
      attackBox = { x: px + (isOgre ? 30 : 18), y: py - 10, width: scanRadius, height: isOgre ? 64 : 44 };
    } else if (facing === 'left') {
      attackBox = { x: px - scanRadius + 6, y: py - 10, width: scanRadius, height: isOgre ? 64 : 44 };
    } else if (facing === 'up') {
      attackBox = { x: px - 10, y: py - scanRadius + 6, width: isOgre ? 64 : 44, height: scanRadius };
    } else if (facing === 'down') {
      attackBox = { x: px - 10, y: py + (isOgre ? 30 : 18), width: isOgre ? 64 : 44, height: scanRadius };
    }

    // Check Chest cracks in visual overlap
    chestsRef.current.forEach(chest => {
      if (!chest.opened && rectCollision(attackBox, chest)) {
        openChestEntity(chest);
      }
    });

    // PvP real-time hit detection on friend's synchronized avatar coordinates
    if (isPvP1vs1Active && partyMembers.length > 0) {
      const opponent = partyMembers[0];
      if (opponent && opponent.partyX !== null && opponent.partyY !== null && opponent.partyFloor === floor) {
        const opBox = { x: opponent.partyX, y: opponent.partyY, width: 24, height: 26 };
        if (rectCollision(attackBox, opBox)) {
          const isCrit = Math.random() < 0.20;
          const baseDmg = isOgre ? stats.damage * 2 : stats.damage;
          let rawDmg = isCrit ? Math.floor(baseDmg * 1.7) : baseDmg;

          // Fairness: cap damage at 15% of opponent's max HP
          if (isPvP1vs1Active && opponent && opponent.pvpMaxHp) {
            rawDmg = Math.min(rawDmg, Math.floor(opponent.pvpMaxHp * 0.15));
          }
          const damageOutput = Math.max(1, rawDmg);
          
          if (profile?.partyId && user && Date.now() - lastPvpHitSentRef.current > 1000) {
            lastPvpHitSentRef.current = Date.now();
            addDoc(collection(db, 'chats', profile.partyId, 'messages'), {
              text: `[PVP_HIT]:${opponent.uid}:${damageOutput}`,
              senderId: user.uid,
              createdAt: Date.now()
            }).catch(err => console.error("Error committing PvP hit:", err));
          }
          
          gameSound.playHitEnemy();
          shakeIntensityRef.current = isCrit ? 10 : 5;
          
          spawnSplatterParticles(opponent.partyX + 12, opponent.partyY + 13, '#ef4444', 12);
          addFloatingText(opponent.partyX + 12, opponent.partyY - 10, isCrit ? `¡CRÍTICO -${damageOutput}!` : `-${damageOutput}`, isCrit ? '#f59e0b' : '#ef4444');
        }
      }
    }

    // Loop and smash active enemies
    const activeEnemies = [...enemiesRef.current];
    let hitCounter = 0;

    activeEnemies.forEach(enemy => {
      const enemyBox = { x: enemy.x, y: enemy.y, width: enemy.width, height: enemy.height };
      
      if (rectCollision(attackBox, enemyBox)) {
        // Critical hit dice roll (20% chance)
        const isCrit = Math.random() < 0.20;
        const baseDmg = isOgre ? stats.damage * 2 : stats.damage;
        const damageOutput = isCrit ? Math.floor(baseDmg * 1.7) : baseDmg;
        
        hitCounter++;

        // Decrease enemyHP
        enemy.hp -= damageOutput;
        
        // Play strike crunch
        gameSound.playHitEnemy();

        // Screen shake to emphasize direct metal power
        shakeIntensityRef.current = isCrit ? (isOgre ? 16 : 11) : (isOgre ? 10 : 6);

        // Apply physical recoil KNOCKBACK
        let pushX = 0;
        let pushY = 0;
        const pushForce = isOgre ? 36 : 14;
        if (facing === 'right') pushX = pushForce;
        else if (facing === 'left') pushX = -pushForce;
        else if (facing === 'up') pushY = -pushForce;
        else if (facing === 'down') pushY = pushForce;

        // Attempt pushback without flying through bricks
        const targetKnockX = enemy.x + pushX;
        const targetKnockY = enemy.y + pushY;
        if (!checkTileCollision(targetKnockX, enemy.y, enemy.width, enemy.height, gridRef.current)) {
          enemy.x = targetKnockX;
        }
        if (!checkTileCollision(enemy.x, targetKnockY, enemy.width, enemy.height, gridRef.current)) {
          enemy.y = targetKnockY;
        }

        // Spawn hit numbers text
        addFloatingText(
          enemy.x + enemy.width / 2, 
          enemy.y - 12, 
          `${damageOutput}${isCrit ? ' ¡CRÍTICO!' : ''}`, 
          isCrit ? '#facc15' : '#ef4444'
        );

        // Splat rich custom particle sparks
        const sparkColor = enemy.type === 'SLIME' ? '#4ade80' : enemy.type === 'GHOST' ? '#c084fc' : '#f4f4f5';
        spawnSplatterParticles(enemy.x + enemy.width / 2, enemy.y + enemy.height / 2, sparkColor, 12);

        // Check if dead
        if (enemy.hp <= 0) {
          processEnemyDefeat(enemy);
        }
      }
    });

    // If we hit anything, spawn slight sparkles around standard blade arc
    if (hitCounter > 0) {
      spawnSplatterParticles(px + 24, py + 16, '#ffffff', 5);
    }
  };

  /**
   * Action of cracking chest rewards open
   */
  const openChestEntity = (chest: Chest) => {
    chest.opened = true;
    gameSound.playChestOpen();
    addFloatingText(chest.x + 8, chest.y - 10, '¡COFRE ABIERTO!', '#fbbf24');
    
    // Spawn particles
    spawnSplatterParticles(chest.x + 10, chest.y + 10, '#ca8a04', 18);

    // Yield items based on type
    if (chest.type === 'gold' && chest.goldAmount) {
      // Throw physical bouncing coins
      const lootCount = Math.floor(Math.random() * 4) + 4;
      for (let i = 0; i < lootCount; i++) {
        coinsRef.current.push({
          id: `coin-drop-${Date.now()}-${i}-${Math.random()}`,
          x: chest.x + 6,
          y: chest.y + 6,
          width: 14,
          height: 14,
          value: Math.floor(Math.random() * 3) + 3,
          animFrame: Math.floor(Math.random() * 10),
          vy: -3 - Math.random() * 3, // upward initial bounce
          bounceCount: 0
        });
      }
    } 
    else if (chest.type === 'potion') {
      // Spawn floating health support bottle on the Floor
      potionsRef.current.push({
        id: `potion-drop-${Date.now()}`,
        x: chest.x + 4,
        y: chest.y + 4,
        width: 14,
        height: 16,
        type: Math.random() < 0.7 ? 'health' : 'stamina'
      });
      addFloatingText(chest.x + 8, chest.y + 20, '¡Poción curativa!', '#10b981');
    } 
    else {
      // Legendary Weapon upgrade shard directly absorbed!
      setPlayerStats(prev => {
        const nextDmg = prev.damage + 4;
        return { ...prev, damage: nextDmg };
      });
      addFloatingText(chest.x, chest.y - 25, '¡RUNA DE DAÑO! +4 ATAQUE', '#a78bfa');
      gameSound.playPowerUp();
    }
  };

  /**
   * Handles individual enemy defeat rewards, experiences, and level progression
   */
  const processEnemyDefeat = (enemy: Enemy) => {
    const stats = statsLocalRef.current;
    
    // Grant baseline score
    const points = enemy.pointsValue * floor;
    setTotalScore(prev => prev + points);

    // Vampire healing capability
    let vampHealText = '';
    if (stats.vampireRate > 0) {
      setPlayerStats(prev => {
        const healed = Math.min(prev.maxHp, prev.hp + stats.vampireRate);
        return { ...prev, hp: healed };
      });
      vampHealText = ` (+${stats.vampireRate} HP)`;
    }

    addFloatingText(
      enemy.x + enemy.width / 4, 
      enemy.y - 30, 
      `+${enemy.pointsValue} PTS${vampHealText}`, 
      '#22c55e'
    );

    // Throw physical coin loot
    const coinLoot = enemy.goldValue;
    if (coinLoot > 0) {
      coinsRef.current.push({
        id: `coin-m-drop-${Date.now()}-${Math.random()}`,
        x: enemy.x + enemy.width / 4,
        y: enemy.y + enemy.height / 4,
        width: 14,
        height: 14,
        value: coinLoot,
        animFrame: Math.floor(Math.random() * 20),
        vy: -2 - Math.random() * 2,
        bounceCount: 0
      });
    }

    // Grant Experience points
    const earnedExp = Math.floor(enemy.pointsValue / 3) + floor * 2;
    setPlayerStats(prev => {
      let nextExp = prev.exp + earnedExp;
      let nextLevel = prev.level;
      let nextNextExp = prev.nextLevelExp;
      let hpMax = prev.maxHp;
      let hpCur = prev.hp;
      let dmg = prev.damage;
      let upgraded = false;

      // Handle LEVEL UP trigger
      if (nextExp >= nextNextExp) {
        nextLevel++;
        nextExp = nextExp - nextNextExp;
        nextNextExp = Math.floor(nextNextExp * 1.5);
        hpMax += 20; // 20 units increase in Max HP
        hpCur = hpMax; // heal to full
        dmg += 3; // +3 damage base
        upgraded = true;
      }

      if (upgraded) {
        // Trigger triumph sfx
        setTimeout(() => {
          gameSound.playLevelUp();
        }, 80);
        
        // Push flying Level text
        addFloatingText(playerXRef.current + 12, playerYRef.current - 25, '¡SUBES DE NIVEL!', '#facc15');
        addFloatingText(playerXRef.current + 12, playerYRef.current - 45, `Nivel ${nextLevel} ¡Poderes aumentados!`, '#ffffff');
        
        // Spawn glorious level up golden circles
        spawnSplatterParticles(playerXRef.current + 12, playerYRef.current + 12, '#fbbf24', 28);
      }

      return {
        ...prev,
        level: nextLevel,
        exp: nextExp,
        nextLevelExp: nextNextExp,
        maxHp: hpMax,
        hp: hpCur,
        damage: dmg,
        stamina: prev.maxStamina // fully restore energy stamina
      };
    });

    // Splat death dust
    spawnSplatterParticles(enemy.x + enemy.width / 2, enemy.y + enemy.height / 2, '#71717a', 15);

    // Add persistent pixelated blood splatter on the floor
    const splatCount = 8 + Math.floor(Math.random() * 8); // 8-15 pixel blocks per splat
    const splatPoints: { dx: number; dy: number; size: number; color: string }[] = [];
    const bloodColors = ['#5c0606', '#7f1d1d', '#991b1b', '#b91c1c', '#dc2626', '#1a0505'];
    
    for (let i = 0; i < splatCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const distance = Math.pow(Math.random(), 1.5) * 14; 
      const dx = Math.cos(angle) * distance;
      const dy = Math.sin(angle) * distance;
      const size = 1.5 + Math.random() * 2.5; // 1.5 to 4 pixels square size
      const pointsColor = bloodColors[Math.floor(Math.random() * bloodColors.length)];
      splatPoints.push({ dx, dy, size, color: pointsColor });
    }

    bloodSplatsRef.current.push({
      x: enemy.x + enemy.width / 2,
      y: enemy.y + enemy.height / 2,
      points: splatPoints
    });

    // Remove the dead monster from the active registers
    enemiesRef.current = enemiesRef.current.filter(e => e.id !== enemy.id);

    // If the boss WAS killed, spawn a celebratory chest with legendary loot on the coordinates
    if (enemy.type === 'BOSS_GOLEM') {
      chestsRef.current.push({
        id: `golem-chest-legendary`,
        x: enemy.x + 8,
        y: enemy.y + 8,
        width: 24,
        height: 24,
        opened: false,
        type: 'gold',
        goldAmount: 90 + floor * 30
      });
      
      // Spawn two portals to offer double exit paths
      portalRef.current.active = true;
      addFloatingText(enemy.x + 10, enemy.y - 20, '¡Jefe Derrotado! El portal está abierto', '#38bdf8');
    }

    if (enemy.type === 'PVP_BOT') {
      gameSound.playLevelUp();
      setPlayerWins(prev => {
        const nw = prev + 1;
        if (nw >= 2) {
          setTimeout(() => setGameState('VICTORY'), 1500);
          addFloatingText(320, 240, '¡HAS GANADO LA PARTIDA!', '#facc15');
        } else {
          setTimeout(() => resetRound(), 2500);
          addFloatingText(320, 240, '¡HAS GANADO LA RONDA!', '#4ade80');
        }
        return nw;
      });
    }

    // Check if portal should be activated on killing remaining enemies
    // In ordinary levels, we must defeat all skeletons and spirits or at least 70% of mobs
    const activeThreatsCount = enemiesRef.current.filter(e => e.type !== 'SLIME').length;
    if (activeThreatsCount === 0 && enemiesRef.current.length <= 1) {
      if (!portalRef.current.active) {
        portalRef.current.active = true;
        // chime notification help text
        addFloatingText(portalRef.current.x, portalRef.current.y - 20, '¡PORTAL ACTIVADO!', '#38bdf8');
      }
    }
  };

  /**
   * Spawn circular array of visual velocity particles
   */
  const spawnSplatterParticles = (x: number, y: number, color: string, count: number) => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speedValue = 1 + Math.random() * 4;
      const maxLife = 15 + Math.floor(Math.random() * 20);
      particlesRef.current.push({
        id: `part-${Date.now()}-${i}-${Math.random()}`,
        x,
        y,
        vx: Math.cos(angle) * speedValue,
        vy: Math.sin(angle) * speedValue,
        color,
        size: 2 + Math.random() * 3,
        alpha: 1,
        life: maxLife,
        maxLife
      });
    }
  };

  /**
   * Safe floating damage visual text
   */
  const addFloatingText = (x: number, y: number, text: string, color: string) => {
    floatingTextsRef.current.push({
      id: `text-${Date.now()}-${Math.random()}`,
      x,
      y,
      text,
      color,
      alpha: 1,
      vy: 1.2, // speed of rising
      life: 55 // frames
    });
  };

  /**
   * Main game physics, AI systems, coordinates ticks
   */
  const updateGameTick = () => {
    const stats = statsLocalRef.current;
    frameCounterRef.current++;

    // Decrement active ability cooldown frame counter securely
    if (abilityCooldownFramesRef.current > 0) {
      abilityCooldownFramesRef.current--;
      if (abilityCooldownFramesRef.current <= 0) {
        setAbilityCooldown(0);
      } else if (abilityCooldownFramesRef.current % 15 === 0) {
        // Smoothly update the reactive timer state every 1/4 second
        setAbilityCooldown(Math.ceil(abilityCooldownFramesRef.current / 60));
      }
    }

    if (ogreModeFramesRef.current > 0) {
      ogreModeFramesRef.current--;
      if (ogreModeFramesRef.current === 0) {
        addFloatingText(playerXRef.current + 12, playerYRef.current - 15, '¡FIN MODO OGRO!', '#ef4444');
      }
    }

    // 1. Decelerate screen shake values
    if (shakeIntensityRef.current > 0) {
      shakeIntensityRef.current -= 0.6;
      if (shakeIntensityRef.current < 0) shakeIntensityRef.current = 0;
    }

    // 2. Decrement attack animation timer
    if (isAttackingRef.current) {
      attackTimerRef.current--;
      if (attackTimerRef.current <= 0) {
        isAttackingRef.current = false;
      }
    }
    if (attackCooldownRef.current > 0) {
      attackCooldownRef.current--;
    }

    // 3. Regen player stamina
    if (stats.stamina < stats.maxStamina && !isAttackingRef.current) {
      setPlayerStats(prev => {
        const nextSt = Math.min(prev.maxStamina, prev.stamina + prev.staminaRegen);
        return { ...prev, stamina: nextSt };
      });
    }

    // 4. Player moving tick
    let dx = 0;
    let dy = 0;

    if (playerDashTimerRef.current > 0) {
      playerDashTimerRef.current--;
      dx = playerDashDxRef.current;
      dy = playerDashDyRef.current;
      
      // Spawn magic trailing sparks as the knight dashes!
      if (frameCounterRef.current % 2 === 0) {
        spawnSplatterParticles(playerXRef.current + 12, playerYRef.current + 12, '#22c55e', 2);
        spawnSplatterParticles(playerXRef.current + 12, playerYRef.current + 12, '#ffffff', 1);
      }
    } else {
      // Read Keyboard structures
      if (keysPressedRef.current['KeyW'] || keysPressedRef.current['ArrowUp']) {
        dy = -stats.speed;
        playerFacingRef.current = 'up';
      } else if (keysPressedRef.current['KeyS'] || keysPressedRef.current['ArrowDown']) {
        dy = stats.speed;
        playerFacingRef.current = 'down';
      }

      if (keysPressedRef.current['KeyA'] || keysPressedRef.current['ArrowLeft']) {
        dx = -stats.speed;
        playerFacingRef.current = 'left';
      } else if (keysPressedRef.current['KeyD'] || keysPressedRef.current['ArrowRight']) {
        dx = stats.speed;
        playerFacingRef.current = 'right';
      }

      // Read Mobile VirtualPad triggers
      if (virtualDirectionRef.current) {
        const vDir = virtualDirectionRef.current;
        if (vDir === 'up') { dy = -stats.speed; playerFacingRef.current = 'up'; }
        else if (vDir === 'down') { dy = stats.speed; playerFacingRef.current = 'down'; }
        else if (vDir === 'left') { dx = -stats.speed; playerFacingRef.current = 'left'; }
        else if (vDir === 'right') { dx = stats.speed; playerFacingRef.current = 'right'; }
      }

      // Normalize diagonal speed to avoid speed hack
      if (dx !== 0 && dy !== 0) {
        dx *= 0.7071;
        dy *= 0.7071;
      }
    }

    // Apply movement check with sliding wall bounds
    const px = playerXRef.current;
    const py = playerYRef.current;
    const pw = playerWRef.current;
    const ph = playerHRef.current;

    if (dx !== 0) {
      const targetX = px + dx;
      if (!checkTileCollision(targetX, py, pw, ph, gridRef.current)) {
        playerXRef.current = targetX;
      }
    }
    if (dy !== 0) {
      const targetY = py + dy;
      if (!checkTileCollision(px, targetY, pw, ph, gridRef.current)) {
        playerYRef.current = targetY;
      }
    }

    // Decrement player damage flash red cooldown
    if (playerHurtCooldownRef.current > 0) {
      playerHurtCooldownRef.current--;
    }

    // Sync current position to Firestore if user has a party and party position sync is active
    if (user && profile?.partyId && (profile.isPartySync || isPvP1vs1Active)) {
      const now = Date.now();
      if (now - lastPositionUploadTimeRef.current > 250) {
        if (
          playerXRef.current !== lastUploadedXRef.current ||
          playerYRef.current !== lastUploadedYRef.current ||
          floor !== lastUploadedFloorRef.current ||
          playerFacingRef.current !== lastUploadedFacingRef.current
        ) {
          lastPositionUploadTimeRef.current = now;
          lastUploadedXRef.current = playerXRef.current;
          lastUploadedYRef.current = playerYRef.current;
          lastUploadedFloorRef.current = floor;
          lastUploadedFacingRef.current = playerFacingRef.current;

          setDoc(doc(db, 'users', user.uid), {
            partyX: playerXRef.current,
            partyY: playerYRef.current,
            partyFloor: floor,
            partyFacing: playerFacingRef.current,
            updatedAt: now
          }, { merge: true }).catch(err => {
            console.error("Error syncing party coordinates:", err);
          });
        }
      }
    }

    // 5. Update floating coins and bouncing loot
    coinsRef.current.forEach(coin => {
      // apply gravity vertical bounce effect to coin dropping
      coin.y += coin.vy;
      coin.vy += 0.25; // gravity pull

      const row = Math.floor(coin.y / TILE_SIZE);
      const col = Math.floor(coin.x / TILE_SIZE);
      
      // Bounce off floors
      if (coin.vy > 0 && gridRef.current[row] && gridRef.current[row][col] === TILE_WALL) {
        coin.vy = -coin.vy * 0.55; // bounce decay
        coin.bounceCount++;
        if (coin.bounceCount > 2) {
          coin.vy = 0; // stop bouncing vertical
        }
      }

      // Check collision pick up
      const coinBox = { x: coin.x, y: coin.y, width: coin.width, height: coin.height };
      const playerBox = { x: playerXRef.current, y: playerYRef.current, width: pw, height: ph };

      if (rectCollision(coinBox, playerBox)) {
        // Collect coin
        gameSound.playCoin();
        addFloatingText(coin.x, coin.y - 10, `+${coin.value} Oro`, '#eab308');
        
        setPlayerStats(prev => {
          const nextGold = prev.gold + coin.value;
          return { ...prev, gold: nextGold };
        });

        spawnSplatterParticles(coin.x + 7, coin.y + 7, '#facc15', 6);
        // label deleted coin
        coin.value = 0;
      }
    });
    // Filter collected coins
    coinsRef.current = coinsRef.current.filter(c => c.value > 0);

    // 6. Update Potion consumption overlapping
    potionsRef.current.forEach(pot => {
      const potBox = { x: pot.x, y: pot.y, width: pot.width, height: pot.height };
      const playerBox = { x: playerXRef.current, y: playerYRef.current, width: pw, height: ph };

      if (rectCollision(potBox, playerBox)) {
        gameSound.playPowerUp();
        
        if (pot.type === 'health') {
          setPlayerStats(prev => {
            const restored = Math.min(prev.maxHp, prev.hp + 40);
            return { ...prev, hp: restored };
          });
          addFloatingText(pot.x, pot.y - 12, '+40 VIDA', '#f43f5e');
          spawnSplatterParticles(pot.x + 6, pot.y + 6, '#ef4444', 10);
        } else {
          setPlayerStats(prev => {
            const restored = Math.min(prev.maxStamina, prev.stamina + 50);
            return { ...prev, stamina: restored };
          });
          addFloatingText(pot.x, pot.y - 12, '+50 ENERGÍA', '#10b981');
          spawnSplatterParticles(pot.x + 6, pot.y + 6, '#10b981', 10);
        }

        // consume bottle
        pot.id = 'USED';
      }
    });
    potionsRef.current = potionsRef.current.filter(p => p.id !== 'USED');

    // 7. Check Spike Traps hazard
    trapsRef.current.forEach(trap => {
      trap.timer++;
      const currentTick = trap.timer % 130;

      if (currentTick < 50) {
        trap.state = 'inactive';
      } else if (currentTick < 90) {
        trap.state = 'warning';
      } else {
        trap.state = 'active';
      }

      // If active spikes are up, check lethal collision
      if (trap.state === 'active') {
        const trapBox = { x: trap.x, y: trap.y, width: 24, height: 24 };
        const playerBox = { x: playerXRef.current, y: playerYRef.current, width: pw, height: ph };

        if (rectCollision(trapBox, playerBox) && playerHurtCooldownRef.current === 0) {
          inflictDamageOnPlayer(trap.damage, '¡Espinas!');
        }
      }
    });

    // 8. Update Boss Rock/Boulders Projectiles
    bossBouldersRef.current.forEach(boulder => {
      boulder.x += boulder.vx;
      boulder.y += boulder.vy;
      boulder.life--;

      // Check wall collision
      const isWallHit = checkTileCollision(
        boulder.x - boulder.radius,
        boulder.y - boulder.radius,
        boulder.radius * 2,
        boulder.radius * 2,
        gridRef.current
      );

      // Check player hit
      const playerBox = { x: playerXRef.current, y: playerYRef.current, width: pw, height: ph };
      const boulderBox = { 
        x: boulder.x - boulder.radius, 
        y: boulder.y - boulder.radius, 
        width: boulder.radius * 2, 
        height: boulder.radius * 2 
      };

      let damageCaused = false;
      if (rectCollision(boulderBox, playerBox)) {
        if (playerHurtCooldownRef.current === 0) {
          inflictDamageOnPlayer(15 + floor * 2, '¡Bólido de piedra!');
          damageCaused = true;
        }
      }

      if (isWallHit || boulder.life <= 0 || damageCaused) {
        // explode bullet
        spawnSplatterParticles(boulder.x, boulder.y, '#52525b', 8);
        boulder.life = -1; // destroy tag
      }
    });
    bossBouldersRef.current = bossBouldersRef.current.filter(b => b.life > 0);

    // 9. Update Enemies movement AI & bounding checks
    enemiesRef.current.forEach(enemy => {
      enemy.animTimer++;
      
      if (enemy.frozenTimer && enemy.frozenTimer > 0) {
        enemy.frozenTimer--;
        return; // Skip AI and movement logic entirely!
      }

      const distToPlayer = Math.hypot(
        (playerXRef.current + pw/2) - (enemy.x + enemy.width/2),
        (playerYRef.current + ph/2) - (enemy.y + enemy.height/2)
      );

      enemy.facing = (playerXRef.current < enemy.x) ? 'left' : 'right';

      // Behavior routing
      if (enemy.type === 'BOSS_GOLEM') {
        processGolemBossAI(enemy, distToPlayer);
      } 
      else if (enemy.type === 'GHOST') {
        // Flocking behavior & ability usage
        const perceptionRadius = 100;
        let separationX = 0, separationY = 0;
        let alignmentX = 0, alignmentY = 0;
        let cohesionX = 0, cohesionY = 0;
        let ghostCount = 0;

        enemiesRef.current.forEach(other => {
          if (other !== enemy && other.type === 'GHOST' && other.hp > 0 && (!other.frozenTimer || other.frozenTimer <= 0)) {
            const distToOther = Math.hypot(enemy.x - other.x, enemy.y - other.y);
            if (distToOther > 0 && distToOther < perceptionRadius) {
              separationX += (enemy.x - other.x) / distToOther;
              separationY += (enemy.y - other.y) / distToOther;
              
              const otherAngle = Math.atan2(
                playerYRef.current - other.y,
                playerXRef.current - other.x
              );
              alignmentX += Math.cos(otherAngle);
              alignmentY += Math.sin(otherAngle);

              cohesionX += other.x;
              cohesionY += other.y;
              ghostCount++;
            }
          }
        });

        let moveX = 0;
        let moveY = 0;

        let ghostAggro = gameMode === 'ARENA_BOTS' ? 2000 : 350;

        if (distToPlayer < ghostAggro) {
           const seekX = playerXRef.current - enemy.x;
           const seekY = playerYRef.current - enemy.y;
           const seekLen = Math.hypot(seekX, seekY);
           if (seekLen > 0) {
             moveX += (seekX / seekLen) * 1.5;
             moveY += (seekY / seekLen) * 1.5;
           }

           if (!enemy.abilityCooldown) enemy.abilityCooldown = Math.floor(Math.random() * 120); // offset initial cooldowns
           if (enemy.abilityCooldown > 0) enemy.abilityCooldown--;

           // Ghostly Ethereal Dash
           if (distToPlayer < 180 && distToPlayer > 60 && enemy.abilityCooldown <= 0) {
              enemy.x += (seekX / seekLen) * 60;
              enemy.y += (seekY / seekLen) * 60;
              enemy.abilityCooldown = 240; // 4 seconds cooldown
              
              spawnSplatterParticles(enemy.x + enemy.width/2, enemy.y + enemy.height/2, '#c084fc', 20);
              spawnSplatterParticles(enemy.x + enemy.width/2, enemy.y + enemy.height/2, '#ffffff', 10);
           }
        }

        if (ghostCount > 0) {
           alignmentX /= ghostCount;
           alignmentY /= ghostCount;
           cohesionX = (cohesionX / ghostCount) - enemy.x;
           cohesionY = (cohesionY / ghostCount) - enemy.y;
           const cohLen = Math.hypot(cohesionX, cohesionY);
           if (cohLen > 0) {
             cohesionX /= cohLen;
             cohesionY /= cohLen;
           }

           // Weights for flocking
           moveX += (separationX * 2.5) + (alignmentX * 0.8) + (cohesionX * 0.5);
           moveY += (separationY * 2.5) + (alignmentY * 0.8) + (cohesionY * 0.5);
        }

        const moveLen = Math.hypot(moveX, moveY);
        if (moveLen > 0) {
          enemy.x += (moveX / moveLen) * enemy.speed;
          enemy.y += (moveY / moveLen) * enemy.speed;
        }
      } 
      else {
        // AI Pathfinding logic
        let aggroDist = (enemy.type === 'PVP_BOT' || gameMode === 'ARENA_BOTS') ? 2000 : 250;
        if (distToPlayer < aggroDist) {
          let stepX = 0;
          let stepY = 0;

          if (enemy.type === 'SKELETON') {
            // Skeletons exhibit quick sprint charge periodic loops
            const cycle = enemy.animTimer % 90;
            if (cycle < 45) {
              const moveAngle = Math.atan2( playerYRef.current - enemy.y, playerXRef.current - enemy.x );
              stepX = Math.cos(moveAngle) * (enemy.speed * 1.5);
              stepY = Math.sin(moveAngle) * (enemy.speed * 1.5);
            }
          } else if (enemy.type === 'PVP_BOT') {
            // PVP bot tries to get close and swing like a real player
            const cycle = enemy.animTimer % 60;
            const moveAngle = Math.atan2( playerYRef.current - enemy.y, playerXRef.current - enemy.x );
            if (cycle < 45) {
              stepX = Math.cos(moveAngle) * enemy.speed;
              stepY = Math.sin(moveAngle) * enemy.speed;
            } else {
              // Swing dash forward aggressively (the attack phase)!
              stepX = Math.cos(moveAngle) * (enemy.speed * 2.5);
              stepY = Math.sin(moveAngle) * (enemy.speed * 2.5);
            }
          } else {
            // Slime jump-hop pattern
            const jumpCycle = enemy.animTimer % 50;
            if (jumpCycle > 25) {
              const moveAngle = Math.atan2(
                playerYRef.current - enemy.y,
                playerXRef.current - enemy.x
              );
              stepX = Math.cos(moveAngle) * enemy.speed;
              stepY = Math.sin(moveAngle) * enemy.speed;
            }
          }

          // Move with stone obstacle slide resolutions
          if (stepX !== 0) {
            const tempX = enemy.x + stepX;
            if (!checkTileCollision(tempX, enemy.y, enemy.width, enemy.height, gridRef.current)) {
              enemy.x = tempX;
            }
          }
          if (stepY !== 0) {
            const tempY = enemy.y + stepY;
            if (!checkTileCollision(enemy.x, tempY, enemy.width, enemy.height, gridRef.current)) {
              enemy.y = tempY;
            }
          }
        }
      }

      // Check collision touching the Player Knight
      const enemyBox = { x: enemy.x, y: enemy.y, width: enemy.width, height: enemy.height };
      const playerBox = { x: playerXRef.current, y: playerYRef.current, width: pw, height: ph };

      if (rectCollision(enemyBox, playerBox) && playerHurtCooldownRef.current === 0) {
        inflictDamageOnPlayer(enemy.damage, enemy.name);
      }
    });

    // 10. Check Portal Entrance crossing
    const portalBox = { 
      x: portalRef.current.x, 
      y: portalRef.current.y, 
      width: portalRef.current.width, 
      height: portalRef.current.height 
    };
    const playerBox = { x: playerXRef.current, y: playerYRef.current, width: pw, height: ph };

    if (portalRef.current.active && rectCollision(portalBox, playerBox)) {
      // Trigger Floor victory complete! Go to the upgrades Shop
      gameSound.playLevelUp();
      setTotalScore(prev => prev + floor * 250); // bonus 250 * floor
      setGameState('SHOP');
    }

    // 11. Update particles physics
    particlesRef.current.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.life--;
      p.alpha = p.life / p.maxLife;
    });
    particlesRef.current = particlesRef.current.filter(p => p.life > 0);

    // 12.5 Update Bats physics and targeting
    batsRef.current.forEach(bat => {
        bat.life--;
        // Find closest target
        if (!bat.targetId || !enemiesRef.current.find(e => e.id === bat.targetId && e.hp > 0)) {
            let closest = null;
            let minDist = Infinity;
            enemiesRef.current.forEach(e => {
                if (e.hp > 0) {
                    const dist = Math.hypot(e.x - bat.x, e.y - bat.y);
                    if (dist < minDist) {
                        minDist = dist;
                        closest = e;
                    }
                }
            });
            bat.targetId = closest ? closest.id : null;
        }

        // Move to target
        if (bat.targetId) {
            const target = enemiesRef.current.find(e => e.id === bat.targetId);
            if (target) {
                const angle = Math.atan2((target.y + target.height / 2) - bat.y, (target.x + target.width / 2) - bat.x);
                bat.x += Math.cos(angle) * 3;
                bat.y += Math.sin(angle) * 3;

                // Damage target if close enough
                const distToTarget = Math.hypot((target.x + target.width / 2) - bat.x, (target.y + target.height / 2) - bat.y);
                if (distToTarget < 20) {
                    bat.dmgTimer++;
                    if (bat.dmgTimer >= 60) {
                        bat.dmgTimer = 0;
                        target.hp -= 5;
                        target.flashFrames = 10;
                        target.flashColor = '#ef4444';
                        addFloatingText(target.x + target.width / 2, target.y - 15, '-5', '#ef4444');
                        if (target.hp <= 0) {
                            processEnemyDefeat(target);
                        }
                    }
                }
            }
        } else {
            // Circle player if no target
            const angle = frameCounterRef.current * 0.05 + parseInt(bat.id.slice(-1)) * Math.PI * 0.6;
            bat.x += (playerXRef.current + Math.cos(angle) * 40 - bat.x) * 0.05;
            bat.y += (playerYRef.current + Math.sin(angle) * 40 - bat.y) * 0.05;
        }
    });

    batsRef.current = batsRef.current.filter(b => b.life > 0);

    // 13. Update floating texts
    floatingTextsRef.current.forEach(t => {
      t.y -= t.vy;
      t.life--;
      t.alpha = t.life / 55;
    });
    floatingTextsRef.current = floatingTextsRef.current.filter(t => t.life > 0);
  };

  /**
   * Stone Golem Boss complex fighting patterns
   */
  const processGolemBossAI = (enemy: Enemy, distToPlayer: number) => {
    enemy.stateTimer--;

    // Statically enraged state if HP is less than 40%
    const isEnraged = enemy.hp < (enemy.maxHp * 0.4);
    if (isEnraged && !bossEnraged) {
      setBossEnraged(true);
      // enemy.speed = 1.9; // speed increase
      addFloatingText(enemy.x, enemy.y - 15, '¡GÓLEM ENFURECIDO!', '#ef4444');
      spawnSplatterParticles(enemy.x + enemy.width/2, enemy.y + enemy.height/2, '#ef4444', 20);
    }

    if (enemy.state === 'idle') {
      if (enemy.stateTimer <= 0) {
        // Roll random behavior: Shoots, Charges, or Chases
        const dice = Math.random();
        if (dice < 0.4) {
          // Shoot boulder
          enemy.state = 'cooldown'; // shooting state
          enemy.stateTimer = 50;
          
          // Throw bullet towards the Knight
          const angle = Math.atan2(
            playerYRef.current - enemy.y,
            playerXRef.current - enemy.x
          );
          
          bossBouldersRef.current.push({
            id: `rock-${Date.now()}`,
            x: enemy.x + enemy.width / 2,
            y: enemy.y + enemy.height / 2,
            vx: Math.cos(angle) * 5.5,
            vy: Math.sin(angle) * 5.5,
            radius: 8,
            life: 180 // frames limit
          });

          addFloatingText(enemy.x + 8, enemy.y - 12, '¡LANZA ROCA!', '#cbd5e1');
          gameSound.playHitPlayer();
        } 
        else if (dice < 0.7 && distToPlayer < 240) {
          // Charge directly towards player's coordinates
          enemy.state = 'golem_charge';
          enemy.stateTimer = 65;
          enemy.targetX = playerXRef.current;
          enemy.targetY = playerYRef.current;
          addFloatingText(enemy.x + 8, enemy.y - 15, '¡EMBESTIDA!', '#f59e0b');
        } 
        else {
          // Standard chase player
          enemy.state = 'chasing';
          enemy.stateTimer = 80;
        }
      }
    } 
    else if (enemy.state === 'golem_charge' && enemy.targetX !== undefined && enemy.targetY !== undefined) {
      // Rapid dash rush
      const angle = Math.atan2(
        enemy.targetY - enemy.y,
        enemy.targetX - enemy.x
      );
      
      const chargeSpeed = enemy.speed * (isEnraged ? 3.0 : 2.2);
      const stepX = Math.cos(angle) * chargeSpeed;
      const stepY = Math.sin(angle) * chargeSpeed;

      const hitWallX = checkTileCollision(enemy.x + stepX, enemy.y, enemy.width, enemy.height, gridRef.current);
      const hitWallY = checkTileCollision(enemy.x, enemy.y + stepY, enemy.width, enemy.height, gridRef.current);

      if (!hitWallX) enemy.x += stepX;
      if (!hitWallY) enemy.y += stepY;

      // if ran into wall, stop charge, shake screen and stun boss
      if (hitWallX || hitWallY || enemy.stateTimer <= 0) {
        enemy.state = 'idle';
        enemy.stateTimer = isEnraged ? 25 : 50; // less recovery if angry
        shakeIntensityRef.current = 14; // heavy shake
        gameSound.playHitEnemy();
        addFloatingText(enemy.x + 8, enemy.y - 12, '¡ATURDIDO!', '#fbbf24');
        spawnSplatterParticles(enemy.x + enemy.width/2, enemy.y + enemy.height/2, '#71717a', 14);
      }
    } 
    else {
      // Chase movement step
      const stepX = playerXRef.current < enemy.x ? -enemy.speed : enemy.speed;
      const stepY = playerYRef.current < enemy.y ? -enemy.speed : enemy.speed;

      if (!checkTileCollision(enemy.x + stepX, enemy.y, enemy.width, enemy.height, gridRef.current)) {
        enemy.x += stepX;
      }
      if (!checkTileCollision(enemy.x, enemy.y + stepY, enemy.width, enemy.height, gridRef.current)) {
        enemy.y += stepY;
      }

      if (enemy.stateTimer <= 0) {
        enemy.state = 'idle';
        enemy.stateTimer = 15;
      }
    }
  };

  const resetRound = () => {
    const stats = statsLocalRef.current;
    loadFloorLevel(floor + 1, { ...stats, hp: stats.maxHp });
    addFloatingText(320, 240, '¡SIGUIENTE RONDA!', '#facc15');
  };

  /**
   * Safe damage application on Player Knight
   */
  const inflictDamageOnPlayer = (rawDamage: number, sourceName: string) => {
    const stats = statsLocalRef.current;
    if (stats.hp <= 0) return; // Prevent double jeopardy!

    // Defense mitigation formulas block
    // mitigates flat damage value out by a ratio
    const mitigation = stats.defense / (stats.defense + 15); // e.g. 2/(17) is ~11% reduction
    const absorbed = Math.max(1, Math.round(rawDamage * (1 - mitigation)));

    setPlayerStats(prev => {
      const remainingHp = Math.max(0, prev.hp - absorbed);
      return { ...prev, hp: remainingHp };
    });

    gameSound.playHitPlayer();
    
    playerHurtCooldownRef.current = 40; // 40 frame immunity buffer
    shakeIntensityRef.current = 10; // dramatic shake

    // Red damage particles splatter
    spawnSplatterParticles(playerXRef.current + 12, playerYRef.current + 12, '#dc2626', 15);

    addFloatingText(
      playerXRef.current + 12, 
      playerYRef.current - 12, 
      `-${absorbed} HP (${sourceName})`, 
      '#f43f5e'
    );

    // Apply pushback away from hurt source to prevent sticking
    let pushBackAngle = Math.random() * Math.PI * 2;
    const recoilX = playerXRef.current + Math.cos(pushBackAngle) * 16;
    const recoilY = playerYRef.current + Math.sin(pushBackAngle) * 16;
    
    if (!checkTileCollision(recoilX, playerYRef.current, playerWRef.current, playerHRef.current, gridRef.current)) {
      playerXRef.current = recoilX;
    }
    if (!checkTileCollision(playerXRef.current, recoilY, playerWRef.current, playerHRef.current, gridRef.current)) {
      playerYRef.current = recoilY;
    }

    // Check player death / round lost
    if (stats.hp - absorbed <= 0) {
      gameSound.playGameOver();
      
      // If we are playing PVP
      const isPvp = enemiesRef.current.some(e => e.type === 'PVP_BOT');
      if (isPvp) {
        setPlayerStats(prev => ({ ...prev, hp: 0 }));
        setOpponentWins(prev => {
          const nw = prev + 1;
          if (nw >= 2) {
             setTimeout(() => {
               gameSound.stopMusic();
               setGameState('GAMEOVER');
             }, 1500);
             addFloatingText(320, 240, '¡EL RIVAL GANA LA PARTIDA!', '#ef4444');
          } else {
             setTimeout(() => resetRound(), 2500);
             addFloatingText(320, 240, '¡RIVAL GANA LA RONDA!', '#ef4444');
          }
          return nw;
        });
      } else {
        gameSound.stopMusic();
        setGameState('GAMEOVER');
        
        // Persist final ranking score
        const finalScoreCalculated = totalScore + (stats.level * 100);
        saveHighScore(finalScoreCalculated, floor);
      }
    }
  };

  /**
   * Principal draw frame handler
   */
  const renderCanvasGraphics = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Apply viewport camera shake translation
    ctx.save();
    if (shakeIntensityRef.current > 0) {
      const shakeX = (Math.random() - 0.5) * shakeIntensityRef.current;
      const shakeY = (Math.random() - 0.5) * shakeIntensityRef.current;
      ctx.translate(shakeX, shakeY);
    }

    // Clear Screen context
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // 1. Draw tile board grid
    const grid = gridRef.current;
    for (let r = 0; r < ROWS; r++) {
      if (!grid[r]) continue;
      for (let c = 0; c < COLS; c++) {
        const tile = grid[r][c];
        drawTile(ctx, tile, c * TILE_SIZE, r * TILE_SIZE, frameCounterRef.current, r, c);
      }
    }

    // 1.5 Draw persistent pixelated blood splatters on the floor
    bloodSplatsRef.current.forEach(splat => {
      splat.points.forEach(pt => {
        ctx.fillStyle = pt.color;
        ctx.fillRect(splat.x + pt.dx, splat.y + pt.dy, pt.size, pt.size);
      });
    });

    // 2. Draw Spike traps
    trapsRef.current.forEach(trap => {
      drawTrap(ctx, trap);
    });

    // 3. Draw Gate Exit Portal
    drawPortalGate(ctx, portalRef.current, frameCounterRef.current);

    // 4. Draw spinning Loot Coins
    coinsRef.current.forEach(coin => {
      drawCoin(ctx, coin, frameCounterRef.current);
    });

    // 5. Draw Chests
    chestsRef.current.forEach(chest => {
      drawChest(ctx, chest);
    });

    // 6. Draw Potions
    potionsRef.current.forEach(pot => {
      drawPotion(ctx, pot, frameCounterRef.current);
    });

    // 7. Draw Boss projectile stones
    bossBouldersRef.current.forEach(boulder => {
      ctx.fillStyle = '#fca5a5'; // reddish glowing warning rock
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(boulder.x, boulder.y, boulder.radius + Math.sin(frameCounterRef.current * 0.2)*1, 0, 2*Math.PI);
      ctx.fill();
      ctx.stroke();

      // inner glowing core
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(boulder.x - 3, boulder.y - 3, 6, 6);
    });

    // 8. Draw Mobs with bob animation
    enemiesRef.current.forEach(enemy => {
      drawEnemySprite(ctx, enemy, frameCounterRef.current);
    });

    // 9. Draw active Player Knight (flickers red if hurt)
    const isHurtFlashing = playerHurtCooldownRef.current > 0 && Math.floor(frameCounterRef.current / 4) % 2 === 0;
    if (isHurtFlashing) {
      ctx.globalAlpha = 0.55;
      // paint bounding box block
      ctx.fillStyle = 'rgba(239, 68, 68, 0.4)';
      ctx.fillRect(playerXRef.current, playerYRef.current, playerWRef.current, playerHRef.current);
    }
    
    // Sword slash attack swing animation frame
    const attackProgress = isAttackingRef.current 
      ? (attackMaxTime - attackTimerRef.current) / attackMaxTime 
      : 0;

    drawPixelPlayer(
      ctx,
      playerXRef.current,
      playerYRef.current,
      playerFacingRef.current,
      isAttackingRef.current,
      attackProgress,
      statsLocalRef.current,
      frameCounterRef.current,
      ogreModeFramesRef.current > 0
    );

    // 9.5 Draw Ghost Companions in Dungeon if they are on the same floor and isPartySync is active
    partyMembers.forEach(mem => {
      if ((mem.isPartySync || isPvP1vs1Active) && mem.partyFloor === floor && mem.partyX !== null && mem.partyX !== undefined && mem.partyY !== null && mem.partyY !== undefined) {
        if (isPvP1vs1Active) {
          ctx.save();
          ctx.globalAlpha = 1.0; // FULLY SOLID OPAQUE LOOK!
        } else {
          ctx.save();
          ctx.globalAlpha = 0.40; // translucent ghost look
        }
        
        const mX = mem.partyX;
        const mY = mem.partyY;
        const mFacing = (mem.partyFacing || 'right') as 'left' | 'right' | 'up' | 'down';
        
        // Dummy stats representing the companion
        const statsCompanion: PlayerStats = {
          hp: 100, maxHp: 100, stamina: 100, maxStamina: 100,
          level: 1, exp: 0, nextLevelExp: 100, gold: 0,
          damage: 10, defense: 2, speed: 4.0, vampireRate: 0, staminaRegen: 0.5,
          weaponTier: mem.weaponTier || 1,
          shieldTier: mem.shieldTier !== undefined ? mem.shieldTier : 0
        };
        
        drawPixelPlayer(
          ctx,
          mX,
          mY,
          mFacing,
          false,
          0,
          statsCompanion,
          frameCounterRef.current,
          false
        );
        
        ctx.restore();
        
        // Draw friendly name tag plaque above their head
        ctx.save();
        ctx.textAlign = 'center';
        const tagText = isPvP1vs1Active
          ? `VS SIR ${mem.username.toUpperCase()}`
          : `GHOST Sir ${mem.username.toUpperCase()}`;
        ctx.font = 'bold 6px "Press Start 2P"';
        const textWidth = ctx.measureText(tagText).width;
        const tagX = mX + 12;
        const tagY = mY - 10 + (Math.sin(frameCounterRef.current * 0.05) * 2);
        
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.strokeStyle = isPvP1vs1Active ? '#f87171' : '#22d3ee'; // red vs cyan glow
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(tagX - textWidth/2 - 4, tagY - 8, textWidth + 8, 10, 2);
        ctx.fill();
        ctx.stroke();
        
        ctx.fillStyle = isPvP1vs1Active ? '#f87171' : '#22d3ee';
        ctx.fillText(tagText, tagX, tagY - 2);
        ctx.restore();

        // If PvP is active, draw a custom floating health bar above their name tag plaque
        if (isPvP1vs1Active) {
          ctx.save();
          const hbW = 24;
          const hbH = 3;
          const hbX = mX;
          const hbY = tagY - 15;
          
          ctx.fillStyle = '#000000';
          ctx.strokeStyle = '#3f3f46';
          ctx.lineWidth = 0.5;
          ctx.beginPath();
          ctx.rect(hbX, hbY, hbW, hbH);
          ctx.fill();
          ctx.stroke();
          
          const maxHpVal = mem.pvpMaxHp || 100;
          const hpVal = Math.max(0, Math.min(maxHpVal, mem.pvpHp !== undefined ? mem.pvpHp : 100));
          const fillRatio = hpVal / maxHpVal;
          
          ctx.fillStyle = fillRatio > 0.4 ? '#ef4444' : '#b91c1c';
          ctx.fillRect(hbX + 0.5, hbY + 0.5, (hbW - 1) * fillRatio, hbH - 1);
          ctx.restore();
        }
      }
    });

    ctx.globalAlpha = 1.0; // restore

    // 10. Draw Particle sparks
    particlesRef.current.forEach(p => {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.alpha;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    });
    ctx.globalAlpha = 1.0;

    // 10.5 Draw Bats
    batsRef.current.forEach(bat => {
        ctx.fillStyle = '#09090b'; // dark retro body
        
        // Flapping animation
        const flapOffset = Math.sin(frameCounterRef.current * 0.5) * 4;
        
        ctx.fillRect(bat.x - 3, bat.y - 2, 6, 4); // body
        ctx.fillStyle = '#ef4444'; // red eyes
        ctx.fillRect(bat.x - 1, bat.y - 1, 1, 1);
        ctx.fillRect(bat.x + 1, bat.y - 1, 1, 1);
        
        ctx.fillStyle = '#27272a'; // wings
        ctx.beginPath();
        // Left wing
        ctx.moveTo(bat.x - 3, bat.y);
        ctx.lineTo(bat.x - 8, bat.y - flapOffset);
        ctx.lineTo(bat.x - 5, bat.y + 2);
        ctx.fill();
        // Right wing
        ctx.beginPath();
        ctx.moveTo(bat.x + 3, bat.y);
        ctx.lineTo(bat.x + 8, bat.y - flapOffset);
        ctx.lineTo(bat.x + 5, bat.y + 2);
        ctx.fill();
    });

    // 11. Draw floating texts
    floatingTextsRef.current.forEach(t => {
      ctx.fillStyle = t.color;
      ctx.font = 'bold 11px "Press Start 2P", courier';
      ctx.globalAlpha = t.alpha;
      ctx.shadowColor = 'black';
      ctx.shadowBlur = 2;
      ctx.fillText(t.text, t.x, t.y);
      ctx.shadowBlur = 0; // reset
    });
    ctx.globalAlpha = 1.0;

    // Restore Camera shake translations
    ctx.restore();
  };

  /**
   * Unified Engine animation frame loop
   */
  useEffect(() => {
    let animId: number;

    const gameLoopTick = () => {
      if (gameState === 'PLAYING') {
        updateGameTick();
      }
      
      // Always draw the canvas in playing states
      if (gameState === 'PLAYING') {
        renderCanvasGraphics();
      }

      animId = requestAnimationFrame(gameLoopTick);
    };

    animId = requestAnimationFrame(gameLoopTick);
    return () => cancelAnimationFrame(animId);
  }, [gameState, floor, totalScore, audioMuted]);

  // Shop item layout configuration list
  const SHOP_ITEMS: ShopItem[] = [
    {
      id: 'hp_potion',
      name: 'Poción de Salud',
      description: 'Cura por completo tu salud herida.',
      cost: 15,
      statAffected: 'hp',
      icon: '❤️'
    },
    {
      id: 'max_hp_upgrade',
      name: 'Poción de Corazón',
      description: 'Suma +25 HP permanentes a la salud máxima y cura por completo.',
      cost: 45,
      statAffected: 'maxHp',
      flatIncrease: 25,
      icon: '💖'
    },
    {
      id: 'weapon_upgrade',
      name: 'Afilador de Diamante',
      description: 'Suma +6 de daño base permanente. Cambia color de espada.',
      cost: 55,
      statAffected: 'damage',
      flatIncrease: 6,
      icon: '⚔️'
    },
    {
      id: 'shield_upgrade',
      name: 'Refuerzo de Armadura',
      description: 'Añade +3 a la defensa nacional mitigando golpes de monstruos.',
      cost: 40,
      statAffected: 'defense',
      flatIncrease: 3,
      icon: '🛡️'
    },
    {
      id: 'speed_boots',
      name: 'Botas de Plumas',
      description: 'Suma +0.4 velocidad total al andar.',
      cost: 30,
      statAffected: 'speed',
      flatIncrease: 0.4,
      icon: '🥾'
    },
    {
      id: 'vampiric_rune',
      name: 'Runa del Murciélago',
      description: 'Recupera +2 HP adicionales con cada muerte de monstruo.',
      cost: 65,
      statAffected: 'vampireRate',
      flatIncrease: 2,
      icon: '🦇'
    }
  ];

  /**
   * Buy shop upgrades handler
   */
  const purchaseUpgrade = (item: ShopItem) => {
    if (playerStats.gold < item.cost) {
      gameSound.playHitPlayer();
      return;
    }

    // Play chime sound
    gameSound.playPowerUp();

    setPlayerStats(prev => {
      const nextGold = prev.gold - item.cost;
      let val = prev[item.statAffected] as number;
      
      if (item.id === 'hp_potion') {
        // Special case: fully heal current HP
        return {
          ...prev,
          hp: prev.maxHp,
          gold: nextGold
        };
      }

      if (item.flatIncrease) {
        val += item.flatIncrease;
      }

      // Special tier counters
      let nextW = prev.weaponTier;
      let nextS = prev.shieldTier;
      if (item.id === 'weapon_upgrade') nextW++;
      if (item.id === 'shield_upgrade') nextS++;

      return {
        ...prev,
        [item.statAffected]: val,
        gold: nextGold,
        weaponTier: nextW,
        shieldTier: nextS,
        // if user bought Max health potion, fully heal HP
        hp: item.id === 'max_hp_upgrade' ? val : prev.hp
      };
    });
  };

  /**
   * Finish shopping and advance to the next floor
   */
  const resumeToNextFloor = () => {
    // Escalate difficulty floor number
    const nextFloorNumber = floor + 1;
    loadFloorLevel(nextFloorNumber, { ...statsLocalRef.current });
    setGameState('PLAYING');
  };

  // Mute toggle syncing hook
  const handleMuteChange = (isMuted: boolean) => {
    setAudioMuted(isMuted);
  };

  // Render visual percentage utility
  const getPercent = (cur: number, max: number) => {
    return `${Math.min(100, Math.max(0, (cur / max) * 100))}%`;
  };

  if (gameState === 'START') {
    const isPartyLeader = user && profile?.partyId ? user.uid === profile.partyId.split('_')[0] : false;
    const hasParty = !!profile?.partyId;

    return (
      <div className={`fixed inset-0 w-screen h-screen overflow-hidden bg-zinc-950 font-sans text-white select-none relative ${crtFilter ? 'crt-flicker' : ''}`}>
        
        {/* Fullscreen background castle drawing */}
        <LobbyCastleCanvas 
          playerName={playerName} 
          isFullScreenMode={true}
          partyMembers={partyMembers}
          initialWeaponTier={profile?.weaponTier || 1}
          initialShieldTier={profile?.shieldTier || 0}
          onEquipChange={handleLobbyEquipChange}
          onLeaveParty={handleLeaveParty}
          hasParty={!!profile?.partyId}
          isPartySync={profile?.isPartySync === true}
          onTogglePartySync={handleTogglePartySync}
        />

        {/* Cinematic Title/Aesthetic Overlay (Top Left corner) */}
        <div className="absolute top-6 left-6 z-20 pointer-events-none select-none">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-red-600/85 border border-red-400 flex items-center justify-center animate-pulse shadow-lg">
              <Sword className="text-white w-5 h-5 rotate-45" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-black tracking-widest font-press-start text-transparent bg-clip-text bg-gradient-to-r from-red-500 to-yellow-500 uppercase leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
                DUNGEON KNIGHT
              </h1>
              <p className="text-[8px] text-zinc-400 font-mono mt-0.5 uppercase tracking-wider">
                Castillo de la Eternidad • Entrada Principal
              </p>
            </div>
          </div>
        </div>

        {/* Chat UI Trigger replacing previous CRT toggle */}
        <div className="absolute top-6 right-6 z-20 flex gap-2">
          <button
            onClick={() => setIsChatOpen(true)}
            className="px-4 py-2 bg-black/85 hover:bg-zinc-900 border border-zinc-700 hover:border-blue-500 rounded text-[10px] sm:text-xs font-press-start cursor-pointer transition-all text-blue-400 font-bold shadow-lg shadow-blue-900/20"
            title="Abrir Chat"
          >
            💬 CHAT
          </button>
          <button
            onClick={() => setIsRankOpen(true)}
            className="px-4 py-2 bg-black/85 hover:bg-zinc-900 border border-zinc-700 hover:border-yellow-500 rounded text-[10px] sm:text-xs font-press-start cursor-pointer transition-all text-yellow-400 font-bold shadow-lg shadow-yellow-900/20"
            title="Ver Rango"
          >
            🏆 RANGO
          </button>
        </div>

        {/* The beautiful floating interaction board in the corner (Bottom Right) */}
        <div className="absolute bottom-6 right-6 z-20 w-80 max-w-[calc(100vw-32px)] font-mono">
          <div className="bg-zinc-950/90 border border-zinc-800 p-4 rounded-2xl shadow-2xl backdrop-blur-md flex flex-col gap-3">
            {loading ? (
               <div className="text-center font-press-start text-xs text-zinc-400 py-4">CARGANDO...</div>
            ) : !user ? (
               <button
                 onClick={loginWithGoogle}
                 className="w-full font-press-start text-[11px] bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold border border-blue-400 rounded-lg py-3 flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-blue-950/40 uppercase"
               >
                 INICIAR SESIÓN (GOOGLE)
               </button>
            ) : !profile ? (
               <div className="flex flex-col gap-2">
			      <label className="block text-[8px] text-zinc-400 font-press-start mb-1.5 uppercase tracking-wider">
				    📝 CREA TU PERFIL:
			      </label>
                  <input
                    type="text"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value.slice(0, 15))}
                    className="w-full bg-zinc-900/95 text-center font-press-start text-[10px] border border-zinc-700 py-2 rounded text-emerald-400 tracking-wider focus:outline-none focus:border-blue-500"
                    placeholder="USERNAME"
                  />
                  <button
                    onClick={() => {
                      if (playerName.trim().length > 0) createProfile(playerName.trim());
                    }}
                    className="w-full font-press-start text-[11px] bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold border border-emerald-400 rounded-lg py-2 flex items-center justify-center gap-2 transition-all cursor-pointer mt-2"
                  >
                    GUARDAR PERFIL
                  </button>
                  <button onClick={logout} className="text-xs text-zinc-500 underline mt-1">Cerrar sesión</button>
               </div>
            ) : (
              <>
                <div className="flex justify-between items-center mb-2 border-b border-zinc-800 pb-2">
                   <div className="text-xs text-yellow-500 font-mono flex items-center gap-2">
                     <span className="font-bold">⚡ SIR {profile.username.toUpperCase()}</span>
                     <span className="text-[9px] text-zinc-400 font-mono block">CÓDIGO: #{profile.code}</span>
                   </div>
                   <button onClick={logout} className="text-[10px] text-zinc-400 font-mono hover:text-white" title="Cerrar sesión"><LogOut className="w-3 h-3" /></button>
                </div>
                
                {hasParty ? (
                  <div className="flex flex-col gap-2 mt-1 w-full">
                    <button
                      onClick={() => startNewGame('MAZMORRA')}
                      className="w-full font-press-start text-[8px] sm:text-[9px] bg-red-650 hover:bg-red-750 active:scale-95 text-white font-bold border border-red-500 rounded-lg py-2.5 flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-red-950/40 uppercase"
                    >
                      <Play className="w-3.5 h-3.5 text-white fill-white" />
                      <span>MAZMORRA SOLO</span>
                    </button>
                    
                    {isPartyLeader ? (
                      <button
                        onClick={initiatePvP1vs1}
                        className="w-full font-press-start text-[8px] sm:text-[9px] bg-gradient-to-r from-amber-600 to-yellow-500 hover:from-amber-400 hover:to-yellow-300 active:scale-95 text-black font-extrabold border border-yellow-300 rounded-lg py-2.5 flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-yellow-950/30 uppercase animate-pulse hover:animate-none"
                      >
                        <Sword className="w-3.5 h-3.5 text-black" />
                        <span>⚔️ JUGAR 1VS1 (PVP)</span>
                      </button>
                    ) : (
                      <div className="w-full font-press-start text-[7px] sm:text-[8px] bg-zinc-900 border border-zinc-700 rounded-lg py-2.5 px-2 text-center text-yellow-400 font-bold animate-pulse">
                        ⌛ ESPERANDO QUE EL JEFE INICIE 1VS1...
                      </div>
                    )}
                  </div>
                ) : isMatchmaking ? (
                  <div className="flex flex-col gap-2 mt-1 w-full text-center">
                     <span className="font-press-start text-xs text-yellow-500 animate-pulse">Buscando emparejamiento...</span>
                     <span className="font-mono text-xs text-zinc-400">{matchmakingTime}s</span>
                     <button
                        onClick={cancelMatchmaking}
                        className="w-full font-press-start text-[9px] bg-zinc-800 hover:bg-zinc-700 active:scale-95 text-white font-bold border border-zinc-600 rounded-lg py-2 mt-2 transition-all duration-200"
                     >
                        ❌ CANCELAR
                     </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 mt-1 w-full">
                    <button
                      onClick={startMatchmaking}
                      className="w-full font-press-start text-[9px] bg-gradient-to-r from-yellow-600 to-amber-500 hover:from-yellow-500 hover:to-amber-400 active:scale-95 text-black font-extrabold border border-yellow-300 rounded-lg py-3 flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg uppercase shadow-yellow-900/30"
                    >
                      <Sword className="w-3.5 h-3.5 text-black fill-black" />
                      <span>⚔️ JUGAR PVP 1VS1</span>
                    </button>
                    <button
                      onClick={() => startNewGame('ARENA_BOTS')}
                      className="w-full font-press-start text-[9px] bg-red-600 hover:bg-red-700 active:scale-95 text-white font-bold border border-red-400 rounded-lg py-3 flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-red-950/40 uppercase animate-pulse hover:animate-none"
                    >
                      <Sword className="w-3.5 h-3.5 text-white fill-white" />
                      <span>⚔️ MODO ARENA BOTS</span>
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Chat Overlay for Start Screen */}
        {isChatOpen && profile && (
          <ChatOverlay onClose={() => setIsChatOpen(false)} currentUserProfile={profile} />
        )}
        {isRankOpen && profile && (
          <RankModal onClose={() => setIsRankOpen(false)} profile={profile} />
        )}

      </div>
    );
  }

  if (gameState === 'ABILITY_SELECT') {
    return (
      <div className={`fixed inset-0 w-screen h-screen overflow-hidden bg-zinc-950 font-sans text-white select-none relative flex flex-col items-center justify-center p-4 sm:p-6 ${crtFilter ? 'crt-flicker' : ''}`}>
        
        {/* Fullscreen background castle drawing */}
        <LobbyCastleCanvas 
          playerName={playerName} 
          isFullScreenMode={true}
          partyMembers={partyMembers}
          initialWeaponTier={profile?.weaponTier || 1}
          initialShieldTier={profile?.shieldTier || 0}
          onEquipChange={handleLobbyEquipChange}
          onLeaveParty={handleLeaveParty}
          hasParty={!!profile?.partyId}
          isPartySync={profile?.isPartySync === true}
          onTogglePartySync={handleTogglePartySync}
        />

        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm z-10" />

        {/* The Skill Selection Board (High-Contrast Retro Glass panel) */}
        <div className="relative z-20 w-full max-w-2xl bg-zinc-950/95 border-2 border-zinc-805/80 p-5 sm:p-8 rounded-2xl shadow-2xl flex flex-col gap-6 animate-fadeIn">
          
          <div className="text-center">
            <h2 className="text-lg sm:text-2xl font-black font-press-start tracking-wider text-yellow-400 uppercase drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] leading-normal">
              ⚔️ HABILIDAD DE INICIO ⚔️
            </h2>
            <p className="text-xs text-zinc-400 mt-2 font-mono">
              Elige el poder o destreza inicial para tu Sir {playerName || 'HEROE'}.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 font-mono">
            {/* 1. Impulse Break (Featured Active, required/featured first) */}
            <div 
              onClick={() => selectAbilityAndPlay('impulse_break')}
              className="group relative bg-gradient-to-r from-emerald-950/40 to-zinc-900 border-2 border-emerald-500 hover:border-emerald-400 rounded-xl p-4 cursor-pointer transition-all hover:scale-[1.02] shadow-md shadow-emerald-950/20"
              id="skill-impulse-break"
            >
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 shrink-0 rounded-lg bg-emerald-700/30 border-2 border-emerald-400 flex items-center justify-center text-xl font-bold font-press-start shadow-inner group-hover:bg-emerald-700/55 transition-all text-emerald-400">
                  ⚡
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold font-press-start text-emerald-400 uppercase tracking-wide">
                      IMPULSE BREAK (ACTIVA)
                    </h3>
                    <span className="text-[9px] font-press-start bg-emerald-950 px-2 py-0.5 rounded text-emerald-300 border border-emerald-600/50">
                      RECOMENDADA
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300 mt-2 leading-relaxed">
                    Te proyectas hacia adelante a una velocidad colosal, escapando de trampas, esquivando golpes o embistiendo monstruos.
                  </p>
                  <div className="flex flex-wrap gap-x-4 mt-3 text-[10px] text-zinc-400 font-mono">
                    <span>⏱️ Reutilización: <b className="text-emerald-400">20s</b></span>
                    <span>🚀 Distancia: <b className="text-emerald-400">Aumentada (+168px)</b></span>
                    <span>⌨️ Hotkey: <b className="text-emerald-400">Pulsar E / SHIFT</b></span>
                  </div>
                </div>
              </div>
              <div className="absolute bottom-2 right-3 text-[8px] font-press-start uppercase tracking-wider text-emerald-400/75 animate-pulse group-hover:scale-105">
                [ SELECCIONAR HABILIDAD ]
              </div>
            </div>

            {/* 2. Furia Ogresca (Modo Ogro) */}
            <div 
              onClick={() => selectAbilityAndPlay('furia_ogresca')}
              className="group relative bg-zinc-900/60 hover:bg-zinc-900 border-2 border-zinc-800 hover:border-green-400 rounded-xl p-4 cursor-pointer transition-all hover:scale-[1.02]"
              id="skill-furia-ogresca"
            >
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 shrink-0 rounded-lg bg-green-700/20 border-2 border-green-500/50 flex items-center justify-center text-xl font-bold font-press-start group-hover:border-green-400 group-hover:bg-green-700/40 text-green-400">
                  🧌
                </div>
                <div className="flex-1">
                  <h3 className="text-sm font-bold font-press-start text-green-400 uppercase tracking-wide">
                    FURIA OGRESCA (MODO OGRO)
                  </h3>
                  <p className="text-xs text-zinc-400 mt-2 leading-relaxed">
                    Te transformas en un gigantesco ogro, abandonando la espada. Durante <b className="text-green-300">15 segundos</b> golpeas con los puños, <b className="text-green-300">duplicas tu tamaño y fuerza</b>, y causas daño masivo empujando a los enemigos.
                  </p>
                  <div className="flex flex-wrap gap-x-4 mt-3 text-[10px] text-zinc-400 font-mono">
                    <span>⏱️ Reutilización: <b className="text-green-400">30s</b></span>
                    <span>⌨️ Hotkey: <b className="text-green-400">Pulsar E / SHIFT</b></span>
                  </div>
                </div>
              </div>
              <div className="absolute bottom-2 right-3 text-[8px] font-press-start uppercase tracking-wider text-zinc-500 group-hover:text-green-400">
                [ SELECCIONAR ]
              </div>
            </div>

            {/* 3. Enjambre de Murciélagos (Activa) */}
            <div 
              onClick={() => selectAbilityAndPlay('vampiric_slash')}
              className="group relative bg-zinc-900/60 hover:bg-zinc-900 border-2 border-zinc-800 hover:border-red-500 rounded-xl p-4 cursor-pointer transition-all hover:scale-[1.02]"
              id="skill-vampiric"
            >
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 shrink-0 rounded-lg bg-red-950/40 border-2 border-red-500/50 flex items-center justify-center text-xl font-bold font-press-start group-hover:border-red-500 transition-all text-red-500 group-hover:bg-red-900/50">
                  🦇
                </div>
                <div className="flex-1">
                  <h3 className="text-sm font-bold font-press-start text-red-400 uppercase tracking-wide">
                    ENJAMBRE DE MURCIÉLAGOS (ACTIVA)
                  </h3>
                  <p className="text-xs text-zinc-400 mt-2 leading-relaxed">
                    Invoca <b className="text-red-400">murciélagos</b> sedientos de sangre que vuelan hacia tus enemigos y los atacan durante 10 segundos, restándoles 5 de vida continuamente.
                  </p>
                  <div className="flex flex-wrap gap-x-4 mt-3 text-[10px] text-zinc-400 font-mono">
                    <span>⏱️ Reutilización: <b className="text-red-400">20s</b></span>
                    <span>⌨️ Hotkey: <b className="text-red-400">Pulsar E / SHIFT</b></span>
                  </div>
                </div>
              </div>
              <div className="absolute bottom-2 right-3 text-[8px] font-press-start uppercase tracking-wider text-zinc-500 group-hover:text-red-400">
                [ SELECCIONAR ]
              </div>
            </div>

            {/* 4. Cubo de Hielo (Activa) */}
            <div 
              onClick={() => selectAbilityAndPlay('ice_cube')}
              className="group relative bg-zinc-900/60 hover:bg-zinc-900 border-2 border-zinc-800 hover:border-cyan-500 rounded-xl p-4 cursor-pointer transition-all hover:scale-[1.02]"
              id="skill-icecube"
            >
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 shrink-0 rounded-lg bg-cyan-950/40 border-2 border-cyan-500/50 flex items-center justify-center text-xl font-bold font-press-start group-hover:border-cyan-500 transition-all text-cyan-500 group-hover:bg-cyan-900/50">
                  🧊
                </div>
                <div className="flex-1">
                  <h3 className="text-sm font-bold font-press-start text-cyan-400 uppercase tracking-wide">
                    PRISIÓN DE HIELO (ACTIVA)
                  </h3>
                  <p className="text-xs text-zinc-400 mt-2 leading-relaxed">
                    Congela al enemigo más cercano en un <b className="text-cyan-400">cubo de hielo</b>, impidiendo que se mueva o ataque durante 8 segundos.
                  </p>
                  <div className="flex flex-wrap gap-x-4 mt-3 text-[10px] text-zinc-400 font-mono">
                    <span>⏱️ Reutilización: <b className="text-cyan-400">20s</b></span>
                    <span>⌨️ Hotkey: <b className="text-cyan-400">Pulsar E / SHIFT</b></span>
                  </div>
                </div>
              </div>
              <div className="absolute bottom-2 right-3 text-[8px] font-press-start uppercase tracking-wider text-zinc-500 group-hover:text-cyan-400">
                [ SELECCIONAR ]
              </div>
            </div>
          </div>

          <div className="text-center font-mono text-[9px] text-zinc-500">
            Dungeon Knight • Elige sabiamente, la mazmorra de campeones no perdona.
          </div>
        </div>
      </div>
    );
  }

  if (gameState === 'PLAYING') {
    return (
      <div className={`fixed inset-0 w-screen h-screen overflow-hidden bg-zinc-950 font-sans text-white select-none relative flex flex-col items-center justify-center ${crtFilter ? 'crt-flicker' : ''}`}>
        
        {/* PvP 1vs1 TOP CENTER HUD SCOREBOARD */}
        {isPvP1vs1Active && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 bg-black/90 border-2 border-yellow-500/80 p-3 rounded-xl select-none backdrop-blur-md shadow-2xl min-w-[280px]">
            <div className="text-[9px] font-press-start text-yellow-500 font-extrabold tracking-widest uppercase mb-1">
              ⚔️ COLISEO DE GUILD (1VS1) ⚔️
            </div>
            
            <div className="flex items-center justify-between gap-6 w-full px-2">
              <div className="flex flex-col items-start gap-0.5">
                <span className="text-[8px] font-press-start text-emerald-400 font-bold">TÚ</span>
                <span className="text-lg font-bold font-press-start text-emerald-300">{pvp1vs1SelfKills}</span>
              </div>
              
              <div className="text-zinc-500 font-bold text-xs font-press-start animate-pulse">VS</div>
              
              <div className="flex flex-col items-end gap-0.5">
                <span className="text-[8px] font-press-start text-red-400 font-bold max-w-[80px] truncate">
                  {partyMembers[0]?.username.toUpperCase() || 'AMIGO'}
                </span>
                <span className="text-lg font-bold font-press-start text-red-300">{pvp1vs1OpponentKills}</span>
              </div>
            </div>
            
            <div className="text-[8px] font-mono text-zinc-300 bg-zinc-900/80 py-1 px-2.5 rounded border border-zinc-800 uppercase tracking-wide font-extrabold text-center w-full mt-1.5 min-h-[16px]">
              {pvpStatusMessage}
            </div>
          </div>
        )}

        {/* Immersive Game Canvas scaling beautifully to fill the space wide */}
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          className="pixel-art w-full h-full max-w-[min(100vw,133.3vh)] max-h-[min(100vh,75vw)] aspect-[4/3] object-contain cursor-crosshair bg-neutral-950 shadow-2xl transition-all"
        />

        {/* TOP-LEFT HUD CARD: Life bar (smaller, clean, "no interrumpa", perfectly visible) */}
        <div className="absolute top-4 left-4 z-20 flex flex-col gap-1.5 bg-black/85 border border-zinc-800 p-2.5 rounded-lg select-none backdrop-blur-md shadow-lg max-w-[240px] animate-fadeIn">
          <div className="flex items-center gap-1.5 text-[8px] font-press-start text-zinc-300">
            <span className="text-yellow-400 font-bold">SIR {playerName || 'HEROE'}</span>
            <span className="text-zinc-500">·</span>
            <span className="text-blue-400 font-bold flex items-center gap-1">🏆 {playerWins} VS {opponentWins}</span>
          </div>

          {/* Stunning glowing XP progression bar (SO) */}
          <div className="space-y-0.5">
            <div className="flex justify-between items-center text-[7px] font-mono">
              <span className="text-yellow-400 font-bold flex items-center gap-1">✨ PROGRESO (NIVELES)</span>
              <span className="text-yellow-300 font-bold">{playerStats.exp}/{playerStats.nextLevelExp} SO</span>
            </div>
            <div className="w-40 bg-zinc-950 h-2.5 rounded overflow-hidden border border-yellow-600/30 p-[1px] relative shadow-inner">
              <div 
                className="bg-gradient-to-r from-yellow-500 via-amber-400 to-yellow-300 h-full rounded transition-all duration-300 relative shadow-[0_0_8px_rgba(251,191,36,0.6)]"
                style={{ width: `${Math.min(100, Math.max(0, (playerStats.exp / playerStats.nextLevelExp) * 100))}%` }}
              >
                <div className="absolute inset-0 bg-white/20 animate-pulse" />
              </div>
            </div>
          </div>
          
          {/* Smaller, compact Health (HP) bar */}
          <div className="space-y-0.5">
            <div className="flex justify-between items-center text-[8px] font-mono">
              <span className="text-rose-400 font-bold flex items-center gap-1">💖 VIDA</span>
              <span className="text-rose-300 font-bold">{playerStats.hp}/{playerStats.maxHp} HP</span>
            </div>
            <div className="w-40 bg-zinc-950 h-2 rounded overflow-hidden border border-zinc-800 p-[1px]">
              <div 
                className="bg-red-600 h-full rounded transition-all duration-100"
                style={{ width: `${Math.min(100, Math.max(0, (playerStats.hp / playerStats.maxHp) * 100))}%` }}
              />
            </div>
          </div>

          {/* Micro Stamina bar */}
          <div className="space-y-0.5">
            <div className="flex justify-between items-center text-[7px] font-mono">
              <span className="text-emerald-400 font-bold">⚡ ENERGÍA</span>
              <span className="text-emerald-300">{Math.floor(playerStats.stamina)} ST</span>
            </div>
            <div className="w-40 bg-zinc-950 h-1.5 rounded overflow-hidden border border-zinc-800 p-[1px]">
              <div 
                className="bg-emerald-500 h-full rounded transition-all duration-75"
                style={{ width: `${Math.min(100, Math.max(0, (playerStats.stamina / playerStats.maxStamina) * 100))}%` }}
              />
            </div>
          </div>

          {/* Micro items row hide when PVP */}
          <div className="flex items-center justify-between text-[8px] font-mono text-zinc-400 border-t border-zinc-900 pt-1 mt-0.5">
            <span className="text-yellow-500 font-press-start text-[7px]">⚡ BO3 PVP</span>
            <span>⭐ LV {playerWins}</span>
            <span className="text-red-500 font-bold">RIVAL: {opponentWins}</span>
          </div>
        </div>

        {/* SMALL SIDE ACTIVE SKILL PORTRAIT */}
        {selectedAbility && (
          <div className="absolute top-44 right-4 z-20 flex flex-col items-center gap-1.5 animate-fadeIn" id="hud-active-skill">
            <button
              onClick={() => {
                if (selectedAbility === 'impulse_break') triggerImpulseBreak();
                if (selectedAbility === 'furia_ogresca') triggerFuriaOgresca();
                if (selectedAbility === 'vampiric_slash') triggerBatSwarm();
                if (selectedAbility === 'ice_cube') triggerIceCube();
              }}
              disabled={selectedAbility !== 'impulse_break' && selectedAbility !== 'furia_ogresca' && selectedAbility !== 'vampiric_slash' && selectedAbility !== 'ice_cube'}
              className={`w-14 h-14 rounded-xl border-2 cursor-pointer relative flex flex-col items-center justify-center transition-all bg-black/90 shadow-2xl backdrop-blur-md group select-none active:scale-95 ${
                (selectedAbility === 'impulse_break' || selectedAbility === 'furia_ogresca' || selectedAbility === 'vampiric_slash' || selectedAbility === 'ice_cube')
                  ? abilityCooldown > 0
                    ? 'border-zinc-700 opacity-65'
                    : selectedAbility === 'impulse_break' ? 'border-emerald-500 hover:border-emerald-400 hover:shadow-emerald-950/40' 
                      : selectedAbility === 'furia_ogresca' ? 'border-green-500 hover:border-green-400 hover:shadow-green-950/40'
                      : selectedAbility === 'ice_cube' ? 'border-cyan-500 hover:border-cyan-400 hover:shadow-cyan-950/40'
                      : 'border-red-500 hover:border-red-400 hover:shadow-red-950/40'
                  : 'border-rose-500 cursor-default'
              }`}
              title={
                selectedAbility === 'impulse_break'
                  ? 'Haz clic aquí o presiona E / SHIFT para usar Impulse Break'
                  : selectedAbility === 'furia_ogresca'
                  ? 'Haz clic aquí o presiona E / SHIFT para activar la Furia Ogresca'
                  : selectedAbility === 'ice_cube'
                  ? 'Haz clic aquí o presiona E / SHIFT para congelar'
                  : 'Haz clic aquí o presiona E / SHIFT para invocar la Horda de Murciélagos'
              }
            >
              {/* Radial or circular cooling swipe visual representation */}
              {(selectedAbility === 'impulse_break' || selectedAbility === 'furia_ogresca' || selectedAbility === 'vampiric_slash' || selectedAbility === 'ice_cube') && abilityCooldown > 0 && (
                <div 
                  className="absolute inset-x-0 bottom-0 bg-red-650/40 rounded-b-lg transition-all duration-300"
                  style={{ height: `${(abilityCooldown / (selectedAbility === 'furia_ogresca' ? 30 : 20)) * 100}%` }}
                />
              )}

              {/* Icon displayed */}
              <span className={`text-2xl z-10 transition-transform ${abilityCooldown === 0 && (selectedAbility === 'impulse_break' || selectedAbility === 'furia_ogresca' || selectedAbility === 'vampiric_slash' || selectedAbility === 'ice_cube') ? 'group-hover:scale-110' : ''}`}>
                {selectedAbility === 'impulse_break' ? '⚡' : selectedAbility === 'furia_ogresca' ? '🧌' : selectedAbility === 'ice_cube' ? '🧊' : '🦇'}
              </span>

              {/* Countdown overlays */}
              {(selectedAbility === 'impulse_break' || selectedAbility === 'furia_ogresca' || selectedAbility === 'vampiric_slash' || selectedAbility === 'ice_cube') && abilityCooldown > 0 && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/60 rounded-xl z-25">
                  <span className="font-press-start text-[11px] font-bold text-red-400">{abilityCooldown}s</span>
                </div>
              )}
            </button>

            {/* Title / Command hint underneath */}
            <div className="bg-black/90 border border-zinc-800 px-1.5 py-0.5 rounded text-[7px] font-press-start font-mono text-zinc-300 shadow-md text-center max-w-[65px] leading-tight">
              {selectedAbility === 'impulse_break' ? (
                <>
                  <div className="text-emerald-400 font-bold whitespace-nowrap">IMPULSO</div>
                  <div className="text-zinc-500 text-[5px] mt-0.5">[E/SHIFT]</div>
                </>
              ) : selectedAbility === 'furia_ogresca' ? (
                <>
                  <div className="text-green-400 font-bold whitespace-nowrap">OGRO</div>
                  <div className="text-zinc-500 text-[5px] mt-0.5">[E/SHIFT]</div>
                </>
              ) : selectedAbility === 'ice_cube' ? (
                <>
                  <div className="text-cyan-400 font-bold whitespace-nowrap">HIELO</div>
                  <div className="text-zinc-500 text-[5px] mt-0.5">[E/SHIFT]</div>
                </>
              ) : (
                <>
                  <div className="text-red-400 font-bold whitespace-nowrap">HORDA</div>
                  <div className="text-zinc-500 text-[5px] mt-0.5">[E/SHIFT]</div>
                </>
              )}
            </div>
          </div>
        )}






        {/* TOP-RIGHT UI GROUP */}
        <div className="absolute top-4 right-4 z-20 flex items-center gap-2 flex-wrap justify-end max-w-[200px] sm:max-w-none">

          {/* CRT Switcher trigger */}
          <button
            onClick={() => setCrtFilter(!crtFilter)}
            className={`px-2 py-1 bg-black/85 hover:bg-zinc-900 border border-zinc-700 rounded text-[7px] font-press-start cursor-pointer transition-all ${
              crtFilter ? 'text-yellow-500 border-yellow-500/50' : 'text-zinc-500 border-zinc-800'
            }`}
            title="Efecto CRT"
          >
            📺 CRT: {crtFilter ? 'ON' : 'OFF'}
          </button>

          {/* Sound Toggle controls (Clean Muted button as explicitly requested) */}
          <button
            onClick={() => {
              const nextMuted = !audioMuted;
              setAudioMuted(nextMuted);
              gameSound.setMute(nextMuted);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded border-2 select-none cursor-pointer text-[8px] font-press-start transition-all ${
              audioMuted
                ? 'bg-red-950/60 border-red-800 text-red-400 hover:bg-zinc-900'
                : 'bg-emerald-950/60 border-emerald-800 text-emerald-400 hover:bg-zinc-900'
            }`}
            title={audioMuted ? "Activar sonido" : "Silenciar sonido"}
          >
            {audioMuted ? <VolumeX className="w-3.5 h-3.5 animate-pulse text-red-500" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-500" />}
            <span>{audioMuted ? 'MUTED' : 'LIVE'}</span>
          </button>
        </div>

        {/* Dynamic bottom feedback alerts (E.g. Portal triggers or remaining enemies info - Centered above touch controls) */}
        {!portalRef.current.active && enemiesRef.current.length > 0 && (
          <div className="absolute bottom-40 left-1/2 -translate-x-1/2 bg-zinc-950/90 border border-zinc-850 px-3 py-1.5 rounded-lg font-mono text-[9px] text-red-400 z-10 pointer-events-none animate-pulse shadow-lg backdrop-blur-md">
            ⚠️ MONSTRUOS RESTANTES: <strong className="text-white bg-red-900/40 px-1 py-0.5 rounded ml-1">{enemiesRef.current.length}</strong>
          </div>
        )}

        {portalRef.current.active && (
          <div className="absolute bottom-40 left-1/2 -translate-x-1/2 bg-blue-950/90 border border-blue-400 p-3 rounded-lg font-press-start text-[8px] text-blue-300 z-10 pointer-events-none animate-bounce flex items-center gap-2 shadow-lg backdrop-blur-md">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-blue-400 animate-ping"></span>
            <span>🌀 ¡PORTAL ACTIVO! DIRÍGETE A LA LUZ AZUL</span>
          </div>
        )}

        {/* Clean floating Mobile touch VirtualPad split controls on both corners */}
        <div className="absolute bottom-4 left-4 right-4 z-20 pointer-events-none opacity-80 hover:opacity-100 transition-opacity">
          <VirtualPad 
            onDirectionPress={(dir) => {
              virtualDirectionRef.current = dir;
            }}
            onAttack={triggerAttack}
          />
        </div>

      </div>
    );
  }

  if (gameState === 'GAMEOVER' || gameState === 'VICTORY') {
    return (
      <div className={`fixed inset-0 w-screen h-screen overflow-hidden bg-zinc-950 font-sans text-white select-none relative flex flex-col items-center justify-center p-4 ${crtFilter ? 'crt-flicker' : ''}`}>
        <div className="absolute inset-0 bg-black/80 z-0 tracking-widest opacity-30" />
        <div className="z-10 text-center flex flex-col items-center gap-6">
          <span className="text-7xl mb-2">{gameState === 'VICTORY' ? '🏆' : '💀'}</span>
          <h2 className={`text-3xl sm:text-4xl md:text-5xl font-black font-press-start tracking-wide uppercase ${gameState === 'VICTORY' ? 'text-yellow-400 drop-shadow-[0_0_15px_rgba(250,204,21,0.4)]' : 'text-red-500 drop-shadow-[0_0_15px_rgba(239,68,68,0.4)]'}`}>
            {gameState === 'VICTORY' ? '¡HAS GANADO!' : '¡HAS PERDIDO!'}
          </h2>
          
          <div className="bg-zinc-900/80 border border-zinc-800 p-6 rounded-2xl w-full max-w-sm mt-4 shadow-2xl flex flex-col items-center gap-4">
            <h3 className="text-zinc-400 font-mono text-sm uppercase tracking-widest">RESULTADO FINAL</h3>
            <div className="flex gap-4 items-center mb-2">
              <div className="text-center">
                <span className="block text-[8px] sm:text-[10px] text-zinc-500 font-press-start mb-2">TÚ</span>
                <span className="text-4xl font-black text-white">{playerWins}</span>
              </div>
              <span className="text-xl text-zinc-600 font-mono font-bold">-</span>
              <div className="text-center">
                <span className="block text-[8px] sm:text-[10px] text-zinc-500 font-press-start mb-2">RIVAL</span>
                <span className="text-4xl font-black text-red-500">{opponentWins}</span>
              </div>
            </div>
            
            <button
              onClick={() => {
                setIsPvP1vs1Active(false);
                if (user) {
                  setDoc(doc(db, 'users', user.uid), {
                    pvpState: 'idle',
                    pvpHp: 100,
                    updatedAt: Date.now()
                  }, { merge: true }).catch(err => console.error(err));
                }
                setGameState('START');
                gameSound.startMusic();
              }}
              className={`w-full py-4 mt-2 rounded font-press-start text-xs sm:text-sm uppercase transition-all shadow-lg text-black font-bold active:scale-95 ${
                gameState === 'VICTORY' ? 'bg-yellow-500 hover:bg-yellow-400 shadow-yellow-900/50' : 'bg-red-500 hover:bg-red-400 shadow-red-900/50'
              }`}
            >
              VOLVER AL LOBBY
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-white font-sans flex flex-col items-center justify-start p-2 sm:p-4 select-none selection:bg-red-600">
      
      {/* 1. Header Banner & Utility Controls */}
      <header className="w-full max-w-5xl mb-3 flex flex-col sm:flex-row justify-between items-center gap-3 border-b-2 border-zinc-900 pb-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded bg-red-600 border-2 border-zinc-200 flex items-center justify-center animate-pulse">
            <Sword className="text-white w-6 h-6 rotate-45" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black tracking-widest font-press-start text-red-500 uppercase">
              DUNGEON KNIGHT
            </h1>
            <p className="text-xs text-zinc-400 font-mono">
              Acción retro de Mazmorras en 2D en tiempo real
            </p>
          </div>
        </div>

        {/* CRT switcher + sound triggers bar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setCrtFilter(!crtFilter)}
            className={`px-2 py-1 bg-zinc-900 hover:bg-zinc-850 border-2 rounded text-[10px] font-mono cursor-pointer transition-all ${
              crtFilter ? 'border-yellow-500 text-yellow-500' : 'border-zinc-700 text-zinc-500'
            }`}
            title="Toggle Retro scanlines effect overlay"
            id="btn-crt-toggle"
          >
            📺 CRT OVERLAY: {crtFilter ? 'ON' : 'OFF'}
          </button>
          
          <button
            onClick={() => setShowTutorial(!showTutorial)}
            className="px-2 py-1 bg-zinc-900 hover:bg-zinc-800 border-2 border-zinc-700 rounded text-[10px] font-mono flex items-center gap-1 cursor-pointer text-zinc-300"
            id="btn-tutorial-toggle"
          >
            <HelpCircle className="w-3.5 h-3.5 text-blue-400" />
            AYUDA
          </button>
        </div>
      </header>

      {/* Tutorial panel overlay if wanted */}
      {showTutorial && (
        <div className="w-full max-w-5xl bg-indigo-950/90 border-2 border-indigo-700 p-4 rounded-lg mb-3 text-xs sm:text-sm font-mono text-zinc-200 shadow-lg relative animate-fadeIn" id="tutorial-pnl">
          <button
            className="absolute top-2 right-2 font-bold hover:text-red-400 cursor-pointer"
            onClick={() => setShowTutorial(false)}
          >
            ✕ CERRAR
          </button>
          <h3 className="font-bold text-yellow-400 mb-1 flex items-center gap-1">
            <Info className="w-4 h-4 shrink-0" /> GUÍA RÁPIDA DE SUPERVIVENCIA
          </h3>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Movimiento</strong>: Teclas <span className="text-white bg-zinc-800 px-1 border rounded">W A S D</span> o flechas de dirección.</li>
            <li><strong>Atacar</strong>: Tecla <span className="text-white bg-zinc-800 px-1.5 border rounded">Espacio</span>. Atacas en la dirección hacia la que estás mirando.</li>
            <li><strong>Estamina / Energía</strong>: Se consume al atacar. Se regenera automáticamente si no golpeas.</li>
            <li><strong>Monstruos</strong>: Derrota a los enemigos para conseguir experiencia (XP) y oro suelto.</li>
            <li><strong>Mejoras</strong>: Ataca los cofres del tesoro en busca de pociones curativas o runas de daño.</li>
            <li><strong>Portal de Salida</strong>: Elimina a los monstruos de élite (<span className="text-zinc-300">Esqueletos 💀</span> y <span className="text-purple-400">Fantasmas 👻</span>) para activar la salida.</li>
            <li><strong>Jefes</strong>: En el piso 5, enfréntate al temido <span className="text-red-500">Gólem de Piedra</span> gigante.</li>
          </ul>
        </div>
      )}

      {/* Audio volume controller always accessible */}
      <div className="w-full max-w-5xl mb-3">
        <AudioControls onMuteChange={handleMuteChange} />
      </div>

      {/* 2. Main Game Interface Grid Section */}
      <main className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        
        {/* STATS LEFT WIDGET BOARD (4 cols) */}
        <div className="lg:col-span-3 bg-zinc-900/90 border-2 border-zinc-800 p-3 rounded-lg flex flex-col gap-2.5 shadow font-mono text-xs Order-2 lg:order-1">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
            <span className="text-zinc-400 font-bold flex items-center gap-1.5">
              👦 CABALLERO
            </span>
            <span className="bg-red-950 text-red-500 font-press-start text-[9px] px-1.5 py-0.5 rounded border border-red-900">
              NIVEL {playerStats.level}
            </span>
          </div>

          {/* XP EXP BAR */}
          <div className="space-y-1">
            <div className="flex justify-between text-[10px] text-zinc-400 font-mono">
              <span className="font-bold text-yellow-400 flex items-center gap-1">✨ EXPERIENCIA (SO) :</span>
              <span className="font-bold text-zinc-300">{playerStats.exp} / {playerStats.nextLevelExp}</span>
            </div>
            <div className="w-full bg-zinc-950 h-3 rounded overflow-hidden border border-amber-900/40 p-[1px] relative shadow-[inset_0_1px_3px_rgba(0,0,0,0.8)]">
              <div 
                className="bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-300 h-full rounded transition-all duration-300 relative shadow-[0_0_10px_rgba(245,158,11,0.5)]"
                style={{ width: getPercent(playerStats.exp, playerStats.nextLevelExp) }}
              >
                <div className="absolute inset-0 bg-white/20 animate-pulse" />
              </div>
            </div>
          </div>

          {/* HP HEALING BAR */}
          <div className="space-y-1">
            <div className="flex justify-between items-center">
              <span className="text-rose-400 font-bold flex items-center gap-1">
                <Heart className="w-3.5 h-3.5 shrink-0 text-rose-500 fill-rose-500" /> SALUD
              </span>
              <span className="text-rose-300 font-bold">{playerStats.hp} / {playerStats.maxHp} HP</span>
            </div>
            <div className="w-full bg-zinc-950 h-4 rounded overflow-hidden border border-zinc-800 p-0.5">
              <div 
                className="bg-red-600 h-full rounded transition-all duration-100 flex items-center justify-end text-[8px] text-white font-bold pr-1"
                style={{ width: getPercent(playerStats.hp, playerStats.maxHp) }}
              />
            </div>
          </div>

          {/* STAMINA ENERGY BAR */}
          <div className="space-y-1">
            <div className="flex justify-between items-center">
              <span className="text-emerald-400 font-bold flex items-center gap-1">
                <Flame className="w-3.5 h-3.5 shrink-0 text-emerald-500 fill-emerald-500" /> ENERGÍA
              </span>
              <span className="text-emerald-300 font-bold">{Math.floor(playerStats.stamina)} / {playerStats.maxStamina} ST</span>
            </div>
            <div className="w-full bg-zinc-950 h-3.5 rounded overflow-hidden border border-zinc-800 p-0.5">
              <div 
                className="bg-emerald-500 h-full rounded transition-all duration-75"
                style={{ width: getPercent(playerStats.stamina, playerStats.maxStamina) }}
              />
            </div>
            <p className="text-[9px] text-zinc-500 text-right">Consume 22 por ataque sword</p>
          </div>

          {/* RPG STATS VALUES */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 mt-2 bg-black/40 p-2.5 rounded border border-zinc-850">
            <div className="flex justify-between items-center pb-1 border-b border-zinc-900">
              <span className="text-zinc-500">🗡️ Ataque:</span>
              <span className="text-yellow-400 font-bold">{playerStats.damage} dmg</span>
            </div>
            <div className="flex justify-between items-center pb-1 border-b border-zinc-900">
              <span className="text-zinc-500">🛡️ Defensa:</span>
              <span className="text-sky-400 font-bold">+{playerStats.defense} def</span>
            </div>
            <div className="flex justify-between items-center pb-1 border-b border-zinc-900">
              <span className="text-zinc-500">🥾 Velocidad:</span>
              <span className="text-amber-500 font-bold">{playerStats.speed.toFixed(1)} m/s</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-zinc-500">🧛 Vampirismo:</span>
              <span className="text-fuchsia-400 font-bold">+{playerStats.vampireRate} hp/kill</span>
            </div>
          </div>

          {/* WALLET */}
          <div className="bg-yellow-950/20 border-2 border-yellow-800/40 p-2.5 rounded-lg flex items-center justify-between text-yellow-500 font-press-start text-[10px] mt-1 shadow-inner">
            <span>🔑 ORO RECOGIDO:</span>
            <span className="text-lg font-bold text-yellow-400">{playerStats.gold}g</span>
          </div>

          <div className="text-[10px] text-zinc-500 bg-zinc-950 p-2 rounded text-center max-w-full">
            Progreso: Piso <strong className="text-zinc-200">{floor}</strong>
            {bossEnraged && <p className="text-red-500 font-black animate-pulse text-[8px] mt-1">¡EL JEFE TIENE FURIA DE PIEDRA!</p>}
          </div>
        </div>

        {/* CENTRAL CANVAS / SCREENS DISPLAY (7 cols) */}
        <div className="lg:col-span-9 flex flex-col gap-3 Order-1 lg:order-2">
          
          <div className={`crt-screen rounded-xl border-4 border-zinc-800 bg-zinc-950 overflow-hidden relative ${crtFilter ? 'crt-flicker' : ''}`}>
            
            {/* CANVAS OBJECT OR MAIN APP STATE SCREENS router */}
            
            {gameState === 'START' && (
              <div className="w-full min-h-[480px] bg-zinc-950 flex flex-col items-center justify-between p-4 sm:p-5 relative animate-fadeIn text-center" id="start-screen">
                
                {/* 1. Header Area with Dungeon Title & Inventory/Chat/Equipo */}
                <div className="w-full flex justify-between items-start">
                  <div className="text-left">
                    <h2 className="text-xl sm:text-2xl font-black font-press-start text-transparent bg-clip-text bg-gradient-to-r from-red-500 via-yellow-400 to-amber-500 tracking-tight leading-normal uppercase drop-shadow-[0_2px_10px_rgba(239,68,68,0.2)]">
                      ⚔️ DUNGEON KNIGHT ⚔️
                    </h2>
                    <p className="text-[10px] text-zinc-400 font-mono mt-1 uppercase tracking-widest">
                      Castillo de la Eternidad • Vestíbulo Principal
                    </p>
                  </div>
                  
                  <div className="flex gap-2">
                    <button
                      onClick={() => setIsChatOpen(true)}
                      className="flex flex-col items-center justify-center p-2 bg-zinc-900 border border-zinc-700 hover:bg-zinc-800 rounded-lg cursor-pointer transition-colors"
                      title="Abrir Chat"
                    >
                      <span className="text-xl mb-1">💬</span>
                      <span className="text-[6px] font-press-start text-blue-400">CHAT</span>
                    </button>
                    <button
                      onClick={() => setIsInventoryOpen(true)}
                      className="flex flex-col items-center justify-center p-2 bg-zinc-900 border border-zinc-700 hover:bg-zinc-800 rounded-lg cursor-pointer transition-colors"
                      title="Abrir Inventario / Equipo"
                    >
                      <span className="text-xl mb-1">🎒</span>
                      <span className="text-[6px] font-press-start text-amber-500">EQUIPO</span>
                    </button>
                  </div>
                </div>

                {/* 2. Castle Canvas in the center depicting the knight */}
                <div className="w-full my-3 max-w-2xl px-2">
                  <LobbyCastleCanvas 
                    playerName={playerName} 
                    partyMembers={partyMembers}
                    initialWeaponTier={profile?.weaponTier || 1}
                    initialShieldTier={profile?.shieldTier || 0}
                    onEquipChange={handleLobbyEquipChange}
                    onLeaveParty={handleLeaveParty}
                    hasParty={!!profile?.partyId}
                    isPartySync={profile?.isPartySync === true}
                    onTogglePartySync={handleTogglePartySync}
                  />
                </div>

                {/* 3. Footer Action Controls Deck */}
                <div className="w-full max-w-md flex flex-col items-center justify-center gap-3 font-mono bg-zinc-900/60 p-3 rounded-lg border border-zinc-800">
                  <div className="w-full text-left">
                    <label className="block text-[8px] text-zinc-500 font-press-start mb-1 uppercase tracking-wider">
                      📝 APODO DE TU HEROE:
                    </label>
                    <input
                      type="text"
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value.toUpperCase().slice(0, 10))}
                      className="w-full bg-zinc-950 text-center font-press-start text-[10px] border border-zinc-700 py-1.5 rounded text-yellow-400 tracking-widest focus:outline-none focus:border-red-500 uppercase"
                      placeholder="HEROE"
                    />
                  </div>

                  {isMatchmaking ? (
                    <div className="flex flex-col gap-2 w-full text-center">
                       <span className="font-press-start text-xs text-yellow-500 animate-pulse">Buscando emparejamiento...</span>
                       <span className="font-mono text-xs text-zinc-400">{matchmakingTime}s</span>
                       <button
                          onClick={cancelMatchmaking}
                          className="w-full font-press-start text-[9px] bg-zinc-800 hover:bg-zinc-700 active:scale-95 text-white font-bold border border-zinc-600 rounded-lg py-3 transition-all duration-200"
                       >
                          ❌ CANCELAR
                       </button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 w-full">
                      <button
                        onClick={startMatchmaking}
                        className="w-full font-press-start text-[10px] bg-gradient-to-r from-yellow-600 to-amber-500 hover:from-yellow-500 hover:to-amber-400 active:scale-95 text-black font-extrabold border-2 border-yellow-300 rounded py-3 transition-all tracking-wider cursor-pointer shadow-md shadow-yellow-900/40 uppercase"
                      >
                        ⚔️ JUGAR PVP 1VS1
                      </button>
                      <button
                        onClick={() => startNewGame('ARENA_BOTS')}
                        className="w-full font-press-start text-[10px] bg-red-600 hover:bg-red-700 active:scale-95 text-white font-bold border-2 border-red-400 rounded py-3 transition-all tracking-wider cursor-pointer shadow-md shadow-red-950/50 uppercase animate-pulse hover:animate-none"
                      >
                        ⚔️ MODO ARENA BOTS
                      </button>
                    </div>
                  )}
                </div>

              </div>
            )}

            {gameState === 'PLAYING' && (
              <div className="relative">
                {/* Visual score banner overlay top */}
                <div className="absolute top-2 left-2 bg-black/70 border border-zinc-800 px-3 py-1.5 rounded font-press-start text-[9px] text-zinc-300 flex items-center gap-3 z-10 pointer-events-none">
                  <span>PUNTOS: <strong className="text-yellow-400">{totalScore}</strong></span>
                  <span className="text-zinc-600">|</span>
                  <span>PISO: <strong className="text-blue-400">{floor}</strong></span>
                </div>

                <div className="absolute top-2 right-2 bg-black/70 border border-zinc-800 px-3 py-1.5 rounded font-mono text-[9px] text-zinc-400 flex items-center gap-1.5 z-10 pointer-events-none">
                  <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping"></span>
                  <span>MONSTRUOS VIVIOS: <strong className="text-red-400">{enemiesRef.current.length}</strong></span>
                </div>

                {/* Exit Portal hint if inactive */}
                {!portalRef.current.active && enemiesRef.current.length > 0 && (
                  <div className="absolute bottom-2 left-2 bg-zinc-950/80 border border-red-950 px-2 py-1.5 rounded font-mono text-[8px] text-red-400 z-10 pointer-events-none animate-pulse">
                    ⚠️ Elimina monstruos para abrir portal de salida
                  </div>
                )}

                {portalRef.current.active && (
                  <div className="absolute bottom-2 left-2 bg-blue-950/80 border border-blue-400 px-2.5 py-1.5 rounded font-press-start text-[8px] text-blue-300 z-10 pointer-events-none animate-bounce">
                    🌀 ¡PORTAL ACTIVO! Dirígete a la luz
                  </div>
                )}

                {/* The core responsive 640x480 canvas */}
                <canvas
                  ref={canvasRef}
                  width={CANVAS_WIDTH}
                  height={CANVAS_HEIGHT}
                  className="pixel-art w-full h-[480px] block cursor-crosshair"
                />
              </div>
            )}

            {/* Inventory Overlay */}
        {isInventoryOpen && (
          <div className="absolute inset-0 z-50 bg-black/95 flex flex-col items-center justify-center text-white p-8 animate-fadeIn">
            <h2 className="text-4xl font-press-start text-emerald-400 mb-8">INVENTARIO</h2>
            <div className="border-4 border-zinc-700 p-12 rounded-lg bg-zinc-900 w-full max-w-lg text-center">
              <p className="text-2xl font-mono text-zinc-400">Vacío</p>
            </div>
            <button
               onClick={() => setIsInventoryOpen(false)}
               className="mt-12 bg-emerald-700 hover:bg-emerald-600 px-8 py-4 rounded-lg font-press-start text-sm transition-all"
            >
              CERRAR
            </button>
          </div>
        )}

        {/* Chat Overlay */}
        {isChatOpen && profile && (
          <ChatOverlay onClose={() => setIsChatOpen(false)} currentUserProfile={profile} />
        )}
        {isRankOpen && profile && (
          <RankModal onClose={() => setIsRankOpen(false)} profile={profile} />
        )}

        {/* Previous UIs */}
        {gameState === 'SHOP' && (
              <div className="w-full h-[480px] bg-zinc-950 p-5 sm:p-7 flex flex-col justify-between overflow-y-auto font-mono text-zinc-200 z-10 relative animate-fadeIn" id="dungeon-shop">
                
                {/* Shop Banner heading */}
                <div className="border-b-2 border-zinc-800 pb-2">
                  <div className="flex justify-between items-center flex-wrap gap-2">
                    <div>
                      <h2 className="text-base sm:text-lg font-bold font-press-start text-yellow-400 uppercase">
                        🏪 TIENDA MARAVILLOSA
                      </h2>
                      <p className="text-xs text-zinc-500 font-mono">
                        Piso {floor} completado. Gasta tu oro en sabias mejoras antes de descender.
                      </p>
                    </div>
                    
                    <div className="bg-yellow-950 border-2 border-gold-800 px-3 py-1.5 rounded text-yellow-400 text-sm font-press-start">
                      ORO: {playerStats.gold}g
                    </div>
                  </div>
                </div>

                {/* Upgrades grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 my-4">
                  {SHOP_ITEMS.map((item) => {
                    const isAffordable = playerStats.gold >= item.cost;
                    
                    // Show current tiers context for visual feel
                    let tierText = '';
                    if (item.id === 'weapon_upgrade') tierText = ` (Nivel actual: ${playerStats.weaponTier})`;
                    if (item.id === 'shield_upgrade') tierText = ` (Nivel actual: ${playerStats.shieldTier})`;

                    return (
                      <div 
                        key={item.id}
                        className={`p-3 rounded-lg border-2 flex items-start gap-3 transition-colors ${
                          isAffordable 
                            ? 'bg-zinc-900 border-zinc-700 hover:border-yellow-500' 
                            : 'bg-zinc-900/40 border-zinc-850 opacity-60'
                        }`}
                      >
                        <span className="text-2xl pt-1">{item.icon}</span>
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between items-center flex-wrap">
                            <h4 className="font-bold text-zinc-200 text-xs sm:text-sm truncate">
                              {item.name}{tierText}
                            </h4>
                            <span className="text-yellow-400 font-press-start text-[10px] bg-yellow-950/40 px-1 py-0.5 rounded shrink-0">
                              {item.cost}g
                            </span>
                          </div>
                          <p className="text-zinc-400 text-xs font-mono mt-1 min-h-[32px] leading-tight">
                            {item.description}
                          </p>
                          
                          <button
                            onClick={() => purchaseUpgrade(item)}
                            disabled={!isAffordable}
                            className={`w-full text-center mt-2.5 py-1.5 px-3 rounded font-press-start text-[9px] font-semibold transition-transform select-none cursor-pointer ${
                              isAffordable
                                ? 'bg-yellow-600 hover:bg-yellow-700 text-zinc-950 font-bold active:scale-95'
                                : 'bg-zinc-850 text-zinc-500 cursor-not-allowed'
                            }`}
                          >
                            COMPRAR MEJORA
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Proceed button */}
                <div className="border-t-2 border-zinc-800 pt-4 flex flex-col sm:flex-row justify-between items-center gap-3">
                  <div className="text-xs text-zinc-400">
                    💖 Salud actual: <strong className="text-rose-400">{playerStats.hp}/{playerStats.maxHp} HP</strong>
                  </div>
                  
                  <button
                    onClick={resumeToNextFloor}
                    className="font-press-start text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold border-2 border-emerald-400 rounded px-6 py-3 tracking-wider cursor-pointer animate-pulse active:scale-95 transition-transform"
                    id="btn-next-dungeon"
                  >
                    🚀 DESCENDER AL PISO {floor + 1} ⚔️
                  </button>
                </div>

              </div>
            )}

            {gameState === 'GAMEOVER' && (
              <div className="w-full h-[480px] bg-black/95 p-6 flex flex-col items-center justify-center text-center z-10 relative animate-fadeIn" id="gameover-screen">
                <span className="text-5xl mb-3">💀</span>
                <h2 className="text-2xl sm:text-3xl font-black font-press-start text-red-600 tracking-wider animate-pulse uppercase">
                  HAS MUERTO
                </h2>
                <p className="text-zinc-500 font-mono text-xs mt-1.5 uppercase">
                  HASTA AQUÍ LLEGÓ EL HONOR DE {playerName || 'TU CABALLERO'}
                </p>

                <div className="bg-zinc-900 border-2 border-red-900 rounded p-4 max-w-sm w-full my-5 font-mono text-xs text-zinc-300">
                  <h3 className="font-bold text-red-400 border-b border-red-950 pb-2 mb-2 font-press-start text-[10px]">
                    📊 RESUMEN DE LA BATALLA:
                  </h3>
                  <div className="flex justify-between py-1 border-b border-zinc-850">
                    <span className="text-zinc-500">Puntaje acumulado:</span>
                    <span className="text-yellow-400 font-bold">{totalScore} PTS</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-zinc-850">
                    <span className="text-zinc-500">Nivel de Héroe:</span>
                    <span className="text-blue-400 font-bold">Nivel {playerStats.level}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-zinc-500">Piso de caída:</span>
                    <span className="text-orange-400 font-bold">Piso {floor}</span>
                  </div>
                </div>

                <div className="flex gap-4">
                  <button
                    onClick={() => startNewGame(gameMode)}
                    className="font-press-start text-[10px] bg-red-600 hover:bg-red-700 text-white border-2 border-red-400 rounded px-6 py-3 tracking-widest cursor-pointer active:scale-95 transition-transform"
                    id="btn-restart-game"
                  >
                    ⚔️ VOLVER A INTENTAR
                  </button>

                  <button
                    onClick={() => setGameState('START')}
                    className="font-press-start text-[10px] bg-zinc-900 hover:bg-zinc-800 text-zinc-400 border-2 border-zinc-700 rounded px-5 py-3 cursor-pointer"
                    id="btn-exit-lobby"
                  >
                    VOLVER AL MENÚ
                  </button>
                </div>
              </div>
            )}

          </div>

          {/* Touch interactive VirtualPad for mobile user assistance during gameplay state */}
          {gameState === 'PLAYING' && (
            <div className="block mt-1 animate-fadeIn">
              <VirtualPad 
                onDirectionPress={(dir) => {
                  virtualDirectionRef.current = dir;
                }}
                onAttack={triggerAttack}
              />
            </div>
          )}

        </div>
      </main>

      {/* 3. High Scores & Leaderboard rankings lower area */}
      <footer className="w-full max-w-5xl mt-6 border-t-2 border-zinc-900 pt-5 grid grid-cols-1 md:grid-cols-2 gap-5 font-mono">
        <div>
          <h3 className="text-yellow-400 font-bold text-xs flex items-center gap-1.5 font-press-start mb-3 uppercase">
            <Trophy className="w-4 h-4 text-yellow-500" /> TOP RUGIDORES MAZMORRAS
          </h3>
          
          <div className="bg-zinc-900/60 border border-zinc-800 rounded-lg p-3 text-xs divide-y divide-zinc-800">
            {highScores.length === 0 ? (
              <p className="text-zinc-500 p-2 text-center">No hay herederos aún.</p>
            ) : (
              highScores.map((score, idx) => (
                <div key={idx} className="flex justify-between items-center py-2">
                  <div className="flex items-center gap-2">
                    <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                      idx === 0 ? 'bg-yellow-500 text-zinc-950 font-black' :
                      idx === 1 ? 'bg-zinc-400 text-zinc-950' :
                      idx === 2 ? 'bg-amber-600 text-white' : 'bg-zinc-800 text-zinc-400'
                    }`}>
                      {idx + 1}
                    </span>
                    <span className="font-press-start text-[9px] text-zinc-200">{score.name}</span>
                  </div>
                  <div className="flex gap-4 font-bold text-[11px]">
                    <span className="text-zinc-500 font-mono text-[10px]">Piso {score.floor}</span>
                    <span className="text-yellow-400">{score.score} pts</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-zinc-900/40 border border-zinc-850 p-4 rounded-lg text-xs space-y-2 text-zinc-400">
          <h4 className="font-bold text-zinc-300 flex items-center gap-1">
            <Terminal className="w-4 h-4 text-indigo-400" /> CONSEJOS TÁCTICOS
          </h4>
          <p>
            💡 <strong className="text-zinc-200">El Golem de Piedra (Piso 5)</strong> suele rugir antes de iniciar su embestida enfurecida. ¡Muévete de lado o quédate cerca de los pilares de piedra para que choque contra ellos y quede aturdido temporalmente!
          </p>
          <p>
            💡 <strong className="text-zinc-200">Recarga Estamina</strong>: Atacar agota tus fuerzas. Si te cercan los enemigos, corre en círculos cortos para reponer tu medidor de energía verde y poder propinar golpes de gracia críticos de nuevo.
          </p>
          <div className="text-[10px] text-zinc-650 flex justify-between items-center pt-2 font-mono">
            <span>Versión 2.1.2 Retro Synth Stable</span>
            <span>Estilo 1985 Arcade</span>
          </div>
        </div>
      </footer>

    </div>
  );
}
