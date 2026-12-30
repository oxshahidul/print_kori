import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, BadgeCheck, BarChart3, BellRing, FileCheck2, HandCoins, Play, Plus,
  Printer, QrCode, ScanLine, ShieldCheck, Trash2, Wallet,
} from 'lucide-react';

/* ---------- Data (from the landing demo) ---------- */
const SHOPS = ['ফটোকপি দোকান', 'কম্পিউটার সার্ভিস পয়েন্ট', 'লাইব্রেরি প্রিন্ট', 'স্টুডিও ও প্রেস', 'বিশ্ববিদ্যালয় এলাকার দোকান'];

const STEPS = [
  {
    icon: ScanLine, color: '#0f8a78', bg: '#c9f0e4', title: 'কাউন্টারের QR',
    text: 'দোকানের পোস্টারে QR বসানো থাকে। গ্রাহক ফোনের ক্যামেরা দিয়েই পেজটা খুলে ফেলে, কোনো অ্যাপ লাগে না।',
  },
  {
    icon: FileCheck2, color: '#e8512f', bg: '#ffdcd2', title: 'ফাইল আর পছন্দ',
    text: 'PDF আপলোড করে রঙিন না সাদা-কালো, কয় পেজ, কয় কপি, সব বেছে নেয় গ্রাহক নিজেই। দামটাও আগে দেখে নেয়।',
  },
  {
    icon: Wallet, color: '#c96f00', bg: '#ffe7bd', title: 'পেমেন্ট দুইভাবে',
    text: 'বিকাশে দিলে পেমেন্ট নিশ্চিত হলেই প্রিন্ট শুরু, আপনার অনুমোদন লাগে না। ক্যাশে হলে আপনি approve করলেই চলবে।',
  },
  {
    icon: Printer, color: '#7a45ee', bg: '#e4dafd', title: 'সিরিয়ালে ছাপা',
    text: 'মেশিন ব্যস্ত থাকলে অর্ডারটা লাইনে দাঁড়ায়। একটা শেষ, পরেরটা শুরু। টোকেন দেখিয়ে গ্রাহক কাগজ বুঝে নেয়।',
  },
];

const FAQS = [
  ['পুরনো ফটোকপি মেশিন দিয়ে চলবে তো?', 'চলবে। মেশিনটা যে Windows কম্পিউটারে লাগানো, সেখানে PrintKori agent চালালেই হলো। Word বা PDF থেকে প্রিন্ট হচ্ছে মানেই agent সেটা ব্যবহার করতে পারবে।'],
  ['বিকাশ merchant account নেই, তখন?', 'শুধু বিকাশ নম্বর দিয়েও চলবে। গ্রাহক TranxID দেওয়ার পর অটো-প্রিন্ট চালু রাখতে পারবেন।'],
  ['টাকা কোথায় যাবে?', 'সরাসরি আপনার বিকাশে, আর ক্যাশ আপনার হাতে। মাঝখানে কেউ নেই, কমিশনও নেই।'],
  ['ক্যাশ অর্ডার আর বিকাশ অর্ডারের ফারাক কী?', 'বিকাশে পেমেন্ট নিশ্চিত হলেই প্রিন্ট শুরু হয়। ক্যাশে আপনি টাকা নিয়ে approve করলে তবেই শুরু হয়।'],
  ['একসাথে অনেক অর্ডার এলে কী হবে?', 'অর্ডারগুলো লাইনে দাঁড়ায়, একটা শেষ হলে পরেরটা শুরু হয়। গ্রাহক টোকেন পেজে নিজের অবস্থান দেখতে পায়।'],
  ['মেশিনে কাগজ আটকে গেলে?', 'বন্ধ বা ব্যস্ত মেশিনে সিস্টেম নতুন অর্ডার পাঠায় না। মেশিন ঠিক হওয়া পর্যন্ত পরের অর্ডার লাইনে থাকে।'],
];

const QR_ROWS = '111111101110001111111,100000101011001000001,101110101101001011101,101110100110001011101,101110101001101011101,100000100000001000001,111111101010101111111,000000000000000000000,100111111001010010111,001011001101110011101,110111111011100101001,100111010110111001000,011000110101111011110,000000001000111110111,111111101011000001000,100000101000001101111,101110101010011111111,101110101110111100000,101110100101110100011,100000100000001000001,111111101100110111110'.split(',');

