import {
  GameApiError,
  SmsOtpProviderStub,
  categoryCoinCost,
  validateOwnedLoadout,
  type AnswerResultDTO,
  type AnswerSubmissionDTO,
  type AvatarLoadout,
  type AvatarStateDTO,
  type ClientQuestionDTO,
  type CreateMatchDTO,
  type GameApiClient,
  type LifelineDTO,
  type LobbySnapshot,
  type MatchDTO,
  type MatchResultDTO,
  type OtpChallengeDTO,
  type PlayerProfileDTO
} from '@trivia-duel/shared';
import { AVATAR_CATALOG, DEFAULT_LOADOUT } from '@trivia-duel/shared';

interface ApiFailure {
  code?: string;
  message?: string;
}

async function throwApiFailure(response: Response, fallback: string): Promise<never> {
  const body = await response.json() as ApiFailure;
  throw new GameApiError(
    (body.code as ConstructorParameters<typeof GameApiError>[0] | undefined) ?? 'INTERNAL',
    body.message ?? fallback,
    response.status
  );
}

interface MockTriviaEntry {
  categoryId: string;
  id: string;
  correctId: string;
  en: string;
  fa: string;
  options: readonly (readonly [string, string])[];
  explanation: Record<string, string>;
}

function mockTriviaEntry(
  categoryId: string,
  id: string,
  correctId: string,
  en: string,
  fa: string,
  options: readonly (readonly [string, string])[],
  explanationEn: string,
  explanationFa: string
): MockTriviaEntry {
  return { categoryId, id, correctId, en, fa, options, explanation: { en: explanationEn, fa: explanationFa } };
}

