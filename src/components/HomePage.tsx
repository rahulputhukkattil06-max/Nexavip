import { lazy, Suspense, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Crown,
  Flame,
  Gamepad2,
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

export type ActiveHomeGame =
  | { kind: 'lottery'; id: PredictionGameId }
  | { kind: 'mini'; id: MiniGameId; keralaDraw?: string }
  | null;

type LobbyCategory = 'popular' | 'kerala' | 'lottery' | 'minigames' | 'sports';

interface HomePageProps {
  user: UserProfile;
  phoneToken: string | null;
  gameBets: GameBetRecord[];
  language: AppLanguage;
  activeGame: ActiveHomeGame;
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
  onSelectGame,
  onUserUpdated,
  onGameBetsUpdated,
  onSyncAccount,
  onNavigateWallet,
  onNavigatePage,
}: HomePageProps) {
  const [category, setCategory] = useState<LobbyCategory>('popular');
  const t = getCopy(language).home;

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

  return (
    <div className="space-y-6">
      {/* Compact Wallet Balance & Quick Actions Banner */}
      <div className="royal-blue-gradient text-white rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-100">
            <Wallet className="w-4 h-4" />
            <span>
              {t.walletBalance} · UID {user.uidNumber}
            </span>
          </div>
          <div className="text-3xl font-mono font-bold tabular-nums text-white">
            ₹{user.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigateWallet('deposit')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 text-white font-bold text-xs hover:bg-emerald-400 cursor-pointer whitespace-nowrap shadow-sm"
          >
            <ArrowDownToLine className="w-4 h-4" />
            {t.deposit}
          </button>
          <button
            type="button"
            onClick={() => onNavigateWallet('withdraw')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-[#1D4ED8] font-bold text-xs hover:bg-blue-50 cursor-pointer whitespace-nowrap shadow-sm"
          >
            <ArrowUpFromLine className="w-4 h-4" />
            {t.withdraw}
          </button>
          <button
            type="button"
            onClick={() => onNavigatePage('vip')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-900/50 border border-white/25 text-white font-bold text-xs hover:bg-blue-900/75 cursor-pointer whitespace-nowrap"
          >
            <Crown className="w-4 h-4 text-amber-300" />
            VIP{user.vipLevel || 0}
          </button>
        </div>
      </div>

      {/* Live Notice Strip */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 shadow-xs">
        <button
          type="button"
          onClick={() => onNavigatePage('notifications')}
          className="flex items-center gap-2.5 text-xs text-slate-700 hover:text-[#1D4ED8] min-w-0 text-left cursor-pointer flex-1"
        >
          <Volume2 className="w-4 h-4 text-[#1D4ED8] shrink-0" />
          <span className="truncate font-medium">{t.welcomeNotice}</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigatePage('notifications')}
          className="px-3 py-1 rounded-full bg-[#1D4ED8] text-white text-[11px] font-bold shrink-0 cursor-pointer"
        >
          Detail
        </button>
      </div>

      {/* Lobby Category Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: 'popular', label: 'Popular' },
            { id: 'kerala', label: 'Kerala' },
            { id: 'lottery', label: 'Lottery' },
            { id: 'minigames', label: 'Mini Games' },
            { id: 'sports', label: 'Sports' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setCategory(tab.id)}
            className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
              category === tab.id
                ? 'royal-blue-gradient text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-700 hover:border-[#1D4ED8]'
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
              <span className="w-6 h-6 rounded-full bg-[#1D4ED8] text-white font-extrabold text-xs flex items-center justify-center">
                4
              </span>
              <h2 className="text-base sm:text-lg font-bold text-[#0F172A]">{t.lottery}</h2>
            </div>
            <span className="text-xs text-slate-500">{t.periodSyncLabel}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            {LOTTERY_GAMES.map((game) => (
              <button
                key={game.id}
                type="button"
                onClick={() => onSelectGame({ kind: 'lottery', id: game.id })}
                className="group relative aspect-[3/4] rounded-2xl overflow-hidden border border-slate-200 hover:border-[#2563EB] transition-all text-left cursor-pointer shadow-md bg-white"
              >
                <img
                  src={game.image}
                  alt={game.title}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0F172A]/90 via-[#1E3A8A]/45 to-transparent" />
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

      {/* KERALA DAILY LOTTERIES (Exact Colorful 02-22-20 Grid) */}
      {(showAll || category === 'kerala') && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Ticket className="w-5 h-5 text-[#16A34A]" />
              <h2 className="text-base sm:text-lg font-bold text-[#0F172A]">Kerala Lotteries</h2>
            </div>
            <span className="text-xs font-bold text-amber-600">PRIZE 1 Crore · ₹50</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {KERALA_DRAWS.map((card) => (
              <button
                key={card.code}
                type="button"
                onClick={() => onSelectGame({ kind: 'mini', id: 'kerala', keralaDraw: card.code })}
                className={`relative rounded-2xl p-4 bg-gradient-to-br ${card.cardGradient} text-white text-left space-y-3 shadow-md hover:-translate-y-0.5 transition-transform cursor-pointer overflow-hidden`}
              >
                {/* Faint ticket stub watermark decoration */}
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

      {/* MINI GAMES & STAKE ORIGINALS (7 Games with Distinct Colorful Logos + Old Aviator AI Logo) */}
      {(showAll || category === 'minigames') && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Flame className="w-5 h-5 text-[#1D4ED8]" />
              <h2 className="text-base sm:text-lg font-bold text-[#0F172A]">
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
                <div className="relative aspect-[3/4] w-full rounded-2xl overflow-hidden border border-slate-200 group-hover:border-[#2563EB] transition-all shadow-md bg-slate-900">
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

      {/* SPORTSBOOK (ONLY Saba Sports — Exact 01-29-13 Style) */}
      {(showAll || category === 'sports') && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-[#1D4ED8]" />
              <h2 className="text-base sm:text-lg font-bold text-[#0F172A]">Sports</h2>
            </div>
            <span className="text-xs text-slate-500">Live Odds · NBA · Cricket · Soccer</span>
          </div>

          <button
            type="button"
            onClick={() => onSelectGame({ kind: 'mini', id: 'sabasports' })}
            className="w-full relative rounded-2xl overflow-hidden border border-orange-300/60 hover:border-[#EA580C] text-left cursor-pointer shadow-md group h-40 bg-gradient-to-r from-[#5B1D1D] via-[#B91C1C] to-[#F97316]"
          >
            <img
              src="/assets/aistudio/Screenshot_2026-12-17-03-04-10-011_com.RAXI.WIN.app-edit_4a4b6c9d.jpg"
              alt="Saba Sports"
              referrerPolicy="no-referrer"
              className="absolute right-0 top-0 h-full w-48 sm:w-64 object-cover object-top opacity-95 group-hover:scale-105 transition-transform duration-300"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#450A0A] via-[#7F1D1D]/90 to-transparent px-6 flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-white text-[#D91E18] border-4 border-red-200 flex flex-col items-center justify-center font-black leading-none shadow-lg shrink-0">
                <span className="text-sm tracking-tight">SA</span>
                <span className="text-sm tracking-tight">BA</span>
              </div>
              <div className="max-w-xs">
                <div className="text-2xl sm:text-3xl font-black tracking-wide text-white italic drop-shadow">
                  SABA <span className="font-extrabold">SPORTS</span>
                </div>
                <div className="text-xs text-orange-100 font-semibold mt-0.5">
                  Daily Google Live Scores · Cricket · Soccer · NBA · Kabaddi
                </div>
              </div>
            </div>
          </button>
        </section>
      )}

    </div>
  );
}
