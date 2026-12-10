import type { EventBus, StudioId } from '../engine/core/EventBus.ts';
import type { PersistenceManager } from '../engine/core/Persistence.ts';

export interface StudioMeta {
  title: string;
  place: string;
  actor: string;
  action: string;
  result: string;
  detail: string;
  repo?: string;
  clips: [string, string][];
  sample: string[];
}

export interface RepoShowcase {
  name: string;
  lang: string;
  stars: number;
  desc: string;
  url: string;
}

export const REAL_REPOS: RepoShowcase[] = [
  {
    name: 'M4STCLAW',
    lang: 'Python',
    stars: 6,
    desc: 'MCP-native autonomous AI mesh network with multi-provider routing, failover, memory, and task automation.',
    url: 'https://github.com/m4stanuj/M4STCLAW',
  },
  {
    name: 'MAST',
    lang: 'Python',
    stars: 3,
    desc: 'One-command AI agent superpowers: 20 MCP servers, 28 skills, 3-tier memory & free-first LLM router.',
    url: 'https://github.com/m4stanuj/MAST',
  },
  {
    name: 'mast-llm-router',
    lang: 'Python',
    stars: 3,
    desc: 'Task-aware LLM router with fallback chains, free/local provider routing, and semantic cache hooks.',
    url: 'https://github.com/m4stanuj/mast-llm-router',
  },
  {
    name: 'kairocut',
    lang: 'Python',
    stars: 0,
    desc: 'All-in-one AI Video Production Studio MCP, Kdenlive/FFmpeg pipelines, and multi-agent skill stack.',
    url: 'https://github.com/m4stanuj/kairocut',
  },
  {
    name: 'cai-osint',
    lang: 'Python',
    stars: 4,
    desc: 'Autonomous AI OSINT & security analyst: Nmap, Shodan, Nuclei, CVE research, and CEH workflows.',
    url: 'https://github.com/m4stanuj/cai-osint',
  },
  {
    name: 'wtf-m4st',
    lang: 'Python',
    stars: 1,
    desc: 'Autonomous AI Agent Stack: 9 Docker services, 3 CrewAI crews, React dashboard on consumer hardware.',
    url: 'https://github.com/m4stanuj/wtf-m4st',
  },
  {
    name: 'openwork',
    lang: 'JavaScript',
    stars: 3,
    desc: 'Universal MCP workspace & control-plane for AI IDEs: portable configs, skills, agents & hot-reload.',
    url: 'https://github.com/m4stanuj/openwork',
  },
  {
    name: 'semantic-cache-engine',
    lang: 'Python',
    stars: 3,
    desc: 'High-speed semantic cache engine for LLM reuse, embeddings, TTL policies & zero-cost optimization.',
    url: 'https://github.com/m4stanuj/semantic-cache-engine',
  },
  {
    name: 'antigravity-account-switcher',
    lang: 'JavaScript',
    stars: 5,
    desc: 'Multi-account session manager for Antigravity IDE with one-click profile switching & rate-limit detection.',
    url: 'https://github.com/m4stanuj/antigravity-account-switcher',
  },
  {
    name: 'LeadSniper',
    lang: 'Python',
    stars: 3,
    desc: 'Public-signal lead discovery, scoring, enrichment notes, and human-approved outreach drafts.',
    url: 'https://github.com/m4stanuj/LeadSniper',
  },
  {
    name: 'mast-designs',
    lang: 'HTML',
    stars: 0,
    desc: '11 architectural & interactive UI design variants for the m4stanuj ecosystem.',
    url: 'https://github.com/m4stanuj/mast-designs',
  },
  {
    name: 'onepiece-eastblue',
    lang: 'JavaScript',
    stars: 0,
    desc: 'One Piece East Blue Bounty Archive — interactive wanted posters web app.',
    url: 'https://github.com/m4stanuj/onepiece-eastblue',
  },
];

