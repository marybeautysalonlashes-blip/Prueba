// Pixel Art Helpers and Grid generators for Dungeon Knight game gameplay

import { Enemy, Potion, Chest, Coin, Portal, Trap, EnemyType, PlayerStats } from './types';

export const CANVAS_WIDTH = 640;
export const CANVAS_HEIGHT = 480;
export const TILE_SIZE = 32;
export const COLS = 20; // 640 / 32
export const ROWS = 15; // 480 / 32

// Types of tiles
export const TILE_FLOOR = 0;
export const TILE_WALL = 1;
export const TILE_PORTAL = 2;
export const TILE_PILLAR = 5;

/**
 * Procedural Map Generator based on dungeon floor level
 */
export function generateDungeonMap(floor: number): {
  grid: number[][];
  enemies: Enemy[];
  chests: Chest[];
  coins: Coin[];
  potions: Potion[];
  traps: Trap[];
  portal: Portal;
  spawnPlayerX: number;
  spawnPlayerY: number;
} {
  const grid: number[][] = Array(ROWS).fill(null).map(() => Array(COLS).fill(TILE_FLOOR));
  
  // 1. Build solid walls as borders
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (r === 0 || r === ROWS - 1 || c === 0 || c === COLS - 1) {
        grid[r][c] = TILE_WALL;
      }
    }
  }

  // 2. Spawn interior walls / obstacles / pillars depending on floor
  const innerCols = COLS - 2;
  const innerRows = ROWS - 2;
  
  // Preset styles based on floor to make each Battle Royale arena extremely dynamic
  const styleSeed = (floor % 3);
  
  if (styleSeed === 0) {
    // ⚔️ "Arena de Refugios en Esquinas & Bosque Central"
    // Build cozy log cabin shacks in corners (as pillars) and scatter oaks/pines as wall tiles
    // Top-right corner shelter (near top-right)
    grid[2][COLS - 3] = TILE_PILLAR;
    grid[3][COLS - 3] = TILE_PILLAR;
    grid[3][COLS - 2] = TILE_PILLAR;
    
    // Bottom-left corner shelter
    grid[ROWS - 3][2] = TILE_PILLAR;
    grid[ROWS - 3][3] = TILE_PILLAR;
    grid[ROWS - 2][3] = TILE_PILLAR;

    // Scatter some trees in the center area to block straight line of sight for strategic 1vs1 play
    const treeCoords = [
      { r: 5, c: 7 }, { r: 5, c: 12 },
      { r: 9, c: 7 }, { r: 9, c: 12 },
      { r: 7, c: 5 }, { r: 7, c: 14 },
      { r: 4, c: 9 }, { r: 10, c: 10 }
    ];
    for (const coord of treeCoords) {
      grid[coord.r][coord.c] = TILE_WALL;
    }

  } else if (styleSeed === 1) {
    // ⚔️ "El Gran Claro - Arena 1vs1 Máxima"
    // Leaves a huge open grassy battlefield in the absolute center for epic head-to-head fights!
    // A protective circular wooden shield hedge on the sides
    for (let r = 3; r < ROWS - 3; r++) {
      grid[r][4] = TILE_WALL; // Left tree treeline
      grid[r][COLS - 5] = TILE_WALL; // Right tree treeline
    }
    // Gaps in the trees to allow flank paths
    grid[Math.floor(ROWS / 2)][4] = TILE_FLOOR;
    grid[Math.floor(ROWS / 2)][COLS - 5] = TILE_FLOOR;

    // Small log shacks in East and West for loot spots
    grid[6][2] = TILE_PILLAR;
    grid[7][2] = TILE_PILLAR;
    grid[8][2] = TILE_PILLAR;

    grid[6][COLS - 3] = TILE_PILLAR;
    grid[7][COLS - 3] = TILE_PILLAR;
    grid[8][COLS - 3] = TILE_PILLAR;

  } else {
    // ⚔️ "Campo de Bosques Cerrados y Setos de Madera"
    // Multiple tiny log covers and pine clusters scattered for extreme close-quarters battle!
    // Row 3 log covers
    grid[3][6] = TILE_PILLAR;
    grid[3][13] = TILE_PILLAR;
    // Row 11 log covers
    grid[11][6] = TILE_PILLAR;
    grid[11][13] = TILE_PILLAR;

    // Random pine trees
    for (let i = 0; i < 16; i++) {
      const r = Math.floor(Math.random() * (innerRows - 2)) + 2;
      const c = Math.floor(Math.random() * (innerCols - 2)) + 2;
      // safety clearance for spawns
      if (r < 4 && c < 4) continue;
      // safety clearance for center 1vs1 area
      if (r >= 6 && r <= 8 && c >= 8 && c <= 11) continue;
      grid[r][c] = TILE_WALL;
    }
  }

  // 3. Spawning Portal (usually at the bottom-right layout area)
  let portalX = CANVAS_WIDTH - 2.5 * TILE_SIZE;
  let portalY = CANVAS_HEIGHT - 2.5 * TILE_SIZE;
  // Clear walls around portal spawn
  const pr = Math.floor(portalY / TILE_SIZE);
  const pc = Math.floor(portalX / TILE_SIZE);
  grid[pr][pc] = TILE_FLOOR;
  grid[pr-1][pc] = TILE_FLOOR;
  grid[pr][pc-1] = TILE_FLOOR;

  const portal: Portal = {
    x: pc * TILE_SIZE + 4,
    y: pr * TILE_SIZE + 4,
    width: 24,
    height: 24,
    active: false // gets active search trigger after killing most enemies
  };

  // 4. Spawn Player at top left
  const spawnPlayerX = 2 * TILE_SIZE;
  const spawnPlayerY = 2 * TILE_SIZE;
  grid[2][2] = TILE_FLOOR;
  grid[1][2] = TILE_FLOOR;
  grid[2][1] = TILE_FLOOR;

  // 5. Entities arrays
  const enemies: Enemy[] = [];
  const chests: Chest[] = [];
  const coins: Coin[] = [];
  const potions: Potion[] = [];
  const traps: Trap[] = [];

  // 6. Spawn traps depending on floor level
  const numTraps = floor === 1 ? 0 : Math.min(2 + floor * 1.5, 9);
  let spawnedTraps = 0;
  let safetyCounter = 0;
  while (spawnedTraps < numTraps && safetyCounter < 100) {
    safetyCounter++;
    const r = Math.floor(Math.random() * (ROWS - 2)) + 1;
    const c = Math.floor(Math.random() * (COLS - 2)) + 1;
    if (grid[r][c] === TILE_FLOOR && !(r < 4 && c < 4)) {
      traps.push({
        id: `trap-${spawnedTraps}-${r}-${c}`,
        x: c * TILE_SIZE + 4,
        y: r * TILE_SIZE + 4,
        type: 'SPIKE',
        state: 'inactive',
        timer: Math.random() * 90, // desynchronize traps
        damage: 10 + floor * 2
      });
      spawnedTraps++;
    }
  }

  // 7. Spawn chests (at least 1, up to 3)
  const numChests = Math.floor(Math.random() * 2) + 1 + (floor % 2);
  let spawnedChests = 0;
  safetyCounter = 0;
  while (spawnedChests < numChests && safetyCounter < 100) {
    safetyCounter++;
    const r = Math.floor(Math.random() * (ROWS - 2)) + 1;
    const c = Math.floor(Math.random() * (COLS - 2)) + 1;
    if (grid[r][c] === TILE_FLOOR && !(r < 4 && c < 4) && (r !== pr || c !== pc)) {
      const dice = Math.random();
      const type = dice < 0.5 ? 'gold' : dice < 0.85 ? 'potion' : 'weapon_upgrade';
      chests.push({
        id: `chest-${spawnedChests}-${r}-${c}`,
        x: c * TILE_SIZE + 6,
        y: r * TILE_SIZE + 6,
        width: 20,
        height: 20,
        opened: false,
        type,
        goldAmount: type === 'gold' ? 15 + Math.floor(Math.random() * 25) + floor * 5 : undefined
      });
      spawnedChests++;
    }
  }

  // 8. Spawn Enemies based on floor level
  // Floor 5 is always a special boss floor
  const isBossFloor = (floor % 5 === 0);
  
  if (isBossFloor) {
    // Clear a spacious spot in the middle
    const mr = Math.floor(ROWS / 2);
    const mc = Math.floor(COLS / 2);
    // clear grid area
    for (let r = mr - 2; r <= mr + 2; r++) {
      for (let c = mc - 3; c <= mc + 3; c++) {
        if (r > 0 && r < ROWS - 1 && c > 0 && c < COLS - 1) {
          grid[r][c] = TILE_FLOOR;
        }
      }
    }

    // Boss spawning Golem
    enemies.push({
      id: 'boss-golem',
      type: 'BOSS_GOLEM',
      x: mc * TILE_SIZE,
      y: mr * TILE_SIZE,
      width: 44,
      height: 48,
      hp: 350 + floor * 50,
      maxHp: 350 + floor * 50,
      damage: 18 + floor * 4,
      speed: 0,
      color: '#a1a1aa',
      name: '👑 PRO CHAMPION (JEFE)',
      facing: 'left',
      animFrame: 0,
      animTimer: 0,
      state: 'idle',
      stateTimer: 60,
      pointsValue: 500,
      goldValue: 120 + floor * 20
    });

    // Also spawn two helper slimes to distract
    // enemies.push(createEnemy('SLIME', 4 * TILE_SIZE, 6 * TILE_SIZE, floor, 'e-helper-1'));
    // enemies.push(createEnemy('SLIME', 15 * TILE_SIZE, 6 * TILE_SIZE, floor, 'e-helper-2'));

  } else {
    // Regular floor: scale enemy count with floor
    const targetCount = Math.min(3 + floor * 2, 12); // Increasing enemy count
    
    // Choose pool of valid enemy types based on floor:
    // Floor 1: Slime only
    // Floor 2: Slime, Skeleton
    // Floor >= 3: Slime, Skeleton, Ghost
    // Floor >= 5: More ghosts logic can be handled by weighting
    const allowedTypes: EnemyType[] = ['SLIME'];
    if (floor >= 2) allowedTypes.push('SKELETON');
    if (floor >= 3) allowedTypes.push('GHOST');
    if (floor >= 5) allowedTypes.push('GHOST'); // double weight
    if (floor >= 8) allowedTypes.push('GHOST'); // triple weight

    let spawnedEnemies = 0;
    safetyCounter = 0;
    while (spawnedEnemies < targetCount && safetyCounter < 150) {
      safetyCounter++;
      const r = Math.floor(Math.random() * (ROWS - 3)) + 2; // don't spawn near player start
      const c = Math.floor(Math.random() * (COLS - 3)) + 2;
      
      // Ensure we don't spawn right on player, chests, or wall tiles
      if (grid[r][c] === TILE_FLOOR && (r > 4 || c > 4) && (r !== pr || c !== pc)) {
        const typeIndex = Math.floor(Math.random() * allowedTypes.length);
        const type = allowedTypes[typeIndex];
        
        enemies.push(createEnemy(
          type, 
          c * TILE_SIZE, 
          r * TILE_SIZE, 
          floor, 
          `enemy-${spawnedEnemies}-${r}-${c}`
        ));
        
        spawnedEnemies++;
      }
    }
  }

  return {
    grid,
    enemies,
    chests,
    coins,
    potions,
    traps,
    portal,
    spawnPlayerX,
    spawnPlayerY
  };
}

