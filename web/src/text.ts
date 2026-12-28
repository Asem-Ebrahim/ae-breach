import type { Kind, Reason } from '../../cli/types';

const TEXT = {
  title: ['Take a guard away. Does anyone notice?', 'أزِل حارسًا. هل ينتبه أحد؟'],
  introExample: ['AE Breach takes the guards out of a web app one at a time, runs its tests and then breaks in. This is what it found in a small example shop.', 'يزيل AE Breach حمايات تطبيق الويب واحدة تلو الأخرى، ويشغّل اختباراته، ثم يقتحمه. هذا ما وجده في متجر تجريبي صغير.'],
  introOwn: ['Every room is a route, every door a guard, and every bell a test that watches it.', 'كل غرفة مسار، وكل باب حماية، وكل جرس اختبار يراقبها.'],
  legend: ['Every room is a route, every door a guard. A bell means that a test fails when the door is gone.', 'كل غرفة مسار في التطبيق، وكل باب حماية. الجرس يعني أن اختبارًا سيفشل إذا اختفى الباب.'],
  score: ['{n} of {all} guards have an alarm', '{n} من {all} حماية عليها إنذار'],
  scoreFixed: ['With the new tests, {n} of {all} guards have an alarm', 'مع الاختبارات الجديدة: {n} من {all} حماية عليها إنذار'],
  working: ['{n} of {all} guards checked', 'فُحصت {n} من {all} حماية'],
  starting: ['Running the tests of the project once as they are', 'تشغيل اختبارات المشروع مرة كما هي'],
  play: ['Play the heist', 'العب عملية السطو'],
  install: ['Hang up {n} missing alarms', 'ركّب {n} إنذارات ناقصة'],
  uninstall: ['Take the new alarms down', 'أزِل الإنذارات الجديدة'],
  download: ['Save the test file', 'احفظ ملف الاختبارات'],
  hole: ['Open right now', 'مفتوح الآن'],
  holeText: ['There is no guard here at all. {as} can use what belongs to {victim}.', 'لا توجد حماية هنا أصلًا. يستطيع {as} الوصول إلى ما يخص {victim}.'],
  silent: ['Gone without anyone noticing', 'تختفي دون أن ينتبه أحد'],
  held: ['No alarm, but nothing was taken', 'بلا إنذار، لكن لم يُسرق شيء'],
  rang: ['An alarm rings', 'يرنّ الإنذار'],
  blind: ['Not checked', 'لم يُفحص'],
  blindText: ['AE Breach did not understand these places. Have a look at them yourself.', 'لم يفهم AE Breach هذه المواضع. راجعها بنفسك.'],
  back: ['All guards', 'كل الحمايات'],
  again: ['Play the break-in again', 'أعد مشاهدة الاقتحام'],
  hOpen: ['Nobody would notice', 'لن ينتبه أحد'],
  hHeld: ['No alarm, but a second lock', 'بلا إنذار، لكن هناك قفل ثانٍ'],
  hRang: ['The alarm works', 'الإنذار يعمل'],
  hWait: ['Being checked', 'قيد الفحص'],
  pUnseen: ['No test ever comes to this guard.', 'لا يصل أي اختبار إلى هذه الحماية.'],
  pSilent: ['The guard was taken out and all tests still passed.', 'أزيلت الحماية ونجحت كل الاختبارات مع ذلك.'],
  pRang: ['These tests failed when the guard was gone:', 'فشلت هذه الاختبارات عند إزالة الحماية:'],
  pRangBare: ['The tests failed when the guard was gone.', 'فشلت الاختبارات عند إزالة الحماية.'],
  code: ['The guard', 'الحماية'], protects: ['It protects', 'تحمي'],
  attack: ['The break-in', 'الاقتحام'],
  before: ['With the guard', 'مع الحماية'], after: ['Without the guard', 'بدون الحماية'], today: ['Today', 'اليوم'],
  stranger: ['Somebody who is not signed in', 'شخص لم يسجّل دخوله'],
  times: ['{n} times', '{n} مرة'],
  newTest: ['The missing test', 'الاختبار الناقص'],
  proven: ['It passes on your app and fails without the guard. Both were tried.', 'ينجح على تطبيقك ويفشل بدون الحماية. جُرّبت الحالتان.'],
  unproven: ['This test could not be confirmed, so it is not in the file.', 'لم يتأكد هذا الاختبار، لذلك لم يُضف إلى الملف.'],
  copy: ['Copy', 'نسخ'], copied: ['Copied', 'تم النسخ'],
  heist: ['The heist', 'عملية السطو'],
  rules: ['Take out {n} doors. Behind a door without an alarm there is something to steal. Ring two alarms and it is over.', 'أزِل {n} أبواب. خلف كل باب بلا إنذار شيء تسرقه. إذا رنّ إنذاران انتهت العملية.'],
  hint: ['The bells are hidden, but you have the list of tests. Which guard did nobody think of?', 'الأجراس مخفية، لكن معك قائمة الاختبارات. أي حماية لم يفكر فيها أحد؟'],
  tests: ['What the tests check', 'ما تفحصه الاختبارات'], doors: ['Choose a door', 'اختر بابًا'],
  doorsLeft: ['Doors left', 'الأبواب المتبقية'], haul: ['Stolen', 'المسروقات'], alarms: ['Alarms', 'الإنذارات'],
  gOpen: ['Silence. You are in.', 'صمت تام. دخلت.'], gOpenText: ['{as} got an answer from {path} that they should never see.', 'حصل {as} من {path} على رد ما كان ينبغي أن يراه.'],
  gLimit: ['{as} can try {path} as often as they like.', 'يستطيع {as} تكرار {path} كما يشاء.'],
  gCaught: ['Caught!', 'قُبض عليك!'], gCaughtText: ['This test failed: {test}', 'فشل هذا الاختبار: {test}'],
  gHeld: ['No alarm, but no way in', 'لا إنذار، ولا طريق للداخل'],
  running: ['Going in…', 'جارٍ الدخول…'],
  overCaught: ['The second alarm. It is over.', 'الإنذار الثاني. انتهت العملية.'], overGood: ['You got away', 'نجوت بفعلتك'], overBad: ['You got away with nothing', 'خرجت بيدين فارغتين'],
  overText: ['You stole {n} things. {left} more doors have no alarm.', 'سرقت {n}. وبقي {left} من الأبواب بلا إنذار.'],
  retry: ['Try again', 'حاول مجددًا'], reveal: ['Show the alarms', 'أظهر الإنذارات'], leave: ['Leave the heist', 'اخرج من العملية'],
  own: ['Try it on your own project', 'جرّبه على مشروعك'], source: ['Source code', 'الكود'], by: ['Made by Asem Ebrahim', 'من تطوير عاصم إبراهيم'],
  noGl: ['This browser cannot show the 3D building. All results are in the list.', 'لا يستطيع هذا المتصفح عرض المبنى ثلاثي الأبعاد. كل النتائج موجودة في القائمة.'],
  empty: ['There is no report on this page.', 'لا يوجد تقرير في هذه الصفحة.'], lost: ['The connection to AE Breach is gone. The report is in the folder .breach.', 'انقطع الاتصال بـ AE Breach. التقرير موجود في المجلد ‎.breach.'],
} satisfies Record<string, [string, string]>;
export type Key = keyof typeof TEXT;

