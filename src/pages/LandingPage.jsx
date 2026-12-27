import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, BadgeCheck, BarChart3, BellRing, Camera, Coins, FileCheck2, HandCoins,
  Printer, QrCode, ScanLine, ShieldCheck, Smartphone, Sparkles, Timer, Trash2, Wallet,
} from 'lucide-react';

const FLOW = [
  { icon: ScanLine, color: 'bg-teal-500', title: 'কাউন্টারের QR', text: 'দোকানের পোস্টারে QR বসানো থাকে। গ্রাহক ফোনের ক্যামেরা দিয়েই পেজটা খুলে ফেলে — কোনো অ্যাপ লাগে না।' },
  { icon: FileCheck2, color: 'bg-coral', title: 'ফাইল আর পছন্দ', text: 'PDF আপলোড করে রঙিন না সাদা-কালো, কয় পেজ, কয় কপি — সব বেছে নেয় গ্রাহক নিজেই। দামটাও আগে দেখে নেয়।' },
  { icon: Wallet, color: 'bg-amber-500', title: 'পেমেন্ট দুইভাবে', text: 'বিকাশে দিলে পেমেন্ট নিশ্চিত হলেই প্রিন্ট শুরু, আপনার অনুমোদন লাগে না। ক্যাশে হলে আপনি approve করলেই চলবে।' },
  { icon: Printer, color: 'bg-violet-500', title: 'সিরিয়ালে ছাপা', text: 'মেশিন ব্যস্ত থাকলে অর্ডারটা লাইনে দাঁড়ায়। একটা শেষ, পরেরটা শুরু — টোকেন দেখিয়ে গ্রাহক কাগজ বুঝে নেয়।' },
];

const FEATURES = [
  { icon: BellRing, tint: 'bg-rose-50 text-rose-600', title: 'নতুন অর্ডারে অ্যালার্ট', text: 'Dashboard খোলা থাকলে শব্দ করে জানিয়ে দেয় — গ্রাহকের নাম, মোবাইল আর কত টাকা নিতে হবে সহ।' },
  { icon: Printer, tint: 'bg-teal-50 text-teal-700', title: 'মেশিন চেনে সিস্টেম', text: 'রঙিন কাজ রঙিন প্রিন্টারে, সাদা-কালো কম খরচের মেশিনে। বন্ধ বা ব্যস্ত মেশিনে অর্ডার পাঠায় না।' },
  { icon: Timer, tint: 'bg-amber-50 text-amber-600', title: 'লাইভ লাইনের খবর', text: 'গ্রাহক নিজের টোকেন পেজে দেখে তার আগে কয়টা অর্ডার, প্রিন্ট শুরু হয়েছে কিনা। কাউন্টারে ভিড় কমে।' },
  { icon: Trash2, tint: 'bg-emerald-50 text-emerald-600', title: 'ফাইল থাকে না', text: 'ছাপা শেষ মানেই ফাইল মুছে যায়, সর্বোচ্চ ২৪ ঘণ্টা রাখা হয়। ব্যক্তিগত কাগজ আপনার PC তে জমে না।' },
  { icon: BarChart3, tint: 'bg-blue-50 text-blue-600', title: 'দিনের হিসাব সাজানো', text: 'কোন অর্ডারে কত এসেছে, ক্যাশে কত বাকি — dashboard এর overview তেই পরিষ্কার দেখা যায়।' },
  { icon: Camera, tint: 'bg-violet-50 text-violet-600', title: 'স্টুডিও টুলসও আছে', text: 'Passport photo, certificate আর ছবি/ডকুমেন্ট এডিটর — দোকানের বাকি কাজগুলো একই জায়গায় login এর পর।' },
];