/**
 * Creates individual scaled enemy
 */
export function createEnemy(type: EnemyType, x: number, y: number, floor: number, id: string): Enemy {
  const diffMultiplier = 1 + (floor - 1) * 0.15; // 15% increase in power per level
  
  if (type === 'SLIME') {
    return {
      id,
      type,
      x,
      y,
      width: 24,
      height: 18,
      hp: Math.floor(22 * diffMultiplier),
      maxHp: Math.floor(22 * diffMultiplier),
      damage: Math.floor(7 * diffMultiplier),
      speed: 0,
      color: '#22c55e', // Green slime representation
      name: 'Rival Bronce 🥉',
      facing: 'left',
      animFrame: 0,
      animTimer: 0,
      state: 'idle',
      stateTimer: Math.random() * 40,
      pointsValue: 50,
      goldValue: 3 + Math.floor(Math.random() * 4) + Math.floor(floor * 0.5)
    };
  } else if (type === 'SKELETON') {
    return {
      id,
      type,
      x,
      y,
      width: 22,
      height: 28,
      hp: Math.floor(40 * diffMultiplier),
      maxHp: Math.floor(40 * diffMultiplier),
      damage: Math.floor(12 * diffMultiplier),
      speed: 0,
      color: '#e4e4e7', // bones grey
      name: 'Rival Plata 🥈',
      facing: 'left',
      animFrame: 0,
      animTimer: 0,
      state: 'idle',
      stateTimer: 60,
      pointsValue: 100,
      goldValue: 6 + Math.floor(Math.random() * 6) + floor
    };
  } else {
    // GHOST type
    return {
      id,
      type,
      x,
      y,
      width: 20,
      height: 24,
      hp: Math.floor(32 * diffMultiplier),
      maxHp: Math.floor(32 * diffMultiplier),
      damage: Math.floor(10 * diffMultiplier),
      speed: 0,
      color: '#c084fc', // purple translucent ethereal aura
      name: 'Rival Oro 🥇',
      facing: 'left',
      animFrame: 0,
      animTimer: 0,
      state: 'idle',
      stateTimer: 90,
      pointsValue: 120,
      goldValue: 9 + Math.floor(Math.random() * 8) + floor
    };
  }
}

