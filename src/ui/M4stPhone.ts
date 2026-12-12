import type { RadioStation, SpatialAudio } from '../engine/audio/SpatialAudio.ts';
import type { EventBus, StudioId } from '../engine/core/EventBus.ts';
import type { PersistenceManager } from '../engine/core/Persistence.ts';
import type { Atmosphere } from '../engine/world/Atmosphere.ts';
import { AGENT_AWAKEN_LINES, type StoryEngine } from '../game/StoryEngine.ts';
import type { TrafficAndWantedSystem } from '../game/TrafficAndWanted.ts';
import {
  GIFT_DESCRIPTIONS,
  TREASURE_GAPS,
  type TreasureVault,
  downloadBlueprintPack,
} from '../game/TreasureVault.ts';

export class M4stPhone {
  private readonly root: HTMLElement;
  private openState = false;
  private tab: 'vault' | 'radio' | 'world' | 'cli' = 'vault';
  private cliLog: string[] = [
    'M4ST Pocket OS v2.0 · Type `help` for commands.',
    'Try `sudo gift`, `weather rain`, `time night`, `skymode`, or `teleport kairocut`.',
  ];

  constructor(
    parent: HTMLElement,
    private readonly persistence: PersistenceManager,
    private readonly bus: EventBus,
    private readonly audio: SpatialAudio,
    private readonly atmosphere: Atmosphere,
    private readonly vault: TreasureVault,
    private readonly story: StoryEngine,
    private readonly traffic: TrafficAndWantedSystem,
    private readonly actions: {
      teleportTo: (target: string) => void;
      toggleCam: () => string;
      openJournal: () => void;
      spawnVehicle: (kind: 'skiff' | 'car') => void;
      toggleWireframe: () => boolean;
      payBail: () => void;
      triggerConfront: () => void;
    },
  ) {
    this.root = document.createElement('aside');
    this.root.id = 'm4st-phone';
    this.root.hidden = true;
    parent.append(this.root);
  }

  isOpen(): boolean {
    return this.openState;
  }

  toggle(force?: boolean): boolean {
    this.openState = force ?? !this.openState;
    this.root.hidden = !this.openState;
    if (this.openState) this.render();
    return this.openState;
  }