const MOCK_QUESTION_VARIANTS: readonly MockTriviaEntry[] = [
  mockTriviaEntry('science', 'mock-carbon-dioxide', 'b', 'Which gas do plants absorb from the air?', 'گیاهان کدام گاز را از هوا جذب می‌کنند؟', [['Oxygen', 'اکسیژن'], ['Carbon dioxide', 'دی‌اکسید کربن'], ['Hydrogen', 'هیدروژن'], ['Helium', 'هلیوم']], 'Plants use carbon dioxide during photosynthesis.', 'گیاهان در فرایند فتوسنتز از دی‌اکسید کربن استفاده می‌کنند.'),
  mockTriviaEntry('science', 'mock-atom-center', 'b', 'What is the center of an atom called?', 'بخش مرکزی اتم چه نام دارد؟', [['Electron', 'الکترون'], ['Nucleus', 'هسته'], ['Molecule', 'مولکول'], ['Cell', 'سلول']], 'An atom has a nucleus at its center.', 'هسته در مرکز اتم قرار دارد.'),
  mockTriviaEntry('science', 'mock-water-boil', 'c', 'At sea level, water boils at which temperature?', 'آب در سطح دریا در چه دمایی می‌جوشد؟', [['50°C', '۵۰ درجه'], ['75°C', '۷۵ درجه'], ['100°C', '۱۰۰ درجه'], ['125°C', '۱۲۵ درجه']], 'Pure water boils at 100°C at standard sea-level pressure.', 'آب خالص در فشار معمول سطح دریا در دمای ۱۰۰ درجه می‌جوشد.'),
  mockTriviaEntry('science', 'mock-earth-orbit', 'c', 'How long does Earth take to orbit the Sun?', 'زمین برای گردش به دور خورشید چه مدت زمان نیاز دارد؟', [['One day', 'یک روز'], ['One month', 'یک ماه'], ['One year', 'یک سال'], ['Ten years', 'ده سال']], 'One complete orbit takes about one year.', 'یک دور کامل زمین به دور خورشید حدود یک سال طول می‌کشد.'),
  mockTriviaEntry('history', 'mock-olympics-origin', 'a', 'In which country did the ancient Olympic Games begin?', 'بازی‌های المپیک باستان در کدام سرزمین آغاز شد؟', [['Greece', 'یونان'], ['Egypt', 'مصر'], ['China', 'چین'], ['Persia', 'ایران']], 'The ancient Olympic Games began in Greece.', 'بازی‌های المپیک باستان در یونان آغاز شد.'),
  mockTriviaEntry('history', 'mock-cyrus', 'b', 'Who founded the Achaemenid Empire?', 'بنیان‌گذار شاهنشاهی هخامنشی چه کسی بود؟', [['Darius I', 'داریوش یکم'], ['Cyrus the Great', 'کوروش بزرگ'], ['Xerxes I', 'خشایارشا'], ['Alexander', 'اسکندر']], 'Cyrus the Great established the Achaemenid Empire.', 'کوروش بزرگ شاهنشاهی هخامنشی را بنیان گذاشت.'),
  mockTriviaEntry('history', 'mock-great-wall', 'c', 'The Great Wall is a historic landmark in which country?', 'دیوار بزرگ یک اثر تاریخی در کدام کشور است؟', [['India', 'هند'], ['Japan', 'ژاپن'], ['China', 'چین'], ['Turkey', 'ترکیه']], 'The Great Wall was built across northern China.', 'دیوار بزرگ در شمال چین ساخته شد.'),
  mockTriviaEntry('history', 'mock-rosetta-stone', 'd', 'The Rosetta Stone helped scholars read which writing system?', 'سنگ روزتا به پژوهشگران برای خواندن کدام خط کمک کرد؟', [['Cuneiform', 'خط میخی'], ['Latin', 'لاتین'], ['Runes', 'رونیک'], ['Egyptian hieroglyphs', 'خط هیروگلیف مصر']], 'Its inscriptions helped decode Egyptian hieroglyphs.', 'کتیبه‌های آن به رمزگشایی خط هیروگلیف مصر کمک کرد.'),
  mockTriviaEntry('sports', 'mock-basketball-arc', 'c', 'How many points is a basketball shot worth from beyond the arc?', 'پرتاب بسکتبال از پشت خط سه‌امتیازی چند امتیاز دارد؟', [['One', 'یک'], ['Two', 'دو'], ['Three', 'سه'], ['Four', 'چهار']], 'A successful shot beyond the arc is worth three points.', 'پرتاب موفق از پشت این خط سه امتیاز دارد.'),
  mockTriviaEntry('sports', 'mock-world-cup-cycle', 'b', 'How often is the FIFA World Cup usually held?', 'جام جهانی فوتبال معمولا هر چند سال برگزار می‌شود؟', [['Every two years', 'هر دو سال'], ['Every four years', 'هر چهار سال'], ['Every five years', 'هر پنج سال'], ['Every six years', 'هر شش سال']], 'The FIFA World Cup is normally held every four years.', 'جام جهانی فوتبال معمولا هر چهار سال برگزار می‌شود.'),
  mockTriviaEntry('sports', 'mock-tennis-deuce', 'd', 'What is the tied score at 40–40 in tennis called?', 'امتیاز مساوی ۴۰ به ۴۰ در تنیس چه نام دارد؟', [['Set point', 'امتیاز ست'], ['Match point', 'امتیاز مسابقه'], ['Break point', 'امتیاز بریک'], ['Deuce', 'دیوس']], 'A 40–40 tie is called deuce.', 'تساوی ۴۰ به ۴۰ در تنیس دیوس نام دارد.'),
  mockTriviaEntry('sports', 'mock-pool-length', 'a', 'How long is a standard long-course swimming pool?', 'طول استخر استاندارد مسابقات شنای بلندمسیر چقدر است؟', [['50 metres', '۵۰ متر'], ['25 metres', '۲۵ متر'], ['100 metres', '۱۰۰ متر'], ['200 metres', '۲۰۰ متر']], 'Long-course competition pools are 50 metres long.', 'استخر مسابقات بلندمسیر ۵۰ متر طول دارد.'),
  mockTriviaEntry('cinema', 'mock-screenplay', 'b', 'What is the written script for a film commonly called?', 'متن نوشتاری فیلم معمولا چه نام دارد؟', [['A score', 'موسیقی متن'], ['A screenplay', 'فیلمنامه'], ['A review', 'نقد'], ['A poster', 'پوستر']], 'A screenplay contains the written scenes and dialogue.', 'فیلمنامه شامل صحنه‌ها و گفت‌وگوهای نوشته‌شده است.'),
  mockTriviaEntry('cinema', 'mock-film-editor', 'a', 'Which role assembles film shots into a sequence?', 'کدام نقش نماهای فیلم را به یک توالی تبدیل می‌کند؟', [['Editor', 'تدوینگر'], ['Actor', 'بازیگر'], ['Composer', 'آهنگساز'], ['Producer', 'تهیه‌کننده']], 'The editor selects and assembles shots into the film.', 'تدوینگر نماها را انتخاب و به هم پیوند می‌دهد.'),
  mockTriviaEntry('cinema', 'mock-animation', 'c', 'Which film technique creates movement from still images?', 'کدام شیوه سینمایی از تصویرهای ثابت حرکت می‌سازد؟', [['Live theatre', 'نمایش زنده'], ['Documentary', 'مستند'], ['Animation', 'پویانمایی'], ['Newsreel', 'گزارش تصویری']], 'Animation creates the appearance of movement from still images.', 'پویانمایی از تصویرهای ثابت، حرکت می‌سازد.'),
  mockTriviaEntry('cinema', 'mock-film-composer', 'd', 'What does a film composer primarily create?', 'آهنگساز فیلم در درجه نخست چه چیزی می‌سازد؟', [['Costumes', 'لباس'], ['Set plans', 'طرح صحنه'], ['Camera lenses', 'عدسی دوربین'], ['Music', 'موسیقی']], 'A composer writes music for the film.', 'آهنگساز موسیقی فیلم را می‌سازد.'),
  mockTriviaEntry('literature', 'mock-romeo-juliet', 'b', 'Who wrote Romeo and Juliet?', 'نمایشنامه رومئو و ژولیت را چه کسی نوشت؟', [['Charles Dickens', 'چارلز دیکنز'], ['William Shakespeare', 'ویلیام شکسپیر'], ['Jane Austen', 'جین آستن'], ['Mark Twain', 'مارک تواین']], 'Romeo and Juliet is a tragedy by William Shakespeare.', 'رومئو و ژولیت نمایشنامه‌ای تراژیک از ویلیام شکسپیر است.'),
  mockTriviaEntry('literature', 'mock-odyssey', 'b', 'Which poet is traditionally credited with the Odyssey?', 'سرایش منظومه اودیسه را به کدام شاعر نسبت می‌دهند؟', [['Virgil', 'ویرژیل'], ['Homer', 'هومر'], ['Ovid', 'اووید'], ['Sophocles', 'سوفوکل']], 'The Odyssey is traditionally attributed to Homer.', 'سرایش اودیسه را به طور سنتی به هومر نسبت می‌دهند.'),
  mockTriviaEntry('literature', 'mock-poem-stanza', 'a', 'What is a grouped set of lines in a poem called?', 'مجموعه‌ای از سطرهای شعر که کنار هم آمده‌اند چه نام دارد؟', [['Stanza', 'بند'], ['Chapter', 'فصل'], ['Caption', 'زیرنویس'], ['Index', 'نمایه']], 'A stanza is a grouped set of lines in a poem.', 'بند، مجموعه‌ای از سطرهای شعر است.'),
  mockTriviaEntry('literature', 'mock-scheherazade', 'b', 'Who narrates the frame stories in One Thousand and One Nights?', 'راوی داستان‌های پیوسته هزار و یک شب چه کسی است؟', [['Layla', 'لیلی'], ['Scheherazade', 'شهرزاد'], ['Shirin', 'شیرین'], ['Roxana', 'روشنک']], 'Scheherazade tells the stories in the collection’s frame narrative.', 'شهرزاد داستان‌های روایت پیوسته این مجموعه را بازگو می‌کند.'),
  mockTriviaEntry('general', 'mock-red-planet', 'a', 'Which planet is often called the Red Planet?', 'کدام سیاره را سیاره سرخ می‌نامند؟', [['Mars', 'مریخ'], ['Venus', 'زهره'], ['Neptune', 'نپتون'], ['Mercury', 'عطارد']], 'Iron-rich dust gives Mars its reddish appearance.', 'غبار سرشار از آهن، ظاهر سرخ مریخ را پدید می‌آورد.'),
  mockTriviaEntry('general', 'mock-largest-land-animal', 'c', 'What is the largest land animal alive today?', 'بزرگ‌ترین جانور خشکی‌زی زنده کدام است؟', [['Giraffe', 'زرافه'], ['Rhinoceros', 'کرگدن'], ['African elephant', 'فیل آفریقایی'], ['Hippopotamus', 'اسب آبی']], 'The African elephant is the largest living land animal.', 'فیل آفریقایی بزرگ‌ترین جانور خشکی‌زی زنده است.'),
  mockTriviaEntry('general', 'mock-japan-currency', 'd', 'What is the currency of Japan?', 'واحد پول ژاپن چیست؟', [['Won', 'وون'], ['Yuan', 'یوان'], ['Rupee', 'روپیه'], ['Yen', 'ین']], 'Japan’s currency is the yen.', 'واحد پول ژاپن ین است.'),
  mockTriviaEntry('general', 'mock-leap-year-days', 'b', 'How many days are in a leap year?', 'سال کبیسه چند روز دارد؟', [['365', '۳۶۵'], ['366', '۳۶۶'], ['364', '۳۶۴'], ['360', '۳۶۰']], 'A leap year has 366 days.', 'سال کبیسه ۳۶۶ روز دارد.')
];