/**
 * Checks bounding-box collision between two rectangular areas
 */
export function rectCollision(
  r1: { x: number; y: number; width: number; height: number },
  r2: { x: number; y: number; width: number; height: number }
): boolean {
  return (
    r1.x < r2.x + r2.width &&
    r1.x + r1.width > r2.x &&
    r1.y < r2.y + r2.height &&
    r1.y + r1.height > r2.y
  );
}

/**
 * Checks tile grid collision for a moving object
 */
export function checkTileCollision(
  x: number,
  y: number,
  w: number,
  h: number,
  grid: number[][]
): boolean {
  const tL_c = Math.floor(x / TILE_SIZE);
  const tL_r = Math.floor(y / TILE_SIZE);
  
  const tR_c = Math.floor((x + w) / TILE_SIZE);
  const tR_r = Math.floor(y / TILE_SIZE);
  
  const bL_c = Math.floor(x / TILE_SIZE);
  const bL_r = Math.floor((y + h) / TILE_SIZE);
  
  const bR_c = Math.floor((x + w) / TILE_SIZE);
  const bR_r = Math.floor((y + h) / TILE_SIZE);

  // Check boundaries
  if (tL_c < 0 || tR_c >= COLS || tL_r < 0 || bL_r >= ROWS) {
    return true; // collision out of bounds
  }

  // If any corner falls into a wall or pillar, return true
  const points = [
    { r: tL_r, c: tL_c },
    { r: tR_r, c: tR_c },
    { r: bL_r, c: bL_c },
    { r: bR_r, c: bR_c }
  ];

  for (const pt of points) {
    const tileType = grid[pt.r][pt.c];
    if (tileType === TILE_WALL || tileType === TILE_PILLAR) {
      return true;
    }
  }

  return false;
}

/**
 * Draws custom Pixel Art assets directly onto the 2D Context
 */
