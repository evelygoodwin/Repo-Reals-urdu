import { RepoVideoProject } from './video-types';

export const FPS = 30;
export const PADDING_FRAMES = 10;
export const BUFFER_FRAMES = 3;
export const INTRO_LEAD_FRAMES = 5;
export const TRANSITION_IN_FRAMES = 10;
export const TRANSITION_OUT_FRAMES = 8;
export const OUTRO_HOLD_FRAMES = 40;
export const SCENE_SOUND_LEAD_FRAMES = 3;

export const SENDCMS_PROJECT: RepoVideoProject = {
  meta: {
    fullName: 'DashingMZA/sendcms',
    owner: 'DashingMZA',
    repo: 'sendcms',
    topicName: 'SendcmsRepo',
    description:
      'SendCMS — contact-form backend for any website. Register domains, build forms, embed one script tag; submissions land in an inbox with spam filtering, email notifications, AI features, MCP, and a full admin control plane.',
    stars: 6,
    forks: 0,
    language: 'TypeScript',
    license: 'MIT',
    pushedAt: '2026-11-28T14:39:27Z',
    archived: false,
    homepage: 'https://sendcms.bond',
    fetchedDate: 'December 3, 2026',
    ownerImageUrl: '/repos/SendcmsRepo/owner.png',
    cardImageUrl: '/repos/SendcmsRepo/card.png',
  },
  warnings: [],
  hookQuestion: 'Still rebuilding contact form backends for every static site?',
  painBefore: {
    title: 'Before SendCMS',
    points: [
      'Custom API routes per site',
      'Manual CORS & spam checks',
      'Exposed keys or mail servers',
    ],
  },
  painAfter: {
    title: 'With SendCMS',
    points: [
      'One 7 KB script tag embed',
      'Origin allowlist & Turnstile',
      'Centralized dashboard inbox',
    ],
  },
  techStack: [
    { layer: 'Framework', tech: 'Next.js 16 App Router' },
    { layer: 'Database / ORM', tech: 'PostgreSQL + Prisma 7' },
    { layer: 'Auth', tech: 'Better Auth 1.7 (OAuth + Email)' },
    { layer: 'Email & SDK', tech: 'Resend / SMTP + 7 KB esbuild' },
  ],
  setupCommands: [
    'pnpm install',
    'cp .env.example .env',
    'pnpm db:generate',
    'pnpm db:migrate',
    'pnpm dev',
  ],
  embedSnippet: [
    '<script src="https://your-domain.com/forms/v1.js"',
    '  data-user-id="YOUR_USER_ID"',
    '  data-form-id="YOUR_FORM_ID"></script>',
    '<form data-cms-form>...</form>',
  ],
  features: [
    {
      title: 'Domain Verification & Allowlist',
      detail: 'Verify ownership via DNS TXT, meta tag, or file with strict Origin allowlisting.',
      tag: 'Security',
    },
    {
      title: '7 KB SDK + Anti-Spam Guard',
      detail: 'Vanilla-TS SDK with no-JS fallback, honeypot, Turnstile, rate limits, and idempotency.',
      tag: 'SDK',
    },
    {
      title: 'Unified Inbox & Email Retries',
      detail: 'Search, filter, and bulk-manage leads with Resend or SMTP outbox retries.',
      tag: 'Inbox',
    },
  ],
  facts: [
    {
      fact: 'Repository',
      detail: 'DashingMZA/sendcms (MIT License, active, pushed Nov 28, 2026)',
      source: 'meta.json',
    },
    {
      fact: 'Stars & Language',
      detail: '6 GitHub stars (fetched Dec 3, 2026) · Primary language: TypeScript',
      source: 'meta.json',
    },
    {
      fact: 'Core Purpose',
      detail: 'Centralized contact-form backend for Astro, Hugo, Next.js, WordPress, or plain HTML without server code or API keys on your site',
      source: 'README.md (lines 1–7)',
    },
    {
      fact: 'Technical Stack',
      detail: 'Next.js 16 App Router, PostgreSQL, Prisma 7, Better Auth 1.7, Resend/SMTP, shadcn/ui + Tailwind v4, Zod, esbuild (7 KB SDK), Vitest',
      source: 'README.md (Tech stack table)',
    },
    {
      fact: 'Quick Start Setup',
      detail: 'pnpm install -> cp .env.example .env -> pnpm db:generate -> pnpm db:migrate -> pnpm dev',
      source: 'README.md (Quick start)',
    },
    {
      fact: 'HTML Embed',
      detail: '<script src=".../forms/v1.js" data-user-id="..." data-form-id="..."></script> + <form data-cms-form>',
      source: 'README.md (Embed on your site)',
    },
    {
      fact: 'Feature 1',
      detail: 'Domain ownership verification (DNS TXT / meta tag / file) + Origin allowlist',
      source: 'README.md (Features)',
    },
    {
      fact: 'Feature 2',
      detail: '7 KB vanilla-TS SDK + no-JS fallback, honeypot, Turnstile, rate limits, idempotency',
      source: 'README.md (Features)',
    },
    {
      fact: 'Feature 3',
      detail: 'Inbox with search, filters, bulk actions + email notifications with outbox retries (Resend / SMTP)',
      source: 'README.md (Features)',
    },
  ],
  ctaSubtext: 'https://sendcms.bond',
  scenes: [
    {
      id: '01_hook',
      index: 0,
      label: 'The Problem',
      title: 'Contact forms without backend boilerplate',
      narration:
        'کیا آپ بھی ہر اسٹیٹک ویب سائٹ کے لیے کانٹیکٹ فارم بیک اینڈ، سپیم فلٹرز اور ای میل ری ٹرائز بار بار بنا کر تھک چکے ہیں؟ تو ملیے SendCMS سے، ایک سینٹرلائزڈ کانٹیکٹ فارم بیک اینڈ جہاں صرف ایک اسکرپٹ ٹیگ آپ کی سائٹ کو مکمل ان باکس سے جوڑ دیتا ہے۔',
      caption:
        'ہر سائٹ کے لیے فارم بیک اینڈ | اور سپیم فلٹرز بنا کر تھک گئے؟ | ملیے SendCMS سے: | صرف 1 اسکرپٹ ٹیگ آپ کی سائٹ کو | مکمل ڈیش بورڈ ان باکس سے جوڑ دے۔',
      reveals: [],
      defaultDurationSec: 9.2,
    },
    {
      id: '02_pain',
      index: 1,
      label: 'Before & After',
      title: 'Zero server code on your site',
      narration:
        'شیئرڈ بیک اینڈ کے بغیر ہر Astro، Hugo یا Next.js سائٹ کے لیے الگ API روٹس، CORS رولز، بوٹ چیکس اور میل سرورز بنانے پڑتے ہیں۔ مگر SendCMS کے ساتھ آپ کی سائٹ پر نہ کوئی سرور کوڈ ہوتا ہے اور نہ ہی کوئی API کی ایکسپوز ہوتی ہے۔',
      caption:
        'شیئرڈ بیک اینڈ کے بغیر | ہر اسٹیٹک سائٹ پر API روٹس، | CORS رولز اور میل سرورز چاہئیں۔ | SendCMS میں نہ کوئی سرور کوڈ ہے | اور نہ ہی API کی ایکسپوز ہوتی ہے۔',
      reveals: [
        [0.12, 'pop'],
        [0.52, 'pop'],
        [0.78, 'ding'],
      ],
      defaultDurationSec: 9.5,
    },
    {
      id: '03_intro',
      index: 2,
      label: 'Overview & Stack',
      title: 'TypeScript · MIT · Next.js 16 + Prisma 7',
      narration:
        'DashingMZA نے اسے TypeScript میں MIT لائسنس کے تحت بنایا ہے، اور دسمبر دو ہزار چھبیس تک اس پر چھ گٹ ہب اسٹارز ہیں۔ اس کے بیک اینڈ میں Next.js سولہ، PostgreSQL، Prisma سات اور Better Auth استعمال ہوا ہے۔',
      caption:
        'DashingMZA کا TypeScript پروجیکٹ | MIT لائسنس کے تحت، | دسمبر 2026 تک 6 GitHub اسٹارز۔ | Next.js 16، PostgreSQL، | Prisma 7 اور Better Auth پر مبنی۔',
      reveals: [
        [0.1, 'tick'],
        [0.35, 'tick'],
        [0.65, 'pop'],
      ],
      defaultDurationSec: 9.6,
    },
    {
      id: '04_setup',
      index: 3,
      label: 'Technical Setup',
      title: 'Self-host & embed in minutes',
      narration:
        'اسے سیلف ہوسٹ کرنا صرف چار کمانڈز کا کام ہے: pnpm سے پیکجز انسٹال کریں، ڈیٹا بیس اور OAuth سیکریٹس والی env فائل کاپی کریں، Prisma generate اور migrate چلائیں، اور dev سرور اسٹارٹ کریں۔ ایمبیڈ کرنے کے لیے بس اسکرپٹ ٹیگ اور فارم ایٹری بیوٹ لگائیں۔',
      caption:
        'سیلف ہوسٹنگ صرف 4 کمانڈز میں: | pnpm انسٹال اور .env کاپی کریں، | db:generate اور db:migrate چلائیں، | پھر pnpm dev شروع کریں۔ | 1 اسکرپٹ ٹیگ اور data-cms-form لگائیں۔',
      reveals: [
        [0.08, 'pop'],
        [0.38, 'tick'],
        [0.68, 'pop'],
        [0.85, 'ding'],
      ],
      defaultDurationSec: 10.2,
    },
    {
      id: '05_features',
      index: 4,
      label: 'Key Features',
      title: 'Built for production websites',
      narration:
        'SendCMS میں تین پروڈکشن فیچرز شامل ہیں۔ پہلا، DNS، میٹا ٹیگ یا فائل کے ذریعے ڈومین ویریفکیشن۔ دوسرا، سات کلو بائٹ کا SDK جس میں ہنی پاٹ، Turnstile اور ریٹ لمٹس ہیں۔ تیسرا، سرچ ایبل ان باکس جہاں Resend اور SMTP ری ٹرائز موجود ہیں۔',
      caption:
        'SendCMS کے 3 خاص فیچرز: | 1. ڈومین ویریفکیشن اور Origin الاؤ لسٹ۔ | 2. 7 KB SDK، Turnstile اور ریٹ لمٹس۔ | 3. سرچ ایبل ان باکس مع Resend | اور SMTP آؤٹ باکس ری ٹرائز۔',
      reveals: [
        [0.08, 'ding'],
        [0.32, 'pop'],
        [0.58, 'pop'],
        [0.82, 'pop'],
      ],
      defaultDurationSec: 10.0,
    },
    {
      id: '06_outro',
      index: 5,
      label: 'Get Started',
      title: 'One control plane for every form',
      narration:
        'چاہے آپ کلائنٹ کی لینڈنگ پیجز بنا رہے ہوں یا اسٹیٹک ڈاکس، SendCMS آپ کو ہر فارم کے لیے ایک ہی کنٹرول پلین دیتا ہے۔ گٹ ہب پر DashingMZA سلاش sendcms کو اسٹار کریں، اور sendcms ڈاٹ bond پر لائیو ڈیمو ضرور دیکھیں۔',
      caption:
        'کلائنٹ سائٹس ہوں یا اسٹیٹک ڈاکس، | ہر فارم کا 1 ہی کنٹرول پلین۔ | GitHub پر DashingMZA/sendcms اسٹار کریں | اور آج ہی sendcms.bond وزٹ کریں۔',
      reveals: [
        [0.08, 'ding'],
        [0.42, 'pop'],
        [0.72, 'tick'],
        [0.88, 'chime'],
      ],
      defaultDurationSec: 9.0,
    },
  ],
};
