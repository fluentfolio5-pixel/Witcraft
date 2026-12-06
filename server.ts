import { GoogleGenAI, Type } from '@google/genai';
import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import { BUILT_IN_PACKS, DAILY_EDITIONS } from './src/data/challenges.ts';

dotenv.config();

type Discipline = 'riddles' | 'iq' | 'english' | 'mixed';
type Difficulty = 'Standard' | 'Advanced' | 'Genius';
type AvatarId = 'scholar' | 'fox' | 'compass' | 'prism' | 'knight' | 'cipher';
type ArenaGameMode = 'standard' | 'blitz' | 'survival';

interface MatrixShapeCell {
  shape: 'circle' | 'triangle' | 'square' | 'diamond' | 'hexagon';
  fill: 'solid' | 'outline' | 'striped';
  rotation: number;
  count: number;
  dotCenter?: boolean;
}

interface VisualMatrixData {
  grid: (MatrixShapeCell | null)[];
  optionVisuals: MatrixShapeCell[];
}

type PuzzleMechanicType = 'choice' | 'anagram' | 'sequence' | 'deduction';

interface AnagramPuzzleData {
  scrambledLetters: string[];
  targetWord: string;
}

interface SequencePuzzleData {
  fixedItems: string[];
  tilePool: string[];
  correctSequence: string[];
}

interface DeductionGridData {
  rows: string[];
  cols: string[];
  clues: string[];
  solution: Record<string, string>;
}

interface QuizQuestion {
  id: string;
  discipline: 'riddles' | 'iq' | 'english';
  mechanic?: PuzzleMechanicType;
  prompt: string;
  context?: string;
  options: string[];
  correctIndex: number;
  acceptedAnswers?: string[];
  hints?: string[];
  explanation: string;
  points: number;
  visualMatrix?: VisualMatrixData;
  anagram?: AnagramPuzzleData;
  sequencePuzzle?: SequencePuzzleData;
  deductionGrid?: DeductionGridData;
}

interface PackComment {
  id: string;
  playerId: string;
  handle: string;
  displayName: string;
  avatarId: AvatarId;
  text: string;
  createdAt: string;
}

interface PackSocialStats {
  upvoterIds: string[];
  playCount: number;
  comments: PackComment[];
}

interface ChallengePack {
  id: string;
  title: string;
  subtitle: string;
  discipline: Discipline;
  difficulty: Difficulty;
  estimatedMinutes: number;
  basePoints: number;
  authorHandle?: string;
  remixedFromTitle?: string;
  isCustom?: boolean;
  isAiGenerated?: boolean;
  questions: QuizQuestion[];
}

interface DailyEdition {
  id: string;
  dailyNumber: number;
  dateLabel: string;
  packId: string;
  isAiGenerated?: boolean;
  question: QuizQuestion;
}

interface AttemptRecord {
  id: string;
  packId: string;
  packTitle: string;
  discipline: Discipline;
  mode?: ArenaGameMode;
  score: number;
  correctCount: number;
  totalCount: number;
  timeSeconds: number;
  hintsUsed: number;
  maxCombo?: number;
  resultsGrid: boolean[];
  createdAt: string;
}

interface DisciplineStats {
  riddlesCorrect: number;
  riddlesTotal: number;
  iqCorrect: number;
  iqTotal: number;
  englishCorrect: number;
  englishTotal: number;
}

interface PlayerProfile {
  id: string;
  handle: string;
  displayName: string;
  bio: string;
  avatarId: AvatarId;
  favoriteDiscipline: Discipline;
  totalPoints: number;
  iqIndex: number;
  englishAccuracy: number;
  currentStreak: number;
  bestStreak: number;
  streakShields: number;
  solveHistoryDates: string[];
  survivalBestScore: number;
  survivalBestStreak: number;
  blitzBestScore: number;
  gamesPlayed: number;
  totalCorrect: number;
  totalAnswered: number;
  duelsWon: number;
  duelsPlayed: number;
  eloRating: number;
  rankedMatchesPlayed: number;
  rankedWins: number;
  referralCount: number;
  referredByHandle?: string;
  solvedDailyIds: string[];
  missedQuestionIds: string[];
  unlockedBadges: string[];
  equippedTitle?: string;
  unlockedTitles?: string[];
  claimedStreakMilestones?: number[];
  friendIds: string[];
  savedQuestionIds: string[];
  squadId?: string;
  disciplineStats: DisciplineStats;
  recentAttempts: AttemptRecord[];
  hasPasskey?: boolean;
  joinedAt: string;
}

interface DuelParticipantResult {
  playerId: string;
  handle: string;
  displayName: string;
  avatarId: AvatarId;
  score: number;
  correctCount: number;
  totalCount: number;
  timeSeconds: number;
  resultsGrid: boolean[];
  note?: string;
  submittedAt: string;
}

interface FriendDuel {
  code: string;
  packId: string;
  packTitle: string;
  discipline: Discipline;
  difficulty: Difficulty;
  status: 'open' | 'completed';
  creator: DuelParticipantResult;
  challenger?: DuelParticipantResult;
  winnerId?: string | 'tie';
  createdAt: string;
}

interface LiveDuelParticipant {
  playerId: string;
  handle: string;
  displayName: string;
  avatarId: AvatarId;
  isBot?: boolean;
  botTier?: 'standard' | 'tactician' | 'grandmaster';
  ready: boolean;
  connected: boolean;
  currentIndex: number;
  score: number;
  correctCount: number;
  finished: boolean;
  finishTimeMs?: number;
  resultsGrid: boolean[];
}

interface LiveDuelSpectator {
  playerId: string;
  handle: string;
  displayName: string;
  avatarId: AvatarId;
  connected: boolean;
}

interface LiveDuelRoom {
  roomCode: string;
  packId: string;
  packTitle: string;
  hostPlayerId: string;
  mode: 'duel' | 'party';
  isRanked?: boolean;
  maxPlayers: number;
  roundNumber: number;
  rematchVotes: string[];
  status: 'waiting' | 'countdown' | 'active' | 'finished';
  countdownValue: number;
  questionTimerSeconds?: 0 | 15 | 30;
  roomLocked?: boolean;
  startedAt?: number;
  winnerId?: string | 'tie';
  eloDeltaByPlayer?: Record<string, number>;
  participants: LiveDuelParticipant[];
  spectators: LiveDuelSpectator[];
}

interface TournamentEntry {
  playerId: string;
  handle: string;
  displayName: string;
  avatarId: AvatarId;
  bestScore: number;
  bestTimeSeconds: number;
  attempts: number;
  updatedAt: string;
}

interface WeeklyTournament {
  id: string;
  title: string;
  subtitle: string;
  packId: string;
  weekLabel: string;
  endDateLabel: string;
  prizeBadgeId: string;
  entries: TournamentEntry[];
}

interface PasskeyRecord {
  salt: string;
  hash: string;
  syncToken: string;
}

interface SquadMessage {
  id: string;
  playerId: string;
  handle: string;
  displayName: string;
  avatarId: AvatarId;
  text: string;
  kind?: 'note' | 'system';
  pinned?: boolean;
  createdAt: string;
}

interface Squad {
  id: string;
  code: string;
  name: string;
  motto: string;
  discipline: Discipline;
  captainId: string;
  memberIds: string[];
  weeklyPoints: number;
  totalWins: number;
  messages: SquadMessage[];
  createdAt: string;
}

interface SquadWarScoreEntry {
  playerId: string;
  handle: string;
  displayName: string;
  score: number;
  timeSeconds: number;
  completedAt: string;
}

interface SquadWar {
  id: string;
  code: string;
  packId: string;
  packTitle: string;
  challengerSquadId: string;
  challengerSquadName: string;
  challengerSquadCode: string;
  defenderSquadId: string;
  defenderSquadName: string;
  defenderSquadCode: string;
  status: 'active' | 'completed';
  challengerRuns: SquadWarScoreEntry[];
  defenderRuns: SquadWarScoreEntry[];
  challengerTotal: number;
  defenderTotal: number;
  winnerSquadId?: string | 'tie';
  createdAt: string;
  endsAt: string;
}

interface StoreData {
  players: Record<string, PlayerProfile>;
  duels: Record<string, FriendDuel>;
  customPacks: ChallengePack[];
  aiDailyEditions: DailyEdition[];
  packStats: Record<string, PackSocialStats>;
  tournament: WeeklyTournament;
  squads: Record<string, Squad>;
  squadWars: Record<string, SquadWar>;
  authCredentials: Record<string, PasskeyRecord>;
  dailySolvesCount: number;
  dailyAttemptsCount: number;
  dailyTotalSeconds: number;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const SESSION_SECRET_PATH = path.join(DATA_DIR, '.session-secret');

function loadOrCreateSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 32) return envSecret;
  try {
    if (fs.existsSync(SESSION_SECRET_PATH)) {
      const saved = fs.readFileSync(SESSION_SECRET_PATH, 'utf-8').trim();
      if (saved.length >= 32) return saved;
    }
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SESSION_SECRET_PATH, generated, { encoding: 'utf-8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SECRET = loadOrCreateSessionSecret();
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SEEDED_PLAYER_IDS = new Set([
  'player-claire',
  'player-marcus',
  'player-nadia',
  'player-theo',
  'player-priya',
]);

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function hashPasskey(passkey: string, salt: string): string {
  return crypto.scryptSync(passkey, salt, 64).toString('hex');
}

function safeEqualText(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signSessionToken(playerId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: playerId, exp: Date.now() + SESSION_TTL_MS }),
    'utf-8',
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): string | null {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payload || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (!safeEqualText(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      sub?: unknown;
      exp?: unknown;
    };
    if (typeof parsed.sub !== 'string' || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed.sub;
  } catch {
    return null;
  }
}

function extractBearerToken(authHeader: unknown): string {
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) return '';
  return authHeader.slice(7).trim();
}

function requireSessionPlayer(
  req: express.Request,
  res: express.Response,
  expectedPlayerId?: unknown,
): string | null {
  const token = extractBearerToken(req.headers.authorization);
  const authedId = verifySessionToken(token);
  if (!authedId) {
    res.status(401).json({ error: 'Valid session required. Refresh to reconnect.' });
    return null;
  }
  if (typeof expectedPlayerId === 'string' && expectedPlayerId && expectedPlayerId !== authedId) {
    res.status(403).json({ error: 'Session does not match requested player.' });
    return null;
  }
  return authedId;
}

const authRateBuckets = new Map<string, number[]>();
function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const recent = (authRateBuckets.get(ip) ?? []).filter((ts) => now - ts < windowMs);
  if (recent.length >= 12) {
    authRateBuckets.set(ip, recent);
    return false;
  }
  recent.push(now);
  authRateBuckets.set(ip, recent);
  return true;
}

function recentDateList(days: number): string[] {
  const list: string[] = [];
  const base = new Date('2026-11-30T12:00:00Z');
  for (let i = 0; i < days; i++) {
    const d = new Date(base.getTime() - i * 86400000);
    list.push(d.toISOString().slice(0, 10));
  }
  return list;
}

function normalizePlayer(p: Partial<PlayerProfile> & { id: string }, hasPasskey = false): PlayerProfile {
  return {
    id: p.id,
    handle: p.handle || 'challenger',
    displayName: p.displayName || 'Challenger',
    bio: p.bio || '',
    avatarId: p.avatarId || 'scholar',
    favoriteDiscipline: p.favoriteDiscipline || 'mixed',
    totalPoints: p.totalPoints ?? 0,
    iqIndex: p.iqIndex ?? 112,
    englishAccuracy: p.englishAccuracy ?? 80,
    currentStreak: p.currentStreak ?? 0,
    bestStreak: p.bestStreak ?? 0,
    streakShields: p.streakShields ?? 1,
    solveHistoryDates: Array.isArray(p.solveHistoryDates) ? p.solveHistoryDates : [],
    survivalBestScore: p.survivalBestScore ?? 0,
    survivalBestStreak: p.survivalBestStreak ?? 0,
    blitzBestScore: p.blitzBestScore ?? 0,
    gamesPlayed: p.gamesPlayed ?? 0,
    totalCorrect: p.totalCorrect ?? 0,
    totalAnswered: p.totalAnswered ?? 0,
    duelsWon: p.duelsWon ?? 0,
    duelsPlayed: p.duelsPlayed ?? 0,
    eloRating: p.eloRating ?? 1200,
    rankedMatchesPlayed: p.rankedMatchesPlayed ?? 0,
    rankedWins: p.rankedWins ?? 0,
    referralCount: p.referralCount ?? 0,
    referredByHandle: p.referredByHandle,
    solvedDailyIds: Array.isArray(p.solvedDailyIds) ? p.solvedDailyIds : [],
    missedQuestionIds: Array.isArray(p.missedQuestionIds) ? p.missedQuestionIds : [],
    unlockedBadges: Array.isArray(p.unlockedBadges) ? p.unlockedBadges : [],
    equippedTitle: typeof p.equippedTitle === 'string' && p.equippedTitle.trim() ? p.equippedTitle.trim() : undefined,
    unlockedTitles: Array.isArray(p.unlockedTitles)
      ? p.unlockedTitles
      : computeTitlesForStreak(p.bestStreak ?? 0),
    claimedStreakMilestones: Array.isArray(p.claimedStreakMilestones)
      ? p.claimedStreakMilestones
      : [3, 7, 14, 30].filter((d) => (p.bestStreak ?? 0) >= d),
    friendIds: Array.isArray(p.friendIds) ? p.friendIds : [],
    savedQuestionIds: Array.isArray(p.savedQuestionIds) ? p.savedQuestionIds : [],
    squadId: p.squadId,
    disciplineStats: p.disciplineStats ?? {
      riddlesCorrect: 0,
      riddlesTotal: 0,
      iqCorrect: 0,
      iqTotal: 0,
      englishCorrect: 0,
      englishTotal: 0,
    },
    recentAttempts: Array.isArray(p.recentAttempts) ? p.recentAttempts : [],
    hasPasskey: Boolean(p.hasPasskey || hasPasskey),
    joinedAt: p.joinedAt || new Date().toISOString(),
  };
}

