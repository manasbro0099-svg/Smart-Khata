import React, { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  FileText,
  Globe,
  QrCode,
  ShieldCheck,
  ShoppingBasket,
  Store,
  Users,
} from 'lucide-react';
import { PWAInstallButton } from '@/src/components/PWAControls';
import { translations } from '@/src/i18n/translations';
import type { AccountType, Language } from '@/src/types/khata';

interface LandingPageProps {
  lang: Language;
  onToggleLang: () => void;
  onOpenAuth: (mode: 'login' | 'signup', preferredRole?: AccountType) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  lang,
  onToggleLang,
  onOpenAuth,
}) => {
  const t = translations[lang];
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [shopImgFailed, setShopImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#0B1220] text-slate-100">
      {/* Top Bar Contract: Brand — 4 nav links — 1 primary action */}
      <header className="sticky top-0 z-40 bg-[#0B1220]/90 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <img
              src="/icon.svg"
              alt="Smart Khata"
              className="w-8 h-8 rounded-lg shrink-0"
            />
            <span className="font-display text-lg font-bold tracking-tight text-white">
              {t.brand}
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a href="#features" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t.navFeatures}
            </a>
            <a href="#how-it-works" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t.navHowItWorks}
            </a>
            <a href="#benefits" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              {t.navBenefits}
            </a>
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-400" />
              <span>{t.switchLang}</span>
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hidden sm:inline-flex px-3.5 py-2 text-xs font-semibold text-slate-200 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.loginBtn}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup', 'family')}
              className="px-4 py-2 text-xs font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.signupBtn}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="max-w-7xl mx-auto px-5 sm:px-8 pt-14 pb-20 lg:pt-20 lg:pb-24">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-xs font-semibold tracking-wide text-emerald-400">
              {lang === 'hi'
                ? 'पारिवारिक वित्त · डिजिटल किराना ऑर्डर · सुरक्षित QR शेयरिंग'
                : 'Family Finance · Digital Grocery Orders · Encrypted QR Sharing'}
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-extrabold leading-[1.08] tracking-tight text-white [text-wrap:balance]">
              {lang === 'hi'
                ? 'आपके परिवार का डिजिटल वित्त और किराना साथी।'
                : "Your Family's Digital Finance & Grocery Companion."}
            </h1>
            <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
              {lang === 'hi'
                ? 'घर के मासिक खर्च, आय और उधार का हिसाब रखें। डिजिटल किराना सूची बनाकर सुरक्षित QR कोड से स्थानीय दुकानदार को भेजें—हर भुगतान अपने आप आपके खाते में जुड़ता है।'
                : 'Track household income, expenses, and Udhar alongside reusable grocery lists. Share orders with local shopkeepers using single-use encrypted QR codes and automatically log verified bills.'}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onOpenAuth('signup', 'family')}
                className="inline-flex items-center gap-2 px-6 py-3 bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-sm font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>{lang === 'hi' ? 'परिवार खाता शुरू करें' : 'Start Family Workspace'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('signup', 'shopkeeper')}
                className="inline-flex items-center gap-2 px-5 py-3 bg-white/5 hover:bg-white/10 border border-white/15 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Store className="w-4 h-4 text-emerald-400" />
                <span>{lang === 'hi' ? 'दुकानदार पंजीकरण' : 'Register as Shopkeeper'}</span>
              </button>
            </div>

            <div className="pt-4 border-t border-white/10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-400">
              <span>{lang === 'hi' ? 'INR (₹) खाताबही' : 'INR (₹) Ledger'}</span>
              <span>·</span>
              <span>{lang === 'hi' ? 'Razorpay व कैश ऑन डिलीवरी' : 'Razorpay & Cash on Delivery'}</span>
              <span>·</span>
              <span>{lang === 'hi' ? 'English एवं हिन्दी' : 'English & Hindi'}</span>
            </div>
          </div>

          <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-white/10 min-h-[300px] lg:min-h-[440px]">
            {!heroImgFailed ? (
              <img
                src="/src/assets/images/smart_khata_hero_1797978024688.jpg"
                alt="Smart Khata tablet showing emerald green ledger lines beside fresh groceries"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#111C32] via-[#0B1220] to-emerald-950/60 flex items-center justify-center">
                <BookOpen className="w-16 h-16 text-emerald-400/50" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B1220]/70 via-transparent to-transparent" />
          </div>
        </div>
      </section>

      {/* Connected Metrics Strip */}
      <section className="border-y border-white/10 bg-[#0E1729]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-8 grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <div className="font-mono-num text-2xl sm:text-3xl font-bold text-white">3</div>
            <div className="text-xs text-slate-400 mt-1">
              {lang === 'hi' ? 'भूमिका आधारित डैशबोर्ड (परिवार, दुकानदार, एडमिन)' : 'Role-isolated dashboards (Family, Shopkeeper, Admin)'}
            </div>
          </div>
          <div>
            <div className="font-mono-num text-2xl sm:text-3xl font-bold text-emerald-400">SHA-256</div>
            <div className="text-xs text-slate-400 mt-1">
              {lang === 'hi' ? 'एन्क्रिप्टेड एकल-उपयोग ऑर्डर कोड' : 'Hashed single-use QR order sharing codes'}
            </div>
          </div>
          <div>
            <div className="font-mono-num text-2xl sm:text-3xl font-bold text-white">12</div>
            <div className="text-xs text-slate-400 mt-1">
              {lang === 'hi' ? 'लाइव ऑर्डर ट्रैकिंग चरण' : 'Real-time order approval & delivery statuses'}
            </div>
          </div>
          <div>
            <div className="font-mono-num text-2xl sm:text-3xl font-bold text-emerald-400">0</div>
            <div className="text-xs text-slate-400 mt-1">
              {lang === 'hi' ? 'डुप्लीकेट खर्च प्रविष्टियाँ' : 'Duplicate auto-expense entries via deterministic IDs'}
            </div>
          </div>
        </div>
      </section>

      {/* Features (Asymmetric Bento) */}
      <section id="features" className="bg-slate-50 text-slate-900 py-20">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-12">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold text-emerald-700">
              {lang === 'hi' ? 'प्लेटफ़ॉर्म क्षमताएँ' : 'Platform Capabilities'}
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              {lang === 'hi'
                ? 'घर के बजट से लेकर किराना बिल तक, हर कदम जुड़ा हुआ है।'
                : 'Built to connect household budgeting directly with local grocery bills.'}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            <div className="md:col-span-7 bg-white border border-slate-200 rounded-2xl p-8 space-y-4">
              <BarChart3 className="w-6 h-6 text-emerald-600" />
              <h3 className="font-display text-xl font-bold text-slate-900">
                {lang === 'hi' ? '01. पारिवारिक वित्त और बजट प्रबंधन' : '01. Shared Family Finance & Analytics'}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed max-w-xl">
                {lang === 'hi'
                  ? 'मासिक आय, खर्च, नकद, UPI और उधार का पूरा रिकॉर्ड रखें। परिवार स्वामी सदस्यों को आमंत्रित कर सकते हैं और अनुमतियाँ तय कर सकते हैं।'
                  : 'Track monthly income, expenses, cash vs UPI spend, category charts, and Udhar party balances. Owners invite family members and enforce role permissions securely.'}
              </p>
            </div>

            <div className="md:col-span-5 bg-[#0B1220] text-white border border-slate-800 rounded-2xl p-8 space-y-4">
              <QrCode className="w-6 h-6 text-emerald-400" />
              <h3 className="font-display text-xl font-bold">
                {lang === 'hi' ? '02. एन्क्रिप्टेड QR और कोड शेयरिंग' : '02. Cryptographic QR Order Sharing'}
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                {lang === 'hi'
                  ? 'हर ऑर्डर के लिए अस्थायी एकल-उपयोग कोड बनता है। दुकानदार केवल उसी ऑर्डर को देख सकता है, आपके परिवार के वित्त को नहीं।'
                  : 'Backend-generated single-use codes are hashed with SHA-256 and expire automatically. Shopkeepers only unlock the specific order shared with them.'}
              </p>
            </div>

            <div className="md:col-span-5 bg-white border border-slate-200 rounded-2xl p-8 space-y-4">
              <ShoppingBasket className="w-6 h-6 text-emerald-600" />
              <h3 className="font-display text-xl font-bold text-slate-900">
                {lang === 'hi' ? '03. डिजिटल किराना सूची' : '03. Reusable Digital Grocery Lists'}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {lang === 'hi'
                  ? 'कई किराना सूचियाँ बनाएँ, पिछली सूची दोहराएँ, पसंदीदा सामान चुनें और kg, gram, litre, ml, packet, piece या dozen इकाइयाँ सेट करें।'
                  : 'Manage multiple lists with favourite products, search, categories, duplication, preferred shops, and units including kg, gram, litre, ml, packet, piece, and dozen.'}
              </p>
            </div>

            <div className="md:col-span-7 bg-white border border-slate-200 rounded-2xl p-8 space-y-4">
              <FileText className="w-6 h-6 text-emerald-600" />
              <h3 className="font-display text-xl font-bold text-slate-900">
                {lang === 'hi' ? '04. कोटेशन, भुगतान, इनवॉइस और स्वतः खर्च' : '04. Quotes, Payments, PDF Invoices & Auto-Expense'}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed max-w-xl">
                {lang === 'hi'
                  ? 'दुकानदार उपलब्धता व कीमतों का कोटेशन भेजते हैं। परिवार की मंज़ूरी के बाद Razorpay या COD भुगतान सत्यापित होते ही PDF इनवॉइस बनता है और खर्च स्वतः जुड़ता है।'
                  : 'Shopkeepers price each item and suggest alternatives. Once the family approves, verified Razorpay or Cash on Delivery payments generate a PDF invoice and automatically record the household expense once.'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How it Works */}
      <section id="how-it-works" className="bg-white text-slate-900 border-t border-slate-200 py-20">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-12">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold text-emerald-700">
              {lang === 'hi' ? 'कार्यप्रणाली' : 'Workflow'}
            </p>
            <h2 className="font-display text-3xl font-bold tracking-tight">
              {lang === 'hi' ? 'किराना सूची से स्वतः खाते में दर्ज खर्च तक 4 चरण' : 'Four clear steps from grocery list to synced expense'}
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 border-t border-slate-200 pt-8">
            {[
              {
                num: '01',
                title: lang === 'hi' ? 'सूची बनाएँ और कोड जनरेट करें' : 'Create List & Generate Code',
                desc: lang === 'hi' ? 'राशन के सामान जोड़ें और अस्थायी QR कोड प्राप्त करें।' : 'Build your household grocery list and generate an expiring QR code.',
              },
              {
                num: '02',
                title: lang === 'hi' ? 'दुकानदार स्कैन व कोटेशन' : 'Shopkeeper Scans & Quotes',
                desc: lang === 'hi' ? 'दुकानदार कोड स्कैन कर कीमत, उपलब्धता और विकल्प भेजता है।' : 'The shopkeeper redeems the code, enters actual prices, and suggests alternatives.',
              },
              {
                num: '03',
                title: lang === 'hi' ? 'परिवार की मंज़ूरी व भुगतान' : 'Family Approval & Payment',
                desc: lang === 'hi' ? 'विकल्प स्वीकार करें और COD या Razorpay चुनें।' : 'Review the itemized quote, accept or reject alternatives, and pick COD or Razorpay.',
              },
              {
                num: '04',
                title: lang === 'hi' ? 'इनवॉइस व स्वतः खर्च' : 'Invoice & Auto-Expense',
                desc: lang === 'hi' ? 'सत्यापित भुगतान तुरंत मासिक खर्च और PDF इनवॉइस में जुड़ता है।' : 'Verified payment creates a PDF invoice and one expense entry inside your Khata.',
              },
            ].map((step) => (
              <div key={step.num} className="space-y-2.5">
                <div className="font-mono-num text-sm font-bold text-emerald-700">{step.num}.</div>
                <h3 className="font-display text-base font-bold text-slate-900">{step.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Family & Shopkeeper Benefits Split */}
      <section id="benefits" className="bg-slate-50 text-slate-900 border-t border-slate-200 py-20">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 grid lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-slate-200 min-h-[300px]">
            {!shopImgFailed ? (
              <img
                src="/src/assets/images/smart_khata_shopkeeper_1797978022279.jpg"
                alt="Organized local Indian kirana grocery store"
                referrerPolicy="no-referrer"
                onError={() => setShopImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-slate-200 flex items-center justify-center">
                <Store className="w-12 h-12 text-slate-500" />
              </div>
            )}
          </div>

          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-7 space-y-3">
              <div className="flex items-center gap-2 text-emerald-700 font-semibold text-sm">
                <Users className="w-4 h-4" />
                <span>{lang === 'hi' ? 'परिवारों के लिए' : 'For Households'}</span>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                {lang === 'hi'
                  ? 'पूर्ण वित्तीय गोपनीयता, परिवार सदस्यों के लिए भूमिका नियंत्रण, सटीक किराना बजट और हर ऑर्डर की डिजिटल रसीद।'
                  : 'Complete financial privacy, role-based member permissions, itemized price transparency before paying, and automatic expense tracking.'}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-7 space-y-3">
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                <Store className="w-4 h-4 text-emerald-700" />
                <span>{lang === 'hi' ? 'स्थानीय दुकानदारों के लिए' : 'For Local Shopkeepers'}</span>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                {lang === 'hi'
                  ? 'कागज़ की पर्चियों से मुक्ति—सीधे स्कैन करें, तुरंत कोटेशन भेजें, ऑर्डर की तैयारी से डिलीवरी तक अपडेट करें और डिजिटल इनवॉइस बनाएँ।'
                  : 'Replace handwritten slips with QR code order intake, fast itemized quoting, status tracking from preparing to delivered, and COD/Razorpay collection logs.'}
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onOpenAuth('signup', 'family')}
                className="px-5 py-2.5 bg-[#0B1220] hover:bg-slate-800 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                {lang === 'hi' ? 'परिवार खाता बनाएँ' : 'Create Family Account'}
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="px-5 py-2.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-900 text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                {t.loginBtn}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-[#0B1220] border-t border-white/10 py-10 px-5 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>
              {t.brand} — {t.tagline}
            </span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              {t.loginBtn}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('signup', 'shopkeeper')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              {lang === 'hi' ? 'दुकानदार लॉगिन' : 'Shopkeeper Portal'}
            </button>
            <button
              type="button"
              onClick={onToggleLang}
              className="hover:text-white transition-colors cursor-pointer"
            >
              {t.switchLang}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
