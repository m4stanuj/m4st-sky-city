import './last-shift.css';
import type { MissionAudio } from '../engine/audio/MissionAudio.ts';
import type { DepartureRoute, MissionChain } from '../game/MissionChain.ts';

const crew = [
  [
    'M4ST',
    'mast',
    'Sketchbook',
    'Mast Anuj folds the city blueprints, sits on the steps and sketches the clouds.',
  ],
  [
    'Claude Code',
    'claude',
    'Film club',
    'Claude threads the last KairoCut reel for a rooftop screening. Tonight the crew picks the ending.',
  ],
  [
    'Codex',
    'codex',
    'Post route',
    'Codex takes the scenic route, delivering handwritten postcards across the bridge.',
  ],
  [
    'OpenClaw',
    'claw',
    'Lantern walk',
    'OpenClaw puts away the M4STCLAW shift log and lights the path down to the river.',
  ],
  [
    'Jarvis',
    'jarvis',
    'Stargazing',
    'The Oracle watch changes shifts. Jarvis turns the observatory lens toward Saturn.',
  ],
] as const;

export type FinaleBeat = 'locked' | 'gather' | 'loop' | 'bypass' | 'departure' | 'epilogue' | 'home';

export interface LastShiftOptions {
  poster?: string;
  /** Mission knowledge decides which exit routes are actually playable. */
  missions?: MissionChain;
  /** Lets main.ts push the beat into the world: crew walk, red alert, poster flicker. */
  onBeat?: (beat: FinaleBeat) => void;
  /** Fired once the visitor picks a route, before the epilogue. */
  onDeparture?: (route: DepartureRoute) => void;
  unlock: () => void;
  close: () => void;
}

/**
 * "After the Last Shift" — the finale.
 *
 * Beat order: courtyard reunion → city replay loop trap (red alert climbs
 * tower → bridge → floor) → playable bypass using what the missions taught →
 * outside the world, where the crew is finally off duty.
 */
