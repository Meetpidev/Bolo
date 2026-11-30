import React, { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mic, Languages, Brain, ArrowRight, Volume2, GraduationCap } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { t } from '../../lib/i18n.ts';
import { speakText, stopSpeaking } from '../../utils/speech.ts';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { LanguagePills } from '../../components/ui/Avatar.tsx';

export function LandingPage() {
  const navigate = useNavigate();
  const { language, setLanguage } = useAuth();

  useEffect(() => {
    speakText(t(language, 'landingSpeakPrompt'), language);
    return () => stopSpeaking();
  }, [language]);

  return (
    <div className="min-h-screen bolo-mist-bg flex flex-col">
      {/* Clean top bar */}
      <header className="w-full max-w-6xl mx-auto px-5 sm:px-8 py-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-full bg-[#0b3fd9] border-[1.5px] border-[#17181a] flex items-center justify-center text-white">
            <Mic className="w-5 h-5" />
          </div>
          <span className="text-xl font-extrabold tracking-tight text-[#17181a] whitespace-nowrap">
            {t(language, 'brand')}
          </span>
        </div>

        <button
          type="button"
          onClick={() => speakText(t(language, 'landingSpeakPrompt'), language)}
          aria-label={t(language, 'quizReplay')}
          className="min-h-[44px] min-w-[44px] rounded-full border-[1.5px] border-[#17181a] bg-white hover:bg-[#e0e9ff] flex items-center justify-center cursor-pointer transition-transform active:scale-95"
        >
          <Volume2 className="w-5 h-5 text-[#17181a]" />
        </button>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 pt-6 pb-16">
        {/* Hero Section */}
        <section className="max-w-4xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-[#17181a] bg-[#e0e9ff] px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-[#0b3fd9]">
            {t(language, 'landingBadge')}
          </div>

          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-[-0.03em] leading-[1.08] text-[#17181a]">
            {t(language, 'landingTitle')}
          </h1>

          <p className="text-lg sm:text-xl text-[#17181a]/75 max-w-2xl mx-auto leading-relaxed font-medium">
            {t(language, 'landingSubtitle')}
          </p>

          <div className="flex justify-center pt-1">
            <LanguagePills value={language} onChange={setLanguage} />
          </div>

          <div className="pt-2 flex justify-center">
            <Button
              variant="primary"
              size="student"
              onClick={() => navigate('/profiles')}
              className="text-lg px-9 min-h-[62px]"
            >
              {t(language, 'landingStart')}
              <ArrowRight className="w-5 h-5" />
            </Button>
          </div>
        </section>

        {/* Signature Wispr Flow-style Education Showcase Card */}
        <section className="max-w-3xl mx-auto mt-12">
          <Card surface="cream" padding="lg" className="space-y-5">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="inline-flex items-center gap-2.5">
                <div className="w-11 h-11 rounded-2xl bg-[#e0e9ff] border-[1.5px] border-[#17181a] flex items-center justify-center text-[#0b3fd9]">
                  <GraduationCap className="w-6 h-6" />
                </div>
                <span className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                  {t(language, 'showcaseLabel')}
                </span>
              </div>
              <span className="text-xs font-bold uppercase tracking-widest text-[#17181a]/60">
                हिन्दी · ગુજરાતી · मराठी · EN
              </span>
            </div>

            <p className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#17181a]">
              {t(language, 'showcaseExample')}
            </p>

            <div className="pt-4 border-t border-[#17181a]/15 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
              <span className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                {t(language, 'showcaseUnlocksLabel')}:
              </span>
              <span className="text-base sm:text-lg font-bold text-[#17181a]">
                {t(language, 'showcaseUnlocksText')}
              </span>
            </div>
          </Card>
        </section>

        {/* 3 Feature Cards */}
        <section className="max-w-5xl mx-auto mt-10 grid grid-cols-1 md:grid-cols-3 gap-5">
          <Card surface="white" padding="md" className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#e0e9ff] border-[1.5px] border-[#17181a] flex items-center justify-center text-[#0b3fd9]">
              <Mic className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-extrabold tracking-tight text-[#17181a]">{t(language, 'feat1Title')}</h2>
            <p className="text-sm sm:text-base text-[#17181a]/75 leading-relaxed">{t(language, 'feat1Body')}</p>
          </Card>

          <Card surface="white" padding="md" className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 border-[1.5px] border-[#17181a] flex items-center justify-center text-emerald-900">
              <Languages className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-extrabold tracking-tight text-[#17181a]">{t(language, 'feat2Title')}</h2>
            <p className="text-sm sm:text-base text-[#17181a]/75 leading-relaxed">{t(language, 'feat2Body')}</p>
          </Card>

          <Card surface="white" padding="md" className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 border-[1.5px] border-[#17181a] flex items-center justify-center text-amber-900">
              <Brain className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-extrabold tracking-tight text-[#17181a]">{t(language, 'feat3Title')}</h2>
            <p className="text-sm sm:text-base text-[#17181a]/75 leading-relaxed">{t(language, 'feat3Body')}</p>
          </Card>
        </section>
      </main>

      <footer className="w-full max-w-6xl mx-auto px-5 sm:px-8 pt-6 pb-24 border-t border-[#17181a]/10 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#17181a]/60">
        <span>Bolo · Voice-first oral tutor</span>
        <span aria-hidden="true" className="text-[#17181a]/30">•</span>
        <Link
          to="/admin/login"
          className="font-semibold text-[#17181a]/80 hover:text-[#0b3fd9] underline underline-offset-4"
        >
          {t(language, 'landingAdminLink')}
        </Link>
      </footer>
    </div>
  );
}
