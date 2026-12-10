const KONAMI = [
  'arrowup',
  'arrowup',
  'arrowdown',
  'arrowdown',
  'arrowleft',
  'arrowright',
  'arrowleft',
  'arrowright',
  'b',
  'a',
];

export interface InputSnapshot {
  moveX: number;
  moveZ: number;
  sprint: boolean;
  jump: boolean;
  lookDx: number;
  lookDy: number;
  wheelDelta: number;
}

export class InputManager {
  private readonly keys = new Set<string>();
  private readonly justPressed = new Set<string>();
  private readonly konamiBuffer: string[] = [];
  private lookDx = 0;
  private lookDy = 0;
  private wheelDelta = 0;
  private dragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragLastX = 0;
  private dragLastY = 0;
  private pointerLocked = false;
  private konamiHandler?: () => void;
  private clickRayHandler?: (clientX: number, clientY: number) => void;
  private inputBlocked: () => boolean = () => false;

  constructor(
    private readonly stage: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
  ) {
    this.bindEvents();
  }

  setBlockedCheck(fn: () => boolean): void {
    this.inputBlocked = fn;
  }

  onKonami(cb: () => void): void {
    this.konamiHandler = cb;
  }

  onStageTap(cb: (clientX: number, clientY: number) => void): void {
    this.clickRayHandler = cb;
  }

  isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  requestLock(): void {
    if (this.inputBlocked() || document.pointerLockElement === this.canvas) return;
    try {
      void this.canvas.requestPointerLock?.()?.catch(() => {});
    } catch {
      // Some embedded contexts forbid pointer lock; drag-look remains active.
    }
  }

  releaseLock(): void {
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
  }

  reset(): void {
    this.keys.clear();
    this.justPressed.clear();
    this.lookDx = 0;
    this.lookDy = 0;
    this.wheelDelta = 0;
    this.dragging = false;
  }

  consumeJustPressed(key: string): boolean {
    const k = key.toLowerCase();
    if (!this.justPressed.has(k)) return false;
    this.justPressed.delete(k);
    return true;
  }

  isDown(key: string): boolean {
    return this.keys.has(key.toLowerCase());
  }

  sample(): InputSnapshot {
    const axis = (pos: string, posAlt: string, neg: string, negAlt: string) =>
      Number(this.keys.has(pos) || this.keys.has(posAlt)) -
      Number(this.keys.has(neg) || this.keys.has(negAlt));

    let moveX = axis('d', 'arrowright', 'a', 'arrowleft');
    let moveZ = axis('w', 'arrowup', 's', 'arrowdown');

    // Gamepad left stick + buttons if connected
    const pads = navigator.getGamepads?.();
    const pad = pads?.[0];
    let gpSprint = false;
    let gpJump = false;
    if (pad) {
      if (Math.abs(pad.axes[0] ?? 0) > 0.16) moveX = pad.axes[0];
      if (Math.abs(pad.axes[1] ?? 0) > 0.16) moveZ = -pad.axes[1];
      if (Math.abs(pad.axes[2] ?? 0) > 0.14) this.lookDx += pad.axes[2] * 12;
      if (Math.abs(pad.axes[3] ?? 0) > 0.14) this.lookDy += pad.axes[3] * 8;
      gpSprint = Boolean(pad.buttons[6]?.pressed || pad.buttons[10]?.pressed);
      gpJump = Boolean(pad.buttons[0]?.pressed);
    }

    const snap: InputSnapshot = {
      moveX,
      moveZ,
      sprint: this.keys.has('shift') || gpSprint,
      jump: this.keys.has(' ') || gpJump,
      lookDx: this.lookDx,
      lookDy: this.lookDy,
      wheelDelta: this.wheelDelta,
    };
    this.lookDx = 0;
    this.lookDy = 0;
    this.wheelDelta = 0;
    return snap;
  }

  private bindEvents(): void {
    window.addEventListener('blur', () => this.reset());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.reset();
    });
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      if (!this.pointerLocked) this.lookDx = this.lookDy = 0;
    });

    this.stage.addEventListener('pointerdown', (e) => {
      if (e.target !== this.canvas) return;
      this.stage.focus({ preventScroll: true });
      this.dragging = true;
      this.dragStartX = this.dragLastX = e.clientX;
      this.dragStartY = this.dragLastY = e.clientY;
    });

    window.addEventListener('pointermove', (e) => {
      if (this.inputBlocked()) return;
      if (this.pointerLocked) {
        this.lookDx += e.movementX;
        this.lookDy += e.movementY;
      } else if (this.dragging) {
        this.lookDx += e.clientX - this.dragLastX;
        this.lookDy += e.clientY - this.dragLastY;
        this.dragLastX = e.clientX;
        this.dragLastY = e.clientY;
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (!this.dragging) return;
      const dist = Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY);
      this.dragging = false;
      if (dist <= 6 && e.target === this.canvas && !this.inputBlocked()) {
        this.clickRayHandler?.(e.clientX, e.clientY);
      }
    });

    this.stage.addEventListener(
      'wheel',
      (e) => {
        if (this.inputBlocked()) return;
        e.preventDefault();
        this.wheelDelta += e.deltaY;
      },
      { passive: false },
    );

    // Virtual D-pad buttons
    for (const btn of document.querySelectorAll<HTMLElement>('[data-key]')) {
      btn.onpointerdown = (e) => {
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        const key = btn.dataset.key?.toLowerCase();
        if (key) this.keys.add(key);
      };
      btn.onlostpointercapture = () => {
        const key = btn.dataset.key?.toLowerCase();
        if (key) this.keys.delete(key);
      };
    }

    document.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select') || document.querySelector('dialog[open]')) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.toLowerCase();

      // Track Konami code regardless of normal movement locks
      if (!e.repeat) {
        this.konamiBuffer.push(key);
        if (this.konamiBuffer.length > KONAMI.length) this.konamiBuffer.shift();
        if (
          this.konamiBuffer.length === KONAMI.length &&
          KONAMI.every((k, idx) => this.konamiBuffer[idx] === k)
        ) {
          this.konamiBuffer.length = 0;
          this.konamiHandler?.();
        }
      }

      if (key === 'tab' || key === 'f3' || key === 'f4') {
        e.preventDefault();
        if (!e.repeat) this.justPressed.add(key);
        return;
      }

      if (this.inputBlocked()) {
        if (key === 'escape' && !e.repeat) this.justPressed.add('escape');
        return;
      }

      if (
        ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'shift'].includes(key)
      ) {
        e.preventDefault();
        this.keys.add(key);
      } else if (!e.repeat) {
        if (key === 'enter' && target?.closest('button, a')) return;
        this.justPressed.add(key);
      }
    });

    document.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
  }
}
