import { lazy, Suspense, useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ChevronRight,
  Crown,
  Flame,
  Gamepad2,
  Gift,
  Headphones,
  MessageCircle,
  RefreshCw,
  Send,
  Sparkles,
  Ticket,
  Trophy,
  Volume2,
  Wallet,
} from 'lucide-react';
import { AppLanguage, AppPage, GameBetRecord, UserProfile } from '../types';
import { getCopy } from '../utils/i18n';
import { MiniGameId, PredictionGameId } from '../utils/periodEngine';
import { KERALA_DRAWS } from './games/ArcadeSuiteGames';

const LotteryGames = lazy(() =>
  import('./games/LotteryGames').then((m) => ({ default: m.LotteryGames }))
);
const MiniGames = lazy(() =>
  import('./games/MiniGames').then((m) => ({ default: m.MiniGames }))
);
const ArcadeSuiteGames = lazy(() =>
  import('./games/ArcadeSuiteGames').then((m) => ({ default: m.ArcadeSuiteGames }))
);
const ScriptCasinoLobby = lazy(() =>
  import('./games/ScriptCasinoLobby').then((m) => ({ default: m.ScriptCasinoLobby }))
);

export type ActiveHomeGame =
  | { kind: 'lottery'; id: PredictionGameId }
  | { kind: 'mini'; id: MiniGameId; keralaDraw?: string }
  | null;

type LobbyCategory = 'popular' | 'casino' | 'lottery' | 'kerala' | 'minigames';

interface HomePageProps {
  user: UserProfile;
  phoneToken: string | null;
  gameBets: GameBetRecord[];
  language: AppLanguage;
  activeGame: ActiveHomeGame;
  officialChannelUrl?: string;
  supportChannelUrl?: string;
  onSelectGame: (game: ActiveHomeGame) => void;
  onUserUpdated: (partial: Partial<UserProfile>) => void;
  onGameBetsUpdated: (bets: GameBetRecord[]) => void;
  onSyncAccount: () => Promise<void>;
  onNavigateWallet: (tab: 'deposit' | 'withdraw') => void;
  onNavigatePage: (page: AppPage) => void;
}

const LEGACY_MINI_IDS = new Set<MiniGameId>(['aviator', 'mines', 'plinko', 'coinflip']);

const LOTTERY_GAMES: {
  id: PredictionGameId;
  title: string;
  image: string;
}[] = [
  { id: 'wingo', title: 'WINGO', image: '/src/assets/images/game_wingo_card_1797163095392.jpg' },
  { id: 'k3', title: 'K3 LOTTERY', image: '/src/assets/images/game_k3_card_1797163094724.jpg' },
  { id: '5d', title: '5D LOTTERY', image: '/src/assets/images/game_5d_card_1797163096243.jpg' },
  { id: 'trxwingo', title: 'TRX WINGO', image: '/src/assets/images/game_trxwingo_ai_1797123852072.jpg' },
];