const STATS = ['QR স্ক্যান', 'ফাইল পাঠানো', 'ছাপা হচ্ছে', 'কাগজ তৈরি'];

/* ---------- Small components ---------- */
function CountUp({ n }) {
  const ref = useRef(null);
  const [val, setVal] = useState(n);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let raf = 0;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const start = performance.now();
        const tick = (t) => {
          const k = Math.min(1, (t - start) / 900);
          const v = 1 - (1 - k) ** 4;
          setVal(Math.round(n * v));
          if (k < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      }
    }, { threshold: 0.4 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [n]);
  return <span ref={ref}>{`৳${val.toLocaleString('bn-BD')}`}</span>;
}

function Rail({ color, labels, icons, active }) {
  return (
    <ol
      className="ld-rail mx-auto w-full max-w-md"
      style={{ '--c': color, '--w': String(Math.max(0, active - 1) / 2) }}
    >
      {labels.map((label, i) => {
        const Icon = icons[i];
        return (
          <li key={label} className={i < active ? 'ld-on' : ''}>
            <i><Icon className="h-6 w-6" /></i>
            {label}
          </li>
        );
      })}
    </ol>
  );
}

function Ticks({ items }) {
  return (
    <ul className="ld-ticks">
      {items.map((t) => (
        <li key={t}><BadgeCheck /><span>{t}</span></li>
      ))}
    </ul>
  );
}

