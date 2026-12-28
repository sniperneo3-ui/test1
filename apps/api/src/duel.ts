import { CATEGORY_COIN_COSTS } from '@trivia-duel/shared';

export const DUEL_DURATION_MS = 15_000;
export const NETWORK_GRACE_MS = 1_200;
export const MATCH_ENERGY_COST = 1;
export const DAILY_FREE_MATCH_LIMIT = 5;
export const MATCH_ROUNDS = 5;

export interface ServerQuestion {
  id: string;
  categoryId: string;
  text: Record<string, string>;
  options: Array<{ id: string; label: Record<string, string> }>;
  correctOptionId: string;
  explanation: Record<string, string>;
}

type BilingualOption = readonly [string, string];

function makeQuestion(
  id: string,
  categoryId: string,
  en: string,
  fa: string,
  options: readonly BilingualOption[],
  correctIndex: number,
  explanationEn: string,
  explanationFa: string
): ServerQuestion {
  return {
    id,
    categoryId,
    text: { en, fa },
    options: options.map(([labelEn, labelFa], index) => ({
      id: String.fromCharCode(97 + index),
      label: { en: labelEn, fa: labelFa }
    })),
    correctOptionId: String.fromCharCode(97 + correctIndex),
    explanation: { en: explanationEn, fa: explanationFa }
  };
}