// Distinct signature-colored logos matching the user's reference game cards
function DistinctGameLogo({ id }: { id: MiniGameId }) {
  switch (id) {
    case 'plinko':
      return (
        <div className="w-full h-full bg-gradient-to-b from-[#168BB0] via-[#116E8E] to-[#0B4F69] flex flex-col items-center justify-center relative overflow-hidden p-4">
          <svg
            viewBox="0 0 120 160"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none opacity-25"
            aria-hidden="true"
          >
            <path d="M-10,115 Q50,70 130,98 L130,165 L-10,165 Z" fill="#FFFFFF" opacity="0.16" />
            <path d="M-10,132 Q65,96 130,122 L130,165 L-10,165 Z" fill="#FFFFFF" opacity="0.14" />
          </svg>
          <span className="absolute top-2.5 left-3 text-xl sm:text-2xl font-black text-white leading-none tracking-tight">
            Pl
          </span>
          <svg viewBox="0 0 100 100" className="w-20 h-20 relative z-10 -mt-1" aria-hidden="true">
            {/* Top ball above peg triangle */}
            <circle cx="50" cy="18" r="5" fill="none" stroke="#FFFFFF" strokeWidth="3" />
            {/* Rounded Plinko triangle frame */}
            <path
              d="M44,29 L16,74 Q12,81 20,81 L80,81 Q88,81 84,74 L56,29 Q50,21 44,29 Z"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="3.2"
              strokeLinejoin="round"
            />
            {/* Peg circles inside triangle */}
            <circle cx="50" cy="39" r="2.2" fill="#FFFFFF" />
            <circle cx="42" cy="51" r="2.3" fill="#FFFFFF" />
            <circle cx="58" cy="51" r="3.8" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
            <circle cx="34" cy="63" r="3.6" fill="none" stroke="#FFFFFF" strokeWidth="2.4" />
            <circle cx="50" cy="63" r="2.2" fill="#FFFFFF" />
            <circle cx="66" cy="63" r="2.2" fill="#FFFFFF" />
            <circle cx="27" cy="73" r="2.1" fill="#FFFFFF" />
            <circle cx="42" cy="73" r="2.1" fill="#FFFFFF" />
            <circle cx="57" cy="73" r="2.1" fill="#FFFFFF" />
            <circle cx="72" cy="73" r="2.1" fill="#FFFFFF" />
          </svg>
        </div>
      );
    case 'coinflip':
      return (
        <div className="w-full h-full bg-gradient-to-b from-[#176485] via-[#13526E] to-[#0D3E55] flex flex-col items-center justify-center relative overflow-hidden p-4">
          <svg
            viewBox="0 0 120 160"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none opacity-25"
            aria-hidden="true"
          >
            <path d="M-10,108 Q55,74 130,96 L130,165 L-10,165 Z" fill="#FFFFFF" opacity="0.16" />
            <path d="M-10,126 Q62,92 130,118 L130,165 L-10,165 Z" fill="#FFFFFF" opacity="0.14" />
          </svg>
          <svg viewBox="0 0 100 100" className="w-22 h-22 relative z-10 -mt-1" aria-hidden="true">
            <circle cx="50" cy="50" r="38" fill="none" stroke="#FFFFFF" strokeWidth="3" />
            <circle cx="50" cy="50" r="31.5" fill="none" stroke="#FFFFFF" strokeWidth="2.6" />
            {/* Left & right flanking mini stars */}
            <path
              d="M27,48 L31,52 L28,57 L34,55 L34,47 L27,48 Z"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <path
              d="M73,48 L69,52 L72,57 L66,55 L66,47 L73,48 Z"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            {/* Main rounded center star */}
            <path
              d="M50,31 L55.4,42 L67.6,43.8 L58.8,52.3 L60.9,64.4 L50,58.7 L39.1,64.4 L41.2,52.3 L32.4,43.8 L44.6,42 Z"
              fill="#12506B"
              stroke="#FFFFFF"
              strokeWidth="3"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      );
    case 'dice':
      return (
        <div className="w-full h-full bg-gradient-to-b from-[#B35CF5] via-[#8B2CE2] to-[#5F17B6] flex flex-col items-center justify-center relative overflow-hidden p-4">
          <svg
            viewBox="0 0 120 160"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none opacity-25"
            aria-hidden="true"
          >
            <path d="M-10,110 Q48,74 130,96 L130,165 L-10,165 Z" fill="#FFFFFF" opacity="0.18" />
            <path d="M-10,130 Q58,95 130,120 L130,165 L-10,165 Z" fill="#FFFFFF" opacity="0.15" />
          </svg>
          <svg viewBox="0 0 100 100" className="w-22 h-22 relative z-10 -mt-1" aria-hidden="true">
            {/* Back right upright die */}
            <rect
              x="47"
              y="33"
              width="38"
              height="38"
              rx="6"
              fill="#8126D4"
              stroke="#FFFFFF"
              strokeWidth="2.8"
            />
            <rect
              x="51.5"
              y="37.5"
              width="29"
              height="29"
              rx="3.5"
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity="0.65"
              strokeWidth="1.4"
            />
            <circle cx="58" cy="44" r="3" fill="#FFFFFF" />
            <circle cx="74" cy="44" r="3" fill="#FFFFFF" />
            <circle cx="58" cy="60" r="3" fill="#FFFFFF" />
            <circle cx="74" cy="60" r="3" fill="#FFFFFF" />
            {/* Front left rotated diamond die */}
            <g transform="rotate(45 36 52)">
              <rect
                x="17"
                y="33"
                width="38"
                height="38"
                rx="6"
                fill="#9233E8"
                stroke="#FFFFFF"
                strokeWidth="3"
              />
              <rect
                x="21.5"
                y="37.5"
                width="29"
                height="29"
                rx="3.5"
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity="0.7"
                strokeWidth="1.4"
              />
              <circle cx="28" cy="44" r="3" fill="#FFFFFF" />
              <circle cx="44" cy="44" r="3" fill="#FFFFFF" />
              <circle cx="28" cy="60" r="3" fill="#FFFFFF" />
              <circle cx="44" cy="60" r="3" fill="#FFFFFF" />
            </g>
          </svg>
        </div>
      );
    case 'limbo':
      return (
        <div className="w-full h-full bg-gradient-to-b from-[#20429E] via-[#1B3283] to-[#152464] flex flex-col items-center justify-center relative overflow-hidden p-4">
          <svg
            viewBox="0 0 120 160"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none opacity-20"
            aria-hidden="true"
          >
            <path d="M-10,115 Q52,82 130,104 L130,165 L-10,165 Z" fill="#FFFFFF" opacity="0.2" />
            <path d="M-10,132 Q66,102 130,126 L130,165 L-10,165 Z" fill="#FFFFFF" opacity="0.16" />
          </svg>
          <svg viewBox="0 0 100 100" className="w-22 h-22 relative z-10 -mt-1" aria-hidden="true">
            {/* Solid white puffing exhaust cloud */}
            <g fill="#FFFFFF">
              <circle cx="66" cy="70" r="5" />
              <circle cx="72" cy="75" r="5.5" />
              <circle cx="79" cy="79" r="5" />
              <circle cx="85" cy="83" r="4" />
            </g>
            {/* Tilted outline rocketship */}
            <g transform="rotate(-45 45 48)">
              {/* Side fins */}
              <path
                d="M35,50 L24,62 L35,62 Z"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              <path
                d="M55,50 L66,62 L55,62 Z"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              {/* Bottom exhaust nozzle */}
              <rect
                x="39"
                y="63"
                width="12"
                height="5"
                rx="1.5"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="2.5"
              />
              {/* Main rocket fuselage */}
              <path
                d="M45,16 C56,28 57,46 53,63 L37,63 C33,46 34,28 45,16 Z"
                fill="#1A307E"
                stroke="#FFFFFF"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              {/* Nose cone arc */}
              <path d="M38,31 Q45,27 52,31" fill="none" stroke="#FFFFFF" strokeWidth="2.2" />
              {/* Porthole */}
              <circle cx="45" cy="43" r="6" fill="none" stroke="#FFFFFF" strokeWidth="2.6" />
              <circle cx="45" cy="43" r="2" fill="#FFFFFF" />
            </g>
          </svg>
        </div>
      );
    case 'hilo':
      return (
        <div className="w-full h-full bg-gradient-to-b from-[#E59E22] via-[#D88716] to-[#C26E0A] flex flex-col items-center justify-center relative overflow-hidden p-4">
          <svg
            viewBox="0 0 120 160"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none opacity-20"
            aria-hidden="true"
          >
            <path d="M-10,115 Q52,78 130,100 L130,165 L-10,165 Z" fill="#FFFFFF" opacity="0.22" />
            <path d="M-10,132 Q65,98 130,122 L130,165 L-10,165 Z" fill="#FFFFFF" opacity="0.16" />
          </svg>
          <span className="absolute top-2.5 left-3 text-xl sm:text-2xl font-black text-white leading-none tracking-tight">
            Hi
          </span>
          <svg viewBox="0 0 100 100" className="w-22 h-22 relative z-10 mt-1" aria-hidden="true">
            {/* Up arrow above left card */}
            <path
              d="M34,37 L34,20 M27,27 L34,20 L41,27"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Left Ace card */}
            <rect
              x="19"
              y="43"
              width="30"
              height="40"
              rx="4.5"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.8"
            />
            <path d="M24,52 L24,48 L28,48 M44,74 L44,78 L40,78" fill="none" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
            <text
              x="34"
              y="69"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="18"
              fontWeight="900"
              fontFamily="sans-serif"
            >
              A
            </text>

            {/* Right Heart card */}
            <rect
              x="53"
              y="22"
              width="30"
              height="40"
              rx="4.5"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.8"
            />
            <path d="M58,31 L58,27 L62,27 M78,53 L78,57 L74,57" fill="none" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
            <path
              d="M68,49 C68,49 60,44 60,39 C60,36.4 62.2,34.8 64.5,34.8 C66.2,34.8 67.4,35.8 68,37 C68.6,35.8 69.8,34.8 71.5,34.8 C73.8,34.8 76,36.4 76,39 C76,44 68,49 68,49 Z"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            {/* Down arrow below right card */}
            <path
              d="M68,68 L68,85 M61,78 L68,85 L75,78"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      );
    default:
      return (
        <div className="w-full h-full bg-gradient-to-br from-[#1D4ED8] to-[#0F172A] flex items-center justify-center">
          <Gamepad2 className="w-10 h-10 text-amber-300" />
        </div>
      );
  }
}