export class HttpGameApiClient implements GameApiClient {
  private readonly baseUrl: string;
  private readonly token: () => string | undefined;

  constructor(
    baseUrl: string,
    token: () => string | undefined
  ) {
    this.baseUrl = baseUrl;
    this.token = token;
  }

  private get authorization(): Record<string, string> {
    const token = this.token();
    return token ? { authorization: `Bearer ${token}` } : {};
  }

  async getLobby(etag?: string): Promise<{ snapshot?: LobbySnapshot; etag?: string; notModified?: boolean }> {
    const response = await fetch(`${this.baseUrl}/api/lobby`, {
      headers: {
        ...this.authorization,
        ...(etag ? { 'if-none-match': etag } : {})
      },
      cache: 'no-store'
    });
    if (response.status === 304) return { etag: response.headers.get('etag') ?? etag, notModified: true };
    if (!response.ok) return throwApiFailure(response, `Lobby request failed (${response.status})`);
    return { snapshot: await response.json() as LobbySnapshot, etag: response.headers.get('etag') ?? undefined };
  }

  async createMatch(input: CreateMatchDTO, idempotencyKey: string): Promise<MatchDTO> {
    const response = await fetch(`${this.baseUrl}/api/matches`, {
      method: 'POST',
      headers: { ...this.authorization, 'content-type': 'application/json', 'x-idempotency-key': idempotencyKey },
      body: JSON.stringify(input)
    });
    if (!response.ok) return throwApiFailure(response, `Match request failed (${response.status})`);
    return await response.json() as MatchDTO;
  }

  async getMatch(matchId: string): Promise<MatchDTO> {
    const response = await fetch(`${this.baseUrl}/api/matches/${encodeURIComponent(matchId)}`, {
      headers: this.authorization,
      cache: 'no-store'
    });
    if (!response.ok) return throwApiFailure(response, `Match request failed (${response.status})`);
    return await response.json() as MatchDTO;
  }

  async getProfile(): Promise<PlayerProfileDTO> {
    const response = await fetch(`${this.baseUrl}/api/profile`, {
      headers: this.authorization,
      cache: 'no-store'
    });
    if (!response.ok) return throwApiFailure(response, `Profile request failed (${response.status})`);
    return await response.json() as PlayerProfileDTO;
  }

  async joinMatch(matchId: string, idempotencyKey: string): Promise<MatchDTO> {
    const response = await fetch(`${this.baseUrl}/api/matches/${encodeURIComponent(matchId)}/join`, {
      method: 'POST',
      headers: { ...this.authorization, 'x-idempotency-key': idempotencyKey }
    });
    if (!response.ok) return throwApiFailure(response, `Match join failed (${response.status})`);
    return await response.json() as MatchDTO;
  }

  async submitMatchAnswer(matchId: string, submission: AnswerSubmissionDTO): Promise<AnswerResultDTO> {
    const response = await fetch(`${this.baseUrl}/api/matches/${encodeURIComponent(matchId)}/answer`, {
      method: 'POST',
      headers: { ...this.authorization, 'content-type': 'application/json' },
      body: JSON.stringify(submission)
    });
    if (!response.ok) return throwApiFailure(response, `Answer submission failed (${response.status})`);
    return await response.json() as AnswerResultDTO;
  }

  async useLifeline(matchId: string, input: LifelineDTO, idempotencyKey: string): Promise<{
    question?: ClientQuestionDTO; disabledOptionIds?: string[]; usedLifelines?: import('@trivia-duel/shared').LifelineType[]; match?: MatchDTO;
  }> {
    const response = await fetch(`${this.baseUrl}/api/matches/${encodeURIComponent(matchId)}/lifelines`, {
      method: 'POST',
      headers: { ...this.authorization, 'content-type': 'application/json', 'x-idempotency-key': idempotencyKey },
      body: JSON.stringify(input)
    });
    if (!response.ok) return throwApiFailure(response, `Lifeline request failed (${response.status})`);
    return await response.json() as {
      question?: ClientQuestionDTO;
      disabledOptionIds?: string[];
      usedLifelines?: import('@trivia-duel/shared').LifelineType[];
      match?: MatchDTO;
    };
  }

  async sendReaction(matchId: string, reaction: string, idempotencyKey: string): Promise<{ accepted: true }> {
    const response = await fetch(`${this.baseUrl}/api/matches/${encodeURIComponent(matchId)}/reactions`, {
      method: 'POST',
      headers: { ...this.authorization, 'content-type': 'application/json', 'x-idempotency-key': idempotencyKey },
      body: JSON.stringify({ reaction })
    });
    if (!response.ok) return throwApiFailure(response, `Reaction request failed (${response.status})`);
    return await response.json() as { accepted: true };
  }

  async getAvatarState(): Promise<AvatarStateDTO> {
    const response = await fetch(`${this.baseUrl}/api/avatar/catalog`, {
      headers: this.authorization,
      cache: 'no-store'
    });
    if (!response.ok) return throwApiFailure(response, `Avatar catalog request failed (${response.status})`);
    return await response.json() as AvatarStateDTO;
  }

