import type { SpatialAudio } from '../../engine/audio/SpatialAudio.ts';

interface Fighter {
  name: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  superBar: number;
  dir: number;
  attackTimer: number;
  attackKind: 'punch' | 'kick' | 'beam';
  hitFlash: number;
  blocking: boolean;
  dashTimer: number;
  comboCount: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  col: string;
}

const HEADLINES = [
  'FIGHTKARO LIVE: CHAI ARCHITECT VS WARDEN-429 AT SKY PLAZA',
  'TIP: HOLD [S] TO BLOCK 75% DMG · [SHIFT] TO DASH · [L] AT 100% SUPER!',
  'BREAKING: 429 RATE-LIMITER SPOTTED CHARGING PHOTON BEAMS',
];

export function mountKursiShowdown(
  container: HTMLElement,
  audio: SpatialAudio,
  onDone: (result: { score: number; won: boolean }) => void,
): () => void {
  container.innerHTML = `
    <div class="arcade-box">
      <div class="arcade-head">
        <div><strong>FIGHTKARO: KURSI SHOWDOWN</strong> <small>Best-of-3 Arena · Win to unlock Champion Cape</small></div>
        <button type="button" data-arcade-exit>Exit [Esc]</button>
      </div>
      <canvas width="620" height="380" class="arcade-canvas"></canvas>
      <div class="arcade-foot">[A/D] Move · [W] Jump · [S] Block · [Shift] Dash · [J] Punch · [K] Chai Kick · [L] 429 Super</div>
    </div>
  `;

  const canvas = container.querySelector('canvas')!;
  const ctx = canvas.getContext('2d')!;
  const exitBtn = container.querySelector('[data-arcade-exit]') as HTMLButtonElement;

  const makeFighter = (name: string, color: string, x: number, dir: number): Fighter => ({
    name,
    color,
    x,
    y: 265,
    vx: 0,
    vy: 0,
    hp: 100,
    superBar: 30,
    dir,
    attackTimer: 0,
    attackKind: 'punch',
    hitFlash: 0,
    blocking: false,
    dashTimer: 0,
    comboCount: 0,
  });

  let p1 = makeFighter('Chai Architect', '#34bfa3', 150, 1);
  let ai = makeFighter('Warden-429', '#e85d52', 470, -1);

  let p1Wins = 0;
  let aiWins = 0;
  let roundNum = 1;
  let roundFreeze = 1.1;
  let roundBanner = 'ROUND 1 · FIGHT!';

  const keys = new Set<string>();
  const sparks: Spark[] = [];
  let aiCooldown = 0.55;
  let hitstop = 0;
  let shake = 0;
  let headlineIdx = 0;
  let tickerX = 620;
  let finished = false;
  let rafId = 0;
  let lastTs = performance.now();

  const spawnSparks = (x: number, y: number, col: string, count = 14) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 90 + Math.random() * 190;
      sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: 0.35, col });
    }
  };

  const strike = (
    attacker: Fighter,
    defender: Fighter,
    kind: 'punch' | 'kick' | 'beam',
    range: number,
    dmg: number,
  ) => {
    attacker.attackKind = kind;
    attacker.attackTimer = kind === 'beam' ? 0.34 : 0.2;
    const dist = Math.abs(attacker.x - defender.x);
    const sameSide = (defender.x - attacker.x) * attacker.dir > -18;
    if (dist <= range && sameSide && Math.abs(attacker.y - defender.y) < 62 && defender.dashTimer <= 0) {
      const finalDmg = defender.blocking ? Math.max(2, Math.round(dmg * 0.25)) : dmg;
      defender.hp = Math.max(0, defender.hp - finalDmg);
      defender.hitFlash = 0.16;
      defender.vx = attacker.dir * (defender.blocking ? 110 : kind === 'beam' ? 320 : 210);
      if (kind === 'kick' && !defender.blocking) defender.vy = -210;
      attacker.superBar = Math.min(100, attacker.superBar + (kind === 'beam' ? 0 : 18));
      attacker.comboCount++;
      hitstop = kind === 'beam' ? 0.11 : 0.05;
      shake = kind === 'beam' ? 9 : 4.5;
      spawnSparks(
        defender.x,
        defender.y - 25,
        defender.blocking ? '#8fa8ff' : '#ffd56b',
        kind === 'beam' ? 24 : 12,
      );
      audio.playMemeSfx(kind === 'beam' ? 'gong' : defender.blocking ? 'chai' : 'huss');
    } else {
      attacker.comboCount = 0;
    }
  };

  const resetRound = (nextRound: number) => {
    roundNum = nextRound;
    p1 = makeFighter('Chai Architect', '#34bfa3', 150, 1);
    ai = makeFighter('Warden-429', '#e85d52', 470, -1);
    roundFreeze = 1.1;
    roundBanner = `ROUND ${roundNum} · FIGHT!`;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    keys.add(k);
    if (finished || roundFreeze > 0) return;

    if (k === 'w' && p1.y >= 264) p1.vy = -440;
    if (k === 'shift' && p1.dashTimer <= 0) {
      p1.dashTimer = 0.22;
      p1.vx = p1.dir * 520;
      audio.cue('jump');
    }
    if (k === 'j' && p1.attackTimer <= 0) strike(p1, ai, 'punch', 78, 9);
    if (k === 'k' && p1.attackTimer <= 0) strike(p1, ai, 'kick', 92, 15);
    if (k === 'l' && p1.attackTimer <= 0 && p1.superBar >= 100) {
      p1.superBar = 0;
      strike(p1, ai, 'beam', 290, 34);
    }
  };

  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());

  const finish = () => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    const won = p1Wins > aiWins;
    const score = p1Wins * 700 + Math.round(p1.hp * 6);
    onDone({ score, won });
  };

  exitBtn.onclick = finish;
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  const stepFighter = (f: Fighter, dt: number) => {
    f.vy += 1180 * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.vx *= Math.exp(-8 * dt);
    if (f.y >= 265) {
      f.y = 265;
      f.vy = 0;
    }
    f.x = Math.max(46, Math.min(574, f.x));
    f.attackTimer = Math.max(0, f.attackTimer - dt);
    f.hitFlash = Math.max(0, f.hitFlash - dt);
    f.dashTimer = Math.max(0, f.dashTimer - dt);
  };

  const drawFighter = (f: Fighter) => {
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 26, 22, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    if (f.blocking) {
      ctx.strokeStyle = '#7ec8ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(f.dir * 8, -20, 34, -Math.PI * 0.6, Math.PI * 0.6);
      ctx.stroke();
    }

    ctx.fillStyle = f.hitFlash > 0 ? '#ffffff' : f.color;
    ctx.fillRect(-16, -42, 32, 48);
    ctx.fillStyle = '#fff5d8';
    ctx.fillRect(-13, -64, 26, 22);
    ctx.fillStyle = '#112228';
    ctx.fillRect(f.dir > 0 ? 3 : -10, -56, 7, 5);

    if (f.attackTimer > 0) {
      if (f.attackKind === 'beam') {
        ctx.fillStyle = 'rgba(99, 245, 208, 0.88)';
        ctx.fillRect(f.dir * 16, -34, f.dir * 260, 18);
      } else {
        ctx.fillStyle = f.attackKind === 'kick' ? '#ff9c87' : '#ffd56b';
        ctx.fillRect(f.dir * 16, f.attackKind === 'kick' ? -14 : -34, f.dir * 38, 12);
      }
    }
    ctx.restore();
  };

  const loop = (now: number) => {
    if (finished) return;
    rafId = requestAnimationFrame(loop);
    let dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;

    if (hitstop > 0) {
      hitstop -= dt;
      dt *= 0.08;
    }

    shake = Math.max(0, shake - dt * 28);
    tickerX -= 95 * dt;
    if (tickerX < -420) {
      tickerX = 620;
      headlineIdx = (headlineIdx + 1) % HEADLINES.length;
    }

    if (roundFreeze > 0) {
      roundFreeze -= dt;
    } else {
      // Player input
      p1.blocking = keys.has('s') && p1.attackTimer <= 0;
      if (!p1.blocking && p1.dashTimer <= 0) {
        if (keys.has('a')) p1.vx = -225;
        if (keys.has('d')) p1.vx = 225;
      }
      p1.dir = ai.x >= p1.x ? 1 : -1;
      ai.dir = p1.x >= ai.x ? 1 : -1;

      // Smart AI fighter
      const dist = Math.abs(ai.x - p1.x);
      ai.blocking = p1.attackTimer > 0.08 && Math.random() < 0.35;
      if (!ai.blocking && dist > 68) {
        ai.vx = Math.sign(p1.x - ai.x) * 165;
      }
      aiCooldown -= dt;
      if (aiCooldown <= 0 && dist < 96) {
        if (ai.superBar >= 100) {
          ai.superBar = 0;
          strike(ai, p1, 'beam', 250, 22);
        } else {
          strike(ai, p1, Math.random() < 0.38 ? 'kick' : 'punch', 82, 11);
        }
        aiCooldown = 0.62 + Math.random() * 0.4;
      }

      stepFighter(p1, dt);
      stepFighter(ai, dt);

      if (p1.hp <= 0 || ai.hp <= 0) {
        if (ai.hp <= 0) p1Wins++;
        else aiWins++;
        if (p1Wins >= 2 || aiWins >= 2 || roundNum >= 3) {
          finish();
          return;
        }
        resetRound(roundNum + 1);
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 450 * dt;
      s.life -= dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }

    // Draw
    ctx.save();
    if (shake > 0.2) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

    const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
    sky.addColorStop(0, '#10242c');
    sky.addColorStop(1, '#1d3c42');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Arena floor
    ctx.fillStyle = '#e5bd86';
    ctx.fillRect(0, 290, canvas.width, 62);
    ctx.fillStyle = '#805949';
    ctx.fillRect(0, 290, canvas.width, 5);

    // HP & Super Bars
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(20, 16, 220, 18);
    ctx.fillRect(380, 16, 220, 18);
    ctx.fillStyle = '#34bfa3';
    ctx.fillRect(22, 18, (216 * p1.hp) / 100, 14);
    ctx.fillStyle = '#e85d52';
    ctx.fillRect(382 + 216 * (1 - ai.hp / 100), 18, (216 * ai.hp) / 100, 14);

    // Super meters
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(20, 38, 160, 7);
    ctx.fillRect(440, 38, 160, 7);
    ctx.fillStyle = p1.superBar >= 100 ? '#63f5d0' : '#f6be61';
    ctx.fillRect(20, 38, (160 * p1.superBar) / 100, 7);
    ctx.fillStyle = ai.superBar >= 100 ? '#ff6b5b' : '#f6be61';
    ctx.fillRect(440, 38, (160 * ai.superBar) / 100, 7);

    ctx.fillStyle = '#fff5d8';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`R${roundNum}  (${p1Wins} - ${aiWins})`, 310, 30);

    drawFighter(p1);
    drawFighter(ai);

    for (const s of sparks) {
      ctx.globalAlpha = Math.max(0, s.life * 3);
      ctx.fillStyle = s.col;
      ctx.fillRect(s.x - 2, s.y - 2, 5, 5);
    }
    ctx.globalAlpha = 1;

    if (roundFreeze > 0) {
      ctx.fillStyle = 'rgba(10, 22, 24, 0.55)';
      ctx.fillRect(150, 130, 320, 48);
      ctx.fillStyle = '#63f5d0';
      ctx.font = 'bold 22px system-ui';
      ctx.fillText(roundBanner, 310, 162);
    }

    // Breaking news ticker
    ctx.fillStyle = '#a8221e';
    ctx.fillRect(0, 352, canvas.width, 28);
    ctx.fillStyle = '#fff5d8';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(HEADLINES[headlineIdx], tickerX, 370);
    ctx.restore();
  };

  rafId = requestAnimationFrame(loop);

  return () => {
    finished = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
  };
}
