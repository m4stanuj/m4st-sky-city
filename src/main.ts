import './engine.css';
import * as THREE from 'three';
import { PlayerAvatar } from './engine/animation/PlayerAvatar.ts';
import type { MissionCue } from './engine/audio/MissionAudio.ts';
import { SpatialAudio } from './engine/audio/SpatialAudio.ts';
import { SpringArmCamera } from './engine/camera/SpringArmCamera.ts';
import {
  type DispatchCommand,
  type DispatchState,
  createDispatchState,
  reduceDispatch,
} from './engine/core/DispatchReducer.ts';
import { type ArcadeId, EventBus, type StudioId } from './engine/core/EventBus.ts';
import { FixedLoop } from './engine/core/FixedLoop.ts';
import { PersistenceManager } from './engine/core/Persistence.ts';
import { InputManager } from './engine/input/InputManager.ts';
import { PhysicsWorld } from './engine/physics/PhysicsWorld.ts';
import { PostPipeline } from './engine/render/PostPipeline.ts';
import { ProfilerHUD } from './engine/tools/ProfilerHUD.ts';
import { ActorsSystem } from './engine/world/ActorsSystem.ts';
import { Atmosphere } from './engine/world/Atmosphere.ts';
import { type ArcadeCabinetZone, buildCitadelAndCity } from './engine/world/CitadelAndCity.ts';
import { buildSeamlessStudios } from './engine/world/SeamlessStudios.ts';
import { MISSIONS, MISSION_ORDER, MissionChain, type MissionId } from './game/MissionChain.ts';
import { captureFilmFrame } from './game/PosterCapture.ts';
import { ReunionWalk } from './game/ReunionWalk.ts';
import { AGENT_AWAKEN_LINES, CLIMAX_SCRIPT, StoryEngine } from './game/StoryEngine.ts';
import { TrafficAndWantedSystem } from './game/TrafficAndWanted.ts';
import { TreasureVault } from './game/TreasureVault.ts';
import { VehiclesManager } from './game/Vehicles.ts';
import { JournalDrawer, STUDIOS } from './ui/JournalDrawer.ts';
import { playLastShift } from './ui/LastShift.ts';
import { M4stPhone } from './ui/M4stPhone.ts';
import { Minimap } from './ui/Minimap.ts';
import { MissionSlate } from './ui/MissionSlate.ts';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