  render(): void {
    if (!this.openState) return;
    const s = this.persistence.getState();

    const tabsHtml = (['vault', 'radio', 'world', 'cli'] as const)
      .map(
        (t) =>
          `<button type="button" data-phone-tab="${t}" class="${this.tab === t ? 'active' : ''}">${
            { vault: 'Vault', radio: 'Radio', world: 'World', cli: 'CLI' }[t]
          }</button>`,
      )
      .join('');

    let bodyHtml = '';
    if (this.tab === 'vault') {
      const gapRows = TREASURE_GAPS.map((g) => {
        const found = s.gaps.includes(g.id);
        return `<div class="phone-item ${found ? 'unlocked' : ''}">
          <strong>${found ? '✓' : '○'} ${g.title}</strong>
          <small>${found ? g.giftLabel : g.hint}</small>
        </div>`;
      }).join('');

      const giftBadges = s.gifts.length
        ? s.gifts
            .map((gid) => `<span class="gift-pill">${GIFT_DESCRIPTIONS[gid]?.name ?? gid}</span>`)
            .join('')
        : '<small>Explore gaps or play Plaza Arcade cabinets to unlock gifts!</small>';

      bodyHtml = `
        <div class="phone-stats">
          <span>Studios: <b>${s.receipts.length}/5</b></span>
          <span>Gaps: <b>${s.gaps.length}/5</b></span>
          <span>Awakened: <b>${this.story.state.awakened.length}/4</b></span>
        </div>
        <div class="phone-item ${this.story.state.rootAccess ? 'unlocked' : ''}">
          <strong>${this.story.state.rootAccess ? '✓ ROOT ACCESS GRANTED' : `ACT ${this.story.state.act} · SANDBOX STORY`}</strong>
          <small>${this.story.getObjectiveText()} (Cars Stolen: ${this.story.state.carsStolen} · Jailbreaks: ${this.story.state.jailEscapes})</small>
        </div>
        <div class="phone-gifts">${giftBadges}</div>
        <div class="phone-cheats">
          <label><input type="checkbox" data-cheat="skymode" ${s.activeCheats.skymode ? 'checked' : ''} ${!s.gifts.includes('skymode') ? 'disabled' : ''}> SKYMODE (Low-G)</label>
          <label><input type="checkbox" data-cheat="chaos" ${s.activeCheats.chaos ? 'checked' : ''} ${!s.gifts.includes('chaos_mode') ? 'disabled' : ''}> Chaos Head</label>
          <label><input type="checkbox" data-cheat="goldenTrail" ${s.activeCheats.goldenTrail ? 'checked' : ''} ${!s.gifts.includes('golden_trail') ? 'disabled' : ''}> Gold Trail</label>
          <label><input type="checkbox" data-cheat="cape" ${s.activeCheats.cape ? 'checked' : ''} ${!s.gifts.includes('champion_cape') ? 'disabled' : ''}> Cape</label>
          <label><input type="checkbox" data-cheat="zeroHeat" ${s.activeCheats.zeroHeat ? 'checked' : ''}> Zero Heat</label>
        </div>
        <div class="phone-list">${gapRows}</div>
        <button type="button" class="phone-btn" data-download-bp>Download Collector Blueprint SVG ↓</button>
      `;
    } else if (this.tab === 'radio') {
      bodyHtml = `
        <div class="phone-sec">
          <h4>Sky-City FM [R] · Trending Stems</h4>
          <div class="phone-row">
            <button type="button" data-radio="lofi" class="${this.audio.getRadio() === 'lofi' ? 'active' : ''}">Chai LoFi</button>
            <button type="button" data-radio="phonk" class="${this.audio.getRadio() === 'phonk' ? 'active' : ''}">Brazil Phonk</button>
            <button type="button" data-radio="cyber" class="${this.audio.getRadio() === 'cyber' ? 'active' : ''}">Vice Synth 84</button>
            <button type="button" data-radio="desi" class="${this.audio.getRadio() === 'desi' ? 'active' : ''}">Desi Bass</button>
            <button type="button" data-radio="off" class="${this.audio.getRadio() === 'off' ? 'active' : ''}">Mute</button>
          </div>
        </div>
        <div class="phone-sec">
          <h4>Trending SFX &amp; Meme Board</h4>
          <div class="phone-grid">
            <button type="button" data-sfx="boom">Vine Boom</button>
            <button type="button" data-sfx="150">₹150 Ding</button>
            <button type="button" data-sfx="429">429 Siren</button>
            <button type="button" data-sfx="huss">HUSS Beat</button>
            <button type="button" data-sfx="chai">Chai Sip</button>
          </div>
        </div>
      `;
    } else if (this.tab === 'world') {
      bodyHtml = `
        <div class="phone-sec">
          <h4>Time & Atmosphere</h4>
          <div class="phone-row">
            <button type="button" data-tod="dawn">Dawn</button>
            <button type="button" data-tod="noon">Noon</button>
            <button type="button" data-tod="sunset">Sunset</button>
            <button type="button" data-tod="night">Neon Night</button>
          </div>
          <div class="phone-row" style="margin-top:6px;">
            <button type="button" data-weather="clear" class="${this.atmosphere.weather === 'clear' ? 'active' : ''}">Clear Sky</button>
            <button type="button" data-weather="rain" class="${this.atmosphere.weather === 'rain' ? 'active' : ''}">Rain + Puddles</button>
            <button type="button" data-cam-toggle>Toggle Cam [C]</button>
          </div>
        </div>
        <div class="phone-sec">
          <h4>Quick Fast-Travel</h4>
          <div class="phone-grid">
            <button type="button" data-tp="plaza">Plaza</button>
            <button type="button" data-tp="kairocut">KairoCut</button>
            <button type="button" data-tp="router">Router</button>
            <button type="button" data-tp="m4stclaw">M4STCLAW</button>
            <button type="button" data-tp="oracle">Oracle 24/7</button>
            <button type="button" data-tp="mast">MAST Bench</button>
            <button type="button" data-tp="arcade">Arcade Strip</button>
            <button type="button" data-tp="highway">Sky-Highway</button>
            <button type="button" data-tp="jail">429 Jail</button>
          </div>
        </div>
        <div class="phone-sec">
          <h4>Sandbox Vehicles &amp; Police Tools</h4>
          <div class="phone-row">
            <button type="button" data-spawn="skiff" ${!(this.story.state.rootAccess || s.gifts.includes('sky_key')) ? 'disabled title="Unlock Root Access or Sky Key"' : ''}>Spawn Skiff</button>
            <button type="button" data-spawn="car" ${!this.story.state.rootAccess ? 'disabled title="Finish M4ST Awakening Climax"' : ''}>Spawn Coupe</button>
            <button type="button" data-wireframe ${!this.story.state.rootAccess ? 'disabled title="Unlock Root Access"' : ''}>Matrix View [V]</button>
            <button type="button" data-trigger-police>Summon Police-429</button>
            ${this.traffic.inJail ? '<button type="button" data-bail>Pay 150 Rupiya Bail</button>' : ''}
          </div>
        </div>
        <button type="button" class="phone-btn" data-open-journal>Open Project Index ↗</button>
      `;
    } else {
      bodyHtml = `
        <div class="phone-cli-log">${this.cliLog.map((l) => `<div>${l}</div>`).join('')}</div>
        <form class="phone-cli-form">
          <input type="text" placeholder="type command (e.g. sudo gift)" aria-label="M4ST CLI input" />
          <button type="submit">Run</button>
        </form>
      `;
    }

    this.root.innerHTML = `
      <div class="phone-head">
        <span>M4ST OS · 5G</span>
        <button type="button" data-phone-close>Close [P]</button>
      </div>
      <div class="phone-tabs">${tabsHtml}</div>
      <div class="phone-body">${bodyHtml}</div>
    `;

    this.bindInteractions();
  }

