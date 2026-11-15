/**
 * Demo seed: a realistic marketplace with courses, learners, 60 days of sales,
 * progress, certificates, reviews and Q&A. Deterministic (seeded PRNG).
 *
 *   pnpm db:reset   → wipe the database, migrate, and run this seed
 *   pnpm db:seed    → seed an empty database
 *
 * Every account uses the password: Password123
 */
import 'dotenv/config';
import { PrismaClient, type Currency, type Locale, type PaymentProvider } from '@prisma/client';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import { seedChatAndReports } from './seed-chat-reports';

const prisma = new PrismaClient();
const PASSWORD = 'Password123';
const DAY = 86_400_000;
const NOW = Date.now();
const COMMISSION_BPS = 3000;
const USD_MMK = 4500;

// ------------------------------------------------------------- randomness
let seed = 20261115;
function rand() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!;
const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
const daysAgo = (d: number, jitterHours = 12) => new Date(NOW - d * DAY - int(0, jitterHours) * 3_600_000);

// ----------------------------------------------------------------- media
const STREAMS = {
  bunny: { url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', sec: 596 },
  tears: { url: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8', sec: 734 },
  bipbop: { url: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8', sec: 600 },
  angel: { url: 'https://storage.googleapis.com/shaka-demo-assets/angel-one-hls/hls.m3u8', sec: 60 },
  elephants: { url: 'https://playertest.longtailvideo.com/adaptive/elephants_dream_v4/index.m3u8', sec: 654 },
} as const;
const streamList = Object.values(STREAMS);

// ------------------------------------------------------------- catalog data
const categories = [
  { slug: 'programming', nameEn: 'Programming', nameMy: 'ပရိုဂရမ်ရေးသားခြင်း', icon: 'code' },
  { slug: 'data-science', nameEn: 'Data Science & AI', nameMy: 'ဒေတာသိပ္ပံနှင့် AI', icon: 'brain' },
  { slug: 'design', nameEn: 'Design', nameMy: 'ဒီဇိုင်း', icon: 'palette' },
  { slug: 'business', nameEn: 'Business', nameMy: 'စီးပွားရေး', icon: 'briefcase' },
  { slug: 'languages', nameEn: 'Languages', nameMy: 'ဘာသာစကားများ', icon: 'languages' },
  { slug: 'personal-development', nameEn: 'Personal Development', nameMy: 'ကိုယ်ရည်ကိုယ်သွေး ဖွံ့ဖြိုးရေး', icon: 'sprout' },
];

const instructors = [
  { key: 'john', name: 'John Carter', email: 'instructor2@edu.local', headline: 'Senior software engineer · 12 years building web apps', bio: 'John has shipped products at startups and large companies alike. He teaches modern JavaScript, TypeScript and React with a focus on habits that scale to real codebases.' },
  { key: 'aye', name: 'Daw Aye Aye', email: 'instructor1@edu.local', headline: 'English teacher · IELTS examiner (Yangon)', bio: 'Daw Aye Aye has taught English in Yangon for fifteen years and helped thousands of learners pass IELTS. Her lessons are explained in Burmese with plenty of practice.' },
  { key: 'kyaw', name: 'Dr. Kyaw Zin', email: 'kyaw.zin@edu.local', headline: 'Data scientist · PhD Machine Learning', bio: 'Kyaw Zin leads a data team in Singapore and loves turning maths into intuition. His courses go from first principles to working models.' },
  { key: 'emma', name: 'Emma Wilson', email: 'emma.wilson@edu.local', headline: 'Product designer · ex-agency design lead', bio: 'Emma has designed apps used by millions. She teaches practical UI/UX: research, layout, typography and Figma workflows.' },
  { key: 'minhtet', name: 'U Min Htet', email: 'min.htet@edu.local', headline: 'Entrepreneur · founder of three Myanmar SMEs', bio: 'U Min Htet teaches small-business owners how to plan, market and grow — with examples from the Myanmar market.' },
] as const;

type LessonSpec = { t: string; type: 'VIDEO' | 'ARTICLE' | 'QUIZ'; preview?: boolean };
type CourseSpec = {
  slug: string;
  title: string;
  subtitle: string;
  instructor: (typeof instructors)[number]['key'];
  category: string;
  level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'ALL_LEVELS';
  language: Locale;
  usd: number; // dollars; 0 = free
  mmk: number;
  status?: 'PUBLISHED' | 'PENDING_REVIEW' | 'DRAFT' | 'REJECTED';
  popularity: number; // relative weight for generated enrollments
  outcomes: string[];
  sections: { title: string; lessons: LessonSpec[] }[];
  quiz: { prompt: string; options: string[]; correct: number; explanation: string }[];
};

const V = (t: string, preview = false): LessonSpec => ({ t, type: 'VIDEO', preview });
const A = (t: string): LessonSpec => ({ t, type: 'ARTICLE' });
const Q = (t = 'Section quiz'): LessonSpec => ({ t, type: 'QUIZ' });

const courses: CourseSpec[] = [
  {
    slug: 'modern-javascript-complete-guide', title: 'Modern JavaScript: The Complete Guide', subtitle: 'From variables to async/await — build real projects with confidence',
    instructor: 'john', category: 'programming', level: 'BEGINNER', language: 'EN', usd: 19.99, mmk: 45000, popularity: 10,
    outcomes: ['Write clean, modern JavaScript (ES2023)', 'Understand closures, prototypes and the event loop', 'Work with APIs using fetch and async/await', 'Build and deploy three small projects'],
    sections: [
      { title: 'Getting started', lessons: [V('Welcome & course tour', true), A('Setting up VS Code and Node.js'), V('Your first script')] },
      { title: 'Core language', lessons: [V('Values, types and variables'), V('Functions and scope'), V('Arrays and objects in depth'), Q()] },
      { title: 'Asynchronous JavaScript', lessons: [V('The event loop explained'), V('Promises'), V('async / await and fetch'), Q('Async quiz')] },
    ],
    quiz: [
      { prompt: 'Which keyword declares a block-scoped constant?', options: ['var', 'let', 'const', 'static'], correct: 2, explanation: '`const` creates a block-scoped binding that cannot be reassigned.' },
      { prompt: 'What does `typeof null` return?', options: ['"null"', '"object"', '"undefined"', '"number"'], correct: 1, explanation: 'A historical quirk: typeof null is "object".' },
      { prompt: 'Which method creates a new array with transformed items?', options: ['forEach', 'map', 'reduce', 'find'], correct: 1, explanation: '`map` returns a new array of the callback results.' },
    ],
  },
  {
    slug: 'typescript-for-react-developers', title: 'TypeScript for React Developers', subtitle: 'Type-safe components, hooks and APIs without the frustration',
    instructor: 'john', category: 'programming', level: 'INTERMEDIATE', language: 'EN', usd: 24.99, mmk: 55000, popularity: 7,
    outcomes: ['Type props, state and context correctly', 'Use generics in reusable components', 'Validate API data at runtime with Zod', 'Migrate an existing JS project gradually'],
    sections: [
      { title: 'TypeScript essentials', lessons: [V('Why TypeScript?', true), V('Types, interfaces and unions'), A('Configuring tsconfig'), Q()] },
      { title: 'React with types', lessons: [V('Typing components and props'), V('Hooks and generics'), V('Typing API calls with Zod'), Q('Final quiz')] },
    ],
    quiz: [
      { prompt: 'Which type represents "any of these string values"?', options: ['A union of literals', 'An enum only', 'A tuple', 'any'], correct: 0, explanation: "A union like 'a' | 'b' restricts values to those literals." },
      { prompt: 'TypeScript types exist at runtime.', options: ['True', 'False'], correct: 1, explanation: 'Types are erased at compile time — validate runtime data with tools like Zod.' },
    ],
  },
  {
    slug: 'nodejs-rest-apis', title: 'Build REST APIs with Node.js & PostgreSQL', subtitle: 'Design, secure and deploy a production-ready API',
    instructor: 'john', category: 'programming', level: 'ADVANCED', language: 'EN', usd: 29.99, mmk: 65000, popularity: 4,
    outcomes: ['Design resource-oriented REST endpoints', 'Model data with PostgreSQL and an ORM', 'Implement JWT auth with refresh-token rotation', 'Write end-to-end tests and deploy with Docker'],
    sections: [
      { title: 'API design', lessons: [V('What makes an API good', true), A('HTTP status codes cheat sheet'), V('Designing resources')] },
      { title: 'Data & security', lessons: [V('Modelling with PostgreSQL'), V('Authentication done right'), V('Rate limiting and validation'), Q()] },
      { title: 'Shipping', lessons: [V('Testing the API end to end'), V('Docker and deployment'), Q('Final quiz')] },
    ],
    quiz: [
      { prompt: 'Which status code means "created"?', options: ['200', '201', '204', '301'], correct: 1, explanation: '201 Created is returned after creating a resource.' },
      { prompt: 'Where should a refresh token be stored on the server?', options: ['In plain text', 'As a hash', 'In the JWT payload', 'Nowhere'], correct: 1, explanation: 'Store only a hash so a database leak does not leak usable tokens.' },
    ],
  },
  {
    slug: 'python-data-analysis', title: 'Python for Data Analysis', subtitle: 'pandas, NumPy and charts — answer real questions with data',
    instructor: 'kyaw', category: 'data-science', level: 'BEGINNER', language: 'EN', usd: 19.99, mmk: 45000, popularity: 9,
    outcomes: ['Load, clean and reshape data with pandas', 'Summarise data with group-by and pivots', 'Create clear charts with matplotlib', 'Complete an end-to-end analysis project'],
    sections: [
      { title: 'Python refresher', lessons: [V('Course overview', true), V('Python in 20 minutes'), A('Installing Jupyter')] },
      { title: 'pandas fundamentals', lessons: [V('DataFrames and Series'), V('Cleaning messy data'), V('Group-by and aggregation'), Q()] },
      { title: 'Visualising data', lessons: [V('Choosing the right chart'), V('matplotlib essentials'), Q('Final quiz')] },
    ],
    quiz: [
      { prompt: 'Which pandas method removes rows with missing values?', options: ['dropna()', 'fillna()', 'isna()', 'drop()'], correct: 0, explanation: '`dropna()` drops rows (or columns) containing NaN.' },
      { prompt: 'Which chart best shows a trend over time?', options: ['Pie chart', 'Line chart', 'Scatter plot', 'Treemap'], correct: 1, explanation: 'Line charts show change over a continuous axis such as time.' },
    ],
  },
  {
    slug: 'machine-learning-foundations', title: 'Machine Learning Foundations', subtitle: 'Understand the models behind modern AI — with code you can run',
    instructor: 'kyaw', category: 'data-science', level: 'INTERMEDIATE', language: 'EN', usd: 34.99, mmk: 79000, popularity: 6,
    outcomes: ['Explain regression, classification and clustering', 'Train and evaluate models with scikit-learn', 'Avoid overfitting with validation', 'Understand how neural networks learn'],
    sections: [
      { title: 'What is learning?', lessons: [V('From data to predictions', true), A('Maths you actually need'), Q()] },
      { title: 'Classic models', lessons: [V('Linear and logistic regression'), V('Decision trees and forests'), V('Evaluating models'), Q('Model quiz')] },
      { title: 'Neural networks', lessons: [V('Neurons and layers'), V('Training with gradient descent'), Q('Final quiz')] },
    ],
    quiz: [
      { prompt: 'Overfitting means the model…', options: ['performs well on new data', 'memorises training data and generalises poorly', 'is too simple', 'has no parameters'], correct: 1, explanation: 'An overfit model fits noise in the training set.' },
      { prompt: 'Which task predicts a category?', options: ['Regression', 'Classification', 'Clustering', 'Dimensionality reduction'], correct: 1, explanation: 'Classification predicts discrete labels.' },
    ],
  },
  {
    slug: 'ui-ux-design-figma', title: 'UI/UX Design with Figma', subtitle: 'Design beautiful, usable apps from research to prototype',
    instructor: 'emma', category: 'design', level: 'BEGINNER', language: 'EN', usd: 22.99, mmk: 52000, popularity: 8,
    outcomes: ['Run lightweight user research', 'Build layouts with auto-layout and grids', 'Create a reusable component library', 'Prototype and test an app design'],
    sections: [
      { title: 'Design thinking', lessons: [V('What good design feels like', true), A('Research on a budget'), V('From insight to wireframe')] },
      { title: 'Figma skills', lessons: [V('Frames, auto-layout and constraints'), V('Components and variants'), V('Typography and colour'), Q()] },
      { title: 'Prototyping', lessons: [V('Interactive prototypes'), V('Usability testing'), Q('Final quiz')] },
    ],
    quiz: [
      { prompt: 'Auto-layout in Figma is closest to which CSS concept?', options: ['Floats', 'Flexbox', 'Tables', 'Absolute positioning'], correct: 1, explanation: 'Auto-layout stacks and spaces children like flexbox.' },
      { prompt: 'Contrast between text and background matters for accessibility.', options: ['True', 'False'], correct: 0, explanation: 'WCAG requires at least 4.5:1 contrast for normal text.' },
    ],
  },
  {
    slug: 'brand-identity-design', title: 'Brand Identity Design', subtitle: 'Logos, colour systems and brand guidelines that last',
    instructor: 'emma', category: 'design', level: 'INTERMEDIATE', language: 'EN', usd: 17.99, mmk: 40000, popularity: 3,
    outcomes: ['Research a brand and its audience', 'Sketch and refine logo concepts', 'Build a colour and type system', 'Package a professional brand guide'],
    sections: [
      { title: 'Brand strategy', lessons: [V('What a brand really is', true), A('Brand questionnaire template'), Q()] },
      { title: 'Visual identity', lessons: [V('Logo design process'), V('Colour systems'), V('Type pairing'), Q('Final quiz')] },
    ],
    quiz: [{ prompt: 'A brand guide should include…', options: ['Only the logo', 'Logo, colours, type and usage rules', 'Just colours', 'A business plan'], correct: 1, explanation: 'Guides document every element and how to use it.' }],
  },
  {
    slug: 'ielts-speaking-burmese', title: 'IELTS Speaking Band 7+ (မြန်မာလိုရှင်းပြ)', subtitle: 'Speaking test strategies explained in Burmese, with real practice questions',
    instructor: 'aye', category: 'languages', level: 'INTERMEDIATE', language: 'MY', usd: 14.99, mmk: 35000, popularity: 9,
    outcomes: ['IELTS Speaking Part 1–3 ပုံစံကို နားလည်ခြင်း', 'Band 7 အတွက် စကားလုံးနှင့် သဒ္ဒါ အသုံးပြုနည်း', 'ဖြေဆိုပုံ ဗျူဟာများ', 'လက်တွေ့ လေ့ကျင့်ခန်းများ'],
    sections: [
      { title: 'စာမေးပွဲ မိတ်ဆက်', lessons: [V('IELTS Speaking ဆိုတာ', true), A('အမှတ်ပေးစနစ်'), Q('မိတ်ဆက် စာမေးပွဲ')] },
      { title: 'Part 1 နှင့် Part 2', lessons: [V('Part 1 မေးခွန်းများ'), V('Cue card ဖြေဆိုနည်း'), V('အချိန်စီမံခြင်း')] },
      { title: 'Part 3', lessons: [V('ဆွေးနွေးမေးခွန်းများ'), V('အမြင်ဖော်ပြနည်း'), Q('နောက်ဆုံး စာမေးပွဲ')] },
    ],
    quiz: [
      { prompt: 'IELTS Speaking တွင် အပိုင်း ဘယ်နှစ်ပိုင်း ရှိသနည်း။', options: ['၂ ပိုင်း', '၃ ပိုင်း', '၄ ပိုင်း'], correct: 1, explanation: 'Part 1, 2, 3 ဟူ၍ ၃ ပိုင်း ရှိပါသည်။' },
      { prompt: 'Part 2 တွင် ပြင်ဆင်ချိန် ၁ မိနစ် ရသည်။', options: ['မှန်', 'မှား'], correct: 0, explanation: 'Cue card ဖတ်ပြီး ၁ မိနစ် ပြင်ဆင်ခွင့် ရပါသည်။' },
    ],
  },
  {
    slug: 'everyday-english-conversation', title: 'Everyday English Conversation', subtitle: 'Free course — speak naturally in daily situations (Burmese explanations)',
    instructor: 'aye', category: 'languages', level: 'BEGINNER', language: 'MY', usd: 0, mmk: 0, popularity: 12,
    outcomes: ['နေ့စဉ် နှုတ်ဆက်စကားများ', 'ဈေးဝယ်ခြင်းနှင့် ခရီးသွားခြင်း', 'ယုံကြည်မှုရှိရှိ ပြောဆိုနိုင်ခြင်း'],
    sections: [
      { title: 'နှုတ်ဆက်ခြင်း', lessons: [V('မိတ်ဆက်', true), V('နေ့စဉ်နှုတ်ဆက်စကားများ'), A('အသုံးများသော စကားစုများ')] },
      { title: 'နေ့စဉ်ဘဝ', lessons: [V('ဈေးဝယ်ခြင်း'), V('လမ်းမေးခြင်း'), Q('စာမေးပွဲ')] },
    ],
    quiz: [
      { prompt: '"Good morning" ၏ အဓိပ္ပာယ်မှာ?', options: ['မင်္ဂလာနံနက်ခင်းပါ', 'ညနေခင်းမင်္ဂလာပါ', 'ကောင်းသောညပါ'], correct: 0, explanation: 'Good morning = မင်္ဂလာနံနက်ခင်းပါ' },
      { prompt: '"How much is this?" ကို ဘယ်အခါ သုံးသနည်း။', options: ['ဈေးမေးသောအခါ', 'လမ်းမေးသောအခါ', 'နှုတ်ဆက်သောအခါ'], correct: 0, explanation: 'ပစ္စည်းဈေးနှုန်း မေးရာတွင် သုံးပါသည်။' },
    ],
  },
  {
    slug: 'small-business-myanmar', title: 'Starting a Small Business in Myanmar', subtitle: 'လုပ်ငန်းစီမံကိန်းမှ စျေးကွက်ရှာဖွေရေးအထိ — practical, local, step by step',
    instructor: 'minhtet', category: 'business', level: 'BEGINNER', language: 'MY', usd: 12.99, mmk: 30000, popularity: 6,
    outcomes: ['လုပ်ငန်းစီမံကိန်း ရေးဆွဲနည်း', 'ငွေကြေးစီမံခန့်ခွဲမှု အခြေခံ', 'Facebook ဖြင့် စျေးကွက်ရှာဖွေခြင်း', 'KBZPay / Wave Pay ဖြင့် ငွေလက်ခံခြင်း'],
    sections: [
      { title: 'စီမံကိန်း', lessons: [V('စိတ်ကူးမှ လုပ်ငန်းသို့', true), A('စီမံကိန်း template'), V('ကုန်ကျစရိတ် တွက်ချက်ခြင်း')] },
      { title: 'စျေးကွက်ရှာဖွေရေး', lessons: [V('Facebook page တည်ဆောက်ခြင်း'), V('ဖောက်သည်ဝန်ဆောင်မှု'), Q('နောက်ဆုံး စာမေးပွဲ')] },
    ],
    quiz: [{ prompt: 'အမြတ် = ?', options: ['ဝင်ငွေ − ကုန်ကျစရိတ်', 'ဝင်ငွေ + ကုန်ကျစရိတ်', 'ကုန်ကျစရိတ်သာ'], correct: 0, explanation: 'အမြတ်သည် ဝင်ငွေမှ ကုန်ကျစရိတ်ကို နုတ်ထားခြင်း ဖြစ်ပါသည်။' }],
  },
  {
    slug: 'digital-marketing-essentials', title: 'Digital Marketing Essentials', subtitle: 'SEO, social media and analytics for small teams',
    instructor: 'minhtet', category: 'business', level: 'ALL_LEVELS', language: 'EN', usd: 15.99, mmk: 36000, popularity: 5,
    outcomes: ['Plan a simple marketing funnel', 'Grow organic reach on social media', 'Basics of SEO that actually work', 'Measure results with analytics'],
    sections: [
      { title: 'Foundations', lessons: [V('Marketing in a digital world', true), A('Funnel worksheet'), Q()] },
      { title: 'Channels', lessons: [V('Social media that converts'), V('SEO fundamentals'), V('Email marketing'), Q('Final quiz')] },
    ],
    quiz: [{ prompt: 'SEO primarily improves…', options: ['Paid ads', 'Organic search visibility', 'Email open rates', 'Printing costs'], correct: 1, explanation: 'Search engine optimisation improves unpaid search rankings.' }],
  },
  {
    slug: 'productivity-time-management', title: 'Productivity & Time Management', subtitle: 'Free mini-course: systems that help you finish what matters',
    instructor: 'emma', category: 'personal-development', level: 'ALL_LEVELS', language: 'EN', usd: 0, mmk: 0, popularity: 10,
    outcomes: ['Plan your week in 20 minutes', 'Beat procrastination with small steps', 'Protect deep-focus time'],
    sections: [{ title: 'Systems that work', lessons: [V('Why plans fail', true), V('Weekly planning'), A('Templates'), Q('Quick quiz')] }],
    quiz: [{ prompt: 'Time-blocking means…', options: ['Scheduling focused work in your calendar', 'Working without breaks', 'Avoiding meetings entirely'], correct: 0, explanation: 'You reserve calendar blocks for specific work.' }],
  },
  // ---- not yet public: moderation demo ----
  {
    slug: 'react-native-mobile-apps', title: 'React Native: Build Mobile Apps', subtitle: 'Ship iOS and Android apps with one codebase',
    instructor: 'john', category: 'programming', level: 'INTERMEDIATE', language: 'EN', usd: 27.99, mmk: 63000, popularity: 0, status: 'PENDING_REVIEW',
    outcomes: ['Build cross-platform UIs', 'Navigate with Expo Router', 'Store data securely on device'],
    sections: [
      { title: 'Getting started', lessons: [V('Welcome', true), V('Expo in 10 minutes'), A('Device setup')] },
      { title: 'Building screens', lessons: [V('Layouts with flexbox'), V('Navigation'), Q('Final quiz')] },
    ],
    quiz: [{ prompt: 'React Native renders…', options: ['WebViews', 'Native platform views', 'Canvas only'], correct: 1, explanation: 'Components map to real native views.' }],
  },
  {
    slug: 'deep-learning-pytorch', title: 'Deep Learning with PyTorch', subtitle: 'CNNs, RNNs and transformers from scratch',
    instructor: 'kyaw', category: 'data-science', level: 'ADVANCED', language: 'EN', usd: 39.99, mmk: 90000, popularity: 0, status: 'DRAFT',
    outcomes: ['Train CNNs for images', 'Understand attention'],
    sections: [{ title: 'Tensors', lessons: [V('Tensors and autograd'), A('GPU setup notes')] }],
    quiz: [{ prompt: 'Autograd computes…', options: ['Gradients', 'Datasets', 'Images'], correct: 0, explanation: 'Automatic differentiation.' }],
  },
];

const ARTICLE = (title: string) => `## ${title}

This lesson is a written guide you can come back to at any time.

### Key points

- Read through once, then try each step yourself.
- Keep notes on anything you want to revisit.
- Ask a question in the **Q&A** tab if something is unclear — your instructor answers there.

### Checklist

1. Follow the setup steps in order.
2. Verify each step before moving on.
3. Mark this lesson complete when you are done.

> Tip: short, regular study sessions beat long, rare ones.`;

const DESCRIPTION = (c: CourseSpec) => `${c.subtitle}.

This course is structured as short, focused lessons with practical examples, downloadable notes and a quiz at the end of each section so you can check your understanding. Learn at your own pace on the web or the mobile app — your progress syncs across devices.

**Who this course is for:** anyone who wants a clear, practical path through ${c.title.replace(/\(.*\)/, '').trim()}, whether you are starting out or filling gaps in what you already know.

When you finish every lesson and pass the quizzes you receive a certificate with a unique ID and QR code that anyone can verify online.`;

// ----------------------------------------------------------------- people
const firstNames = ['Aung', 'Thiri', 'Zaw', 'Hnin', 'Kaung', 'Su', 'Ye', 'Nandar', 'Htet', 'Ei', 'Phyo', 'May', 'Sai', 'Khin', 'Naing', 'Wai', 'Lucas', 'Sofia', 'Arjun', 'Mei', 'Daniel', 'Anna', 'Kenji', 'Priya'];
const lastNames = ['Ko Ko', 'Thant', 'Min', 'Wai', 'Myat', 'Lin', 'Htun', 'Oo', 'Aung', 'Kyaw', 'Moe', 'Zin', 'Tan', 'Silva', 'Patel', 'Chen', 'Kim', 'Novak'];
const reviewTexts = [
  'Clear explanations and great pacing. The quizzes really helped me remember.',
  'Exactly what I needed — practical and to the point.',
  'Good course overall, some videos could be a bit shorter.',
  'The instructor answers questions quickly. Highly recommended!',
  'I finally understand this topic. Thank you!',
  'Solid content, I would love a follow-up advanced course.',
  'ရှင်းလင်းပြီး နားလည်ရလွယ်ပါတယ်။ ကျေးဇူးတင်ပါတယ်။',
  'မြန်မာလို ရှင်းပြထားလို့ အရမ်းအဆင်ပြေပါတယ်။',
  'Well organised and easy to follow on my phone.',
  null,
];
const questions = [
  { title: 'Is there a downloadable version of the notes?', body: 'I study offline on the bus — can I get these notes as a PDF?', answer: 'Yes! Open the article lesson in this section, it has everything in written form.' },
  { title: 'Error when running the example', body: 'I followed the steps but get an error on the last command. What did I miss?', answer: 'Double-check the version you installed — the course uses the latest LTS. Re-run the setup step and it should work.' },
  { title: 'How long should this take?', body: 'How much time per week do you recommend for this course?', answer: 'About 3–4 hours per week lets you finish comfortably in a month.' },
];

async function main() {
  if (await prisma.user.findUnique({ where: { email: 'admin@edu.local' } })) {
    console.log('Database already seeded. Run `pnpm db:reset` to start over.');
    return;
  }
  const passwordHash = await argon2.hash(PASSWORD, { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 });

  // ----------------------------------------------------------- settings
  await prisma.platformSetting.createMany({
    data: [
      { key: 'default_commission_bps', value: COMMISSION_BPS },
      { key: 'refund_window_days', value: 14 },
    ],
  });
  await prisma.exchangeRate.create({ data: { base: 'USD', quote: 'MMK', rate: USD_MMK, source: 'seed' } });
  for (const platform of ['IOS', 'ANDROID'] as const) {
    await prisma.appVersionPolicy.create({
      data: { platform, minVersion: '1.0.0', latestVersion: '1.0.0', storeUrl: platform === 'IOS' ? 'https://apps.apple.com/app/id0000000000' : 'https://play.google.com/store/apps/details?id=com.edu.app' },
    });
  }
  const cats = new Map<string, string>();
  for (const [i, c] of categories.entries()) cats.set(c.slug, (await prisma.category.create({ data: { ...c, position: i } })).id);

  // ------------------------------------------------------------- users
  const mkUser = (data: { name: string; email?: string; phone?: string; role?: 'LEARNER' | 'INSTRUCTOR' | 'ADMIN'; locale?: Locale; createdAt?: Date }) =>
    prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        emailVerifiedAt: data.email ? new Date() : null,
        phone: data.phone,
        phoneVerifiedAt: data.phone ? new Date() : null,
        role: data.role ?? 'LEARNER',
        locale: data.locale ?? 'EN',
        passwordHash,
        createdAt: data.createdAt ?? daysAgo(120),
      },
    });

  const admin = await mkUser({ name: 'Admin', email: 'admin@edu.local', role: 'ADMIN', createdAt: daysAgo(200) });
  const instructorIds: Record<string, string> = {};
  for (const ins of instructors) {
    const u = await mkUser({ name: ins.name, email: ins.email, role: 'INSTRUCTOR', createdAt: daysAgo(180), locale: ins.key === 'aye' || ins.key === 'minhtet' ? 'MY' : 'EN' });
    await prisma.instructorProfile.create({ data: { userId: u.id, status: 'APPROVED', reviewedAt: daysAgo(170), headline: ins.headline, bio: ins.bio } });
    instructorIds[ins.key] = u.id;
  }

  const demoLearner = await mkUser({ name: 'Ko Min Thu', email: 'learner1@edu.local', createdAt: daysAgo(75) });
  const phoneLearner = await mkUser({ name: 'Ma Su Su', phone: '+959781234567', locale: 'MY', createdAt: daysAgo(40) });
  const transferLearner = await mkUser({ name: 'Sarah Lee', email: 'learner3@edu.local', createdAt: daysAgo(20) });
  const applicant = await mkUser({ name: 'Daw Hla Hla', email: 'applicant@edu.local', createdAt: daysAgo(5), locale: 'MY' });
  await prisma.instructorProfile.create({
    data: { userId: applicant.id, status: 'PENDING', headline: 'Mathematics teacher (Mandalay)', bio: 'I have taught high-school mathematics for ten years and want to publish exam-preparation courses in Burmese.' },
  });

  const crowd = [];
  for (let i = 0; i < 40; i++) {
    const name = `${pick(firstNames)} ${pick(lastNames)}`;
    const usesPhone = rand() < 0.35;
    crowd.push(
      await mkUser({
        name,
        email: usesPhone ? undefined : `${name.toLowerCase().replace(/[^a-z]+/g, '.')}.${i}@example.com`,
        phone: usesPhone ? `+9597${String(80000000 + i * 7919).slice(0, 8)}` : undefined,
        locale: usesPhone ? 'MY' : 'EN',
        createdAt: daysAgo(int(1, 90)),
      }),
    );
  }

  // ----------------------------------------------------------- courses
  type Built = { id: string; spec: CourseSpec; lessons: { id: string; type: string }[]; quizzes: { id: string; lessonId: string; questions: { id: string; options: { id: string; isCorrect: boolean }[] }[] }[] };
  const built: Built[] = [];
  for (const spec of courses) {
    const instructorId = instructorIds[spec.instructor]!;
    const status = spec.status ?? 'PUBLISHED';
    const course = await prisma.course.create({
      data: {
        slug: spec.slug,
        title: spec.title,
        subtitle: spec.subtitle,
        description: DESCRIPTION(spec),
        outcomes: spec.outcomes,
        requirements: spec.level === 'ADVANCED' ? ['Comfortable with the basics of the topic', 'A computer with internet access'] : ['No prior experience needed', 'A computer or phone with internet access'],
        level: spec.level,
        language: spec.language,
        instructorId,
        categoryId: cats.get(spec.category)!,
        isFree: spec.usd === 0,
        priceUsd: Math.round(spec.usd * 100),
        priceMmk: spec.mmk,
        status,
        submittedAt: status === 'PENDING_REVIEW' ? daysAgo(1) : status === 'PUBLISHED' ? daysAgo(int(60, 150)) : null,
        publishedAt: status === 'PUBLISHED' ? daysAgo(int(60, 150)) : null,
        moderatedById: status === 'PUBLISHED' ? admin.id : null,
        createdAt: daysAgo(160),
      },
    });
    const b: Built = { id: course.id, spec, lessons: [], quizzes: [] };
    let total = 0;
    for (const [si, s] of spec.sections.entries()) {
      const section = await prisma.section.create({ data: { courseId: course.id, title: s.title, position: si } });
      for (const [li, l] of s.lessons.entries()) {
        let videoId: string | undefined;
        let durationSec = 0;
        if (l.type === 'VIDEO') {
          const stream = streamList[(si * 3 + li + built.length) % streamList.length]!;
          durationSec = stream.sec;
          const v = await prisma.videoAsset.create({
            data: {
              uploaderId: instructorId,
              sourceKey: stream.url,
              hlsMasterKey: stream.url,
              status: 'READY',
              durationSec,
              subtitles: {
                create: [
                  { language: 'en', label: 'English', fileKey: '/demo/subtitles/en.vtt' },
                  { language: 'my', label: 'မြန်မာ', fileKey: '/demo/subtitles/my.vtt' },
                ],
              },
            },
          });
          videoId = v.id;
        } else if (l.type === 'ARTICLE') durationSec = 300;
        else durationSec = 180;
        total += durationSec;
        const lesson = await prisma.lesson.create({
          data: { sectionId: section.id, title: l.t, type: l.type, position: li, isPreview: !!l.preview, durationSec, videoId, articleBody: l.type === 'ARTICLE' ? ARTICLE(l.t) : null },
        });
        b.lessons.push({ id: lesson.id, type: l.type });
        if (l.type === 'QUIZ') {
          const quiz = await prisma.quiz.create({
            data: {
              lessonId: lesson.id,
              passingScore: 70,
              questions: {
                create: spec.quiz.map((q, qi) => ({
                  type: q.options.length === 2 ? 'TRUE_FALSE' : 'SINGLE_CHOICE',
                  prompt: q.prompt,
                  explanation: q.explanation,
                  position: qi,
                  options: { create: q.options.map((text, oi) => ({ text, isCorrect: oi === q.correct, position: oi })) },
                })),
              },
            },
            include: { questions: { include: { options: true } } },
          });
          b.quizzes.push({ id: quiz.id, lessonId: lesson.id, questions: quiz.questions });
        }
      }
    }
    await prisma.course.update({ where: { id: course.id }, data: { lessonCount: b.lessons.length, totalDurationSec: total } });
    built.push(b);
  }

  // ------------------------------------------------- enrollments & sales
  const published = built.filter((b) => (b.spec.status ?? 'PUBLISHED') === 'PUBLISHED');
  const weights = published.map((b) => b.spec.popularity);
  const weightedPick = () => {
    let r = rand() * weights.reduce((a, b) => a + b, 0);
    for (const [i, w] of weights.entries()) if ((r -= w) <= 0) return published[i]!;
    return published[0]!;
  };

  async function enroll(userId: string, course: Built, at: Date, opts: { provider?: PaymentProvider; currency?: Currency; progress?: number } = {}) {
    const exists = await prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId: course.id } } });
    if (exists) return null;
    let orderItemId: string | undefined;
    if (course.spec.usd > 0) {
      const currency: Currency = opts.currency ?? (rand() < 0.6 ? 'MMK' : 'USD');
      const provider: PaymentProvider = opts.provider ?? (currency === 'MMK' ? pick(['KBZPAY', 'KBZPAY', 'BANK_TRANSFER'] as const) : 'STRIPE');
      const price = currency === 'USD' ? Math.round(course.spec.usd * 100) : course.spec.mmk;
      const platformFee = Math.floor((price * COMMISSION_BPS) / 10_000);
      const order = await prisma.order.create({
        data: {
          userId,
          status: 'PAID',
          currency,
          subtotal: price,
          total: price,
          fxRateUsdMmk: USD_MMK,
          paidAt: at,
          createdAt: at,
          invoiceNumber: `INV-${at.getFullYear()}-${randomBytes(4).toString('hex').toUpperCase()}`,
          items: { create: { courseId: course.id, listPrice: price, finalPrice: price, commissionRateBps: COMMISSION_BPS, platformFee, instructorShare: price - platformFee } },
          payments: { create: { provider, providerRef: provider === 'BANK_TRANSFER' ? null : `sim_${provider.toLowerCase()}_${randomBytes(9).toString('hex')}`, status: 'SUCCEEDED', amount: price, currency, idempotencyKey: randomBytes(16).toString('hex'), createdAt: at } },
        },
        include: { items: true },
      });
      const item = order.items[0]!;
      orderItemId = item.id;
      const availableAt = new Date(at.getTime() + 14 * DAY);
      await prisma.instructorEarning.create({
        data: {
          instructorId: instructorIds[course.spec.instructor]!,
          orderItemId: item.id,
          amount: item.instructorShare,
          currency,
          status: availableAt.getTime() < NOW ? 'AVAILABLE' : 'PENDING',
          availableAt,
          createdAt: at,
        },
      });
    }
    const progress = opts.progress ?? (rand() < 0.25 ? 100 : int(0, 90));
    const doneCount = Math.floor((progress / 100) * course.lessons.length);
    const completed = doneCount === course.lessons.length;
    const enrollment = await prisma.enrollment.create({
      data: {
        userId,
        courseId: course.id,
        source: course.spec.usd > 0 ? 'PURCHASE' : 'FREE',
        orderItemId,
        enrolledAt: at,
        progressPercent: completed ? 100 : Math.floor((doneCount / course.lessons.length) * 100),
        lastLessonId: course.lessons[Math.min(doneCount, course.lessons.length - 1)]!.id,
        completedAt: completed ? new Date(Math.min(NOW, at.getTime() + int(3, 20) * DAY)) : null,
      },
    });
    for (const l of course.lessons.slice(0, doneCount)) {
      await prisma.lessonProgress.create({ data: { userId, lessonId: l.id, completedAt: new Date(Math.min(NOW, at.getTime() + DAY)), positionSec: 0, maxPositionSec: 0 } });
    }
    for (const q of course.quizzes.filter((q) => course.lessons.slice(0, doneCount).some((l) => l.id === q.lessonId))) {
      await prisma.quizAttempt.create({
        data: {
          quizId: q.id,
          userId,
          attemptNo: 1,
          score: 100,
          passed: true,
          submittedAt: new Date(Math.min(NOW, at.getTime() + DAY)),
          answers: { create: q.questions.map((qq) => ({ questionId: qq.id, selectedOptionIds: qq.options.filter((o) => o.isCorrect).map((o) => o.id), isCorrect: true, pointsAwarded: 1 })) },
        },
      });
    }
    if (completed) {
      const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      const code = randomBytes(5).toString('hex').toUpperCase();
      await prisma.certificate.create({
        data: { serial: `EDU-${code.slice(0, 5)}-${code.slice(5)}`, userId, courseId: course.id, learnerName: u.name, courseTitle: course.spec.title, instructorName: instructors.find((i) => i.key === course.spec.instructor)!.name, issuedAt: enrollment.completedAt! },
      });
    }
    await prisma.course.update({ where: { id: course.id }, data: { enrollmentCount: { increment: 1 } } });
    return enrollment;
  }

  // Sales spread over the last 60 days, trending upward.
  for (const u of crowd) {
    const n = int(1, 4);
    for (let i = 0; i < n; i++) {
      const ago = Math.floor(Math.pow(rand(), 1.6) * 60);
      await enroll(u.id, weightedPick(), daysAgo(ago));
    }
  }

  // Demo learner: a mix of states to show off the player.
  const bySlug = (s: string) => built.find((b) => b.spec.slug === s)!;
  await enroll(demoLearner.id, bySlug('modern-javascript-complete-guide'), daysAgo(30), { progress: 40, currency: 'USD', provider: 'STRIPE' });
  await enroll(demoLearner.id, bySlug('productivity-time-management'), daysAgo(25), { progress: 100 });
  await enroll(demoLearner.id, bySlug('ui-ux-design-figma'), daysAgo(6), { progress: 15, currency: 'MMK', provider: 'KBZPAY' });
  await prisma.cartItem.create({ data: { userId: demoLearner.id, courseId: bySlug('python-data-analysis').id } });
  await enroll(phoneLearner.id, bySlug('ielts-speaking-burmese'), daysAgo(12), { progress: 60, currency: 'MMK', provider: 'KBZPAY' });
  await enroll(phoneLearner.id, bySlug('everyday-english-conversation'), daysAgo(15), { progress: 100 });

  // Pending bank transfer waiting for an admin.
  const ml = bySlug('machine-learning-foundations');
  const fee = Math.floor((ml.spec.mmk * COMMISSION_BPS) / 10_000);
  await prisma.order.create({
    data: {
      userId: transferLearner.id,
      status: 'AWAITING_APPROVAL',
      currency: 'MMK',
      subtotal: ml.spec.mmk,
      total: ml.spec.mmk,
      fxRateUsdMmk: USD_MMK,
      createdAt: daysAgo(0, 3),
      items: { create: { courseId: ml.id, listPrice: ml.spec.mmk, finalPrice: ml.spec.mmk, commissionRateBps: COMMISSION_BPS, platformFee: fee, instructorShare: ml.spec.mmk - fee } },
      payments: {
        create: {
          provider: 'BANK_TRANSFER',
          status: 'PENDING',
          amount: ml.spec.mmk,
          currency: 'MMK',
          idempotencyKey: randomBytes(16).toString('hex'),
          manualProof: { create: { imageKey: '/demo/receipt.svg', transferRef: 'KBZ-20261114-88231', bankName: 'KBZ Bank' } },
        },
      },
    },
  });

  // --------------------------------------------------- reviews & Q&A
  for (const b of published) {
    const enrolled = await prisma.enrollment.findMany({ where: { courseId: b.id }, select: { userId: true, enrolledAt: true } });
    const reviewers = enrolled.filter(() => rand() < 0.55);
    for (const r of reviewers) {
      const rating = rand() < 0.65 ? 5 : rand() < 0.75 ? 4 : int(2, 3);
      await prisma.review.create({ data: { userId: r.userId, courseId: b.id, rating, body: pick(reviewTexts), createdAt: new Date(Math.min(NOW, r.enrolledAt.getTime() + int(1, 10) * DAY)) } });
    }
    const agg = await prisma.review.aggregate({ where: { courseId: b.id }, _avg: { rating: true }, _count: true });
    await prisma.course.update({ where: { id: b.id }, data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count } });

    const firstVideo = b.lessons.find((l) => l.type === 'VIDEO');
    if (firstVideo && enrolled.length > 1) {
      for (const q of questions.slice(0, int(1, 3))) {
        const asker = pick(enrolled);
        const question = await prisma.lessonQuestion.create({
          data: { lessonId: firstVideo.id, userId: asker.userId, title: q.title, body: q.body, isResolved: true, createdAt: daysAgo(int(2, 20)) },
        });
        await prisma.lessonAnswer.create({ data: { questionId: question.id, userId: instructorIds[b.spec.instructor]!, body: q.answer, isInstructor: true, createdAt: daysAgo(1) } });
      }
    }
  }

  await prisma.notification.createMany({
    data: [
      { userId: demoLearner.id, type: 'CERTIFICATE_ISSUED', title: 'Certificate earned 🎉', body: 'You completed Productivity & Time Management.', createdAt: daysAgo(10) },
      { userId: demoLearner.id, type: 'QA_REPLY', title: 'Your instructor replied', body: 'Re: How long should this take?', createdAt: daysAgo(1), readAt: null },
      { userId: instructorIds.john!, type: 'SYSTEM', title: 'Welcome to the instructor studio', body: 'Your React Native course is waiting for review.', createdAt: daysAgo(1) },
    ],
  });

  await seedChatAndReports(prisma);

  const counts = await Promise.all([prisma.user.count(), prisma.course.count(), prisma.enrollment.count(), prisma.order.count({ where: { status: 'PAID' } }), prisma.review.count()]);
  console.log(`Seeded users=${counts[0]} courses=${counts[1]} enrollments=${counts[2]} paidOrders=${counts[3]} reviews=${counts[4]}`);
  console.log(`Logins (password ${PASSWORD}): admin@edu.local · instructor2@edu.local · learner1@edu.local · learner3@edu.local · phone 09781234567`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