  async purchaseAvatarItem(itemId: string, idempotencyKey: string): Promise<{ itemId: string; coins: number }> {
    const response = await fetch(`${this.baseUrl}/api/avatar/${encodeURIComponent(itemId)}/purchase`, {
      method: 'POST',
      headers: { ...this.authorization, 'x-idempotency-key': idempotencyKey }
    });
    if (!response.ok) return throwApiFailure(response, `Avatar purchase failed (${response.status})`);
    return await response.json() as { itemId: string; coins: number };
  }

  async startDuel(idempotencyKey: string): Promise<ClientQuestionDTO> {
    const response = await fetch(`${this.baseUrl}/api/duels/start`, {
      method: 'POST',
      headers: { ...this.authorization, 'x-idempotency-key': idempotencyKey }
    });
    if (!response.ok) return throwApiFailure(response, `Duel request failed (${response.status})`);
    const body = await response.json() as { question: ClientQuestionDTO };
    return body.question;
  }

  async submitAnswer(submission: AnswerSubmissionDTO): Promise<AnswerResultDTO> {
    const response = await fetch(`${this.baseUrl}/api/duels/answer`, {
      method: 'POST',
      headers: { ...this.authorization, 'content-type': 'application/json' },
      body: JSON.stringify(submission)
    });
    if (!response.ok) return throwApiFailure(response, `Answer submission failed (${response.status})`);
    return await response.json() as AnswerResultDTO;
  }

  async saveAvatar(loadout: AvatarLoadout): Promise<void> {
    const response = await fetch(`${this.baseUrl}/api/avatar`, {
      method: 'POST',
      headers: { ...this.authorization, 'content-type': 'application/json' },
      body: JSON.stringify(loadout)
    });
    if (!response.ok) return throwApiFailure(response, `Avatar save failed (${response.status})`);
  }

  async sendEmailOtp(target: string): Promise<OtpChallengeDTO> {
    const response = await fetch(`${this.baseUrl}/api/otp/email/send`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ target })
    });
    if (!response.ok) return throwApiFailure(response, `Email OTP request failed (${response.status})`);
    return await response.json() as OtpChallengeDTO;
  }

  async verifyOtp(challengeId: string, target: string, code: string): Promise<void> {
    const response = await fetch(`${this.baseUrl}/api/otp/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ challengeId, target, code })
    });
    if (!response.ok) return throwApiFailure(response, `OTP verification failed (${response.status})`);
  }

  async linkEmail(challengeId: string, target: string, code: string): Promise<void> {
    const response = await fetch(`${this.baseUrl}/api/account/email/link`, {
      method: 'POST',
      headers: { ...this.authorization, 'content-type': 'application/json' },
      body: JSON.stringify({ challengeId, target, code })
    });
    if (!response.ok) return throwApiFailure(response, `Email link failed (${response.status})`);
  }

  async sendSmsOtp(target: string): Promise<void> {
    const response = await fetch(`${this.baseUrl}/api/otp/sms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ target })
    });
    if (!response.ok) return throwApiFailure(response, `SMS OTP request failed (${response.status})`);
  }
}

export class MockGameApiClient implements GameApiClient {
  private economy = { coins: 1250, energy: 5, maxEnergy: 5, xp: 0, level: 1, matchesUsedToday: 0, dailyLimit: 5 };
  private readonly matches = new Map<string, MatchDTO>();
  private readonly questions = new Map<string, { dto: ClientQuestionDTO; correctId: string; explanation: Record<string, string> }>();
  private readonly idempotentMatches = new Map<string, string>();
  private readonly actionResults = new Map<string, { fingerprint: string; result: unknown }>();
  private readonly roundScores = new Map<string, MatchResultDTO['rounds']>();
  private readonly simulatedErrors = new Map<string, GameApiError>();
  private readonly avatarItems = AVATAR_CATALOG.map((item) => ({ ...item }));
  private readonly profile = { wins: 0, losses: 0 };
  private readonly categoryAccuracy = new Map<string, { correct: number; total: number }>();
  private readonly otpChallenges = new Map<string, {
    target: string;
    code: string;
    expiresAtMs: number;
    resendAvailableAtMs: number;
    attempts: number;
  }>();
  private linkedEmail?: string;
  private equippedAvatar: AvatarLoadout = { ...DEFAULT_LOADOUT };
  private inbox: LobbySnapshot['inbox'] = [];
  private questionCounter = 0;
  private matchCounter = 0;

  simulateError(method: string, error: GameApiError): void {
    this.simulatedErrors.set(method, error);
  }

  clearSimulatedError(method: string): void {
    this.simulatedErrors.delete(method);
  }

  restoreLobby(snapshot: Pick<LobbySnapshot, 'economy' | 'inbox'>): void {
    this.economy = {
      ...snapshot.economy,
      xp: snapshot.economy.xp ?? 0,
      level: snapshot.economy.level ?? 1
    };
    this.inbox = snapshot.inbox.map((item) => ({ ...item }));
  }

  private raiseSimulatedError(method: string): void {
    const error = this.simulatedErrors.get(method);
    if (error) throw error;
  }

  private resultFor(match: MatchDTO): MatchResultDTO {
    const winner = match.playerScore === match.opponentScore
      ? 'draw'
      : match.playerScore > match.opponentScore ? 'player' : 'opponent';
    const ranked = match.mode === 'ranked';
    return {
      matchId: match.id,
      mode: match.mode,
      winner,
      playerScore: match.playerScore,
      opponentScore: match.opponentScore,
      xpDelta: !ranked ? 0 : winner === 'draw' ? 75 : winner === 'player' ? 150 : 50,
      coinDelta: !ranked ? 0 : winner === 'draw' ? 5 : winner === 'player' ? 10 : 2,
      ranked,
      rounds: [...(this.roundScores.get(match.id) ?? match.rounds ?? [])]
    };
  }

  private recordRound(match: MatchDTO, playerScore: number): void {
    const rounds = this.roundScores.get(match.id) ?? match.rounds ?? [];
    rounds.push({ roundNumber: match.roundNumber, playerScore, opponentScore: 100 });
    this.roundScores.set(match.id, rounds);
    match.rounds = rounds;
    match.opponentScore += 100;
  }

