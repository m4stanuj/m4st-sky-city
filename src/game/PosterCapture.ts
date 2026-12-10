import type { PosterRecord } from '../engine/core/Persistence.ts';

export const FILMS = ['Orbit', 'Lyric', 'Beat'] as const;

export function captureFilmFrame(
  video: HTMLVideoElement,
  film: string,
  goldFoil = false,
): PosterRecord | null {
  if (!FILMS.includes(film as (typeof FILMS)[number]) || video.readyState < 2 || video.seeking) {
    return null;
  }
  const c = document.createElement('canvas');
  c.width = 960;
  c.height = 600;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = goldFoil ? '#241b0f' : '#112a2b';
  ctx.fillRect(0, 0, c.width, c.height);

  const scale = Math.min(960 / video.videoWidth, 520 / video.videoHeight);
  const w = video.videoWidth * scale;
  const h = video.videoHeight * scale;
  ctx.drawImage(video, (960 - w) / 2, (520 - h) / 2, w, h);

  if (goldFoil) {
    ctx.strokeStyle = '#ffd56b';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 944, 584);
  }

  ctx.fillStyle = goldFoil ? '#ffd56b' : '#f7e4b2';
  ctx.font = '34px Georgia';
  ctx.fillText(`KairoCut / ${film}${goldFoil ? ' ★ COLLECTOR EDITION' : ''}`, 24, 571);
  ctx.font = '21px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`M4ST · ${video.currentTime.toFixed(2)} s`, 936, 568);

  return {
    id: `poster-${film.toLowerCase()}-${Math.round(video.currentTime * 100)}`,
    film,
    time: video.currentTime,
    image: c.toDataURL('image/jpeg', 0.9),
    goldFoil,
    createdAt: new Date().toISOString(),
  };
}
