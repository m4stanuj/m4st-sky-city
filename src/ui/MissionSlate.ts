import './mission-slate.css';
import type { SlateCard } from '../game/MissionChain.ts';

/**
 * Non-blocking film slate that lands in the corner of the screen at the exact
 * moment an action happens. Movement and the camera keep running: the slate is
 * pointer-events:none and never takes focus.
 *
 * Muted play gets the same information: title, place, objective, the brass
 * stamp, and the non-audio signal line all live in text.
 */
export class MissionSlate {
  private readonly root: HTMLDivElement;
  private readonly card: HTMLDivElement;
  private timer = 0;
  private stampTimer = 0;

  constructor(host: HTMLElement) {
    const root = document.createElement('div');
    root.className = 'mission-slate';
    root.setAttribute('role', 'status');
    root.setAttribute('aria-live', 'polite');
    root.setAttribute('aria-atomic', 'true');
    root.hidden = true;
    root.innerHTML = `
      <div class="slate-body">
        <div class="slate-clapper" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
        <div class="slate-head">
          <span class="slate-index"></span>
          <span class="slate-place"></span>
        </div>
        <h3 class="slate-title"></h3>
        <p class="slate-line"></p>
        <div class="slate-stamp" aria-hidden="true"><span></span></div>
        <div class="slate-foot">
          <span class="slate-signal"></span>
          <span class="slate-voice"></span>
        </div>
        <div class="slate-pips" aria-hidden="true"></div>
      </div>
      <div class="slate-voice-line" hidden></div>
    `;
    host.append(root);
    this.root = root;
    this.card = root.querySelector<HTMLDivElement>('.slate-body')!;
  }

  private get q(): Record<string, HTMLElement> {
    return {
      index: this.root.querySelector('.slate-index')!,
      place: this.root.querySelector('.slate-place')!,
      title: this.root.querySelector('.slate-title')!,
      line: this.root.querySelector('.slate-line')!,
      stamp: this.root.querySelector('.slate-stamp span')!,
      signal: this.root.querySelector('.slate-signal')!,
      voice: this.root.querySelector('.slate-voice')!,
      pips: this.root.querySelector('.slate-pips')!,
    };
  }

  show(card: SlateCard, total = 4): void {
    const q = this.q;
    window.clearTimeout(this.timer);
    window.clearTimeout(this.stampTimer);
    this.root.hidden = false;
    this.root.dataset.kind = card.kind;
    this.root.dataset.retry = String(card.retry);
    q.index.textContent = card.kind === 'complete' ? `DISPATCH CLOSED · ${card.index}` : card.index;
    q.place.textContent = card.place;
    q.title.textContent = card.codename;
    q.line.textContent =
      card.kind === 'complete'
        ? `${card.stamp} · ${card.objective}`
        : card.retry
          ? card.objective
          : `${card.action} ${card.objective}`;
    q.stamp.textContent = card.stamp;
    q.signal.textContent = `SIGNAL · ${card.signal}`;
    q.voice.textContent = `FROM · ${card.voiceLabel}`;
    q.pips.replaceChildren(
      ...Array.from({ length: total }, (_, i) => {
        const pip = document.createElement('i');
        pip.dataset.on = String(i < (card.retry ? 0 : 0));
        return pip;
      }),
    );
    const number = Number.parseInt(card.index.replace(/\D+/g, ''), 10);
    if (Number.isFinite(number)) {
      q.pips.querySelectorAll('i').forEach((pip, i) => {
        (pip as HTMLElement).dataset.on = String(i < number);
      });
    }
    // Restart the brass-stamp animation on every beat.
    this.card.dataset.anim = 'off';
    void this.card.offsetWidth;
    this.card.dataset.anim = 'on';
    this.root.classList.remove('leaving');
    this.timer = window.setTimeout(
      () => this.hide(),
      card.kind === 'complete' ? 6200 : card.retry ? 3200 : 5400,
    );
  }

  /** Objective-change line: the cue audio is spatial, this is the caption. */
  voice(line: string, from: string, ms = 3400): void {
    const el = this.root.querySelector<HTMLDivElement>('.slate-voice-line');
    if (!el) return;
    el.hidden = false;
    el.textContent = `${from}: “${line}”`;
    window.clearTimeout(this.stampTimer);
    this.stampTimer = window.setTimeout(() => {
      el.hidden = true;
    }, ms);
  }

  hide(): void {
    if (this.root.hidden) return;
    this.root.classList.add('leaving');
    this.timer = window.setTimeout(() => {
      this.root.hidden = true;
      this.root.classList.remove('leaving');
    }, 280);
  }

  dispose(): void {
    window.clearTimeout(this.timer);
    window.clearTimeout(this.stampTimer);
    this.root.remove();
  }
}