/* ---------- Page ---------- */
export default function LandingPage() {
  const progRef = useRef(null);
  const sceneRef = useRef(null);
  const tiltRef = useRef(null);
  const iframeRef = useRef(null);
  const stepsRef = useRef(null);
  const reelRef = useRef(null);
  const qrRef = useRef(null);
  const cashTimer = useRef(null);

  const [pk, setPk] = useState(0);
  const [iframeOk, setIframeOk] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [bkashN, setBkashN] = useState(3);
  const [cashN, setCashN] = useState(1);
  const [cashDone, setCashDone] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);
  const [qrIn, setQrIn] = useState(false);

  const calm = useRef(
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  ).current;

  /* Scroll: progress bar, steps timeline, film scale */
  useEffect(() => {
    let tick = false;
    const onScroll = () => {
      if (tick) return;
      tick = true;
      requestAnimationFrame(() => {
        tick = false;
        const y = window.scrollY;
        const h = window.innerHeight;
        const max = Math.max(1, document.documentElement.scrollHeight - h);
        if (progRef.current) progRef.current.style.transform = `scaleX(${y / max})`;
        const stepsEl = stepsRef.current;
        if (stepsEl) {
          const r = stepsEl.getBoundingClientRect();
          const p = Math.min(1, Math.max(0, (h * 0.6 - r.top) / r.height));
          stepsEl.style.setProperty('--p', String(p));
          let a = 0;
          Array.from(stepsEl.children).forEach((li, i) => {
            const on = !i || li.getBoundingClientRect().top < h * 0.6;
            if (on) a = i;
          });
          setActiveStep((prev) => (prev === a ? prev : a));
        }
        const reel = reelRef.current;
        if (reel && !calm) {
          const q = reel.getBoundingClientRect();
          reel.style.setProperty('--s', String(0.86 + 0.14 * Math.min(1, Math.max(0, (h - q.top) / (h * 0.7)))));
        }
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [calm]);

  /* Reveal on enter + live-toggle for mini animations */
  useEffect(() => {
    const root = document.querySelector('.ld-root');
    if (!root) return undefined;
    const revealIO = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add('ld-shown');
          revealIO.unobserve(e.target);
        }
      }
    }, { threshold: 0.12 });
    root.querySelectorAll('.ld-reveal').forEach((el) => revealIO.observe(el));
    const liveIO = new IntersectionObserver((entries) => {
      for (const e of entries) e.target.classList.toggle('ld-live', e.isIntersecting);
    });
    root.querySelectorAll('.ld-v').forEach((el) => liveIO.observe(el));
    return () => { revealIO.disconnect(); liveIO.disconnect(); };
  }, []);

  /* Hero 3D: stage sync via pk messages + pause off-screen */
  useEffect(() => {
    const f = iframeRef.current;
    if (!f) return undefined;
    const onMsg = (e) => {
      if (e.source === f.contentWindow && e.data && typeof e.data.pk === 'number') {
        setIframeOk(true);
        setPk(e.data.pk);
      }
    };
    window.addEventListener('message', onMsg);
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        f.contentWindow?.postMessage(e.isIntersecting ? 'play' : 'pause', '*');
      }
    }, { threshold: 0.05 });
    if (sceneRef.current) io.observe(sceneRef.current);
    return () => { window.removeEventListener('message', onMsg); io.disconnect(); };
  }, []);

  /* QR poster rects pop-in */
  useEffect(() => {
    const el = qrRef.current;
    if (!el) return undefined;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          setQrIn(true);
          io.disconnect();
        }
      }
    }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  /* bKash rail auto-cycle (demo behaviour) */
  useEffect(() => {
    if (calm) return undefined;
    const id = window.setInterval(() => {
      setBkashN((prev) => (prev >= 5 ? 1 : prev + 1));
    }, 1100);
    return () => window.clearInterval(id);
  }, [calm]);

  useEffect(() => () => {
    if (cashTimer.current) window.clearTimeout(cashTimer.current);
  }, []);

  /* Pointer: card glow + hero tilt (desktop only) */
  const onPointerMove = (e) => {
    const glowEl = e.target.closest?.('.ld-glow');
    if (glowEl) {
      const r = glowEl.getBoundingClientRect();
      glowEl.style.setProperty('--x', `${e.clientX - r.left}px`);
      glowEl.style.setProperty('--y', `${e.clientY - r.top}px`);
    }
    if (calm || !window.matchMedia('(hover: hover)').matches) return;
    if (window.scrollY < window.innerHeight && tiltRef.current) {
      tiltRef.current.style.setProperty('--ry', `${(e.clientX / window.innerWidth - 0.5) * 7}deg`);
      tiltRef.current.style.setProperty('--rx', `${(0.5 - e.clientY / window.innerHeight) * 5}deg`);
    }
  };

  const onCashApprove = () => {
    if (cashTimer.current) window.clearTimeout(cashTimer.current);
    const done = !cashDone;
    setCashDone(done);
    if (done) {
      setCashN(2);
      cashTimer.current = window.setTimeout(() => setCashN(3), 700);
    } else {
      setCashN(1);
    }
  };

  return (
    <div className="ld-root text-ink" onPointerMove={onPointerMove}>
      <div ref={progRef} className="ld-prog" aria-hidden="true" />

      {/* ---------- Hero ---------- */}
      <section className="ld-hero">
        <div className="ld-blob" style={{ '--b': '#a9efdc', left: '-22vw', top: '-6vw' }} aria-hidden="true" />
        <div className="ld-blob" style={{ '--b': '#bdf0d2', right: '-16vw', top: '-14vw', animationDelay: '-7s' }} aria-hidden="true" />
        <div
          className="ld-in relative grid items-center gap-[clamp(28px,4vw,60px)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)]"
          style={{ paddingBlock: 'clamp(36px,5vw,72px)', paddingInline: 'max(5vw,16px)', maxWidth: 'calc(1200px + 10vw)' }}
        >
          <div className="grid justify-items-start gap-6">
            <h1 className="ld-h1">
              <span className="ld-h1-line"><span>গ্রাহকের ফোন থেকে,</span></span>
              <span className="ld-h1-line"><span>সরাসরি আপনার প্রিন্টারে।</span></span>
            </h1>
            <p className="ld-lead ld-rise max-w-xl" style={{ '--d': '.3s' }}>
              কাউন্টারে QR লাগানো থাকবে। গ্রাহক স্ক্যান করে PDF তুলে দেবে, দাম দেখে বিকাশে বা ক্যাশে পেমেন্ট করবে। বিকাশ নিশ্চিত হলেই মেশিন চলতে শুরু করবে; ক্যাশ হলে আপনি একবার approve করবেন, ব্যাস।
            </p>
            <div className="ld-rise flex flex-wrap gap-3" style={{ '--d': '.42s' }}>
              <Link to="/login" className="ld-btn">
                ফ্রি দোকান খুলুন <ArrowRight className="h-5 w-5" />
              </Link>
              <a href="#how" className="ld-btn ld-btn-ghost">কীভাবে চলবে দেখুন</a>
            </div>
            <ul className="ld-rise flex flex-wrap gap-x-5 gap-y-2 font-medium" style={{ '--d': '.54s' }}>
              {['১৪ দিন সম্পূর্ণ ফ্রি', 'অর্ডারে ০% কমিশন', 'কার্ড ছাড়াই শুরু'].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <BadgeCheck className="h-5 w-5 text-[#0b6f63]" />{t}
                </li>
              ))}
            </ul>
          </div>

          <div ref={sceneRef} className="ld-scene ld-rise" style={{ '--d': '.2s' }}>
            <div ref={tiltRef} className="ld-tilt">
              <div className="ld-view">
                <iframe
                  ref={iframeRef}
                  src="/printer-hero-3d.html"
                  title="ফোনে QR স্ক্যান করে প্রিন্টারে কাগজ ছাপার 3D দৃশ্য"
                  className={iframeOk ? 'ld-ok' : ''}
                />
              </div>
              <ol className="ld-stat" aria-label="প্রিন্টের ধাপ">
                {STATS.map((s, i) => (
                  <li key={s} className={i <= pk ? 'ld-on' : ''}>{s}</li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Marquee strip ---------- */}
      <div className="ld-mq" aria-label="যাদের জন্য">
        <div className="ld-mq-track">
          {[...Array(6)].flatMap((_, copy) => SHOPS.map((s, i) => (
            <span key={`${copy}-${s}`} aria-hidden={copy > 0 || i > 4 ? true : undefined}>{s}</span>
          )))}
        </div>
      </div>

      {/* ---------- How ---------- */}
      <section className="ld-band scroll-mt-20" id="how">
        <div className="ld-in">
          <p className="ld-kick ld-reveal">ধাপে ধাপে</p>
          <h2 className="ld-reveal max-w-2xl text-[clamp(1.9rem,3.7vw,2.9rem)]">স্ক্যান থেকে কাগজ হাতে, পুরো ব্যাপারটা নিজে নিজেই চলে</h2>
          <div className="mt-11 grid items-start gap-[clamp(32px,6vw,90px)] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
            <div className="ld-toon ld-reveal" style={{ background: STEPS[activeStep].bg }}>
              <img src="/landing/printer.svg" width={680} height={590} alt="ফোন থেকে ফাইল উড়ে এসে প্রিন্টারে ছাপা হচ্ছে" className="block h-auto w-full" />
            </div>
            <ol ref={stepsRef} className="ld-steps">
              {STEPS.map((s, i) => {
                const Icon = s.icon;
                return (
                  <li key={s.title} className={`ld-step ${i <= activeStep ? 'ld-on' : ''}`} style={{ '--c': s.color }}>
                    <i><Icon className="h-[27px] w-[27px]" /></i>
                    <div>
                      <small className="text-[15px] font-semibold text-[#475a5c]">{`ধাপ ${['১', '২', '৩', '৪'][i]}`}</small>
                      <h3 className="text-[1.55rem]">{s.title}</h3>
                      <p className="mt-1 text-[#475a5c]">{s.text}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </section>

      {/* ---------- Film ---------- */}
      <section className="ld-band ld-film scroll-mt-20">
        <div className="ld-in ld-mid">
          <h2 className="ld-reveal text-[clamp(1.9rem,3.7vw,2.9rem)]">রাফির ইন্টারভিউ, আর একটা QR</h2>
          <p className="ld-lead ld-reveal">৩৮ সেকেন্ডের গল্প: তাড়াহুড়োর সকালে বাজারের দোকান থেকে সিভি প্রিন্ট।</p>
          <div ref={reelRef} className="ld-reel ld-reveal" id="reel">
            {playing ? (
              <iframe src="/landing/story3d.html" title="রাফির সিভি প্রিন্টের 3D গল্প" allowFullScreen />
            ) : (
              <>
                <img src="/landing/story.jpg" alt="বাজারের ফটোকপি দোকানের সামনে রাফি" loading="lazy" />
                <button type="button" className="ld-play" onClick={() => setPlaying(true)}>
                  <i><Play className="h-9 w-9 fill-current" style={{ marginLeft: 5 }} /></i>
                  গল্পটা দেখুন
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* ---------- Payment ---------- */}
      <section className="ld-band scroll-mt-20" id="pay" style={{ background: 'var(--mint)' }}>
        <div className="ld-in ld-mid">
          <p className="ld-kick ld-reveal">পেমেন্ট</p>
          <h2 className="ld-reveal text-[clamp(1.9rem,3.7vw,2.9rem)]">টাকা যেভাবেই আসুক, প্রিন্ট থেমে থাকে না</h2>
          <p className="ld-lead ld-reveal">বিকাশ merchant থাকুক বা শুধু নম্বর, দুই অবস্থাতেই সিস্টেম চলে। আপনি ঠিক করুন কোনটায় অটো চলবে, কোনটায় আপনার চোখ লাগবে।</p>

          <div className="mt-11 grid w-full gap-6 text-left lg:grid-cols-2">
            <div className="ld-card ld-glow ld-reveal grid content-start gap-5 p-[clamp(22px,3vw,38px)]" style={{ '--c': 'var(--pink)' }}>
              <span className="ld-tag" style={{ '--t': '#ffe1ed', '--k': '#a80f4b' }}>বিকাশ · অটো প্রিন্ট</span>
              <h3 className="text-[1.7rem]">পেমেন্ট হলেই মেশিন চলবে</h3>
              <Rail color="var(--pink)" labels={['পেমেন্ট', 'নিশ্চিত', 'প্রিন্ট শুরু']} icons={[Wallet, BadgeCheck, Printer]} active={Math.min(3, bkashN)} />
              <div style={{ '--c': 'var(--pink)' }}>
                <Ticks items={[
                  'Merchant checkout হলে callback দেখেই নিশ্চিত হয়',
                  'শুধু নম্বর থাকলে TranxID দেওয়ার পর অটো-প্রিন্ট চালু রাখতে পারেন',
                  'টাকা যায় সরাসরি আপনার বিকাশে, মাঝখানে কেউ নেই',
                ]} />
              </div>
            </div>

            <div className="ld-card ld-glow ld-reveal grid content-start gap-5 p-[clamp(22px,3vw,38px)]" style={{ '--c': '#c96f00' }}>
              <span className="ld-tag" style={{ '--t': '#ffeec4', '--k': '#8a4300' }}>ক্যাশ · আপনার approve</span>
              <h3 className="text-[1.7rem]">কাউন্টারে টাকা, আপনি সিদ্ধান্ত</h3>
              <Rail color="#c96f00" labels={['ক্যাশ', 'approve', 'প্রিন্ট শুরু']} icons={[HandCoins, BadgeCheck, Printer]} active={cashN} />
              <div style={{ '--c': '#c96f00' }}>
                <Ticks items={[
                  'গ্রাহক কাউন্টারে ক্যাশ দেবে, অর্ডার dashboard এ আসবে',
                  'এক ক্লিকে approve, সঙ্গে সঙ্গে প্রিন্ট কিউতে',
                  'সন্দেহ হলে reject ও করতে পারবেন, ফাইল মুছে যাবে',
                ]} />
              </div>
              <button type="button" className="ld-btn justify-self-start" style={{ background: '#9a4b00', minHeight: 46 }} onClick={onCashApprove}>
                {cashDone ? 'আবার দেখুন' : 'approve করে দেখুন'}
              </button>
            </div>
          </div>

          <p className="ld-reveal mt-[26px] flex items-center justify-center gap-2.5 font-semibold">
            <QrCode className="h-6 w-6 text-[#0b6f63]" />
            ব্যস্ত মেশিনে পরের অর্ডার লাইনে থাকে, দুই পেমেন্টেই একই কিউ।
          </p>
        </div>
      </section>

      {/* ---------- Features bento ---------- */}
      <section className="ld-band scroll-mt-20" id="feat">
        <div className="ld-in">
          <p className="ld-kick ld-reveal">সুবিধা</p>
          <h2 className="ld-reveal max-w-2xl text-[clamp(1.9rem,3.7vw,2.9rem)]">দোকানের রোজকার ঝামেলা কমাতেই এই ব্যবস্থা</h2>

          <div className="mt-11 grid gap-[22px] md:grid-cols-2 lg:grid-cols-6">
            <article className="ld-card ld-glow ld-reveal overflow-hidden p-[14px_14px_26px] lg:col-span-3">
              <div className="ld-v" style={{ '--g': '#ffe3e8' }} aria-hidden="true">
                <div className="ld-toast">
                  <BellRing className="h-6 w-6" />
                  <span>নতুন অর্ডার, ৫ পৃষ্ঠা<br />ক্যাশ নিতে হবে ৳১৫ (নমুনা)</span>
                </div>
              </div>
              <h3 className="mx-3 mt-5 mb-1 text-[1.35rem]">নতুন অর্ডারে অ্যালার্ট</h3>
              <p className="mx-3 text-[#475a5c]">Dashboard খোলা থাকলে শব্দ করে জানিয়ে দেয়, গ্রাহকের নাম, মোবাইল আর কত টাকা নিতে হবে সহ।</p>
            </article>

            <article className="ld-card ld-glow ld-reveal overflow-hidden p-[14px_14px_26px] lg:col-span-3">
              <div className="ld-v" style={{ '--g': '#cdf1e6' }} aria-hidden="true">
                <div className="ld-job" style={{ top: 26, '--j': 'linear-gradient(135deg,var(--coral),var(--amber),var(--violet))' }} />
                <div className="ld-mach" style={{ top: 22 }}>রঙিন</div>
                <div className="ld-job" style={{ top: 104, '--j': '#64716f', animationDelay: '-2s' }} />
                <div className="ld-mach" style={{ top: 100, background: '#4b5c5a' }}>সাদা-কালো</div>
              </div>
              <h3 className="mx-3 mt-5 mb-1 text-[1.35rem]">মেশিন চেনে সিস্টেম</h3>
              <p className="mx-3 text-[#475a5c]">রঙিন কাজ রঙিন প্রিন্টারে, সাদা-কালো কম খরচের মেশিনে। বন্ধ বা ব্যস্ত মেশিনে অর্ডার পাঠায় না।</p>
            </article>

            <article className="ld-card ld-glow ld-reveal overflow-hidden p-[14px_14px_26px] lg:col-span-2">
              <div className="ld-v" style={{ '--g': '#ffe9b8' }} aria-hidden="true">
                <div className="ld-qtokens"><b>১২</b><b>১৩</b><b>১৪</b><b>১৫</b><b>১৬</b></div>
                <span className="ld-qframe" />
              </div>
              <h3 className="mx-3 mt-5 mb-1 text-[1.35rem]">লাইভ লাইনের খবর</h3>
              <p className="mx-3 text-[#475a5c]">গ্রাহক নিজের টোকেন পেজে দেখে তার আগে কয়টা অর্ডার, প্রিন্ট শুরু হয়েছে কিনা। কাউন্টারে ভিড় কমে।</p>
            </article>

            <article className="ld-card ld-glow ld-reveal overflow-hidden p-[14px_14px_26px] lg:col-span-2">
              <div className="ld-v" style={{ '--g': '#d3f2dc' }} aria-hidden="true">
                <div className="ld-docgone">PDF</div>
                <div className="ld-can"><Trash2 className="h-6 w-6" /></div>
              </div>
              <h3 className="mx-3 mt-5 mb-1 text-[1.35rem]">ফাইল থাকে না</h3>
              <p className="mx-3 text-[#475a5c]">ছাপা শেষ মানেই ফাইল মুছে যায়, সর্বোচ্চ ২৪ ঘণ্টা রাখা হয়। ব্যক্তিগত কাগজ আপনার PC তে জমে না।</p>
            </article>

            <article className="ld-card ld-glow ld-reveal overflow-hidden p-[14px_14px_26px] lg:col-span-2">
              <div className="ld-v" style={{ '--g': '#dce8ff' }} aria-hidden="true">
                <div className="ld-bars">
                  {[42, 60, 50, 76, 94].map((hgt, i) => (
                    <u key={i} style={{ height: `${hgt}%`, animationDelay: `${i * 0.1}s` }} />
                  ))}
                </div>
              </div>
              <h3 className="mx-3 mt-5 mb-1 text-[1.35rem]">দিনের হিসাব সাজানো</h3>
              <p className="mx-3 text-[#475a5c]">কোন অর্ডারে কত এসেছে, ক্যাশে কত বাকি, dashboard এর overview তেই পরিষ্কার দেখা যায়।</p>
            </article>
          </div>
        </div>
      </section>

      {/* ---------- Studio ---------- */}
      <section className="ld-band scroll-mt-20" style={{ background: 'linear-gradient(120deg,#06302e,#0d4f47 60%,#12613f)', color: '#fff' }}>
        <div className="ld-in grid items-center gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div>
            <h2 className="ld-reveal text-[clamp(1.9rem,3.7vw,2.9rem)]" style={{ color: '#fff' }}>প্রিন্ট অর্ডারের পাশাপাশি স্টুডিওর কাজও এক জায়গায়</h2>
            <p className="ld-lead ld-reveal mt-3.5 mb-7" style={{ color: '#c9e5dc' }}>
              Passport ও stamp photo layout, এক শিটে অনেকজনের ছবি, certificate design আর photo/document editor। login করে dashboard থেকেই খুলতে পারবেন, আগের মতোই PC তেই সব হয়।
            </p>
            <div className="ld-reveal flex flex-wrap gap-3">
              <Link to="/login" className="ld-btn ld-btn-light">
                স্টুডিওসহ শুরু করুন <ArrowRight className="h-5 w-5" />
              </Link>
              <Link to="/guide" className="ld-btn ld-btn-outline-light">এজেন্ট সেটআপ গাইড</Link>
            </div>
          </div>
          <div className="ld-v ld-reveal" style={{ '--g': 'none', height: 330, overflow: 'visible' }} aria-hidden="true">
            <div className="ld-sheet">
              {Array.from({ length: 12 }, (_, i) => (
                <u key={i} style={{ animationDelay: `${i * 0.09}s` }} />
              ))}
            </div>
            <div className="ld-cert">
              <BadgeCheck className="h-6 w-6" />
              Certificate
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Pricing ---------- */}
      <section className="ld-band scroll-mt-20" id="cost">
        <div className="ld-in ld-mid">
          <p className="ld-kick ld-reveal">খরচ</p>
          <h2 className="ld-reveal text-[clamp(1.9rem,3.7vw,2.9rem)]">সোজাসাপ্টা দাম, লুকানো কিছু নেই</h2>
          <p className="ld-lead ld-reveal">প্রতি মেশিনের জন্য মাসিক ফি। অর্ডার যতই হোক, কমিশন এক টাকাও না। প্রথম ১৪ দিন ফ্রি, কার্ড লাগবে না।</p>

          <div className="mt-[54px] grid w-full max-w-[1060px] items-stretch gap-[22px] text-left lg:grid-cols-3">
            <div className="ld-card ld-glow ld-reveal flex flex-col gap-2 p-[32px_28px]" style={{ '--c': '#0b6f63' }}>
              <h3 className="text-xl">ট্রায়াল</h3>
              <div className="ld-num text-5xl font-extrabold leading-[1.15] whitespace-nowrap">৳০</div>
              <span>১৪ দিন · সব ফিচার</span>
              <div className="my-4" style={{ '--c': '#0b6f63' }}>
                <Ticks items={['QR দিয়ে অর্ডার নিন', 'ক্যাশ + বিকাশ নম্বর', 'একটা মেশিন পর্যন্ত']} />
              </div>
              <Link to="/login" className="ld-btn ld-btn-ghost mt-auto w-full">ফ্রি শুরু করুন</Link>
            </div>

            <div className="ld-card ld-glow ld-reveal relative flex flex-col gap-2 p-[32px_28px] lg:scale-[1.04]" style={{ '--c': '#5df2b0', background: 'var(--deep)', color: '#fff', borderColor: 'var(--deep)' }}>
              <span className="absolute -top-[17px] left-1/2 -translate-x-1/2 rounded-full px-4 py-1 text-[15px] font-semibold whitespace-nowrap" style={{ background: '#ffb21e', color: '#3a2100' }}>
                সবচেয়ে বেশি নেওয়া হয়
              </span>
              <h3 className="text-xl" style={{ color: '#fff' }}>দোকান · মাসিক</h3>
              <div className="ld-num text-5xl font-extrabold leading-[1.15] whitespace-nowrap">
                <CountUp n={300} /> <small className="text-base font-medium">/মেশিন/মাস</small>
              </div>
              <span>সীমাহীন অর্ডার · ০% কমিশন</span>
              <div className="my-4" style={{ '--c': '#5df2b0' }}>
                <Ticks items={['বিকাশ মার্চেন্ট + নম্বর দুটোই', 'অটো-প্রিন্ট ও ক্যাশ approve', 'QR পোস্টার ও সাউন্ড অ্যালার্ট', 'আয়ের হিসাব dashboard এ', 'স্টুডিও টুলস (photo, certificate, editor)']} />
              </div>
              <Link to="/login" className="ld-btn mt-auto w-full" style={{ background: '#5df2b0', color: 'var(--ink)' }}>১৪ দিন ফ্রি চালান</Link>
            </div>

            <div className="ld-card ld-glow ld-reveal flex flex-col gap-2 p-[32px_28px]" style={{ '--c': '#0b6f63' }}>
              <h3 className="text-xl">বার্ষিক</h3>
              <div className="ld-num text-5xl font-extrabold leading-[1.15] whitespace-nowrap">
                <CountUp n={3060} /> <small className="text-base font-medium">/বছর</small>
              </div>
              <span>১২ মাসের দামে ১৫% সাশ্রয়</span>
              <div className="my-4" style={{ '--c': '#0b6f63' }}>
                <Ticks items={['মাসিক প্যাকেজের সবকিছু', 'প্রতি মেশিনে একসাথে রিনিউ', 'অগ্রাধিকার সাপোর্ট']} />
              </div>
              <Link to="/login" className="ld-btn ld-btn-ghost mt-auto w-full">বার্ষিক নিন</Link>
            </div>
          </div>

          <p className="mt-[26px] font-semibold">অন্য দোকানকে আনলে রেফারেল বোনাসে পরের বিলে ছাড়, বিস্তারিত dashboard এ।</p>
        </div>
      </section>

      {/* ---------- FAQ ---------- */}
      <section className="ld-band scroll-mt-20" id="faq" style={{ background: 'var(--mint)' }}>
        <div className="ld-in grid gap-[clamp(24px,5vw,70px)] lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.5fr)]">
          <div>
            <p className="ld-kick ld-reveal">জিজ্ঞাসা</p>
            <h2 className="ld-reveal text-[clamp(1.9rem,3.7vw,2.9rem)]">দোকানদারদের সাধারণ প্রশ্ন</h2>
          </div>
          <div className="grid gap-3">
            {FAQS.map(([q, a], i) => (
              <div key={q} className={`ld-card ld-reveal ${openFaq === i ? 'ld-qa-open' : ''}`} style={{ boxShadow: 'none' }}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === i ? -1 : i)}
                  aria-expanded={openFaq === i}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 rounded-[26px] border-0 bg-transparent px-5 py-4 text-left text-[1.12rem] leading-[1.45] font-semibold"
                  style={{ color: 'inherit' }}
                >
                  {q}
                  <Plus className="ld-qa-icon" />
                </button>
                <div className="ld-qa-a"><p>{a}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- End CTA ---------- */}
      <section className="ld-band relative scroll-mt-20 overflow-clip text-white" id="start" style={{ background: 'linear-gradient(110deg,var(--teal),var(--green))' }}>
        <div className="ld-in relative grid items-center gap-[clamp(28px,6vw,90px)] lg:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <h2 className="ld-reveal text-[clamp(1.9rem,3.7vw,2.9rem)]" style={{ color: '#fff' }}>আজই দোকানটা সাজিয়ে ফেলুন, QR পোস্টার ছাপা হওয়ার আগেই সেটআপ শেষ</h2>
            <p className="ld-reveal my-3.5 mb-[26px] max-w-[52ch] text-[1.1rem]">
              লগইন করুন, দোকানের নাম-ঠিকানা বসান, প্রিন্টার যুক্ত করুন। দশ মিনিটের মধ্যে প্রথম অর্ডার আসতে পারে।
            </p>
            <Link to="/login" className="ld-btn ld-btn-light ld-reveal" style={{ minHeight: 58, fontSize: 18 }}>
              ফ্রি দোকান খুলুন <ArrowRight className="h-5 w-5" />
            </Link>
            <p className="mt-4 flex items-center gap-2.5 text-base font-medium">
              <ShieldCheck className="h-5 w-5 flex-none" />
              গ্রাহকের ফাইল প্রিন্টের পর মুছে যায়
            </p>
          </div>

          <div className="ld-poster ld-reveal justify-self-center lg:justify-self-end" aria-hidden="true">
            <span className="block px-3 py-3 text-white" style={{ background: 'var(--deep)' }}>প্রিন্ট করতে স্ক্যান করুন</span>
            <div ref={qrRef} className={`ld-qrbeam ${qrIn ? 'ld-qr-in' : ''}`}>
              <svg viewBox="0 0 21 21" fill="#06302e" className="block w-full">
                {QR_ROWS.flatMap((row, y) => [...row].map((c, x) => (
                  c === '1'
                    ? <rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} style={{ animationDelay: `${(x + y) * 28}ms` }} />
                    : null
                )))}
              </svg>
            </div>
            <b className="block px-3 pb-4">আপনার দোকানের নাম</b>
          </div>
        </div>
      </section>
    </div>
  );
}