const QUESTION_VARIANTS: readonly ServerQuestion[] = [
  makeQuestion('q_sci_03', 'science', 'Which gas do plants absorb from the air?', 'گیاهان کدام گاز را از هوا جذب می‌کنند؟', [['Oxygen', 'اکسیژن'], ['Carbon dioxide', 'دی‌اکسید کربن'], ['Hydrogen', 'هیدروژن'], ['Helium', 'هلیوم']], 1, 'Plants use carbon dioxide during photosynthesis.', 'گیاهان در فرایند فتوسنتز از دی‌اکسید کربن استفاده می‌کنند.'),
  makeQuestion('q_sci_04', 'science', 'What is the center of an atom called?', 'بخش مرکزی اتم چه نام دارد؟', [['Electron', 'الکترون'], ['Nucleus', 'هسته'], ['Molecule', 'مولکول'], ['Cell', 'سلول']], 1, 'An atom has a nucleus at its center.', 'هسته در مرکز اتم قرار دارد.'),
  makeQuestion('q_sci_05', 'science', 'At sea level, water boils at which temperature?', 'آب در سطح دریا در چه دمایی می‌جوشد؟', [['50°C', '۵۰ درجه'], ['75°C', '۷۵ درجه'], ['100°C', '۱۰۰ درجه'], ['125°C', '۱۲۵ درجه']], 2, 'Pure water boils at 100°C at standard sea-level pressure.', 'آب خالص در فشار معمول سطح دریا در دمای ۱۰۰ درجه می‌جوشد.'),
  makeQuestion('q_sci_06', 'science', 'How long does Earth take to orbit the Sun?', 'زمین برای گردش به دور خورشید چه مدت زمان نیاز دارد؟', [['One day', 'یک روز'], ['One month', 'یک ماه'], ['One year', 'یک سال'], ['Ten years', 'ده سال']], 2, 'One complete orbit takes about one year.', 'یک دور کامل زمین به دور خورشید حدود یک سال طول می‌کشد.'),
  makeQuestion('q_hist_02', 'history', 'In which country did the ancient Olympic Games begin?', 'بازی‌های المپیک باستان در کدام سرزمین آغاز شد؟', [['Greece', 'یونان'], ['Egypt', 'مصر'], ['China', 'چین'], ['Persia', 'ایران']], 0, 'The ancient Olympic Games began in Greece.', 'بازی‌های المپیک باستان در یونان آغاز شد.'),
  makeQuestion('q_hist_03', 'history', 'Who founded the Achaemenid Empire?', 'بنیان‌گذار شاهنشاهی هخامنشی چه کسی بود؟', [['Darius I', 'داریوش یکم'], ['Cyrus the Great', 'کوروش بزرگ'], ['Xerxes I', 'خشایارشا'], ['Alexander', 'اسکندر']], 1, 'Cyrus the Great established the Achaemenid Empire.', 'کوروش بزرگ شاهنشاهی هخامنشی را بنیان گذاشت.'),
  makeQuestion('q_hist_04', 'history', 'The Great Wall is a historic landmark in which country?', 'دیوار بزرگ یک اثر تاریخی در کدام کشور است؟', [['India', 'هند'], ['Japan', 'ژاپن'], ['China', 'چین'], ['Turkey', 'ترکیه']], 2, 'The Great Wall was built across northern China.', 'دیوار بزرگ در شمال چین ساخته شد.'),
  makeQuestion('q_hist_05', 'history', 'The Rosetta Stone helped scholars read which writing system?', 'سنگ روزتا به پژوهشگران برای خواندن کدام خط کمک کرد؟', [['Cuneiform', 'خط میخی'], ['Latin', 'لاتین'], ['Runes', 'رونیک'], ['Egyptian hieroglyphs', 'خط هیروگلیف مصر']], 3, 'Its inscriptions helped decode Egyptian hieroglyphs.', 'کتیبه‌های آن به رمزگشایی خط هیروگلیف مصر کمک کرد.'),
  makeQuestion('q_sport_02', 'sports', 'How many points is a basketball shot worth from beyond the arc?', 'پرتاب بسکتبال از پشت خط سه‌امتیازی چند امتیاز دارد؟', [['One', 'یک'], ['Two', 'دو'], ['Three', 'سه'], ['Four', 'چهار']], 2, 'A successful shot beyond the arc is worth three points.', 'پرتاب موفق از پشت این خط سه امتیاز دارد.'),
  makeQuestion('q_sport_03', 'sports', 'How often is the FIFA World Cup usually held?', 'جام جهانی فوتبال معمولا هر چند سال برگزار می‌شود؟', [['Every two years', 'هر دو سال'], ['Every four years', 'هر چهار سال'], ['Every five years', 'هر پنج سال'], ['Every six years', 'هر شش سال']], 1, 'The FIFA World Cup is normally held every four years.', 'جام جهانی فوتبال معمولا هر چهار سال برگزار می‌شود.'),
  makeQuestion('q_sport_04', 'sports', 'What is the tied score at 40–40 in tennis called?', 'امتیاز مساوی ۴۰ به ۴۰ در تنیس چه نام دارد؟', [['Set point', 'امتیاز ست'], ['Match point', 'امتیاز مسابقه'], ['Break point', 'امتیاز بریک'], ['Deuce', 'دیوس']], 3, 'A 40–40 tie is called deuce.', 'تساوی ۴۰ به ۴۰ در تنیس دیوس نام دارد.'),
  makeQuestion('q_sport_05', 'sports', 'How long is a standard long-course swimming pool?', 'طول استخر استاندارد مسابقات شنای بلندمسیر چقدر است؟', [['50 metres', '۵۰ متر'], ['25 metres', '۲۵ متر'], ['100 metres', '۱۰۰ متر'], ['200 metres', '۲۰۰ متر']], 0, 'Long-course competition pools are 50 metres long.', 'استخر مسابقات بلندمسیر ۵۰ متر طول دارد.'),
  makeQuestion('q_cinema_02', 'cinema', 'What is the written script for a film commonly called?', 'متن نوشتاری فیلم معمولا چه نام دارد؟', [['A score', 'موسیقی متن'], ['A screenplay', 'فیلمنامه'], ['A review', 'نقد'], ['A poster', 'پوستر']], 1, 'A screenplay contains the written scenes and dialogue.', 'فیلمنامه شامل صحنه‌ها و گفت‌وگوهای نوشته‌شده است.'),
  makeQuestion('q_cinema_03', 'cinema', 'Which role assembles film shots into a sequence?', 'کدام نقش نماهای فیلم را به یک توالی تبدیل می‌کند؟', [['Editor', 'تدوینگر'], ['Actor', 'بازیگر'], ['Composer', 'آهنگساز'], ['Producer', 'تهیه‌کننده']], 0, 'The editor selects and assembles shots into the film.', 'تدوینگر نماها را انتخاب و به هم پیوند می‌دهد.'),
  makeQuestion('q_cinema_04', 'cinema', 'Which film technique creates movement from still images?', 'کدام شیوه سینمایی از تصویرهای ثابت حرکت می‌سازد؟', [['Live theatre', 'نمایش زنده'], ['Documentary', 'مستند'], ['Animation', 'پویانمایی'], ['Newsreel', 'گزارش تصویری']], 2, 'Animation creates the appearance of movement from still images.', 'پویانمایی از تصویرهای ثابت، حرکت می‌سازد.'),
  makeQuestion('q_cinema_05', 'cinema', 'What does a film composer primarily create?', 'آهنگساز فیلم در درجه نخست چه چیزی می‌سازد؟', [['Costumes', 'لباس'], ['Set plans', 'طرح صحنه'], ['Camera lenses', 'عدسی دوربین'], ['Music', 'موسیقی']], 3, 'A composer writes music for the film.', 'آهنگساز موسیقی فیلم را می‌سازد.'),
  makeQuestion('q_literature_02', 'literature', 'Who wrote Romeo and Juliet?', 'نمایشنامه رومئو و ژولیت را چه کسی نوشت؟', [['Charles Dickens', 'چارلز دیکنز'], ['William Shakespeare', 'ویلیام شکسپیر'], ['Jane Austen', 'جین آستن'], ['Mark Twain', 'مارک تواین']], 1, 'Romeo and Juliet is a tragedy by William Shakespeare.', 'رومئو و ژولیت نمایشنامه‌ای تراژیک از ویلیام شکسپیر است.'),
  makeQuestion('q_literature_03', 'literature', 'Which poet is traditionally credited with the Odyssey?', 'سرایش منظومه اودیسه را به کدام شاعر نسبت می‌دهند؟', [['Virgil', 'ویرژیل'], ['Homer', 'هومر'], ['Ovid', 'اووید'], ['Sophocles', 'سوفوکل']], 1, 'The Odyssey is traditionally attributed to Homer.', 'سرایش اودیسه را به طور سنتی به هومر نسبت می‌دهند.'),
  makeQuestion('q_literature_04', 'literature', 'What is a grouped set of lines in a poem called?', 'مجموعه‌ای از سطرهای شعر که کنار هم آمده‌اند چه نام دارد؟', [['Stanza', 'بند'], ['Chapter', 'فصل'], ['Caption', 'زیرنویس'], ['Index', 'نمایه']], 0, 'A stanza is a grouped set of lines in a poem.', 'بند، مجموعه‌ای از سطرهای شعر است.'),
  makeQuestion('q_literature_05', 'literature', 'Who narrates the frame stories in One Thousand and One Nights?', 'راوی داستان‌های پیوسته هزار و یک شب چه کسی است؟', [['Layla', 'لیلی'], ['Scheherazade', 'شهرزاد'], ['Shirin', 'شیرین'], ['Roxana', 'روشنک']], 1, 'Scheherazade tells the stories in the collection’s frame narrative.', 'شهرزاد داستان‌های روایت پیوسته این مجموعه را بازگو می‌کند.'),
  makeQuestion('q_general_02', 'general', 'Which planet is often called the Red Planet?', 'کدام سیاره را سیاره سرخ می‌نامند؟', [['Mars', 'مریخ'], ['Venus', 'زهره'], ['Neptune', 'نپتون'], ['Mercury', 'عطارد']], 0, 'Iron-rich dust gives Mars its reddish appearance.', 'غبار سرشار از آهن، ظاهر سرخ مریخ را پدید می‌آورد.'),
  makeQuestion('q_general_03', 'general', 'What is the largest land animal alive today?', 'بزرگ‌ترین جانور خشکی‌زی زنده کدام است؟', [['Giraffe', 'زرافه'], ['Rhinoceros', 'کرگدن'], ['African elephant', 'فیل آفریقایی'], ['Hippopotamus', 'اسب آبی']], 2, 'The African elephant is the largest living land animal.', 'فیل آفریقایی بزرگ‌ترین جانور خشکی‌زی زنده است.'),
  makeQuestion('q_general_04', 'general', 'What is the currency of Japan?', 'واحد پول ژاپن چیست؟', [['Won', 'وون'], ['Yuan', 'یوان'], ['Rupee', 'روپیه'], ['Yen', 'ین']], 3, 'Japan’s currency is the yen.', 'واحد پول ژاپن ین است.'),
  makeQuestion('q_general_05', 'general', 'How many days are in a leap year?', 'سال کبیسه چند روز دارد؟', [['365', '۳۶۵'], ['366', '۳۶۶'], ['364', '۳۶۴'], ['360', '۳۶۰']], 1, 'A leap year has 366 days.', 'سال کبیسه ۳۶۶ روز دارد.')
];