export function drawPixelPlayer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: 'left' | 'right' | 'up' | 'down',
  isAttacking: boolean,
  attackProgress: number,
  stats: PlayerStats,
  frame: number,
  isOgre: boolean = false
) {
  ctx.save();
  
  if (isOgre) {
    // Furia Ogresca scales up to double size and adds green tint mapping
    ctx.translate(x + 12, y + 12);
    ctx.scale(2, 2);
    ctx.translate(-(x + 12), -(y + 12));
  }

  // Flip horizontal if facing left
  if (facing === 'left') {
    ctx.translate(x + 16, y);
    ctx.scale(-1, 1);
    ctx.translate(-(x + 16), -y);
  }

  const px = x;
  const py = y;

  // Draw Shadow cylinder bottom
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fillRect(px + 4, py + 26, 24, 5);

  // 1. Draw Cloak/Armor depending on tier
  // Leg animation bob
  const bobY = frame % 20 < 10 ? 0 : 1;

  if (isOgre) {
    // ---- HIGHLY DETAILED OGRO MODE ----
    
    // Shadow base slightly larger
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(px + 2, py + 26, 28, 6);

    // Ogre Legs
    ctx.fillStyle = '#14532d'; // Dark green thick legs
    ctx.fillRect(px + 6, py + 20 + bobY, 8, 8);
    ctx.fillRect(px + 18, py + 20 + bobY, 8, 8);
    // Green toes
    ctx.fillStyle = '#16a34a'; 
    ctx.fillRect(px + 4, py + 26 + bobY, 10, 3);
    ctx.fillRect(px + 18, py + 26 + bobY, 10, 3);

    // Loincloth / Skirt
    ctx.fillStyle = '#451a03'; // Dark brown leather
    ctx.fillRect(px + 5, py + 16 + bobY, 22, 6);
    // Belt
    ctx.fillStyle = '#78350f'; 
    ctx.fillRect(px + 4, py + 15 + bobY, 24, 3);
    // Skull buckle
    ctx.fillStyle = '#cbd5e1'; 
    ctx.fillRect(px + 13, py + 14 + bobY, 6, 5);
    ctx.fillStyle = '#1e293b'; 
    ctx.fillRect(px + 14, py + 15 + bobY, 1, 1);
    ctx.fillRect(px + 17, py + 15 + bobY, 1, 1);

    // Massive Torso
    ctx.fillStyle = '#16a34a'; // Green Skin
    ctx.fillRect(px + 2, py + 6 + bobY, 28, 10);
    
    // Muscles (Abs and Pecs detail)
    ctx.fillStyle = '#15803d'; // Darker skin tone for shading
    ctx.fillRect(px + 4, py + 12 + bobY, 10, 2); // left pec
    ctx.fillRect(px + 18, py + 12 + bobY, 10, 2); // right pec
    ctx.fillRect(px + 14, py + 14 + bobY, 4, 4); // abs
    ctx.fillRect(px + 10, py + 15 + bobY, 3, 2);
    ctx.fillRect(px + 19, py + 15 + bobY, 3, 2);

    // Red Warpaint (Tribal slashes)
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(px + 2, py + 8 + bobY, 6, 6); // Left shoulder tattoo
    ctx.fillRect(px + 24, py + 8 + bobY, 6, 6); // Right shoulder tattoo
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(px + 4, py + 9 + bobY, 2, 4);

    // Big brutal head
    ctx.fillStyle = '#16a34a'; 
    ctx.fillRect(px + 8, py - 2 + bobY, 16, 10);
    // Messy Topknot Hair
    ctx.fillStyle = '#171717';
    ctx.fillRect(px + 6, py - 4 + bobY, 20, 4);
    ctx.fillRect(px + 12, py - 8 + bobY, 8, 4);
    
    // Angry Ogre Face details
    ctx.fillStyle = '#064e3b'; // deep furrowed brow
    ctx.fillRect(px + 6, py + bobY, 8, 2);
    ctx.fillRect(px + 18, py + bobY, 8, 2);

    // Burning Red Eyes
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(px + 8, py + 2 + bobY, 4, 3);
    ctx.fillRect(px + 20, py + 2 + bobY, 4, 3);
    // Eye glow
    ctx.fillStyle = '#fca5a5';
    ctx.fillRect(px + 9, py + 3 + bobY, 1, 1);
    ctx.fillRect(px + 21, py + 3 + bobY, 1, 1);

    // Massive Jaw / Underbite
    ctx.fillStyle = '#15803d';
    ctx.fillRect(px + 10, py + 5 + bobY, 12, 4);

    // Large Yellow Tusks
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(px + 8, py + 3 + bobY, 3, 6);
    ctx.fillRect(px + 21, py + 3 + bobY, 3, 6);
    ctx.fillStyle = '#fef9c3'; // tusk tips
    ctx.fillRect(px + 8, py + 2 + bobY, 1, 1);
    ctx.fillRect(px + 23, py + 2 + bobY, 1, 1);
    
  } else {
    // ---- STANDARD KNIGHT ----
    // Tier 1: Red Cloak, Tier 2: Blue Knight, Tier 3: Gold Paladin
    const armorColors = [
      { cloth: '#ef4444', metal: '#71717a', trim: '#b91c1c' }, // Tier 1
      { cloth: '#3b82f6', metal: '#cbd5e1', trim: '#1d4ed8' }, // Tier 2
      { cloth: '#8b5cf6', metal: '#e2e8f0', trim: '#6d28d9' }, // Tier 3
      { cloth: '#fbbf24', metal: '#1e293b', trim: '#d97706' }, // Tier 4 Gold
    ];
    const tierConfig = armorColors[Math.min(stats.weaponTier - 1, armorColors.length - 1)];
    const clothColor = tierConfig.cloth;
    const metalColor = tierConfig.metal;
    const trimColor = tierConfig.trim;

    // Legs / Boots
    ctx.fillStyle = '#18181b'; // Black iron socks
    ctx.fillRect(px + 8, py + 22 + bobY, 5, 5);
    ctx.fillRect(px + 19, py + 22 + bobY, 5, 5);
    // Boots boots boots!
    ctx.fillStyle = trimColor;
    ctx.fillRect(px + 7, py + 25 + bobY, 7, 2);
    ctx.fillRect(px + 18, py + 25 + bobY, 7, 2);

    // Body / Torso
    ctx.fillStyle = clothColor; // Fabric base
    ctx.fillRect(px + 6, py + 10 + bobY, 20, 13);
    ctx.fillStyle = metalColor; // Steel breastplate
    ctx.fillRect(px + 8, py + 11 + bobY, 16, 11);
    ctx.fillStyle = '#ef4444'; // Red ruby crest of health
    ctx.fillRect(px + 15, py + 13 + bobY, 2, 3);

    // Arms and Shield (if player bought shield)
    if (stats.shieldTier > 0) {
      // Shield on left back/arm (facing direction is flipped accordingly)
      ctx.fillStyle = '#d4d4d8';
      ctx.fillRect(px + 1, py + 11 + bobY, 4, 10);
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(px + 2, py + 13 + bobY, 2, 6);
    }

    // Head / Helmet
    ctx.fillStyle = metalColor; // Steel plate
    ctx.fillRect(px + 8, py + 2 + bobY, 16, 9);
    // Helmet visor slit
    ctx.fillStyle = '#18181b';
    ctx.fillRect(px + 10, py + 5 + bobY, 14, 2);
    // Glowing blue visor light
    ctx.fillStyle = '#06b6d4';
    ctx.fillRect(px + 14, py + 5 + bobY, 4, 1);
  }

  // Weapon / Sword drawing
  if (isAttacking) {
    // Sword slash rotation overlay
    const angle = attackProgress * Math.PI - (Math.PI / 4); // from -45 to 135 deg
    ctx.save();
    ctx.translate(px + 24, py + 16);
    ctx.rotate(angle);

    if (isOgre) {
      // Big green fists thrusting instead of sword
      ctx.fillStyle = '#16a34a'; // Main Arm/Fist
      ctx.fillRect(4, -10, 20, 16); 
      // Knuckles
      ctx.fillStyle = '#14532d';
      ctx.fillRect(20, -8, 6, 4);
      ctx.fillRect(20, -2, 6, 4);
      // Red warpaint on fist
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(10, -6, 4, 8);
    } else {
      // Draw sword blade
      const swordColors = ['#9ca3af', '#60a5fa', '#a78bfa', '#fbbf24']; // steel -> blue -> lightning -> cosmic gold
      const sc = swordColors[Math.min(stats.weaponTier - 1, swordColors.length - 1)];

      ctx.fillStyle = '#78350f'; // hilt
      ctx.fillRect(0, -3, 6, 2);
      ctx.fillStyle = '#eab308'; // pommel / guard
      ctx.fillRect(5, -6, 2, 8);
      // Blade
      ctx.fillStyle = sc;
      ctx.fillRect(7, -4, 22, 4);
      ctx.fillStyle = '#ffffff'; // shiny blade top
      ctx.fillRect(10, -4, 16, 1);
    }
    
    ctx.restore();

    // Swipe arc drawing overlay
    ctx.beginPath();
    ctx.arc(px + 24, py + 16, 26, -Math.PI / 3, Math.PI / 2);
    ctx.strokeStyle = isOgre ? 'rgba(34, 197, 94, 0.5)' : 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = isOgre ? 6 : 3;
    ctx.stroke();
  } else {
    // Idle sword resting context
    if (isOgre) {
      // Just resting big green arm
      ctx.fillStyle = '#16a34a'; // Main Arm
      ctx.fillRect(px + 22, py + 11 + bobY, 10, 10);
      ctx.fillStyle = '#14532d'; // Knuckles
      ctx.fillRect(px + 28, py + 18 + bobY, 4, 3);
      ctx.fillStyle = '#dc2626'; // Warpaint strip
      ctx.fillRect(px + 24, py + 12 + bobY, 2, 8);
    } else {
      const swordColors = ['#9ca3af', '#3b82f6', '#8b5cf6', '#eab308'];
      const sc = swordColors[Math.min(stats.weaponTier - 1, swordColors.length - 1)];
      
      ctx.fillStyle = '#78350f'; // hilt
      ctx.fillRect(px + 26, py + 15 + bobY, 2, 4);
      ctx.fillStyle = '#eab308'; // crossguard
      ctx.fillRect(px + 24, py + 13 + bobY, 6, 2);
      // Blade pointing down
      ctx.fillStyle = sc;
      ctx.fillRect(px + 26, py + 5 + bobY, 2, 8);
    }
  }

  ctx.restore();
}

