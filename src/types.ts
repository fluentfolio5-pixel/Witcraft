export type Discipline = 'riddles' | 'iq' | 'english' | 'mixed';

export type Difficulty = 'Standard' | 'Advanced' | 'Genius';

export type AvatarId = 'scholar' | 'fox' | 'compass' | 'prism' | 'knight' | 'cipher';

export type ArenaGameMode = 'standard' | 'blitz' | 'survival';

export type RankedDivision = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond' | 'Grandmaster';

export interface MatrixShapeCell {
  shape: 'circle' | 'triangle' | 'square' | 'diamond' | 'hexagon';
  fill: 'solid' | 'outline' | 'striped';
  rotation: number;
  count: number;
  dotCenter?: boolean;
}

export interface VisualMatrixData {
  grid: (MatrixShapeCell | null)[]; // 9 items, index 8 is null (the missing piece)
  optionVisuals: MatrixShapeCell[]; // 4 options matching options[]
}

export type PuzzleMechanicType = 'choice' | 'anagram' | 'sequence' | 'deduction';

export interface AnagramPuzzleData {
  scrambledLetters: string[];
  targetWord: string;
}

export interface SequencePuzzleData {
  fixedItems: string[];
  tilePool: string[];
  correctSequence: string[];
}

export interface DeductionGridData {
  rows: string[];
  cols: string[];
  clues: string[];
  solution: Record<string, string>;
}

export interface QuizQuestion {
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

export interface PackComment {
  id: string;
  playerId: string;
  handle: string;
  displayName: string;
  avatarId: AvatarId;
  text: string;
  createdAt: string;
}

export interface PackSocialStats {
  upvoterIds: string[];
  playCount: number;
  comments: PackComment[];
}

export interface ChallengePack {
  id: string;
  title: string;
  subtitle: string;
  discipline: Discipline;
  difficulty: Difficulty;
  estimatedMinutes: number;
  basePoints: number;
  isDaily?: boolean;
  dailyNumber?: number;
  dateLabel?: string;
  authorHandle?: string;
  remixedFromTitle?: string;
  isCustom?: boolean;
  isAiGenerated?: boolean;
  questions: QuizQuestion[];
}

export interface DailyEdition {
  id: string;
  dailyNumber: number;
  dateLabel: string;
  packId: string;
  isAiGenerated?: boolean;
  question: QuizQuestion;
}

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  unlockedAt?: string;
}

export interface AttemptRecord {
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

export interface SubmittedAnswerRecord {
  questionId: string;
  chosenIndex?: number;
  chosenLabel?: string;
  chosenText?: string;
}

export interface DisciplineStats {
  riddlesCorrect: number;
  riddlesTotal: number;
  iqCorrect: number;
  iqTotal: number;
  englishCorrect: number;
  englishTotal: number;
}

export interface PlayerProfile {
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

export interface StreakTitleMilestone {
  days: number;
  title: string;
  rewardNote: string;
}

export interface SeasonTrophy {
  id: string;
  title: string;
  category: string;
  requirement: string;
  checkEarned: (player: PlayerProfile) => boolean;
}

export interface DuelParticipantResult {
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

export interface FriendDuel {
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

export interface LiveDuelParticipant {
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

export interface LiveDuelSpectator {
  playerId: string;
  handle: string;
  displayName: string;
  avatarId: AvatarId;
  connected: boolean;
}

export type PartyReactionKey = 'clap' | 'fire' | 'brain' | 'gg';

export interface PartyReactionEvent {
  id: string;
  playerId: string;
  handle: string;
  displayName: string;
  reaction: PartyReactionKey;
  createdAt: number;
}

export interface LiveDuelRoom {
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
  spectators?: LiveDuelSpectator[];
}

export interface TournamentEntry {
  playerId: string;
  handle: string;
  displayName: string;
  avatarId: AvatarId;
  bestScore: number;
  bestTimeSeconds: number;
  attempts: number;
  updatedAt: string;
}

export interface WeeklyTournament {
  id: string;
  title: string;
  subtitle: string;
  packId: string;
  weekLabel: string;
  endDateLabel: string;
  prizeBadgeId: string;
  entries: TournamentEntry[];
}

export interface SquadMessage {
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

export interface Squad {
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

export interface SquadWarScoreEntry {
  playerId: string;
  handle: string;
  displayName: string;
  score: number;
  timeSeconds: number;
  completedAt: string;
}

export interface SquadWar {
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

export interface BootstrapPayload {
  currentPlayer: PlayerProfile;
  sessionToken?: string;
  leaderboard: PlayerProfile[];
  duels: FriendDuel[];
  customPacks: ChallengePack[];
  aiDailyEditions: DailyEdition[];
  packStats: Record<string, PackSocialStats>;
  tournament: WeeklyTournament;
  squads: Squad[];
  squadWars: SquadWar[];
  dailySolveRate: number;
  dailyAvgSeconds: number;
}
