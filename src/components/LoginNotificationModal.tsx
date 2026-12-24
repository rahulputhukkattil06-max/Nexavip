import { useEffect, useState } from 'react';
import { CalendarDays, Coins, Crown, Gift, Headphones, X, Zap } from 'lucide-react';

interface LoginNotificationModalProps {
  open: boolean;
  supportChannelUrl: string;
  supportId?: string;
  officialChannelUrl?: string;
  officialChannelId?: string;
  onClose: () => void;
}

const CHRISTMAS_POSTER_SRC = '/src/assets/images/maharaj_santa_christmas_poster_1798076140374.jpg';

export function LoginNotificationModal({
  open,
  supportChannelUrl,
  supportId = '@maharajgamessupport',
  officialChannelUrl = 'https://t.me/maharajoffical',
  officialChannelId = '@maharajoffical',
  onClose,
}: LoginNotificationModalProps) {
  const [slide, setSlide] = useState<1 | 2 | 3>(1);
  const [posterFailed, setPosterFailed] = useState(false);

  useEffect(() => {
    if (open) {
      setSlide(1);
    }
  }, [open]);

  if (!open) return null;

  const handleClose = () => {
    setSlide(1);
    onClose();
  };

  const handleConfirm = () => {
    if (slide === 1) {
      setSlide(2);
    } else if (slide === 2) {
      setSlide(3);
    } else {
      handleClose();
    }
  };

  const renderSlideDots = () => (
    <div className="flex items-center justify-center gap-1.5" role="tablist" aria-label="Announcement slides">
      {([
        { id: 1, label: 'Christmas Greeting' },
        { id: 2, label: 'Deposit Bonus' },
        { id: 3, label: 'Invite Rewards' },
      ] as const).map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={slide === item.id}
          aria-label={item.label}
          onClick={() => setSlide(item.id)}
          className={`h-1.5 rounded-full transition-all duration-200 cursor-pointer ${
            slide === item.id ? 'w-5 bg-[#EA580C]' : 'w-1.5 bg-orange-200 hover:bg-orange-300'
          }`}
        />
      ))}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="maharaj-login-notice-title"
    >
      <div
        className={`relative w-full rounded-2xl overflow-hidden bg-white border border-orange-200/80 shadow-2xl transition-all ${
          slide === 1 ? 'max-w-[296px]' : 'max-w-[336px]'
        }`}
      >
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close announcement"
          className={`absolute top-2 right-2 z-20 w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            slide === 1
              ? 'bg-black/45 text-amber-50 hover:bg-black/65 backdrop-blur-xs'
              : 'bg-white/20 text-white hover:bg-white/30'
          }`}
        >
          <X className="w-3.5 h-3.5" />
        </button>

        {slide === 1 ? (
          <div>
            <div
              className="relative w-full aspect-[3/4] max-h-[370px] overflow-hidden"
              style={{
                background:
                  'radial-gradient(circle at 50% 60%, #2a1210 0%, #15241c 62%, #0c1511 100%)',
              }}
            >
              {!posterFailed && (
                <img
                  src={CHRISTMAS_POSTER_SRC}
                  alt="Smiling Santa Claus holding a Christmas wreath with ornaments, lights, and wrapped gifts"
                  referrerPolicy="no-referrer"
                  onError={() => setPosterFailed(true)}
                  className="absolute inset-0 w-full h-full object-cover object-top"
                />
              )}

              {/* Position crisp golden greeting directly inside the open dark wreath under Santa's mittens */}
              <div className="absolute left-0 right-0 top-[44%] bottom-[17%] z-10 px-10 flex flex-col items-center justify-center text-center">
                <p
                  className="text-[10px] font-medium tracking-[0.12em] text-amber-200 mb-0.5"
                  style={{ textShadow: '0 1px 6px rgba(0,0,0,0.8)' }}
                >
                  Season&apos;s Greetings
                </p>

                <h2
                  id="maharaj-login-notice-title"
                  className="text-[22px] leading-[1.08] font-bold tracking-tight text-amber-50 text-balance"
                  style={{
                    fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
                    textShadow: '0 2px 12px rgba(0,0,0,0.85)',
                  }}
                >
                  Merry Christmas
                </h2>

                <div className="w-8 h-px my-1.5 bg-amber-300/80" aria-hidden="true" />

                <p
                  className="text-[10.5px] leading-snug text-amber-50/95 font-medium max-w-[162px]"
                  style={{ textShadow: '0 1px 8px rgba(0,0,0,0.85)' }}
                >
                  Wishing everyone joy, peace &amp; a wonderful day ahead.
                </p>

                <p
                  className="mt-1 text-[9.5px] font-semibold tracking-wide text-amber-200"
                  style={{ textShadow: '0 1px 6px rgba(0,0,0,0.85)' }}
                >
                  Maharaj Games
                </p>
              </div>
            </div>

            <div className="px-3.5 py-2.5 bg-white space-y-2 text-center">
              {renderSlideDots()}
              <button
                type="button"
                onClick={handleConfirm}
                className="w-4/5 mx-auto block py-2 rounded-full font-bold text-xs text-white royal-blue-gradient shadow-md cursor-pointer hover:opacity-95 transition-opacity"
              >
                Continue
              </button>
            </div>
          </div>
        ) : (
          <>
            <div
              className="px-9 py-2.5 text-center font-bold text-sm text-white tracking-tight royal-blue-gradient"
              id="maharaj-login-notice-title"
            >
              {slide === 2 ? 'Christmas Deposit Bonus up to ₹1,250' : 'Invite now to earn a bonus'}
            </div>

            {slide === 2 ? (
              <div className="p-3.5 space-y-2.5 text-center">
                <div className="space-y-1.5 text-[11px] leading-snug font-semibold">
                  <p className="text-slate-700 uppercase tracking-wide text-[10px]">
                    FOLLOW OUR OFFICIAL GIFT CODE CHANNEL FOR DAILY CODES &amp; ANNOUNCEMENTS
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <a
                      href={officialChannelUrl || 'https://t.me/maharajoffical'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block px-2.5 py-1 bg-[#EA580C] text-white font-extrabold rounded text-[10px]"
                    >
                      CHANNEL ({officialChannelId})
                    </a>
                    <a
                      href={supportChannelUrl || 'https://t.me/maharajgamessupport'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block px-2.5 py-1 bg-orange-50 border border-orange-200 text-[#EA580C] font-extrabold rounded text-[10px]"
                    >
                      SUPPORT ({supportId})
                    </a>
                  </div>
                  <p className="text-[#EA580C] underline underline-offset-2 text-[10px]">
                    Deposit ₹100 → +₹28 · ₹500 → +₹100 · ₹5,000 → +₹1,250 Bonus!
                  </p>
                </div>

                <div className="rounded-xl overflow-hidden border border-orange-100 bg-slate-50 shadow-sm">
                  <img
                    src="/src/assets/images/maharaj_welcome_banner_1797422718678.jpg"
                    alt="Maharaj Games Deposit Bonus up to ₹1,250"
                    referrerPolicy="no-referrer"
                    className="w-full h-36 object-cover"
                  />

                  <div className="grid grid-cols-2 gap-1.5 p-2 bg-orange-50/70 text-left">
                    {[
                      { icon: Gift, label: '₹100 Deposit → +₹28 Bonus' },
                      { icon: Coins, label: '₹1,000 Deposit → +₹200 Bonus' },
                      { icon: CalendarDays, label: '₹5,000 Deposit → +₹1,250 Bonus' },
                      { icon: Crown, label: 'VIP Bonuses & Privileges' },
                      { icon: Zap, label: 'Fast Withdrawals' },
                      { icon: Headphones, label: '24/7 Support' },
                    ].map((item, idx) => {
                      const Icon = item.icon;
                      return (
                        <div
                          key={idx}
                          className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-white border border-orange-100 text-[9.5px] font-bold text-slate-800"
                        >
                          <Icon className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
                          <span className="leading-tight">{item.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {renderSlideDots()}

                <button
                  type="button"
                  onClick={handleConfirm}
                  className="w-4/5 mx-auto block py-2.5 rounded-full font-bold text-sm text-white royal-blue-gradient shadow-md cursor-pointer hover:opacity-95 transition-opacity"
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

                {renderSlideDots()}

                <button
                  type="button"
                  onClick={handleConfirm}
                  className="w-4/5 mx-auto block py-2.5 rounded-full font-bold text-sm text-white royal-blue-gradient shadow-md cursor-pointer hover:opacity-95 transition-opacity"
                >
                  Confirm
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