/**
 * Draw decorative walls, stone, tiles on canvas
 */
export function drawTile(
  ctx: CanvasRenderingContext2D,
  tile: number,
  x: number,
  y: number,
  frame: number,
  rIndex: number,
  cIndex: number
) {
  if (tile === TILE_WALL) {
    // 1. Draw a grass ground background first so trees sit beautifully in the map
    const isAlt = (rIndex + cIndex) % 2 === 0;
    ctx.fillStyle = isAlt ? '#14532d' : '#166534'; // Lush green forest ground
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

    // 2. Draw trunk
    ctx.fillStyle = '#4a2c11'; // Dark wood trunk
    ctx.fillRect(x + TILE_SIZE / 2 - 3, y + 14, 6, 18);
    ctx.fillStyle = '#301c0b'; // Trunk shadow
    ctx.fillRect(x + TILE_SIZE / 2, y + 14, 3, 18);

    // 3. Leafy green crown structure layered
    // Bottom leaves layer
    ctx.fillStyle = '#0f5132'; // Under shadow leaves
    ctx.beginPath();
    ctx.arc(x + TILE_SIZE / 2, y + 12, 13, 0, Math.PI * 2);
    ctx.fill();

    // Medium leaves layer
    ctx.fillStyle = '#198754'; // Medium forestry green
    ctx.beginPath();
    ctx.arc(x + TILE_SIZE / 2 - 2, y + 9, 10, 0, Math.PI * 2);
    ctx.fill();

    // Highlight leaves layer
    ctx.fillStyle = '#22c55e'; // Bright sunlit leaves
    ctx.beginPath();
    ctx.arc(x + TILE_SIZE / 2 - 3, y + 6, 7, 0, Math.PI * 2);
    ctx.fill();

    // Small light-colored highlights
    ctx.fillStyle = '#a3e635'; // Lime highlight dot
    ctx.fillRect(x + TILE_SIZE / 2 - 5, y + 4, 3, 3);
  } else if (tile === TILE_PILLAR) {
    // Log cabin planks (horizontal rustic wood)
    ctx.fillStyle = '#1c0d02'; // Underlay shadow
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

    // Plank 1 (Top)
    ctx.fillStyle = '#78350f'; // Warm cedar wood
    ctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, 8);
    ctx.fillStyle = '#9a3412'; // Plank bright edge
    ctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, 2);
    ctx.fillStyle = '#451a03'; // Plank bottom shadow
    ctx.fillRect(x + 1, y + 7, TILE_SIZE - 2, 2);

    // Plank 2 (Middle)
    ctx.fillStyle = '#653110'; // Warm cedar wood body
    ctx.fillRect(x + 1, y + 10, TILE_SIZE - 2, 10);
    ctx.fillStyle = '#7c3a0d'; // highlights
    ctx.fillRect(x + 1, y + 10, TILE_SIZE - 2, 2);
    ctx.fillStyle = '#3f1a01'; // Plank shadow
    ctx.fillRect(x + 1, y + 18, TILE_SIZE - 2, 2);

    // Plank 3 (Bottom)
    ctx.fillStyle = '#4c1d05'; // Dark bottom log
    ctx.fillRect(x + 1, y + 21, TILE_SIZE - 2, 9);
    ctx.fillStyle = '#5c2207'; // highlights
    ctx.fillRect(x + 1, y + 21, TILE_SIZE - 2, 2);
    
    // Tiny gold nails on corners for detail
    ctx.fillStyle = '#ca8a04';
    ctx.fillRect(x + 3, y + 4, 2, 2);
    ctx.fillRect(x + TILE_SIZE - 5, y + 4, 2, 2);
    ctx.fillRect(x + 3, y + 14, 2, 2);
    ctx.fillRect(x + TILE_SIZE - 5, y + 14, 2, 2);
    ctx.fillRect(x + 3, y + 24, 2, 2);
    ctx.fillRect(x + TILE_SIZE - 5, y + 24, 2, 2);
  } else {
    // Default Floor: Elegant bright green Battle Royale grassy pitch!
    const isAlt = (rIndex + cIndex) % 2 === 0;
    ctx.fillStyle = isAlt ? '#14532d' : '#166534'; // Lush rich green values
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

    // Add cute pixel-art wild flower petals & grass weed stems to break patterns
    const patternSeed = (rIndex * 7 + cIndex * 13) % 10;
    
    if (patternSeed === 1 || patternSeed === 4) {
      // Grass weed stems
      ctx.fillStyle = '#22c55e'; // Bright active green highlight
      ctx.fillRect(x + 8, y + 14, 2, 6);
      ctx.fillRect(x + 10, y + 10, 2, 10);
      ctx.fillRect(x + 12, y + 16, 2, 4);
    } else if (patternSeed === 2) {
      // Small yellow flowers
      ctx.fillStyle = '#22c55e'; // green stem
      ctx.fillRect(x + 16, y + 18, 2, 6);
      ctx.fillStyle = '#facc15'; // yellow bulb
      ctx.fillRect(x + 14, y + 14, 4, 4);
      ctx.fillStyle = '#ffffff'; // white center
      ctx.fillRect(x + 15, y + 15, 2, 2);
    } else if (patternSeed === 7) {
      // Red poppy rose flower
      ctx.fillStyle = '#15803d'; // green stem
      ctx.fillRect(x + 22, y + 18, 2, 8);
      ctx.fillStyle = '#dc2626'; // Red outer flower
      ctx.fillRect(x + 20, y + 14, 4, 4);
      ctx.fillStyle = '#eab308'; // orange/gold center
      ctx.fillRect(x + 21, y + 15, 2, 2);
    } else {
      // Tiny grass leaf variations
      ctx.fillStyle = isAlt ? '#166534' : '#14532d';
      ctx.fillRect(x + 4, y + 8, 2, 2);
      ctx.fillRect(x + 24, y + 20, 2, 2);
    }
  }
}

