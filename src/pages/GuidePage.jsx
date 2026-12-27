import { Link } from 'react-router-dom';
import { CheckCircle2, MonitorDown, Power, Printer, Wifi } from 'lucide-react';

const STEPS = [
  ['লগইন করে দোকান খুলুন', 'Login পেজে account তৈরি করুন। প্রথমবার দোকানের নাম, মোবাইল, ঠিকানা আর পেমেন্ট মোড দিয়ে দোকান তৈরি করুন। নতুন দোকান ১৪ দিন ফ্রি ব্যবহার করতে পারবে। এই কাজ যেকোনো ফোন/কম্পিউটার থেকে করা যায়, তবে পরের ধাপগুলো প্রিন্টার লাগানো কম্পিউটারেই করুন।'],
  ['Agent চালু করুন', 'প্রিন্টার লাগানো কম্পিউটারে project folder থেকে agent চালান: node agent/printkori-agent.mjs --server http://localhost:8787 --code <pairing-code>। Production এ এটা একটা Mudron.exe এর মতো double-click installer হবে — এখন CLI version দিয়ে পুরো flow test করা যায়।'],
  ['Pairing code দিয়ে যুক্ত করুন', 'Dashboard এর Devices section থেকে "নতুন pairing code" নিন (১৫ মিনিট মেয়াদ)। Agent চালালে code দিলেই কম্পিউটার ও তার printer গুলো dashboard এ দেখা যাবে। নতুন printer বন্ধ অবস্থায় আসে — যেগুলোতে order print করবেন সেগুলো ON করুন।'],
  ['একটি টেস্ট অর্ডার দিন', 'Dashboard এর QR section থেকে দোকানের লিংক খুলুন বা QR স্ক্যান করুন। ছোট PDF আপলোড করে ক্যাশ বা বিকাশে order করুন। ক্যাশ হলে dashboard থেকে approve করুন; বিকাশ (number auto-print / PG) হলে নিজে থেকেই queue তে যাবে। Agent একটার পর একটা serial এ print করবে, বাকিগুলো queue তে থাকবে।'],
];

export default function GuidePage() {
  return (
    <div className="paper-bg px-4 py-12">
      <div className="mx-auto max-w-3xl">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-brand">ইনস্টল গাইড</p>
        <h1 className="font-bengali-head mt-2 text-3xl sm:text-5xl">প্রিন্ট এজেন্ট সেটআপ, ধাপে ধাপে</h1>
        <p className="mt-4 text-[15px] leading-relaxed text-slate-600">
          যে কম্পিউটারে আপনার প্রিন্টার বা ফটোকপি মেশিন ইনস্টল করা আছে, সেখানে একবার agent চালিয়ে একটা কোড দিলেই হলো। পুরো কাজে ১০ মিনিটের মতো লাগে।
        </p>

        <div className="card-hard mt-8 p-6">
          <h2 className="font-bengali-head text-lg">শুরুর আগে যা লাগবে</h2>
          <ul className="mt-4 space-y-2.5 text-sm font-semibold text-slate-700">
            {[
              [Power, '৬৪-বিট Windows 10 বা Windows 11 চলা একটি কম্পিউটার, দোকান খোলা থাকলে যেটা চালু থাকে।'],
              [Printer, 'কম্পিউটারে প্রিন্টার ইনস্টল করা থাকতে হবে। Word বা PDF থেকে প্রিন্ট দেওয়া গেলেই চলবে।'],
              [Wifi, 'ইন্টারনেট সংযোগ (ব্রডব্যান্ড বা মোবাইল ডেটা)।'],
              [CheckCircle2, 'একটি email অ্যাকাউন্ট (Google login production এ চালু হবে)।'],
            ].map(([Icon, t]) => (
              <li key={t} className="flex gap-2.5"><Icon className="mt-0.5 h-5 w-5 shrink-0 text-brand" />{t}</li>
            ))}
          </ul>
        </div>

        <ol className="mt-8 space-y-4">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="card-hard flex gap-4 p-5 sm:p-6">
              <span className="font-bengali-head grid h-11 w-11 shrink-0 place-items-center rounded-lg border-2 border-ink bg-cmyk-y text-lg shadow-hard-sm">{['১', '২', '৩', '৪'][i]}</span>
              <div>
                <h3 className="font-bengali-head text-lg">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{text}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="card-hard mt-8 p-6">
          <h2 className="font-bengali-head text-lg">সাধারণ সমস্যা ও সমাধান</h2>
          <div className="mt-4 space-y-4 text-sm leading-relaxed text-slate-600">
            <p><strong className="text-ink">"এই কম্পিউটারে কোনো প্রিন্টার পাওয়া যায়নি"</strong> — Windows Settings → Bluetooth &amp; devices → Printers &amp; scanners এ প্রিন্টার আছে কিনা দেখুন, Word থেকে এক পেজ প্রিন্ট দিয়ে পরীক্ষা করুন। Printer যোগ করার পর dashboard এ Refresh/heartbeat এলে দেখা যাবে।</p>
            <p><strong className="text-ink">কম্পিউটার "অফলাইন" দেখাচ্ছে</strong> — কম্পিউটার চালু আছে, Windows এ login করা আছে আর agent চলছে কিনা দেখুন। Agent বন্ধ থাকলে আবার চালান।</p>
            <p><strong className="text-ink">Pairing code কাজ করছে না</strong> — কোডের মেয়াদ (১৫ মিনিট) শেষ হয়ে থাকতে পারে। Dashboard থেকে নতুন কোড নিয়ে আবার দিন।</p>
            <p><strong className="text-ink">Order এসেছে কিন্তু print হচ্ছে না</strong> — ক্যাশ order হলে dashboard থেকে approve করুন। তবুও না হলে printer switch ON আছে কিনা আর agent (dry-run ছাড়া) চলছে কিনা দেখুন। একটা print চলাকালীন পরের order queue তেই থাকবে — এটা স্বাভাবিক।</p>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to="/dashboard" className="btn-hard"><MonitorDown className="h-4 w-4" /> Dashboard এ যান</Link>
            <Link to="/guide" className="btn-hard-outline">আবার পড়ুন</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