const MINI_AND_STAKE_GAMES: {
  id: MiniGameId;
  title: string;
  rtp: string;
  rtpBadgeClass: string;
  image?: string;
}[] = [
  {
    id: 'aviator',
    title: 'AVIATOR',
    rtp: '96.21%',
    rtpBadgeClass: 'bg-[#BE123C]',
    image: '/src/assets/images/game_aviator_ai_1797120539783.jpg',
  },
  {
    id: 'mines',
    title: 'MINES',
    rtp: '96.80%',
    rtpBadgeClass: 'bg-[#B91C1C]',
    image: '/assets/aistudio/Screenshot_2026-12-18-01-48-30-494_com.RAXI.WIN.app-edit_ab4f7587.jpg',
  },
  { id: 'plinko', title: 'PLINKO', rtp: '97.00%', rtpBadgeClass: 'bg-[#0E7490]' },
  { id: 'coinflip', title: 'COIN FLIP', rtp: '97.00%', rtpBadgeClass: 'bg-[#115E78]' },
  { id: 'dice', title: 'DICE', rtp: '98.00%', rtpBadgeClass: 'bg-[#6D28D9]' },
  { id: 'limbo', title: 'LIMBO', rtp: '96.00%', rtpBadgeClass: 'bg-[#1E3A8A]' },
  { id: 'hilo', title: 'HILO', rtp: '97.50%', rtpBadgeClass: 'bg-[#B45309]' },
];

