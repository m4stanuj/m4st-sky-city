import type { SpatialAudio } from '../../engine/audio/SpatialAudio.ts';

interface Enemy {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  spd: number;
  label: string;
}

interface Bolt {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

interface Pickup {
  x: number;
  y: number;
  kind: 'rupiya' | 'overclock';
  life: number;
}

const ENEMY_LABELS = ['429 BOT', 'SCAM OTP', '150 FAKE', 'SPAM PING'];

export function mountScamDodge(
  container: HTMLElement,
  audio: SpatialAudio,
  onDone: (result: { score: number; won: boolean }) => void,
): () => void {
  container.innerHTML = `
    <div class="arcade-box">
      <div class="arcade-head">
        <div><strong>150 RUPIYA RUSH</strong> <small>Bullet-Heaven Survival · 1000+ unlocks Desi Soundboard</small></div>
        <button type="button" data-arcade-exit>Exit [Esc]</button>
      </div>
      <canvas width="580" height="380" class="arcade-canvas"></canvas>
      <div class="arcade-foot">WASD / Arrows or Mouse Move to pilot Chai-Bot · Auto-fires Cache Bolts · Collect 150 Rupiya!</div>
    </div>
  `;

  const canvas = container.querySelector('canvas')!;
  const ctx = canvas.getContext('2d')!;
  const exitBtn = container.querySelector('[data-arcade-exit]') as HTMLButtonElement;

  const keys = new Set<string>();
  const player = { x: 290, y: 190, hp: 100, fireTimer: 0, overclock: 0 };
  let targetMouse: { x: number; y: number } | null = null;
  const enemies: Enemy[] = [];
  const bolts: Bolt[] = [];
  const pickups: Pickup[] = [];

  let score = 0;
  let timeLeft = 28;
  let spawnTimer = 0.4;
  let finished = false;
  let rafId = 0;
  let lastTs = performance.now();

  const onKeyDown = (e: KeyboardEvent) => keys.add(e.key.toLowerCase());
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  const onPointerMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    targetMouse = {
      x: ((e.clientX - r.left) / r.width) * canvas.width,
      y: ((e.clientY - r.top) / r.height) * canvas.height,
    };
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    onDone({ score, won: score >= 1000 });
  };

  exitBtn.onclick = finish;
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointermove', onPointerMove);

  const loop = (now: number) => {
    if (finished) return;
    rafId = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;

    timeLeft -= dt;
    if (timeLeft <= 0 || player.hp <= 0) {
      finish();
      return;
    }

    // Move Chai-Bot
    let mx = Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft'));
    let my = Number(keys.has('s') || keys.has('arrowdown')) - Number(keys.has('w') || keys.has('arrowup'));
    if (mx === 0 && my === 0 && targetMouse) {
      const dx = targetMouse.x - player.x;
      const dy = targetMouse.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d > 8) {
        mx = dx / d;
        my = dy / d;
      }
    }
    const mLen = Math.hypot(mx, my) || 1;
    player.x = Math.max(20, Math.min(canvas.width - 20, player.x + (mx / mLen) * 215 * dt));
    player.y = Math.max(46, Math.min(canvas.height - 20, player.y + (my / mLen) * 215 * dt));
    player.overclock = Math.max(0, player.overclock - dt);

    // Auto-fire Cache Bolts at nearest enemy
    player.fireTimer -= dt;
    if (player.fireTimer <= 0 && enemies.length > 0) {
      player.fireTimer = player.overclock > 0 ? 0.12 : 0.24;
      let nearest = enemies[0];
      let bestD = Number.POSITIVE_INFINITY;
      for (const e of enemies) {
        const d = Math.hypot(e.x - player.x, e.y - player.y);
        if (d < bestD) {
          bestD = d;
          nearest = e;
        }
      }
      const dx = nearest.x - player.x;
      const dy = nearest.y - player.y;
      const len = Math.hypot(dx, dy) || 1;
      bolts.push({ x: player.x, y: player.y, vx: (dx / len) * 380, vy: (dy / len) * 380, life: 1.4 });
    }