export const STUDIOS: Record<StudioId, StudioMeta> = {
  mast: {
    title: 'MAST',
    place: 'Tool workshop',
    actor: 'M4ST',
    action: 'Connect the host',
    result: 'Host configured',
    detail:
      'Share tools and skills across coding hosts. M4ST seats the connector and brings the tool rack online.',
    repo: 'MAST',
    clips: [['Host setup', 'mast.mp4']],
    sample: ['Select a host', 'Prepare its MCP configuration', 'Inspect the exposed tool list'],
  },
  m4stclaw: {
    title: 'M4STCLAW',
    place: 'Memory archive',
    actor: 'OpenClaw',
    action: 'Recover the dispatch',
    result: 'Context restored',
    detail: 'OpenClaw retrieves the project context, then passes the dispatch to the coding and review crew.',
    repo: 'M4STCLAW',
    clips: [['Agent mesh', 'mesh-demo.webm']],
    sample: ['Receive the brief', 'Retrieve related memory', 'Pass the draft to review'],
  },
  router: {
    title: 'mast-llm-router',
    place: 'Model switchboard',
    actor: 'Codex',
    action: 'Reroute a request',
    result: 'Fallback delivered',
    detail:
      'Follow the request as the primary provider rate-limits it. The crew opens a fallback lane and stores the result.',
    repo: 'mast-llm-router',
    clips: [['Routing trace', 'router-demo.webm']],
    sample: ['Check response cache', 'Observe a simulated HTTP 429', 'Use fallback and cache the response'],
  },
  kairocut: {
    title: 'KairoCut',
    place: 'Screening room',
    actor: 'Claude Code',
    action: 'Run the edit',
    result: 'Preview rendered',
    detail:
      'Claude Code lines up the cut on the editing desk. Watch actual KairoCut clips on the theater screen.',
    repo: 'kairocut',
    clips: [
      ['Orbit', 'orbit.mp4'],
      ['Lyric', 'lyric.mp4'],
      ['Beat', 'beat.mp4'],
    ],
    sample: ['Choose a source clip', 'Align trim and caption cues', 'Review the rendered cut'],
  },
  oracle: {
    title: 'M4ST Oracle 24/7',
    place: 'Night operations',
    actor: 'Jarvis',
    action: 'Deliver the receipt',
    result: 'Receipt filed',
    detail:
      'Follow a sample job through the night shift. Jarvis claims the dispatch and records its receipt.',
    clips: [],
    sample: ['Queue the dispatch', 'Claim a worker slot', 'File the receipt'],
  },
};

export class JournalDrawer {
  private readonly dlg: HTMLDialogElement;
  private readonly publicWork: Promise<
    Record<string, { title: string; url: string; date: string; sha: string }>
  >;
  private active: StudioId | 'index' = 'index';
  private opener: HTMLElement | null = null;