function createInitialStore(): StoreData {
  const seedPlayers: PlayerProfile[] = [
    {
      id: 'player-claire',
      handle: 'claire_vance',
      displayName: 'Claire Vance',
      bio: 'Cryptic crossword setter & Raven matrix enthusiast from Edinburgh.',
      avatarId: 'scholar',
      favoriteDiscipline: 'iq',
      totalPoints: 2840,
      iqIndex: 138,
      englishAccuracy: 94,
      currentStreak: 14,
      bestStreak: 19,
      streakShields: 2,
      solveHistoryDates: recentDateList(14),
      survivalBestScore: 1420,
      survivalBestStreak: 13,
      blitzBestScore: 890,
      gamesPlayed: 18,
      totalCorrect: 76,
      totalAnswered: 82,
      duelsWon: 7,
      duelsPlayed: 9,
      eloRating: 1640,
      rankedMatchesPlayed: 11,
      rankedWins: 9,
      referralCount: 3,
      solvedDailyIds: ['daily-riddle-148'],
      missedQuestionIds: [],
      unlockedBadges: [
        'first-solve',
        'daily-streak-3',
        'iq-130',
        'english-purist',
        'perfect-round',
        'duel-victor',
        'survival-10',
        'weekly-champion',
        'shield-keeper',
        'ambassador',
        'ranked-debut',
        'gold-division',
      ],
      equippedTitle: 'Fortnight Polymath',
      unlockedTitles: ['Cadence Seeker', 'Weekly Tactician', 'Fortnight Polymath'],
      claimedStreakMilestones: [3, 7, 14],
      friendIds: ['player-marcus', 'player-nadia'],
      savedQuestionIds: ['iq-m1', 'rc-3'],
      disciplineStats: {
        riddlesCorrect: 22,
        riddlesTotal: 25,
        iqCorrect: 30,
        iqTotal: 31,
        englishCorrect: 24,
        englishTotal: 26,
      },
      recentAttempts: [
        {
          id: 'att-seed-1',
          packId: 'pack-iq-matrix',
          packTitle: 'Visual IQ Matrix Sprint',
          discipline: 'iq',
          mode: 'standard',
          score: 480,
          correctCount: 5,
          totalCount: 5,
          timeSeconds: 58,
          hintsUsed: 0,
          maxCombo: 5,
          resultsGrid: [true, true, true, true, true],
          createdAt: '2026-11-30T09:15:00Z',
        },
      ],
      joinedAt: '2026-09-12T10:00:00Z',
    },
    {
      id: 'player-marcus',
      handle: 'marcus_chen',
      displayName: 'Marcus Chen',
      bio: 'Systems engineer chasing sub-40s blitz runs.',
      avatarId: 'fox',
      favoriteDiscipline: 'mixed',
      totalPoints: 2490,
      iqIndex: 133,
      englishAccuracy: 88,
      currentStreak: 9,
      bestStreak: 12,
      streakShields: 1,
      solveHistoryDates: recentDateList(9),
      survivalBestScore: 1180,
      survivalBestStreak: 11,
      blitzBestScore: 960,
      gamesPlayed: 15,
      totalCorrect: 64,
      totalAnswered: 72,
      duelsWon: 5,
      duelsPlayed: 8,
      eloRating: 1510,
      rankedMatchesPlayed: 8,
      rankedWins: 6,
      referralCount: 1,
      solvedDailyIds: ['daily-riddle-148'],
      missedQuestionIds: [],
      unlockedBadges: ['first-solve', 'daily-streak-3', 'iq-130', 'english-purist', 'duel-victor', 'survival-10', 'ranked-debut', 'gold-division'],
      friendIds: ['player-claire'],
      savedQuestionIds: [],
      disciplineStats: {
        riddlesCorrect: 18,
        riddlesTotal: 21,
        iqCorrect: 26,
        iqTotal: 28,
        englishCorrect: 20,
        englishTotal: 23,
      },
      recentAttempts: [],
      joinedAt: '2026-09-24T14:20:00Z',
    },
    {
      id: 'player-nadia',
      handle: 'nadia_lex',
      displayName: 'Nadia Al-Mansoor',
      bio: 'Comparative literature fellow. Here for subjunctives & etymology.',
      avatarId: 'compass',
      favoriteDiscipline: 'english',
      totalPoints: 2215,
      iqIndex: 126,
      englishAccuracy: 97,
      currentStreak: 11,
      bestStreak: 11,
      streakShields: 1,
      solveHistoryDates: recentDateList(11),
      survivalBestScore: 940,
      survivalBestStreak: 9,
      blitzBestScore: 740,
      gamesPlayed: 14,
      totalCorrect: 61,
      totalAnswered: 66,
      duelsWon: 4,
      duelsPlayed: 6,
      eloRating: 1430,
      rankedMatchesPlayed: 7,
      rankedWins: 5,
      referralCount: 2,
      solvedDailyIds: ['daily-riddle-148'],
      missedQuestionIds: [],
      unlockedBadges: ['first-solve', 'daily-streak-3', 'english-purist', 'perfect-round', 'duel-victor', 'ranked-debut', 'gold-division'],
      friendIds: ['player-claire'],
      savedQuestionIds: [],
      disciplineStats: {
        riddlesCorrect: 16,
        riddlesTotal: 19,
        iqCorrect: 16,
        iqTotal: 17,
        englishCorrect: 29,
        englishTotal: 30,
      },
      recentAttempts: [],
      joinedAt: '2026-10-03T08:45:00Z',
    },
    {
      id: 'player-theo',
      handle: 'theo_k',
      displayName: 'Theo Lindqvist',
      bio: 'Lateral-thinking puzzles before morning espresso.',
      avatarId: 'prism',
      favoriteDiscipline: 'riddles',
      totalPoints: 1860,
      iqIndex: 129,
      englishAccuracy: 84,
      currentStreak: 6,
      bestStreak: 9,
      streakShields: 1,
      solveHistoryDates: recentDateList(6),
      survivalBestScore: 810,
      survivalBestStreak: 8,
      blitzBestScore: 680,
      gamesPlayed: 11,
      totalCorrect: 47,
      totalAnswered: 54,
      duelsWon: 3,
      duelsPlayed: 5,
      eloRating: 1280,
      rankedMatchesPlayed: 4,
      rankedWins: 2,
      referralCount: 0,
      solvedDailyIds: [],
      missedQuestionIds: [],
      unlockedBadges: ['first-solve', 'daily-streak-3', 'duel-victor', 'ranked-debut'],
      friendIds: [],
      savedQuestionIds: [],
      disciplineStats: {
        riddlesCorrect: 20,
        riddlesTotal: 22,
        iqCorrect: 15,
        iqTotal: 17,
        englishCorrect: 12,
        englishTotal: 15,
      },
      recentAttempts: [],
      joinedAt: '2026-10-18T11:30:00Z',
    },
    {
      id: 'player-priya',
      handle: 'priya_nair',
      displayName: 'Priya Nair',
      bio: 'Behavioral economist & daily puzzle streak keeper.',
      avatarId: 'cipher',
      favoriteDiscipline: 'iq',
      totalPoints: 1620,
      iqIndex: 127,
      englishAccuracy: 86,
      currentStreak: 5,
      bestStreak: 8,
      streakShields: 1,
      solveHistoryDates: recentDateList(5),
      survivalBestScore: 760,
      survivalBestStreak: 7,
      blitzBestScore: 610,
      gamesPlayed: 10,
      totalCorrect: 42,
      totalAnswered: 50,
      duelsWon: 2,
      duelsPlayed: 4,
      eloRating: 1210,
      rankedMatchesPlayed: 3,
      rankedWins: 2,
      referralCount: 0,
      solvedDailyIds: ['daily-riddle-148'],
      missedQuestionIds: [],
      unlockedBadges: ['first-solve', 'daily-streak-3', 'english-purist', 'ranked-debut'],
      friendIds: [],
      savedQuestionIds: [],
      disciplineStats: {
        riddlesCorrect: 13,
        riddlesTotal: 16,
        iqCorrect: 16,
        iqTotal: 19,
        englishCorrect: 13,
        englishTotal: 15,
      },
      recentAttempts: [],
      joinedAt: '2026-11-01T16:10:00Z',
    },
  ];

  const players: Record<string, PlayerProfile> = {};
  for (const p of seedPlayers) {
    players[p.id] = p;
  }
  players['player-claire'].squadId = 'squad-edin';
  players['player-claire'].unlockedBadges.push('squad-founder');
  players['player-nadia'].squadId = 'squad-edin';
  players['player-nadia'].unlockedBadges.push('squad-founder');
  players['player-marcus'].squadId = 'squad-velo';
  players['player-marcus'].unlockedBadges.push('squad-founder');
  players['player-theo'].squadId = 'squad-velo';
  players['player-theo'].unlockedBadges.push('squad-founder');

  const duels: Record<string, FriendDuel> = {
    'WC-7K9M': {
      code: 'WC-7K9M',
      packId: 'pack-iq-matrix',
      packTitle: 'Visual IQ Matrix Sprint',
      discipline: 'iq',
      difficulty: 'Genius',
      status: 'open',
      creator: {
        playerId: 'player-claire',
        handle: 'claire_vance',
        displayName: 'Claire Vance',
        avatarId: 'scholar',
        score: 430,
        correctCount: 4,
        totalCount: 5,
        timeSeconds: 64,
        resultsGrid: [true, true, false, true, true],
        note: 'Watch out for matrix #3—the center dot alternates.',
        submittedAt: '2026-11-30T08:40:00Z',
      },
      createdAt: '2026-11-30T08:40:00Z',
    },
    'WC-4LEX': {
      code: 'WC-4LEX',
      packId: 'pack-english-lexicon',
      packTitle: 'English Precision & Rare Lexicon',
      discipline: 'english',
      difficulty: 'Advanced',
      status: 'open',
      creator: {
        playerId: 'player-nadia',
        handle: 'nadia_lex',
        displayName: 'Nadia Al-Mansoor',
        avatarId: 'compass',
        score: 410,
        correctCount: 5,
        totalCount: 5,
        timeSeconds: 47,
        resultsGrid: [true, true, true, true, true],
        note: 'Can you sweep 5/5 faster than 47 seconds?',
        submittedAt: '2026-11-30T09:05:00Z',
      },
      createdAt: '2026-11-30T09:05:00Z',
    },
    'WC-9BLZ': {
      code: 'WC-9BLZ',
      packId: 'pack-mixed-blitz',
      packTitle: 'Grand WitCraft Championship',
      discipline: 'mixed',
      difficulty: 'Genius',
      status: 'completed',
      creator: {
        playerId: 'player-marcus',
        handle: 'marcus_chen',
        displayName: 'Marcus Chen',
        avatarId: 'fox',
        score: 445,
        correctCount: 4,
        totalCount: 5,
        timeSeconds: 53,
        resultsGrid: [true, true, true, false, true],
        note: 'Clean sweep except the three-fruit-boxes trap!',
        submittedAt: '2026-11-29T18:10:00Z',
      },
      challenger: {
        playerId: 'player-theo',
        handle: 'theo_k',
        displayName: 'Theo Lindqvist',
        avatarId: 'prism',
        score: 365,
        correctCount: 4,
        totalCount: 5,
        timeSeconds: 78,
        resultsGrid: [true, false, true, true, true],
        note: 'Great run—you edged me on speed!',
        submittedAt: '2026-11-29T19:02:00Z',
      },
      winnerId: 'player-marcus',
      createdAt: '2026-11-29T18:10:00Z',
    },
  };

  const defaultPackStats: Record<string, PackSocialStats> = {
    'pack-iq-matrix': {
      upvoterIds: ['player-claire', 'player-marcus', 'player-priya'],
      playCount: 148,
      comments: [
        {
          id: 'cmt-seed-1',
          playerId: 'player-claire',
          handle: 'claire_vance',
          displayName: 'Claire Vance',
          avatarId: 'scholar',
          text: 'Matrix #3 is my favorite—watching the center dot alternate across diagonals really sharpens pattern speed.',
          createdAt: '2026-11-29T14:20:00Z',
        },
      ],
    },
    'pack-english-lexicon': {
      upvoterIds: ['player-nadia', 'player-claire'],
      playCount: 119,
      comments: [
        {
          id: 'cmt-seed-2',
          playerId: 'player-nadia',
          handle: 'nadia_lex',
          displayName: 'Nadia Al-Mansoor',
          avatarId: 'compass',
          text: 'Crisp distractors on the subjunctive mood and rare etymology items.',
          createdAt: '2026-11-29T18:05:00Z',
        },
      ],
    },
    'pack-mixed-blitz': {
      upvoterIds: ['player-marcus', 'player-theo', 'player-claire'],
      playCount: 184,
      comments: [],
    },
  };

  const defaultTournament: WeeklyTournament = {
    id: 'tournament-w48',
    title: 'Autumn Logic & Lexicon Open',
    subtitle: 'Compete on the 5-question Grand WitCraft Championship pack. Highest score (fastest time breaks ties) wins this week’s bracket crown.',
    packId: 'pack-mixed-blitz',
    weekLabel: 'Week 48 · Nov 24–30',
    endDateLabel: 'Ends Tonight 23:59 UTC',
    prizeBadgeId: 'weekly-champion',
    entries: [
      {
        playerId: 'player-claire',
        handle: 'claire_vance',
        displayName: 'Claire Vance',
        avatarId: 'scholar',
        bestScore: 472,
        bestTimeSeconds: 49,
        attempts: 2,
        updatedAt: '2026-11-30T08:15:00Z',
      },
      {
        playerId: 'player-marcus',
        handle: 'marcus_chen',
        displayName: 'Marcus Chen',
        avatarId: 'fox',
        bestScore: 445,
        bestTimeSeconds: 53,
        attempts: 1,
        updatedAt: '2026-11-29T18:10:00Z',
      },
      {
        playerId: 'player-nadia',
        handle: 'nadia_lex',
        displayName: 'Nadia Al-Mansoor',
        avatarId: 'compass',
        bestScore: 418,
        bestTimeSeconds: 58,
        attempts: 1,
        updatedAt: '2026-11-29T20:40:00Z',
      },
    ],
  };

  const defaultSquads: Record<string, Squad> = {
    'squad-edin': {
      id: 'squad-edin',
      code: 'SQD-EDIN',
      name: 'Edinburgh Enigmas',
      motto: 'Precision deduction, visual matrices, and cryptic etymology.',
      discipline: 'iq',
      captainId: 'player-claire',
      memberIds: ['player-claire', 'player-nadia'],
      weeklyPoints: 5055,
      totalWins: 11,
      messages: [
        {
          id: 'sqmsg-1',
          playerId: 'player-claire',
          handle: 'claire_vance',
          displayName: 'Claire Vance',
          avatarId: 'scholar',
          text: 'Targeting 5,500 team points before tonight’s tournament lock—let’s sweep the IQ sprint!',
          createdAt: '2026-11-30T08:30:00Z',
        },
      ],
      createdAt: '2026-11-01T10:00:00Z',
    },
    'squad-velo': {
      id: 'squad-velo',
      code: 'SQD-VELO',
      name: 'Velocity Lexicon',
      motto: 'Sub-40s Blitz runs and relentless Survival Ladder climbs.',
      discipline: 'mixed',
      captainId: 'player-marcus',
      memberIds: ['player-marcus', 'player-theo'],
      weeklyPoints: 4350,
      totalWins: 8,
      messages: [
        {
          id: 'sqmsg-2',
          playerId: 'player-marcus',
          handle: 'marcus_chen',
          displayName: 'Marcus Chen',
          avatarId: 'fox',
          text: 'Just posted 960 in 60s Blitz—who wants a warm-up Party lobby?',
          createdAt: '2026-11-30T09:10:00Z',
        },
      ],
      createdAt: '2026-11-03T12:00:00Z',
    },
  };

  const defaultSquadWars: Record<string, SquadWar> = {
    'war-seed-1': {
      id: 'war-seed-1',
      code: 'WAR-GNT1',
      packId: 'pack-mixed-blitz',
      packTitle: 'Grand WitCraft Championship',
      challengerSquadId: 'squad-edin',
      challengerSquadName: 'Edinburgh Enigmas',
      challengerSquadCode: 'SQD-EDIN',
      defenderSquadId: 'squad-velo',
      defenderSquadName: 'Velocity Lexicon',
      defenderSquadCode: 'SQD-VELO',
      status: 'active',
      challengerRuns: [
        {
          playerId: 'player-claire',
          handle: 'claire_vance',
          displayName: 'Claire Vance',
          score: 472,
          timeSeconds: 49,
          completedAt: '2026-11-30T08:15:00Z',
        },
      ],
      defenderRuns: [
        {
          playerId: 'player-marcus',
          handle: 'marcus_chen',
          displayName: 'Marcus Chen',
          score: 445,
          timeSeconds: 53,
          completedAt: '2026-11-29T18:10:00Z',
        },
      ],
      challengerTotal: 472,
      defenderTotal: 445,
      createdAt: '2026-11-29T12:00:00Z',
      endsAt: new Date(Date.now() + 36 * 60 * 60 * 1000).toISOString(),
    },
  };

  return {
    players,
    duels,
    customPacks: [],
    aiDailyEditions: [],
    packStats: defaultPackStats,
    tournament: defaultTournament,
    squads: defaultSquads,
    squadWars: defaultSquadWars,
    authCredentials: {},
    dailySolvesCount: 142,
    dailyAttemptsCount: 208,
    dailyTotalSeconds: 7072,
  };
}

function loadStore(): StoreData {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(STORE_PATH)) {
      const initial = createInitialStore();
      fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf-8');
      return initial;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    const fallback = createInitialStore();
    const authCredentials = parsed.authCredentials ?? {};
    const normalizedPlayers: Record<string, PlayerProfile> = {};
    for (const [id, player] of Object.entries(parsed.players ?? {})) {
      normalizedPlayers[id] = normalizePlayer({ ...player, id }, Boolean(authCredentials[id]));
    }
    return {
      players: normalizedPlayers,
      duels: parsed.duels ?? {},
      customPacks: Array.isArray(parsed.customPacks) ? parsed.customPacks : [],
      aiDailyEditions: Array.isArray(parsed.aiDailyEditions) ? parsed.aiDailyEditions : [],
      packStats: parsed.packStats ?? fallback.packStats,
      tournament: parsed.tournament ?? fallback.tournament,
      squads: parsed.squads ?? fallback.squads,
      squadWars: parsed.squadWars ?? fallback.squadWars,
      authCredentials,
      dailySolvesCount: parsed.dailySolvesCount ?? 142,
      dailyAttemptsCount: parsed.dailyAttemptsCount ?? 208,
      dailyTotalSeconds: parsed.dailyTotalSeconds ?? 7072,
    };
  } catch {
    return createInitialStore();
  }
}

function saveStore(store: StoreData): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error('Failed to persist store:', err);
  }
}

function sanitizeHandle(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 20);
  return cleaned.length >= 2 ? cleaned : `challenger_${Math.floor(100 + Math.random() * 900)}`;
}

function generateCode(prefix: string, existing: Record<string, unknown>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    const code = `${prefix}-${suffix}`;
    if (!existing[code]) return code;
  }
  return `${prefix}-${Date.now().toString(36).toUpperCase().slice(-4)}`;
}

interface SubmittedAnswerInput {
  questionId?: unknown;
  chosenIndex?: unknown;
  chosenLabel?: unknown;
  chosenText?: unknown;
}

function findQuestionInStore(store: StoreData, questionId: string): QuizQuestion | null {
  for (const pack of BUILT_IN_PACKS) {
    const found = pack.questions.find((q) => q.id === questionId);
    if (found) return found as QuizQuestion;
  }
  for (const ed of DAILY_EDITIONS) {
    if (ed.question.id === questionId) return ed.question as QuizQuestion;
  }
  for (const ed of store.aiDailyEditions) {
    if (ed.question.id === questionId) return ed.question;
  }
  for (const pack of store.customPacks) {
    const found = pack.questions.find((q) => q.id === questionId);
    if (found) return found;
  }
  return null;
}

function gradeSubmittedQuestion(q: QuizQuestion, ans: SubmittedAnswerInput): boolean {
  const mechanic = q.mechanic ?? 'choice';
  if (mechanic === 'anagram' && q.anagram && typeof ans.chosenLabel === 'string') {
    return ans.chosenLabel.trim().toUpperCase() === q.anagram.targetWord.toUpperCase();
  }
  if (mechanic === 'sequence' && q.sequencePuzzle && typeof ans.chosenLabel === 'string') {
    return ans.chosenLabel.trim() === q.sequencePuzzle.correctSequence.join(' → ');
  }
  if (mechanic === 'deduction' && q.deductionGrid && typeof ans.chosenLabel === 'string') {
    const expected = q.deductionGrid.rows
      .map((r) => `${r}: ${q.deductionGrid!.solution[r]}`)
      .join(' · ');
    return ans.chosenLabel.trim() === expected;
  }
  if (typeof ans.chosenText === 'string' && ans.chosenText.trim()) {
    const cleaned = ans.chosenText.trim().toLowerCase();
    const accepted = q.acceptedAnswers ?? [];
    const primaryOption = (q.options[q.correctIndex] ?? '').toLowerCase();
    return (
      accepted.some((a) => cleaned === a.toLowerCase() || cleaned.includes(a.toLowerCase())) ||
      (primaryOption.length > 0 && cleaned === primaryOption)
    );
  }
  if (typeof ans.chosenIndex === 'number' && Number.isInteger(ans.chosenIndex)) {
    return ans.chosenIndex === q.correctIndex;
  }
  return false;
}

