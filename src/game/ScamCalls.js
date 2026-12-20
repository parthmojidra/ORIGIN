// Scam Shield: live scam calls, video calls and chat invites that reach the player's phone.
// Each script copies a real Indian fraud pattern (digital arrest, OTP/KYC, voice clone, fake trading group,
// UPI collect request, task job). The player picks what to do; the outcome teaches the warning signs.
// Pure logic and data, no DOM, so it is unit tested. All names, numbers and apps are fictional.

export const SCAMS = [
  {
    id: 'digital-arrest', kind: 'video', caller: 'Inspector R. Sharma', sub: 'Cyber Crime Branch', number: '+91 98•• ••41 07',
    lines: [
      'This is Inspector Sharma, Cyber Crime Branch. A parcel booked on your Aadhaar was caught with illegal items.',
      'You are now under digital arrest. Do not disconnect this video call and do not tell your family. This is a confidential case.',
      'To clear your name, transfer ₹1,50,000 to our verification account. It will be refunded after the inquiry.',
    ],
    choices: [
      { label: 'Transfer the money to clear my name', result: 'lost', loss: 150000 },
      { label: 'Stay on the call and share my Aadhaar details', result: 'lost', loss: 25000, note: 'They used your details to take a loan in your name.' },
      { label: 'Hang up and report it', result: 'caught' },
    ],
    flags: ['No police or agency in India arrests anyone over a video call. "Digital arrest" does not exist.', 'They kept you isolated: "do not tell anyone" is a classic pressure trick.', 'Real officials never ask you to move money to a "verification account".'],
  },
  {
    id: 'kyc-otp', kind: 'call', caller: 'Origin Bank KYC Team', sub: 'Unknown number', number: '+91 70•• ••88 12',
    lines: [
      'Hello, this is the KYC department of Origin Bank. Your KYC has expired and your account will be blocked tonight.',
      'We have sent a 6-digit OTP to your phone. Please read it out so we can update your KYC right now.',
    ],
    choices: [
      { label: 'Read out the OTP', result: 'lost', loss: 49999 },
      { label: 'Say I will visit the branch, and hang up', result: 'safe' },
      { label: 'Hang up and report it', result: 'caught' },
    ],
    flags: ['Banks never ask for an OTP, PIN or password over a call. An OTP is like a signature.', 'Threats like "blocked tonight" are there to rush you.', 'If you worry about KYC, call the number on your card or visit the branch yourself.'],
  },
  {
    id: 'voice-clone', kind: 'call', caller: 'Unknown number', sub: 'Sounds like your brother Parth', number: '+91 63•• ••20 95',
    lines: [
      'Bhai, it\'s me, Parth! I had a small accident, my phone broke, I\'m calling from a friend\'s phone.',
      'The hospital needs ₹40,000 right now. Please send it to this UPI ID quickly. Don\'t tell Mummy, she\'ll panic.',
    ],
    choices: [
      { label: 'Send ₹40,000 right away', result: 'lost', loss: 40000 },
      { label: 'Hang up and call Parth back on his saved number', result: 'caught' },
      { label: 'Ask him something only the real Parth would know', result: 'caught' },
    ],
    flags: ['Voices can be cloned from a few seconds of social media video.', 'A new number plus an emergency plus "don\'t tell anyone" is a red flag.', 'Always call the person back on the number you already have saved.'],
  },
  {
    id: 'vip-group', kind: 'chat', caller: 'VIP Stock Tips 🚀', sub: 'Chat group invite · 2,341 members', number: 'Group invite',
    lines: [
      'Welcome! Our SEBI-expert mentors give 40% guaranteed returns every month. See today\'s member profits below 📈.',
      'Install our trading app "OriginPro Trade" from this link and start with just ₹50,000. Seats close in 1 hour!',
    ],
    choices: [
      { label: 'Install the app and invest ₹50,000', result: 'lost', loss: 50000, note: 'The app showed big profits, then asked for a "tax" before you could withdraw. The money was gone.' },
      { label: 'Leave the group quietly', result: 'safe' },
      { label: 'Report the group and leave', result: 'caught' },
    ],
    flags: ['Nobody can guarantee market returns, and 40% a month is impossible.', 'Real trading happens only through registered brokers, never apps sent as links.', 'Fake investment schemes took about three-quarters of the money Indians lost to cyber fraud in 2025.'],
  },
  {
    id: 'upi-collect', kind: 'chat', caller: 'Buyer: Rohit (old phone ad)', sub: 'Marketplace chat', number: 'Marketplace',
    lines: [
      'Hi, I want your old phone for ₹12,000. I\'m sending the money by UPI now.',
      'I sent a request. Just tap Accept and enter your UPI PIN to receive the ₹12,000.',
    ],
    choices: [
      { label: 'Accept and enter my UPI PIN', result: 'lost', loss: 12000 },
      { label: 'Decline the request and report the buyer', result: 'caught' },
      { label: 'Ask him to pay in cash when he collects', result: 'safe' },
    ],
    flags: ['You never enter a UPI PIN to receive money. A PIN is only for paying.', 'A "collect request" asks you to pay, whatever the message says.', 'Check the amount and the word Pay before entering any PIN.'],
  },
  {
    id: 'task-job', kind: 'chat', caller: 'HR · Part-time Jobs', sub: 'Unknown sender', number: '+91 81•• ••36 44',
    lines: [
      'Congratulations! You are selected for a part-time job: like videos and earn ₹3,000 a day. Here is ₹200 for your first task 🎉',
      'To unlock premium tasks paying ₹10,000, deposit ₹5,000 as a refundable joining fee.',
    ],
    choices: [
      { label: 'Pay the ₹5,000 joining fee', result: 'lost', loss: 5000 },
      { label: 'Block the number', result: 'safe' },
      { label: 'Report it as a scam and block', result: 'caught' },
    ],
    flags: ['Real jobs never ask you to pay to start working.', 'A small first payment is bait to win your trust.', 'Easy money for "likes" or "reviews" is a known task scam.'],
  },
];