const FAQS = [
  ['পুরনো ফটোকপি মেশিন দিয়ে চলবে তো?', 'চলবে। মেশিনটা যে Windows কম্পিউটারে লাগানো, সেখানে PrintKori agent চালালেই হলো। Word বা PDF থেকে প্রিন্ট হচ্ছে মানেই agent সেটা ব্যবহার করতে পারবে।'],
  ['বিকাশ merchant account নেই — তখন?', 'কোনো সমস্যা নেই। দোকানের বিকাশ নম্বর বসিয়ে দিন: গ্রাহক Send Money করে TranxID দেবে। আপনি চাইলে যাচাই করে approve করবেন, অথবা "নম্বরে পেমেন্টে অটো-প্রিন্ট" চালু রাখলে TranxID দেওয়ামাত্রই প্রিন্ট কিউতে যাবে। Merchant থাকলে checkout থেকেই নিশ্চিত হবে।'],
  ['টাকা কোথায় যাবে?', 'সরাসরি আপনার বিকাশ অ্যাকাউন্টে। PrintKori মাঝখান থেকে কোনো অংশ নেয় না — অর্ডারপ্রতি কমিশন শূন্য।'],
  ['ক্যাশ অর্ডার আর বিকাশ অর্ডারের ফারাক কী?', 'বিকাশ পেমেন্ট নিশ্চিত হলে অর্ডার নিজে থেকেই ছাপার লাইনে চলে যায়। ক্যাশের ক্ষেত্রে গ্রাহক কাউন্টারে টাকা দেবে, আপনি dashboard থেকে approve করলেই প্রিন্ট শুরু হবে।'],
  ['একসাথে অনেক অর্ডার এলে কী হবে?', 'একটা মেশিন একবারে একটা কাজই করে। বাকিগুলো ওই মেশিনের কিউতে সিরিয়াল ধরে অপেক্ষা করে, আর গ্রাহক তার টোকেন পেজে নিজের অবস্থান দেখতে পায়।'],
  ['মেশিনে কাগজ আটকে গেলে?', 'Dashboard থেকে ওই অর্ডার আবার ছাপতে পারবেন। Agent জানিয়ে দেবে কোন প্রিন্টার offline, যাতে পরের অর্ডার অন্য চালু মেশিনে যায়।'],
];