/**
 * Draw custom sprites for individual monsters
 */
export function drawEnemySprite(
  ctx: CanvasRenderingContext2D,
  enemy: Enemy,
  frame: number
) {
  const x = enemy.x;
  const y = enemy.y;
  const w = enemy.width;
  const h = enemy.height;

  // Draw shadow
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(x + 3, y + h - 2, w - 6, 3);
  ctx.restore();

  // Weapon tier mapping depending on monster type to afford visual variance 
  let tier = 1;
  if (enemy.type === 'SKELETON') tier = 2;
  else if (enemy.type === 'GHOST') tier = 3;
  else if (enemy.type === 'BOSS_GOLEM') tier = 4;

  const mockStats: PlayerStats = {
    hp: enemy.maxHp,
    maxHp: enemy.maxHp,
    speed: 1,
    damage: enemy.damage,
    weaponTier: tier,
    shieldTier: enemy.type === 'BOSS_GOLEM' ? 1 : 0,
    vampireRate: 0,
    stamina: 100,
    maxStamina: 100,
    level: 1,
    exp: 0,
    nextLevelExp: 100,
    gold: 0,
    defense: 0,
    staminaRegen: 1
  };

  let isAttacking = false;
  let attackProgress = 0;
  if (enemy.type === 'PVP_BOT') {
    const cycle = enemy.animTimer % 60;
    if (cycle > 45) { // The last 15 frames are the swing!
      isAttacking = true;
      attackProgress = (cycle - 45) / 15;
    }
  }

  // Render enemy identically as a warrior!
  drawPixelPlayer(
    ctx,
    x,
    y,
    enemy.facing as any, // assuming facing compatible with player facing
    isAttacking,
    attackProgress,
    mockStats,
    frame + enemy.animTimer, // offset frame for individual bobbing
    false
  );

  ctx.save();
  // Draw enemy hp mini-bar above head if damaged
  if (enemy.hp < enemy.maxHp) {
    const barW = w;
    const barH = 3;
    const barX = x;
    const barY = y - 8;

    // outline
    ctx.fillStyle = '#000000';
    ctx.fillRect(barX, barY, barW, barH);
    // health fill
    const pct = Math.max(0, enemy.hp / enemy.maxHp);
    ctx.fillStyle = enemy.type === 'BOSS_GOLEM' ? '#ef4444' : '#eab308'; // red for boss, yellow/orange for elite mobs
    ctx.fillRect(barX, barY, barW * pct, barH);
  }

  // Draw ICE CUBE if frozen
  if (enemy.frozenTimer && enemy.frozenTimer > 0) {
    ctx.save();
    ctx.fillStyle = 'rgba(6, 182, 212, 0.4)'; // cyan translucent
    ctx.strokeStyle = '#22d3ee'; // slightly solid cyan border
    ctx.lineWidth = 1.5;
    ctx.fillRect(x - 2, y, w + 4, h + 2);
    ctx.strokeRect(x - 2, y, w + 4, h + 2);

    // Inner ice reflection
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillRect(x + 2, y + 2, 4, h - 4);
    
    // Draw crack timer
    if (enemy.frozenTimer < 120) { // last 2 seconds start cracking
       ctx.beginPath();
       ctx.moveTo(x + 4, y + 4);
       ctx.lineTo(x + w/2, y + h/2);
       ctx.lineTo(x + w, y + h/2 - 4);
       ctx.stroke();
    }
    ctx.restore();
  }
  
  ctx.restore();
}

