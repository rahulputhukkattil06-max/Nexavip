import { AppLanguage } from '../types';

export interface GuideStepCopy {
  step: number;
  title: string;
  body: string[];
}

export interface LegalSectionCopy {
  heading: string;
  paragraphs: string[];
}

export interface I18nCopy {
  langLabel: string;
  auth: {
    registerTab: string;
    loginTab: string;
    resetTab: string;
    registerHeadline: string;
    registerSub: string;
    loginHeadline: string;
    loginSub: string;
    resetHeadline: string;
    resetSub: string;
    phoneLabel: string;
    phonePlaceholder: string;
    setPasswordLabel: string;
    setPasswordPlaceholder: string;
    confirmPasswordLabel: string;
    confirmPasswordPlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    newPasswordLabel: string;
    newPasswordPlaceholder: string;
    inviteCodeLabel: string;
    inviteCodePlaceholder: string;
    rememberPassword: string;
    agreePrefix: string;
    privacyLink: string;
    registerBtn: string;
    registeringBtn: string;
    loginBtn: string;
    loggingInBtn: string;
    resetBtn: string;
    resettingBtn: string;
    forgotPasswordLink: string;
    customerService: string;
    signupBonusTag: string;
  };
  nav: {
    home: string;
    activity: string;
    wheel: string;
    get200: string;
    promotion: string;
    wallet: string;
    vip: string;
    service: string;
    account: string;
    logout: string;
  };
  home: {
    walletBalance: string;
    deposit: string;
    withdraw: string;
    welcomeNotice: string;
    lottery: string;
    miniGames: string;
    periodSyncLabel: string;
    instantPlay: string;
  };
  account: {
    lastLogin: string;
    totalBalance: string;
    enterWallet: string;
    deposit: string;
    withdraw: string;
    vip: string;
    gameHistory: string;
    myGameHistory: string;
    transaction: string;
    myTransaction: string;
    myDeposit: string;
    myWithdraw: string;
    notification: string;
    gifts: string;
    gameStats: string;
    language: string;
    serviceCenter: string;
    settings: string;
    feedback: string;
    announcement: string;
    customerService: string;
    beginnersGuide: string;
    aboutUs: string;
    logout: string;
  };
  gifts: {
    title: string;
    hi: string;
    subtitle: string;
    enterPrompt: string;
    placeholder: string;
    receiveBtn: string;
    receivingBtn: string;
    historyTitle: string;
    noData: string;
    notesTitle: string;
    notes: string[];
  };
  notifications: {
    pageTitle: string;
    tabNotification: string;
    tabInformation: string;
    accountAlertsTitle: string;
    welcomeBannerTitle: string;
    welcomeBannerBody: string[];
    rulesHeading: string;
    rulesBody: string;
  };
  guide: {
    pageTitle: string;
    intro: string;
    steps: GuideStepCopy[];
  };
  about: {
    pageTitle: string;
    confidentialityTitle: string;
    riskTitle: string;
    confidentialitySections: LegalSectionCopy[];
    riskSections: LegalSectionCopy[];
  };
}

