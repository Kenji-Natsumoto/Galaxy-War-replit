import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useRetroSound } from '@/hooks/use-retro-sound';

// --- Constants ---
const CANVAS_WIDTH = 600;
const CANVAS_HEIGHT = 800;
const PLAYER_SPEED = 5;
const BULLET_SPEED = 7;
const ENEMY_BULLET_SPEED = 4;
const PLAYER_SIZE = 30;
const ENEMY_SIZE = 25;
const BULLET_SIZE = 4;
const STAR_COUNT = 100;

// --- Types ---
type GameObject = {
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  active: boolean;
};

type Player = GameObject & {
  dx: number;
};

type Bullet = GameObject & {
  dy: number;
  isEnemy: boolean;
};

type Enemy = GameObject & {
  row: number;
  col: number;
  type: 'bee' | 'butterfly' | 'flagship';
  scoreValue: number;
  state: 'formation' | 'diving' | 'returning';
  divePath?: { x: number; y: number }[];
  diveIndex?: number;
  originalX: number;
  originalY: number;
};

type Particle = {
  x: number;
  y: number;
  dx: number;
  dy: number;
  life: number;
  color: string;
  size: number;
};

// --- Game Engine Component ---
export default function GalaxianGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<'start' | 'playing' | 'gameover'>('start');
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [highScore, setHighScore] = useState(1000);

  // Game Loop Refs (to avoid re-renders)
  const requestRef = useRef<number>(0);
  const keysPressed = useRef<{ [key: string]: boolean }>({});
  
  // Game Entities Refs
  const playerRef = useRef<Player>({
    x: CANVAS_WIDTH / 2 - PLAYER_SIZE / 2,
    y: CANVAS_HEIGHT - 60,
    width: PLAYER_SIZE,
    height: PLAYER_SIZE,
    color: '#00ffff',
    dx: 0,
    active: true
  });
  
  const bulletsRef = useRef<Bullet[]>([]);
  const enemiesRef = useRef<Enemy[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const starsRef = useRef<{x: number, y: number, speed: number, size: number, color: string}[]>([]);
  
  const frameCountRef = useRef(0);
  const formationOffsetRef = useRef(0);
  const formationDirectionRef = useRef(1);

  const { playSound } = useRetroSound();

  // --- Initialization ---
  const initGame = () => {
    playSound('start');
    setScore(0);
    setLives(3);
    setGameState('playing');
    
    playerRef.current = {
      x: CANVAS_WIDTH / 2 - PLAYER_SIZE / 2,
      y: CANVAS_HEIGHT - 60,
      width: PLAYER_SIZE,
      height: PLAYER_SIZE,
      color: '#00ffff',
      dx: 0,
      active: true
    };
    
    bulletsRef.current = [];
    particlesRef.current = [];
    initEnemies();
    initStars();
  };

  const initStars = () => {
    const stars = [];
    for (let i = 0; i < STAR_COUNT; i++) {
      stars.push({
        x: Math.random() * CANVAS_WIDTH,
        y: Math.random() * CANVAS_HEIGHT,
        speed: Math.random() * 2 + 0.5,
        size: Math.random() * 2 + 0.5,
        color: Math.random() > 0.8 ? '#ff00ff' : (Math.random() > 0.5 ? '#00ffff' : '#ffffff')
      });
    }
    starsRef.current = stars;
  };

  const initEnemies = () => {
    const enemies: Enemy[] = [];
    const rows = 4;
    const cols = 8;
    const startX = 50;
    const startY = 50;
    const gap = 40;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let type: Enemy['type'] = 'bee';
        let color = '#ffff00'; // Yellow Bee
        let scoreValue = 30;

        if (r === 0) {
          type = 'flagship';
          color = '#ff0000'; // Red Flagship
          scoreValue = 100;
        } else if (r === 1) {
          type = 'butterfly';
          color = '#ff00ff'; // Purple Butterfly
          scoreValue = 50;
        }

        enemies.push({
          x: startX + c * gap,
          y: startY + r * gap,
          originalX: startX + c * gap,
          originalY: startY + r * gap,
          width: ENEMY_SIZE,
          height: ENEMY_SIZE,
          color,
          active: true,
          row: r,
          col: c,
          type,
          scoreValue,
          state: 'formation'
        });
      }
    }
    enemiesRef.current = enemies;
  };

  // --- Game Loop ---
  const update = () => {
    if (gameState !== 'playing') return;

    const player = playerRef.current;
    
    // 1. Update Player
    if (keysPressed.current['ArrowLeft']) player.x -= PLAYER_SPEED;
    if (keysPressed.current['ArrowRight']) player.x += PLAYER_SPEED;
    
    // Clamp player
    player.x = Math.max(0, Math.min(CANVAS_WIDTH - player.width, player.x));

    // 2. Update Bullets
    bulletsRef.current.forEach(b => {
      b.y += b.dy;
      if (b.y < 0 || b.y > CANVAS_HEIGHT) b.active = false;
    });
    
    // 3. Update Formation Movement
    frameCountRef.current++;
    const swaySpeed = 0.5;
    const swayAmp = 30;
    formationOffsetRef.current = Math.sin(frameCountRef.current * 0.02) * swayAmp;

    // 4. Update Enemies
    enemiesRef.current.forEach(enemy => {
      if (!enemy.active) return;

      if (enemy.state === 'formation') {
        enemy.x = enemy.originalX + formationOffsetRef.current;
        // Randomly dive
        if (Math.random() < 0.001 + (score / 50000)) { // Difficulty increases with score
            startDive(enemy);
            if (Math.random() > 0.5) playSound('dive');
        }
      } else if (enemy.state === 'diving') {
        // Simple homing or bezier curve could go here, for now simple swoop
        // Move towards player generally but with some curve
        enemy.y += 3;
        enemy.x += Math.sin(enemy.y * 0.05) * 3;
        
        // Shoot at player
        if (Math.random() < 0.02) {
             fireEnemyBullet(enemy);
             playSound('enemy-shoot');
        }

        if (enemy.y > CANVAS_HEIGHT) {
          enemy.y = -50;
          enemy.state = 'returning';
        }
      } else if (enemy.state === 'returning') {
          // Return to formation logic (simplified: teleport back for now or slide in)
          const targetX = enemy.originalX + formationOffsetRef.current;
          const targetY = enemy.originalY;
          
          const dx = targetX - enemy.x;
          const dy = targetY - enemy.y;
          const dist = Math.sqrt(dx*dx + dy*dy);
          
          if (dist < 5) {
              enemy.state = 'formation';
              enemy.x = targetX;
              enemy.y = targetY;
          } else {
              enemy.x += (dx / dist) * 4;
              enemy.y += (dy / dist) * 4;
          }
      }
    });

    // 5. Collision Detection
    // Player Bullets hitting Enemies
    bulletsRef.current.filter(b => !b.isEnemy && b.active).forEach(bullet => {
        enemiesRef.current.filter(e => e.active).forEach(enemy => {
            if (checkCollision(bullet, enemy)) {
                bullet.active = false;
                enemy.active = false;
                createExplosion(enemy.x + enemy.width/2, enemy.y + enemy.height/2, enemy.color);
                setScore(s => s + enemy.scoreValue);
                playSound('explosion');
            }
        });
    });

    // Enemy Bullets hitting Player
    if (player.active) {
        bulletsRef.current.filter(b => b.isEnemy && b.active).forEach(bullet => {
            if (checkCollision(bullet, player)) {
                handlePlayerHit();
            }
        });
        
        // Enemies colliding with player
        enemiesRef.current.filter(e => e.active).forEach(enemy => {
             if (checkCollision(enemy, player)) {
                 handlePlayerHit();
                 enemy.active = false; // Enemy dies too
                 createExplosion(enemy.x, enemy.y, enemy.color);
             }
        });
    }

    // 6. Cleanup
    bulletsRef.current = bulletsRef.current.filter(b => b.active);
    
    // Check level clear
    if (enemiesRef.current.every(e => !e.active)) {
        initEnemies(); // Respawn wave
        // Maybe increase difficulty speed here
    }

    // 7. Update Particles
    particlesRef.current.forEach(p => {
        p.x += p.dx;
        p.y += p.dy;
        p.life -= 0.05;
    });
    particlesRef.current = particlesRef.current.filter(p => p.life > 0);

    // 8. Update Stars
    starsRef.current.forEach(star => {
        star.y += star.speed + (gameState === 'playing' ? 2 : 0.5); // Fast warp effect when playing
        if (star.y > CANVAS_HEIGHT) {
            star.y = 0;
            star.x = Math.random() * CANVAS_WIDTH;
        }
    });
  };

  const startDive = (enemy: Enemy) => {
      enemy.state = 'diving';
  };

  const fireEnemyBullet = (enemy: Enemy) => {
      bulletsRef.current.push({
          x: enemy.x + enemy.width / 2,
          y: enemy.y + enemy.height,
          width: BULLET_SIZE,
          height: BULLET_SIZE * 2,
          color: '#ffaaaa',
          dy: ENEMY_BULLET_SPEED,
          active: true,
          isEnemy: true
      });
  };

  const handlePlayerHit = () => {
      if (!playerRef.current.active) return;
      
      playerRef.current.active = false;
      createExplosion(playerRef.current.x + PLAYER_SIZE/2, playerRef.current.y + PLAYER_SIZE/2, '#00ffff', 20);
      playSound('explosion');
      
      setLives(prev => {
          const newLives = prev - 1;
          if (newLives <= 0) {
              setGameState('gameover');
              if (score > highScore) setHighScore(score);
              playSound('gameover');
          } else {
              setTimeout(() => {
                  playerRef.current.active = true;
                  playerRef.current.x = CANVAS_WIDTH / 2 - PLAYER_SIZE / 2;
                  // Clear nearby bullets to prevent spawn kill
                  bulletsRef.current = []; 
              }, 2000);
          }
          return newLives;
      });
  };

  const createExplosion = (x: number, y: number, color: string, count = 10) => {
      for (let i = 0; i < count; i++) {
          particlesRef.current.push({
              x,
              y,
              dx: (Math.random() - 0.5) * 5,
              dy: (Math.random() - 0.5) * 5,
              life: 1.0,
              color: color,
              size: Math.random() * 3 + 1
          });
      }
  };

  const checkCollision = (rect1: GameObject, rect2: GameObject) => {
      return (
          rect1.x < rect2.x + rect2.width &&
          rect1.x + rect1.width > rect2.x &&
          rect1.y < rect2.y + rect2.height &&
          rect1.y + rect1.height > rect2.y
      );
  };

  // --- Rendering ---
  const draw = (ctx: CanvasRenderingContext2D) => {
    // Clear
    ctx.fillStyle = '#050510';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Draw Stars
    starsRef.current.forEach(star => {
        ctx.fillStyle = star.color;
        ctx.globalAlpha = Math.random() * 0.5 + 0.5;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1.0;
    });

    // Draw Player
    const player = playerRef.current;
    if (player.active) {
        ctx.fillStyle = player.color;
        // Simple Ship Shape
        ctx.beginPath();
        ctx.moveTo(player.x + player.width / 2, player.y);
        ctx.lineTo(player.x + player.width, player.y + player.height);
        ctx.lineTo(player.x + player.width / 2, player.y + player.height - 5);
        ctx.lineTo(player.x, player.y + player.height);
        ctx.closePath();
        ctx.fill();
        
        // Engine flame
        if (Math.random() > 0.5) {
            ctx.fillStyle = '#ffaa00';
            ctx.beginPath();
            ctx.moveTo(player.x + player.width / 2 - 2, player.y + player.height - 2);
            ctx.lineTo(player.x + player.width / 2 + 2, player.y + player.height - 2);
            ctx.lineTo(player.x + player.width / 2, player.y + player.height + 10);
            ctx.fill();
        }
    }

    // Draw Enemies
    enemiesRef.current.forEach(enemy => {
        if (!enemy.active) return;
        ctx.fillStyle = enemy.color;
        
        // Pixel art style rects for enemies
        ctx.fillRect(enemy.x, enemy.y, enemy.width, enemy.height);
        
        // Eyes
        ctx.fillStyle = 'black';
        ctx.fillRect(enemy.x + 5, enemy.y + 10, 5, 5);
        ctx.fillRect(enemy.x + enemy.width - 10, enemy.y + 10, 5, 5);
        
        // Wings flap
        if (frameCountRef.current % 20 < 10) {
             ctx.fillStyle = enemy.color;
             ctx.globalAlpha = 0.7;
             ctx.fillRect(enemy.x - 5, enemy.y + 5, 5, 10);
             ctx.fillRect(enemy.x + enemy.width, enemy.y + 5, 5, 10);
             ctx.globalAlpha = 1.0;
        }
    });

    // Draw Bullets
    bulletsRef.current.forEach(b => {
        if (!b.active) return;
        ctx.fillStyle = b.color;
        ctx.fillRect(b.x, b.y, b.width, b.height);
    });

    // Draw Particles
    particlesRef.current.forEach(p => {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.life;
        ctx.fillRect(p.x, p.y, p.size, p.size);
        ctx.globalAlpha = 1.0;
    });
  };

  const loop = () => {
    update();
    const canvas = canvasRef.current;
    if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) draw(ctx);
    }
    requestRef.current = requestAnimationFrame(loop);
  };

  useEffect(() => {
    requestRef.current = requestAnimationFrame(loop);
    
    const handleKeyDown = (e: KeyboardEvent) => {
        keysPressed.current[e.code] = true;
        
        if (e.code === 'Space' && gameState === 'playing' && playerRef.current.active) {
            // Player Shoot
            playSound('shoot');
            // Limit fire rate? Simple debounce check could go here
            bulletsRef.current.push({
                x: playerRef.current.x + playerRef.current.width / 2 - BULLET_SIZE/2,
                y: playerRef.current.y,
                width: BULLET_SIZE,
                height: BULLET_SIZE * 3,
                color: '#ffff00',
                dy: -BULLET_SPEED,
                active: true,
                isEnemy: false
            });
        }
    };
    
    const handleKeyUp = (e: KeyboardEvent) => {
        keysPressed.current[e.code] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    
    // Initial star setup if not playing
    if (starsRef.current.length === 0) initStars();

    return () => {
        cancelAnimationFrame(requestRef.current);
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
    };
  }, [gameState]);

  // Mobile Controls
  const handleMobileMove = (direction: 'left' | 'right' | 'stop') => {
      if (direction === 'stop') {
          keysPressed.current['ArrowLeft'] = false;
          keysPressed.current['ArrowRight'] = false;
      } else if (direction === 'left') {
          keysPressed.current['ArrowLeft'] = true;
          keysPressed.current['ArrowRight'] = false;
      } else {
          keysPressed.current['ArrowLeft'] = false;
          keysPressed.current['ArrowRight'] = true;
      }
  };

  const handleMobileFire = () => {
      if (gameState === 'playing' && playerRef.current.active) {
        playSound('shoot');
        bulletsRef.current.push({
            x: playerRef.current.x + playerRef.current.width / 2 - BULLET_SIZE/2,
            y: playerRef.current.y,
            width: BULLET_SIZE,
            height: BULLET_SIZE * 3,
            color: '#ffff00',
            dy: -BULLET_SPEED,
            active: true,
            isEnemy: false
        });
      }
  };

  return (
    <div className="w-full min-h-screen bg-black flex items-center justify-center p-4 font-retro relative overflow-hidden">
      {/* Scanline Effect */}
      <div className="crt-scanline pointer-events-none fixed inset-0 z-50"></div>
      <div className="crt-flicker pointer-events-none fixed inset-0 z-50"></div>

      {/* Game Container */}
      <div className="relative border-4 border-primary/30 rounded-lg shadow-[0_0_50px_rgba(255,0,128,0.3)] bg-black/80 backdrop-blur-sm max-w-[600px] w-full aspect-[3/4]">
        
        {/* HUD */}
        <div className="absolute top-4 left-4 right-4 flex justify-between text-white z-10 text-sm md:text-base uppercase tracking-widest text-shadow-glow">
          <div className="text-red-500">
            <div>1UP</div>
            <div>{score.toString().padStart(6, '0')}</div>
          </div>
          <div className="text-yellow-400 text-center">
            <div>High Score</div>
            <div>{highScore.toString().padStart(6, '0')}</div>
          </div>
        </div>
        
        <canvas 
          ref={canvasRef} 
          width={CANVAS_WIDTH} 
          height={CANVAS_HEIGHT}
          className="w-full h-full object-contain"
        />
        
        {/* Lives (Bottom Left) */}
        <div className="absolute bottom-4 left-4 text-white z-10 flex gap-2">
            {Array.from({length: Math.max(0, lives)}).map((_, i) => (
                <div key={i} className="w-6 h-6 bg-cyan-400 clip-path-ship" style={{clipPath: 'polygon(50% 0%, 0% 100%, 100% 100%)'}}></div>
            ))}
        </div>

        {/* Start Screen Overlay */}
        <AnimatePresence>
            {gameState === 'start' && (
                <motion.div 
                    initial={{ opacity: 0 }} 
                    animate={{ opacity: 1 }} 
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/80 text-center"
                >
                    <motion.h1 
                        animate={{ scale: [1, 1.1, 1], textShadow: ["0 0 10px #ff00ff", "0 0 20px #ff00ff", "0 0 10px #ff00ff"] }}
                        transition={{ duration: 2, repeat: Infinity }}
                        className="text-5xl md:text-7xl text-transparent bg-clip-text bg-gradient-to-b from-red-500 to-purple-600 mb-8 font-bold tracking-tighter"
                    >
                        GALAXIAN
                    </motion.h1>
                    <div className="space-y-4">
                        <p className="text-yellow-400 text-sm blink mb-8">INSERT COIN</p>
                        <Button 
                            onClick={initGame}
                            className="bg-primary hover:bg-primary/80 text-white font-retro text-xl px-8 py-6 border-b-4 border-primary-foreground active:border-b-0 active:translate-y-1"
                        >
                            START GAME
                        </Button>
                        <div className="text-xs text-muted-foreground mt-8">
                            ARROWS to Move • SPACE to Fire
                        </div>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>

        {/* Game Over Overlay */}
        <AnimatePresence>
            {gameState === 'gameover' && (
                <motion.div 
                    initial={{ opacity: 0 }} 
                    animate={{ opacity: 1 }} 
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/90 text-center"
                >
                    <h2 className="text-4xl text-red-600 mb-4">GAME OVER</h2>
                    <p className="text-white text-xl mb-2">SCORE</p>
                    <p className="text-cyan-400 text-3xl mb-8">{score}</p>
                    <Button 
                        onClick={initGame}
                        className="bg-accent hover:bg-accent/80 text-black font-retro text-lg px-8 py-4"
                    >
                        TRY AGAIN
                    </Button>
                </motion.div>
            )}
        </AnimatePresence>
      </div>

      {/* Mobile Controls Overlay (Visible only on touch devices usually, simplified for now) */}
      <div className="fixed bottom-4 left-0 right-0 p-4 flex justify-between md:hidden z-30 pointer-events-auto">
          <div className="flex gap-4">
              <button 
                onTouchStart={() => handleMobileMove('left')} 
                onTouchEnd={() => handleMobileMove('stop')}
                className="w-16 h-16 bg-white/10 rounded-full border-2 border-white/30 active:bg-white/30 flex items-center justify-center text-2xl text-white"
              >
                  ←
              </button>
              <button 
                onTouchStart={() => handleMobileMove('right')} 
                onTouchEnd={() => handleMobileMove('stop')}
                className="w-16 h-16 bg-white/10 rounded-full border-2 border-white/30 active:bg-white/30 flex items-center justify-center text-2xl text-white"
              >
                  →
              </button>
          </div>
          <button 
            onTouchStart={handleMobileFire}
            className="w-20 h-20 bg-red-500/50 rounded-full border-4 border-red-500 active:bg-red-500/80 flex items-center justify-center text-white text-sm font-bold"
          >
              FIRE
          </button>
      </div>
    </div>
  );
}