export const QUESTION_BANK: readonly ServerQuestion[] = [
  {
    id: 'q_sci_02',
    categoryId: 'science',
    text: { en: 'What is the chemical symbol for gold?', fa: 'نماد شیمیایی عنصر طلا کدام است؟' },
    options: [
      { id: 'a', label: { en: 'Ag', fa: 'Ag' } },
      { id: 'b', label: { en: 'Au', fa: 'Au' } },
      { id: 'c', label: { en: 'Gd', fa: 'Gd' } },
      { id: 'd', label: { en: 'Go', fa: 'Go' } }
    ],
    correctOptionId: 'b',
    explanation: { en: 'Au is the chemical symbol for gold.', fa: 'نماد شیمیایی طلا Au است.' }
  },
  {
    id: 'q_hist_01',
    categoryId: 'history',
    text: { en: 'Which city was the capital of the Achaemenid Empire?', fa: 'پایتخت شاهنشاهی هخامنشی کدام شهر بود؟' },
    options: [
      { id: 'a', label: { en: 'Persepolis', fa: 'تخت جمشید' } },
      { id: 'b', label: { en: 'Athens', fa: 'آتن' } },
      { id: 'c', label: { en: 'Rome', fa: 'رم' } },
      { id: 'd', label: { en: 'Babylon', fa: 'بابل' } }
    ],
    correctOptionId: 'a',
    explanation: { en: 'Persepolis was a ceremonial capital of the Achaemenid Empire.', fa: 'تخت جمشید یکی از پایتخت‌های آیینی هخامنشیان بود.' }
  },
  {
    id: 'q_sport_01',
    categoryId: 'sports',
    text: { en: 'How many players from one team are on the field in soccer?', fa: 'در فوتبال چند بازیکن از هر تیم در زمین هستند؟' },
    options: [
      { id: 'a', label: { en: '9', fa: '۹' } },
      { id: 'b', label: { en: '10', fa: '۱۰' } },
      { id: 'c', label: { en: '11', fa: '۱۱' } },
      { id: 'd', label: { en: '12', fa: '۱۲' } }
    ],
    correctOptionId: 'c',
    explanation: { en: 'A soccer team has eleven players on the field.', fa: 'هر تیم فوتبال با یازده بازیکن در زمین بازی می‌کند.' }
  },
  {
    id: 'q_cinema_01',
    categoryId: 'cinema',
    text: { en: 'Which role guides the creative work of a film?', fa: 'کدام نقش هدایت هنری یک فیلم را بر عهده دارد؟' },
    options: [
      { id: 'a', label: { en: 'Director', fa: 'کارگردان' } },
      { id: 'b', label: { en: 'Projectionist', fa: 'آپاراتچی' } },
      { id: 'c', label: { en: 'Ticket seller', fa: 'فروشنده بلیت' } },
      { id: 'd', label: { en: 'Usher', fa: 'مهماندار سالن' } }
    ],
    correctOptionId: 'a',
    explanation: { en: 'The director leads the creative interpretation of a film.', fa: 'کارگردان هدایت هنری و اجرایی فیلم را بر عهده دارد.' }
  },
  {
    id: 'q_literature_01',
    categoryId: 'literature',
    text: { en: 'Who wrote the epic poem Shahnameh?', fa: 'سراینده شاهنامه چه کسی است؟' },
    options: [
      { id: 'a', label: { en: 'Saadi', fa: 'سعدی' } },
      { id: 'b', label: { en: 'Ferdowsi', fa: 'فردوسی' } },
      { id: 'c', label: { en: 'Hafez', fa: 'حافظ' } },
      { id: 'd', label: { en: 'Rumi', fa: 'مولانا' } }
    ],
    correctOptionId: 'b',
    explanation: { en: 'Ferdowsi composed the Shahnameh.', fa: 'فردوسی شاهنامه را سرود.' }
  },
  {
    id: 'q_general_01',
    categoryId: 'general',
    text: { en: 'Which ocean is the largest on Earth?', fa: 'بزرگ‌ترین اقیانوس زمین کدام است؟' },
    options: [
      { id: 'a', label: { en: 'Atlantic', fa: 'اطلس' } },
      { id: 'b', label: { en: 'Indian', fa: 'هند' } },
      { id: 'c', label: { en: 'Arctic', fa: 'منجمد شمالی' } },
      { id: 'd', label: { en: 'Pacific', fa: 'آرام' } }
    ],
    correctOptionId: 'd',
    explanation: { en: 'The Pacific Ocean is the largest ocean on Earth.', fa: 'اقیانوس آرام بزرگ‌ترین اقیانوس زمین است.' }
  },
  ...QUESTION_VARIANTS
];

export function questionForCategory(categoryId: string, roundNumber: number, matchSeed = ''): ServerQuestion {
  const questions = QUESTION_BANK.filter((question) => question.categoryId === categoryId);
  if (questions.length === 0) throw new Error(`No questions are configured for category ${categoryId}.`);
  const seed = Array.from(matchSeed).reduce((hash, character) => (hash * 31 + character.charCodeAt(0)) >>> 0, 0);
  return questions[(seed + roundNumber - 1) % questions.length];
}

export function getTehranDayKey(nowMs: number): string {
  return new Date(nowMs + 3.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function answerScore(
  correct: boolean,
  issuedAtMs: number,
  deadlineAtMs: number,
  submittedAtMs: number
): number {
  if (!correct) return 0;
  const ratio = Math.max(0, (deadlineAtMs - submittedAtMs) / (deadlineAtMs - issuedAtMs));
  return Math.round(100 + ratio * 50);
}

export function isSubmissionExpired(deadlineAtMs: number, submittedAtMs: number): boolean {
  return submittedAtMs > deadlineAtMs + NETWORK_GRACE_MS;
}