  private completeMatch(match: MatchDTO): void {
    if (match.status === 'completed') return;
    match.status = 'completed';
    match.answeredCurrentRound = true;
    match.result = this.resultFor(match);
    if (match.mode !== 'ranked') return;
    this.economy.xp += match.result.xpDelta;
    this.economy.coins += match.result.coinDelta;
    this.economy.level = Math.floor(this.economy.xp / 1000) + 1;
    if (match.result.winner === 'player') this.profile.wins += 1;
    else if (match.result.winner === 'opponent') this.profile.losses += 1;
  }

  async getLobby(): Promise<{ snapshot: LobbySnapshot; etag: string }> {
    this.raiseSimulatedError('getLobby');
    const activeTurns = [...this.matches.values()]
      .filter((match) => match.status === 'waiting' || match.status === 'active')
      .map((match) => ({
        id: match.id,
        opponentName: match.opponentName ?? '',
        needsPlayerAction: match.status === 'active' && !match.answeredCurrentRound,
        status: match.status,
        mode: match.mode,
        categoryId: match.categoryId,
        roundNumber: match.roundNumber
      }));
    return {
      snapshot: { economy: { ...this.economy }, activeTurns, inbox: [...this.inbox] },
      etag: `"mock-${this.matchCounter}-${this.inbox.length}"`
    };
  }

  async getProfile(): Promise<PlayerProfileDTO> {
    this.raiseSimulatedError('getProfile');
    const total = this.profile.wins + this.profile.losses;
    return {
      playerId: 'guest',
      wins: this.profile.wins,
      losses: this.profile.losses,
      winRate: total ? Math.round((this.profile.wins / total) * 100) : 0,
      xp: this.economy.xp,
      level: this.economy.level,
      categoryAccuracy: Object.fromEntries(
        ['science', 'history', 'sports', 'cinema', 'literature', 'general'].map((category) => {
          const data = this.categoryAccuracy.get(category);
          return [category, data?.total ? Math.round(data.correct / data.total * 100) : 0];
        })
      )
    };
  }

  private createQuestion(match: MatchDTO, now = Date.now()) {
    const entries = [
      { categoryId: 'science', id: 'mock-gold-symbol', correctId: 'b', en: 'What is the chemical symbol for gold?', fa: 'نماد شیمیایی طلا چیست؟', options: [['Ag', 'Ag'], ['Au', 'Au'], ['Gd', 'Gd'], ['Go', 'Go']], explanation: { en: 'Au is the chemical symbol for gold.', fa: 'نماد شیمیایی طلا Au است.' } },
      { categoryId: 'history', id: 'mock-persepolis', correctId: 'a', en: 'Which city was a capital of the Achaemenid Empire?', fa: 'کدام شهر یکی از پایتخت‌های هخامنشیان بود؟', options: [['Persepolis', 'تخت جمشید'], ['Athens', 'آتن'], ['Rome', 'رم'], ['Babylon', 'بابل']], explanation: { en: 'Persepolis was a ceremonial capital.', fa: 'تخت جمشید یکی از پایتخت‌های آیینی بود.' } },
      { categoryId: 'sports', id: 'mock-soccer', correctId: 'c', en: 'How many players from one team are on a soccer field?', fa: 'در فوتبال چند بازیکن از هر تیم در زمین هستند؟', options: [['9', '۹'], ['10', '۱۰'], ['11', '۱۱'], ['12', '۱۲']], explanation: { en: 'A soccer team has eleven players on the field.', fa: 'هر تیم فوتبال با یازده بازیکن در زمین بازی می‌کند.' } },
      { categoryId: 'cinema', id: 'mock-film-director', correctId: 'a', en: 'Who guides the creative work of a film?', fa: 'چه کسی هدایت هنری یک فیلم را بر عهده دارد؟', options: [['Director', 'کارگردان'], ['Projectionist', 'آپاراتچی'], ['Editor', 'تدوینگر'], ['Producer', 'تهیه‌کننده']], explanation: { en: 'The director guides a film’s creative work.', fa: 'کارگردان هدایت هنری فیلم را بر عهده دارد.' } },
      { categoryId: 'literature', id: 'mock-shahnameh', correctId: 'b', en: 'Who wrote the Shahnameh?', fa: 'سراینده شاهنامه چه کسی است؟', options: [['Saadi', 'سعدی'], ['Ferdowsi', 'فردوسی'], ['Hafez', 'حافظ'], ['Rumi', 'مولانا']], explanation: { en: 'Ferdowsi composed the Shahnameh.', fa: 'فردوسی شاهنامه را سرود.' } },
      { categoryId: 'general', id: 'mock-pacific', correctId: 'd', en: 'Which ocean is the largest on Earth?', fa: 'بزرگ‌ترین اقیانوس زمین کدام است؟', options: [['Atlantic', 'اطلس'], ['Indian', 'هند'], ['Arctic', 'منجمد شمالی'], ['Pacific', 'آرام']], explanation: { en: 'The Pacific Ocean is the largest.', fa: 'اقیانوس آرام بزرگ‌ترین اقیانوس است.' } }
    ] as const;
    const questionPool = [...entries, ...MOCK_QUESTION_VARIANTS].filter((candidate) => candidate.categoryId === match.categoryId);
    const matchSeed = Number(match.id.split('-').pop()) || 0;
    const item = questionPool.length
      ? questionPool[(matchSeed + match.roundNumber - 1) % questionPool.length]
      : entries[0];
    this.questionCounter += 1;
    const question: ClientQuestionDTO = {
      matchId: match.id,
      roundId: `${match.id}-round-${match.roundNumber}-${this.questionCounter}`,
      roundNumber: match.roundNumber,
      categoryId: item.categoryId,
      questionId: item.id,
      text: { en: item.en, fa: item.fa },
      options: item.options.map(([en, fa], index) => ({ id: String.fromCharCode(97 + index), label: { en, fa } })),
      deadlineAtMs: now + 15_000,
      durationMs: 15_000
    };
    this.questions.set(question.roundId, { dto: question, correctId: item.correctId, explanation: item.explanation });
    return question;
  }