  constructor(
    private readonly persistence: PersistenceManager,
    private readonly bus: EventBus,
  ) {
    this.dlg = document.createElement('dialog');
    this.dlg.className = 'atelier-journal';
    this.dlg.setAttribute('aria-labelledby', 'jtitle');
    document.body.append(this.dlg);

    this.publicWork = fetch('./assets/public-work.json')
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}));

    this.dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      this.close();
    });

    this.dlg.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const btn = target.closest('button');
      if (target === this.dlg || btn?.hasAttribute('data-close')) {
        this.close();
        return;
      }
      if (btn?.dataset.slug) {
        this.open(btn.dataset.slug);
        return;
      }
      if (btn?.hasAttribute('data-visit') && this.active !== 'index') {
        const dest = this.active;
        this.close();
        this.bus.emit('studio:visit', { studio: dest });
        return;
      }
      if (btn?.hasAttribute('data-flight')) {
        this.close();
        this.bus.emit('flight:replay', {});
        return;
      }
      if (btn?.hasAttribute('data-replay') && this.active !== 'index') {
        const dest = this.active;
        this.close();
        this.bus.emit('studio:replay', { studio: dest });
        return;
      }
      if (btn?.dataset.clip) {
        const video = this.dlg.querySelector('video');
        if (video) video.src = `./assets/proof/${btn.dataset.clip}`;
        for (const el of this.dlg.querySelectorAll('[data-clip]')) {
          el.setAttribute('aria-pressed', String(el === btn));
        }
      }
    });
  }

  isOpen(): boolean {
    return this.dlg.open;
  }

  open(slug = 'index', invoker?: HTMLElement | null): void {
    if (!this.dlg.open) this.opener = invoker ?? (document.activeElement as HTMLElement | null);
    const studioKey = Object.hasOwn(STUDIOS, slug) ? (slug as StudioId) : null;
    const p = studioKey ? STUDIOS[studioKey] : null;
    this.active = studioKey ?? 'index';

    const btn = (txt: string, attr = '') => `<button type="button" ${attr}>${txt}</button>`;
    const receipts = this.persistence.getState().receipts;

    let content = '';
    if (p && studioKey) {
      const clips = p.clips
        .map(([label, file], i) => btn(label, `data-clip="${file}" aria-pressed="${i === 0}"`))
        .join('');
      const demo = p.clips.length
        ? `<h3>Recorded demonstration</h3><video controls playsinline preload="metadata" src="./assets/proof/${p.clips[0][1]}" aria-label="${p.title} demonstration"></video>${p.clips.length > 1 ? `<div class="jchoices">${clips}</div>` : ''}`
        : '';
      const repo = `https://github.com/m4stanuj${p.repo ? `/${p.repo}` : ''}`;
      content = `<p class="jlead">${p.detail}</p>${demo}<h3>Sample workflow</h3><small>Local simulation</small><ol>${p.sample.map((s) => `<li>${s}</li>`).join('')}</ol><div class="jchoices">${btn('Walk / Teleport to studio →', 'data-visit')}<a target="_blank" rel="noreferrer" href="${repo}">${p.repo ? 'Project source' : 'Builder profile'} ↗</a></div>${btn('← Project index', 'data-slug="index"')}`;
      if (receipts.includes(studioKey)) {
        content += `<p class="receipt">✓ Dispatch 402 · ${p.result}</p>${btn('Replay this task', 'data-replay')}`;
      }
    } else {
      content = `<div class="jlist">${(Object.entries(STUDIOS) as [StudioId, StudioMeta][])
        .map(([k, s]) =>
          btn(`<strong>${s.title}</strong><span>${s.place} &nbsp; ↗</span>`, `data-slug="${k}"`),
        )
        .join('')}</div>`;
      content += `<h3>Open-Source Repositories (@m4stanuj)</h3><small>${REAL_REPOS.length} live GitHub builds powering Sky-City</small><div class="jlist">${REAL_REPOS.map(
        (r) =>
          `<a target="_blank" rel="noreferrer" href="${r.url}" style="display:flex;flex-direction:column;gap:3px;padding:10px 12px;border-radius:10px;border:1px solid rgba(40,59,61,0.16);text-decoration:none;color:inherit;background:rgba(255,255,255,0.45)"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><strong>${r.name}</strong><span style="font-size:11px;opacity:0.75">${r.lang} · ★ ${r.stars} ↗</span></div><span style="font-size:12px;opacity:0.82;line-height:1.35">${r.desc}</span></a>`,
      ).join('')}</div>`;
      if (receipts.length) {
        content += `<h3>Dispatch 402</h3><small>Receipts from your walkthrough</small><ol>${receipts.map((k) => `<li>${STUDIOS[k].title} · ${STUDIOS[k].result}</li>`).join('')}</ol>`;
      }
      content += `<p>${btn('Replay the arrival flight', 'data-flight')}</p>`;
    }

    this.dlg.innerHTML = `<div class="jhead"><div><small>${p ? p.place : 'Mast Anuj · Architect & Developer'}</small><h2 id="jtitle">${p ? p.title : 'Project index'}</h2></div>${btn('Close ×', 'data-close')}</div><div class="jbody">${content}</div>`;

    if (p?.repo && studioKey) {
      const entry = document.createElement('section');
      this.dlg.querySelector('.jlead')?.after(entry);
      this.publicWork.then((records) => {
        const record = records[studioKey];
        if (!record || !entry.isConnected) return;
        const heading = document.createElement('h3');
        const link = document.createElement('a');
        const caption = document.createElement('p');
        heading.textContent = 'From the repository';
        caption.textContent = record.title;
        link.href = record.url;
        link.target = '_blank';
        link.rel = 'noreferrer';
        link.textContent = `${record.date.slice(0, 10)} · ${record.sha.slice(0, 7)} ↗`;
        entry.append(heading, caption, link);
      });
    }

    if (!this.dlg.open) this.dlg.showModal();
    this.dlg.scrollTop = 0;
    (this.dlg.querySelector('[data-close]') as HTMLElement | null)?.focus();
  }

  close(): void {
    if (!this.dlg.open) return;
    this.dlg.querySelector('video')?.pause();
    this.dlg.close();
    if (this.opener?.isConnected) this.opener.focus();
  }
}