    // Spawn waves
    spawnTimer -= dt;
    if (spawnTimer <= 0 && enemies.length < 22) {
      spawnTimer = Math.max(0.28, 0.72 - (28 - timeLeft) * 0.015);
      const edge = Math.floor(Math.random() * 4);
      const x = edge === 0 ? 10 : edge === 1 ? canvas.width - 10 : Math.random() * canvas.width;
      const y = edge === 2 ? 40 : edge === 3 ? canvas.height - 10 : Math.random() * canvas.height;
      const hp = Math.random() < 0.25 ? 2 : 1;
      enemies.push({
        x,
        y,
        hp,
        maxHp: hp,
        spd: 68 + Math.random() * 46,
        label: ENEMY_LABELS[Math.floor(Math.random() * ENEMY_LABELS.length)],
      });
    }

    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      let hit = false;
      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        if (Math.hypot(b.x - e.x, b.y - e.y) < 18) {
          e.hp--;
          hit = true;
          if (e.hp <= 0) {
            score += 90;
            pickups.push({
              x: e.x,
              y: e.y,
              kind: Math.random() < 0.14 ? 'overclock' : 'rupiya',
              life: 7,
            });
            enemies.splice(j, 1);
            audio.playMemeSfx('150');
          }
          break;
        }
      }
      if (hit || b.life <= 0) bolts.splice(i, 1);
    }

    for (const e of enemies) {
      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const len = Math.hypot(dx, dy) || 1;
      e.x += (dx / len) * e.spd * dt;
      e.y += (dy / len) * e.spd * dt;
      if (len < 20) {
        player.hp = Math.max(0, player.hp - 28 * dt);
      }
    }

    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i];
      p.life -= dt;
      const d = Math.hypot(p.x - player.x, p.y - player.y);
      if (d < 90) {
        p.x += ((player.x - p.x) / (d || 1)) * 220 * dt;
        p.y += ((player.y - p.y) / (d || 1)) * 220 * dt;
      }
      if (d < 22) {
        if (p.kind === 'overclock') {
          player.overclock = 4.5;
          audio.cue('gift');
        } else {
          score += 150;
          audio.cue('relay');
        }
        pickups.splice(i, 1);
      } else if (p.life <= 0) {
        pickups.splice(i, 1);
      }
    }

    // Render
    ctx.fillStyle = '#0e1d22';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = 'rgba(98, 227, 186, 0.08)';
    for (let gx = 0; gx < canvas.width; gx += 40) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, canvas.height);
      ctx.stroke();
    }
    for (let gy = 0; gy < canvas.height; gy += 40) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(canvas.width, gy);
      ctx.stroke();
    }

    for (const p of pickups) {
      ctx.fillStyle = p.kind === 'overclock' ? '#63f5d0' : '#f6be61';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#112';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(p.kind === 'overclock' ? '⚡' : '₹', p.x, p.y + 3);
    }

    for (const b of bolts) {
      ctx.fillStyle = '#63f5d0';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const e of enemies) {
      ctx.fillStyle = e.maxHp > 1 ? '#b8322a' : '#d9483b';
      ctx.beginPath();
      ctx.roundRect(e.x - 16, e.y - 12, 32, 24, 5);
      ctx.fill();
      ctx.fillStyle = '#fff5d8';
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(e.label, e.x, e.y + 3);
    }

    // Chai-Bot player
    ctx.fillStyle = player.overclock > 0 ? '#63f5d0' : '#34bfa3';
    ctx.beginPath();
    ctx.arc(player.x, player.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff5d8';
    ctx.lineWidth = 2;
    ctx.stroke();

    // HUD
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, canvas.width, 34);
    ctx.fillStyle = '#fff5d8';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`₹ SCORE ${score}  |  HP ${Math.ceil(player.hp)}%`, 14, 22);
    ctx.textAlign = 'right';
    ctx.fillText(`${timeLeft.toFixed(1)}s`, canvas.width - 14, 22);
  };

  rafId = requestAnimationFrame(loop);

  return () => {
    finished = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
  };
}