function verifySubmittedAnswers(
  store: StoreData,
  answers: unknown,
  mode: ArenaGameMode,
): {
  verified: boolean;
  correctCount: number;
  totalCount: number;
  resultsGrid: boolean[];
  maxCombo: number;
  maxScoreCeiling: number;
  solvedQuestionIds: string[];
  missedQuestionIds: string[];
} | null {
  if (!Array.isArray(answers) || answers.length === 0) return null;
  const bounded = answers.slice(0, 100) as SubmittedAnswerInput[];
  let resolved = 0;
  let correctCount = 0;
  let combo = 0;
  let maxCombo = 0;
  let maxScoreCeiling = 0;
  const resultsGrid: boolean[] = [];
  const solvedQuestionIds: string[] = [];
  const missedQuestionIds: string[] = [];

  for (const item of bounded) {
    if (!item || typeof item.questionId !== 'string') return null;
    const q = findQuestionInStore(store, item.questionId);
    if (!q) return null;
    resolved += 1;
    const isCorrect = gradeSubmittedQuestion(q, item);
    resultsGrid.push(isCorrect);
    if (isCorrect) {
      correctCount += 1;
      combo += 1;
      if (combo > maxCombo) maxCombo = combo;
      solvedQuestionIds.push(q.id);
      const mult =
        mode === 'standard'
          ? combo >= 3
            ? 1.5
            : combo === 2
              ? 1.25
              : 1
          : 1 + Math.min(1.5, Math.floor(combo / 2) * 0.25);
      maxScoreCeiling += Math.round(q.points * mult);
    } else {
      combo = 0;
      missedQuestionIds.push(q.id);
    }
  }

  if (resolved !== bounded.length) return null;
  const speedAllowance = mode === 'standard' && correctCount > 0 ? bounded.length * 45 : 0;
  return {
    verified: true,
    correctCount,
    totalCount: bounded.length,
    resultsGrid,
    maxCombo,
    maxScoreCeiling: Math.min(5000, maxScoreCeiling + speedAllowance),
    solvedQuestionIds,
    missedQuestionIds,
  };
}

function calculateEloDelta(ratingA: number, ratingB: number, outcomeA: 1 | 0.5 | 0, k = 32): number {
  const expectedA = 1 / (1 + 10 ** ((ratingB - ratingA) / 400));
  return Math.round(k * (outcomeA - expectedA));
}

const STREAK_TITLE_TIERS: { days: number; title: string }[] = [
  { days: 3, title: 'Cadence Seeker' },
  { days: 7, title: 'Weekly Tactician' },
  { days: 14, title: 'Fortnight Polymath' },
  { days: 30, title: 'Grandmaster Constant' },
];

function computeTitlesForStreak(bestStreak: number): string[] {
  return STREAK_TITLE_TIERS.filter((tier) => bestStreak >= tier.days).map((tier) => tier.title);
}

function syncStreakMilestones(player: PlayerProfile, awardShieldOnNew = true): void {
  const unlocked = new Set(player.unlockedTitles ?? []);
  const claimed = new Set(player.claimedStreakMilestones ?? []);
  for (const tier of STREAK_TITLE_TIERS) {
    if (player.bestStreak >= tier.days) {
      unlocked.add(tier.title);
      if (awardShieldOnNew && !claimed.has(tier.days)) {
        claimed.add(tier.days);
        if (player.streakShields < 5) {
          player.streakShields += 1;
        }
      }
    }
  }
  player.unlockedTitles = Array.from(unlocked);
  player.claimedStreakMilestones = Array.from(claimed);
  if (!player.equippedTitle && player.unlockedTitles.length > 0) {
    player.equippedTitle = player.unlockedTitles[player.unlockedTitles.length - 1];
  }
}

function evaluateBadges(player: PlayerProfile, lastAttempt?: AttemptRecord): string[] {
  const badges = new Set(player.unlockedBadges);
  if (player.gamesPlayed >= 1 || player.solvedDailyIds.length >= 1) badges.add('first-solve');
  if (player.bestStreak >= 3) badges.add('daily-streak-3');
  if (player.iqIndex >= 130) badges.add('iq-130');
  if (player.englishAccuracy >= 85 && player.gamesPlayed >= 1) badges.add('english-purist');
  if (lastAttempt && lastAttempt.totalCount >= 5 && lastAttempt.correctCount === lastAttempt.totalCount) {
    badges.add('perfect-round');
  }
  if (player.duelsWon >= 1) badges.add('duel-victor');
  if (player.survivalBestStreak >= 10) badges.add('survival-10');
  if (player.streakShields >= 1) badges.add('shield-keeper');
  if (player.referralCount >= 1) badges.add('ambassador');
  if (player.rankedMatchesPlayed >= 1) badges.add('ranked-debut');
  if (player.eloRating >= 1300) badges.add('gold-division');
  if (player.squadId) badges.add('squad-founder');
  if (lastAttempt && lastAttempt.packId === 'pack-tactile-lab' && lastAttempt.correctCount >= 4) {
    badges.add('tactile-master');
  }
  return Array.from(badges);
}

function getSortedSquads(store: StoreData): Squad[] {
  return Object.values(store.squads).sort((a, b) => b.weeklyPoints - a.weeklyPoints);
}