  async createMatch(input: CreateMatchDTO, idempotencyKey: string): Promise<MatchDTO> {
    this.raiseSimulatedError('createMatch');
    const priorId = this.idempotentMatches.get(`create:${idempotencyKey}`);
    if (priorId) return this.getMatch(priorId);
    const competitive = input.mode !== 'practice';
    if (competitive && this.economy.matchesUsedToday >= this.economy.dailyLimit) {
      throw new GameApiError('DAILY_LIMIT_REACHED', 'Daily match limit reached.', 403);
    }
    if (competitive && this.economy.energy < 1) {
      throw new GameApiError('INSUFFICIENT_ENERGY', 'Insufficient energy.', 403);
    }
    const coinCost = input.mode === 'practice' ? 0 : categoryCoinCost(input.categoryId);
    if (this.economy.coins < coinCost) throw new GameApiError('INSUFFICIENT_COINS', 'Insufficient coins.', 403);
    if (competitive) {
      this.economy.energy -= 1;
      this.economy.matchesUsedToday += 1;
    }
    this.economy.coins -= coinCost;
    this.matchCounter += 1;
    const id = `mock-match-${this.matchCounter}`;
    const match: MatchDTO = {
      id,
      mode: input.mode,
      status: input.mode === 'practice' || input.mode === 'ranked' ? 'active' : 'waiting',
      categoryId: input.categoryId,
      roundNumber: input.mode === 'friend' ? 0 : 1,
      totalRounds: 5,
      playerScore: 0,
      opponentScore: 0,
      opponentName: input.mode === 'ranked' ? 'Opponent' : undefined,
      inviteCode: input.mode === 'friend' ? `invite-${id}` : undefined,
      waitingForOpponent: input.mode === 'friend',
      usedLifelines: []
    };
    if (match.status === 'active') match.question = this.createQuestion(match);
    this.matches.set(id, match);
    this.idempotentMatches.set(`create:${idempotencyKey}`, id);
    return { ...match };
  }

  async getMatch(matchId: string): Promise<MatchDTO> {
    this.raiseSimulatedError('getMatch');
    const match = this.matches.get(matchId) ?? [...this.matches.values()].find((item) => item.inviteCode === matchId);
    if (!match) throw new GameApiError('NOT_FOUND', 'Match was not found.', 404);
    if (match.status === 'active' && match.question && !match.answeredCurrentRound
      && Date.now() > match.question.deadlineAtMs + 1200) {
      this.recordRound(match, 0);
      if (match.roundNumber >= match.totalRounds) {
        this.completeMatch(match);
      } else {
        match.roundNumber += 1;
        match.answeredCurrentRound = false;
        match.usedLifelines = [];
        match.question = this.createQuestion(match);
      }
    }
    return {
      ...match,
      question: match.question && { ...match.question },
      rounds: match.rounds?.map((round) => ({ ...round })),
      result: match.result && { ...match.result }
    };
  }

  restoreMatch(match: MatchDTO): void {
    this.matches.set(match.id, {
      ...match,
      question: match.question && { ...match.question },
      rounds: match.rounds?.map((round) => ({ ...round }))
    });
    if (match.rounds) this.roundScores.set(match.id, match.rounds.map((round) => ({ ...round })));
    const matchSequence = /^mock-match-(\d+)$/.exec(match.id);
    if (matchSequence) this.matchCounter = Math.max(this.matchCounter, Number(matchSequence[1]));
    if (!match.question) return;
    const correctIds: Record<string, string> = {
      'mock-gold-symbol': 'b',
      'mock-persepolis': 'a',
      'mock-soccer': 'c',
      'mock-film-director': 'a',
      'mock-shahnameh': 'b',
      'mock-pacific': 'd'
    };
    const explanations: Record<string, Record<string, string>> = {
      'mock-gold-symbol': { en: 'Au is the chemical symbol for gold.', fa: 'نماد شیمیایی طلا Au است.' },
      'mock-persepolis': { en: 'Persepolis was a ceremonial capital.', fa: 'تخت جمشید یکی از پایتخت‌های آیینی بود.' },
      'mock-soccer': { en: 'A soccer team has eleven players on the field.', fa: 'هر تیم فوتبال با یازده بازیکن در زمین بازی می‌کند.' },
      'mock-film-director': { en: 'The director guides a film’s creative work.', fa: 'کارگردان هدایت هنری فیلم را بر عهده دارد.' },
      'mock-shahnameh': { en: 'Ferdowsi composed the Shahnameh.', fa: 'فردوسی شاهنامه را سرود.' },
      'mock-pacific': { en: 'The Pacific Ocean is the largest.', fa: 'اقیانوس آرام بزرگ‌ترین اقیانوس است.' }
    };
    const variant = MOCK_QUESTION_VARIANTS.find((entry) => entry.id === match.question?.questionId);
    const correctId = correctIds[match.question.questionId] ?? variant?.correctId;
    const explanation = explanations[match.question.questionId] ?? variant?.explanation;
    if (correctId && explanation) this.questions.set(match.question.roundId, { dto: match.question, correctId, explanation });
  }

  async joinMatch(matchId: string, idempotencyKey: string): Promise<MatchDTO> {
    this.raiseSimulatedError('joinMatch');
    const previous = this.idempotentMatches.get(`join:${idempotencyKey}`);
    if (previous) return this.getMatch(previous);
    const match = this.matches.get(matchId) ?? [...this.matches.values()].find((item) => item.inviteCode === matchId);
    if (!match || match.status !== 'waiting') throw new GameApiError('ACCOUNT_CONFLICT', 'Invite is unavailable.', 409);
    if (this.economy.energy < 1 || this.economy.matchesUsedToday >= this.economy.dailyLimit) {
      throw new GameApiError(this.economy.energy < 1 ? 'INSUFFICIENT_ENERGY' : 'DAILY_LIMIT_REACHED', 'Cannot join this match.', 403);
    }
    const coinCost = categoryCoinCost(match.categoryId);
    if (this.economy.coins < coinCost) throw new GameApiError('INSUFFICIENT_COINS', 'Insufficient coins.', 403);
    this.economy.energy -= 1;
    this.economy.coins -= coinCost;
    this.economy.matchesUsedToday += 1;
    match.status = 'active';
    match.waitingForOpponent = false;
    match.opponentName = 'Opponent';
    match.roundNumber = 1;
    match.question = this.createQuestion(match);
    this.idempotentMatches.set(`join:${idempotencyKey}`, match.id);
    return { ...match };
  }