/**
 * Draw shiny retro gold spinning coins
 */
export function drawCoin(
  ctx: CanvasRenderingContext2D,
  coin: Coin,
  frame: number
) {
  const x = coin.x;
  const y = coin.y;
  const w = coin.width;
  const h = coin.height;

  // Spin horizontal scale mapping
  const scaleX = Math.abs(Math.sin((frame + coin.animFrame) * 0.2));
  
  ctx.save();
  ctx.translate(x + w/2, y + h/2);
  ctx.scale(scaleX, 1);
  ctx.translate(-(x + w/2), -(y + h/2));

  // Gold coin body rings
  ctx.fillStyle = '#eab308'; // main gold
  ctx.beginPath();
  ctx.arc(x + w/2, y + h/2, w/2, 0, 2*Math.PI);
  ctx.fill();

  ctx.fillStyle = '#fef08a'; // brilliant bright border
  ctx.beginPath();
  ctx.arc(x + w/2, y + h/2, w/3, 0, 2*Math.PI);
  ctx.fill();

  ctx.restore();
}

/**
 * Draw procedural chests
 */
export function drawChest(
  ctx: CanvasRenderingContext2D,
  chest: Chest
) {
  const x = chest.x;
  const y = chest.y;
  const w = chest.width;
  const h = chest.height;

  // Outline shadow
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.fillRect(x + 2, y + h - 2, w - 4, 3);

  if (chest.opened) {
    // Open chest drawing
    // wooden box bottom
    ctx.fillStyle = '#78350f';
    ctx.fillRect(x, y + 8, w, h - 8);
    // dark interior vacancy
    ctx.fillStyle = '#1e1b4b';
    ctx.fillRect(x + 2, y + 2, w - 4, 7);
    // open lid tilted back
    ctx.fillStyle = '#a16207';
    ctx.fillRect(x, y - 2, w, 5);
    // gold trim highlights
    ctx.fillStyle = '#eab308';
    ctx.fillRect(x, y + 10, 2, h - 10);
    ctx.fillRect(x + w - 2, y + 10, 2, h - 10);
  } else {
    // Closed wooden chest representation
    ctx.fillStyle = '#451a03'; // deep wood base
    ctx.fillRect(x, y, w, h);

    ctx.fillStyle = '#78350f'; // grain highlights
    ctx.fillRect(x + 2, y + 2, w - 4, h - 4);

    // golden metal trim borders
    ctx.fillStyle = '#ca8a04';
    ctx.fillRect(x, y, 3, h);
    ctx.fillRect(x + w - 3, y, 3, h);
    ctx.fillRect(x, y + h / 2 - 1, w, 2);

    // heavy lock in the center
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(x + w / 2 - 3, y + h / 2 - 2, 6, 6);
    ctx.fillStyle = '#ca8a04'; // gold metal keyhole
    ctx.fillRect(x + w / 2 - 1, y + h / 2 - 1, 2, 3);
  }
}

/**
 * Draw floating glowing potion recovery bottles
 */