const EN_COPY: I18nCopy = {
  langLabel: 'English',
  auth: {
    registerTab: 'Register',
    loginTab: 'Login',
    resetTab: 'Forgot Password',
    registerHeadline: 'Register',
    registerSub: 'Register with your phone number and get ₹30 Welcome Bonus',
    loginHeadline: 'Log in',
    loginSub: 'Sign in with your registered phone number and password',
    resetHeadline: 'Forgot Password',
    resetSub: 'Set a new login password for your Maharaj Games phone account',
    phoneLabel: 'Phone number',
    phonePlaceholder: 'Please enter the phone number',
    setPasswordLabel: 'Set password',
    setPasswordPlaceholder: 'Set password (min 6 characters)',
    confirmPasswordLabel: 'Confirm password',
    confirmPasswordPlaceholder: 'Confirm password',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Password',
    newPasswordLabel: 'New password',
    newPasswordPlaceholder: 'Enter new password (min 6 characters)',
    inviteCodeLabel: 'Invite code (Optional)',
    inviteCodePlaceholder: 'Please enter the invitation code',
    rememberPassword: 'Remember password',
    agreePrefix: 'I have read and agree',
    privacyLink: '【Privacy Agreement】',
    registerBtn: 'Register',
    registeringBtn: 'Registering...',
    loginBtn: 'Log in',
    loggingInBtn: 'Logging in...',
    resetBtn: 'Reset Password',
    resettingBtn: 'Updating...',
    forgotPasswordLink: 'Forgot password',
    customerService: 'Customer Service',
    signupBonusTag: '₹30 Welcome Bonus on Signup',
  },
  nav: {
    home: 'Home',
    activity: 'Promotion',
    wheel: 'Invite Wheel',
    get200: 'Get ₹200',
    promotion: 'Agent',
    wallet: 'Wallet',
    vip: 'VIP Club',
    service: 'Self Service',
    account: 'Account',
    logout: 'Log out',
  },
  home: {
    walletBalance: 'Wallet Balance',
    deposit: 'Deposit',
    withdraw: 'Withdraw',
    welcomeNotice: 'Welcome to Maharaj Games — Play WinGo, K3, 5D, TrxWinGo & Mini Games. Earn 1 VIP EXP per ₹1 bet!',
    lottery: 'Lottery',
    miniGames: 'Mini games',
    periodSyncLabel: '24h Synchronized Rounds',
    instantPlay: 'Instant Play',
  },
  account: {
    lastLogin: 'Last login',
    totalBalance: 'Total balance',
    enterWallet: 'Enter wallet',
    deposit: 'Deposit',
    withdraw: 'Withdraw',
    vip: 'VIP',
    gameHistory: 'Game History',
    myGameHistory: 'My game history',
    transaction: 'Transaction',
    myTransaction: 'My transaction',
    myDeposit: 'My deposit',
    myWithdraw: 'My withdraw history',
    notification: 'Notification',
    gifts: 'Gifts',
    gameStats: 'Game statistics',
    language: 'Language',
    serviceCenter: 'Service center',
    settings: 'Settings',
    feedback: 'Feedback',
    announcement: 'Announcement',
    customerService: 'Customer Service',
    beginnersGuide: "Beginner's Guide",
    aboutUs: 'About us',
    logout: 'Log out',
  },
  gifts: {
    title: 'Gift',
    hi: 'Hi',
    subtitle: 'We have a gift for you',
    enterPrompt: 'Please enter the gift code below',
    placeholder: 'Please enter gift code',
    receiveBtn: 'Receive',
    receivingBtn: 'Redeeming...',
    historyTitle: 'History',
    noData: 'No data',
    notesTitle: 'Redemption Notes',
    notes: [
      'Each Maharaj Games gift code can only be redeemed once and credits cash directly to your main wallet.',
      'Enter the exact code shared by Maharaj Games official support or promotions and tap Receive.',
      'All redeemed gift rewards appear immediately in your History list and Transaction Ledger.',
    ],
  },
  notifications: {
    pageTitle: 'Notification',
    tabNotification: 'Notification',
    tabInformation: 'Information',
    accountAlertsTitle: 'Account Notifications',
    welcomeBannerTitle: '🎉 Welcome to Maharaj Games 🎉',
    welcomeBannerBody: [
      'Welcome to Maharaj Games! Every new member receives an instant ₹30.00 welcome bonus upon signup, and your first approved deposit unlocks extra deposit bonuses.',
      'Enjoy 24-hour synchronized Lottery rounds (30sec, 1 Min, 3 Min, 5 Min, 10 Min) across WinGo, K3 Lottery, 5D Lottery, and TrxWinGo, plus Kerala Lotteries, Aviator, Mines, Plinko, Dice, Limbo, HiLo & SaBa Sports.',
      'Every ₹1 wagered earns 1 VIP Point toward VIP Club levels, and every friend invited via your Promotion link grants you a Free Spin on the Invite Wheel!',
    ],
    rulesHeading: 'Platform Deposit & Withdrawal Rules',
    rulesBody:
      'Deposits are usually credited within 1–5 minutes. Withdrawals are usually credited within 10–30 minutes (up to 24 hours maximum if a bank issue occurs). For any deposit or withdrawal issue, contact Telegram Support @maharajgamessupport (https://t.me/maharajgamessupport).',
  },
  guide: {
    pageTitle: "Beginner's Guide",
    intro: 'Follow these simple steps to register, play, deposit, withdraw, and claim rewards on Maharaj Games.',
    steps: [
      {
        step: 1,
        title: '1. How to Register & Log In',
        body: [
          'Open the Register tab, select your country code, and enter your mobile number without spaces.',
          'Set a password (minimum 6 characters), confirm it, optionally enter an Invite Code, accept the Privacy Agreement, and tap Register to receive ₹30 instantly.',
          'On Login, check Remember password so Maharaj Games signs you back in securely on future visits.',
        ],
      },
      {
        step: 2,
        title: '2. How to Play WinGo & Lottery Games',
        body: [
          'Choose WinGo, K3 Lottery, 5D Lottery, or TrxWinGo from the Home screen.',
          'Select your preferred round timer (30sec, 1 Min, 3 Min, 5 Min, or 10 Min) synchronized to the 24-hour clock.',
          'Tap any color (Green 2X, Red 2X, Violet 4.5X), size (Big 5–9, Small 0–4), or number (0–9 · 9X). Choose a stake starting from ₹1 and tap Place Bet.',
        ],
      },
      {
        step: 3,
        title: '3. How to Deposit (UPI & Crypto)',
        body: [
          'Go to Wallet -> Deposit and choose either UPI Payment (2 QR scanners) or Crypto Payment (USDT).',
          'Select or enter an amount (₹100 – ₹50,000), scan the QR code or copy the address, complete the payment, and submit your 12-digit UTR or TxHash.',
          'Deposits usually credit within 1–5 minutes. Your first approved deposit grants a +₹30 bonus (₹100 becomes ₹130).',
        ],
      },
      {
        step: 4,
        title: '4. How to Withdraw',
        body: [
          'Open Wallet -> Withdraw, permanently bind your single payout method (Bank Card, UPI ID, or USDT), ensure at least ₹100 in approved deposits, enter an amount (minimum ₹200), and submit.',
          'Complete any active wager requirement displayed on the withdrawal card before submitting.',
          'Withdrawals are usually credited within 10–30 minutes (up to 24 hours maximum for bank issues). Contact Telegram @maharajgamessupport for any payout support.',
        ],
      },
      {
        step: 5,
        title: '5. Invite Friends, Attendance & Gifts',
        body: [
          'Share your personal invitation link from Agent or Promotion. Every friend who registers through your link grants you +1 Free Spin on the ₹200 Invite Wheel.',
          'Visit Promotion daily to claim your Attendance Bonus, complete Betting Tasks, and collect VIP Upgrade rewards.',
          'Have an official Maharaj Games gift code? Open Account -> Gifts, enter the code, and tap Receive to claim.',
        ],
      },
    ],
  },
  about: {
    pageTitle: 'About us',
    confidentialityTitle: 'Confidentiality Agreement',
    riskTitle: 'Risk Disclosure Agreement',
    confidentialitySections: [
      {
        heading: '1. Maharaj Games Commitment to Privacy',
        paragraphs: [
          'Maharaj Games respects the privacy of every registered member and protects account records, phone numbers, transaction history, and beneficiary details under strict confidentiality controls.',
          'Authentication tokens and login sessions use encrypted verification signatures so your credentials remain protected.',
        ],
      },
      {
        heading: '2. Information We Process',
        paragraphs: [
          'We process only the data needed to operate your Maharaj Games gaming wallet, verify UPI/Crypto deposits, settle withdrawals, track UID invitations, and maintain VIP EXP rewards.',
          'Maharaj Games never sells member contact numbers or payment references to unauthorized third parties.',
        ],
      },
      {
        heading: '3. Account Security Responsibilities',
        paragraphs: [
          'Members are responsible for keeping their login password and device secure. Only use official Maharaj Games links and customer support channels listed in the Service Center.',
        ],
      },
    ],
    riskSections: [
      {
        heading: '1. Responsible Gaming & Financial Risk',
        paragraphs: [
          'Participation in Lottery predictions and Mini Games on Maharaj Games involves financial risk. Outcomes are determined independently per round period and past results do not guarantee future wins.',
          'Only wager funds that you can afford to allocate for entertainment, and play responsibly within personal limits.',
        ],
      },
      {
        heading: '2. Payment Verification & Wager Rules',
        paragraphs: [
          'Always verify the exact UPI ID, QR code, or USDT TRC20 address displayed inside your active Maharaj Games Wallet checkout before transferring funds, and submit accurate UTR/TxHash details.',
          'Certain promotional bonuses carry a wager requirement before funds become withdrawable. Contact customer support if a deposit needs verification.',
        ],
      },
    ],
  },
};