  async submitMatchAnswer(matchId: string, submission: AnswerSubmissionDTO): Promise<AnswerResultDTO> {
    this.raiseSimulatedError('submitMatchAnswer');
    const match = this.matches.get(matchId);
    const question = this.questions.get(submission.roundId);
    if (!match || match.status !== 'active' || !question || question.dto.questionId !== submission.questionId
      || question.dto.matchId !== matchId) throw new GameApiError('INVALID', 'Answer does not belong to the active match.', 400);
    if (match.question?.roundId !== submission.roundId) {
      throw new GameApiError('DUPLICATE_SUBMISSION', 'This round is already closed.', 409);
    }
    if (match.answeredCurrentRound) throw new GameApiError('DUPLICATE_SUBMISSION', 'Round already submitted.', 409);
    if (Date.now() > question.dto.deadlineAtMs + 1200) throw new GameApiError('EXPIRED_SUBMISSION', 'Answer deadline has passed.', 400);
    if (!question.dto.options.some((option) => option.id === submission.selectedOptionId)) {
      throw new GameApiError('INCOMPLETE', 'Select a valid answer.', 400);
    }
    const correct = submission.selectedOptionId === question.correctId;
    const categoryId = question.dto.categoryId ?? match.categoryId;
    const accuracy = this.categoryAccuracy.get(categoryId) ?? { correct: 0, total: 0 };
    accuracy.total += 1;
    if (correct) accuracy.correct += 1;
    this.categoryAccuracy.set(categoryId, accuracy);
    const scoreDelta = correct ? 125 : 0;
    match.playerScore += scoreDelta;
    match.answeredCurrentRound = true;
    this.recordRound(match, scoreDelta);
    const result: AnswerResultDTO = {
      ok: true,
      code: 'ACCEPTED',
      isCorrect: correct,
      scoreDelta,
      revealedCorrectOptionId: question.correctId,
      explanation: question.explanation,
      playerScore: match.playerScore,
      opponentScore: match.opponentScore,
      roundNumber: match.roundNumber,
      totalRounds: match.totalRounds
    };
    if (match.roundNumber >= match.totalRounds) {
      this.completeMatch(match);
      result.result = match.result;
      result.matchStatus = 'completed';
    } else {
      match.roundNumber += 1;
      match.answeredCurrentRound = false;
      match.usedLifelines = [];
      match.question = this.createQuestion(match);
      result.nextQuestion = match.question;
      result.matchStatus = 'active';
    }
    return result;
  }

  async useLifeline(
    matchId: string,
    input: LifelineDTO,
    idempotencyKey: string
  ): Promise<{
    question?: ClientQuestionDTO;
    disabledOptionIds?: string[];
    usedLifelines?: import('@trivia-duel/shared').LifelineType[];
    match?: MatchDTO;
  }> {
    this.raiseSimulatedError('useLifeline');
    const actionKey = `lifeline:${idempotencyKey}`;
    const fingerprint = `${matchId}:${input.roundId}:${input.type}`;
    const previous = this.actionResults.get(actionKey);
    if (previous) {
      if (previous.fingerprint !== fingerprint) throw new GameApiError('INVALID', 'Idempotency key was reused.', 409);
      return previous.result as {
        question?: ClientQuestionDTO;
        disabledOptionIds?: string[];
        usedLifelines?: import('@trivia-duel/shared').LifelineType[];
        match?: MatchDTO;
      };
    }
    const match = this.matches.get(matchId);
    const question = this.questions.get(input.roundId);
    if (!match || match.status !== 'active' || !question || question.dto.matchId !== matchId
      || match.question?.roundId !== input.roundId) {
      throw new GameApiError('INVALID', 'Lifeline does not belong to the active match.', 400);
    }
    if (match.answeredCurrentRound) throw new GameApiError('INVALID', 'This round is already closed.', 409);
    if (Date.now() > question.dto.deadlineAtMs + 1200) throw new GameApiError('EXPIRED_SUBMISSION', 'Answer deadline has passed.', 400);
    if (match.usedLifelines?.includes(input.type)) throw new GameApiError('INVALID', 'Lifeline has already been used.', 409);
    match.usedLifelines = [...(match.usedLifelines ?? []), input.type];
    let response: {
      question?: ClientQuestionDTO;
      disabledOptionIds?: string[];
      usedLifelines?: import('@trivia-duel/shared').LifelineType[];
      match?: MatchDTO;
    };
    if (input.type === 'fifty') {
      response = {
        question: { ...question.dto },
        disabledOptionIds: question.dto.options.filter((option) => option.id !== question.correctId).slice(0, 2).map((option) => option.id),
        usedLifelines: [...match.usedLifelines]
      };
    } else if (input.type === 'extra_time') {
      question.dto = { ...question.dto, deadlineAtMs: question.dto.deadlineAtMs + 10_000, durationMs: question.dto.durationMs + 10_000 };
      match.question = question.dto;
      response = { question: { ...question.dto }, usedLifelines: [...match.usedLifelines] };
    } else {
      match.answeredCurrentRound = true;
      this.recordRound(match, 0);
      if (match.roundNumber >= match.totalRounds) {
        this.completeMatch(match);
      } else {
        match.roundNumber += 1;
        match.answeredCurrentRound = false;
        match.usedLifelines = [];
        match.question = this.createQuestion(match);
      }
      response = { question: match.question, usedLifelines: [input.type], match: { ...match } };
    }
    this.actionResults.set(actionKey, { fingerprint, result: response });
    return response;
  }

  async sendReaction(matchId: string, reaction: string, idempotencyKey: string): Promise<{ accepted: true }> {
    this.raiseSimulatedError('sendReaction');
    const actionKey = `reaction:${idempotencyKey}`;
    const fingerprint = `${matchId}:${reaction}`;
    const previous = this.actionResults.get(actionKey);
    if (previous) {
      if (previous.fingerprint !== fingerprint) throw new GameApiError('INVALID', 'Idempotency key was reused.', 409);
      return previous.result as { accepted: true };
    }
    if (this.matches.get(matchId)?.status !== 'active' || !['👍', '🔥', '👏', '😂'].includes(reaction)) {
      throw new GameApiError('INVALID', 'Reaction is not available.', 400);
    }
    const result = { accepted: true as const };
    this.actionResults.set(actionKey, { fingerprint, result });
    return result;
  }

