export interface ShareCardPayload {
  title: string;
  subtitle: string;
  handle: string;
  score: number;
  correctCount: number;
  totalCount: number;
  timeSeconds: number;
  streak: number;
  resultsGrid: boolean[];
  duelCode?: string;
  referralHandle?: string;
}

export interface ProfilePosterPayload {
  displayName: string;
  handle: string;
  globalRank: number;
  totalPoints: number;
  iqIndex: number;
  englishAccuracy: number;
  currentStreak: number;
  duelsWon: number;
  duelsPlayed: number;
  survivalBestScore: number;
  blitzBestScore: number;
  badgesCount: number;
}

export function buildShareEmojiGrid(resultsGrid: boolean[]): string {
  return resultsGrid.map((ok) => (ok ? '🟩' : '🟥')).join('');
}

export function buildShareText(payload: ShareCardPayload): string {
  const grid = buildShareEmojiGrid(payload.resultsGrid);
  const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const url = payload.duelCode
    ? `${baseUrl}/?duel=${payload.duelCode}${payload.referralHandle ? `&ref=${encodeURIComponent(payload.referralHandle)}` : ''}`
    : payload.referralHandle
      ? `${baseUrl}/?ref=${encodeURIComponent(payload.referralHandle)}`
      : baseUrl;

  return [
    `WitCraft — ${payload.title}`,
    `${grid}  ${payload.correctCount}/${payload.totalCount} · ${payload.score} pts · ${payload.timeSeconds}s`,
    `Player: @${payload.handle} · ${payload.streak}-day streak`,
    payload.duelCode ? `Beat my score in this duel: ${url}` : `Play today's challenge: ${url}`,
  ].join('\n');
}

export function downloadResultPng(payload: ShareCardPayload): void {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Editorial light paper background
  ctx.fillStyle = '#F8F9FA';
  ctx.fillRect(0, 0, 1200, 630);

  // Subtle architectural grid lines
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  for (let x = 60; x < 1200; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 630);
    ctx.stroke();
  }

  // Main white scorecard frame
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(64, 56, 1072, 518, 20);
  ctx.fill();
  ctx.stroke();

  // Header brand
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('WitCraft', 112, 124);

  ctx.fillStyle = '#64748B';
  ctx.font = '500 22px system-ui, sans-serif';
  ctx.fillText(`@${payload.handle}  ·  ${payload.streak}-day streak`, 112, 162);

  // Title
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 48px Georgia, serif';
  ctx.fillText(payload.title.slice(0, 36), 112, 245);

  ctx.fillStyle = '#475569';
  ctx.font = '400 24px system-ui, sans-serif';
  ctx.fillText(payload.subtitle.slice(0, 54), 112, 286);

  // Result Squares
  const boxSize = 56;
  const gap = 16;
  payload.resultsGrid.slice(0, 13).forEach((ok, i) => {
    const x = 112 + i * (boxSize + gap);
    const y = 336;
    ctx.fillStyle = ok ? '#059669' : '#DC2626';
    ctx.beginPath();
    ctx.roundRect(x, y, boxSize, boxSize, 10);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillText(ok ? '✓' : '✕', x + 18, y + 38);
  });

  // Metric Strip at bottom
  ctx.strokeStyle = '#E2E8F0';
  ctx.beginPath();
  ctx.moveTo(112, 434);
  ctx.lineTo(1088, 434);
  ctx.stroke();

  const metrics = [
    { label: 'SCORE', value: `${payload.score} pts` },
    { label: 'ACCURACY', value: `${payload.correctCount}/${payload.totalCount}` },
    { label: 'TIME', value: `${payload.timeSeconds}s` },
    { label: payload.duelCode ? 'DUEL CODE' : 'EDITION', value: payload.duelCode || 'Nov 30, 2026' },
  ];

  metrics.forEach((m, idx) => {
    const x = 112 + idx * 245;
    ctx.fillStyle = '#64748B';
    ctx.font = '600 16px monospace';
    ctx.fillText(m.label, x, 476);

    ctx.fillStyle = idx === 0 ? '#2563EB' : '#111827';
    ctx.font = 'bold 32px monospace';
    ctx.fillText(m.value, x, 518);
  });

  const link = document.createElement('a');
  link.download = `witcraft-${payload.handle}-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function downloadProfilePosterPng(poster: ProfilePosterPayload): void {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 1200, 630);

  // Subtle architectural grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 60; x < 1200; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 630);
    ctx.stroke();
  }

  // Main slate-paper container
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(56, 52, 1088, 526, 22);
  ctx.fill();

  // Brand top row
  ctx.fillStyle = '#2563EB';
  ctx.font = '600 20px monospace';
  ctx.fillText(`WITCRAFT CHALLENGER DOSSIER · GLOBAL RANK #${poster.globalRank}`, 108, 114);

  ctx.fillStyle = '#111827';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.fillText(poster.displayName, 108, 186);

  ctx.fillStyle = '#475569';
  ctx.font = '500 24px monospace';
  ctx.fillText(`@${poster.handle} · ${poster.badgesCount} Distinctions Earned`, 108, 228);

  // Divider
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(108, 272);
  ctx.lineTo(1092, 272);
  ctx.stroke();

  const row1 = [
    { label: 'TOTAL SCORE', value: `${poster.totalPoints.toLocaleString()} pts`, accent: true },
    { label: 'IQ INDEX', value: `${poster.iqIndex}`, accent: false },
    { label: 'DAILY STREAK', value: `${poster.currentStreak} days`, accent: false },
    { label: 'ENGLISH MASTERY', value: `${poster.englishAccuracy}%`, accent: false },
  ];

  row1.forEach((m, idx) => {
    const x = 108 + idx * 252;
    ctx.fillStyle = '#64748B';
    ctx.font = '600 15px monospace';
    ctx.fillText(m.label, x, 324);

    ctx.fillStyle = m.accent ? '#2563EB' : '#0F172A';
    ctx.font = 'bold 36px monospace';
    ctx.fillText(m.value, x, 372);
  });

  const row2 = [
    { label: 'SURVIVAL BEST', value: `${poster.survivalBestScore} pts` },
    { label: '60S BLITZ BEST', value: `${poster.blitzBestScore} pts` },
    { label: 'DUEL RECORD', value: `${poster.duelsWon}W-${Math.max(0, poster.duelsPlayed - poster.duelsWon)}L` },
    { label: 'CHALLENGE LINK', value: `?ref=${poster.handle}` },
  ];

  row2.forEach((m, idx) => {
    const x = 108 + idx * 252;
    ctx.fillStyle = '#64748B';
    ctx.font = '600 15px monospace';
    ctx.fillText(m.label, x, 444);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 28px monospace';
    ctx.fillText(m.value, x, 488);
  });

  ctx.fillStyle = '#64748B';
  ctx.font = '400 18px system-ui, sans-serif';
  ctx.fillText('Challenge me on WitCraft Daily Riddles, Visual IQ Matrices & Live Duels', 108, 542);

  const link = document.createElement('a');
  link.download = `witcraft-profile-${poster.handle}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