const HI_COPY: I18nCopy = {
  langLabel: 'हिन्दी',
  auth: {
    registerTab: 'रजिस्टर',
    loginTab: 'लॉगिन',
    resetTab: 'पासवर्ड भूल गए',
    registerHeadline: 'रजिस्टर करें',
    registerSub: 'अपने मोबाइल नंबर से रजिस्टर करें और ₹30 वेलकम बोनस पाएं',
    loginHeadline: 'लॉग इन',
    loginSub: 'अपने रजिस्टर्ड मोबाइल नंबर और पासवर्ड से लॉग इन करें',
    resetHeadline: 'पासवर्ड रीसेट',
    resetSub: 'अपने Maharaj Games अकाउंट के लिए नया पासवर्ड सेट करें',
    phoneLabel: 'मोबाइल नंबर',
    phonePlaceholder: 'कृपया मोबाइल नंबर दर्ज करें',
    setPasswordLabel: 'पासवर्ड सेट करें',
    setPasswordPlaceholder: 'पासवर्ड बनाएं (कम से कम 6 अक्षर)',
    confirmPasswordLabel: 'पासवर्ड की पुष्टि करें',
    confirmPasswordPlaceholder: 'पासवर्ड दोबारा दर्ज करें',
    passwordLabel: 'पासवर्ड',
    passwordPlaceholder: 'पासवर्ड',
    newPasswordLabel: 'नया पासवर्ड',
    newPasswordPlaceholder: 'नया पासवर्ड दर्ज करें (न्यूनतम 6 अक्षर)',
    inviteCodeLabel: 'इनवाइट कोड (वैकल्पिक)',
    inviteCodePlaceholder: 'इनविटेशन कोड दर्ज करें',
    rememberPassword: 'पासवर्ड याद रखें',
    agreePrefix: 'मैंने पढ़ लिया है और सहमत हूँ',
    privacyLink: '【गोपनीयता समझौता】',
    registerBtn: 'रजिस्टर करें',
    registeringBtn: 'रजिस्टर हो रहा है...',
    loginBtn: 'लॉग इन करें',
    loggingInBtn: 'लॉग इन हो रहा है...',
    resetBtn: 'पासवर्ड रीसेट करें',
    resettingBtn: 'अपडेट हो रहा है...',
    forgotPasswordLink: 'पासवर्ड भूल गए',
    customerService: 'कस्टमर सर्विस',
    signupBonusTag: 'साइनअप पर ₹30 वेलकम बोनस',
  },
  nav: {
    home: 'होम',
    activity: 'प्रमोशन',
    wheel: 'इनवाइट व्हील',
    get200: '₹200 पाएं',
    promotion: 'एजेंट',
    wallet: 'वॉलेट',
    vip: 'VIP क्लब',
    service: 'सेल्फ सर्विस',
    account: 'अकाउंट',
    logout: 'लॉग आउट',
  },
  home: {
    walletBalance: 'वॉलेट बैलेंस',
    deposit: 'डिपॉजिट',
    withdraw: 'निकासी',
    welcomeNotice: 'Maharaj Games में आपका स्वागत है — WinGo, K3, 5D, TrxWinGo और Mini Games खेलें। हर ₹1 बेट पर 1 VIP EXP कमाएं!',
    lottery: 'लॉटरी',
    miniGames: 'मिनी गेम्स',
    periodSyncLabel: '24 घंटे सिंक राउंड',
    instantPlay: 'इंस्टेंट प्ले',
  },
  account: {
    lastLogin: 'अंतिम लॉगिन',
    totalBalance: 'कुल बैलेंस',
    enterWallet: 'वॉलेट खोलें',
    deposit: 'डिपॉजिट',
    withdraw: 'निकासी',
    vip: 'VIP',
    gameHistory: 'गेम हिस्ट्री',
    myGameHistory: 'मेरी गेम हिस्ट्री',
    transaction: 'लेनदेन',
    myTransaction: 'मेरे लेनदेन',
    myDeposit: 'मेरा डिपॉजिट',
    myWithdraw: 'मेरी निकासी हिस्ट्री',
    notification: 'नोटिफिकेशन',
    gifts: 'गिफ्ट्स',
    gameStats: 'गेम आंकड़े',
    language: 'भाषा',
    serviceCenter: 'सर्विस सेंटर',
    settings: 'सेटिंग्स',
    feedback: 'फीडबैक',
    announcement: 'घोषणा (Announcement)',
    customerService: 'कस्टमर सर्विस',
    beginnersGuide: 'शुरुआती गाइड',
    aboutUs: 'हमारे बारे में',
    logout: 'लॉग आउट',
  },
  gifts: {
    title: 'गिफ्ट',
    hi: 'नमस्ते',
    subtitle: 'आपके लिए एक खास उपहार है',
    enterPrompt: 'कृपया नीचे अपना गिफ्ट कोड दर्ज करें',
    placeholder: 'गिफ्ट कोड दर्ज करें',
    receiveBtn: 'प्राप्त करें',
    receivingBtn: 'क्लेम हो रहा है...',
    historyTitle: 'इतिहास',
    noData: 'कोई डेटा नहीं',
    notesTitle: 'रिडीम निर्देश',
    notes: [
      'प्रत्येक Maharaj Games गिफ्ट कोड केवल एक बार उपयोग किया जा सकता है और राशि सीधे मुख्य वॉलेट में जुड़ती है।',
      'Maharaj Games ऑफिशियल सपोर्ट द्वारा साझा किया गया सही कोड दर्ज करें और प्राप्त करें पर टैप करें।',
      'क्लेम किए गए सभी गिफ्ट रिवार्ड तुरंत इतिहास और लेनदेन सूची में दिखाई देते हैं।',
    ],
  },
  notifications: {
    pageTitle: 'नोटिफिकेशन',
    tabNotification: 'सूचना (Notification)',
    tabInformation: 'जानकारी (Information)',
    accountAlertsTitle: 'अकाउंट अलर्ट्स',
    welcomeBannerTitle: '🎉 Maharaj Games में आपका स्वागत है 🎉',
    welcomeBannerBody: [
      'Maharaj Games में आपका स्वागत है! हर नए सदस्य को रजिस्ट्रेशन पर तुरंत ₹30.00 वेलकम बोनस मिलता है और पहले स्वीकृत डिपॉजिट पर अतिरिक्त बोनस दिया जाता है।',
      'WinGo, K3, 5D और TrxWinGo (30sec, 1m, 3m, 5m, 10m) के साथ-साथ केरल लॉटरी, Aviator, Mines, Plinko, Dice, Limbo, HiLo और SaBa Sports का आनंद लें।',
      'प्रत्येक ₹1 बेट पर 1 VIP पॉइंट मिलता है और आपके लिंक से हर दोस्त के जुड़ने पर इनवाइट व्हील पर +1 फ्री स्पिन मिलता है!',
    ],
    rulesHeading: 'डिपॉजिट और निकासी नियम',
    rulesBody:
      'डिपॉजिट आमतौर पर 1–5 मिनट के भीतर क्रेडिट हो जाते हैं। निकासी आमतौर पर 10–30 मिनट में क्रेडिट होती है (बैंक समस्या होने पर अधिकतम 24 घंटे तक लग सकते हैं)। किसी भी समस्या के लिए टेलीग्राम @maharajgamessupport पर संपर्क करें।',
  },
  guide: {
    pageTitle: 'शुरुआती गाइड',
    intro: 'Maharaj Games पर रजिस्टर करने, गेम खेलने, डिपॉजिट और निकासी करने के आसान चरण देखें।',
    steps: [
      {
        step: 1,
        title: '1. रजिस्टर और लॉगिन कैसे करें',
        body: [
          'रजिस्टर टैब खोलें, अपना देश कोड चुनें और अपना मोबाइल नंबर दर्ज करें।',
          'कम से कम 6 अक्षरों का पासवर्ड सेट करें, पुष्टि करें, वैकल्पिक इनवाइट कोड डालें और तुरंत ₹30 वेलकम बोनस पाएं।',
          'लॉगिन करते समय "पासवर्ड याद रखें" चुनें ताकि अगली बार तुरंत साइन इन हो सके।',
        ],
      },
      {
        step: 2,
        title: '2. WinGo और लॉटरी गेम कैसे खेलें',
        body: [
          'होम स्क्रीन से WinGo, K3 Lottery, 5D Lottery या TrxWinGo चुनें।',
          'अपना टाइमर चुनें (30sec, 1 Min, 3 Min, 5 Min, या 10 Min) जो 24-घंटे की घड़ी से सिंक रहता है।',
          'रंग (Green, Red, Violet), Big/Small या नंबर (0–9) चुनें, ₹1 से शुरू होने वाला स्टेक चुनें और Place Bet दबाएं।',
        ],
      },
      {
        step: 3,
        title: '3. डिपॉजिट कैसे करें (UPI और Crypto)',
        body: [
          'वॉलेट -> डिपॉजिट पर जाएं और UPI पेमेंट (2 QR स्कैनर) या क्रिप्टो (USDT) चुनें।',
          'राशि (₹100 – ₹50,000) चुनें, भुगतान पूरा करें और अपना 12 अंकों का UTR या TxHash सबमिट करें।',
          'डिपॉजिट आमतौर पर 1–5 मिनट में क्रेडिट हो जाते हैं। पहले डिपॉजिट पर ₹30 अतिरिक्त बोनस मिलता है (₹100 का ₹130)।',
        ],
      },
      {
        step: 4,
        title: '4. निकासी (Withdraw) कैसे करें',
        body: [
          'वॉलेट -> निकासी में जाएं, अपना एक स्थायी भुगतान माध्यम (बैंक कार्ड, UPI ID या USDT) बाइंड करें, कम से कम ₹100 स्वीकृत डिपॉजिट सुनिश्चित करें और न्यूनतम ₹200 राशि दर्ज करें।',
          'निकासी करने से पहले सक्रिय वेजर (बेटिंग) शर्त पूरी करना आवश्यक है।',
          'निकासी 10–30 मिनट के भीतर क्रेडिट हो जाती है (बैंक देरी पर अधिकतम 24 घंटे)। सहायता के लिए टेलीग्राम @maharajgamessupport से जुड़ें।',
        ],
      },
      {
        step: 5,
        title: '5. इनवाइट व्हील, प्रमोशन और गिफ्ट्स',
        body: [
          'एजेंट या प्रमोशन से अपना इनवाइट लिंक साझा करें। आपके लिंक से जुड़ने वाले हर सदस्य पर आपको ₹200 इनवाइट व्हील पर +1 फ्री स्पिन मिलता है।',
          'हर दिन प्रमोशन में जाकर अटेंडेंस बोनस, बेटिंग टास्क और VIP अपग्रेड इनाम क्लेम करें।',
          'आधिकारिक गिफ्ट कोड के लिए Account -> Gifts में जाकर कोड डालें और तुरंत वॉलेट में कैश पाएं।',
        ],
      },
    ],
  },
  about: {
    pageTitle: 'हमारे बारे में',
    confidentialityTitle: 'गोपनीयता समझौता (Confidentiality Agreement)',
    riskTitle: 'जोखिम प्रकटीकरण समझौता (Risk Disclosure Agreement)',
    confidentialitySections: [
      {
        heading: '1. Maharaj Games की गोपनीयता प्रतिबद्धता',
        paragraphs: [
          'Maharaj Games प्रत्येक सदस्य की गोपनीयता का सम्मान करता है और मोबाइल नंबर, लेनदेन इतिहास और बैंक/UPI विवरण को सुरक्षित रखता है।',
          'लॉगिन सत्र और प्रमाणीकरण टोकन सुरक्षित क्रिप्टोग्राफिक हस्ताक्षर से संरक्षित हैं।',
        ],
      },
      {
        heading: '2. डेटा का उपयोग',
        paragraphs: [
          'हम केवल वॉलेट बैलेंस, डिपॉजिट/निकासी सत्यापन, UID रेफरल ट्रैकिंग और VIP EXP रिवार्ड्स के संचालन हेतु आवश्यक जानकारी प्रोसेस करते हैं।',
        ],
      },
    ],
    riskSections: [
      {
        heading: '1. जिम्मेदार गेमिंग और वित्तीय जोखिम',
        paragraphs: [
          'Maharaj Games पर लॉटरी और मिनी गेम्स में वित्तीय जोखिम शामिल है। प्रत्येक पीरियड का परिणाम स्वतंत्र होता है।',
          'कृपया केवल उतनी ही राशि का उपयोग करें जितना आप मनोरंजन के लिए वहन कर सकते हैं।',
        ],
      },
      {
        heading: '2. भुगतान और वेजर नियम',
        paragraphs: [
          'भुगतान करने से पहले वॉलेट में दिखाई गई सक्रिय UPI ID या USDT TRC20 पता अवश्य जांचें।',
        ],
      },
    ],
  },
};

export function getCopy(lang: AppLanguage): I18nCopy {
  return lang === 'hi' ? HI_COPY : EN_COPY;
}