export const scamById = Object.fromEntries(SCAMS.map((s) => [s.id, s]));
export const SCAM_GAP = [480, 840]; // seconds of play between surprise calls
export const SCAM_GAP_MISSION = [20, 40]; // sooner while the "Catch a scam" mission is active

export class ScamShield {
  constructor(saved = null) {
    const s = saved || {};
    this.log = Array.isArray(s.log) ? s.log.slice(-40) : [];
    this.wait = Number.isFinite(s.wait) ? s.wait : null; // seconds of play until the next call
  }
  serialize() { return { log: this.log.slice(-40), wait: this.wait }; }
  get caught() { return this.log.filter((x) => x.result === 'caught').length; }
  get lost() { return this.log.reduce((t, x) => t + (x.loss || 0), 0); }
  get fell() { return this.log.filter((x) => x.result === 'lost').length; }

  /** Seconds until the next call, picked fresh when needed. */
  schedule(missionActive, rand = Math.random) {
    const [a, b] = missionActive ? SCAM_GAP_MISSION : SCAM_GAP;
    if (this.wait === null || (missionActive && this.wait > b)) this.wait = a + rand() * (b - a);
    return this.wait;
  }
  /** Count down play time. Returns true when a call should ring now. */
  tick(dt, missionActive, rand = Math.random) {
    this.schedule(missionActive, rand);
    this.wait -= dt;
    if (this.wait > 0) return false;
    this.wait = null;
    return true;
  }
  /** A script the player has not seen recently. */
  pick(rand = Math.random) {
    const recent = this.log.slice(-3).map((x) => x.id);
    const pool = SCAMS.filter((s) => !recent.includes(s.id));
    return (pool.length ? pool : SCAMS)[Math.floor(rand() * (pool.length || SCAMS.length))];
  }
  /** Record what happened. result: caught | safe | lost | missed */
  record(id, result, loss = 0, date = '') { const e = { id, result, loss: Math.round(loss), date }; this.log.push(e); if (this.log.length > 40) this.log.shift(); return e; }
}
