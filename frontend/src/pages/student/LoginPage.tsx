import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Lock, Volume2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest, ApiError } from '../../lib/api.ts';
import { getLocalizedName, t } from '../../lib/i18n.ts';
import { speakText, stopSpeaking } from '../../utils/speech.ts';
import type { StudentProfile } from '../../types.ts';
import { Avatar, LanguagePills } from '../../components/ui/Avatar.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { PinPad } from '../../components/ui/PinPad.tsx';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { language, setLanguage, setStudentSession } = useAuth();

  const profile = (location.state as { profile?: StudentProfile } | null)?.profile;

  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lockSeconds, setLockSeconds] = useState(0);

  useEffect(() => {
    if (!profile) {
      navigate('/profiles', { replace: true });
      return;
    }
    speakText(t(language, 'loginSpeak', { name: profile.name }), language);
    return () => stopSpeaking();
  }, [profile, language, navigate]);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const id = setInterval(() => {
      setLockSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [lockSeconds]);

  if (!profile) return null;

  const handlePinComplete = async (enteredPin: string) => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await apiRequest<{ token: string; profile: StudentProfile }>('/api/auth/login', {
        method: 'POST',
        body: { profileId: profile.id, pin: enteredPin },
      });
      const syncedProfile = { ...res.profile, language };
      setStudentSession(res.token, syncedProfile);
      if (res.profile.language !== language) {
        apiRequest('/api/auth/me', {
          method: 'PATCH',
          token: res.token,
          body: { language },
        }).catch(() => {});
      }
      navigate('/home');
    } catch (err) {
      setPin('');
      if (err instanceof ApiError && err.status === 423) {
        const secs = Number(err.data.remainingSeconds) || 60;
        setLockSeconds(secs);
        setErrorMsg('');
        speakText(t(language, 'lockedSpeak'), language);
      } else if (err instanceof ApiError && err.status === 401) {
        const left = Number(err.data.attemptsRemaining) || 1;
        setErrorMsg(t(language, 'wrongPin', { left }));
        speakText(t(language, 'wrongPinSpeak'), language);
      } else {
        setErrorMsg(t(language, 'wrongPinSpeak'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bolo-mist-bg px-5 sm:px-8 py-6">
      <div className="max-w-md mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Button variant="outline" size="admin" onClick={() => navigate('/profiles')}>
            <ArrowLeft className="w-4 h-4" />
            {t(language, 'back')}
          </Button>
          <button
            type="button"
            onClick={() => speakText(t(language, 'loginSpeak', { name: profile.name }), language)}
            aria-label={t(language, 'quizReplay')}
            className="min-h-[48px] min-w-[48px] rounded-full border-[1.5px] border-[#17181a] bg-white flex items-center justify-center cursor-pointer"
          >
            <Volume2 className="w-5 h-5" />
          </button>
        </div>

        <div className="flex justify-center">
          <LanguagePills value={language} onChange={setLanguage} compact />
        </div>

        <Card surface="cream" padding="lg" className="space-y-6 text-center">
          <div className="flex flex-col items-center gap-2">
            <Avatar avatar={profile.avatar} size="xl" />
            <h1 className="text-2xl font-extrabold text-[#17181a]">{profile.name}</h1>
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
              {getLocalizedName(profile.standard, language)}
            </p>
            <p className="text-base font-bold text-[#17181a]/80 pt-1">{t(language, 'loginTitle')}</p>
          </div>

          {lockSeconds > 0 && (
            <div className="rounded-2xl border-[1.5px] border-rose-700 bg-rose-50 px-4 py-4 flex items-center justify-center gap-2.5 text-rose-900 font-extrabold tabular-nums">
              <Lock className="w-5 h-5 shrink-0" />
              <span>{t(language, 'lockedMsg', { seconds: lockSeconds })}</span>
            </div>
          )}

          {errorMsg && lockSeconds === 0 && (
            <div className="rounded-2xl border-[1.5px] border-amber-700 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-950">
              {errorMsg}
            </div>
          )}

          <PinPad
            value={pin}
            onChange={setPin}
            onComplete={handlePinComplete}
            disabled={submitting || lockSeconds > 0}
          />

          <div className="pt-2">
            <button
              type="button"
              onClick={() => navigate('/forgot-pin')}
              className="text-sm font-bold text-[#0b3fd9] hover:underline underline-offset-4 cursor-pointer min-h-[44px] px-4"
            >
              {t(language, 'forgotPin')}
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}
