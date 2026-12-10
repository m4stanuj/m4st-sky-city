import type { SpatialAudio } from '../../engine/audio/SpatialAudio.ts';

interface Note {
  lane: number;
  y: number;
  hit: boolean;
  missed: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

interface JudgePopup {
  text: string;
  x: number;
  y: number;
  life: number;
  color: string;
}

export function mountHussRhythm(
  container: HTMLElement,
  audio: SpatialAudio,
  onDone: (result: { score: number; won: boolean }) => void,
): () => void {
  container.innerHTML = `
    <div class="arcade-box">
      <div class="arcade-head">
        <div><strong>PHONK HERO · HUSS HUSS!</strong> <small>4-Lane Rhythm · 1400+ unlocks Phonk Radio</small></div>
        <button type="button" data-arcade-exit>Exit [Esc]</button>
      </div>
      <canvas width="580" height="400" class="arcade-canvas"></canvas>
      <div class="arcade-foot">Controls: [D] [F] [J] [K] or Arrow Keys · Tap lanes on touch · Hit on the glowing bar!</div>
    </div>
  `;

  const canvas = container.querySelector('canvas')!;
  const ctx = canvas.getContext('2d')!;
  const exitBtn = container.querySelector('[data-arcade-exit]') as HTMLButtonElement;

  const lanes = ['D / ←', 'F / ↓', 'J / ↑', 'K / →'];
  const laneColors = ['#ff6b5b', '#f6be61', '#62e3ba', '#8fa8ff'];
  const keyMap: Record<string, number> = {
    d: 0,
    arrowleft: 0,
    f: 1,
    arrowdown: 1,
    j: 2,
    arrowup: 2,
    k: 3,
    arrowright: 3,
  };

  // Quantized 136 BPM pattern (8th-note steps)
  const PATTERN = [[0], [], [2], [1], [3], [], [0, 2], [], [1], [2], [3], [], [0], [3], [1, 2], []];

  const HIT_Y = 330;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let fever = 0; // 0..100
  let timeLeft = 28;
  let stepIdx = 0;
  let stepTimer = 0;
  let shake = 0;
  let finished = false;
  let rafId = 0;
  let lastTs = performance.now();

  const notes: Note[] = [];
  const particles: Particle[] = [];
  const popups: JudgePopup[] = [];
  const laneFlash = [0, 0, 0, 0];
  const eqBars = [0.2, 0.4, 0.6, 0.3, 0.5, 0.7, 0.35, 0.25];

  const spawnBurst = (x: number, y: number, color: string) => {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 70 + Math.random() * 140;
      particles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: 0.4, color });
    }
  };

  const triggerLane = (lane: number) => {
    if (finished || lane < 0 || lane > 3) return;
    laneFlash[lane] = 1;
    const lx = 115 + lane * 116;

    let bestIdx = -1;
    let bestDist = 52;
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      if (!n.hit && !n.missed && n.lane === lane) {
        const d = Math.abs(n.y - HIT_Y);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
    }

    if (bestIdx >= 0) {
      notes[bestIdx].hit = true;
      combo++;
      maxCombo = Math.max(maxCombo, combo);
      fever = Math.min(100, fever + 8);
      const mult = fever >= 95 ? 4 : combo >= 20 ? 3 : combo >= 10 ? 2 : 1;

      let label = 'GOOD';
      let pts = 70;
      let col = '#8fa8ff';
      if (bestDist <= 16) {
        label = 'PERFECT!!';
        pts = 160;
        col = '#63f5d0';
        shake = Math.max(shake, 4);
      } else if (bestDist <= 32) {
        label = 'GREAT!';
        pts = 110;
        col = '#ffd56b';
      }

      score += pts * mult;
      popups.push({ text: `${label} ×${mult}`, x: lx, y: HIT_Y - 26, life: 0.55, color: col });
      spawnBurst(lx, HIT_Y, laneColors[lane]);
      audio.playMemeSfx(bestDist <= 16 ? 'huss' : '150');
    } else {
      combo = 0;
      fever = Math.max(0, fever - 12);
      score = Math.max(0, score - 25);
      popups.push({ text: 'BAD', x: lx, y: HIT_Y - 20, life: 0.4, color: '#ff6b5b' });
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    const lane = keyMap[e.key.toLowerCase()];
    if (lane !== undefined) {
      e.preventDefault();
      triggerLane(lane);
    }
  };

  const onCanvasDown = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * canvas.width;
    const lane = Math.floor((x - 58) / 116);
    if (lane >= 0 && lane < 4) triggerLane(lane);
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown);
    onDone({ score, won: score >= 1400 });
  };

  exitBtn.onclick = finish;
  window.addEventListener('keydown', onKeyDown);
  canvas.addEventListener('pointerdown', onCanvasDown);

  const stepSec = 60 / 136 / 2; // 136 BPM 8th notes

  const loop = (now: number) => {
    if (finished) return;
    rafId = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;

    timeLeft -= dt;
    if (timeLeft <= 0) {
      finish();
      return;
    }

    shake = Math.max(0, shake - dt * 24);
    fever = Math.max(0, fever - dt * 4.5);

    stepTimer -= dt;
    if (stepTimer <= 0) {
      stepTimer += stepSec;
      const chord = PATTERN[stepIdx % PATTERN.length];
      for (const lane of chord) {
        notes.push({ lane, y: -24, hit: false, missed: false });
      }
      if (stepIdx % 2 === 0) {
        eqBars.forEach((_, idx) => {
          eqBars[idx] = 0.35 + Math.random() * 0.65;
        });
      }
      stepIdx++;
    }

    const noteSpeed = 290 + (28 - timeLeft) * 3.5;
    for (let i = notes.length - 1; i >= 0; i--) {
      const n = notes[i];
      n.y += noteSpeed * dt;
      if (n.y > HIT_Y + 46 && !n.hit && !n.missed) {
        n.missed = true;
        combo = 0;
        fever = Math.max(0, fever - 10);
        popups.push({ text: 'MISS', x: 115 + n.lane * 116, y: HIT_Y - 12, life: 0.45, color: '#ff5252' });
      }
      if (n.hit || n.y > 425) notes.splice(i, 1);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      const pop = popups[i];
      pop.y -= 38 * dt;
      pop.life -= dt;
      if (pop.life <= 0) popups.splice(i, 1);
    }
    for (let i = 0; i < 4; i++) laneFlash[i] = Math.max(0, laneFlash[i] - dt * 5);
    for (let i = 0; i < eqBars.length; i++) eqBars[i] = Math.max(0.12, eqBars[i] - dt * 1.4);

    // Draw
    ctx.save();
    if (shake > 0.2) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

    const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
    bg.addColorStop(0, fever >= 95 ? '#1f0b2e' : '#0b181c');
    bg.addColorStop(1, '#142a30');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Equalizer backdrop
    for (let i = 0; i < eqBars.length; i++) {
      const h = eqBars[i] * 110;
      ctx.fillStyle = 'rgba(98, 227, 186, 0.08)';
      ctx.fillRect(40 + i * 64, HIT_Y - h, 42, h);
    }

    // 4 Lanes
    for (let l = 0; l < 4; l++) {
      const lx = 68 + l * 116;
      ctx.fillStyle =
        laneFlash[l] > 0 ? `rgba(255,255,255,${0.12 * laneFlash[l]})` : 'rgba(255,255,255,0.03)';
      ctx.fillRect(lx, 0, 94, canvas.height);

      // Receptor ring
      ctx.strokeStyle = laneColors[l];
      ctx.lineWidth = laneFlash[l] > 0.2 ? 4 : 2;
      ctx.beginPath();
      ctx.roundRect(lx + 8, HIT_Y - 16, 78, 32, 8);
      ctx.stroke();

      ctx.fillStyle = '#fff5d8';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(lanes[l], lx + 47, 376);
    }

    // Hit bar glow
    ctx.fillStyle = fever >= 95 ? 'rgba(99,245,208,0.28)' : 'rgba(255,245,216,0.12)';
    ctx.fillRect(58, HIT_Y - 3, 464, 6);

    // Notes
    for (const n of notes) {
      const lx = 74 + n.lane * 116;
      ctx.fillStyle = n.missed ? 'rgba(140,140,140,0.4)' : laneColors[n.lane];
      ctx.beginPath();
      ctx.roundRect(lx, n.y - 13, 82, 26, 7);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillRect(lx + 10, n.y - 8, 62, 5);
    }

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life * 2.5);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
    }
    ctx.globalAlpha = 1;

    // Popups
    ctx.textAlign = 'center';
    for (const pop of popups) {
      ctx.globalAlpha = Math.min(1, pop.life * 2);
      ctx.fillStyle = pop.color;
      ctx.font = 'bold 16px system-ui';
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.globalAlpha = 1;

    // Top HUD + Fever Meter
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff5d8';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(`SCORE ${score}   COMBO ${combo}x (MAX ${maxCombo})`, 18, 26);

    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(18, 36, 180, 10);
    ctx.fillStyle = fever >= 95 ? '#63f5d0' : '#f6be61';
    ctx.fillRect(18, 36, (180 * fever) / 100, 10);
    ctx.font = '10px monospace';
    ctx.fillStyle = '#d3e6ec';
    ctx.fillText(fever >= 95 ? 'OVERDRIVE 4X!' : 'FEVER', 206, 45);

    ctx.textAlign = 'right';
    ctx.font = 'bold 15px monospace';
    ctx.fillStyle = timeLeft < 5 ? '#ff6b5b' : '#fff5d8';
    ctx.fillText(`${timeLeft.toFixed(1)}s`, canvas.width - 18, 26);
    ctx.restore();
  };

  rafId = requestAnimationFrame(loop);

  return () => {
    finished = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown);
  };
}