  async getAvatarState(): Promise<AvatarStateDTO> {
    this.raiseSimulatedError('getAvatarState');
    return {
      items: this.avatarItems.map((item) => ({ ...item })),
      equipped: { ...this.equippedAvatar }
    };
  }

  async purchaseAvatarItem(itemId: string, idempotencyKey: string): Promise<{ itemId: string; coins: number }> {
    this.raiseSimulatedError('purchaseAvatarItem');
    const purchaseKey = `purchase:${idempotencyKey}`;
    const previous = this.idempotentMatches.get(purchaseKey);
    if (previous) {
      if (previous !== itemId) throw new GameApiError('INVALID', 'Idempotency key was reused.', 409);
      return { itemId: previous, coins: this.economy.coins };
    }
    const item = this.avatarItems.find((candidate) => candidate.id === itemId);
    if (!item) throw new GameApiError('INVALID', 'Avatar item was not found.', 404);
    if (!item.owned && this.economy.coins < (item.cost ?? 0)) {
      throw new GameApiError('INSUFFICIENT_COINS', 'Insufficient coins.', 403);
    }
    item.owned = true;
    this.economy.coins -= item.cost ?? 0;
    this.idempotentMatches.set(`purchase:${idempotencyKey}`, itemId);
    return { itemId, coins: this.economy.coins };
  }

  async startDuel(idempotencyKey: string): Promise<ClientQuestionDTO> {
    const match = await this.createMatch({ mode: 'ranked', categoryId: 'science' }, idempotencyKey);
    if (!match.question) throw new GameApiError('LOCKED', 'Waiting for an opponent.', 409);
    return match.question;
  }

  async submitAnswer(submission: AnswerSubmissionDTO): Promise<AnswerResultDTO> {
    const match = [...this.matches.values()].find((item) => item.question?.roundId === submission.roundId);
    if (!match) throw new GameApiError('INVALID', 'Answer does not belong to the active mock round.', 400);
    return this.submitMatchAnswer(match.id, submission);
  }

  async saveAvatar(loadout: AvatarLoadout): Promise<void> {
    const result = validateOwnedLoadout(loadout, this.avatarItems);
    if (!result.ok) throw new GameApiError(result.code === 'ITEM_LOCKED' ? 'ITEM_LOCKED' : 'INVALID', result.itemId, 403);
    this.equippedAvatar = { ...loadout };
  }

  async sendEmailOtp(target: string): Promise<OtpChallengeDTO> {
    this.raiseSimulatedError('sendEmailOtp');
    const normalizedTarget = target.trim().toLowerCase();
    const latest = [...this.otpChallenges.values()]
      .filter((challenge) => challenge.target === normalizedTarget)
      .sort((left, right) => right.resendAvailableAtMs - left.resendAvailableAtMs)[0];
    if (latest && Date.now() < latest.resendAvailableAtMs) {
      throw new GameApiError('COOLDOWN_ACTIVE', 'Please wait before requesting another code.', 429);
    }
    const challengeId = `mock-otp-${randomUuid()}`;
    const expiresAtMs = Date.now() + 120_000;
    const resendAvailableAtMs = Date.now() + 30_000;
    this.otpChallenges.set(challengeId, {
      target: normalizedTarget,
      code: '123456',
      expiresAtMs,
      resendAvailableAtMs,
      attempts: 0
    });
    return { challengeId, expiresAtMs, resendAvailableAtMs, mockCode: '123456' };
  }

  async verifyOtp(challengeId: string, target: string, code: string): Promise<void> {
    this.raiseSimulatedError('verifyOtp');
    const challenge = this.otpChallenges.get(challengeId);
    if (!challenge || challenge.target !== target.trim().toLowerCase()) {
      throw new GameApiError('INVALID', 'OTP verification failed.', 400);
    }
    if (!/^\d{6}$/.test(code)) throw new GameApiError('INCOMPLETE', 'Enter all six digits.', 400);
    if (Date.now() > challenge.expiresAtMs) throw new GameApiError('EXPIRED', 'OTP has expired.', 400);
    if (challenge.attempts >= 5) throw new GameApiError('LOCKED', 'OTP attempt limit reached.', 429);
    if (code !== challenge.code) {
      challenge.attempts += 1;
      if (challenge.attempts >= 5) throw new GameApiError('LOCKED', 'OTP attempt limit reached.', 429);
      throw new GameApiError('INVALID', 'OTP verification failed.', 400);
    }
  }

  async linkEmail(challengeId: string, target: string, code: string): Promise<void> {
    this.raiseSimulatedError('linkEmail');
    await this.verifyOtp(challengeId, target, code);
    const normalized = target.trim().toLowerCase();
    if (this.linkedEmail && this.linkedEmail !== normalized) {
      throw new GameApiError('ACCOUNT_CONFLICT', 'Another account is linked to this email.', 409);
    }
    this.linkedEmail = normalized;
  }

  async sendSmsOtp(target: string): Promise<void> {
    const result = await new SmsOtpProviderStub().sendCode(target, '', Date.now());
    if (!result.ok) {
      throw new GameApiError(
        result.code === 'SMS_PROVIDER_NOT_CONFIGURED' ? result.code : 'INTERNAL',
        'SMS delivery is not configured.',
        503
      );
    }
  }
}

function randomUuid(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function startLobbyPolling(
  client: GameApiClient,
  onSnapshot: (snapshot: LobbySnapshot) => void,
  onError: (error: Error) => void,
  documentRef: Pick<Document, 'hidden'> = document
): () => void {
  let etag: string | undefined;
  let active = true;
  let timer: ReturnType<typeof setTimeout>;
  const poll = async () => {
    if (!active) return;
    if (documentRef.hidden) {
      timer = setTimeout(poll, 15_000);
      return;
    }
    try {
      const result = await client.getLobby(etag);
      etag = result.etag ?? etag;
      if (result.snapshot) onSnapshot(result.snapshot);
    } catch (error) {
      onError(error instanceof Error ? error : new Error(String(error)));
    } finally {
      if (active) timer = setTimeout(poll, 15_000);
    }
  };
  void poll();
  return () => {
    active = false;
    clearTimeout(timer);
  };
}
