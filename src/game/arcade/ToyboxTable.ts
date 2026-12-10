import type { SpatialAudio } from '../../engine/audio/SpatialAudio.ts';

type ToyMode = 'flappy' | 'snake' | 'plinko';

export function mountToyboxTable(
  container: HTMLElement,
  audio: SpatialAudio,
  onDone: (result: { score: number; won: boolean }) => void,
): () => void {
  container.innerHTML = `
    <div class="arcade-box">
      <div class="arcade-head">
        <div><strong>M4ST NEON MULTICART</strong> <small>Flappy Skiff · Snake-DX · Router Plinko</small></div>
        <button type="button" data-arcade-exit>Exit [Esc]</button>
      </div>
      <div style="display:flex;gap:8px;justify-content:center;padding:6px 0;">
        <button type="button" data-mode="flappy">1. Flappy Skiff</button>
        <button type="button" data-mode="snake">2. Snake-DX</button>
        <button type="button" data-mode="plinko">3. Plinko + Soundboard</button>
      </div>
      <canvas width="560" height="340" class="arcade-canvas"></canvas>
      <div class="arcade-foot" id="toy-foot">Flappy Skiff: Click or [Space] to flap through HTTP 429 pipes!</div>
    </div>
  `;

  const canvas = container.querySelector('canvas')!;
  const ctx = canvas.getContext('2d')!;
  const exitBtn = container.querySelector('[data-arcade-exit]') as HTMLButtonElement;
  const foot = container.querySelector('#toy-foot')!;

  let mode: ToyMode = 'flappy';
  let score = 0;
  let finished = false;
  let rafId = 0;
  let lastTs = performance.now();

  // --- Flappy Skiff state ---
  let flappyY = 170;
  let flappyVy = 0;
  let flappyDead = false;
  const pipes: Array<{ x: number; gapY: number; passed: boolean }> = [
    { x: 420, gapY: 165, passed: false },
    { x: 640, gapY: 135, passed: false },
    { x: 860, gapY: 205, passed: false },
  ];

  // --- Snake-DX state ---
  const CELL = 20;
  let snake: Array<{ x: number; y: number }> = [
    { x: 10, y: 8 },
    { x: 9, y: 8 },
    { x: 8, y: 8 },
  ];
  let sDir = { x: 1, y: 0 };
  let nextDir = { x: 1, y: 0 };
  let food = { x: 18, y: 8 };
  let snakeTimer = 0;

  // --- Plinko state ---
  const balls: Array<{ x: number; y: number; vx: number; vy: number }> = [];
  const pins: Array<{ x: number; y: number }> = [];
  for (let row = 0; row < 5; row++) {
    const count = 6 + (row % 2);
    for (let col = 0; col < count; col++) {
      pins.push({ x: 115 + col * 62 + (row % 2 ? -30 : 0), y: 68 + row * 44 });
    }
  }
  const slots = [
    { label: '429', pts: -40, col: '#d9483b' },
    { label: 'CACHE +100', pts: 100, col: '#41857e' },
    { label: 'FALLBACK +300', pts: 300, col: '#e6b65c' },
    { label: 'CACHE +100', pts: 100, col: '#41857e' },
    { label: '429', pts: -40, col: '#d9483b' },
  ];

  const resetFlappy = () => {
    flappyY = 170;
    flappyVy = -180;
    flappyDead = false;
    pipes[0] = { x: 420, gapY: 165, passed: false };
    pipes[1] = { x: 640, gapY: 135, passed: false };
    pipes[2] = { x: 860, gapY: 205, passed: false };
  };

  const resetSnake = () => {
    snake = [
      { x: 10, y: 8 },
      { x: 9, y: 8 },
      { x: 8, y: 8 },
    ];
    sDir = { x: 1, y: 0 };
    nextDir = { x: 1, y: 0 };
    food = { x: 18, y: 8 };
  };

  const setMode = (next: ToyMode) => {
    mode = next;
    if (next === 'flappy') {
      resetFlappy();
      foot.textContent = 'Flappy Skiff: Click or [Space] to flap through HTTP 429 pipes!';
    } else if (next === 'snake') {
      resetSnake();
      foot.textContent = 'Snake-DX: [WASD] / Arrow Keys to steer and eat Prompt Tokens!';
    } else {
      foot.textContent = 'Router Plinko: Click canvas to drop balls into FALLBACK +300! [1-4] Soundboard.';
    }
  };

  for (const b of container.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
    b.onclick = () => setMode(b.dataset.mode as ToyMode);
  }

  const onCanvasDown = () => {
    if (mode === 'flappy') {
      if (flappyDead) resetFlappy();
      else {
        flappyVy = -265;
        audio.cue('jump');
      }
    } else if (mode === 'plinko') {
      balls.push({ x: 245 + Math.random() * 70, y: 20, vx: (Math.random() - 0.5) * 45, vy: 0 });
      audio.cue('relay');
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (mode === 'flappy' && k === ' ') {
      e.preventDefault();
      onCanvasDown();
    } else if (mode === 'snake') {
      if ((k === 'w' || k === 'arrowup') && sDir.y === 0) nextDir = { x: 0, y: -1 };
      if ((k === 's' || k === 'arrowdown') && sDir.y === 0) nextDir = { x: 0, y: 1 };
      if ((k === 'a' || k === 'arrowleft') && sDir.x === 0) nextDir = { x: -1, y: 0 };
      if ((k === 'd' || k === 'arrowright') && sDir.x === 0) nextDir = { x: 1, y: 0 };
    } else if (mode === 'plinko' && ['1', '2', '3', '4'].includes(k)) {
      audio.playMemeSfx((['huss', '150', 'chai', '429'] as const)[Number(k) - 1]);
      score += 25;
    }
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown);
    onDone({ score, won: score >= 500 });
  };
  exitBtn.onclick = finish;
  canvas.addEventListener('pointerdown', onCanvasDown);
  window.addEventListener('keydown', onKeyDown);

  const loop = (now: number) => {
    if (finished) return;
    rafId = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;

    ctx.fillStyle = '#0e1d22';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (mode === 'flappy') {
      if (!flappyDead) {
        flappyVy += 740 * dt;
        flappyY += flappyVy * dt;
        if (flappyY < 14 || flappyY > canvas.height - 14) {
          flappyDead = true;
          audio.playMemeSfx('429');
        }
        for (const p of pipes) {
          p.x -= 165 * dt;
          if (!p.passed && p.x < 120) {
            p.passed = true;
            score += 100;
            audio.cue('relay');
          }
          if (p.x < -50) {
            p.x += 660;
            p.gapY = 85 + Math.random() * 170;
            p.passed = false;
          }
          if (Math.abs(p.x - 120) < 28 && Math.abs(flappyY - p.gapY) > 54) {
            flappyDead = true;
            audio.playMemeSfx('429');
          }
        }
      }
      for (const p of pipes) {
        ctx.fillStyle = '#d9483b';
        ctx.fillRect(p.x - 22, 0, 44, p.gapY - 56);
        ctx.fillRect(p.x - 22, p.gapY + 56, 44, canvas.height - (p.gapY + 56));
      }
      ctx.fillStyle = '#63f5d0';
      ctx.beginPath();
      ctx.arc(120, flappyY, 13, 0, Math.PI * 2);
      ctx.fill();
      if (flappyDead) {
        ctx.fillStyle = '#fff5d8';
        ctx.font = 'bold 18px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('CRASHED! Click or Space to Retry', canvas.width / 2, 170);
      }
    } else if (mode === 'snake') {
      snakeTimer += dt;
      if (snakeTimer >= 0.11) {
        snakeTimer = 0;
        sDir = nextDir;
        const head = { x: snake[0].x + sDir.x, y: snake[0].y + sDir.y };
        const hitWall = head.x < 0 || head.y < 0 || head.x >= 28 || head.y >= 17;
        const hitSelf = snake.some((s) => s.x === head.x && s.y === head.y);
        if (hitWall || hitSelf) {
          audio.playMemeSfx('429');
          resetSnake();
        } else {
          snake.unshift(head);
          if (head.x === food.x && head.y === food.y) {
            score += 120;
            audio.playMemeSfx('150');
            food = { x: Math.floor(Math.random() * 28), y: Math.floor(Math.random() * 17) };
          } else {
            snake.pop();
          }
        }
      }
      ctx.fillStyle = '#f6be61';
      ctx.fillRect(food.x * CELL + 2, food.y * CELL + 2, CELL - 4, CELL - 4);
      snake.forEach((s, idx) => {
        ctx.fillStyle = idx === 0 ? '#63f5d0' : '#34bfa3';
        ctx.fillRect(s.x * CELL + 1, s.y * CELL + 1, CELL - 2, CELL - 2);
      });
    } else {
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];
        b.vy += 460 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.x < 50 || b.x > 510) b.vx *= -0.7;
        for (const p of pins) {
          const dx = b.x - p.x;
          const dy = b.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d < 12) {
            b.vx = (dx / (d || 1)) * 90 + (Math.random() - 0.5) * 35;
            b.vy = -Math.abs(b.vy) * 0.45;
            b.y = p.y - 12;
          }
        }
        if (b.y > 292) {
          const slot = Math.min(4, Math.max(0, Math.floor((b.x - 45) / 94)));
          score = Math.max(0, score + slots[slot].pts);
          audio.playMemeSfx(slots[slot].pts > 0 ? '150' : '429');
          balls.splice(i, 1);
        }
      }
      ctx.fillStyle = '#fff5d8';
      for (const p of pins) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      slots.forEach((s, idx) => {
        ctx.fillStyle = s.col;
        ctx.fillRect(45 + idx * 94, 294, 90, 38);
        ctx.fillStyle = '#fff5d8';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(s.label, 90 + idx * 94, 317);
      });
      ctx.fillStyle = '#63f5d0';
      for (const b of balls) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = '#fff5d8';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`ARCADE SCORE: ${score} (500+ to Win)`, 14, 22);
  };

  rafId = requestAnimationFrame(loop);

  return () => {
    finished = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown);
  };
}