export function HomePage({
  user,
  phoneToken,
  gameBets,
  language,
  activeGame,
  officialChannelUrl,
  supportChannelUrl,
  onSelectGame,
  onUserUpdated,
  onGameBetsUpdated,
  onSyncAccount,
  onNavigateWallet,
  onNavigatePage,
}: HomePageProps) {
  const [category, setCategory] = useState<LobbyCategory>('popular');
  const [refreshing, setRefreshing] = useState(false);
  const [liveRankings, setLiveRankings] = useState(() => [
    { id: '841029', name: 'Aarav***841', amount: 48920, delta: 420 },
    { id: '217643', name: 'Vikram***217', amount: 36450, delta: 180 },
    { id: '690315', name: 'Priya***690', amount: 29180, delta: -120 },
    { id: '504882', name: 'Rohan***504', amount: 21740, delta: 260 },
    { id: '112947', name: 'Karthik***112', amount: 17290, delta: -85 },
    { id: '734521', name: 'Anjali***734', amount: 14860, delta: 310 },
    { id: '928164', name: 'Dev***928', amount: 12430, delta: 145 },
  ]);

  const [recentWinsTicker, setRecentWinsTicker] = useState(() => [
    { name: 'Aarav***782', game: 'WinGo 30S', amount: 1960 },
    { name: 'Sneha***419', game: 'Aviator', amount: 4250 },
    { name: 'Rohan***903', game: 'K3 Lottery', amount: 2880 },
    { name: 'Vikram***154', game: 'Mines', amount: 3120 },
    { name: 'Priya***621', game: '5D Lottery', amount: 3400 },
    { name: 'Karthik***338', game: 'TrxWinGo', amount: 1580 },
    { name: 'Anjali***547', game: 'Plinko', amount: 2790 },
    { name: 'Dev***812', game: 'Coin Flip', amount: 2170 },
    { name: 'Neha***269', game: 'Dice', amount: 1840 },
    { name: 'Suhani***604', game: 'Limbo', amount: 3650 },
    { name: 'Rahul***491', game: 'HiLo', amount: 4320 },
    { name: 'Manoj***715', game: 'WinGo 1Min', amount: 2150 },
  ]);

  useEffect(() => {
    const tickerTimer = window.setInterval(() => {
      setLiveRankings((prev) => {
        const updated = prev.map((row) => {
          const swing = Math.round((Math.random() - 0.42) * 1450);
          const nextAmount = Math.max(8500, row.amount + swing);
          return { ...row, amount: nextAmount, delta: swing };
        });
        return updated.sort((a, b) => b.amount - a.amount);
      });
      setRecentWinsTicker((prev) =>
        prev.map((w) => {
          const bump = Math.round((Math.random() - 0.35) * 420);
          return { ...w, amount: Math.max(300, w.amount + bump) };
        })
      );
    }, 2800);
    return () => window.clearInterval(tickerTimer);
  }, []);

  const t = getCopy(language).home;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onSyncAccount();
    } finally {
      window.setTimeout(() => setRefreshing(false), 350);
    }
  };

  if (activeGame?.kind === 'lottery') {
    return (
      <Suspense fallback={<div className="py-12 text-center text-xs text-slate-500">Loading game...</div>}>
        <LotteryGames
          gameId={activeGame.id}
          user={user}
          phoneToken={phoneToken}
          gameBets={gameBets}
          onBack={() => onSelectGame(null)}
          onUserUpdated={onUserUpdated}
          onGameBetsUpdated={onGameBetsUpdated}
          onSyncAccount={onSyncAccount}
          onNavigateWallet={onNavigateWallet}
          onNavigateNotifications={() => onNavigatePage('notifications')}
        />
      </Suspense>
    );
  }

  if (activeGame?.kind === 'mini') {
    const isLegacy = LEGACY_MINI_IDS.has(activeGame.id);
    return (
      <Suspense fallback={<div className="py-12 text-center text-xs text-slate-500">Loading arena...</div>}>
        {isLegacy ? (
          <MiniGames
            gameId={activeGame.id}
            user={user}
            phoneToken={phoneToken}
            gameBets={gameBets}
            onBack={() => onSelectGame(null)}
            onUserUpdated={onUserUpdated}
            onGameBetsUpdated={onGameBetsUpdated}
            onSyncAccount={onSyncAccount}
            onNavigateWallet={onNavigateWallet}
          />
        ) : (
          <ArcadeSuiteGames
            gameId={activeGame.id}
            initialKeralaCode={activeGame.keralaDraw}
            user={user}
            phoneToken={phoneToken}
            gameBets={gameBets}
            onBack={() => onSelectGame(null)}
            onUserUpdated={onUserUpdated}
            onGameBetsUpdated={onGameBetsUpdated}
            onSyncAccount={onSyncAccount}
            onNavigateWallet={onNavigateWallet}
          />
        )}
      </Suspense>
    );
  }

  const showAll = category === 'popular';

  const leaderboard = liveRankings.slice(0, 5).map((row, idx) => ({
    rank: idx + 1,
    id: row.id,
    name: row.name,
    delta: row.delta,
    amount: `₹${row.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
  }));

  const resolvedOfficialUrl =
    officialChannelUrl && officialChannelUrl.startsWith('http')
      ? officialChannelUrl
      : 'https://t.me/maharajgamesofficial';
  const resolvedSupportUrl =
    supportChannelUrl && supportChannelUrl.startsWith('http')
      ? supportChannelUrl
      : 'https://t.me/maharajgamessupport';

  return (
    <div className="space-y-5">
      {/* Compact Orange Wallet Balance & Quick Actions Hero */}
      <div className="royal-blue-gradient text-white rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg relative overflow-hidden">
        <div
          className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-white/10 pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute right-12 -bottom-12 w-32 h-32 rounded-full bg-amber-300/15 pointer-events-none"
          aria-hidden="true"
        />

        <div className="space-y-1 relative z-10">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-100">
            <Wallet className="w-4 h-4" />
            <span>
              {t.walletBalance} · UID {user.uidNumber}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="text-3xl font-mono font-extrabold tabular-nums text-white drop-shadow-xs">
              ₹{user.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <button
              type="button"
              onClick={() => void handleRefresh()}
              aria-label="Refresh wallet balance"
              className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center text-white cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 relative z-10">
          <button
            type="button"
            onClick={() => onNavigateWallet('deposit')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-[#C2410C] font-extrabold text-xs hover:bg-orange-50 cursor-pointer whitespace-nowrap shadow-sm"
          >
            <ArrowDownToLine className="w-4 h-4" />
            {t.deposit}
          </button>
          <button
            type="button"
            onClick={() => onNavigateWallet('withdraw')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-orange-950/30 border border-white/30 text-white font-bold text-xs hover:bg-orange-950/45 cursor-pointer whitespace-nowrap"
          >
            <ArrowUpFromLine className="w-4 h-4" />
            {t.withdraw}
          </button>
          <button
            type="button"
            onClick={() => onNavigatePage('vip')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-300 text-amber-950 font-black text-xs hover:bg-amber-200 cursor-pointer whitespace-nowrap shadow-sm"
          >
            <Crown className="w-4 h-4" />
            VIP{user.vipLevel || 0}
          </button>
        </div>
      </div>

      {/* Live Notice Strip */}
      <div className="bg-white border border-orange-200 rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3 shadow-xs">
        <button
          type="button"
          onClick={() => onNavigatePage('notifications')}
          className="flex items-center gap-2.5 text-xs text-slate-700 hover:text-[#EA580C] min-w-0 text-left cursor-pointer flex-1"
        >
          <Volume2 className="w-4 h-4 text-[#EA580C] shrink-0" />
          <span className="truncate font-medium">{t.welcomeNotice}</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigatePage('notifications')}
          className="px-3.5 py-1 rounded-full bg-[#EA580C] hover:bg-[#C2410C] text-white text-[11px] font-bold shrink-0 cursor-pointer"
        >
          Detail
        </button>
      </div>

      {/* POPULAR GAMES SPOTLIGHT (01 / 02 Featured Cards) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-[#EA580C]" />
            <h2 className="text-base sm:text-lg font-extrabold text-[#1C1917]">Popular Games</h2>
          </div>
          <span className="text-xs font-semibold text-[#C2410C]">Trending Now</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onSelectGame({ kind: 'lottery', id: 'wingo' })}
            className="group relative bg-gradient-to-r from-[#FFEDD5] via-[#FFF7ED] to-white border border-orange-200 hover:border-[#EA580C] rounded-2xl p-3.5 flex items-center justify-between gap-3 shadow-xs cursor-pointer text-left transition-all"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-orange-200 shadow-xs">
                <img
                  src="/src/assets/images/game_wingo_card_1797163095392.jpg"
                  alt="WinGo 30S"
                  decoding="async"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
                <span className="absolute top-0 left-0 px-1.5 py-0.5 rounded-br-lg bg-[#EA580C] text-white text-[10px] font-black font-mono">
                  01
                </span>
              </div>
              <div className="min-w-0">
                <div className="text-sm font-black text-[#1C1917]">WINGO 30S / 1M</div>
                <div className="text-[11px] font-semibold text-[#C2410C] mt-0.5">
                  Fast Color Prediction
                </div>
                <div className="text-[10px] font-mono font-bold text-emerald-700 mt-1">
                  RTP 97.6% · LIVE
                </div>
              </div>
            </div>
            <span className="px-3 py-1.5 rounded-lg bg-[#EA580C] text-white text-xs font-extrabold shrink-0">
              Play
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectGame({ kind: 'mini', id: 'aviator' })}
            className="group relative bg-gradient-to-r from-[#FFE4E6]/70 via-[#FFF7ED] to-white border border-orange-200 hover:border-[#EA580C] rounded-2xl p-3.5 flex items-center justify-between gap-3 shadow-xs cursor-pointer text-left transition-all"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-orange-200 shadow-xs">
                <img
                  src="/src/assets/images/game_aviator_ai_1797120539783.jpg"
                  alt="Aviator"
                  decoding="async"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
                <span className="absolute top-0 left-0 px-1.5 py-0.5 rounded-br-lg bg-[#BE123C] text-white text-[10px] font-black font-mono">
                  02
                </span>
              </div>
              <div className="min-w-0">
                <div className="text-sm font-black text-[#1C1917]">AVIATOR CRASH</div>
                <div className="text-[11px] font-semibold text-[#BE123C] mt-0.5">
                  Cashout Multiplier
                </div>
                <div className="text-[10px] font-mono font-bold text-emerald-700 mt-1">
                  RTP 96.2% · HOT
                </div>
              </div>
            </div>
            <span className="px-3 py-1.5 rounded-lg bg-[#EA580C] text-white text-xs font-extrabold shrink-0">
              Play
            </span>
          </button>
        </div>
      </section>

      {/* WINNING NOW STRIP */}
      <div className="bg-white border border-orange-100 rounded-2xl p-3 shadow-xs overflow-hidden">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1C1917]">
            <Sparkles className="w-4 h-4 text-[#EA580C]" />
            <span>Winning Now</span>
          </div>
          <span className="text-[10px] font-bold text-emerald-700">Live Payouts</span>
        </div>
        <div className="overflow-hidden">
          <div className="animate-marquee gap-4 pr-4">
            {[...recentWinsTicker, ...recentWinsTicker].map((w, idx) => (
              <div
                key={`${w.name}_${idx}`}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-orange-50/70 border border-orange-100 mr-3 text-xs shrink-0"
              >
                <span className="font-mono font-bold text-slate-700">{w.name}</span>
                <span className="text-slate-500">{w.game}</span>
                <span className="font-mono font-extrabold text-emerald-700 tabular-nums">
                  ₹{w.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Lobby Category Tabs (Sports / Saba Removed) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: 'popular', label: 'Popular' },
            { id: 'casino', label: 'Casino' },
            { id: 'lottery', label: 'Lottery' },
            { id: 'kerala', label: 'Kerala' },
            { id: 'minigames', label: 'Mini Games' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setCategory(tab.id)}
            className={`px-4 py-2 rounded-full text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
              category === tab.id
                ? 'royal-blue-gradient text-white shadow-sm'
                : 'bg-white border border-orange-200 text-slate-700 hover:border-[#EA580C] hover:text-[#EA580C]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* LOTTERY (ALL 4 — Logos Unchanged) */}
      {(showAll || category === 'lottery') && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-[#EA580C] text-white font-extrabold text-xs flex items-center justify-center">
                4
              </span>
              <h2 className="text-base sm:text-lg font-extrabold text-[#1C1917]">{t.lottery}</h2>
            </div>
            <span className="text-xs text-slate-500">{t.periodSyncLabel}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            {LOTTERY_GAMES.map((game) => (
              <button
                key={game.id}
                type="button"
                onClick={() => onSelectGame({ kind: 'lottery', id: game.id })}
                className="group relative aspect-[3/4] rounded-2xl overflow-hidden border border-orange-200 hover:border-[#EA580C] transition-all text-left cursor-pointer shadow-md bg-white"
              >
                <img
                  src={game.image}
                  alt={game.title}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-stone-950/90 via-orange-950/40 to-transparent" />
                <div className="absolute inset-x-2 bottom-2.5 text-center">
                  <div className="text-xs sm:text-sm font-extrabold tracking-wide text-white drop-shadow">
                    {game.title}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* CASINO (Script.Casino Games API Only — No Slots) */}
      {(showAll || category === 'casino') && (
        <Suspense fallback={<div className="py-10 text-center text-xs text-slate-500">Loading casino...</div>}>
          <ScriptCasinoLobby
            user={user}
            phoneToken={phoneToken}
            onSyncAccount={onSyncAccount}
          />
        </Suspense>
      )}

      {/* TWIN PROMO CARDS (Invite & Earn + Deposit Wheel) */}
      {showAll && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onNavigatePage('promotion')}
            className="rounded-2xl p-4 bg-gradient-to-r from-[#FF7A18] to-[#EA580C] text-white flex items-center justify-between gap-3 text-left shadow-md hover:-translate-y-0.5 transition-transform cursor-pointer"
          >
            <div className="space-y-1">
              <div className="text-xs font-bold text-orange-100 uppercase tracking-wider">
                Referral Program
              </div>
              <div className="text-lg font-black leading-tight">Invite &amp; Earn</div>
              <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white text-[#C2410C] text-[11px] font-extrabold mt-1">
                <span>Claim Now</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="w-14 h-14 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Gift className="w-8 h-8 text-amber-200" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigatePage('wheel')}
            className="rounded-2xl p-4 bg-gradient-to-r from-[#F59E0B] via-[#EA580C] to-[#DC2626] text-white flex items-center justify-between gap-3 text-left shadow-md hover:-translate-y-0.5 transition-transform cursor-pointer"
          >
            <div className="space-y-1">
              <div className="text-xs font-bold text-amber-100 uppercase tracking-wider">
                Free Daily Spin
              </div>
              <div className="text-lg font-black leading-tight">Win ₹200 Wheel</div>
              <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-300 text-amber-950 text-[11px] font-extrabold mt-1">
                <span>Spin Now</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>
            <div
              className="w-14 h-14 rounded-full border-2 border-white flex items-center justify-center shrink-0 shadow-inner"
              style={{
                background:
                  'conic-gradient(#EA580C 0deg 60deg, #FEF08A 60deg 120deg, #DC2626 120deg 180deg, #FEF08A 180deg 240deg, #F97316 240deg 300deg, #FEF08A 300deg 360deg)',
              }}
            >
              <span className="w-7 h-7 rounded-full bg-white text-[#C2410C] text-[9px] font-black flex items-center justify-center">
                ₹200
              </span>
            </div>
          </button>
        </div>
      )}

      {/* KERALA DAILY LOTTERIES */}
      {(showAll || category === 'kerala') && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Ticket className="w-5 h-5 text-[#EA580C]" />
              <h2 className="text-base sm:text-lg font-extrabold text-[#1C1917]">Kerala Lotteries</h2>
            </div>
            <span className="text-xs font-bold text-[#C2410C]">PRIZE 1 Crore · ₹50</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {KERALA_DRAWS.map((card) => (
              <button
                key={card.code}
                type="button"
                onClick={() => onSelectGame({ kind: 'mini', id: 'kerala', keralaDraw: card.code })}
                className={`relative rounded-2xl p-4 bg-gradient-to-br ${card.cardGradient} text-white text-left space-y-3 shadow-md hover:-translate-y-0.5 transition-transform cursor-pointer overflow-hidden`}
              >
                <div className="absolute right-2 bottom-6 w-28 h-16 rounded-lg bg-white/15 border border-white/20 p-1.5 pointer-events-none rotate-2">
                  <div className="text-[8px] font-bold opacity-85">FIRST PRIZE ₹1 Cr</div>
                  <div className="text-[8px] font-mono opacity-75 mt-1">2nd ₹30L · 3rd ₹5L</div>
                  <div className="h-3 w-full bg-white/30 rounded-xs mt-1.5" />
                </div>

                <div className="relative z-10 flex items-center justify-between gap-2">
                  <div className="text-sm sm:text-base font-black tracking-wide leading-tight">
                    {card.name}
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-black/25 text-[11px] font-mono font-bold shrink-0">
                    {card.code}
                  </span>
                </div>

                <div className="relative z-10 flex items-center gap-2 py-1">
                  <span className="px-2 py-0.5 rounded-full bg-amber-300 text-slate-950 text-[10px] font-black uppercase">
                    PRIZE
                  </span>
                  <span className="text-lg font-extrabold tracking-tight drop-shadow">1 Crore</span>
                </div>

                <div className="relative z-10 flex items-center justify-between pt-2 border-t border-white/20 text-xs font-bold">
                  <span>⏱ {card.timeLabel}</span>
                  <span className="text-sm font-mono font-black">₹50</span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* MINI GAMES & ORIGINALS (7 Games) */}
      {(showAll || category === 'minigames') && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Flame className="w-5 h-5 text-[#EA580C]" />
              <h2 className="text-base sm:text-lg font-extrabold text-[#1C1917]">
                {t.miniGames} &amp; Originals
              </h2>
            </div>
            <span className="text-xs text-slate-500">{t.instantPlay}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {MINI_AND_STAKE_GAMES.map((game) => (
              <button
                key={game.id}
                type="button"
                onClick={() => onSelectGame({ kind: 'mini', id: game.id })}
                className="group flex flex-col gap-1.5 text-left cursor-pointer"
              >
                <div className="relative aspect-[3/4] w-full rounded-2xl overflow-hidden border border-orange-200 group-hover:border-[#EA580C] transition-all shadow-md bg-slate-900">
                  {game.image ? (
                    <>
                      <img
                        src={game.image}
                        alt={game.title}
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className={`w-full h-full object-cover transition-transform duration-300 ${
                          game.id === 'mines'
                            ? 'object-top scale-[1.16] group-hover:scale-[1.22]'
                            : 'group-hover:scale-105'
                        }`}
                      />
                      <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-slate-950/90 to-transparent" />
                    </>
                  ) : (
                    <DistinctGameLogo id={game.id} />
                  )}
                  <div className="absolute inset-x-2 bottom-2.5 text-center">
                    <div className="text-xs sm:text-sm font-extrabold tracking-wide text-white drop-shadow">
                      {game.title}
                    </div>
                  </div>
                </div>

                <div
                  className={`w-full rounded-lg ${game.rtpBadgeClass} px-2.5 py-1 flex items-center justify-between text-white text-[11px] font-semibold tabular-nums`}
                >
                  <span className="opacity-90">RTP</span>
                  <span className="font-mono font-bold">{game.rtp}</span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* RANKINGS PODIUM (Inspired by reference video) */}
      {showAll && (
        <section className="bg-white border border-orange-200 rounded-3xl p-4 sm:p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-[#EA580C]" />
              <h2 className="text-base sm:text-lg font-extrabold text-[#1C1917]">Top Rankings</h2>
            </div>
            <span className="text-xs font-bold text-[#C2410C]">Today&apos;s Winners</span>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3 items-end pt-2">
            {/* #2 */}
            <div className="rounded-2xl bg-gradient-to-b from-slate-100 to-white border border-slate-200 p-3 text-center space-y-0.5">
              <div className="w-8 h-8 rounded-full bg-slate-300 text-slate-900 font-black text-xs mx-auto flex items-center justify-center">
                2
              </div>
              <div className="text-[11px] font-bold text-slate-800 truncate">
                {leaderboard[1].name}
              </div>
              <div className="text-[9px] font-mono text-slate-400">ID {leaderboard[1].id}</div>
              <div className="text-xs font-mono font-extrabold text-[#C2410C] truncate tabular-nums">
                {leaderboard[1].amount}
              </div>
              <div className={`text-[9px] font-mono font-bold ${leaderboard[1].delta >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                {leaderboard[1].delta >= 0 ? `+₹${leaderboard[1].delta}` : `-₹${Math.abs(leaderboard[1].delta)}`}
              </div>
            </div>

            {/* #1 */}
            <div className="rounded-2xl bg-gradient-to-b from-[#FFEDD5] to-[#FFF7ED] border-2 border-[#F59E0B] p-3.5 text-center space-y-1 shadow-md -mt-2">
              <div className="w-10 h-10 rounded-full bg-gradient-to-b from-amber-300 to-orange-500 text-white font-black text-sm mx-auto flex items-center justify-center shadow">
                <Crown className="w-5 h-5" />
              </div>
              <div className="text-xs font-extrabold text-[#1C1917] truncate">
                {leaderboard[0].name}
              </div>
              <div className="text-[9px] font-mono text-orange-700/70">ID {leaderboard[0].id}</div>
              <div className="text-sm font-mono font-black text-[#EA580C] truncate tabular-nums">
                {leaderboard[0].amount}
              </div>
              <div className={`text-[10px] font-mono font-bold ${leaderboard[0].delta >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                {leaderboard[0].delta >= 0 ? `+₹${leaderboard[0].delta}` : `-₹${Math.abs(leaderboard[0].delta)}`}
              </div>
            </div>

            {/* #3 */}
            <div className="rounded-2xl bg-gradient-to-b from-orange-100/70 to-white border border-orange-200 p-3 text-center space-y-0.5">
              <div className="w-8 h-8 rounded-full bg-amber-600 text-white font-black text-xs mx-auto flex items-center justify-center">
                3
              </div>
              <div className="text-[11px] font-bold text-slate-800 truncate">
                {leaderboard[2].name}
              </div>
              <div className="text-[9px] font-mono text-slate-400">ID {leaderboard[2].id}</div>
              <div className="text-xs font-mono font-extrabold text-[#C2410C] truncate tabular-nums">
                {leaderboard[2].amount}
              </div>
              <div className={`text-[9px] font-mono font-bold ${leaderboard[2].delta >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                {leaderboard[2].delta >= 0 ? `+₹${leaderboard[2].delta}` : `-₹${Math.abs(leaderboard[2].delta)}`}
              </div>
            </div>
          </div>

          <div className="divide-y divide-orange-100 pt-1">
            {leaderboard.slice(3).map((row) => (
              <div key={row.id} className="py-2 flex items-center justify-between text-xs">
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-full bg-orange-50 text-[#C2410C] font-mono font-bold flex items-center justify-center">
                    {row.rank}
                  </span>
                  <div>
                    <div className="font-bold text-slate-800">{row.name}</div>
                    <div className="text-[10px] font-mono text-slate-400">ID {row.id}</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono font-extrabold text-emerald-700 tabular-nums">
                    {row.amount}
                  </div>
                  <div className={`text-[10px] font-mono font-bold ${row.delta >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                    {row.delta >= 0 ? `+₹${row.delta}` : `-₹${Math.abs(row.delta)}`}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SUBSCRIBE TO MAHARAJ GAMES (Channels & Support) */}
      <section className="royal-blue-gradient text-white rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
        <div className="space-y-0.5">
          <div className="text-sm font-black">Subscribe to Maharaj Games</div>
          <div className="text-xs text-orange-100">
            Get daily gift codes, draw alerts &amp; 24/7 Telegram support.
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={resolvedOfficialUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#C2410C] text-xs font-extrabold hover:bg-orange-50 shadow-xs"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Official Channel</span>
          </a>
          <a
            href={resolvedSupportUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-950/35 border border-white/30 text-white text-xs font-bold hover:bg-orange-950/50"
          >
            <Headphones className="w-3.5 h-3.5" />
            <span>24/7 Support</span>
          </a>
          <button
            type="button"
            onClick={() => onNavigatePage('service')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-300 text-amber-950 text-xs font-extrabold hover:bg-amber-200 cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Self-Service</span>
          </button>
        </div>
      </section>
    </div>
  );
}