const KINDS: Record<Kind, [string, string]> = {
  login: ['Sign-in', 'تسجيل الدخول'], role: ['Permission', 'الصلاحية'], owner: ['Ownership', 'الملكية'], input: ['Input check', 'فحص المدخلات'], limit: ['Limit', 'حد المحاولات'],
};
const REASONS: Record<Reason, [string, string]> = {
  crash: ['The app crashed before it gave anything away. A crash is not a lock, so do not rely on it.', 'انهار التطبيق قبل أن يكشف شيئًا. الانهيار ليس قفلًا، فلا تعتمد عليه.'],
  refused: ['Another guard still said no.', 'رفضت حماية أخرى الطلب.'],
  same: ['The answer contained nothing that belongs to somebody else.', 'لم يتضمن الرد شيئًا يخص غيره.'],
  noRequest: ['No break-in was tried: no example of a normal request was found. Add one to "bodies" in breach.json.', 'لم يُجرّب الاقتحام: لا يوجد مثال لطلب عادي. أضف واحدًا في "bodies" داخل breach.json.'],
  notRefused: ['No break-in was tried: no request was found that this guard refuses.', 'لم يُجرّب الاقتحام: لم يوجد طلب ترفضه هذه الحماية.'],
  noStart: ['No break-in was tried: the app did not start without this guard.', 'لم يُجرّب الاقتحام: لم يعمل التطبيق بدون هذه الحماية.'],
};

export type Lang = 'en' | 'ar';
let lang: Lang = 'en';
try { lang = (localStorage.getItem('breach-lang') as Lang | null) ?? (navigator.language.startsWith('ar') ? 'ar' : 'en'); } catch { /* opened from a file */ }
export const language = () => lang;
export function setLanguage(l: Lang): void { lang = l; try { localStorage.setItem('breach-lang', l); } catch { /* not kept */ } }
const at = () => (lang === 'ar' ? 1 : 0);
export const t = (k: Key, v: Record<string, string | number> = {}): string => (TEXT[k][at()] as string).replace(/\{(\w+)\}/g, (_, n) => (typeof v[n] === 'string' ? `\u2068${v[n]}\u2069` : String(v[n] ?? '')));
export const kind = (k: Kind) => KINDS[k][at()];
export const reason = (r: Reason) => REASONS[r][at()];