function getSortedSquadWars(store: StoreData): SquadWar[] {
  return Object.values(store.squadWars).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

function appendSquadSystemLog(
  store: StoreData,
  squadId: string | undefined,
  actor: Pick<PlayerProfile, 'id' | 'handle' | 'displayName' | 'avatarId'>,
  text: string,
): void {
  if (!squadId) return;
  const squad = store.squads[squadId];
  if (!squad) return;
  const pinnedMsgs = squad.messages.filter((m) => m.pinned);
  const unpinnedMsgs = squad.messages.filter((m) => !m.pinned);
  const logEntry: SquadMessage = {
    id: `sqlog-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    playerId: actor.id,
    handle: actor.handle,
    displayName: actor.displayName,
    avatarId: actor.avatarId,
    text,
    kind: 'system',
    createdAt: new Date().toISOString(),
  };
  squad.messages = [...pinnedMsgs, logEntry, ...unpinnedMsgs].slice(0, 40);
  store.squads[squad.id] = squad;
}

function recordSquadWarContribution(
  store: StoreData,
  player: PlayerProfile,
  packId: string,
  score: number,
  timeSeconds: number,
): void {
  if (!player.squadId) return;
  const nowIso = new Date().toISOString();
  for (const war of Object.values(store.squadWars)) {
    if (war.status !== 'active' || war.packId !== packId) continue;
    const isChallenger = war.challengerSquadId === player.squadId;
    const isDefender = war.defenderSquadId === player.squadId;
    if (!isChallenger && !isDefender) continue;

    const runs = isChallenger ? war.challengerRuns : war.defenderRuns;
    const existing = runs.find((r) => r.playerId === player.id);
    let loggedImprovement = false;
    if (!existing) {
      runs.push({
        playerId: player.id,
        handle: player.handle,
        displayName: player.displayName,
        score,
        timeSeconds,
        completedAt: nowIso,
      });
      loggedImprovement = true;
    } else if (score > existing.score || (score === existing.score && timeSeconds < existing.timeSeconds)) {
      existing.score = score;
      existing.timeSeconds = timeSeconds;
      existing.completedAt = nowIso;
      loggedImprovement = true;
    }
    war.challengerTotal = war.challengerRuns.reduce((acc, r) => acc + r.score, 0);
    war.defenderTotal = war.defenderRuns.reduce((acc, r) => acc + r.score, 0);
    store.squadWars[war.id] = war;

    if (loggedImprovement) {
      appendSquadSystemLog(
        store,
        player.squadId,
        player,
        `Logged ${score} pts (${timeSeconds}s) in Squad War ${war.code} (${war.packTitle}).`,
      );
    }
  }
}

function addSquadContribution(store: StoreData, player: PlayerProfile, pointsDelta: number, winsDelta = 0): void {
  if (!player.squadId) return;
  const squad = store.squads[player.squadId];
  if (!squad) return;
  squad.weeklyPoints += Math.max(0, pointsDelta);
  squad.totalWins += Math.max(0, winsDelta);
  store.squads[squad.id] = squad;
}

function removePlayerFromCurrentSquad(store: StoreData, player: PlayerProfile): void {
  if (!player.squadId) return;
  const oldSquad = store.squads[player.squadId];
  if (oldSquad) {
    oldSquad.memberIds = oldSquad.memberIds.filter((id) => id !== player.id);
    if (oldSquad.memberIds.length === 0) {
      delete store.squads[oldSquad.id];
    } else {
      if (oldSquad.captainId === player.id) {
        oldSquad.captainId = oldSquad.memberIds[0];
      }
      store.squads[oldSquad.id] = oldSquad;
    }
  }
  player.squadId = undefined;
}

function createDefaultPlayer(playerId: string): PlayerProfile {
  const suffix = playerId.slice(-4).toLowerCase().replace(/[^a-z0-9]/g, '7');
  return {
    id: playerId,
    handle: `player_${suffix || '01'}`,
    displayName: 'New Challenger',
    bio: 'Ready for daily riddles, IQ matrices, and live duels.',
    avatarId: 'scholar',
    favoriteDiscipline: 'mixed',
    totalPoints: 0,
    iqIndex: 112,
    englishAccuracy: 80,
    currentStreak: 0,
    bestStreak: 0,
    streakShields: 1,
    solveHistoryDates: [],
    survivalBestScore: 0,
    survivalBestStreak: 0,
    blitzBestScore: 0,
    gamesPlayed: 0,
    totalCorrect: 0,
    totalAnswered: 0,
    duelsWon: 0,
    duelsPlayed: 0,
    eloRating: 1200,
    rankedMatchesPlayed: 0,
    rankedWins: 0,
    referralCount: 0,
    solvedDailyIds: [],
    missedQuestionIds: [],
    unlockedBadges: [],
    unlockedTitles: [],
    claimedStreakMilestones: [],
    friendIds: ['player-claire'],
    savedQuestionIds: [],
    disciplineStats: {
      riddlesCorrect: 0,
      riddlesTotal: 0,
      iqCorrect: 0,
      iqTotal: 0,
      englishCorrect: 0,
      englishTotal: 0,
    },
    recentAttempts: [],
    hasPasskey: false,
    joinedAt: new Date().toISOString(),
  };
}

function getSortedLeaderboard(store: StoreData): PlayerProfile[] {
  return Object.values(store.players).sort((a, b) => b.totalPoints - a.totalPoints);
}

function sanitizeVisualMatrix(raw: unknown): VisualMatrixData | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const candidate = raw as { grid?: unknown; optionVisuals?: unknown };
  if (!Array.isArray(candidate.grid) || candidate.grid.length !== 9) return undefined;
  if (!Array.isArray(candidate.optionVisuals) || candidate.optionVisuals.length !== 4) return undefined;

  const validShapes = ['circle', 'triangle', 'square', 'diamond', 'hexagon'];
  const validFills = ['solid', 'outline', 'striped'];

  const cleanCell = (cell: unknown): MatrixShapeCell | null => {
    if (cell === null) return null;
    if (!cell || typeof cell !== 'object') return null;
    const c = cell as Record<string, unknown>;
    const shape = validShapes.includes(String(c.shape)) ? (c.shape as MatrixShapeCell['shape']) : 'circle';
    const fill = validFills.includes(String(c.fill)) ? (c.fill as MatrixShapeCell['fill']) : 'outline';
    const rotation = Number.isFinite(Number(c.rotation)) ? Number(c.rotation) % 360 : 0;
    const count = Math.max(1, Math.min(3, Math.round(Number(c.count) || 1)));
    return {
      shape,
      fill,
      rotation,
      count,
      dotCenter: Boolean(c.dotCenter),
    };
  };

  const grid = candidate.grid.map((cell, idx) => (idx === 8 ? null : cleanCell(cell)));
  const optionVisuals: MatrixShapeCell[] = candidate.optionVisuals.map(
    (cell): MatrixShapeCell =>
      cleanCell(cell) ?? {
        shape: 'circle',
        fill: 'outline',
        rotation: 0,
        count: 1,
        dotCenter: false,
      },
  );

  return { grid, optionVisuals };
}

function sanitizeAnagramPuzzle(raw: unknown): AnagramPuzzleData | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const candidate = raw as { targetWord?: unknown; scrambledLetters?: unknown };
  const targetWord = String(candidate.targetWord ?? '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 12);
  if (targetWord.length < 3) return undefined;

  let scrambledLetters = Array.isArray(candidate.scrambledLetters)
    ? candidate.scrambledLetters
        .map((ch) => String(ch ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 1))
        .filter(Boolean)
        .slice(0, 15)
    : [];

  if (scrambledLetters.length < targetWord.length) {
    scrambledLetters = targetWord.split('');
    for (let i = scrambledLetters.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [scrambledLetters[i], scrambledLetters[j]] = [scrambledLetters[j], scrambledLetters[i]];
    }
  } else {
    const pool = [...scrambledLetters];
    for (const ch of targetWord) {
      const idx = pool.indexOf(ch);
      if (idx === -1) {
        scrambledLetters.push(ch);
      } else {
        pool.splice(idx, 1);
      }
    }
    scrambledLetters = scrambledLetters.slice(0, 15);
  }

  return { targetWord, scrambledLetters };
}

function sanitizeSequencePuzzle(raw: unknown): SequencePuzzleData | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const candidate = raw as {
    fixedItems?: unknown;
    correctSequence?: unknown;
    tilePool?: unknown;
  };
  const fixedItems = Array.isArray(candidate.fixedItems)
    ? candidate.fixedItems.map((x) => String(x ?? '').trim().slice(0, 24)).filter(Boolean).slice(0, 6)
    : [];
  const correctSequence = Array.isArray(candidate.correctSequence)
    ? candidate.correctSequence.map((x) => String(x ?? '').trim().slice(0, 24)).filter(Boolean).slice(0, 4)
    : [];
  if (fixedItems.length < 1 || correctSequence.length < 1) return undefined;

  let tilePool = Array.isArray(candidate.tilePool)
    ? candidate.tilePool.map((x) => String(x ?? '').trim().slice(0, 24)).filter(Boolean).slice(0, 8)
    : [];
  if (tilePool.length < correctSequence.length) {
    tilePool = [...correctSequence];
  } else {
    const poolCheck = [...tilePool];
    for (const item of correctSequence) {
      const idx = poolCheck.indexOf(item);
      if (idx === -1) {
        tilePool.push(item);
      } else {
        poolCheck.splice(idx, 1);
      }
    }
    tilePool = tilePool.slice(0, 8);
  }

  return { fixedItems, tilePool, correctSequence };
}

function sanitizeDeductionGrid(raw: unknown): DeductionGridData | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const candidate = raw as {
    rows?: unknown;
    cols?: unknown;
    clues?: unknown;
    solution?: unknown;
  };
  const rows = Array.isArray(candidate.rows)
    ? Array.from(
        new Set(candidate.rows.map((x) => String(x ?? '').trim().slice(0, 28)).filter(Boolean)),
      ).slice(0, 4)
    : [];
  const cols = Array.isArray(candidate.cols)
    ? Array.from(
        new Set(candidate.cols.map((x) => String(x ?? '').trim().slice(0, 28)).filter(Boolean)),
      ).slice(0, 4)
    : [];
  if (rows.length < 2 || rows.length !== cols.length) return undefined;

  const clues = Array.isArray(candidate.clues)
    ? candidate.clues.map((x) => String(x ?? '').trim().slice(0, 160)).filter(Boolean).slice(0, 6)
    : [];
  if (clues.length < 1) return undefined;

  if (!candidate.solution || typeof candidate.solution !== 'object') return undefined;
  const rawSol = candidate.solution as Record<string, unknown>;
  const solution: Record<string, string> = {};
  const usedCols = new Set<string>();
  for (const r of rows) {
    const chosenCol = String(rawSol[r] ?? '').trim();
    if (!chosenCol || !cols.includes(chosenCol) || usedCols.has(chosenCol)) {
      return undefined;
    }
    usedCols.add(chosenCol);
    solution[r] = chosenCol;
  }

  return { rows, cols, clues, solution };
}

function buildAllowedOriginSet(): Set<string> {
  const allowed = new Set<string>();
  const rawList = [process.env.ALLOWED_ORIGINS, process.env.CORS_ORIGIN, process.env.APP_URL]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .join(',');
  for (const entry of rawList.split(',')) {
    const trimmed = entry.trim();
    if (!trimmed || trimmed === 'MY_APP_URL') continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        allowed.add(parsed.origin);
      }
    } catch {
      // ignore invalid origin entries
    }
  }
  return allowed;
}

const ALLOWED_ORIGINS = buildAllowedOriginSet();

function isOriginAllowed(
  originHeader: string | undefined,
  hostHeader: string | undefined,
  forwardedHostHeader: string | string[] | undefined,
): boolean {
  if (!originHeader) return true;
  let parsed: URL;
  try {
    parsed = new URL(originHeader);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  if (ALLOWED_ORIGINS.has(parsed.origin)) return true;

  const forwardedHost = Array.isArray(forwardedHostHeader)
    ? forwardedHostHeader[0]
    : forwardedHostHeader;
  const candidateHost = (forwardedHost || hostHeader || '').split(',')[0]?.trim().toLowerCase();
  if (candidateHost && parsed.host.toLowerCase() === candidateHost) {
    return true;
  }
  if (
    process.env.NODE_ENV !== 'production' &&
    ALLOWED_ORIGINS.size === 0 &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
  ) {
    return true;
  }
  return false;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      if (!isOriginAllowed(origin, req.headers.host, req.headers['x-forwarded-host'])) {
        res.status(403).json({ error: 'Origin not allowed.' });
        return;
      }
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  const store = loadStore();

  // In-memory authoritative Live WebSocket Duel Rooms
  const liveRooms: Record<string, LiveDuelRoom> = {};
  const roomSockets = new Map<string, Set<WebSocket>>();
  const socketMeta = new Map<WebSocket, { roomCode: string; playerId: string }>();
  const roomBotTimers = new Map<string, ReturnType<typeof setTimeout>[]>();
  const roomCountdownTimers = new Map<string, ReturnType<typeof setInterval>>();

  const clearRoomCountdownTimer = (roomCode: string) => {
    const timer = roomCountdownTimers.get(roomCode);
    if (timer) {
      clearInterval(timer);
      roomCountdownTimers.delete(roomCode);
    }
  };

  const broadcastRoomState = (roomCode: string) => {
    const room = liveRooms[roomCode];
    if (!room) return;
    const clients = roomSockets.get(roomCode);
    if (!clients) return;
    const payload = JSON.stringify({ type: 'room:state', room });
    for (const client of clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  };

  const broadcastRoomEvent = (roomCode: string, eventPayload: Record<string, unknown>) => {
    const clients = roomSockets.get(roomCode);
    if (!clients) return;
    const raw = JSON.stringify(eventPayload);
    for (const client of clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(raw);
      }
    }
  };

  const clearRoomBotTimers = (roomCode: string) => {
    const timers = roomBotTimers.get(roomCode);
    if (timers) {
      timers.forEach((t) => clearTimeout(t));
      roomBotTimers.delete(roomCode);
    }
  };

  const getPackQuestions = (packId: string): QuizQuestion[] => {
    const builtIn = BUILT_IN_PACKS.find((p) => p.id === packId);
    if (builtIn && builtIn.questions.length > 0) {
      return builtIn.questions as QuizQuestion[];
    }
    const custom = store.customPacks.find((p) => p.id === packId);
    if (custom && custom.questions.length > 0) {
      return custom.questions;
    }
    const daily = [...store.aiDailyEditions, ...DAILY_EDITIONS].find((d) => d.packId === packId);
    if (daily) {
      return [daily.question as QuizQuestion];
    }
    return [];
  };

  const getPackQuestionPoints = (packId: string): number[] => {
    const qs = getPackQuestions(packId);
    if (qs.length > 0) {
      return qs.map((q) => q.points || 150);
    }
    return [150, 150, 150, 150, 150];
  };

  const finalizeRoomIfAllFinished = (roomCode: string) => {
    const currentRoom = liveRooms[roomCode];
    if (!currentRoom || currentRoom.status !== 'active') return;
    const connectedParticipants = currentRoom.participants.filter((item) => item.connected);
    const allFinished =
      connectedParticipants.length > 0 && connectedParticipants.every((item) => item.finished);
    if (!allFinished) return;

    clearRoomBotTimers(roomCode);
    currentRoom.status = 'finished';
    const sorted = [...currentRoom.participants].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return (a.finishTimeMs ?? 999999) - (b.finishTimeMs ?? 999999);
    });
    if (sorted.length >= 2 && sorted[0].score === sorted[1].score && sorted[0].finishTimeMs === sorted[1].finishTimeMs) {
      currentRoom.winnerId = 'tie';
    } else if (sorted.length >= 1) {
      currentRoom.winnerId = sorted[0].playerId;
      const winProfile = !sorted[0].isBot ? store.players[sorted[0].playerId] : undefined;
      if (winProfile && currentRoom.participants.length >= 2) {
        winProfile.duelsWon += 1;
        winProfile.duelsPlayed += 1;
        winProfile.totalPoints += 150;
        addSquadContribution(store, winProfile, 150, 1);
        if (!winProfile.unlockedBadges.includes('live-duel-winner')) {
          winProfile.unlockedBadges.push('live-duel-winner');
        }
        store.players[winProfile.id] = winProfile;
      }
      if (currentRoom.mode === 'party' && currentRoom.participants.length >= 3) {
        sorted.slice(0, 3).forEach((podiumFinisher) => {
          if (podiumFinisher.isBot) return;
          const prof = store.players[podiumFinisher.playerId];
          if (prof) {
            if (!prof.unlockedBadges.includes('party-podium')) {
              prof.unlockedBadges.push('party-podium');
            }
            if (podiumFinisher.playerId !== sorted[0].playerId) {
              prof.totalPoints += 75;
              addSquadContribution(store, prof, 75, 0);
            }
            store.players[prof.id] = prof;
          }
        });
      }
    }

    const hasBot = currentRoom.participants.some((item) => item.isBot);
    if (currentRoom.isRanked && !hasBot && currentRoom.participants.length === 2 && !currentRoom.eloDeltaByPlayer) {
      const pA = store.players[sorted[0].playerId] ?? createDefaultPlayer(sorted[0].playerId);
      const pB = store.players[sorted[1].playerId] ?? createDefaultPlayer(sorted[1].playerId);
      const outcomeA: 1 | 0.5 = currentRoom.winnerId === 'tie' ? 0.5 : 1;
      const outcomeB: 0 | 0.5 = currentRoom.winnerId === 'tie' ? 0.5 : 0;
      const deltaA = calculateEloDelta(pA.eloRating, pB.eloRating, outcomeA, 32);
      const deltaB = calculateEloDelta(pB.eloRating, pA.eloRating, outcomeB, 32);

      pA.eloRating = Math.max(800, pA.eloRating + deltaA);
      pB.eloRating = Math.max(800, pB.eloRating + deltaB);
      pA.rankedMatchesPlayed += 1;
      pB.rankedMatchesPlayed += 1;
      if (outcomeA === 1) {
        pA.rankedWins += 1;
      }
      pA.unlockedBadges = evaluateBadges(pA);
      pB.unlockedBadges = evaluateBadges(pB);
      store.players[pA.id] = pA;
      store.players[pB.id] = pB;
      currentRoom.eloDeltaByPlayer = {
        [pA.id]: deltaA,
        [pB.id]: deltaB,
      };
    }
    saveStore(store);
  };

  const startBotSimulationsForRoom = (roomCode: string) => {
    clearRoomBotTimers(roomCode);
    const room = liveRooms[roomCode];
    if (!room || room.status !== 'active') return;
    const bots = room.participants.filter((p) => p.isBot);
    if (bots.length === 0) return;

    const pointsPerQ = getPackQuestionPoints(room.packId);
    const roundSnapshot = room.roundNumber;
    const timers: ReturnType<typeof setTimeout>[] = [];

    for (const bot of bots) {
      const tier = bot.botTier ?? 'tactician';
      const accuracy = tier === 'grandmaster' ? 0.92 : tier === 'tactician' ? 0.8 : 0.65;
      const minMs = tier === 'grandmaster' ? 1400 : tier === 'tactician' ? 2200 : 3200;
      const maxMs = tier === 'grandmaster' ? 2400 : tier === 'tactician' ? 3600 : 4800;

      let cumulativeDelay = 0;
      pointsPerQ.forEach((pts, qIdx) => {
        const stepDelay = minMs + Math.floor(Math.random() * (maxMs - minMs));
        cumulativeDelay += stepDelay;
        const timer = setTimeout(() => {
          const activeRoom = liveRooms[roomCode];
          if (!activeRoom || activeRoom.status !== 'active' || activeRoom.roundNumber !== roundSnapshot) {
            return;
          }
          const targetBot = activeRoom.participants.find((item) => item.playerId === bot.playerId);
          if (!targetBot || targetBot.finished) return;

          const hit = Math.random() < accuracy;
          targetBot.currentIndex = qIdx + 1;
          targetBot.resultsGrid = [...targetBot.resultsGrid, hit];
          if (hit) {
            targetBot.correctCount += 1;
            targetBot.score += pts;
          }
          if (qIdx + 1 >= pointsPerQ.length) {
            targetBot.finished = true;
            targetBot.finishTimeMs = activeRoom.startedAt ? Date.now() - activeRoom.startedAt : cumulativeDelay;
            broadcastRoomEvent(roomCode, {
              type: 'room:reaction',
              event: {
                id: `react-bot-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
                playerId: targetBot.playerId,
                handle: targetBot.handle,
                displayName: targetBot.displayName,
                reaction: targetBot.correctCount >= Math.ceil(pointsPerQ.length * 0.8) ? 'brain' : 'gg',
                createdAt: Date.now(),
              },
            });
          }
          finalizeRoomIfAllFinished(roomCode);
          broadcastRoomState(roomCode);
        }, cumulativeDelay);
        timers.push(timer);
      });
    }

    roomBotTimers.set(roomCode, timers);
  };

  // --- REST API ---
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, mode: 'witcraft-api' });
  });

  app.get('/api/bootstrap', (req, res) => {
    const rawId = typeof req.query.playerId === 'string' ? req.query.playerId.trim() : '';
    const bearerId = verifySessionToken(extractBearerToken(req.headers.authorization));
    let playerId =
      rawId && /^[a-zA-Z0-9_-]{4,64}$/.test(rawId)
        ? rawId
        : `player-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;

    const isProtectedAccount =
      SEEDED_PLAYER_IDS.has(playerId) || Boolean(store.authCredentials[playerId]);
    if (isProtectedAccount && bearerId !== playerId) {
      playerId =
        bearerId && store.players[bearerId]
          ? bearerId
          : `player-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
    }

    if (!store.players[playerId]) {
      store.players[playerId] = createDefaultPlayer(playerId);
      saveStore(store);
    }

    const dailySolveRate = store.dailyAttemptsCount > 0
      ? Math.round((store.dailySolvesCount / store.dailyAttemptsCount) * 100)
      : 68;
    const dailyAvgSeconds = store.dailySolvesCount > 0
      ? Math.round(store.dailyTotalSeconds / store.dailySolvesCount)
      : 34;

    const duels = Object.values(store.duels).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    res.json({
      currentPlayer: store.players[playerId],
      sessionToken: signSessionToken(playerId),
      leaderboard: getSortedLeaderboard(store),
      duels,
      customPacks: store.customPacks,
      aiDailyEditions: store.aiDailyEditions,
      packStats: store.packStats,
      tournament: store.tournament,
      squads: getSortedSquads(store),
      squadWars: getSortedSquadWars(store),
      dailySolveRate,
      dailyAvgSeconds,
    });
  });

  // --- Rival Squads / Study Clubs ---
  app.post('/api/squads', (req, res) => {
    const { playerId: bodyPlayerId, name, motto, discipline } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;
    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Provide a squad name of at least 2 characters.' });
      return;
    }
    const player = store.players[playerId] ?? createDefaultPlayer(playerId);
    removePlayerFromCurrentSquad(store, player);

    const existingCodes: Record<string, unknown> = {};
    for (const s of Object.values(store.squads)) existingCodes[s.code] = true;
    const code = generateCode('SQD', existingCodes);
    const id = `squad-${Date.now().toString(36)}`;
    const validDiscipline: Discipline = ['riddles', 'iq', 'english', 'mixed'].includes(discipline)
      ? discipline
      : 'mixed';

    const newSquad: Squad = {
      id,
      code,
      name: name.trim().slice(0, 42),
      motto:
        typeof motto === 'string' && motto.trim()
          ? motto.trim().slice(0, 120)
          : 'Solving daily riddles, IQ matrices, and live gauntlets together.',
      discipline: validDiscipline,
      captainId: player.id,
      memberIds: [player.id],
      weeklyPoints: Math.min(2000, player.totalPoints),
      totalWins: player.duelsWon,
      messages: [
        {
          id: `sqmsg-${Date.now().toString(36)}`,
          playerId: player.id,
          handle: player.handle,
          displayName: player.displayName,
          avatarId: player.avatarId,
          text: `Founded ${name.trim().slice(0, 42)}! Share code ${code} to recruit up to 10 challengers.`,
          createdAt: new Date().toISOString(),
        },
      ],
      createdAt: new Date().toISOString(),
    };

    store.squads[id] = newSquad;
    player.squadId = id;
    player.unlockedBadges = evaluateBadges(player);
    store.players[playerId] = player;
    saveStore(store);

    res.json({
      squad: newSquad,
      player,
      squads: getSortedSquads(store),
      leaderboard: getSortedLeaderboard(store),
    });
  });

  app.post('/api/squads/join', (req, res) => {
    const { playerId: bodyPlayerId, code } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;
    if (typeof code !== 'string' || !code.trim()) {
      res.status(400).json({ error: 'Enter a valid squad invite code.' });
      return;
    }
    const cleanCode = code.trim().toUpperCase();
    const target = Object.values(store.squads).find((s) => s.code.toUpperCase() === cleanCode);
    if (!target) {
      res.status(404).json({ error: `No Study Squad found for code "${cleanCode}".` });
      return;
    }
    if (target.memberIds.length >= 10 && !target.memberIds.includes(playerId)) {
      res.status(400).json({ error: 'This squad is at maximum capacity (10/10 members).' });
      return;
    }

    const player = store.players[playerId] ?? createDefaultPlayer(playerId);
    if (player.squadId !== target.id) {
      removePlayerFromCurrentSquad(store, player);
      if (!target.memberIds.includes(player.id)) {
        target.memberIds.push(player.id);
      }
      store.squads[target.id] = target;
      player.squadId = target.id;
      appendSquadSystemLog(store, target.id, player, `Joined ${target.name} via invite code ${target.code}.`);
    }
    player.unlockedBadges = evaluateBadges(player);
    store.players[playerId] = player;
    saveStore(store);

    res.json({
      squad: target,
      player,
      squads: getSortedSquads(store),
      leaderboard: getSortedLeaderboard(store),
    });
  });

  app.post('/api/squads/leave', (req, res) => {
    const { playerId: bodyPlayerId } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;
    const player = store.players[playerId] ?? createDefaultPlayer(playerId);
    removePlayerFromCurrentSquad(store, player);
    store.players[playerId] = player;
    saveStore(store);
    res.json({
      player,
      squads: getSortedSquads(store),
      leaderboard: getSortedLeaderboard(store),
    });
  });

  app.post('/api/squads/:squadId/messages', (req, res) => {
    const { playerId: bodyPlayerId, text } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;
    const squad = store.squads[req.params.squadId];
    if (!squad) {
      res.status(404).json({ error: 'Squad not found.' });
      return;
    }
    if (!squad.memberIds.includes(playerId)) {
      res.status(403).json({ error: 'Join this squad to post on the squad wall.' });
      return;
    }
    if (typeof text !== 'string' || text.trim().length < 2) {
      res.status(400).json({ error: 'Write at least 2 characters.' });
      return;
    }
    const player = store.players[playerId] ?? createDefaultPlayer(playerId);
    const msg: SquadMessage = {
      id: `sqmsg-${Date.now().toString(36)}`,
      playerId: player.id,
      handle: player.handle,
      displayName: player.displayName,
      avatarId: player.avatarId,
      text: text.trim().slice(0, 240),
      kind: 'note',
      createdAt: new Date().toISOString(),
    };
    const pinned = squad.messages.filter((m) => m.pinned);
    const unpinned = squad.messages.filter((m) => !m.pinned);
    squad.messages = [...pinned, msg, ...unpinned].slice(0, 40);
    store.squads[squad.id] = squad;
    saveStore(store);
    res.json({ squad, squads: getSortedSquads(store) });
  });

  app.post('/api/squads/:squadId/messages/:msgId/pin', (req, res) => {
    const { playerId: bodyPlayerId } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;
    const squad = store.squads[req.params.squadId];
    if (!squad) {
      res.status(404).json({ error: 'Squad not found.' });
      return;
    }
    if (squad.captainId !== playerId) {
      res.status(403).json({ error: 'Only the Squad Captain can pin or unpin strategy notes.' });
      return;
    }
    const targetMsg = squad.messages.find((m) => m.id === req.params.msgId);
    if (!targetMsg) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    const willPin = !targetMsg.pinned;
    squad.messages = squad.messages.map((m) => {
      if (m.id === targetMsg.id) {
        return { ...m, pinned: willPin };
      }
      return willPin ? { ...m, pinned: false } : m;
    });
    store.squads[squad.id] = squad;
    saveStore(store);
    res.json({ squad, squads: getSortedSquads(store) });
  });

  app.post('/api/squad-wars', (req, res) => {
    const { playerId: bodyPlayerId, targetSquadId, packId, packTitle } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;
    if (typeof targetSquadId !== 'string' || typeof packId !== 'string') {
      res.status(400).json({ error: 'Missing Squad War parameters.' });
      return;
    }
    const player = store.players[playerId];
    const mySquad = player?.squadId ? store.squads[player.squadId] : undefined;
    const rivalSquad = store.squads[targetSquadId];
    if (!mySquad) {
      res.status(400).json({ error: 'Join or found a Study Squad before declaring a Squad War.' });
      return;
    }
    if (!rivalSquad || rivalSquad.id === mySquad.id) {
      res.status(400).json({ error: 'Select a valid rival Study Squad to challenge.' });
      return;
    }

    const existingActive = Object.values(store.squadWars).find(
      (w) =>
        w.status === 'active' &&
        ((w.challengerSquadId === mySquad.id && w.defenderSquadId === rivalSquad.id) ||
          (w.challengerSquadId === rivalSquad.id && w.defenderSquadId === mySquad.id)),
    );
    if (existingActive) {
      res.status(400).json({ error: `Your squads already have an active war (${existingActive.code}).` });
      return;
    }

    const existingCodes: Record<string, unknown> = {};
    for (const w of Object.values(store.squadWars)) existingCodes[w.code] = true;
    const code = generateCode('WAR', existingCodes);
    const id = `war-${Date.now().toString(36)}`;
    const war: SquadWar = {
      id,
      code,
      packId,
      packTitle: typeof packTitle === 'string' && packTitle.trim() ? packTitle.trim() : packId,
      challengerSquadId: mySquad.id,
      challengerSquadName: mySquad.name,
      challengerSquadCode: mySquad.code,
      defenderSquadId: rivalSquad.id,
      defenderSquadName: rivalSquad.name,
      defenderSquadCode: rivalSquad.code,
      status: 'active',
      challengerRuns: [],
      defenderRuns: [],
      challengerTotal: 0,
      defenderTotal: 0,
      createdAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
    };
    store.squadWars[id] = war;
    appendSquadSystemLog(
      store,
      mySquad.id,
      player,
      `Declared 48h War ${war.code} vs ${rivalSquad.name} on ${war.packTitle}.`,
    );
    appendSquadSystemLog(
      store,
      rivalSquad.id,
      player,
      `Challenged by ${mySquad.name} in 48h War ${war.code} on ${war.packTitle}.`,
    );
    saveStore(store);
    res.json({ war, squadWars: getSortedSquadWars(store), squads: getSortedSquads(store) });
  });

  app.post('/api/squad-wars/:warId/resolve', (req, res) => {
    const { playerId: bodyPlayerId } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;
    const war = store.squadWars[req.params.warId];
    if (!war) {
      res.status(404).json({ error: 'Squad War not found.' });
      return;
    }
    if (war.status === 'completed') {
      res.json({ war, squadWars: getSortedSquadWars(store), squads: getSortedSquads(store) });
      return;
    }
    const player = store.players[playerId];
    if (
      !player?.squadId ||
      (player.squadId !== war.challengerSquadId && player.squadId !== war.defenderSquadId)
    ) {
      res.status(403).json({ error: 'Only members of competing squads can finalize this war.' });
      return;
    }
    if (war.challengerRuns.length === 0 || war.defenderRuns.length === 0) {
      res.status(400).json({ error: 'Both squads must log at least 1 run before finalizing the war.' });
      return;
    }

    war.status = 'completed';
    if (war.challengerTotal === war.defenderTotal) {
      war.winnerSquadId = 'tie';
      const sqA = store.squads[war.challengerSquadId];
      const sqB = store.squads[war.defenderSquadId];
      if (sqA) sqA.weeklyPoints += 200;
      if (sqB) sqB.weeklyPoints += 200;
      appendSquadSystemLog(store, war.challengerSquadId, player, `War ${war.code} ended in a tie (+200 weekly pts).`);
      appendSquadSystemLog(store, war.defenderSquadId, player, `War ${war.code} ended in a tie (+200 weekly pts).`);
    } else {
      const winnerId = war.challengerTotal > war.defenderTotal ? war.challengerSquadId : war.defenderSquadId;
      war.winnerSquadId = winnerId;
      const winSquad = store.squads[winnerId];
      if (winSquad) {
        winSquad.weeklyPoints += 500;
        winSquad.totalWins += 1;
        store.squads[winSquad.id] = winSquad;
      }
      const winningRuns =
        winnerId === war.challengerSquadId ? war.challengerRuns : war.defenderRuns;
      for (const run of winningRuns) {
        const p = store.players[run.playerId];
        if (p && !p.unlockedBadges.includes('war-champion')) {
          p.unlockedBadges.push('war-champion');
          store.players[p.id] = p;
        }
      }
      const winLabel = `${winSquad?.name ?? 'Winning squad'} won War ${war.code} (${war.challengerTotal}–${war.defenderTotal}) for +500 weekly pts!`;
      appendSquadSystemLog(store, war.challengerSquadId, player, winLabel);
      appendSquadSystemLog(store, war.defenderSquadId, player, winLabel);
    }

    store.squadWars[war.id] = war;
    saveStore(store);
    res.json({
      war,
      squadWars: getSortedSquadWars(store),
      squads: getSortedSquads(store),
      player: store.players[playerId],
      leaderboard: getSortedLeaderboard(store),
    });
  });

  // --- Cross-Device Account Sync ---
  app.post('/api/auth/set-passkey', (req, res) => {
    const { playerId: bodyPlayerId, handle, passkey } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;
    if (typeof passkey !== 'string' || passkey.trim().length < 4) {
      res.status(400).json({ error: 'Passkey must be at least 4 characters.' });
      return;
    }

    const player = store.players[playerId] ?? createDefaultPlayer(playerId);
    const desiredHandle = typeof handle === 'string' && handle.trim() ? sanitizeHandle(handle) : player.handle;

    const collision = Object.values(store.players).find(
      (p) => p.id !== playerId && p.handle.toLowerCase() === desiredHandle.toLowerCase(),
    );
    if (collision) {
      res.status(409).json({ error: `@${desiredHandle} is already claimed by another account.` });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasskey(passkey.trim(), salt);
    const syncToken = crypto.randomBytes(12).toString('hex');

    store.authCredentials[playerId] = { salt, hash, syncToken };
    player.handle = desiredHandle;
    player.hasPasskey = true;
    store.players[playerId] = player;
    saveStore(store);

    res.json({
      player,
      syncToken,
      sessionToken: signSessionToken(playerId),
      leaderboard: getSortedLeaderboard(store),
    });
  });

  app.post('/api/auth/signin', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute and try again.' });
      return;
    }
    const { handle, passkey } = req.body ?? {};
    if (typeof handle !== 'string' || typeof passkey !== 'string') {
      res.status(400).json({ error: 'Enter both handle and passkey.' });
      return;
    }
    const cleanHandle = sanitizeHandle(handle);
    const target = Object.values(store.players).find(
      (p) => p.handle.toLowerCase() === cleanHandle.toLowerCase(),
    );
    if (!target) {
      res.status(404).json({ error: `No account found for @${cleanHandle}.` });
      return;
    }
    const cred = store.authCredentials[target.id];
    if (!cred) {
      res.status(400).json({ error: 'This account does not have a Cross-Device Passkey enabled yet.' });
      return;
    }
    const incomingHash = hashPasskey(passkey.trim(), cred.salt);
    if (!safeEqualText(incomingHash, cred.hash)) {
      res.status(401).json({ error: 'Incorrect passkey.' });
      return;
    }

    res.json({
      player: target,
      syncToken: cred.syncToken,
      sessionToken: signSessionToken(target.id),
    });
  });

  app.post('/api/auth/sync-token', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkAuthRateLimit(clientIp)) {
      res.status(429).json({ error: 'Too many sync attempts. Please wait a minute.' });
      return;
    }
    const { handle, token } = req.body ?? {};
    if (typeof handle !== 'string' || typeof token !== 'string') {
      res.status(400).json({ error: 'Invalid sync link.' });
      return;
    }
    const target = Object.values(store.players).find(
      (p) => p.handle.toLowerCase() === handle.toLowerCase(),
    );
    const cred = target ? store.authCredentials[target.id] : undefined;
    if (!target || !cred || !safeEqualText(cred.syncToken, token)) {
      res.status(401).json({ error: 'Invalid or expired sync link.' });
      return;
    }
    res.json({
      player: target,
      sessionToken: signSessionToken(target.id),
    });
  });

  // --- Packs (Built-in + Community + Visual Matrices) ---
  app.get('/api/packs', (_req, res) => {
    res.json({ customPacks: store.customPacks });
  });

  app.post('/api/packs', (req, res) => {
    const { playerId: bodyPlayerId, title, subtitle, discipline, difficulty, remixedFromTitle, questions } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;
    if (
      typeof title !== 'string' ||
      !title.trim() ||
      !Array.isArray(questions) ||
      questions.length < 2 ||
      questions.length > 10
    ) {
      res.status(400).json({ error: 'Provide a pack title and 2–10 valid questions.' });
      return;
    }

    const player = store.players[playerId] ?? createDefaultPlayer(playerId);
    const validDiscipline: Discipline = ['riddles', 'iq', 'english', 'mixed'].includes(discipline)
      ? discipline
      : 'mixed';
    const validDifficulty: Difficulty = ['Standard', 'Advanced', 'Genius'].includes(difficulty)
      ? difficulty
      : 'Advanced';

    const cleanQuestions: QuizQuestion[] = [];
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (typeof q?.prompt !== 'string' || !q.prompt.trim()) {
        res.status(400).json({ error: `Question ${i + 1} needs a prompt.` });
        return;
      }

      const requestedMechanic: PuzzleMechanicType = ['anagram', 'sequence', 'deduction', 'choice'].includes(
        String(q?.mechanic),
      )
        ? (q.mechanic as PuzzleMechanicType)
        : 'choice';

      if (requestedMechanic === 'deduction') {
        const deductionGrid = sanitizeDeductionGrid(q.deductionGrid);
        if (!deductionGrid) {
          res.status(400).json({
            error: `Question ${i + 1}: configure equal rows/columns (2–4), at least 1 clue, and a unique match per row.`,
          });
          return;
        }
        const qDisc: 'riddles' | 'iq' | 'english' =
          validDiscipline === 'mixed'
            ? (['riddles', 'iq', 'english'].includes(q.discipline) ? q.discipline : 'iq')
            : validDiscipline;
        const summaryAnswer = deductionGrid.rows.map((r) => `${r}: ${deductionGrid.solution[r]}`).join(' · ');
        cleanQuestions.push({
          id: `cq-${Date.now().toString(36)}-${i}`,
          discipline: qDisc,
          mechanic: 'deduction',
          prompt: q.prompt.trim().slice(0, 300),
          context: `Logic Deduction Grid · @${player.handle}`,
          options: [summaryAnswer],
          correctIndex: 0,
          hints: typeof q.hint === 'string' && q.hint.trim() ? [q.hint.trim().slice(0, 180)] : undefined,
          explanation:
            typeof q.explanation === 'string' && q.explanation.trim()
              ? q.explanation.trim().slice(0, 280)
              : summaryAnswer,
          points: 110,
          deductionGrid,
        });
        continue;
      }

      if (requestedMechanic === 'anagram') {
        const anagram = sanitizeAnagramPuzzle(q.anagram);
        if (!anagram) {
          res.status(400).json({
            error: `Question ${i + 1}: enter a 3–12 letter target word for the anagram.`,
          });
          return;
        }
        const qDisc: 'riddles' | 'iq' | 'english' =
          validDiscipline === 'mixed'
            ? (['riddles', 'iq', 'english'].includes(q.discipline) ? q.discipline : 'english')
            : validDiscipline;
        cleanQuestions.push({
          id: `cq-${Date.now().toString(36)}-${i}`,
          discipline: qDisc,
          mechanic: 'anagram',
          prompt: q.prompt.trim().slice(0, 300),
          context: `Word Anagram · @${player.handle}`,
          options: [anagram.targetWord],
          correctIndex: 0,
          hints: typeof q.hint === 'string' && q.hint.trim() ? [q.hint.trim().slice(0, 180)] : undefined,
          explanation:
            typeof q.explanation === 'string' && q.explanation.trim()
              ? q.explanation.trim().slice(0, 280)
              : `Target word: ${anagram.targetWord}.`,
          points: 95,
          anagram,
        });
        continue;
      }

      if (requestedMechanic === 'sequence') {
        const sequencePuzzle = sanitizeSequencePuzzle(q.sequencePuzzle);
        if (!sequencePuzzle) {
          res.status(400).json({
            error: `Question ${i + 1}: provide starting pattern items and missing solution steps.`,
          });
          return;
        }
        const qDisc: 'riddles' | 'iq' | 'english' =
          validDiscipline === 'mixed'
            ? (['riddles', 'iq', 'english'].includes(q.discipline) ? q.discipline : 'iq')
            : validDiscipline;
        cleanQuestions.push({
          id: `cq-${Date.now().toString(36)}-${i}`,
          discipline: qDisc,
          mechanic: 'sequence',
          prompt: q.prompt.trim().slice(0, 300),
          context: `Sequence Builder · @${player.handle}`,
          options: [sequencePuzzle.correctSequence.join(' → ')],
          correctIndex: 0,
          hints: typeof q.hint === 'string' && q.hint.trim() ? [q.hint.trim().slice(0, 180)] : undefined,
          explanation:
            typeof q.explanation === 'string' && q.explanation.trim()
              ? q.explanation.trim().slice(0, 280)
              : `Correct order: ${sequencePuzzle.correctSequence.join(' → ')}.`,
          points: 100,
          sequencePuzzle,
        });
        continue;
      }

      if (!Array.isArray(q.options) || q.options.length < 2) {
        res.status(400).json({ error: `Question ${i + 1} is incomplete.` });
        return;
      }
      const cleanedOpts = q.options.map((o: unknown) => String(o ?? '').trim()).filter(Boolean).slice(0, 4);
      if (cleanedOpts.length < 2) {
        res.status(400).json({ error: `Question ${i + 1} needs at least 2 options.` });
        return;
      }
      const correctIdx = Math.max(0, Math.min(cleanedOpts.length - 1, Number(q.correctIndex) || 0));
      const visualMatrix = sanitizeVisualMatrix(q.visualMatrix);
      const qDisc: 'riddles' | 'iq' | 'english' = visualMatrix
        ? 'iq'
        : validDiscipline === 'mixed'
          ? (['riddles', 'iq', 'english'].includes(q.discipline) ? q.discipline : 'riddles')
          : validDiscipline;

      cleanQuestions.push({
        id: `cq-${Date.now().toString(36)}-${i}`,
        discipline: qDisc,
        mechanic: 'choice',
        prompt: q.prompt.trim().slice(0, 300),
        context: visualMatrix ? `Visual Matrix · @${player.handle}` : `Community Pack · @${player.handle}`,
        options: cleanedOpts,
        correctIndex: correctIdx,
        hints: typeof q.hint === 'string' && q.hint.trim() ? [q.hint.trim().slice(0, 180)] : undefined,
        explanation:
          typeof q.explanation === 'string' && q.explanation.trim()
            ? q.explanation.trim().slice(0, 280)
            : `Correct answer: ${cleanedOpts[correctIdx]}.`,
        points: visualMatrix ? 100 : 80,
        visualMatrix,
      });
    }

    const newPack: ChallengePack = {
      id: `pack-custom-${Date.now().toString(36)}`,
      title: title.trim().slice(0, 60),
      subtitle:
        typeof subtitle === 'string' && subtitle.trim()
          ? subtitle.trim().slice(0, 140)
          : `Authored by @${player.handle} · ${cleanQuestions.length} community challenges.`,
      discipline: validDiscipline,
      difficulty: validDifficulty,
      estimatedMinutes: Math.max(2, cleanQuestions.length),
      basePoints: cleanQuestions.reduce((sum, q) => sum + q.points, 0),
      authorHandle: player.handle,
      remixedFromTitle:
        typeof remixedFromTitle === 'string' && remixedFromTitle.trim()
          ? remixedFromTitle.trim().slice(0, 60)
          : undefined,
      isCustom: true,
      questions: cleanQuestions,
    };

    store.customPacks = [newPack, ...store.customPacks].slice(0, 50);
    store.packStats[newPack.id] = { upvoterIds: [player.id], playCount: 0, comments: [] };
    if (!player.unlockedBadges.includes('pack-creator')) {
      player.unlockedBadges.push('pack-creator');
    }
    store.players[playerId] = player;
    saveStore(store);

    res.json({
      pack: newPack,
      customPacks: store.customPacks,
      packStats: store.packStats,
      player,
    });
  });

  app.delete('/api/packs/:packId', (req, res) => {
    const packId = req.params.packId;
    const rawPlayerId =
      typeof req.body?.playerId === 'string'
        ? req.body.playerId
        : typeof req.query.playerId === 'string'
          ? req.query.playerId
          : '';
    const playerId = requireSessionPlayer(req, res, rawPlayerId || undefined);
    if (!playerId) return;
    if (!packId) {
      res.status(400).json({ error: 'Missing packId.' });
      return;
    }
    const target = store.customPacks.find((p) => p.id === packId);
    if (!target) {
      res.status(404).json({ error: 'Custom pack not found.' });
      return;
    }
    const player = store.players[playerId];
    if (!player || target.authorHandle !== player.handle) {
      res.status(403).json({ error: 'Only the pack author can delete this custom pack.' });
      return;
    }
    store.customPacks = store.customPacks.filter((p) => p.id !== packId);
    delete store.packStats[packId];
    saveStore(store);
    res.json({
      deletedPackId: packId,
      customPacks: store.customPacks,
      packStats: store.packStats,
    });
  });

  app.post('/api/packs/:packId/upvote', (req, res) => {
    const packId = req.params.packId;
    const { playerId: bodyPlayerId } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;
    if (!packId) {
      res.status(400).json({ error: 'Invalid upvote request.' });
      return;
    }
    const existing = store.packStats[packId] ?? { upvoterIds: [], playCount: 0, comments: [] };
    const hasVoted = existing.upvoterIds.includes(playerId);
    existing.upvoterIds = hasVoted
      ? existing.upvoterIds.filter((id) => id !== playerId)
      : [...existing.upvoterIds, playerId];
    store.packStats[packId] = existing;
    saveStore(store);
    res.json({ packStats: store.packStats, upvoted: !hasVoted });
  });

  app.post('/api/packs/:packId/comments', (req, res) => {
    const packId = req.params.packId;
    const { playerId: bodyPlayerId, text } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;
    if (typeof text !== 'string' || text.trim().length < 2) {
      res.status(400).json({ error: 'Write at least 2 characters to post a comment.' });
      return;
    }
    const player = store.players[playerId] ?? createDefaultPlayer(playerId);
    const existing = store.packStats[packId] ?? { upvoterIds: [], playCount: 0, comments: [] };
    const comment: PackComment = {
      id: `cmt-${Date.now().toString(36)}`,
      playerId: player.id,
      handle: player.handle,
      displayName: player.displayName,
      avatarId: player.avatarId,
      text: text.trim().slice(0, 240),
      createdAt: new Date().toISOString(),
    };
    existing.comments = [comment, ...existing.comments].slice(0, 30);
    store.packStats[packId] = existing;
    saveStore(store);
    res.json({ packStats: store.packStats, comment });
  });

  // --- Referrals & Streak Shields ---
  app.post('/api/referrals/claim', (req, res) => {
    const { playerId: bodyPlayerId, referrerHandle } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;
    if (typeof referrerHandle !== 'string') {
      res.status(400).json({ error: 'Invalid referral claim.' });
      return;
    }
    const player = store.players[playerId] ?? createDefaultPlayer(playerId);
    if (player.referredByHandle) {
      res.json({ player, claimed: false });
      return;
    }
    const cleanRef = sanitizeHandle(referrerHandle);
    const referrer = Object.values(store.players).find(
      (p) => p.id !== playerId && p.handle.toLowerCase() === cleanRef.toLowerCase(),
    );
    if (!referrer) {
      res.status(404).json({ error: 'Referrer handle not found.' });
      return;
    }
    player.referredByHandle = referrer.handle;
    store.players[playerId] = player;
    saveStore(store);
    res.json({ player, claimed: true });
  });

  app.post('/api/streak/use-shield', (req, res) => {
    const { playerId: bodyPlayerId } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;
    const player = store.players[playerId] ?? createDefaultPlayer(playerId);
    if (player.streakShields <= 0) {
      res.status(400).json({ error: 'No Streak Shields available. Earn one with a 5+ Survival streak or 600+ Blitz score!' });
      return;
    }
    const todayStr = new Date().toISOString().slice(0, 10);
    const yesterdayStr = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const targetDate = !player.solveHistoryDates.includes(todayStr) ? todayStr : yesterdayStr;
    if (!player.solveHistoryDates.includes(targetDate)) {
      player.solveHistoryDates = [targetDate, ...player.solveHistoryDates].slice(0, 90);
    }
    player.streakShields -= 1;
    player.currentStreak += 1;
    if (player.currentStreak > player.bestStreak) {
      player.bestStreak = player.currentStreak;
    }
    syncStreakMilestones(player, true);
    player.unlockedBadges = evaluateBadges(player);
    store.players[playerId] = player;
    saveStore(store);
    res.json({ player, leaderboard: getSortedLeaderboard(store) });
  });

  // --- Gemini AI Generation Endpoints ---
  app.post('/api/ai/generate-pack', async (req, res) => {
    const { playerId: bodyPlayerId, topic, discipline, difficulty } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets. Add GEMINI_API_KEY to enable AI challenge generation.',
      });
      return;
    }

    if (typeof topic !== 'string' || !topic.trim()) {
      res.status(400).json({ error: 'Please specify a topic for the AI challenge pack.' });
      return;
    }

    const validDiscipline: Discipline = ['riddles', 'iq', 'english', 'mixed'].includes(discipline)
      ? discipline
      : 'mixed';
    const validDifficulty: Difficulty = ['Standard', 'Advanced', 'Genius'].includes(difficulty)
      ? difficulty
      : 'Advanced';

    const player = store.players[playerId] ?? createDefaultPlayer(playerId);

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate a sharp, intellectually engaging 4-question WitCraft challenge pack on the topic: "${topic.trim().slice(0, 100)}". Discipline focus: ${validDiscipline}. Difficulty: ${validDifficulty}. Make every question clever, unambiguous, with 4 distinct options, 1 concise hint, and a crisp 1-2 sentence explanation.`,
        config: {
          systemInstruction:
            'You are the chief puzzle editor at WitCraft. Create clever, fair, zero-fluff riddles, logic deductions, and English mastery challenges.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              subtitle: { type: Type.STRING },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    prompt: { type: Type.STRING },
                    discipline: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    correctIndex: { type: Type.INTEGER },
                    hint: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ['prompt', 'options', 'correctIndex', 'explanation'],
                },
              },
            },
            required: ['title', 'subtitle', 'questions'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        title?: string;
        subtitle?: string;
        questions?: {
          prompt: string;
          discipline?: string;
          options: string[];
          correctIndex: number;
          hint?: string;
          explanation: string;
        }[];
      };

      if (!parsed.questions || parsed.questions.length < 2) {
        res.status(502).json({ error: 'AI returned an incomplete pack. Please try again.' });
        return;
      }

      const cleanQuestions: QuizQuestion[] = parsed.questions.slice(0, 5).map((q, idx) => {
        const opts = (q.options ?? []).slice(0, 4);
        while (opts.length < 4) opts.push(`Option ${opts.length + 1}`);
        const cIdx = Math.max(0, Math.min(3, Number(q.correctIndex) || 0));
        const qDisc: 'riddles' | 'iq' | 'english' =
          q.discipline === 'iq' || q.discipline === 'english' || q.discipline === 'riddles'
            ? q.discipline
            : validDiscipline === 'mixed'
              ? 'riddles'
              : validDiscipline;

        return {
          id: `aiq-${Date.now().toString(36)}-${idx}`,
          discipline: qDisc,
          prompt: q.prompt,
          context: `AI Edition · ${topic.trim().slice(0, 32)}`,
          options: opts,
          correctIndex: cIdx,
          hints: q.hint ? [q.hint] : undefined,
          explanation: q.explanation,
          points: validDifficulty === 'Genius' ? 100 : 85,
        };
      });

      const aiPack: ChallengePack = {
        id: `pack-ai-${Date.now().toString(36)}`,
        title: (parsed.title || `${topic.trim()} Sprint`).slice(0, 60),
        subtitle: (parsed.subtitle || `AI-crafted ${validDifficulty} pack on ${topic.trim()}.`).slice(0, 140),
        discipline: validDiscipline,
        difficulty: validDifficulty,
        estimatedMinutes: 4,
        basePoints: cleanQuestions.reduce((s, q) => s + q.points, 0),
        authorHandle: `${player.handle} · AI`,
        isCustom: true,
        isAiGenerated: true,
        questions: cleanQuestions,
      };

      store.customPacks = [aiPack, ...store.customPacks].slice(0, 50);
      if (!player.unlockedBadges.includes('ai-frontier')) {
        player.unlockedBadges.push('ai-frontier');
      }
      store.players[playerId] = player;
      saveStore(store);

      res.json({
        pack: aiPack,
        customPacks: store.customPacks,
        player,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gemini API generation failed.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/ai/daily-riddle', async (req, res) => {
    const { playerId: bodyPlayerId, difficulty } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets. Add GEMINI_API_KEY to generate fresh AI Daily Riddles.',
      });
      return;
    }

    const diffLabel = ['Standard', 'Advanced', 'Genius'].includes(difficulty) ? difficulty : 'Advanced';

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Compose one original, clever ${diffLabel}-difficulty lateral-thinking daily riddle. Provide 4 plausible multiple-choice answers (index 0-3), 2 short accepted text keywords, 2 progressive hints, and a crisp explanation.`,
        config: {
          systemInstruction:
            'You are a master riddle author for WitCraft. Never repeat cliches like maps, echoes, or coffins.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              prompt: { type: Type.STRING },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              correctIndex: { type: Type.INTEGER },
              acceptedAnswers: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              hints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              explanation: { type: Type.STRING },
            },
            required: ['prompt', 'options', 'correctIndex', 'acceptedAnswers', 'hints', 'explanation'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        prompt?: string;
        options?: string[];
        correctIndex?: number;
        acceptedAnswers?: string[];
        hints?: string[];
        explanation?: string;
      };

      if (!parsed.prompt || !Array.isArray(parsed.options) || parsed.options.length < 4) {
        res.status(502).json({ error: 'AI returned an invalid daily riddle format.' });
        return;
      }

      const nextNum = 149 + store.aiDailyEditions.length;
      const editionId = `daily-riddle-ai-${nextNum}`;
      const newEdition: DailyEdition = {
        id: editionId,
        dailyNumber: nextNum,
        dateLabel: `AI Bonus #${nextNum}`,
        packId: `pack-daily-${nextNum}`,
        isAiGenerated: true,
        question: {
          id: editionId,
          discipline: 'riddles',
          prompt: parsed.prompt,
          context: `AI Daily Edition #${nextNum} · ${diffLabel}`,
          options: parsed.options.slice(0, 4),
          correctIndex: Math.max(0, Math.min(3, Number(parsed.correctIndex) || 0)),
          acceptedAnswers: (parsed.acceptedAnswers ?? []).map((s) => s.toLowerCase().trim()),
          hints: (parsed.hints ?? []).slice(0, 2),
          explanation: parsed.explanation ?? '',
          points: diffLabel === 'Genius' ? 180 : 150,
        },
      };

      store.aiDailyEditions = [newEdition, ...store.aiDailyEditions].slice(0, 12);
      if (typeof playerId === 'string' && store.players[playerId]) {
        if (!store.players[playerId].unlockedBadges.includes('ai-frontier')) {
          store.players[playerId].unlockedBadges.push('ai-frontier');
        }
      }
      saveStore(store);

      res.json({
        edition: newEdition,
        aiDailyEditions: store.aiDailyEditions,
        player: typeof playerId === 'string' ? store.players[playerId] : undefined,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate AI Daily Riddle.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/ai/explain', async (req, res) => {
    const authedPlayer = requireSessionPlayer(req, res);
    if (!authedPlayer) return;
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
      });
      return;
    }

    const { prompt, chosenAnswer, correctAnswer } = req.body ?? {};
    if (typeof prompt !== 'string' || typeof correctAnswer !== 'string') {
      res.status(400).json({ error: 'Missing question context.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Question: "${prompt}"\nUser chose: "${chosenAnswer || 'None'}"\nCorrect answer: "${correctAnswer}"\nGive a crisp 2-sentence coaching breakdown explaining why "${correctAnswer}" is right and the mental trap behind "${chosenAnswer || 'the distractor'}".`,
      });
      res.json({ coachingTip: (response.text ?? '').trim() });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to generate coaching tip.';
      res.status(502).json({ error: message });
    }
  });

  // --- Player Profile, Friends & Bookmarks ---
  app.get('/api/players/:id', (req, res) => {
    const player = store.players[req.params.id];
    if (!player) {
      res.status(404).json({ error: 'Player not found' });
      return;
    }
    res.json({ player });
  });

  app.post('/api/profile', (req, res) => {
    const { playerId: bodyPlayerId, displayName, handle, bio, avatarId, favoriteDiscipline } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;

    const player = store.players[playerId] ?? createDefaultPlayer(playerId);
    if (typeof handle === 'string' && handle.trim().length > 0) {
      const nextHandle = sanitizeHandle(handle);
      const collision = Object.values(store.players).find(
        (p) => p.id !== playerId && p.handle.toLowerCase() === nextHandle.toLowerCase(),
      );
      if (collision) {
        res.status(409).json({ error: `@${nextHandle} is already taken by another player.` });
        return;
      }
      player.handle = nextHandle;
    }
    if (typeof displayName === 'string' && displayName.trim().length > 0) {
      player.displayName = displayName.trim().slice(0, 32);
    }
    if (typeof bio === 'string') {
      player.bio = bio.trim().slice(0, 140);
    }
    if (['scholar', 'fox', 'compass', 'prism', 'knight', 'cipher'].includes(avatarId)) {
      player.avatarId = avatarId as AvatarId;
    }
    if (['riddles', 'iq', 'english', 'mixed'].includes(favoriteDiscipline)) {
      player.favoriteDiscipline = favoriteDiscipline as Discipline;
    }

    store.players[playerId] = player;
    saveStore(store);

    res.json({
      player,
      leaderboard: getSortedLeaderboard(store),
    });
  });

  app.post('/api/profile/equip-title', (req, res) => {
    const { playerId: bodyPlayerId, title } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;
    const player = store.players[playerId] ?? createDefaultPlayer(playerId);
    syncStreakMilestones(player, false);

    if (title === null || title === '') {
      player.equippedTitle = undefined;
    } else if (typeof title === 'string' && (player.unlockedTitles ?? []).includes(title)) {
      player.equippedTitle = title;
    } else {
      res.status(400).json({ error: 'Unlock that streak milestone first to equip its title.' });
      return;
    }

    store.players[playerId] = player;
    saveStore(store);
    res.json({
      player,
      leaderboard: getSortedLeaderboard(store),
    });
  });

  app.post('/api/friends/toggle', (req, res) => {
    const { playerId: bodyPlayerId, targetId } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;
    if (typeof targetId !== 'string' || playerId === targetId) {
      res.status(400).json({ error: 'Invalid friend toggle request' });
      return;
    }
    const player = store.players[playerId] ?? createDefaultPlayer(playerId);
    const exists = player.friendIds.includes(targetId);
    player.friendIds = exists
      ? player.friendIds.filter((id) => id !== targetId)
      : [...player.friendIds, targetId].slice(0, 50);

    store.players[playerId] = player;
    saveStore(store);
    res.json({ player, following: !exists });
  });

  app.post('/api/bookmarks/toggle', (req, res) => {
    const { playerId: bodyPlayerId, questionId } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;
    if (typeof questionId !== 'string') {
      res.status(400).json({ error: 'Invalid bookmark request' });
      return;
    }
    const player = store.players[playerId] ?? createDefaultPlayer(playerId);
    const exists = player.savedQuestionIds.includes(questionId);
    player.savedQuestionIds = exists
      ? player.savedQuestionIds.filter((id) => id !== questionId)
      : [questionId, ...player.savedQuestionIds].slice(0, 60);

    store.players[playerId] = player;
    saveStore(store);
    res.json({ player, saved: !exists });
  });

  // --- Attempts (Standard, Blitz, Survival + Tournaments + Adaptive + Referrals) ---
  app.post('/api/attempts', (req, res) => {
    const {
      playerId: bodyPlayerId,
      packId,
      packTitle,
      discipline,
      mode,
      score,
      correctCount,
      totalCount,
      timeSeconds,
      hintsUsed,
      maxCombo,
      resultsGrid,
      dailyId,
      missedQuestionIds,
      solvedQuestionIds,
      answers,
    } = req.body ?? {};

    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;
    if (typeof packId !== 'string' || !packId.trim()) {
      res.status(400).json({ error: 'Missing required attempt parameters' });
      return;
    }

    const player = store.players[playerId] ?? createDefaultPlayer(playerId);
    const wasFirstGame = player.gamesPlayed === 0;
    const safeMode: ArenaGameMode = ['standard', 'blitz', 'survival'].includes(mode) ? mode : 'standard';
    const rawScore = Math.max(0, Math.min(5000, Number(score) || 0));
    const verified = verifySubmittedAnswers(store, answers, safeMode);

    const safeTotal = verified
      ? verified.totalCount
      : Math.max(1, Math.min(100, Number(totalCount) || 1));
    const safeCorrect = verified
      ? verified.correctCount
      : Math.min(safeTotal, Math.max(0, Math.min(100, Number(correctCount) || 0)));
    const safeScore =
      safeCorrect === 0
        ? 0
        : verified
          ? Math.min(rawScore, verified.maxScoreCeiling)
          : safeMode === 'standard'
            ? Math.min(rawScore, safeTotal * 250)
            : Math.min(rawScore, safeCorrect * 450, 5000);
    const safeTime = Math.max(1, Math.min(3600, Number(timeSeconds) || 1));
    const safeHints = Math.max(0, Math.min(20, Number(hintsUsed) || 0));
    const safeCombo = verified
      ? verified.maxCombo
      : Math.max(0, Math.min(100, Number(maxCombo) || 0));
    const safeGrid = verified
      ? verified.resultsGrid.slice(0, 50)
      : Array.isArray(resultsGrid)
        ? resultsGrid.map(Boolean).slice(0, 50)
        : [];
    const safeDiscipline: Discipline = ['riddles', 'iq', 'english', 'mixed'].includes(discipline)
      ? discipline
      : 'mixed';

    const attempt: AttemptRecord = {
      id: `att-${Date.now().toString(36)}`,
      packId,
      packTitle: typeof packTitle === 'string' ? packTitle.slice(0, 80) : packId,
      discipline: safeDiscipline,
      mode: safeMode,
      score: safeScore,
      correctCount: safeCorrect,
      totalCount: safeTotal,
      timeSeconds: safeTime,
      hintsUsed: safeHints,
      maxCombo: safeCombo,
      resultsGrid: safeGrid,
      createdAt: new Date().toISOString(),
    };

    player.totalPoints += safeScore;
    player.gamesPlayed += 1;
    player.totalCorrect += safeCorrect;
    player.totalAnswered += safeTotal;

    if (safeMode === 'survival') {
      if (safeScore > player.survivalBestScore) player.survivalBestScore = safeScore;
      if (safeCorrect > player.survivalBestStreak) player.survivalBestStreak = safeCorrect;
      if (safeCorrect >= 5 && player.streakShields < 5) {
        player.streakShields += 1;
      }
    } else if (safeMode === 'blitz') {
      if (safeScore > player.blitzBestScore) player.blitzBestScore = safeScore;
      if (safeScore >= 600 && player.streakShields < 5) {
        player.streakShields += 1;
      }
    }

    // Track Adaptive Practice Queue (missed vs mastered questions)
    const effectiveSolved = verified ? verified.solvedQuestionIds : solvedQuestionIds;
    const effectiveMissed = verified ? verified.missedQuestionIds : missedQuestionIds;
    if (Array.isArray(effectiveSolved)) {
      const solvedSet = new Set(effectiveSolved.map(String));
      player.missedQuestionIds = player.missedQuestionIds.filter((id) => !solvedSet.has(id));
    }
    if (Array.isArray(effectiveMissed)) {
      const combined = new Set([...effectiveMissed.map(String), ...player.missedQuestionIds]);
      player.missedQuestionIds = Array.from(combined).slice(0, 30);
    }

    // Track pack play count
    const stats = store.packStats[packId] ?? { upvoterIds: [], playCount: 0, comments: [] };
    stats.playCount += 1;
    store.packStats[packId] = stats;

    // Weekly tournament entry update
    if (packId === store.tournament.packId && safeScore > 0) {
      const existingEntry = store.tournament.entries.find((e) => e.playerId === player.id);
      if (existingEntry) {
        existingEntry.attempts += 1;
        existingEntry.handle = player.handle;
        existingEntry.displayName = player.displayName;
        existingEntry.avatarId = player.avatarId;
        if (
          safeScore > existingEntry.bestScore ||
          (safeScore === existingEntry.bestScore && safeTime < existingEntry.bestTimeSeconds)
        ) {
          existingEntry.bestScore = safeScore;
          existingEntry.bestTimeSeconds = safeTime;
        }
        existingEntry.updatedAt = new Date().toISOString();
      } else {
        store.tournament.entries.push({
          playerId: player.id,
          handle: player.handle,
          displayName: player.displayName,
          avatarId: player.avatarId,
          bestScore: safeScore,
          bestTimeSeconds: safeTime,
          attempts: 1,
          updatedAt: new Date().toISOString(),
        });
      }
      store.tournament.entries.sort((a, b) =>
        b.bestScore !== a.bestScore ? b.bestScore - a.bestScore : a.bestTimeSeconds - b.bestTimeSeconds,
      );
      if (!player.unlockedBadges.includes('weekly-champion')) {
        player.unlockedBadges.push('weekly-champion');
      }
    }

    if (safeDiscipline === 'riddles') {
      player.disciplineStats.riddlesCorrect += safeCorrect;
      player.disciplineStats.riddlesTotal += safeTotal;
    } else if (safeDiscipline === 'iq') {
      player.disciplineStats.iqCorrect += safeCorrect;
      player.disciplineStats.iqTotal += safeTotal;
    } else if (safeDiscipline === 'english') {
      player.disciplineStats.englishCorrect += safeCorrect;
      player.disciplineStats.englishTotal += safeTotal;
    } else {
      const split = Math.max(1, Math.round(safeTotal / 3));
      const splitCorrect = Math.round(safeCorrect / 3);
      player.disciplineStats.riddlesCorrect += splitCorrect;
      player.disciplineStats.riddlesTotal += split;
      player.disciplineStats.iqCorrect += splitCorrect;
      player.disciplineStats.iqTotal += split;
      player.disciplineStats.englishCorrect += Math.max(0, safeCorrect - splitCorrect * 2);
      player.disciplineStats.englishTotal += Math.max(1, safeTotal - split * 2);
    }

    const roundAcc = Math.round((safeCorrect / safeTotal) * 100);
    if (safeDiscipline === 'iq' || safeDiscipline === 'mixed') {
      const iqDelta = safeCorrect / safeTotal >= 0.8 ? 3 : safeCorrect / safeTotal >= 0.6 ? 1 : -1;
      player.iqIndex = Math.max(95, Math.min(155, player.iqIndex + iqDelta));
    }
    if (safeDiscipline === 'english' || safeDiscipline === 'mixed') {
      player.englishAccuracy = Math.round((player.englishAccuracy * 0.65) + (roundAcc * 0.35));
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    if (safeCorrect > 0 && !player.solveHistoryDates.includes(todayStr)) {
      player.solveHistoryDates = [todayStr, ...player.solveHistoryDates].slice(0, 90);
    }

    const cleanDailyId = typeof dailyId === 'string' ? dailyId.trim() : '';
    if (cleanDailyId.length > 0) {
      store.dailyAttemptsCount += 1;
      if (safeCorrect > 0) {
        store.dailySolvesCount += 1;
        store.dailyTotalSeconds += safeTime;
        if (!player.solvedDailyIds.includes(cleanDailyId)) {
          player.solvedDailyIds.push(cleanDailyId);
          player.currentStreak += 1;
          if (player.currentStreak > player.bestStreak) {
            player.bestStreak = player.currentStreak;
          }
        }
      }
    }

    // Referral completion bonus on first finished run
    if (wasFirstGame && player.referredByHandle) {
      const referrer = Object.values(store.players).find(
        (p) => p.id !== player.id && p.handle.toLowerCase() === player.referredByHandle?.toLowerCase(),
      );
      if (referrer) {
        player.totalPoints += 100;
        referrer.totalPoints += 100;
        referrer.referralCount += 1;
        referrer.unlockedBadges = evaluateBadges(referrer);
        store.players[referrer.id] = referrer;
      }
    }

    player.recentAttempts = [attempt, ...player.recentAttempts].slice(0, 15);
    syncStreakMilestones(player, true);
    player.unlockedBadges = evaluateBadges(player, attempt);
    addSquadContribution(store, player, safeScore, 0);
    recordSquadWarContribution(store, player, packId, safeScore, safeTime);

    store.players[playerId] = player;
    saveStore(store);

    res.json({
      player,
      attempt,
      leaderboard: getSortedLeaderboard(store),
      packStats: store.packStats,
      tournament: store.tournament,
      squads: getSortedSquads(store),
      squadWars: getSortedSquadWars(store),
      dailySolveRate: Math.round((store.dailySolvesCount / Math.max(1, store.dailyAttemptsCount)) * 100),
      dailyAvgSeconds: Math.round(store.dailyTotalSeconds / Math.max(1, store.dailySolvesCount)),
    });
  });

  // --- Asynchronous Friend Duels ---
  app.post('/api/challenges', (req, res) => {
    const {
      playerId: bodyPlayerId,
      packId,
      packTitle,
      discipline,
      difficulty,
      score,
      correctCount,
      totalCount,
      timeSeconds,
      resultsGrid,
      note,
      answers,
    } = req.body ?? {};

    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;
    if (typeof packId !== 'string') {
      res.status(400).json({ error: 'Missing challenge details' });
      return;
    }

    const player = store.players[playerId] ?? createDefaultPlayer(playerId);
    const code = generateCode('WC', store.duels);
    const verified = verifySubmittedAnswers(store, answers, 'standard');
    const safeTotal = verified ? verified.totalCount : Math.max(1, Math.min(100, Number(totalCount) || 5));
    const safeCorrect = verified
      ? verified.correctCount
      : Math.min(safeTotal, Math.max(0, Number(correctCount) || 0));
    const rawScore = Math.max(0, Math.min(5000, Number(score) || 0));
    const safeScore =
      safeCorrect === 0
        ? 0
        : verified
          ? Math.min(rawScore, verified.maxScoreCeiling)
          : Math.min(rawScore, safeTotal * 250);

    const duel: FriendDuel = {
      code,
      packId,
      packTitle: typeof packTitle === 'string' ? packTitle.slice(0, 80) : packId,
      discipline: ['riddles', 'iq', 'english', 'mixed'].includes(discipline) ? discipline : 'mixed',
      difficulty: ['Standard', 'Advanced', 'Genius'].includes(difficulty) ? difficulty : 'Advanced',
      status: 'open',
      creator: {
        playerId: player.id,
        handle: player.handle,
        displayName: player.displayName,
        avatarId: player.avatarId,
        score: safeScore,
        correctCount: safeCorrect,
        totalCount: safeTotal,
        timeSeconds: Math.max(1, Math.min(3600, Number(timeSeconds) || 30)),
        resultsGrid: verified
          ? verified.resultsGrid.slice(0, 50)
          : Array.isArray(resultsGrid)
            ? resultsGrid.map(Boolean).slice(0, 50)
            : [],
        note: typeof note === 'string' && note.trim() ? note.trim().slice(0, 120) : undefined,
        submittedAt: new Date().toISOString(),
      },
      createdAt: new Date().toISOString(),
    };

    store.duels[code] = duel;
    saveStore(store);

    res.json({ duel });
  });

  app.get('/api/challenges/:code', (req, res) => {
    const code = req.params.code.toUpperCase().trim();
    const duel = store.duels[code];
    if (!duel) {
      res.status(404).json({ error: 'Duel code not found' });
      return;
    }
    res.json({ duel });
  });

  app.post('/api/challenges/:code/accept', (req, res) => {
    const code = req.params.code.toUpperCase().trim();
    const duel = store.duels[code];
    if (!duel) {
      res.status(404).json({ error: 'Duel code not found' });
      return;
    }
    if (duel.status === 'completed') {
      res.status(409).json({ error: 'This duel challenge has already been completed.' });
      return;
    }

    const {
      playerId: bodyPlayerId,
      score,
      correctCount,
      totalCount,
      timeSeconds,
      resultsGrid,
      note,
      answers,
    } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;
    if (duel.creator.playerId === playerId) {
      res.status(400).json({ error: 'You cannot accept your own duel challenge.' });
      return;
    }

    const challenger = store.players[playerId] ?? createDefaultPlayer(playerId);
    const verified = verifySubmittedAnswers(store, answers, 'standard');
    const safeTotal = verified
      ? verified.totalCount
      : Math.max(1, Math.min(100, Number(totalCount) || duel.creator.totalCount));
    const safeCorrect = verified
      ? verified.correctCount
      : Math.min(safeTotal, Math.max(0, Number(correctCount) || 0));
    const rawChallengerScore = Math.max(0, Math.min(5000, Number(score) || 0));
    const challengerScore =
      safeCorrect === 0
        ? 0
        : verified
          ? Math.min(rawChallengerScore, verified.maxScoreCeiling)
          : Math.min(rawChallengerScore, safeTotal * 250);
    const challengerTime = Math.max(1, Math.min(3600, Number(timeSeconds) || 30));

    const challengerResult: DuelParticipantResult = {
      playerId: challenger.id,
      handle: challenger.handle,
      displayName: challenger.displayName,
      avatarId: challenger.avatarId,
      score: challengerScore,
      correctCount: safeCorrect,
      totalCount: safeTotal,
      timeSeconds: challengerTime,
      resultsGrid: verified
        ? verified.resultsGrid.slice(0, 50)
        : Array.isArray(resultsGrid)
          ? resultsGrid.map(Boolean).slice(0, 50)
          : [],
      note: typeof note === 'string' && note.trim() ? note.trim().slice(0, 120) : undefined,
      submittedAt: new Date().toISOString(),
    };

    let winnerId: string | 'tie' = 'tie';
    if (challengerScore > duel.creator.score) {
      winnerId = challenger.id;
    } else if (duel.creator.score > challengerScore) {
      winnerId = duel.creator.playerId;
    } else if (challengerTime < duel.creator.timeSeconds) {
      winnerId = challenger.id;
    } else if (duel.creator.timeSeconds < challengerTime) {
      winnerId = duel.creator.playerId;
    }

    duel.challenger = challengerResult;
    duel.status = 'completed';
    duel.winnerId = winnerId;

    challenger.duelsPlayed += 1;
    if (winnerId === challenger.id) {
      challenger.duelsWon += 1;
      challenger.totalPoints += 120;
      addSquadContribution(store, challenger, 120, 1);
    }
    challenger.unlockedBadges = evaluateBadges(challenger);
    store.players[challenger.id] = challenger;

    const creatorProfile = store.players[duel.creator.playerId];
    if (creatorProfile) {
      creatorProfile.duelsPlayed += 1;
      if (winnerId === creatorProfile.id) {
        creatorProfile.duelsWon += 1;
        creatorProfile.totalPoints += 120;
        addSquadContribution(store, creatorProfile, 120, 1);
      }
      creatorProfile.unlockedBadges = evaluateBadges(creatorProfile);
      store.players[creatorProfile.id] = creatorProfile;
    }

    store.duels[code] = duel;
    saveStore(store);

    const duels = Object.values(store.duels).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

    res.json({
      duel,
      player: challenger,
      leaderboard: getSortedLeaderboard(store),
      duels,
    });
  });

  // --- Real-Time Live WebSocket Duel, Party Rooms & Ranked Matchmaking ---
  interface QueuedChallenger {
    ws: WebSocket;
    playerId: string;
    eloRating: number;
    discipline: Discipline;
    joinedAt: number;
  }
  const matchmakingQueue: QueuedChallenger[] = [];

  const packChoiceForDiscipline = (disc: Discipline): { packId: string; packTitle: string } => {
    if (disc === 'iq') return { packId: 'pack-iq-matrix', packTitle: 'Visual IQ Matrix Sprint' };
    if (disc === 'english') return { packId: 'pack-english-lexicon', packTitle: 'English Precision & Rare Lexicon' };
    if (disc === 'riddles') return { packId: 'pack-daily-archive', packTitle: 'Daily Riddle Vault' };
    return { packId: 'pack-mixed-blitz', packTitle: 'Grand WitCraft Championship' };
  };

  const broadcastMatchmakingStatus = () => {
    const payload = JSON.stringify({
      type: 'matchmaking:queued',
      waitingCount: matchmakingQueue.length,
    });
    for (const entry of matchmakingQueue) {
      if (entry.ws.readyState === WebSocket.OPEN) {
        entry.ws.send(payload);
      }
    }
  };

  app.get('/api/ranked/queue', (_req, res) => {
    res.json({
      waitingCount: matchmakingQueue.length,
      players: matchmakingQueue.map((q) => {
        const p = store.players[q.playerId];
        return {
          handle: p?.handle ?? 'challenger',
          eloRating: q.eloRating,
          discipline: q.discipline,
        };
      }),
    });
  });

  app.post('/api/live-duels', (req, res) => {
    const { playerId: bodyPlayerId, packId, packTitle, mode, isRanked } = req.body ?? {};
    const playerId = requireSessionPlayer(req, res, bodyPlayerId);
    if (!playerId) return;
    if (typeof packId !== 'string') {
      res.status(400).json({ error: 'Missing packId.' });
      return;
    }
    const player = store.players[playerId] ?? createDefaultPlayer(playerId);
    const roomMode: 'duel' | 'party' = mode === 'party' ? 'party' : 'duel';
    const maxPlayers = roomMode === 'party' ? 8 : 2;
    const roomCode = generateCode('LIVE', liveRooms);
    const room: LiveDuelRoom = {
      roomCode,
      packId,
      packTitle: typeof packTitle === 'string' ? packTitle : packId,
      hostPlayerId: player.id,
      mode: roomMode,
      isRanked: roomMode === 'duel' && Boolean(isRanked),
      maxPlayers,
      roundNumber: 1,
      rematchVotes: [],
      status: 'waiting',
      countdownValue: 3,
      questionTimerSeconds: 0,
      roomLocked: false,
      participants: [
        {
          playerId: player.id,
          handle: player.handle,
          displayName: player.displayName,
          avatarId: player.avatarId,
          ready: false,
          connected: false,
          currentIndex: 0,
          score: 0,
          correctCount: 0,
          finished: false,
          resultsGrid: [],
        },
      ],
      spectators: [],
    };
    liveRooms[roomCode] = room;
    res.json({ room });
  });

  app.get('/api/live-duels/:code', (req, res) => {
    const code = req.params.code.toUpperCase().trim();
    const room = liveRooms[code];
    if (!room) {
      res.status(404).json({ error: 'Live duel room not found or expired.' });
      return;
    }
    res.json({ room });
  });

  app.get('/api/live-duels', (_req, res) => {
    const rooms = Object.values(liveRooms).filter((r) => r.status === 'waiting' || r.status === 'active');
    res.json({ rooms });
  });

  // --- HTTP + Vite + WebSocket Server ---
  const server = http.createServer(app);

  const wss = new WebSocketServer({ noServer: true });
  const wssMatchmaking = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url ?? '/', `http://${request.headers.host || 'localhost'}`);
    const wsProtocol = String(request.headers['sec-websocket-protocol'] || '');
    if (reqUrl.pathname === '/ws/duels' || reqUrl.pathname === '/ws/matchmaking') {
      if (
        !isOriginAllowed(
          request.headers.origin,
          request.headers.host,
          request.headers['x-forwarded-host'],
        )
      ) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }
      if (reqUrl.pathname === '/ws/duels') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      } else {
        wssMatchmaking.handleUpgrade(request, socket, head, (ws) => {
          wssMatchmaking.emit('connection', ws, request);
        });
      }
    } else if (
      reqUrl.pathname === '/__vite_hmr' ||
      wsProtocol === 'vite-hmr' ||
      wsProtocol === 'vite-ping'
    ) {
      // Allow Vite's internal WebSocket upgrade listener to accept the connection
      return;
    } else {
      socket.destroy();
    }
  });

  wssMatchmaking.on('connection', (ws, req) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host || 'localhost'}`);
    const playerId = (url.searchParams.get('playerId') || '').trim();
    const token = (url.searchParams.get('token') || '').trim();
    const rawDisc = (url.searchParams.get('discipline') || 'mixed').trim();
    const discipline: Discipline = ['riddles', 'iq', 'english', 'mixed'].includes(rawDisc)
      ? (rawDisc as Discipline)
      : 'mixed';

    if (!playerId || verifySessionToken(token) !== playerId) {
      ws.send(JSON.stringify({ type: 'matchmaking:error', message: 'Valid session required for ranked matchmaking.' }));
      ws.close();
      return;
    }

    const player = store.players[playerId] ?? createDefaultPlayer(playerId);

    // Remove any stale socket for this same player
    for (let i = matchmakingQueue.length - 1; i >= 0; i--) {
      if (matchmakingQueue[i].playerId === playerId) {
        try {
          matchmakingQueue[i].ws.close();
        } catch {
          // ignore
        }
        matchmakingQueue.splice(i, 1);
      }
    }

    // Look for a compatible waiting challenger sorted by closest Elo
    const candidates = matchmakingQueue
      .filter(
        (c) =>
          c.playerId !== playerId &&
          c.ws.readyState === WebSocket.OPEN &&
          (c.discipline === discipline || c.discipline === 'mixed' || discipline === 'mixed'),
      )
      .sort((a, b) => Math.abs(a.eloRating - player.eloRating) - Math.abs(b.eloRating - player.eloRating));

    if (candidates.length > 0) {
      const opponentEntry = candidates[0];
      const oppIdx = matchmakingQueue.indexOf(opponentEntry);
      if (oppIdx >= 0) matchmakingQueue.splice(oppIdx, 1);

      const oppProfile = store.players[opponentEntry.playerId] ?? createDefaultPlayer(opponentEntry.playerId);
      const chosenDisc: Discipline =
        discipline !== 'mixed'
          ? discipline
          : opponentEntry.discipline !== 'mixed'
            ? opponentEntry.discipline
            : 'mixed';
      const { packId, packTitle } = packChoiceForDiscipline(chosenDisc);
      const roomCode = generateCode('LIVE', liveRooms);

      liveRooms[roomCode] = {
        roomCode,
        packId,
        packTitle,
        hostPlayerId: oppProfile.id,
        mode: 'duel',
        isRanked: true,
        maxPlayers: 2,
        roundNumber: 1,
        rematchVotes: [],
        status: 'waiting',
        countdownValue: 3,
        participants: [
          {
            playerId: oppProfile.id,
            handle: oppProfile.handle,
            displayName: oppProfile.displayName,
            avatarId: oppProfile.avatarId,
            ready: false,
            connected: false,
            currentIndex: 0,
            score: 0,
            correctCount: 0,
            finished: false,
            resultsGrid: [],
          },
          {
            playerId: player.id,
            handle: player.handle,
            displayName: player.displayName,
            avatarId: player.avatarId,
            ready: false,
            connected: false,
            currentIndex: 0,
            score: 0,
            correctCount: 0,
            finished: false,
            resultsGrid: [],
          },
        ],
        spectators: [],
      };

      try {
        opponentEntry.ws.send(
          JSON.stringify({
            type: 'matchmaking:matched',
            roomCode,
            packId,
            packTitle,
            opponent: { handle: player.handle, displayName: player.displayName, eloRating: player.eloRating },
          }),
        );
        opponentEntry.ws.close();
      } catch {
        // ignore
      }

      try {
        ws.send(
          JSON.stringify({
            type: 'matchmaking:matched',
            roomCode,
            packId,
            packTitle,
            opponent: { handle: oppProfile.handle, displayName: oppProfile.displayName, eloRating: oppProfile.eloRating },
          }),
        );
        ws.close();
      } catch {
        // ignore
      }

      broadcastMatchmakingStatus();
      return;
    }

    const entry: QueuedChallenger = {
      ws,
      playerId,
      eloRating: player.eloRating,
      discipline,
      joinedAt: Date.now(),
    };
    matchmakingQueue.push(entry);
    broadcastMatchmakingStatus();

    ws.on('close', () => {
      const idx = matchmakingQueue.indexOf(entry);
      if (idx >= 0) {
        matchmakingQueue.splice(idx, 1);
        broadcastMatchmakingStatus();
      }
    });
  });

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host || 'localhost'}`);
    const roomCode = (url.searchParams.get('room') || '').toUpperCase().trim();
    const playerId = (url.searchParams.get('playerId') || '').trim();
    const token = (url.searchParams.get('token') || '').trim();
    const wantsSpectate = url.searchParams.get('spectate') === '1';

    const room = liveRooms[roomCode];
    if (!room || !playerId || verifySessionToken(token) !== playerId) {
      ws.send(
        JSON.stringify({
          type: 'room:error',
          message: !room ? 'Live duel room not found.' : 'Valid player session required.',
        }),
      );
      ws.close();
      return;
    }

    const player = store.players[playerId] ?? createDefaultPlayer(playerId);
    if (!room.spectators) room.spectators = [];

    let participant = room.participants.find((p) => p.playerId === playerId);
    const shouldEnterAsSpectator =
      !participant &&
      (wantsSpectate ||
        Boolean(room.roomLocked) ||
        room.status === 'active' ||
        room.status === 'finished' ||
        room.participants.length >= room.maxPlayers);

    if (!roomSockets.has(roomCode)) {
      roomSockets.set(roomCode, new Set());
    }
    roomSockets.get(roomCode)!.add(ws);
    socketMeta.set(ws, { roomCode, playerId });

    if (shouldEnterAsSpectator) {
      const existingSpec = room.spectators.find((s) => s.playerId === playerId);
      if (!existingSpec) {
        room.spectators.push({
          playerId: player.id,
          handle: player.handle,
          displayName: player.displayName,
          avatarId: player.avatarId,
          connected: true,
        });
      } else {
        existingSpec.connected = true;
        existingSpec.handle = player.handle;
        existingSpec.displayName = player.displayName;
        existingSpec.avatarId = player.avatarId;
      }
    } else if (!participant) {
      participant = {
        playerId: player.id,
        handle: player.handle,
        displayName: player.displayName,
        avatarId: player.avatarId,
        ready: false,
        connected: true,
        currentIndex: 0,
        score: 0,
        correctCount: 0,
        finished: false,
        resultsGrid: [],
      };
      room.participants.push(participant);
    } else {
      participant.connected = true;
      participant.handle = player.handle;
      participant.displayName = player.displayName;
      participant.avatarId = player.avatarId;
    }

    broadcastRoomState(roomCode);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as {
          type: string;
          ready?: boolean;
          currentIndex?: number;
          score?: number;
          correctCount?: number;
          finished?: boolean;
          resultsGrid?: boolean[];
          answer?: SubmittedAnswerInput;
          reaction?: string;
          questionTimerSeconds?: number;
          roomLocked?: boolean;
          tier?: string;
          botPlayerId?: string;
        };
        const currentRoom = liveRooms[roomCode];
        if (!currentRoom) return;
        if (!currentRoom.spectators) currentRoom.spectators = [];

        if (msg.type === 'room:add_bot' && currentRoom.hostPlayerId === playerId && currentRoom.status === 'waiting') {
          if (currentRoom.participants.length >= currentRoom.maxPlayers) return;
          const tier: 'standard' | 'tactician' | 'grandmaster' =
            msg.tier === 'grandmaster' || msg.tier === 'standard' || msg.tier === 'tactician'
              ? msg.tier
              : 'tactician';
          const botIndex = currentRoom.participants.filter((item) => item.isBot).length + 1;
          const tierConfig = {
            standard: { label: 'Fox Sparring Bot', handle: 'fox_bot', avatarId: 'fox' as AvatarId },
            tactician: { label: 'Compass Tactician Bot', handle: 'compass_bot', avatarId: 'compass' as AvatarId },
            grandmaster: { label: 'Cipher Grandmaster Bot', handle: 'cipher_bot', avatarId: 'cipher' as AvatarId },
          }[tier];
          const suffix = botIndex > 1 ? ` #${botIndex}` : '';
          const handleSuffix = botIndex > 1 ? `_${botIndex}` : '';
          currentRoom.isRanked = false;
          currentRoom.participants.push({
            playerId: `bot-${tier}-${Date.now().toString(36)}-${botIndex}`,
            handle: `${tierConfig.handle}${handleSuffix}`,
            displayName: `${tierConfig.label}${suffix}`,
            avatarId: tierConfig.avatarId,
            isBot: true,
            botTier: tier,
            ready: true,
            connected: true,
            currentIndex: 0,
            score: 0,
            correctCount: 0,
            finished: false,
            resultsGrid: [],
          });
          broadcastRoomState(roomCode);
          return;
        }

        if (msg.type === 'room:remove_bot' && currentRoom.hostPlayerId === playerId && currentRoom.status === 'waiting') {
          if (typeof msg.botPlayerId === 'string') {
            currentRoom.participants = currentRoom.participants.filter(
              (item) => !(item.isBot && item.playerId === msg.botPlayerId),
            );
            broadcastRoomState(roomCode);
          }
          return;
        }

        if (msg.type === 'room:reaction') {
          const validReaction = ['clap', 'fire', 'brain', 'gg'].includes(String(msg.reaction))
            ? String(msg.reaction)
            : null;
          if (validReaction) {
            const senderProf = store.players[playerId] ?? createDefaultPlayer(playerId);
            broadcastRoomEvent(roomCode, {
              type: 'room:reaction',
              event: {
                id: `react-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
                playerId: senderProf.id,
                handle: senderProf.handle,
                displayName: senderProf.displayName,
                reaction: validReaction,
                createdAt: Date.now(),
              },
            });
          }
          return;
        }

        if (msg.type === 'room:host_controls' && currentRoom.hostPlayerId === playerId) {
          if (currentRoom.status === 'waiting' && msg.questionTimerSeconds !== undefined) {
            const parsedTimer = Number(msg.questionTimerSeconds);
            if (parsedTimer === 0 || parsedTimer === 15 || parsedTimer === 30) {
              currentRoom.questionTimerSeconds = parsedTimer;
            }
          }
          if (typeof msg.roomLocked === 'boolean') {
            currentRoom.roomLocked = msg.roomLocked;
          }
          broadcastRoomState(roomCode);
          return;
        }

        if (msg.type === 'room:join_seat' && currentRoom.status === 'waiting') {
          if (currentRoom.roomLocked) {
            ws.send(JSON.stringify({ type: 'room:notice', message: 'Host has locked player seats.' }));
            return;
          }
          const alreadyPlayer = currentRoom.participants.some((item) => item.playerId === playerId);
          if (!alreadyPlayer && currentRoom.participants.length < currentRoom.maxPlayers) {
            const pProf = store.players[playerId] ?? createDefaultPlayer(playerId);
            currentRoom.spectators = currentRoom.spectators.filter((s) => s.playerId !== playerId);
            currentRoom.participants.push({
              playerId: pProf.id,
              handle: pProf.handle,
              displayName: pProf.displayName,
              avatarId: pProf.avatarId,
              ready: false,
              connected: true,
              currentIndex: 0,
              score: 0,
              correctCount: 0,
              finished: false,
              resultsGrid: [],
            });
            broadcastRoomState(roomCode);
          }
          return;
        }

        if (msg.type === 'room:switch_to_spectator' && currentRoom.status === 'waiting') {
          const isPlayer = currentRoom.participants.some((item) => item.playerId === playerId);
          if (isPlayer) {
            const pProf = store.players[playerId] ?? createDefaultPlayer(playerId);
            currentRoom.participants = currentRoom.participants.filter((item) => item.playerId !== playerId);
            if (currentRoom.hostPlayerId === playerId) {
              const nextHost =
                currentRoom.participants.find((item) => !item.isBot && item.connected) ??
                currentRoom.participants.find((item) => !item.isBot);
              if (nextHost) {
                currentRoom.hostPlayerId = nextHost.playerId;
              }
            }
            if (!currentRoom.spectators.some((s) => s.playerId === playerId)) {
              currentRoom.spectators.push({
                playerId: pProf.id,
                handle: pProf.handle,
                displayName: pProf.displayName,
                avatarId: pProf.avatarId,
                connected: true,
              });
            }
            broadcastRoomState(roomCode);
          }
          return;
        }

        const p = currentRoom.participants.find((item) => item.playerId === playerId);
        if (!p) return;

        if (
          msg.type === 'room:ready' &&
          (currentRoom.status === 'waiting' || currentRoom.status === 'countdown')
        ) {
          p.ready = typeof msg.ready === 'boolean' ? msg.ready : !p.ready;
          const connectedPlayers = currentRoom.participants.filter((item) => item.connected);
          const readyCount = connectedPlayers.filter((item) => item.ready).length;
          const minNeeded = currentRoom.mode === 'party' ? Math.max(2, connectedPlayers.length) : 2;

          if (currentRoom.status === 'countdown' && (connectedPlayers.length < 2 || readyCount < minNeeded)) {
            clearRoomCountdownTimer(roomCode);
            currentRoom.status = 'waiting';
            currentRoom.countdownValue = 3;
            broadcastRoomState(roomCode);
          } else if (currentRoom.status === 'waiting' && connectedPlayers.length >= 2 && readyCount >= minNeeded) {
            clearRoomCountdownTimer(roomCode);
            currentRoom.status = 'countdown';
            currentRoom.countdownValue = 3;
            broadcastRoomState(roomCode);

            const interval = setInterval(() => {
              const r = liveRooms[roomCode];
              if (!r || r.status !== 'countdown') {
                clearRoomCountdownTimer(roomCode);
                return;
              }
              r.countdownValue -= 1;
              if (r.countdownValue <= 0) {
                clearRoomCountdownTimer(roomCode);
                r.status = 'active';
                r.startedAt = Date.now();
                startBotSimulationsForRoom(roomCode);
              }
              broadcastRoomState(roomCode);
            }, 1000);
            roomCountdownTimers.set(roomCode, interval);
          } else {
            broadcastRoomState(roomCode);
          }
        } else if (msg.type === 'room:start' && currentRoom.hostPlayerId === playerId && currentRoom.status === 'waiting') {
          clearRoomCountdownTimer(roomCode);
          currentRoom.status = 'active';
          currentRoom.startedAt = Date.now();
          startBotSimulationsForRoom(roomCode);
          broadcastRoomState(roomCode);
        } else if (msg.type === 'room:rematch_vote' && currentRoom.status === 'finished') {
          if (currentRoom.rematchVotes.includes(playerId)) {
            currentRoom.rematchVotes = currentRoom.rematchVotes.filter((id) => id !== playerId);
          } else {
            currentRoom.rematchVotes.push(playerId);
          }
          const humanConnectedCount = currentRoom.participants.filter((item) => item.connected && !item.isBot).length;
          const threshold = Math.max(1, Math.min(2, humanConnectedCount));
          if (currentRoom.rematchVotes.length >= threshold) {
            clearRoomBotTimers(roomCode);
            clearRoomCountdownTimer(roomCode);
            currentRoom.status = 'waiting';
            currentRoom.winnerId = undefined;
            currentRoom.eloDeltaByPlayer = undefined;
            currentRoom.startedAt = undefined;
            currentRoom.countdownValue = 3;
            currentRoom.rematchVotes = [];
            currentRoom.roundNumber += 1;
            currentRoom.participants = currentRoom.participants.map((item) => ({
              ...item,
              ready: Boolean(item.isBot),
              currentIndex: 0,
              score: 0,
              correctCount: 0,
              finished: false,
              finishTimeMs: undefined,
              resultsGrid: [],
            }));
          }
          broadcastRoomState(roomCode);
        } else if (msg.type === 'room:progress' && currentRoom.status === 'active') {
          if (p.finished) return;
          const packQuestions = getPackQuestions(currentRoom.packId);
          const qPoints = getPackQuestionPoints(currentRoom.packId);
          const maxQCount = Math.max(1, qPoints.length);

          if (msg.answer && typeof msg.answer.questionId === 'string') {
            const expectedQuestion = packQuestions[p.currentIndex];
            const candidateQ =
              expectedQuestion && expectedQuestion.id === msg.answer.questionId
                ? expectedQuestion
                : packQuestions.length === 0
                  ? findQuestionInStore(store, msg.answer.questionId)
                  : null;
            if (!candidateQ) return;

            const isCorrect = gradeSubmittedQuestion(candidateQ, msg.answer);
            const pts = candidateQ.points || qPoints[p.currentIndex] || 150;
            p.currentIndex = Math.min(maxQCount, p.currentIndex + 1);
            p.resultsGrid = [...p.resultsGrid, isCorrect].slice(0, maxQCount);
            if (isCorrect) {
              p.correctCount = Math.min(maxQCount, p.correctCount + 1);
              p.score += pts;
            }
            if (msg.finished || p.currentIndex >= maxQCount) {
              p.finished = true;
              p.currentIndex = maxQCount;
              p.finishTimeMs = currentRoom.startedAt ? Date.now() - currentRoom.startedAt : 1000;
            }
          } else if (packQuestions.length === 0) {
            const safeCorrect = Math.max(0, Math.min(maxQCount, Math.floor(Number(msg.correctCount) || 0)));
            const topKMax = [...qPoints]
              .sort((a, b) => b - a)
              .slice(0, safeCorrect)
              .reduce((acc, pts) => acc + pts, 0);
            p.currentIndex = Math.max(
              p.currentIndex,
              Math.min(maxQCount, Math.floor(Number(msg.currentIndex) || 0)),
            );
            p.correctCount = safeCorrect;
            p.score =
              safeCorrect === 0
                ? 0
                : Math.max(0, Math.min(topKMax, Math.floor(Number(msg.score) || 0)));
            if (Array.isArray(msg.resultsGrid)) {
              p.resultsGrid = msg.resultsGrid.map(Boolean).slice(0, maxQCount);
            }
            if (msg.finished && !p.finished) {
              p.finished = true;
              p.finishTimeMs = currentRoom.startedAt ? Date.now() - currentRoom.startedAt : 1000;
            }
          } else {
            return;
          }

          finalizeRoomIfAllFinished(roomCode);
          broadcastRoomState(roomCode);
        }
      } catch {
        // Ignore malformed WS payloads
      }
    });

    ws.on('close', () => {
      const meta = socketMeta.get(ws);
      socketMeta.delete(ws);
      if (!meta) return;
      roomSockets.get(meta.roomCode)?.delete(ws);
      const r = liveRooms[meta.roomCode];
      if (r) {
        const part = r.participants.find((item) => item.playerId === meta.playerId);
        const spec = r.spectators?.find((item) => item.playerId === meta.playerId);
        if (part) {
          part.connected = false;
          if (r.status === 'countdown') {
            const connectedPlayers = r.participants.filter((item) => item.connected);
            const readyCount = connectedPlayers.filter((item) => item.ready).length;
            const minNeeded = r.mode === 'party' ? Math.max(2, connectedPlayers.length) : 2;
            if (connectedPlayers.length < 2 || readyCount < minNeeded) {
              clearRoomCountdownTimer(meta.roomCode);
              r.status = 'waiting';
              r.countdownValue = 3;
            }
          }
          if (r.hostPlayerId === meta.playerId) {
            const nextHost =
              r.participants.find((item) => !item.isBot && item.connected) ??
              r.participants.find((item) => !item.isBot);
            if (nextHost) {
              r.hostPlayerId = nextHost.playerId;
            }
          }
          finalizeRoomIfAllFinished(meta.roomCode);
          broadcastRoomState(meta.roomCode);
        } else if (spec) {
          spec.connected = false;
          broadcastRoomState(meta.roomCode);
        }
      }
    });
  });

  const hasDist = fs.existsSync(path.join(__dirname, 'dist'));
  if (process.env.NODE_ENV === 'production' && hasDist) {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  } else if (process.env.NODE_ENV === 'production') {
    app.get('*', (_req, res) => {
      res.status(404).json({ error: 'Not found' });
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        allowedHosts: true,
        ws: {
          server,
          path: '/__vite_hmr',
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`WitCraft server + WebSockets listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