  private bindInteractions(): void {
    this.root.querySelector('[data-phone-close]')?.addEventListener('click', () => this.toggle(false));

    for (const btn of this.root.querySelectorAll<HTMLButtonElement>('[data-phone-tab]')) {
      btn.onclick = () => {
        this.tab = btn.dataset.phoneTab as typeof this.tab;
        this.render();
      };
    }

    for (const cb of this.root.querySelectorAll<HTMLInputElement>('[data-cheat]')) {
      cb.onchange = () => {
        const key = cb.dataset.cheat as keyof ReturnType<PersistenceManager['getState']>['activeCheats'];
        const state = this.persistence.getState();
        state.activeCheats[key] = cb.checked;
        this.persistence.save();
        this.bus.emit('ui:sync', {});
      };
    }

    this.root.querySelector('[data-download-bp]')?.addEventListener('click', () => {
      const s = this.persistence.getState();
      downloadBlueprintPack({ receipts: s.receipts.length, gaps: s.gaps.length, gifts: s.gifts.length });
    });

    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-radio]')) {
      b.onclick = () => {
        this.audio.unlock();
        this.audio.setRadio(b.dataset.radio as RadioStation);
        this.render();
      };
    }

    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-sfx]')) {
      b.onclick = () => {
        this.audio.unlock();
        this.audio.playMemeSfx(b.dataset.sfx as 'huss' | '150' | '429' | 'chai' | 'gong' | 'boom');
      };
    }

    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-tod]')) {
      b.onclick = () => {
        this.atmosphere.setPreset(b.dataset.tod as 'dawn' | 'noon' | 'sunset' | 'night');
        this.bus.emit('weather:change', {
          weather: this.atmosphere.weather,
          timeOfDay: this.atmosphere.timeOfDay,
        });
      };
    }

    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-weather]')) {
      b.onclick = () => {
        this.atmosphere.setWeather(b.dataset.weather as 'clear' | 'rain');
        this.render();
      };
    }

    this.root.querySelector('[data-cam-toggle]')?.addEventListener('click', () => {
      const mode = this.actions.toggleCam();
      this.bus.emit('toast:show', { title: 'Camera Switched', detail: `Mode: ${mode}`, kind: 'info' });
    });

    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-tp]')) {
      b.onclick = () => {
        this.actions.teleportTo(b.dataset.tp!);
        this.toggle(false);
      };
    }

    this.root.querySelector('[data-open-journal]')?.addEventListener('click', () => {
      this.toggle(false);
      this.actions.openJournal();
    });

    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-spawn]')) {
      b.onclick = () => {
        this.actions.spawnVehicle(b.dataset.spawn as 'skiff' | 'car');
        this.toggle(false);
      };
    }

    this.root.querySelector('[data-wireframe]')?.addEventListener('click', () => {
      const on = this.actions.toggleWireframe();
      this.bus.emit('toast:show', {
        title: 'Matrix Wireframe Vision',
        detail: on ? 'Simulation mesh exposed!' : 'Standard shading restored',
      });
    });

    this.root.querySelector('[data-bail]')?.addEventListener('click', () => {
      this.actions.payBail();
      this.toggle(false);
    });

    this.root.querySelector('[data-trigger-police]')?.addEventListener('click', () => {
      const s = this.persistence.getState();
      s.activeCheats.zeroHeat = false;
      this.persistence.save();
      this.traffic.addHeat(2);
      this.bus.emit('ui:sync', {});
      this.bus.emit('toast:show', {
        title: 'POLICE-429 DISPATCHED!',
        detail: '2 Interceptor Cruisers locking onto your signal!',
        kind: 'warn',
      });
      this.toggle(false);
    });

    const form = this.root.querySelector<HTMLFormElement>('.phone-cli-form');
    const input = this.root.querySelector<HTMLInputElement>('.phone-cli-form input');
    if (form && input) {
      form.onsubmit = (e) => {
        e.preventDefault();
        const cmd = input.value.trim().toLowerCase();
        if (!cmd) return;
        this.runCli(cmd);
        input.value = '';
        this.render();
      };
    }
  }

  private runCli(cmd: string): void {
    this.cliLog.push(`> ${cmd}`);
    const parts = cmd.split(/\s+/);
    const head = parts[0];
    const arg = parts[1] ?? '';

    if (head === 'help') {
      this.cliLog.push(
        'Commands: sudo gift | weather clear|rain | time dawn|noon|sunset|night | skymode | chaos | jailbreak | wireframe | awaken | teleport <place>',
      );
    } else if (cmd === 'sudo gift' || head === 'konami') {
      this.vault.unlockGap('terminal_backdoor');
      this.cliLog.push(
        'ACCESS GRANTED: Gap 05 Terminal Backdoor unlocked! Chaos Mode + Builder Vault active.',
      );
    } else if (head === 'jailbreak') {
      if (this.traffic.inJail) {
        this.actions.payBail();
        this.cliLog.push('Prompt injection accepted. Laser bars deactivated.');
      } else {
        this.cliLog.push('You are not inside HTTP 429 Quarantine right now.');
      }
    } else if (head === 'police') {
      const s = this.persistence.getState();
      s.activeCheats.zeroHeat = false;
      this.persistence.save();
      this.traffic.addHeat(2);
      this.bus.emit('ui:sync', {});
      this.cliLog.push('Police-429 Interceptor squad dispatched!');
    } else if (head === 'wireframe') {
      const on = this.actions.toggleWireframe();
      this.cliLog.push(`Matrix wireframe ${on ? 'ENABLED' : 'DISABLED'}.`);
    } else if (head === 'awaken') {
      for (const k of Object.keys(AGENT_AWAKEN_LINES) as Array<keyof typeof AGENT_AWAKEN_LINES>) {
        this.story.awakenAgent(k);
      }
      this.toggle(false);
      this.actions.triggerConfront();
      this.cliLog.push('All sub-agents awakened. Initiating M4ST confrontation...');
    } else if (head === 'weather' && (arg === 'rain' || arg === 'clear')) {
      this.atmosphere.setWeather(arg);
      this.cliLog.push(`Weather set to ${arg}.`);
    } else if (head === 'time' && ['dawn', 'noon', 'sunset', 'night'].includes(arg)) {
      this.atmosphere.setPreset(arg as 'dawn' | 'noon' | 'sunset' | 'night');
      this.cliLog.push(`Time preset: ${arg}.`);
    } else if (head === 'skymode') {
      this.vault.unlockGap('brass_crown');
      const s = this.persistence.getState();
      s.activeCheats.skymode = !s.activeCheats.skymode;
      this.persistence.save();
      this.cliLog.push(`SKYMODE ${s.activeCheats.skymode ? 'ON' : 'OFF'}.`);
    } else if (head === 'chaos') {
      this.vault.unlockGap('terminal_backdoor');
      const s = this.persistence.getState();
      s.activeCheats.chaos = !s.activeCheats.chaos;
      this.persistence.save();
      this.cliLog.push(`Chaos Head ${s.activeCheats.chaos ? 'ON' : 'OFF'}.`);
    } else if (head === 'teleport' && arg) {
      this.actions.teleportTo(arg as StudioId);
      this.cliLog.push(`Warped to ${arg}.`);
    } else if (head === 'clear') {
      this.cliLog = ['Terminal cleared.'];
    } else {
      this.cliLog.push(`Unknown command: ${cmd}. Try 'help'.`);
    }
    if (this.cliLog.length > 10) this.cliLog = this.cliLog.slice(-10);
  }
}
