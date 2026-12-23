import { useState } from 'react';
import { CalendarDays, Coins, Crown, Gift, Headphones, Zap } from 'lucide-react';

interface LoginNotificationModalProps {
  open: boolean;
  supportChannelUrl: string;
  supportId?: string;
  officialChannelUrl?: string;
  officialChannelId?: string;
  onClose: () => void;
}

export function LoginNotificationModal({
  open,
  supportChannelUrl,
  supportId = '@maharajgamessupport',
  officialChannelUrl = 'https://t.me/maharajoffical',
  officialChannelId = '@maharajoffical',
  onClose,
}: LoginNotificationModalProps) {
  const [slide, setSlide] = useState<1 | 2>(1);

  if (!open) return null;

  const handleConfirm = () => {
    if (slide === 1) {
      setSlide(2);
    } else {
      setSlide(1);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="maharaj-login-notice-title"
    >
      <div className="w-full max-w-[360px] rounded-2xl overflow-hidden bg-white border border-orange-200 shadow-2xl">
        <div
          className="px-4 py-3 text-center font-bold text-base text-white tracking-tight royal-blue-gradient"
          id="maharaj-login-notice-title"
        >
          {slide === 1 ? 'Welcome Bonus Up to ₹1,000' : 'Invite now to earn a bonus'}
        </div>

        {slide === 1 ? (
          <div className="p-4 space-y-3 text-center">
            <div className="space-y-1.5 text-[11px] leading-snug font-semibold">
              <p className="text-slate-700 uppercase tracking-wide">
                FOLLOW OUR OFFICIAL GIFT CODE CHANNEL FOR DAILY CODES &amp; ANNOUNCEMENTS
              </p>
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <a
                  href={officialChannelUrl || 'https://t.me/maharajoffical'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block px-2.5 py-1 bg-[#EA580C] text-white font-extrabold rounded text-[11px]"
                >
                  CHANNEL ({officialChannelId})
                </a>
                <a
                  href={supportChannelUrl || 'https://t.me/maharajgamessupport'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block px-2.5 py-1 bg-orange-50 border border-orange-200 text-[#EA580C] font-extrabold rounded text-[11px]"
                >
                  SUPPORT ({supportId})
                </a>
              </div>
              <p className="text-[#EA580C] underline underline-offset-2 uppercase tracking-wide">
                STAY ACTIVE. UNLOCK YOUR WELCOME &amp; RECHARGE REWARDS!
              </p>
            </div>

            <div className="rounded-xl overflow-hidden border border-orange-100 bg-slate-50 shadow-sm">
              <img
                src="/src/assets/images/maharaj_welcome_banner_1797422718678.jpg"
                alt="Welcome to Maharaj Games — Welcome Bonus Up to ₹1,000"
                referrerPolicy="no-referrer"
                className="w-full h-40 object-cover"
              />

              <div className="grid grid-cols-2 gap-1.5 p-2.5 bg-orange-50/70 text-left">
                {[
                  { icon: Gift, label: 'Daily Check-In Rewards' },
                  { icon: Coins, label: 'Cash Prizes & Game Rebates' },
                  { icon: CalendarDays, label: '₹30 First Deposit Welcome Bonus' },
                  { icon: Crown, label: 'VIP Bonuses & Privileges' },
                  { icon: Zap, label: 'Fast Withdrawals' },
                  { icon: Headphones, label: '24/7 Support' },
                ].map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={idx}
                      className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-white border border-orange-100 text-[10px] font-bold text-slate-800"
                    >
                      <Icon className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
                      <span className="leading-tight">{item.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={handleConfirm}
              className="w-4/5 mx-auto block py-2.5 rounded-full font-bold text-sm text-white royal-blue-gradient shadow-md cursor-pointer hover:opacity-95 transition-all"
            >
              Confirm
            </button>
          </div>
        ) : (
          <div className="p-4 space-y-3 text-center">
            <div className="space-y-1 text-[11px] leading-snug text-slate-700 font-semibold">
              <p className="underline underline-offset-2">
                For your security, please make sure you are accessing Maharaj Games through our official domain only.
              </p>
              <p className="font-extrabold text-[#EA580C]">
                ▲ Verify True MAHARAJ GAMES Site
              </p>
              <p className="underline underline-offset-2 text-red-600">
                Never transfer money to any strangers !! Never send OTP to anyone claiming to be an official !!
              </p>
            </div>

            <div className="rounded-xl overflow-hidden border border-orange-100 bg-slate-50 shadow-sm">
              <img
                src="/src/assets/images/maharaj_invite_banner_1797422718629.jpg"
                alt="Maharaj Games Invite Wheel — Win Up to ₹200 Reward"
                referrerPolicy="no-referrer"
                className="w-full h-52 object-cover"
              />
            </div>

            <button
              type="button"
              onClick={handleConfirm}
              className="w-4/5 mx-auto block py-2.5 rounded-full font-bold text-sm text-white royal-blue-gradient shadow-md cursor-pointer hover:opacity-95 transition-all"
            >
              Confirm
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