export function playLastShift(host: HTMLElement, audio: MissionAudio, options: LastShiftOptions) {
  const { poster, missions, onBeat, onDeparture, unlock, close } = options;
  host.hidden = false;
  const scene = document.createElement('dialog');
  scene.className = 'last-shift';
  scene.setAttribute('aria-labelledby', 'shift-title');
  scene.innerHTML = `<div class="shift-set"><div class="shift-door"></div><div class="shift-cast"></div></div>
    <div class="shift-copy"><small></small><h2 id="shift-title"></h2><p aria-live="polite"></p><div class="shift-actions"></div><small class="shift-note"></small></div>
    <button class="shift-exit" aria-label="Return to city">×</button>`;
  host.replaceChildren(scene);
  if (document.querySelector('#motion')?.getAttribute('aria-pressed') === 'true')
    scene.classList.add('still');
  const get = <T extends HTMLElement>(sel: string) => scene.querySelector<T>(sel)!;
  const actions = get('.shift-actions');
  const cast = get('.shift-cast');
  const line = get('p');
  const note = get('.shift-note');
  const leave = () => {
    scene.close();
    audio.playScore(null);
    close();
  };
  get('button.shift-exit').onclick = leave;
  scene.oncancel = (e) => {
    e.preventDefault();
    leave();
  };
  const describe = (state: FinaleBeat, label: string, title: string, body: string, footnote = '') => {
    scene.dataset.beat = state;
    get('small').textContent = label;
    get('h2').textContent = title;
    line.textContent = body;
    note.textContent = footnote;
    actions.replaceChildren();
    onBeat?.(state);
  };
  const button = (text: string, action: () => void, disabledReason?: string) => {
    const b = document.createElement('button');
    b.textContent = text;
    if (disabledReason) {
      b.disabled = true;
      b.title = disabledReason;
      b.setAttribute('aria-description', disabledReason);
      b.textContent = `${text} · ${disabledReason}`;
    }
    b.onclick = action;
    actions.append(b);
    if (actions.firstChild === b && scene.open && !b.disabled) b.focus();
    return b;
  };
  for (const [name, id] of crew) {
    const actor = document.createElement('div');
    actor.className = `shift-actor ${id}`;
    actor.innerHTML = '<i aria-hidden="true"></i><span></span>';
    actor.querySelector('span')!.textContent = name;
    cast.append(actor);
  }

  const offDuty = () => {
    unlock();
    audio.playScore('after-hours');
    missions?.advanceFinale('epilogue');
    describe(
      'home',
      'AFTER HOURS  /  EAST TERRACE',
      'The evening is theirs.',
      'Pick someone on the terrace to see where they went after the last shift. M4ST takes the headset off and sits on the bench: “Aaj ka kaam ho gaya. Thodi der yahin rukoge?”',
      'Walk the terrace with them — WASD still works once you close this card.',
    );
    cast.hidden = false;
    Array.from(cast.children).forEach((actor, i) => {
      const [name, , place, story] = crew[i];
      const visit = document.createElement('button');
      visit.setAttribute('aria-label', `${name} · ${place}`);
      visit.append(...Array.from(actor.childNodes));
      actor.append(visit);
      visit.onclick = () => {
        cast.querySelector('.selected')?.classList.remove('selected');
        actor.classList.add('selected');
        line.textContent = story;
        scene.querySelector('.shift-print')?.remove();
        if (poster && (i === 1 || i === 0)) {
          const print = document.createElement('img');
          print.className = 'shift-print';
          print.alt =
            i === 1 ? 'Your KairoCut frame on the rooftop screen' : 'Your frame pinned to the bench';
          print.src = poster;
          get('.shift-set').append(print);
        }
      };
    });
    const credits = document.createElement('div');
    credits.className = 'shift-credits';
    credits.innerHTML =
      '<b>CREDITS</b><span>M4ST · Chief Orchestrator</span><span>OpenClaw · memory archive</span>' +
      '<span>Codex · dispatch &amp; routing</span><span>Claude Code · KairoCut film</span>' +
      '<span>Jarvis · Oracle night shift</span><span>Visitor #402 · you</span>';
    actions.append(credits);
    button('Walk the terrace with them →', leave);
  };

  const epilogue = (route: DepartureRoute) => {
    audio.playScore(null);
    onDeparture?.(route);
    missions?.chooseDeparture(route);
    describe(
      'epilogue',
      'OUTSIDE THE CITY  /  SIRENS OFF',
      route === 'hold' ? 'The screening held.' : 'The archive went first.',
      route === 'hold'
        ? 'Claude keeps your frame burning on the plaza projector and the crew walks out under it. The last projection is still on the wall when the power cut lands.'
        : 'OpenClaw carries the receipts through the gate first, then the crew follows. Your poster flickers once — last projection before the city goes quiet.',
      'Outside: air, a kettle, a light city hum. No dispatch queue.',
    );
    audio.playCue('bypass');
    button('Follow them home →', offDuty);
  };

  const cross = (route: DepartureRoute) => {
    describe(
      'departure',
      'SKY GATE  /  EXIT OPEN',
      'Last one across.',
      route === 'hold'
        ? 'Claude holds the frame on the projector so the gate stays open a beat longer. You turn once and the crew is behind you, off their stations, walking the same direction.'
        : 'Codex calls the lift. OpenClaw takes the crew archive through, and M4ST holds the light until Jarvis clears the threshold.',
    );
    button(route === 'hold' ? 'Hold the frame open' : 'Send the archive lift', () => epilogue(route));
  };

  const bypass = () => {
    missions?.advanceFinale('bypass');
    const holdReady = missions ? missions.routeReady('hold') : true;
    const archiveReady = missions ? missions.routeReady('archive') : true;
    const missing = (route: DepartureRoute) =>
      missions
        ? missions
            .routeMissing(route)
            .map((id) => id.toUpperCase())
            .join(' + ')
        : '';
    describe(
      'bypass',
      'RED ALERT  /  MANUAL RELAY',
      'Two ways out. Both of them yours.',
      'OpenClaw holds the original dispatch receipt. Codex opens an alternate lane. Claude can hold your frame on the projector, and Jarvis can approve a manual departure. M4ST brings you two controls — pick how the crew leaves.',
      'Both routes only work because you ran the dispatch missions yourself.',
    );
    button('Hold the screening', () => cross('hold'), holdReady ? undefined : `needs ${missing('hold')}`);
    button(
      'Send the archive first',
      () => cross('archive'),
      archiveReady ? undefined : `needs ${missing('archive')}`,
    );
  };

  const loop = () => {
    missions?.advanceFinale('loop');
    describe(
      'loop',
      'CITYWIDE  /  RED ALERT',
      'The city is replaying the first shift.',
      'Your poster shows for one second, then the old frame comes back. The door bell rings twice. M4ST starts the same greeting and stops halfway. Tower, bridge and floor signals go red in order — if the replay finishes, everyone resets to their first shift, and the record of everything you did goes with it.',
      'Repair the bypass before the replay closes: that is the only exit left.',
    );
    audio.playScore('red-alert');
    audio.playCue('alarm');
    button('Break the replay →', bypass);
  };

  const gather = () => {
    describe(
      'gather',
      'M4ST SKY-CITY  /  FINAL SHIFT',
      'Everyone, courtyard.',
      'The last receipt prints and Jarvis calls it in on the radio: “Dispatch complete. Everyone, courtyard.” OpenClaw comes out of the archive with the capsule, Codex steps off the switchboard, Claude closes the projector and carries the reel. Each room’s theme folds into one track as they walk.',
      'Watch the doors — you can see exactly where each of them came from.',
    );
    audio.playScore('reunion');
    button('Signal the crew', loop);
  };

  const ready = missions ? missions.canStartFinale() : true;
  if (!ready) {
    describe(
      'locked',
      'M4ST SKY-CITY  /  FINAL SHIFT',
      'The crew is not ready yet.',
      'Four dispatch missions have to close before the crew can all stand in one courtyard: the workshop, the missing context, the last lane, and tonight’s screening.',
      missions ? missions.getObjectiveText() : '',
    );
    button('Back to free roam', leave);
  } else {
    const phase = missions?.beginFinale() ?? 'reunion';
    if (phase === 'bypass') bypass();
    else if (phase === 'departure' || phase === 'epilogue') offDuty();
    else {
      gather();
      audio.playScore('reunion');
    }
  }
  scene.showModal();
  actions.querySelector<HTMLElement>('button:not([disabled])')?.focus();
}