export default function LandingPage() {
  const [openFaq, setOpenFaq] = useState(0);

  return (
    <div className="paper-bg text-ink">
      {/* ---------- Hero ---------- */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -left-32 top-24 h-72 w-72 rounded-full bg-teal-300/25 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -right-24 top-40 h-80 w-80 rounded-full bg-emerald-300/20 blur-3xl" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 pb-16 pt-12 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:pt-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-700/15 bg-white/80 px-3.5 py-1.5 text-xs font-bold text-teal-800 shadow-sm backdrop-blur">
              <Sparkles className="h-3.5 w-3.5 text-teal-600" />
              প্রিন্ট দোকানের জন্য PrintKori
            </span>
            <h1 className="font-bengali-head mt-6 text-balance text-[40px] leading-[1.18] text-teal-950 sm:text-6xl">
              গ্রাহকের ফোন থেকে, <span className="grad-text">সরাসরি আপনার প্রিন্টারে।</span>
            </h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-slate-600">
              কাউন্টারে QR লাগানো থাকবে — গ্রাহক স্ক্যান করে PDF তুলে দেবে, দাম দেখে বিকাশে বা ক্যাশে
              পেমেন্ট করবে। বিকাশ নিশ্চিত হলেই মেশিন চলতে শুরু করবে; ক্যাশ হলে আপনি একবার approve
              করবেন, ব্যাস। আপনার কাজ শুধু কাগজটা হাতে দেওয়া।
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/login" className="btn-hard !px-7 !py-3.5 text-base">
                ফ্রি দোকান খুলুন <ArrowRight className="h-5 w-5" />
              </Link>
              <a href="#flow" className="btn-hard-outline !px-7 !py-3.5 text-base">
                <Smartphone className="h-5 w-5 text-teal-600" /> কীভাবে চলবে দেখুন
              </a>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm font-bold text-slate-600">
              <li className="flex items-center gap-1.5"><BadgeCheck className="h-4 w-4 text-teal-600" /> ১৪ দিন সম্পূর্ণ ফ্রি</li>
              <li className="flex items-center gap-1.5"><BadgeCheck className="h-4 w-4 text-teal-600" /> অর্ডারে ০% কমিশন</li>
              <li className="flex items-center gap-1.5"><BadgeCheck className="h-4 w-4 text-teal-600" /> কার্ড ছাড়াই শুরু</li>
            </ul>
          </div>

          {/* Phone mock + floating cards */}
          <div className="relative mx-auto w-full max-w-[420px]" id="demo">
            <div className="relative mx-auto w-[290px] rotate-2 rounded-[2.6rem] border-[10px] border-slate-900 bg-white shadow-2xl shadow-teal-900/25 sm:w-[310px]">
              <div className="mx-auto mt-2 h-5 w-24 rounded-full bg-slate-900" aria-hidden="true" />
              <div className="space-y-3.5 px-5 pb-6 pt-4">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 text-white"><Printer className="h-4.5 w-4.5" /></span>
                  <div>
                    <p className="text-sm font-extrabold leading-none text-teal-950">রহিম প্রিন্ট হাউস</p>
                    <p className="mt-1 text-[11px] font-semibold text-slate-400">QR প্রিন্ট অর্ডার</p>
                  </div>
                </div>
                <div className="rounded-2xl border-2 border-dashed border-teal-600/30 bg-teal-50/60 px-4 py-4 text-center">
                  <FileCheck2 className="mx-auto h-6 w-6 text-teal-600" />
                  <p className="mt-1.5 truncate text-xs font-extrabold text-teal-900">assignment-final.pdf</p>
                  <p className="text-[11px] font-semibold text-slate-400">১২ পৃষ্ঠা · ৪২ MB এর কম</p>
                </div>
                <div className="grid grid-cols-2 gap-2 text-center text-xs font-extrabold">
                  <span className="rounded-xl bg-slate-900 py-2.5 text-white">সাদা-কালো</span>
                  <span className="rounded-xl bg-slate-100 py-2.5 text-slate-500">রঙিন</span>
                </div>
                <div className="flex items-center justify-between rounded-2xl bg-teal-950 px-4 py-3 text-white">
                  <span className="text-xs font-bold text-white/70">মোট দিতে হবে</span>
                  <span className="font-bengali-head text-lg">৳২৪</span>
                </div>
                <div className="rounded-full bg-gradient-to-r from-teal-600 to-emerald-500 py-3 text-center text-sm font-extrabold text-white">অর্ডার দিন</div>
                <p className="text-center text-[10px] font-semibold text-slate-400">বিকাশ · ক্যাশ দুটোই চলবে</p>
              </div>
            </div>

            <div className="animate-float absolute -left-2 top-10 flex items-center gap-2.5 rounded-2xl border border-teal-900/10 bg-white/95 px-3.5 py-2.5 shadow-xl shadow-teal-900/10 backdrop-blur sm:-left-8">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-pink-100 text-pink-600"><Wallet className="h-4 w-4" /></span>
              <div className="leading-tight">
                <p className="text-xs font-extrabold text-teal-950">বিকাশ পেমেন্ট সম্পন্ন</p>
                <p className="text-[10px] font-semibold text-slate-400">অনুমোদন ছাড়াই প্রিন্ট শুরু</p>
              </div>
            </div>
            <div className="animate-float-slow absolute -right-2 bottom-14 flex items-center gap-2.5 rounded-2xl border border-teal-900/10 bg-white/95 px-3.5 py-2.5 shadow-xl shadow-teal-900/10 backdrop-blur sm:-right-8">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-amber-100 text-amber-600"><Timer className="h-4 w-4" /></span>
              <div className="leading-tight">
                <p className="text-xs font-extrabold text-teal-950">কিউতে আপনার পালা</p>
                <p className="text-[10px] font-semibold text-slate-400">আগে আর মাত্র ২টা অর্ডার</p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative border-y border-teal-900/10 bg-white/70 backdrop-blur">
          <p className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-8 gap-y-2 px-4 py-3.5 text-center text-[13px] font-bold text-slate-500 sm:px-6">
            <span>ফটোকপি দোকান</span><span className="text-teal-500">✦</span>
            <span>কম্পিউটার সার্ভিস পয়েন্ট</span><span className="text-teal-500">✦</span>
            <span>লাইব্রেরি প্রিন্ট</span><span className="text-teal-500">✦</span>
            <span>স্টুডিও ও প্রেস</span><span className="text-teal-500">✦</span>
            <span>বিশ্ববিদ্যালয় এলাকার দোকান</span>
          </p>
        </div>
      </section>

      {/* ---------- Flow ---------- */}
      <section id="flow" className="scroll-mt-24 py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-teal-600">ধাপে ধাপে</p>
            <h2 className="font-bengali-head mt-2 text-3xl leading-snug text-teal-950 sm:text-4xl">স্ক্যান থেকে কাগজ হাতে — পুরো ব্যাপারটা নিজে নিজেই চলে</h2>
          </div>
          <div className="relative mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="absolute left-0 right-0 top-6 hidden border-t-2 border-dashed border-teal-600/25 lg:block" aria-hidden="true" />
            {FLOW.map((s, i) => {
              const Icon = s.icon;
              return (
                <article key={s.title} className="relative">
                  <span className={`relative z-10 grid h-12 w-12 place-items-center rounded-2xl ${s.color} text-white shadow-lg`}><Icon className="h-6 w-6" /></span>
                  <p className="mt-4 text-xs font-extrabold uppercase tracking-widest text-slate-400">ধাপ {['১', '২', '৩', '৪'][i]}</p>
                  <h3 className="font-bengali-head mt-1.5 text-xl text-teal-950">{s.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-slate-600">{s.text}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------- Payment ---------- */}
      <section id="payment" className="scroll-mt-24 bg-gradient-to-b from-teal-950/[0.04] to-transparent py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-teal-600">পেমেন্ট</p>
            <h2 className="font-bengali-head mt-2 text-3xl leading-snug text-teal-950 sm:text-4xl">টাকা যেভাবেই আসুক, প্রিন্ট থেমে থাকে না</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-slate-600">বিকাশ merchant থাকুক বা শুধু নম্বর — দুই অবস্থাতেই সিস্টেম চলে। আপনি ঠিক করুন কোনটায় অটো চলবে, কোনটায় আপনার চোখ লাগবে।</p>
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-2">
            <article className="card-hard relative overflow-hidden p-7">
              <span className="rounded-full bg-pink-100 px-3 py-1 text-xs font-extrabold text-pink-700">বিকাশ · অটো প্রিন্ট</span>
              <span className="mt-5 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-pink-500 to-rose-500 text-white shadow-lg shadow-pink-500/30"><Wallet className="h-7 w-7" /></span>
              <h3 className="font-bengali-head mt-4 text-2xl text-teal-950">পেমেন্ট হলেই মেশিন চলবে</h3>
              <ul className="mt-4 space-y-2.5 text-[15px] font-semibold leading-relaxed text-slate-600">
                <li className="flex gap-2"><BadgeCheck className="mt-1 h-4.5 w-4.5 shrink-0 text-pink-500" /> Merchant checkout হলে callback দেখেই নিশ্চিত হয়</li>
                <li className="flex gap-2"><BadgeCheck className="mt-1 h-4.5 w-4.5 shrink-0 text-pink-500" /> শুধু নম্বর থাকলে TranxID দেওয়ার পর অটো-প্রিন্ট চালু রাখতে পারেন</li>
                <li className="flex gap-2"><BadgeCheck className="mt-1 h-4.5 w-4.5 shrink-0 text-pink-500" /> টাকা যায় সরাসরি আপনার বিকাশে — মাঝখানে কেউ নেই</li>
              </ul>
            </article>
            <article className="card-hard relative overflow-hidden p-7">
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-700">ক্যাশ · আপনার approve</span>
              <span className="mt-5 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg shadow-amber-500/30"><HandCoins className="h-7 w-7" /></span>
              <h3 className="font-bengali-head mt-4 text-2xl text-teal-950">কাউন্টারে টাকা, আপনি সিদ্ধান্ত</h3>
              <ul className="mt-4 space-y-2.5 text-[15px] font-semibold leading-relaxed text-slate-600">
                <li className="flex gap-2"><BadgeCheck className="mt-1 h-4.5 w-4.5 shrink-0 text-amber-500" /> গ্রাহক কাউন্টারে ক্যাশ দেবে, অর্ডার dashboard এ আসবে</li>
                <li className="flex gap-2"><BadgeCheck className="mt-1 h-4.5 w-4.5 shrink-0 text-amber-500" /> এক ক্লিকে approve — সঙ্গে সঙ্গে প্রিন্ট কিউতে</li>
                <li className="flex gap-2"><BadgeCheck className="mt-1 h-4.5 w-4.5 shrink-0 text-amber-500" /> সন্দেহ হলে reject ও করতে পারবেন, ফাইল মুছে যাবে</li>
              </ul>
            </article>
          </div>
          <p className="mx-auto mt-6 flex max-w-2xl items-center justify-center gap-2 text-center text-sm font-bold text-teal-900">
            <QrCode className="h-4 w-4 text-teal-600" />
            ব্যস্ত মেশিনে পরের অর্ডার লাইনে থাকে — দুই পেমেন্টেই একই কিউ।
          </p>
        </div>
      </section>

      {/* ---------- Features ---------- */}
      <section id="features" className="scroll-mt-24 py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-teal-600">সুবিধা</p>
          <h2 className="font-bengali-head mt-2 max-w-2xl text-3xl leading-snug text-teal-950 sm:text-4xl">দোকানের রোজকার ঝামেলা কমাতেই এই ব্যবস্থা</h2>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <article key={f.title} className="card-hard group p-6 transition-transform duration-300 hover:-translate-y-1">
                  <span className={`grid h-12 w-12 place-items-center rounded-2xl ${f.tint}`}><Icon className="h-6 w-6" /></span>
                  <h3 className="font-bengali-head mt-4 text-lg text-teal-950">{f.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-slate-600">{f.text}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------- Studio strip ---------- */}
      <section className="px-4 pb-16 sm:px-6 sm:pb-20">
        <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-teal-950 via-teal-900 to-emerald-800 px-6 py-12 text-white shadow-2xl shadow-teal-900/30 sm:px-10">
          <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-emerald-400/25 blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-28 left-1/3 h-72 w-72 rounded-full bg-teal-300/15 blur-3xl" aria-hidden="true" />
          <div className="relative flex flex-wrap items-center justify-between gap-8">
            <div className="max-w-xl">
              <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-widest text-emerald-200"><Sparkles className="h-3.5 w-3.5" /> Owner Studio</p>
              <h2 className="font-bengali-head mt-4 text-3xl leading-snug">প্রিন্ট অর্ডারের পাশাপাশি স্টুডিওর কাজও এক জায়গায়</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-white/70">
                Passport ও stamp photo layout, এক শিটে অনেকজনের ছবি, certificate design আর
                photo/document editor — login করে dashboard থেকেই খুলতে পারবেন, আগের মতোই PC তেই সব হয়।
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link to="/login" className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-[15px] font-bold text-teal-900 shadow-lg transition hover:-translate-y-0.5">
                  স্টুডিওসহ শুরু করুন <ArrowRight className="h-4 w-4" />
                </Link>
                <Link to="/guide" className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/5 px-6 py-3 text-[15px] font-bold text-white transition hover:bg-white/10">এজেন্ট সেটআপ গাইড</Link>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm font-bold">
              {[Camera, FileCheck2, BadgeCheck, QrCode].map((Icon, i) => (
                <span key={i} className="grid h-16 w-16 place-items-center rounded-3xl border border-white/15 bg-white/10 backdrop-blur"><Icon className="h-7 w-7 text-emerald-200" /></span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Pricing ---------- */}
      <section id="pricing" className="scroll-mt-24 py-4 sm:py-8">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-teal-600">খরচ</p>
            <h2 className="font-bengali-head mt-2 text-3xl leading-snug text-teal-950 sm:text-4xl">সোজাসাপ্টা দাম — লুকানো কিছু নেই</h2>
            <p className="mt-3 text-[15px] text-slate-600">প্রতি মেশিনের জন্য মাসিক ফি। অর্ডার যতই হোক, কমিশন এক টাকাও না। প্রথম ১৪ দিন ফ্রি, কার্ড লাগবে না।</p>
          </div>
          <div className="mx-auto mt-10 grid max-w-4xl items-stretch gap-5 md:grid-cols-3">
            <article className="card-hard flex flex-col p-7">
              <p className="text-sm font-extrabold uppercase tracking-widest text-slate-400">ট্রায়াল</p>
              <p className="font-bengali-head mt-3 text-4xl text-teal-950">৳০</p>
              <p className="mt-1 text-sm font-semibold text-slate-500">১৪ দিন · সব ফিচার</p>
              <ul className="mt-5 flex-1 space-y-2.5 text-sm font-semibold text-slate-600">
                {['QR দিয়ে অর্ডার নিন', 'ক্যাশ + বিকাশ নম্বর', 'একটা মেশিন পর্যন্ত'].map((t) => (
                  <li key={t} className="flex gap-2"><BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />{t}</li>
                ))}
              </ul>
              <Link to="/login" className="btn-hard-outline mt-6 w-full !py-3">ফ্রি শুরু করুন</Link>
            </article>
            <article className="relative flex flex-col rounded-3xl bg-gradient-to-b from-teal-950 to-teal-900 p-7 text-white shadow-2xl shadow-teal-900/35 md:-my-3 md:py-10">
              <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gradient-to-r from-amber-400 to-orange-400 px-3.5 py-1 text-xs font-extrabold text-amber-950 shadow">সবচেয়ে বেশি নেওয়া হয়</span>
              <p className="text-sm font-extrabold uppercase tracking-widest text-emerald-300">দোকান · মাসিক</p>
              <p className="font-bengali-head mt-3 text-4xl">৳৩০০<span className="text-base font-semibold text-white/60"> /মেশিন/মাস</span></p>
              <p className="mt-1 text-sm font-semibold text-white/60">সীমাহীন অর্ডার · ০% কমিশন</p>
              <ul className="mt-5 flex-1 space-y-2.5 text-sm font-semibold text-white/85">
                {['বিকাশ মার্চেন্ট + নম্বর দুটোই', 'অটো-প্রিন্ট ও ক্যাশ approve', 'QR পোস্টার ও সাউন্ড অ্যালার্ট', 'আয়ের হিসাব dashboard এ', 'স্টুডিও টুলস (photo/certificate/editor)'].map((t) => (
                  <li key={t} className="flex gap-2"><BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />{t}</li>
                ))}
              </ul>
              <Link to="/login" className="btn-hard mt-6 w-full !py-3.5">১৪ দিন ফ্রি চালান</Link>
            </article>
            <article className="card-hard flex flex-col p-7">
              <p className="text-sm font-extrabold uppercase tracking-widest text-slate-400">বার্ষিক</p>
              <p className="font-bengali-head mt-3 text-4xl text-teal-950">৳৩,০৬০<span className="text-base font-semibold text-slate-400"> /বছর</span></p>
              <p className="mt-1 text-sm font-semibold text-slate-500">১২ মাসের দামে ১৫% সাশ্রয়</p>
              <ul className="mt-5 flex-1 space-y-2.5 text-sm font-semibold text-slate-600">
                {['মাসিক প্যাকেজের সবকিছু', 'প্রতি মেশিনে একসাথে রিনিউ', 'অগ্রাধিকার সাপোর্ট'].map((t) => (
                  <li key={t} className="flex gap-2"><BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />{t}</li>
                ))}
              </ul>
              <Link to="/login" className="btn-hard-outline mt-6 w-full !py-3">বার্ষিক নিন</Link>
            </article>
          </div>
          <p className="mt-6 text-center text-sm font-bold text-slate-500">অন্য দোকানকে আনলে রেফারেল বোনাসে পরের বিলে ছাড় — বিস্তারিত dashboard এ।</p>
        </div>
      </section>

      {/* ---------- FAQ ---------- */}
      <section id="faq" className="scroll-mt-24 py-16 sm:py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-teal-600">জিজ্ঞাসা</p>
          <h2 className="font-bengali-head mt-2 text-3xl leading-snug text-teal-950 sm:text-4xl">দোকানদারদের সাধারণ প্রশ্ন</h2>
          <div className="mt-8 space-y-3">
            {FAQS.map(([q, a], i) => (
              <div key={q} className="card-hard overflow-hidden !shadow-none">
                <button type="button" onClick={() => setOpenFaq(openFaq === i ? -1 : i)} className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left" aria-expanded={openFaq === i}>
                  <span className="font-bengali-head text-[16px] text-teal-950">{q}</span>
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-lg font-bold transition ${openFaq === i ? 'rotate-45 bg-teal-600 text-white' : 'bg-teal-50 text-teal-700'}`}>+</span>
                </button>
                {openFaq === i && <p className="border-t border-teal-900/10 px-5 py-4 text-[15px] leading-relaxed text-slate-600">{a}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Final CTA ---------- */}
      <section className="px-4 pb-20 sm:px-6">
        <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-white px-6 py-12 text-center shadow-[0_30px_70px_-30px_rgba(13,84,73,0.35)] ring-1 ring-teal-900/10 sm:px-10">
          <div className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full bg-teal-300/30 blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-24 -right-10 h-64 w-64 rounded-full bg-orange-200/50 blur-3xl" aria-hidden="true" />
          <div className="relative">
            <Coins className="mx-auto h-9 w-9 text-teal-600" />
            <h2 className="font-bengali-head mx-auto mt-4 max-w-2xl text-balance text-3xl leading-snug text-teal-950 sm:text-4xl">আজই দোকানটা সাজিয়ে ফেলুন — QR পোস্টার ছাপা হওয়ার আগেই সেটআপ শেষ</h2>
            <p className="mx-auto mt-3 max-w-xl text-[15px] leading-relaxed text-slate-600">লগইন করুন, দোকানের নাম-ঠিকানা বসান, প্রিন্টার যুক্ত করুন। দশ মিনিটের মধ্যে প্রথম অর্ডার আসতে পারে।</p>
            <Link to="/login" className="btn-hard mt-7 !px-8 !py-3.5 text-base">ফ্রি দোকান খুলুন <ArrowRight className="h-5 w-5" /></Link>
            <p className="mt-4 flex items-center justify-center gap-1.5 text-xs font-bold text-slate-400"><ShieldCheck className="h-4 w-4 text-teal-600" /> গ্রাহকের ফাইল প্রিন্টের পর মুছে যায়</p>
          </div>
        </div>
      </section>
    </div>
  );
}
