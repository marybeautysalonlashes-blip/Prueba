// Core TypeScript interfaces for Dungeon Knight retro game

export type GameStateStatus = 'START' | 'ABILITY_SELECT' | 'PLAYING' | 'SHOP' | 'GAMEOVER' | 'VICTORY';

export interface PlayerStats {
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  level: number;
  exp: number;
  nextLevelExp: number;
  gold: number;
  damage: number;
  defense: number;
  speed: number;
  vampireRate: number; // HP healed per kill
  staminaRegen: number; // per frame
  weaponTier: number;
  shieldTier: number;
}

export type EnemyType = 'SLIME' | 'SKELETON' | 'GHOST' | 'BOSS_GOLEM' | 'PVP_BOT';

export interface Enemy {
  id: string;
  type: EnemyType;
  x: number; // absolute grid/canvas coords
  y: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  color: string;
  name: string;
  facing: 'left' | 'right';
  animFrame: number;
  animTimer: number;
  frozenTimer?: number;
  abilityCooldown?: number;
  state: 'idle' | 'chasing' | 'cooldown' | 'golem_charge';
  stateTimer: number;
  targetX?: number; // target coordinates for ghosts or charging golems
  targetY?: number;
  pointsValue: number;
  goldValue: number;
}

export interface Chest {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opened: boolean;
  type: 'gold' | 'potion' | 'weapon_upgrade';
  goldAmount?: number;
}

export interface Coin {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  value: number;
  animFrame: number;
  vy: number; // velocity for bounce physical effect
  bounceCount: number;
}

export interface Potion {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  type: 'health' | 'stamina';
}

export interface Portal {
  x: number;
  y: number;
  width: number;
  height: number;
  active: boolean;
}

export interface Trap {
  id: string;
  x: number;
  y: number;
  type: 'SPIKE';
  state: 'inactive' | 'warning' | 'active';
  timer: number;
  damage: number;
}

export interface Particle {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  alpha: number;
  vy: number;
  life: number;
}

export interface ShopItem {
  id: string;
  name: string;
  description: string;
  cost: number;
  statAffected: keyof PlayerStats;
  multiplier?: number;
  flatIncrease?: number;
  icon: string;
  tier?: number;
  maxTier?: number;
}

export interface HighScore {
  name: string;
  score: number;
  floor: number;
  date: string;
}