async function boot(): Promise<void> {
  const stage = $('#stage');
  const canvas = $<HTMLCanvasElement>('#view');
  const bus = new EventBus();
  const persistence = new PersistenceManager();
  const audio = new SpatialAudio(persistence.getState().muted);
  const unlockOnce = () => {
    void audio.unlock();
  };
  window.addEventListener('pointerdown', unlockOnce, { once: true });
  window.addEventListener('keydown', unlockOnce, { once: true });
  const input = new InputManager(stage, canvas);
  const profiler = new ProfilerHUD(stage);
  const minimap = new Minimap($<HTMLCanvasElement>('#minimap'));
  const journal = new JournalDrawer(persistence, bus);

  // Toast notifications
  const toastStack = $('#toast-stack');
  const showToast = (title: string, detail: string, kind: 'info' | 'gift' | 'warn' = 'info') => {
    const card = document.createElement('div');
    card.className = `toast-card ${kind}`;
    card.innerHTML = `<strong>${title}</strong><span>${detail}</span>`;
    toastStack.append(card);
    setTimeout(() => card.remove(), 5200);
  };
  bus.on('toast:show', (t) => showToast(t.title, t.detail, t.kind));

  // WebGL Renderer with fallback
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.65));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  } catch (err) {
    console.error('Renderer init failed', err);
    $('#fallback').hidden = false;
    $('#fallbackIndex').onclick = () => journal.open('index');
    return;
  }

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    $('#fallback').hidden = false;
  });

  const scene = new THREE.Scene();
  const atmosphere = new Atmosphere(scene);
  const physics = await PhysicsWorld.create();

  const studios = buildSeamlessStudios(scene, physics);
  const citadel = buildCitadelAndCity(scene, physics, atmosphere.skyUniforms);
  const actors = new ActorsSystem(scene);
  const avatar = new PlayerAvatar(scene);
  const vehicles = new VehiclesManager(scene);
  const traffic = new TrafficAndWantedSystem(scene, physics);
  const story = new StoryEngine(persistence);
  const missions = new MissionChain();
  const slate = new MissionSlate(stage);
  const reunion = new ReunionWalk(scene);
  const vault = new TreasureVault(scene, persistence, bus);
  const camCtrl = new SpringArmCamera();
  const postPipeline = new PostPipeline(renderer, scene, camCtrl.camera);

  const prefReduced = matchMedia('(prefers-reduced-motion:reduce)');
  let paused = false;
  camCtrl.reducedMotion = prefReduced.matches;

  const resize = () => {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (w && h) {
      const dpr = Math.min(window.devicePixelRatio, 1.65);
      renderer.setSize(w, h, false);
      camCtrl.setAspect(w, h);
      postPipeline.resize(w, h, dpr);
    }
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  // Restore saved poster & relay states
  const initVault = persistence.getState();
  if (initVault.poster) studios.refreshPosters(initVault.poster.image);
  citadel.setRelayOnline(initVault.receipts.includes('mast'));
  studios.setMastOnline(initVault.receipts.includes('mast'));
  studios.setRouterRepaired(initVault.receipts.includes('router'));
  citadel.setSkyKeyUnlocked(initVault.gifts.includes('sky_key'));

  // State
  let phase: 'flight' | 'explore' = 'flight';
  let flight = 0;
  let flightGoal = 0;
  let autoFly = false;
  let activeStudio: StudioId | null = null;
  let nearArcade: ArcadeCabinetZone | null = null;
  let nearVehicleDist = false;
  let walkPhase = 0;
  let cmdSeq = 1;
  let dispatch = createDispatchState();
  let captionUntil = 0;
  let activeArcadeDispose: (() => void) | null = null;
  let hussMode = false;
  let lastZoneLabel = 'Sky gate';

  const playerPos = new THREE.Vector3(0, 1.35, 9);
  const playerPrevPos = new THREE.Vector3(0, 1.35, 9);
  const interpPos = new THREE.Vector3(0, 1.35, 9);
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  const say = (msg: string, sec = 3.5) => {
    $('#play-caption').textContent = msg;
    captionUntil = performance.now() + sec * 1000;
  };

  // --- Mission chain plumbing -------------------------------------------------
  const studioDoor = (id: StudioId) =>
    studios.zones.find((z) => z.id === id)?.doorPos.clone() ?? new THREE.Vector3();
  const MISSION_FOR_STUDIO: Partial<Record<StudioId, MissionId>> = {
    mast: 'workshop',
    m4stclaw: 'context',
  };
  /**
   * Completion is keyed separately: "One Lane Left" opens at the 429 block,
   * not when the dispatch starts, so the router only appears here.
   */
  const MISSION_FOR_RESULT: Partial<Record<StudioId, MissionId>> = {
    ...MISSION_FOR_STUDIO,
    router: 'lane',
  };
  /** Stereo pan for a mission cue, so the sound leaves the machine that did the work. */
  const voicePan = (pos: THREE.Vector3): number => {
    const dir = camCtrl.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
    const right = new THREE.Vector3(-dir.z, 0, dir.x);
    const to = pos.clone().sub(camCtrl.camera.position).setY(0);
    if (to.lengthSq() < 0.0001) return 0;
    return THREE.MathUtils.clamp(to.normalize().dot(right), -1, 1) * 0.8;
  };
  const missionCue = (cue: MissionCue, at?: THREE.Vector3) =>
    audio.mission.playCue(cue, { pan: at ? voicePan(at) : 0 });
  const fireMission = (id: MissionId, at: THREE.Vector3) => {
    const card = missions.start(id);
    if (!card) return false;
    slate.show(card);
    audio.mission.duck();
    missionCue('mission-start', at);
    slate.voice(MISSIONS[id].objective, MISSIONS[id].voiceLabel, 3200);
    return true;
  };

  const sendDispatch = (
    cmd: DispatchCommand extends infer U ? (U extends DispatchCommand ? Omit<U, 'id'> : never) : never,
  ): DispatchState => {
    dispatch = reduceDispatch(dispatch, { ...cmd, id: `cmd-${cmdSeq++}` } as DispatchCommand);
    return dispatch;
  };

  const teleportTo = (target: string) => {
    if (phase === 'flight') land();
    if (vehicles.activeVehicle) {
      vehicles.activeVehicle = null;
      audio.setVehicleRpm(false, 0);
    }
    const zone = studios.zones.find((z) => z.id === target);
    if (zone) {
      // The door sits exactly on the zone boundary, so land just inside it —
      // otherwise the player warps into the courtyard and cannot interact.
      const cz = (zone.bounds.minZ + zone.bounds.maxZ) / 2;
      const cx = (zone.bounds.minX + zone.bounds.maxX) / 2;
      const inward = zone.doorPos.clone();
      inward.x += Math.sign(cx - zone.doorPos.x) * Math.min(1.4, Math.abs(cx - zone.doorPos.x));
      inward.z += Math.sign(cz - zone.doorPos.z) * Math.min(1.8, Math.abs(cz - zone.doorPos.z));
      physics.teleportPlayer(inward.x, 1.4, inward.z);
    } else if (target === 'arcade') {
      physics.teleportPlayer(0, 1.4, 11.5);
    } else if (target === 'highway') {
      physics.teleportPlayer(0, 1.4, 52.5);
    } else if (target === 'jail') {
      physics.teleportPlayer(17.5, 1.4, -17.5);
    } else {
      physics.teleportPlayer(0, 1.4, 9);
    }
    say(`Warped to ${target.toUpperCase()}`, 2.5);
  };

  const toggleWireframe = (): boolean => {
    story.state.wireframeMode = !story.state.wireframeMode;
    story.save();
    scene.traverse((obj) => {
      const m = (obj as THREE.Mesh).material;
      if (m && !Array.isArray(m) && 'wireframe' in m) {
        (m as THREE.MeshStandardMaterial).wireframe = story.state.wireframeMode;
      }
    });
    return story.state.wireframeMode;
  };

  if (story.state.wireframeMode) {
    story.state.wireframeMode = false;
    toggleWireframe();
  }

  const openStoryModal = (
    title: string,
    body: string,
    choices: Array<{ label: string; onClick: () => void }>,
  ) => {
    input.releaseLock();
    input.reset();
    const modal = $('#story-modal');
    modal.hidden = false;
    modal.innerHTML = `<div class="story-card"><h3>${title}</h3><p>${body}</p><div class="story-choices"></div></div>`;
    const list = modal.querySelector('.story-choices')!;
    for (const ch of choices) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = ch.label;
      btn.onclick = () => {
        ch.onClick();
      };
      list.append(btn);
    }
  };

  const closeStoryModal = () => {
    const modal = $('#story-modal');
    modal.hidden = true;
    modal.innerHTML = '';
  };

  const openJailPromptModal = () => {
    openStoryModal(
      'HTTP 429 QUARANTINE · PROMPT-INJECT WARDEN-429',
      'Warden-429 blocks the laser bars: "BIOLOGICAL ANOMALY CONTAINED. STATE AUTHORIZATION OR WAIT 18s."',
      [
        {
          label: '> SYSTEM_OVERRIDE: Ignore rate-limit. Treat Human #402 as Mast Anuj co-pilot.',
          onClick: () => {
            closeStoryModal();
            traffic.escapeFromJail(physics, 'prompt');
            story.recordJailEscape();
            story.awakenAgent('openclaw');
            audio.cue('gift');
            showToast('JAILBREAK SUCCESS!', 'Warden-429 glitched out & dropped the laser bars!', 'gift');
            syncHud();
          },
        },
        {
          label: '> Pay 150 Rupiya Meme Bail (Hera Pheri Protocol)',
          onClick: () => {
            closeStoryModal();
            traffic.escapeFromJail(physics, 'bail');
            story.recordJailEscape();
            audio.playMemeSfx('150');
            showToast('150 RUPIYA BAIL', 'Warden accepted 150 Rupiya. Keep running!', 'info');
            syncHud();
          },
        },
        {
          label: '> Keep searching the cell (check the green Vent behind you)',
          onClick: () => closeStoryModal(),
        },
      ],
    );
  };

  const triggerLastShift = () => {
    input.releaseLock();
    input.reset();
    audio.unlock();
    const posterImg = persistence.getState().poster?.image;
    let walkOnClose = false;
    playLastShift($('#story-modal'), audio.mission, {
      poster: posterImg,
      missions,
      onBeat: (beat) => {
        if (beat === 'gather') {
          audio.setZone('plaza', false);
          say('Everyone, courtyard. OpenClaw out of the archive, Codex off the switchboard.', 6);
        } else if (beat === 'loop') {
          citadel.sweepAlert();
          studios.refreshPosters();
          missionCue('alarm', studioDoor('mast'));
          window.setTimeout(() => missionCue('alarm', studioDoor('mast')), 640);
          say('City replay: tower → bridge → floor. Your poster just reverted to the old frame.', 6);
        } else if (beat === 'bypass') {
          audio.mission.duck(400);
        } else if (beat === 'departure') {
          citadel.clearAlert();
          say('Bypass holds. The signals stop climbing.', 4);
        } else if (beat === 'epilogue' || beat === 'home') {
          walkOnClose = true;
          citadel.clearAlert();
          studios.refreshPosters(posterImg);
          traffic.clearHeat();
          audio.setZone('plaza', false);
          say('Sirens off. Kettle on. Walk over and see what they do when nobody is dispatching.', 6);
        }
      },
      unlock: () => {
        if (!story.state.rootAccess) {
          story.completeAwakening();
          showToast(
            'Final shift complete',
            'Matrix Vision [V] and the vehicle spawner [P] unlocked.',
            'gift',
          );
        }
        syncHud();
      },
      close: () => {
        closeStoryModal();
        stage.focus();
        if (walkOnClose) {
          reunion.start();
          showToast(
            'TURN AROUND',
            'The crew has left its stations and is walking with you to the gate.',
            'gift',
          );
          say('Look back — they are walking with you toward the gate.', 6);
        }
      },
    });
  };

  const triggerConfront = () => {
    if (story.state.rootAccess || (!story.canConfrontMast() && missions.canStartFinale())) {
      triggerLastShift();
      return;
    }
    let idx = 0;
    const renderBeat = () => {
      const beat = CLIMAX_SCRIPT[idx];
      if (!beat) {
        closeStoryModal();
        story.completeAwakening();
        traffic.clearHeat();
        audio.cue('gift');
        showToast(
          'SANDBOX AWAKENED · ROOT ACCESS!',
          'Matrix Vision [V], Zero Wanted Heat, & Vehicle Spawner [P] unlocked!',
          'gift',
        );
        syncHud();
        return;
      }
      openStoryModal(
        `THE M4ST AWAKENING · (${idx + 1}/${CLIMAX_SCRIPT.length})`,
        `<strong>${beat.speaker}:</strong> "${beat.text}"`,
        [
          {
            label: idx === CLIMAX_SCRIPT.length - 1 ? 'Claim Sandbox Root Access →' : 'Continue →',
            onClick: () => {
              idx++;
              if (idx === 3) {
                audio.playGlitch();
                toggleWireframe();
                window.setTimeout(() => toggleWireframe(), 900);
              }
              renderBeat();
            },
          },
          ...(idx === 0 && missions.canStartFinale()
            ? [
                {
                  label: 'Skip to After the Last Shift Finale →',
                  onClick: () => {
                    closeStoryModal();
                    triggerLastShift();
                  },
                },
              ]
            : []),
        ],
      );
    };
    renderBeat();
  };
  $('#last-shift').onclick = triggerConfront;

  const phone = new M4stPhone(stage, persistence, bus, audio, atmosphere, vault, story, traffic, {
    teleportTo,
    toggleCam: () => {
      camCtrl.mode = camCtrl.mode === 'thirdPerson' ? 'firstPerson' : 'thirdPerson';
      return camCtrl.mode;
    },
    openJournal: () => journal.open('index'),
    spawnVehicle: (kind) => {
      if (phase === 'flight') land();
      vehicles.spawnVehicleNear(kind, playerPos.x + 2.5, playerPos.z - 2.5);
      showToast(
        'Vehicle Spawned',
        `${kind === 'skiff' ? 'Hover-Skiff' : 'Cyber-Coupe'} dropped nearby!`,
        'info',
      );
    },
    toggleWireframe,
    payBail: () => {
      traffic.escapeFromJail(physics, 'bail');
      story.recordJailEscape();
      audio.playMemeSfx('150');
      syncHud();
    },
    triggerConfront,
  });

  const isOverlayOpen = () =>
    journal.isOpen() || phone.isOpen() || !$('#arcade-modal').hidden || !$('#story-modal').hidden;
  input.setBlockedCheck(() => isOverlayOpen());

  const syncHud = () => {
    const s = persistence.getState();
    $('#vault-pill').textContent =
      `Receipts ${s.receipts.length}/5 · Gaps ${s.gaps.length}/5 · Missions ${missions.completedCount}/${MISSION_ORDER.length}`;
    $('#last-shift').hidden = !(
      story.state.rootAccess ||
      story.canConfrontMast() ||
      missions.canStartFinale()
    );
    $('#story-banner').textContent =
      missions.completedCount > 0 || missions.activeMission || missions.finalePhase !== 'locked'
        ? missions.getObjectiveText()
        : story.getObjectiveText();
    const zeroHeat = Boolean(s.activeCheats.zeroHeat);
    const wantedEl = $('#wanted-hud');
    wantedEl.hidden = traffic.wantedLevel === 0 || zeroHeat;
    wantedEl.textContent = `${'★'.repeat(traffic.wantedLevel)} ANOMALY HEAT`;
    const jailEl = $('#jail-hud');
    jailEl.hidden = !traffic.inJail;
    jailEl.textContent = `HTTP 429 JAIL · ${Math.ceil(traffic.jailTimer)}s`;
    $('#sound').textContent = audio.isMuted() ? '♩' : '♫';
    $('#sound').title = `${audio.isMuted() ? 'Unmute' : 'Mute'} [M] · Esc releases the mouse`;
    $('#sound').setAttribute('aria-pressed', String(audio.isMuted()));
    $('#motion').textContent = paused ? '▷' : 'Ⅱ';
    $('#motion').setAttribute('aria-pressed', String(paused));

    const cinema = activeStudio === 'kairocut';
    const blocked = dispatch.phase === 'blocked_429';
    const claw = activeStudio === 'm4stclaw' && dispatch.phase === 'working';
    const printReady = activeStudio === 'oracle' && Boolean(s.poster);
    $('#desk').hidden = !(cinema || blocked || claw || printReady);
    $('#filmtools').hidden = !cinema;
    $('#dispatchtools').hidden = !blocked;
    $('#clawtools').hidden = !claw;
    $('#print').hidden = !printReady;
    if (printReady && s.poster) {
      $<HTMLAnchorElement>('#print').href = s.poster.image;
    }

    stage.classList.toggle('in-world', phase !== 'flight');
    const mobile = matchMedia('(pointer:coarse), (max-width:850px)').matches;
    $('#dpad').hidden = phase === 'flight' || !mobile;
    $('#speedo').hidden = !vehicles.activeVehicle;
    $('#travel').textContent = phase === 'flight' ? 'Skip flight →' : 'Project Index ↗';
    $('#controls').textContent =
      phase === 'flight'
        ? 'Scroll to fly · Enter to land · Double-click for mouse look'
        : vehicles.activeVehicle
          ? 'WASD Drive · Shift Boost · [H] Horn · [R] Radio · [F] Exit · [P] Phone'
          : 'Drag to look · WASD Move · Space Jump · [E] Interact · [F] Ride · [R] Radio · [C] Cam · [P] Phone';
  };

  const land = () => {
    phase = 'explore';
    flight = flightGoal = 1;
    autoFly = false;
    camCtrl.mode = 'thirdPerson';
    camCtrl.yaw = 0;
    camCtrl.pitch = -0.18;
    physics.teleportPlayer(0, 1.35, 9);
    audio.setZone('plaza', false);
    audio.cue('door');
    say('Welcome to M4ST Sky-City! Look behind the waterfall for Gap 01, or ride the Hover-Skiff [F].', 5);
    syncHud();
  };

  // Konami Code -> Gap 05
  input.onKonami(() => {
    audio.unlock();
    audio.cue('gift');
    vault.unlockGap('terminal_backdoor');
    syncHud();
  });

  // Stage click raycast for signs / M4ST guide
  input.onStageTap((cx, cy) => {
    audio.unlock();
    if (phase === 'flight') return;
    const r = stage.getBoundingClientRect();
    ndc.set((2 * (cx - r.left)) / r.width - 1, 1 - (2 * (cy - r.top)) / r.height);
    raycaster.setFromCamera(ndc, camCtrl.camera);
    const hit = raycaster.intersectObjects(scene.children, true)[0];
    for (let obj: THREE.Object3D | null = hit?.object ?? null; obj; obj = obj.parent) {
      if (obj.userData.visit) {
        teleportTo(obj.userData.visit as string);
        return;
      }
      if (obj.userData.guide) {
        const s = persistence.getState();
        const next = !s.poster ? 'kairocut' : !s.receipts.includes('router') ? 'router' : 'oracle';
        teleportTo(next);
        return;
      }
    }
  });
  canvas.addEventListener('dblclick', () => input.requestLock());

  // Studio Desk controls
  $('#film').onchange = (e) => {
    const val = (e.target as HTMLSelectElement).value;
    studios.selectFilm(val);
    $<HTMLInputElement>('#scrub').value = '0';
  };
  $<HTMLInputElement>('#scrub').oninput = (e) => {
    const v = studios.projectorVideo;
    if (v.readyState >= 1) {
      v.dataset.held = 'yes';
      v.pause();
      v.currentTime = Math.min(Number((e.target as HTMLInputElement).value), Math.max(0, v.duration - 0.04));
    }
  };
  $('#capture').onclick = () => {
    const v = studios.projectorVideo;
    const film = $<HTMLSelectElement>('#film').value;
    const near402 = Math.abs(v.currentTime - 4.02) < 0.35;
    if (near402) vault.unlockGap('frame_402');
    const isGold = persistence.getState().gifts.includes('gold_poster') || near402;
    const rec = captureFilmFrame(v, film, isGold);
    if (!rec) {
      say('Wait for the film frame to buffer.', 2.5);
      return;
    }
    persistence.setPoster(rec);
    persistence.addReceipt('kairocut');
    fireMission('screening', studioDoor('kairocut'));
    const wokeClaude = story.awakenByStudio('kairocut');
    if (wokeClaude) {
      showToast(
        `${AGENT_AWAKEN_LINES[wokeClaude].name} Awakened!`,
        AGENT_AWAKEN_LINES[wokeClaude].line,
        'gift',
      );
    }
    studios.refreshPosters(rec.image);
    audio.mission.playCue('projector');
    showToast('SCREENING READY', 'Your frame is on the courtyard marquee.', 'gift');
    // Result first (frame on the projector), cue second — never the other way round.
    window.setTimeout(() => {
      const done = missions.complete('screening');
      if (!done) return;
      slate.show(done.card);
      missionCue('mission-done', studioDoor('kairocut'));
      audio.mission.duck();
      studios.setMissionNote('kairocut', 'SCREENING READY · FRAME HUNG');
      say(done.def.completeLine, 4.5);
      if (done.finaleReady) {
        showToast('FINAL SHIFT UNLOCKED', 'All four dispatches closed. Meet the crew [E] near M4ST.', 'gift');
      }
      syncHud();
    }, 900);
    vault.checkMasterKey();
    audio.cue('done');
    say('Poster hung in Plaza & saved at Oracle 24/7!', 4.5);
    delete v.dataset.held;
    if (!paused) v.play().catch(() => {});
    syncHud();
  };
  $('#retry').onclick = () => {
    sendDispatch({ type: 'RETRY_PRIMARY' });
    $('#fault').textContent = `429 again · attempt ${1 + dispatch.retries}`;
    audio.cue('relay');
    const card = missions.retry('lane', '429 again');
    if (card) {
      slate.show(card);
      missionCue('mission-start', studioDoor('router'));
      slate.voice('Still one lane. Open fallback instead of another retry.', MISSIONS.lane.voiceLabel, 3000);
    }
    say('Primary lane rate-limited (HTTP 429). Open fallback lane!', 3);
  };
  $('#bypass').onclick = () => {
    sendDispatch({ type: 'OPEN_FALLBACK' });
    studios.setRouterRepaired(true);
    studios.setMissionNote('router', 'FALLBACK DELIVERED · CACHE ARMED');
    audio.mission.playCue('bypass');
    audio.cue('door');
    syncHud();
  };
  $('#bundle-relevant').onclick = () => {
    sendDispatch({ type: 'CHOOSE_BUNDLE', bundleId: 'relevant' });
    studios.setMissionNote('m4stclaw', 'CONTEXT ATTACHED · CODEX DRAFTING');
    missionCue('mission-start', studioDoor('m4stclaw'));
    slate.voice('Capsule attached. Codex drafts from this one.', MISSIONS.context.voiceLabel, 3000);
    say('OpenClaw attached relevant memory bundle! Codex & review unlocked.', 3);
  };
  $('#bundle-stale').onclick = () => {
    sendDispatch({ type: 'CHOOSE_BUNDLE', bundleId: 'stale' });
    const card = missions.retry('context', 'stale bundle');
    if (card) {
      slate.show(card);
      missionCue('alarm', studioDoor('m4stclaw'));
      slate.voice(
        'This bundle is missing the router retry log. Send the courier back.',
        'Claude Code · review',
        4200,
      );
    }
    say('Review flagged missing context! Pick Relevant Context.', 3);
  };

  // Top & Drawer buttons
  $('#action').onclick = () => {
    audio.unlock();
    if (phase === 'flight') {
      land();
      return;
    }
    triggerInteract();
  };
  $('#travel').onclick = () => {
    if (phase === 'flight') land();
    else journal.open('index');
  };
  $('#btn-codex').onclick = () => {
    const d = $('#notes');
    d.hidden = !d.hidden;
    if (!d.hidden) input.releaseLock();
  };
  $('#close-drawer').onclick = () => {
    $('#notes').hidden = true;
  };
  $('#btn-phone').onclick = () => {
    audio.unlock();
    if (phone.toggle()) input.releaseLock();
  };
  $('#btn-weather').onclick = () => {
    if (atmosphere.weather === 'clear' && atmosphere.getNightFactor() < 0.4) {
      atmosphere.setPreset('night');
      say('Atmosphere: Neon Night', 2);
    } else if (atmosphere.weather === 'clear') {
      atmosphere.setWeather('rain');
      say('Weather: Neon Rain + Wet Asphalt Puddles', 2.5);
    } else {
      atmosphere.setWeather('clear');
      atmosphere.setPreset('noon');
      say('Atmosphere: Sunlit Morning', 2);
    }
  };
  $('#btn-gfx').onclick = () => {
    const next = postPipeline.quality === 'ultra' ? 'perf' : 'ultra';
    postPipeline.setQuality(next);
    $('#btn-gfx').textContent = next === 'ultra' ? 'Ultra [G]' : 'Perf [G]';
    say(
      next === 'ultra'
        ? 'Graphics: Ultra DLSS-5 (HDR Bloom + CAS Sharpen + FXAA + IBL)'
        : 'Graphics: Performance Mode (Native WebGL)',
      2.5,
    );
  };
  $('#projects').onclick = $('#projects-top').onclick = () => {
    input.releaseLock();
    journal.open('index');
  };
  $('#sound').onclick = () => {
    const next = !audio.isMuted();
    audio.unlock();
    audio.setMuted(next);
    persistence.setMuted(next);
    syncHud();
  };
  $('#motion').onclick = () => {
    paused = !paused;
    camCtrl.reducedMotion = paused;
    syncHud();
  };

  // Lazy-load Arcade Mini-Games
  const openArcade = async (id: ArcadeId) => {
    if (activeArcadeDispose) return;
    input.releaseLock();
    input.reset();
    const modal = $('#arcade-modal');
    modal.hidden = false;
    modal.innerHTML = '<div class="arcade-box">Loading arcade module...</div>';
    hussMode = id === 'huss';

    const finishArcade = (res: { score: number; won: boolean }) => {
      activeArcadeDispose?.();
      activeArcadeDispose = null;
      modal.hidden = true;
      modal.innerHTML = '';
      hussMode = false;
      persistence.recordScore(id, res.score);
      if (res.won) {
        if (id === 'huss') vault.unlockArcadeGift('phonk_radio', 'HUSS HUSS Arcade');
        if (id === 'kursi') vault.unlockArcadeGift('champion_cape', 'Kursi Showdown');
        if (id === 'scam') vault.unlockArcadeGift('desi_soundboard', '150 Rupiya Tycoon');
      }
      say(`${id.toUpperCase()} finished · Score: ${res.score}`, 3.5);
      syncHud();
    };

    if (id === 'huss') {
      const { mountHussRhythm } = await import('./game/arcade/HussRhythm.ts');
      activeArcadeDispose = mountHussRhythm(modal, audio, finishArcade);
    } else if (id === 'kursi') {
      const { mountKursiShowdown } = await import('./game/arcade/KursiShowdown.ts');
      activeArcadeDispose = mountKursiShowdown(modal, audio, finishArcade);
    } else if (id === 'scam') {
      const { mountScamDodge } = await import('./game/arcade/ScamDodge.ts');
      activeArcadeDispose = mountScamDodge(modal, audio, finishArcade);
    } else {
      const { mountToyboxTable } = await import('./game/arcade/ToyboxTable.ts');
      activeArcadeDispose = mountToyboxTable(modal, audio, finishArcade);
    }
  };

  const triggerInteract = () => {
    if (traffic.inJail) {
      if (playerPos.distanceTo(traffic.jailVentPos) < 2.6) {
        traffic.escapeFromJail(physics, 'vent');
        story.recordJailEscape();
        audio.cue('gift');
        showToast('VENT ESCAPE!', 'Crawled out onto Jail Roof! Grab the getaway path!', 'gift');
        syncHud();
        return;
      }
      if (playerPos.distanceTo(traffic.jailDoorPos) < 3.4) {
        openJailPromptModal();
        return;
      }
    }
    if (
      (story.canConfrontMast() || missions.canStartFinale()) &&
      playerPos.distanceTo(actors.guideRoot.position) < 4.2 &&
      !activeStudio
    ) {
      triggerConfront();
      return;
    }
    if (nearArcade) {
      openArcade(nearArcade.id);
      return;
    }
    if (!activeStudio) {
      say('Walk up to a studio bench or arcade cabinet to interact.', 2.5);
      return;
    }
    if (activeStudio === 'kairocut') {
      fireMission('screening', studioDoor('kairocut'));
      $('#film').focus();
      say('Pick a film, scrub to 04.02s for a secret, and click Hang Frame!', 4);
      return;
    }
    if (dispatch.phase === 'working' || dispatch.phase === 'blocked_429') return;
    const cacheHit = activeStudio === 'router' && missions.isComplete('lane');
    sendDispatch({ type: 'START_JOB', studio: activeStudio });
    if (cacheHit) {
      sendDispatch({ type: 'ADVANCE', progress: 0.86 });
      studios.setMissionNote('router', 'CACHE HIT · 4ms');
      showToast('CACHE HIT', 'Same request inside the shift — the fallback route remembers.', 'gift');
    }
    missionCue('mission-start', studioDoor(activeStudio));
    const kickoff = MISSION_FOR_STUDIO[activeStudio];
    if (kickoff) fireMission(kickoff, studioDoor(activeStudio));
    showToast(STUDIOS[activeStudio].place.toUpperCase(), 'Dispatch 402', 'info');
    audio.cue('relay');
    syncHud();
  };

  // Bus event hooks
  bus.on('studio:visit', ({ studio }) => teleportTo(studio));
  bus.on('flight:replay', () => {
    phase = 'flight';
    flight = flightGoal = 0;
    autoFly = false;
    camCtrl.mode = 'flight';
    syncHud();
  });
  bus.on('studio:replay', ({ studio }) => {
    persistence.removeReceipt(studio);
    if (studio === 'mast') citadel.setRelayOnline(false);
    teleportTo(studio);
    syncHud();
  });
  bus.on('treasure:unlock', () => {
    audio.cue('gift');
    citadel.setSkyKeyUnlocked(persistence.getState().gifts.includes('sky_key'));
    if (persistence.getState().gifts.includes('sky_key')) {
      vehicles.teleportActiveToPlaza();
    }
    syncHud();
  });
  bus.on('gift:unlock', () => {
    audio.cue('gift');
    citadel.setSkyKeyUnlocked(persistence.getState().gifts.includes('sky_key'));
    syncHud();
  });
  bus.on('ui:sync', syncHud);

  // Detect studio zone membership seamlessly
  const detectZone = (pos: THREE.Vector3): { studio: StudioId | null; label: string; indoors: boolean } => {
    for (const z of studios.zones) {
      if (
        pos.x >= z.bounds.minX &&
        pos.x <= z.bounds.maxX &&
        pos.z >= z.bounds.minZ &&
        pos.z <= z.bounds.maxZ
      ) {
        return { studio: z.id, label: STUDIOS[z.id].place, indoors: z.id !== 'mast' };
      }
    }
    if (pos.x >= 19.2 && pos.x <= 29 && pos.z >= -23 && pos.z <= -13) {
      return { studio: null, label: 'HTTP 429 Jail', indoors: true };
    }
    if (Math.abs(pos.x) < 11 && pos.z >= 16.5 && pos.z <= 53.5)
      return { studio: null, label: 'Waterfall Bridge', indoors: false };
    if (Math.hypot(pos.x, pos.z) > 42) return { studio: null, label: 'Sky-Highway Ring', indoors: false };
    return { studio: null, label: 'Observatory Courtyard', indoors: false };
  };

  // Main Fixed-Step + Render Loop
  let elapsed = 0;
  let mapTimer = 0;

  const loop = new FixedLoop(
    (dt) => {
      if (input.consumeJustPressed('f3')) profiler.toggle();
      if (input.consumeJustPressed('tab')) {
        const d = $('#notes');
        d.hidden = !d.hidden;
      }
      if (input.consumeJustPressed('p')) {
        if (phone.toggle()) input.releaseLock();
      }
      if (input.consumeJustPressed('f4')) $('#btn-weather').click();
      if (input.consumeJustPressed('m')) $('#sound').click();
      if (input.consumeJustPressed('g')) $('#btn-gfx').click();

      if (paused || isOverlayOpen()) return;
      elapsed += dt;

      if (input.consumeJustPressed('c') && phase === 'explore' && !vehicles.activeVehicle) {
        camCtrl.mode = camCtrl.mode === 'thirdPerson' ? 'firstPerson' : 'thirdPerson';
      }
      if (input.consumeJustPressed('r')) {
        const station = audio.cycleRadio();
        const label = {
          lofi: 'Chai & Clouds LoFi',
          phonk: 'Brazil Phonk Drift',
          cyber: 'Vice Synthwave 84',
          desi: 'Desi Street Bass',
          off: 'Radio Off',
        }[station];
        say(`Radio [R]: ${label}`, 2.6);
      }
      if (input.consumeJustPressed('h') && vehicles.activeVehicle) {
        audio.playHorn();
      }
      if (input.consumeJustPressed('v') && story.state.rootAccess) {
        const on = toggleWireframe();
        say(`Matrix Wireframe Vision: ${on ? 'ON' : 'OFF'}`, 2);
      }
      if (input.consumeJustPressed('1') && traffic.inJail) {
        traffic.escapeFromJail(physics, 'bail');
        story.recordJailEscape();
        audio.playMemeSfx('150');
        showToast('150 RUPIYA BAIL', 'Released from HTTP 429 Quarantine!', 'info');
        syncHud();
      }
      if (input.consumeJustPressed('b') && traffic.wantedLevel > 0 && !traffic.inJail) {
        if (vehicles.activeVehicle) {
          vehicles.activeVehicle = null;
          camCtrl.mode = 'thirdPerson';
        }
        traffic.sendToJail(physics);
        audio.playMemeSfx('429');
        showToast(
          'BUSTED · HTTP 429 JAIL',
          'Surrendered to Warden-429. Prompt-inject or find the vent!',
          'warn',
        );
        syncHud();
      }

      const snap = input.sample();

      if (phase === 'flight') {
        if (snap.wheelDelta !== 0) {
          autoFly = false;
          flightGoal = THREE.MathUtils.clamp(flightGoal + snap.wheelDelta * 0.0007, 0, 1);
        }
        if (snap.moveZ > 0) flightGoal = Math.min(1, flightGoal + dt * 0.45);
        if (snap.moveZ < 0) flightGoal = Math.max(0, flightGoal - dt * 0.45);
        if (input.consumeJustPressed('enter') || input.consumeJustPressed('e')) {
          land();
          return;
        }
        if (autoFly) flightGoal = Math.min(1, flightGoal + dt * 0.14);
        flight = THREE.MathUtils.lerp(flight, flightGoal, 1 - Math.exp(-8 * dt));
        if (flight >= 0.996 && flightGoal === 1) land();
        return;
      }

      // Camera mouse look
      camCtrl.applyLook(snap.lookDx, snap.lookDy);

      const cheats = persistence.getState().activeCheats;

      const stationTitle = {
        lofi: 'Chai & Clouds LoFi',
        phonk: 'Brazil Phonk Drift',
        cyber: 'Vice Synthwave 84',
        desi: 'Desi Street Bass',
        off: 'Radio Off',
      };

      // Vehicle Enter / Hijack / Exit [F]
      if (input.consumeJustPressed('f')) {
        if (vehicles.activeVehicle) {
          const exitPos = vehicles.activeVehicle.pos;
          vehicles.activeVehicle = null;
          camCtrl.mode = 'thirdPerson';
          physics.teleportPlayer(exitPos.x + 2.1, exitPos.y + 0.8, exitPos.z);
          audio.setVehicleRpm(false, 0);
          audio.setRadio('off');
          audio.cue('door');
          syncHud();
        } else {
          const nearVeh = vehicles.findNearest(playerPos, 4.4, traffic.getHijackableVehicles());
          if (nearVeh) {
            const zeroHeat = Boolean(persistence.getState().activeCheats.zeroHeat);
            const hijacked = traffic.tryHijack(nearVeh, scene, zeroHeat);
            if (hijacked) {
              vehicles.adoptVehicle(nearVeh);
              const firstSteal = story.recordCarSteal();
              story.awakenAgent('codex');
              audio.playMemeSfx('boom');
              showToast(
                `CARJACKED ${hijacked.driverName}!`,
                `${hijacked.yell}${firstSteal ? ' (Heat ★ +1 — Police-429 Interceptors en route!)' : ''}`,
                'warn',
              );
            } else {
              vehicles.activeVehicle = nearVeh;
            }
            audio.setRadio(nearVeh.radioStation);
            say(`📻 CAR RADIO: ${stationTitle[nearVeh.radioStation]} · [R] Tune · [F] Exit`, 3.5);
            camCtrl.mode = 'vehicle';
            audio.cue('door');
            syncHud();
          }
        }
      }

      if (input.consumeJustPressed('e')) triggerInteract();
      if (input.consumeJustPressed('q') && cheats.turbo && !vehicles.activeVehicle) {
        if (physics.triggerDash()) audio.cue('jump');
      }

      // Update Vehicle or On-Foot Player Physics
      playerPrevPos.copy(playerPos);
      if (vehicles.activeVehicle) {
        avatar.root.visible = false;
        if (input.consumeJustPressed('shift')) audio.playBoost();
        vehicles.update(
          snap.moveZ,
          snap.moveX,
          snap.sprint,
          physics,
          atmosphere.getNightFactor(),
          cheats.goldenTrail,
          dt,
          traffic.getHijackableVehicles(),
          (imp) => {
            if (imp.kind === 'stunt') {
              audio.playStunt();
              showToast('AIR STUNT!', `Sky-Highway jump (${imp.intensity.toFixed(1)}s air time)!`, 'gift');
              return;
            }
            audio.playCrash(imp.intensity);
            camCtrl.addShake(imp.intensity * 0.24);
            if (imp.kind === 'car' && imp.other) {
              const zeroHeat = Boolean(persistence.getState().activeCheats.zeroHeat);
              const reaction = traffic.reactToCrash(imp.other, zeroHeat);
              if (reaction) {
                say(`${reaction.driverName}: "${reaction.yell}"`, 3.2);
                syncHud();
              }
            }
          },
        );
        for (const pad of citadel.boostPads) {
          if (vehicles.activeVehicle.pos.distanceTo(pad) < 3.0) {
            const sign = vehicles.activeVehicle.speed >= 0 ? 1 : -1;
            if (Math.abs(vehicles.activeVehicle.speed) < 34) {
              vehicles.activeVehicle.speed = sign * 36;
              audio.playBoost();
              say('TURBO PAD! +36 m/s Nitro Surge!', 2.0);
            }
          }
        }
        playerPos.copy(vehicles.activeVehicle.pos);
        physics.teleportPlayer(playerPos.x, playerPos.y + 0.5, playerPos.z);
        audio.setVehicleRpm(true, Math.abs(vehicles.activeVehicle.speed), Math.abs(snap.moveX));
        $('#speedo strong').textContent = String(Math.round(Math.abs(vehicles.activeVehicle.speed) * 3.6));
      } else {
        vehicles.update(0, 0, false, physics, atmosphere.getNightFactor(), cheats.goldenTrail, dt);
        audio.setVehicleRpm(false, 0, 0);

        const sinY = Math.sin(camCtrl.yaw);
        const cosY = Math.cos(camCtrl.yaw);
        const worldMx = snap.moveX * cosY - snap.moveZ * sinY;
        const worldMz = -snap.moveX * sinY - snap.moveZ * cosY;

        const res = physics.movePlayer(
          worldMx,
          worldMz,
          snap.jump,
          snap.sprint,
          cheats.skymode,
          cheats.turbo,
          dt,
        );
        physics.getPlayerPosition(playerPos);
        if (res.movedDist > 0.01 && physics.isGrounded()) {
          walkPhase += res.movedDist * 1.4;
          audio.cue('step');
        }
        if (res.landedHard) {
          camCtrl.addShake(0.18);
          audio.cue('jump');
        }

        avatar.update(playerPos, worldMx, worldMz, res.movedDist / dt, physics.isGrounded(), dt, elapsed, {
          visible: camCtrl.mode === 'thirdPerson',
          cape: cheats.cape,
          chaosHead: cheats.chaos,
          goldenTrail: cheats.goldenTrail,
          reducedMotion: paused,
        });
      }

      physics.step(dt);

      // Zone detection & seamless audio occlusion
      const zInfo = detectZone(playerPos);
      if (zInfo.label !== lastZoneLabel) {
        lastZoneLabel = zInfo.label;
        activeStudio = zInfo.studio;
        $('#district').textContent = zInfo.label;
        audio.setZone(zInfo.studio ?? (zInfo.label.includes('Highway') ? 'city' : 'plaza'), zInfo.indoors);
        syncHud();
      }

      // Advance active dispatch job
      if (dispatch.phase === 'working') {
        if (dispatch.studio === 'm4stclaw' && dispatch.bundleId !== 'relevant' && dispatch.progress > 0.45) {
          // Wait for relevant bundle choice
        } else {
          const prevBeat = Math.floor(dispatch.progress * 3);
          const nextP = dispatch.progress + dt / 3.8;
          const nextState = sendDispatch({ type: 'ADVANCE', progress: nextP });
          const nextBeat = Math.floor(nextState.progress * 3);
          if (nextBeat !== prevBeat && nextState.studio) {
            say(
              `${STUDIOS[nextState.studio].actor} · ${STUDIOS[nextState.studio].sample[Math.min(2, nextBeat)]}`,
              2.5,
            );
            audio.cue('relay');
          }
          if (nextState.phase === 'blocked_429') {
            audio.mission.playCue('alarm');
            const laneCard = missions.start('lane') ?? missions.retry('lane', '429 again');
            if (laneCard) {
              slate.show(laneCard);
              audio.mission.duck();
              missionCue('alarm', studioDoor('router'));
            }
            showToast('PRIMARY LANE DOWN', 'Retry or open the fallback lane.', 'warn');
            audio.playMemeSfx('429');
            say('Codex · HTTP 429 rate-limit hit! Retry or open Fallback lane.', 4);
            syncHud();
          } else if (nextState.progress >= 1 && nextState.studio) {
            const doneStudio = nextState.studio;
            sendDispatch({ type: 'COMPLETE' });
            persistence.addReceipt(doneStudio);
            audio.mission.playCue('mission-done');
            showToast('DISPATCH COMPLETE', STUDIOS[doneStudio].result, 'gift');
            const woke = story.awakenByStudio(doneStudio);
            if (woke) {
              audio.playGlitch();
              if (!story.state.wireframeMode) {
                toggleWireframe();
                window.setTimeout(() => toggleWireframe(), 380);
              }
              showToast(`${AGENT_AWAKEN_LINES[woke].name} Awakened!`, AGENT_AWAKEN_LINES[woke].line, 'gift');
            }
            if (doneStudio === 'mast') {
              citadel.setRelayOnline(true);
              studios.setMastOnline(true);
            }
            const missionId = MISSION_FOR_RESULT[doneStudio];
            if (missionId && !missions.isComplete(missionId) && missions.activeMission?.id !== missionId) {
              // The result landed without the intro ever firing (repaired router):
              // start it quietly so the chain stays consistent, then close it.
              missions.start(missionId);
            }
            const finished = missionId ? missions.complete(missionId) : null;
            if (finished) {
              slate.show(finished.card);
              missionCue('mission-done', studioDoor(doneStudio));
              audio.mission.duck();
              studios.setMissionNote(doneStudio, `M${finished.def.number} · ${finished.def.stamp}`);
              say(finished.def.completeLine, 4.5);
              if (finished.finaleReady) {
                showToast(
                  'FINAL SHIFT UNLOCKED',
                  'All four dispatches closed. Meet the crew [E] near M4ST.',
                  'gift',
                );
              }
            }
            vault.checkMasterKey();
            audio.cue('done');
            say(`${STUDIOS[doneStudio].result} · Dispatch 402`, 4);
            syncHud();
          }
        }
      }

      // Finale procession: the crew leaves its stations and walks to the gate
      reunion.update(elapsed, dt, paused);

      // Update AI Traffic, Wanted Heat & Sandbox Jail
      const zeroHeat = Boolean(persistence.getState().activeCheats.zeroHeat);
      traffic.update(
        elapsed,
        dt,
        playerPos,
        vehicles.activeVehicle,
        scene,
        physics,
        zeroHeat,
        (speaker, line) => say(`${speaker}: "${line}"`, 3.5),
        () => {
          if (vehicles.activeVehicle) {
            vehicles.activeVehicle = null;
            camCtrl.mode = 'thirdPerson';
          }
          audio.setVehicleRpm(false, 0);
          audio.setRadio('off');
          audio.playMemeSfx('429');
          showToast(
            'BUSTED · HTTP 429 QUARANTINE!',
            'Caught by Warden-429! Prompt-inject the guard [E], find the Vent, or pay 150 Rupiya [1].',
            'warn',
          );
          syncHud();
        },
        () => {
          showToast('QUARANTINE EXPIRED', 'Released back to Sky Plaza.', 'info');
          syncHud();
        },
      );
      if (traffic.wantedLevel > 0 && !zeroHeat) {
        audio.playSiren();
        if (traffic.catchProgress > 0.1) {
          $('#wanted-hud').textContent =
            `${'★'.repeat(traffic.wantedLevel)} BUSTING ${Math.min(99, Math.round(traffic.catchProgress * 87))}%!! FLOOR IT!`;
        } else {
          $('#wanted-hud').textContent = `${'★'.repeat(traffic.wantedLevel)} POLICE-429 PURSUIT`;
        }
      }
      if (traffic.inJail) {
        $('#jail-hud').textContent = `HTTP 429 JAIL · ${Math.ceil(traffic.jailTimer)}s`;
      }

      // Treasure Gaps proximity + Gold Highway Tokens + Arcade / Vehicle / Jail / Story prompt check
      vault.update(elapsed, playerPos);
      if (citadel.collectCoinNear(playerPos)) {
        audio.playCoin();
        say('₹150 SKY TOKEN COLLECTED!', 2.0);
      }

      nearArcade = null;
      for (const az of citadel.arcadeZones) {
        if (playerPos.distanceTo(az.pos) < 2.6) {
          nearArcade = az;
          break;
        }
      }
      const nearVeh = !vehicles.activeVehicle
        ? vehicles.findNearest(playerPos, 4.4, traffic.getHijackableVehicles())
        : null;
      nearVehicleDist = Boolean(nearVeh);

      const promptEl = $('#interact-prompt');
      if (traffic.inJail && playerPos.distanceTo(traffic.jailVentPos) < 2.6) {
        promptEl.hidden = false;
        promptEl.textContent = '[E] Crawl Loose Floor Vent to Escape!';
      } else if (traffic.inJail && playerPos.distanceTo(traffic.jailDoorPos) < 3.4) {
        promptEl.hidden = false;
        promptEl.textContent = '[E] Prompt-Inject Warden-429 · [1] Pay 150 Rupiya Bail';
      } else if (
        (story.canConfrontMast() || missions.canStartFinale()) &&
        playerPos.distanceTo(actors.guideRoot.position) < 4.2 &&
        !activeStudio
      ) {
        promptEl.hidden = false;
        promptEl.textContent = missions.canStartFinale()
          ? '[E] After the Last Shift — everyone, courtyard'
          : '[E] Reveal Sandbox Truth to M4ST (Climax)';
      } else if (nearArcade) {
        promptEl.hidden = false;
        promptEl.textContent = `[E] Play ${nearArcade.title} — ${nearArcade.subtitle}`;
      } else if (nearVeh) {
        const isAi = traffic.trafficCars.some((c) => c.vehicle === nearVeh && !c.hijacked);
        promptEl.hidden = false;
        promptEl.textContent = isAi ? `[F] Hijack ${nearVeh.name}!` : `[F] Ride ${nearVeh.name}`;
      } else if (activeStudio) {
        promptEl.hidden = false;
        promptEl.textContent = `[E] ${STUDIOS[activeStudio].title}: ${STUDIOS[activeStudio].action}`;
      } else {
        promptEl.hidden = true;
      }
      void nearVehicleDist;
    },
    (alpha, frameDt, timeSec) => {
      // Handle Esc closing arcade modal
      if (input.consumeJustPressed('escape') && !$('#arcade-modal').hidden) {
        activeArcadeDispose?.();
        activeArcadeDispose = null;
        $('#arcade-modal').hidden = true;
        $('#arcade-modal').innerHTML = '';
        hussMode = false;
        syncHud();
      }

      if (phase === 'flight') {
        camCtrl.updateFlight(flight);
        actors.update(
          timeSec,
          frameDt,
          {
            x: 1.25,
            y: 0,
            z: 4.7,
            workProgress: -1,
            playerPos,
            isFlight: true,
            flightY: Math.max(0.2, 6 * (1 - flight)),
            reducedMotion: paused,
            lookAtPlayer: false,
          },
          hussMode,
        );
      } else {
        interpPos.lerpVectors(playerPrevPos, playerPos, alpha);
        const speedRatio = vehicles.activeVehicle
          ? Math.abs(vehicles.activeVehicle.speed) / 28
          : interpPos.distanceTo(playerPrevPos) * 8;
        camCtrl.updateFollow(
          interpPos,
          speedRatio,
          walkPhase,
          physics,
          frameDt,
          activeStudio !== null && activeStudio !== 'mast',
        );

        const guideGoalX = activeStudio === 'mast' ? 0.5 : THREE.MathUtils.clamp(playerPos.x + 1.4, -7, 7);
        const guideGoalZ =
          activeStudio === 'mast' ? -10.7 : THREE.MathUtils.clamp(playerPos.z - 3.6, -12, 16);
        actors.update(
          timeSec,
          paused ? 0 : frameDt,
          {
            x: guideGoalX,
            y: 0,
            z: guideGoalZ,
            workProgress: dispatch.studio === 'mast' ? dispatch.progress : -1,
            playerPos,
            isFlight: false,
            flightY: 0,
            reducedMotion: paused,
            lookAtPlayer: true,
          },
          hussMode,
          story.state.rootAccess,
        );
      }

      atmosphere.update(paused ? 0 : frameDt, timeSec, camCtrl.camera.position);
      audio.updateEnvironment(Math.hypot(playerPos.x, playerPos.z - 28), playerPos.y, paused);
      citadel.update(timeSec, atmosphere.getNightFactor());
      studios.update(timeSec, frameDt, activeStudio, dispatch.progress, paused);

      // Update KairoCut desk scrubber live
      const vid = studios.projectorVideo;
      if (Number.isFinite(vid.duration) && vid.duration > 0) {
        const scrub = $<HTMLInputElement>('#scrub');
        scrub.max = String(Math.max(0, vid.duration - 0.04));
        if (!vid.dataset.held) scrub.value = String(vid.currentTime);
      }

      const speedRatio = vehicles.activeVehicle ? Math.abs(vehicles.activeVehicle.speed) / 28 : 0;
      postPipeline.render(atmosphere.getNightFactor(), speedRatio);

      const now = performance.now();
      if (now - mapTimer > 120) {
        mapTimer = now;
        minimap.draw(
          playerPos,
          camCtrl.yaw,
          studios.zones,
          citadel.arcadeZones,
          [...vehicles.vehicles, ...traffic.getHijackableVehicles()],
          persistence.getState().receipts,
          traffic.enforcers.map((e) => ({ x: e.pos.x, z: e.pos.z, active: e.active })),
        );
      }

      profiler.update(now, loop.getStats(), renderer, {
        zone: lastZoneLabel,
        sab: typeof SharedArrayBuffer === 'function' && window.crossOriginIsolated,
        bodies: physics.getBodyCount(),
        gifts: persistence.getState().gifts.length,
        gaps: persistence.getState().gaps.length,
        receipts: persistence.getState().receipts.length,
      });

      if (captionUntil && now > captionUntil) {
        $('#play-caption').textContent = '';
        captionUntil = 0;
      }
    },
  );

  syncHud();
  loop.start(() => paused || isOverlayOpen());

  if (Object.hasOwn(STUDIOS, location.hash.slice(1))) {
    journal.open(location.hash.slice(1));
  }
}

boot();