export function drawPotion(
  ctx: CanvasRenderingContext2D,
  potion: Potion,
  frame: number
) {
  const x = potion.x;
  const y = potion.y + Math.sin(frame * 0.15) * 2; // subtle float index
  const w = potion.width;
  const h = potion.height;

  // Glass bottleneck
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(x + w / 2 - 2, y, 4, 4);
  // cork
  ctx.fillStyle = '#78350f';
  ctx.fillRect(x + w / 2 - 1, y - 2, 2, 2);

  // Magic liquid container base
  ctx.fillStyle = potion.type === 'health' ? '#f43f5e' : '#10b981'; // rose red for life, emerald green for stamina
  ctx.fillRect(x + 1, y + 4, w - 2, h - 4);

  // Shiny white reflection slot
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + 2, y + 5, 2, 3);
}

/**
 * Draw animated spike traps
 */
export function drawTrap(
  ctx: CanvasRenderingContext2D,
  trap: Trap
) {
  const x = trap.x;
  const y = trap.y;

  if (trap.state === 'inactive') {
    // Safe metal plate embedded into floor grid
    ctx.fillStyle = '#27272a';
    ctx.fillRect(x, y, 24, 2);
    ctx.fillStyle = '#52525b';
    ctx.fillRect(x + 2, y, 20, 1);
    ctx.fillRect(x + 6, y, 2, 2);
    ctx.fillRect(x + 16, y, 2, 2);
  } 
  else if (trap.state === 'warning') {
    // Red active danger lights alert
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(x, y + 2, 24, 2);
    ctx.fillStyle = '#f87171'; // warning flash
    ctx.fillRect(x + 4, y, 16, 2);
  } 
  else {
    // ACTIVE Spikes thrashing upward
    ctx.fillStyle = '#a1a1aa'; // sharp steel
    // Left spike
    ctx.beginPath();
    ctx.moveTo(x + 2, y + 16);
    ctx.lineTo(x + 6, y - 6);
    ctx.lineTo(x + 10, y + 16);
    ctx.fill();

    // Center spike
    ctx.beginPath();
    ctx.moveTo(x + 8, y + 16);
    ctx.lineTo(x + 12, y - 9);
    ctx.lineTo(x + 16, y + 16);
    ctx.fill();

    // Right spike
    ctx.beginPath();
    ctx.moveTo(x + 14, y + 16);
    ctx.lineTo(x + 18, y - 6);
    ctx.lineTo(x + 22, y + 16);
    ctx.fill();
    
    // steel bloodied points high-lit
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + 5, y - 4, 1, 1);
    ctx.fillRect(x + 11, y - 7, 1, 1);
    ctx.fillRect(x + 17, y - 4, 1, 1);
  }
}

/**
 * Draw futuristic magical dimensional exit gate
 */
export function drawPortalGate(
  ctx: CanvasRenderingContext2D,
  portal: Portal,
  frame: number
) {
  const cx = portal.x + portal.width / 2;
  const cy = portal.y + portal.height / 2;
  const radius = portal.width / 2 + Math.sin(frame * 0.15) * 2;

  ctx.save();
  
  // Radial glow outer aura
  const grad = ctx.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius * 1.5);
  if (portal.active) {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.3, '#38bdf8'); // sky bright blue
    grad.addColorStop(0.8, 'rgba(79, 70, 229, 0.6)'); // purple glow active
    grad.addColorStop(1, 'rgba(0,0,0,0)');
  } else {
    grad.addColorStop(0, '#111827');
    grad.addColorStop(0.6, '#374151'); // inert slate dark stone ring
    grad.addColorStop(1, 'rgba(0,0,0,0)');
  }
  
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.6, 0, 2*Math.PI);
  ctx.fill();

  // Draw heavy stone portal frame
  ctx.strokeStyle = portal.active ? '#38bdf8' : '#4b5563';
  ctx.lineWidth = 4;
  ctx.strokeRect(portal.x - 4, portal.y - 4, portal.width + 8, portal.height + 8);

  // If active, draw swirling vortex particle centers
  if (portal.active) {
    ctx.fillStyle = '#ffffff';
    const numBits = 5;
    for (let i = 0; i < numBits; i++) {
      const angle = (frame * 0.08) + (i * (2 * Math.PI / numBits));
      const bx = cx + Math.cos(angle) * (radius * 0.6);
      const by = cy + Math.sin(angle) * (radius * 0.6);
      ctx.fillRect(bx - 2, by - 2, 4, 4);
    }
  }

  ctx.restore();
}

export const RANKS = [
  { name: 'Hierro', minXp: 0, color: '#9f1239' },
  { name: 'Bronce', minXp: 101, color: '#9a3412' },
  { name: 'Plata', minXp: 201, color: '#71717a' },
  { name: 'Oro', minXp: 301, color: '#eab308' },
  { name: 'Platino', minXp: 401, color: '#22d3ee' },
  { name: 'Diamante', minXp: 601, color: '#3b82f6' },
  { name: 'Esmeralda', minXp: 801, color: '#10b981' },
  { name: 'Élite', minXp: 1001, color: '#f59e0b' },
  { name: 'Maestro', minXp: 1301, color: '#ef4444' },
  { name: 'Gran Maestro', minXp: 1601, color: '#d946ef' },
  { name: 'Aspirante', minXp: 2001, color: '#8b5cf6' },
  { name: 'Inmortal', minXp: 2501, color: '#312e81' },
  { name: 'Radiante', minXp: 3001, color: '#ffffff' },
  { name: 'Legendario', minXp: 4001, color: '#f59e0b' },
];

export function getRankFromXp(xp: number = 0) {
  let currentRank = RANKS[0];
  for (let i = RANKS.length - 1; i >= 0; i--) {
    if (xp >= RANKS[i].minXp) {
      currentRank = RANKS[i];
      break;
    }
  }
  return currentRank;
}
