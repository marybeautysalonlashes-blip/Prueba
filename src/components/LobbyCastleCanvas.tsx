import React, { useEffect, useRef, useState } from 'react';
import { gameSound } from '../audio';
import { drawPixelPlayer } from '../gameHelpers';
import { PlayerStats } from '../types';
import { Sword } from 'lucide-react';

interface LobbyCastleCanvasProps {
  playerName: string;
  isFullScreenMode?: boolean;
  partyMembers?: Array<{
    uid: string;
    username: string;
    weaponTier?: number;
    shieldTier?: number;
  }>;
  initialWeaponTier?: number;
  initialShieldTier?: number;
  onEquipChange?: (weaponTier: number, shieldTier: number) => void;
  onLeaveParty?: () => void;
  hasParty?: boolean;
  isPartySync?: boolean;
  onTogglePartySync?: () => void;
}

export const LobbyCastleCanvas: React.FC<LobbyCastleCanvasProps> = ({ 
  playerName, 
  isFullScreenMode = false,
  partyMembers = [],
  initialWeaponTier = 1,
  initialShieldTier = 1,
  onEquipChange,
  onLeaveParty,
  hasParty = false,
  isPartySync = false,
  onTogglePartySync
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isAttacking, setIsAttacking] = useState(false);
  const [clickCount, setClickCount] = useState(0);
  const attackTimerRef = useRef(0);
  const frameRef = useRef(0);
  
  // Custom interactive state
  const [weaponTier, setWeaponTier] = useState(initialWeaponTier);
  const [shieldTier, setShieldTier] = useState(initialShieldTier);
  const [backgroundTheme, setBackgroundTheme] = useState<'castle' | 'landscape'>('castle');

  useEffect(() => {
    if (initialWeaponTier !== undefined) {
      setWeaponTier(initialWeaponTier);
    }
  }, [initialWeaponTier]);

  useEffect(() => {
    if (initialShieldTier !== undefined) {
      setShieldTier(initialShieldTier);
    }
  }, [initialShieldTier]);

  // Slime target dummy in the background!
  const slimeRef = useRef({
    x: 100,
    y: 330,
    vx: 1,
    hp: 3,
    maxHp: 3,
    bob: 0,
    deadTimer: 0,
  });

  // Ember particles for the torches
  const particlesRef = useRef<Array<{ x: number; y: number; vx: number; vy: number; life: number; color: string; size: number }>>([]);

  const triggerLobbyAttack = () => {
    if (isAttacking) return;
    setIsAttacking(true);
    attackTimerRef.current = 12; // 12 frames of slashing action
    gameSound.playSwing();
    
    // Check collision with the dummy slime
    const slime = slimeRef.current;
    if (slime.deadTimer === 0) {
      // Knight is at 320, 310 (w=32, h=32), sword reaches to the left and right
      const dist = Math.abs(slime.x - 320);
      if (dist < 80) {
        setTimeout(() => {
          slime.hp -= 1;
          gameSound.playHitEnemy();
          // Spawn green splatter particles
          for (let i = 0; i < 15; i++) {
            particlesRef.current.push({
              x: slime.x + 16,
              y: slime.y + 16,
              vx: (Math.random() - 0.5) * 4,
              vy: -Math.random() * 3 - 1,
              life: 20 + Math.random() * 20,
              color: '#22c55e',
              size: 2 + Math.random() * 3,
            });
          }
          if (slime.hp <= 0) {
            slime.deadTimer = 100; // dead for 100 frames then respawns
            gameSound.playLevelUp();
          }
        }, 120);
      }
    }
  };

  useEffect(() => {
    let animId: number;

    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      frameRef.current++;
      const frame = frameRef.current;

      // Handle attack timber
      if (attackTimerRef.current > 0) {
        attackTimerRef.current--;
        if (attackTimerRef.current === 0) {
          setIsAttacking(false);
        }
      }

      if (backgroundTheme === 'castle') {
        // 1. Draw Castle Background Walls (retro stone bricks)
        ctx.fillStyle = '#111015'; // Very dark indigo wall
        ctx.fillRect(0, 0, 640, 480);

      // Draw large brick divisions and patterns
      ctx.fillStyle = '#1e1b29';
      for (let y = 0; y < 480; y += 40) {
        const offset = (y / 40) % 2 === 0 ? 0 : 30;
        for (let x = -offset; x < 640; x += 80) {
          ctx.fillRect(x, y, 76, 36);
          // Highlight edge
          ctx.fillStyle = '#2d2640';
          ctx.fillRect(x, y, 76, 2);
          ctx.fillRect(x, y, 2, 36);
          ctx.fillStyle = '#1e1b29';
        }
      }

      // Draw castle banners (royal red carpets/banners hanging on walls)
      ctx.fillStyle = '#991b1b'; // dark red
      ctx.fillRect(120, 0, 32, 180);
      ctx.fillRect(488, 0, 32, 180);
      // Gold trim on banners
      ctx.fillStyle = '#eab308';
      ctx.fillRect(120, 180, 32, 4);
      ctx.fillRect(488, 180, 32, 4);
      ctx.fillRect(120, 0, 2, 180);
      ctx.fillRect(150, 0, 2, 180);
      ctx.fillRect(488, 0, 2, 180);
      ctx.fillRect(518, 0, 2, 180);

      // 2. Draw Gothic Stained Glass Window in the Center
      const wx = 220;
      const wy = 40;
      const ww = 200;
      const wh = 220;

      // Outer frame of the window
      ctx.fillStyle = '#2e2a38';
      ctx.beginPath();
      ctx.arc(wx + ww / 2, wy + ww / 2, ww / 2, Math.PI, 0);
      ctx.lineTo(wx + ww, wy + wh);
      ctx.lineTo(wx, wy + wh);
      ctx.closePath();
      ctx.fill();

      // Window Glass Inner (deep starry sky)
      ctx.fillStyle = '#0a0813';
      ctx.beginPath();
      ctx.arc(wx + ww / 2, wy + ww / 2, ww / 2 - 8, Math.PI, 0);
      ctx.lineTo(wx + ww - 8, wy + wh - 8);
      ctx.lineTo(wx + 8, wy + wh - 8);
      ctx.closePath();
      ctx.fill();

      // Stained glass glowing sky and red moon
      ctx.fillStyle = '#ef4444'; // Red celestial blood moon inside window
      ctx.beginPath();
      ctx.arc(wx + ww / 2 + 30, wy + ww / 2 - 10, 28, 0, 2 * Math.PI);
      ctx.fill();

      // Gothic stone tracery (window lines)
      ctx.strokeStyle = '#2e2a38';
      ctx.lineWidth = 4;
      ctx.beginPath();
      // vertical splits
      ctx.moveTo(wx + ww / 2, wy);
      ctx.lineTo(wx + ww / 2, wy + wh);
      ctx.moveTo(wx + ww / 2 - 40, wy + 20);
      ctx.lineTo(wx + ww / 2 - 40, wy + wh);
      ctx.moveTo(wx + ww / 2 + 40, wy + 20);
      ctx.lineTo(wx + ww / 2 + 40, wy + wh);
      // horizontal dividing bars
      ctx.moveTo(wx, wy + ww / 2);
      ctx.lineTo(wx + ww, wy + ww / 2);
      ctx.moveTo(wx, wy + wh - 50);
      ctx.lineTo(wx + ww, wy + wh - 50);
      ctx.stroke();

      // Twinkling stained-glass stars
      ctx.fillStyle = '#fef08a';
      const starPhase = (frame / 20) % 4;
      if (starPhase < 2) {
        ctx.fillRect(wx + 40, wy + 70, 3, 3);
        ctx.fillRect(wx + 150, wy + 160, 4, 4);
      } else {
        ctx.fillRect(wx + 45, wy + 72, 2, 2);
        ctx.fillRect(wx + 145, wy + 155, 2, 2);
      }

      // Window frame highlight
      ctx.strokeStyle = '#4c425c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(wx + ww / 2, wy + ww / 2, ww / 2, Math.PI, 0);
      ctx.stroke();

      // 3. Draw Massive Stone Columns Supporting Castle
      ctx.fillStyle = '#2f2b3a'; // Shaded column color
      ctx.fillRect(40, 0, 50, 480);
      ctx.fillRect(550, 0, 50, 480);
      // Column Highlights / Ridges
      ctx.fillStyle = '#453e54';
      ctx.fillRect(40, 0, 4, 480);
      ctx.fillRect(58, 0, 4, 480);
      ctx.fillRect(76, 0, 4, 480);
      ctx.fillRect(550, 0, 4, 480);
      ctx.fillRect(568, 0, 4, 480);
      ctx.fillRect(586, 0, 4, 480);

      // Horizontal pillar bricks
      ctx.fillStyle = '#1c1924';
      for (let cy = 40; cy < 480; cy += 80) {
        ctx.fillRect(40, cy, 50, 6);
        ctx.fillRect(550, cy, 50, 6);
      }

      // 4. Regal Stone Throne (behind the Knight)
      const tx = 270;
      const ty = 250;
      // Shadow behind throne
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fillRect(tx - 10, ty - 10, 120, 130);
      // Base steps of throne
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(tx - 20, ty + 100, 140, 15);
      ctx.fillStyle = '#27272a';
      ctx.fillRect(tx - 10, ty + 85, 120, 15);
      // Backrest
      ctx.fillStyle = '#52525b';
      ctx.fillRect(tx, ty + 10, 100, 75);
      // Golden crown trim on back of throne
      ctx.fillStyle = '#d97706';
      ctx.fillRect(tx - 4, ty, 108, 10);
      ctx.fillRect(tx, ty - 8, 8, 8);
      ctx.fillRect(tx + 46, ty - 12, 8, 12);
      ctx.fillRect(tx + 92, ty - 8, 8, 8);
      // Purple padded velvet seat
      ctx.fillStyle = '#7c3aed';
      ctx.fillRect(tx + 12, ty + 40, 76, 45);
      // Armrests
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(tx - 6, ty + 50, 18, 40);
      ctx.fillRect(tx + 88, ty + 50, 18, 40);
      ctx.fillStyle = '#fbbf24'; // Gold spheres on armrests
      ctx.beginPath();
      ctx.arc(tx + 3, ty + 50, 6, 0, 2 * Math.PI);
      ctx.arc(tx + 97, ty + 50, 6, 0, 2 * Math.PI);
      ctx.fill();

      // 5. Red Velvet Runner Carpet (leading down)
      ctx.fillStyle = '#b91c1c'; // Ruby red
      ctx.fillRect(250, 340, 140, 140);
      // Gold fringes
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(247, 340, 3, 140);
      ctx.fillRect(390, 340, 3, 140);

      // Floor Bricks
      ctx.fillStyle = '#1c1924';
      ctx.fillRect(0, 380, 640, 100);
      // Stone floor details
      ctx.fillStyle = '#27272a';
      // Fill left and right areas around carpet
      ctx.fillRect(0, 380, 247, 100);
      ctx.fillRect(393, 380, 247, 100);
      // Floor cracks & brick borders
      ctx.fillStyle = '#18181b';
      for (let fx = 0; fx < 640; fx += 60) {
        ctx.fillRect(fx, 380, 2, 100);
      }
      ctx.fillRect(0, 420, 640, 4);
      ctx.fillRect(0, 455, 640, 4);

      // Draw carpet overlay back details
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(250, 380, 140, 100);
      // Redo gold fringes on top of base floor
      ctx.fillStyle = '#d97706';
      ctx.fillRect(247, 380, 3, 100);
      ctx.fillRect(390, 380, 3, 100);

      // 6. Draw Animated Wall Torches and Flame Particles
      const drawTorch = (x: number, y: number) => {
        // Torch iron handle holder
        ctx.fillStyle = '#3f3f46';
        ctx.fillRect(x - 3, y, 6, 16);
        ctx.fillStyle = '#52525b';
        ctx.fillRect(x - 5, y - 4, 10, 5);
        ctx.fillStyle = '#18181b';
        ctx.fillRect(x - 1, y, 2, 20);

        // Torch Flame animation (nested colorful flickering ellipses)
        const pulse = Math.sin(frame * 0.15) * 2;
        const outerW = 14 + pulse;
        const outerH = 20 - pulse;

        // Outer Flame (Red/Orange)
        ctx.fillStyle = 'rgba(239, 68, 68, 0.85)';
        ctx.beginPath();
        ctx.ellipse(x, y - 12, outerW / 2, outerH / 2, 0, 0, 2 * Math.PI);
        ctx.fill();

        // Mid Flame (Orange/Yellow)
        ctx.fillStyle = 'rgba(249, 115, 22, 0.95)';
        ctx.beginPath();
        ctx.ellipse(x, y - 10, (outerW - 4) / 2, (outerH - 4) / 2, 0, 0, 2 * Math.PI);
        ctx.fill();

        // Inner core (Bright Yellow/White)
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.ellipse(x, y - 8, (outerW - 8) / 2, (outerH - 8) / 2, 0, 0, 2 * Math.PI);
        ctx.fill();

        // Emit ember particles from torches periodically
        if (frame % 3 === 0) {
          particlesRef.current.push({
            x: x + (Math.random() - 0.5) * 6,
            y: y - 14,
            vx: (Math.random() - 0.5) * 1,
            vy: -Math.random() * 1.5 - 0.5,
            life: 30 + Math.random() * 30,
            color: Math.random() < 0.3 ? '#facc15' : Math.random() < 0.6 ? '#f97316' : '#ef4444',
            size: 1.5 + Math.random() * 2,
          });
        }
      };

      // Draw two gorgeous torches on pillars
      drawTorch(75, 160);
      drawTorch(565, 160);

      // 7. Update and Draw Ember Particles
      ctx.save();
      particlesRef.current.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.life--;
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, p.life / 60);
        ctx.fillRect(p.x, p.y, p.size, p.size);
      });
      ctx.restore();
      particlesRef.current = particlesRef.current.filter((p) => p.life > 0);
      } else {
        // Landscape Background
        // Sky Gradient
        const skyGradient = ctx.createLinearGradient(0, 0, 0, 340);
        skyGradient.addColorStop(0, '#38bdf8'); // Top sky blue
        skyGradient.addColorStop(0.6, '#7dd3fc');
        skyGradient.addColorStop(1, '#e0f2fe'); // Horizon lighter
        ctx.fillStyle = skyGradient;
        ctx.fillRect(0, 0, 640, 340);
        
        // Sun & Rays
        ctx.save();
        ctx.translate(140, 100);
        // Rays
        ctx.fillStyle = 'rgba(253, 230, 138, 0.4)';
        for(let i=0; i<12; i++) {
           ctx.rotate(Math.PI / 6 + frame * 0.001);
           ctx.beginPath();
           ctx.moveTo(-10, 0);
           ctx.lineTo(10, 0);
           ctx.lineTo(0, 120);
           ctx.fill();
        }
        ctx.restore();
        // Sun Core
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(140, 100, 35, 0, 2 * Math.PI);
        ctx.fill();
        ctx.fillStyle = 'rgba(254, 240, 138, 0.5)';
        ctx.beginPath();
        ctx.arc(140, 100, 50, 0, 2 * Math.PI);
        ctx.fill();
        
        // Far Mountains (Layer 1)
        ctx.fillStyle = '#94a3b8'; // darker slate
        ctx.beginPath();
        ctx.moveTo(0, 340);
        ctx.lineTo(120, 160);
        ctx.lineTo(240, 340);
        ctx.fill();
        // Snow Cap 1
        ctx.fillStyle = '#f1f5f9';
        ctx.beginPath();
        ctx.moveTo(120, 160);
        ctx.lineTo(150, 205);
        ctx.lineTo(120, 215);
        ctx.lineTo(90, 205);
        ctx.fill();

        ctx.fillStyle = '#64748b'; // behind/darker
        ctx.beginPath();
        ctx.moveTo(500, 340);
        ctx.lineTo(580, 200);
        ctx.lineTo(640, 340);
        ctx.fill();

        // Mid Mountains (Layer 2)
        ctx.fillStyle = '#cbd5e1'; // lighter slate
        ctx.beginPath();
        ctx.moveTo(150, 340);
        ctx.lineTo(380, 90);
        ctx.lineTo(600, 340);
        ctx.fill();
        // Snow Cap 2
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(380, 90);
        ctx.lineTo(440, 155);
        ctx.lineTo(390, 175);
        ctx.lineTo(365, 150);
        ctx.lineTo(320, 155);
        ctx.fill();
        
        // Water / Lake Distant
        const waterGradient = ctx.createLinearGradient(0, 340, 0, 360);
        waterGradient.addColorStop(0, '#0284c7');
        waterGradient.addColorStop(1, '#38bdf8');
        ctx.fillStyle = waterGradient;
        ctx.fillRect(0, 340, 640, 20);

        // Water ripples
        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
        for(let i=0; i<15; i++) {
           let rX = (i * 45 + frame * 0.2) % 640;
           ctx.fillRect(rX, 345 + (i%3)*5, 15 + i%10, 2);
        }
        
        // Floating Clouds
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        const drawCloud = (x: number, y: number, scale: number) => {
           ctx.save();
           ctx.translate(x, y);
           ctx.scale(scale, scale);
           ctx.beginPath();
           ctx.arc(0, 0, 20, 0, 2 * Math.PI);
           ctx.arc(25, -10, 30, 0, 2 * Math.PI);
           ctx.arc(50, 0, 20, 0, 2 * Math.PI);
           ctx.fill();
           ctx.restore();
        };

        drawCloud((frame * 0.15) % 800 - 100, 60, 1.2);
        drawCloud((frame * 0.1) % 800 - 50 + 200, 120, 0.8);
        drawCloud((frame * 0.08) % 800 - 150 + 500, 80, 1);

        // Grass Ground Floor
        ctx.fillStyle = '#16a34a'; // Top edge darker green
        ctx.fillRect(0, 360, 640, 5);
        const grassGradient = ctx.createLinearGradient(0, 365, 0, 480);
        grassGradient.addColorStop(0, '#22c55e');
        grassGradient.addColorStop(1, '#15803d');
        ctx.fillStyle = grassGradient;
        ctx.fillRect(0, 365, 640, 115);

        // Path / Dirt Road crossing horizontally or organically
        ctx.fillStyle = '#a16207'; // muddy brown
        ctx.beginPath();
        ctx.moveTo(0, 440);
        ctx.quadraticCurveTo(320, 380, 640, 420);
        ctx.lineTo(640, 445);
        ctx.quadraticCurveTo(320, 405, 0, 465);
        ctx.fill();

        // Path highlights/texture
        ctx.fillStyle = '#ca8a04';
        for(let gx=0; gx<640; gx+=40) {
           let yOffset = Math.sin(gx * 0.05) * 20;
           ctx.fillRect(gx, 430 + yOffset, 15, 3);
           ctx.fillRect(gx+10, 435 + yOffset, 8, 2);
        }

        // Grass blades details
        ctx.fillStyle = '#16a34a';
        for(let gx=0; gx<640; gx+=15) {
           let yOffset = Math.sin(gx) * 5;
           ctx.fillRect(gx, 370 + (gx%40) + yOffset, 3, 12);
           ctx.fillRect(gx+2, 370 + (gx%40) + yOffset, 2, 8);
        }

        // Pine Trees
        const drawPineTree = (x: number, y: number, scale: number) => {
           ctx.save();
           ctx.translate(x, y);
           ctx.scale(scale, scale);
           // Trunk
           ctx.fillStyle = '#451a03';
           ctx.fillRect(-4, 0, 8, 30);
           // Leaves
           ctx.fillStyle = '#065f46';
           ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(15, 10); ctx.lineTo(-15, 10); ctx.fill();
           ctx.fillStyle = '#047857'; // lighter overlay
           ctx.beginPath(); ctx.moveTo(0, -50); ctx.lineTo(12, -5); ctx.lineTo(-12, -5); ctx.fill();
           ctx.fillStyle = '#059669';
           ctx.beginPath(); ctx.moveTo(0, -65); ctx.lineTo(10, -25); ctx.lineTo(-10, -25); ctx.fill();
           ctx.restore();
        };

        drawPineTree(50, 360, 1.2);
        drawPineTree(90, 350, 0.9);
        drawPineTree(550, 370, 1.5);
        drawPineTree(600, 355, 1.1);
        drawPineTree(500, 345, 0.8);

        // Add some flower petals or fireflies to particles if empty to keep same feel
        if (frame % 15 === 0) {
           particlesRef.current.push({
            x: Math.random() * 640,
            y: 380 + Math.random() * 40,
            vx: (Math.random() - 0.5) * 2,
            vy: -Math.random() * 2,
            life: 60 + Math.random() * 40,
            color: '#fcd34d', // firefly color
            size: 2
          });
        }
        
        ctx.save();
        particlesRef.current.forEach((p) => {
          p.x += p.vx + Math.sin(frame*0.05)*0.5;
          p.y += p.vy;
          p.life--;
          ctx.fillStyle = p.color;
          ctx.globalAlpha = Math.max(0, p.life / 100);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI*2);
          ctx.fill();
        });
        ctx.restore();
        particlesRef.current = particlesRef.current.filter((p) => p.life > 0);
      }

      // 7.5. Draw Retro Party Spawn Platforms (Fortnite-style lobby platforms)
      const drawPlatform = (px: number, py: number, isMain: boolean) => {
        // Perspective ellipse (base)
        ctx.fillStyle = isMain ? '#1e3a8a' : '#1f2937'; // blue for main, dark gray for friends
        ctx.beginPath();
        ctx.ellipse(px, py, 45, 15, 0, 0, Math.PI * 2);
        ctx.fill();
        
        // Platform rim (cheap retro style)
        ctx.lineWidth = 2;
        ctx.strokeStyle = isMain ? '#3b82f6' : '#374151';
        ctx.beginPath();
        ctx.ellipse(px, py, 45, 15, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Inner metallic tech ring
        ctx.lineWidth = 1;
        ctx.strokeStyle = isMain ? '#60a5fa' : '#4b5563';
        ctx.beginPath();
        ctx.ellipse(px, py, 35, 10, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Light beam for main platform
        if (isMain) {
          const beamGradient = ctx.createLinearGradient(0, py - 60, 0, py);
          beamGradient.addColorStop(0, 'rgba(59, 130, 246, 0)');
          beamGradient.addColorStop(1, 'rgba(59, 130, 246, 0.3)');
          ctx.fillStyle = beamGradient;
          ctx.beginPath();
          ctx.moveTo(px - 35, py - 80);
          ctx.lineTo(px + 35, py - 80);
          ctx.lineTo(px + 45, py);
          ctx.lineTo(px - 45, py);
          ctx.fill();

          // Sparkles around main platform
          if (frame % 30 < 15) {
             ctx.fillStyle = '#93c5fd';
             ctx.fillRect(px - 20, py - 5, 2, 2);
             ctx.fillRect(px + 15, py - 10, 2, 2);
          }
        }
      };

      // Draw left, center, and right platforms
      const spawnY = 368;
      // Platforms light up if there are active party members standing on them!
      drawPlatform(160, spawnY, partyMembers && partyMembers.length > 0); // left friend platform
      drawPlatform(480, spawnY, partyMembers && partyMembers.length > 1); // right friend platform
      drawPlatform(320, spawnY + 5, true);  // main player (slightly more forward)

      // 8. Draw background interactive Dummy Slime (green slime!)
      const slime = slimeRef.current;
      if (slime.deadTimer > 0) {
        slime.deadTimer--;
        if (slime.deadTimer === 0) {
          slime.hp = slime.maxHp;
          slime.x = Math.random() < 0.5 ? 100 : 500; // spawn alternate side
        }
      } else {
        // slime jump movement tick logic
        slime.bob = Math.sin(frame * 0.12) * 3;
        
        // Hover/turn around boundaries
        if (slime.x < 30) {
          slime.vx = 0.8;
        } else if (slime.x > 570) {
          slime.vx = -0.8;
        } else if (Math.abs(slime.x - 320) < 45) {
          // bounce back away from knight
          slime.vx = slime.x < 320 ? -1 : 1;
        }

        slime.x += slime.vx;

        // Draw Jelly Slime Sprite
        ctx.save();
        ctx.translate(slime.x, slime.y + slime.bob);

        // Slime body shadow
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(0, 12, 28, 4);

        // Body
        ctx.fillStyle = '#22c55e'; // Vibrant green slime
        ctx.strokeStyle = '#155e27';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(14, 8, 14, 8 - slime.bob * 0.4, 0, 0, 2 * Math.PI);
        ctx.fill();
        ctx.stroke();

        // Cute glowing eyes
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(8, 4, 3, 3);
        ctx.fillRect(17, 4, 3, 3);
        ctx.fillStyle = '#000000';
        ctx.fillRect(9, 5, 1, 1);
        ctx.fillRect(18, 5, 1, 1);

        // HP bar for dummy slimes!
        if (slime.hp < slime.maxHp) {
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(0, -6, 28, 3);
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(0, -6, (slime.hp / slime.maxHp) * 28, 3);
        }

        ctx.restore();
      }

      // 9. Draw the retro Player Knight in the exact center!
      // Scale coordinates to draw nicely at 2x scale in center
      // Center of canvas: 320. Knight width = 32, so center is x = 320 - 16 = 304
      // Standing on floor level y = 350
      const px = 304;
      const py = 336;

      const progress = isAttacking 
        ? (12 - attackTimerRef.current) / 12 
        : 0;

      // Wrap stats model for draw helper context
      const statsObj: PlayerStats = {
        hp: 100,
        maxHp: 100,
        stamina: 100,
        maxStamina: 100,
        level: 1,
        exp: 0,
        nextLevelExp: 100,
        gold: 0,
        damage: 10,
        defense: 2,
        speed: 4.0,
        vampireRate: 0,
        staminaRegen: 0.5,
        weaponTier: weaponTier,
        shieldTier: shieldTier,
      };

      // Determine which way to face (left if slime is to the left, right if slime is to the right)
      let facingChoice: 'left' | 'right' = 'right';
      if (slime.deadTimer === 0) {
        facingChoice = slime.x < px ? 'left' : 'right';
      }

      // Draw standard dynamic sprite
      drawPixelPlayer(
        ctx,
        px,
        py,
        facingChoice,
        isAttacking,
        progress,
        statsObj,
        frame
      );

      // 10. Draw SIR name tag / plaque hovercard above knight
      ctx.textAlign = 'center';
      
      // Plaque backdrop
      const tagText = `SIR ${playerName || 'HEROE'}`;
      ctx.font = 'bold 9px "Press Start 2P"';
      const textWidth = ctx.measureText(tagText).width;

      const tagX = px + 16;
      const tagY = py - 20 + (Math.sin(frame * 0.08) * 2);

      ctx.fillStyle = 'rgba(24, 24, 27, 0.85)';
      ctx.strokeStyle = '#fbbf24'; // beautiful golden frame border
      ctx.lineWidth = 1.5;
      
      ctx.beginPath();
      ctx.roundRect(tagX - textWidth/2 - 8, tagY - 14, textWidth + 16, 20, 4);
      ctx.fill();
      ctx.stroke();

      // Plaque Name text
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 8px "Press Start 2P"';
      ctx.fillText(tagText, tagX, tagY);

      // Small crown icon on plaque if typed name is custom
      if (playerName.length > 0) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(tagX - 4, tagY - 16);
        ctx.lineTo(tagX - 4, tagY - 21);
        ctx.lineTo(tagX - 2, tagY - 18);
        ctx.lineTo(tagX, tagY - 22);
        ctx.lineTo(tagX + 2, tagY - 18);
        ctx.lineTo(tagX + 4, tagY - 21);
        ctx.lineTo(tagX + 4, tagY - 16);
        ctx.closePath();
        ctx.fill();
      }

      // 9.5 Draw Knight Companions in Party Side-by-Side (Fortnite-style plates)
      if (partyMembers && partyMembers.length > 0) {
        // Draw first party member on left platform
        const m1 = partyMembers[0];
        const pxLeft = 144; // center is 160, width is 32 -> 160 - 16 = 144
        const pyLeft = 331; // feet on platform center at 368
        const statsM1: PlayerStats = {
          hp: 100, maxHp: 100, stamina: 100, maxStamina: 100,
          level: 1, exp: 0, nextLevelExp: 100, gold: 0,
          damage: 10, defense: 2, speed: 4.0, vampireRate: 0, staminaRegen: 0.5,
          weaponTier: m1.weaponTier || 1,
          shieldTier: m1.shieldTier !== undefined ? m1.shieldTier : 1
        };
        // Party friends in lobby face towards the center (slime/dummy) or right
        drawPixelPlayer(ctx, pxLeft, pyLeft, 'right', false, 0, statsM1, frame);

        // Name tag plaque for left friend
        ctx.textAlign = 'center';
        const tagTextM1 = `SIR ${m1.username.toUpperCase()}`;
        ctx.font = 'bold 7px "Press Start 2P"';
        const textWidthM1 = ctx.measureText(tagTextM1).width;
        const tagXM1 = pxLeft + 16;
        const tagYM1 = pyLeft - 18 + (Math.sin(frame * 0.08 + 1) * 2);

        ctx.fillStyle = 'rgba(24, 24, 27, 0.85)';
        ctx.strokeStyle = '#38bdf8'; // sky blue party frame indicator
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(tagXM1 - textWidthM1/2 - 6, tagYM1 - 12, textWidthM1 + 12, 16, 3);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#38bdf8'; // sky blue name text
        ctx.fillText(tagTextM1, tagXM1, tagYM1 - 2);
      }

      if (partyMembers && partyMembers.length > 1) {
        // Draw second party member on right platform
        const m2 = partyMembers[1];
        const pxRight = 464; // center is 480, width is 32 -> 480 - 16 = 464
        const pyRight = 331; // feet on platform center at 368
        const statsM2: PlayerStats = {
          hp: 100, maxHp: 100, stamina: 100, maxStamina: 100,
          level: 1, exp: 0, nextLevelExp: 100, gold: 0,
          damage: 10, defense: 2, speed: 4.0, vampireRate: 0, staminaRegen: 0.5,
          weaponTier: m2.weaponTier || 1,
          shieldTier: m2.shieldTier !== undefined ? m2.shieldTier : 1
        };
        // Faces left
        drawPixelPlayer(ctx, pxRight, pyRight, 'left', false, 0, statsM2, frame);

        // Name tag plaque for right friend
        ctx.textAlign = 'center';
        const tagTextM2 = `SIR ${m2.username.toUpperCase()}`;
        ctx.font = 'bold 7px "Press Start 2P"';
        const textWidthM2 = ctx.measureText(tagTextM2).width;
        const tagXM2 = pxRight + 16;
        const tagYM2 = pyRight - 18 + (Math.sin(frame * 0.08 + 2) * 2);

        ctx.fillStyle = 'rgba(24, 24, 27, 0.85)';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(tagXM2 - textWidthM2/2 - 6, tagYM2 - 12, textWidthM2 + 12, 16, 3);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#38bdf8';
        ctx.fillText(tagTextM2, tagXM2, tagYM2 - 2);
      }

      // Draw dynamic controls prompt inside canvas
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(0, 455, 640, 25);
      ctx.fillStyle = '#64748b';
      ctx.font = '7px "Press Start 2P"';
      ctx.fillText('HAZ CLIC EN CUALQUIER LADO PARA ATACAR Y ENTRENAR LA ESPADA ⚔️', 320, 471);

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [playerName, isAttacking, weaponTier, shieldTier, partyMembers, backgroundTheme]);

  return (
    <div className={isFullScreenMode 
      ? "fixed inset-0 w-screen h-screen overflow-hidden bg-zinc-950 z-0"
      : "relative w-full h-[320px] sm:h-[350px] overflow-hidden rounded-lg border-2 border-zinc-800 shadow-xl bg-zinc-950"
    }>
      <canvas
        ref={canvasRef}
        width={640}
        height={480}
        onClick={triggerLobbyAttack}
        className="w-full h-full object-cover pixel-art cursor-pointer hover:brightness-105 transition-all duration-300 animate-fadeIn"
        title="¡Haz clic para atacar!"
      />
      
      {/* Visual customization triggers inside screen */}
      <div className={`absolute flex flex-col gap-1 bg-black/85 border border-zinc-800 p-1.5 rounded text-[8px] font-mono text-zinc-300 pointer-events-auto z-10 transition-all opacity-65 hover:opacity-100 ${
        isFullScreenMode ? 'bottom-4 left-6 scale-75 origin-bottom-left' : 'bottom-2 left-2 scale-75 origin-bottom-left'
      }`}>
        <p className="text-[7px] text-zinc-500 font-bold uppercase mb-1 font-press-start">Lobby Equip:</p>
        <div className="flex gap-1.5 flex-wrap max-w-[200px] sm:max-w-none items-center">
          <button 
            onClick={(e) => {
              e.stopPropagation();
              setBackgroundTheme(prev => prev === 'castle' ? 'landscape' : 'castle');
              gameSound.playCoin();
            }}
            className="px-1.5 py-0.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded text-emerald-400 font-bold cursor-pointer transition-colors"
          >
            🏞️ FONDO: {backgroundTheme === 'castle' ? 'CASTILLO' : 'PAISAJE'}
          </button>
          <button 
            onClick={(e) => {
              e.stopPropagation();
              const nextWeapon = weaponTier < 4 ? weaponTier + 1 : 1;
              setWeaponTier(nextWeapon);
              gameSound.playCoin();
              if (onEquipChange) onEquipChange(nextWeapon, shieldTier);
            }}
            className="px-1.5 py-0.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded text-yellow-500 font-bold cursor-pointer transition-colors"
          >
            ⚔️ CAMBIAR ARMA
          </button>
          <button 
            onClick={(e) => {
              e.stopPropagation();
              const nextShield = shieldTier === 0 ? 1 : 0;
              setShieldTier(nextShield);
              gameSound.playCoin();
              if (onEquipChange) onEquipChange(weaponTier, nextShield);
            }}
            className="px-1.5 py-0.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded text-blue-400 font-bold cursor-pointer transition-colors"
          >
            🛡️ ESCUDO: {shieldTier > 0 ? 'SÍ' : 'NO'}
          </button>

          {hasParty && (
            <button 
              onClick={(e) => {
                e.stopPropagation();
                if (onTogglePartySync) onTogglePartySync();
                gameSound.playCoin();
              }}
              className={`px-1.5 py-0.5 border rounded font-bold cursor-pointer transition-colors ${
                isPartySync 
                  ? 'bg-cyan-950 hover:bg-cyan-900 border-cyan-500 text-cyan-400 font-bold' 
                  : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-400 font-bold'
              }`}
            >
              🔄 SYNC POS: {isPartySync ? 'SÍ' : 'NO'}
            </button>
          )}

          {hasParty && onLeaveParty && (
            <button 
              onClick={(e) => {
                e.stopPropagation();
                onLeaveParty();
                gameSound.playHitPlayer();
              }}
              className="px-1.5 py-0.5 bg-red-950 hover:bg-red-900 border border-red-800 rounded text-red-400 font-bold cursor-pointer transition-colors"
            >
              👑 SALIR DE PARTY
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
