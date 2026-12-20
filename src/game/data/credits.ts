/** In-game credits (shown in selector rooms and the pause overlay). */
export const CREDITS = {
  author: 'WALKER ALFARO',
  siteLabel: 'WALKERALFARO.COM',
  siteUrl: 'https://www.walkeralfaro.com',
  engine: 'PHASER 4.3',
  version: 'V0.1.0',
  releaseDate: '2026-12-19',
} as const;

export const CREDITS_LINE = `${CREDITS.author} · ${CREDITS.siteLabel} · ${CREDITS.version}`;

export const CREDITS_BADGE = `${CREDITS.author} · ${CREDITS.version}`;

export const CREDITS_FULL = `${CREDITS_LINE} · ${CREDITS.engine} · ${CREDITS.releaseDate}`;
