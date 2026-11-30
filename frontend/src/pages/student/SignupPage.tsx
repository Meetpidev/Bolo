import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Mic, Volume2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest, ApiError } from '../../lib/api.ts';
import { getDeviceId } from '../../lib/device.ts';
import { getLocalizedName, t } from '../../lib/i18n.ts';
import { speakText, stopSpeaking } from '../../utils/speech.ts';
import type { AvatarKey, StandardItem, StudentProfile } from '../../types.ts';
import { AVATAR_OPTIONS, LanguagePills } from '../../components/ui/Avatar.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { PinPad } from '../../components/ui/PinPad.tsx';

export function SignupPage() {
  const navigate = useNavigate();
  const { language, setLanguage, setStudentSession } = useAuth();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState('');
  const [confirmingName, setConfirmingName] = useState(false);
  const [avatar, setAvatar] = useState<AvatarKey>('sprout');
  const [standards, setStandards] = useState<StandardItem[]>([]);
  const [standardId, setStandardId] = useState('');
  const [standardsLoading, setStandardsLoading] = useState(true);
  const [standardsError, setStandardsError] = useState('');
  const [pin, setPin] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const nameInputRef = useRef<HTMLInputElement>(null);

  const loadStandards = useCallback(async () => {
    setStandardsLoading(true);
    setStandardsError('');
    try {
      const res = await apiRequest<{ standards: StandardItem[] }>('/api/standards');
      setStandards(res.standards);
      if (res.standards[0]) setStandardId((current) => current || res.standards[0].id);
      else setStandardsError('No classes are available. Publish classes in the admin panel and try again.');
    } catch {
      setStandards([]);
      setStandardsError(
        'Could not load classes. Check that the Netlify API function is deployed and DATABASE_URL and JWT_SECRET are configured.'
      );
    } finally {
      setStandardsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStandards();
  }, [loadStandards]);

  useEffect(() => {
    if (step === 1 && !confirmingName) {
      speakText(t(language, 'signupStep1Speak'), language);
      setTimeout(() => nameInputRef.current?.focus(), 100);
    } else if (step === 1 && confirmingName) {
      speakText(t(language, 'signupConfirmPrompt', { name: name.trim() }), language);
    } else if (step === 2) {
      speakText(t(language, 'signupStep2Speak'), language);
    } else if (step === 3) {
      speakText(t(language, 'signupStep3Speak'), language);
    }
    return () => stopSpeaking();
  }, [step, confirmingName, language]);

  const handlePinComplete = async (completedPin: string) => {
    setSaving(true);
    setError('');
    try {
      const res = await apiRequest<{ token: string; profile: StudentProfile }>('/api/auth/signup', {
        method: 'POST',
        body: {
          deviceId: getDeviceId(),
          name: name.trim(),
          avatar,
          standardId,
          language,
          pin: completedPin,
        },
      });
      setStudentSession(res.token, res.profile);
      navigate('/home');
    } catch (err) {
      setSaving(false);
      setPin('');
      setError(err instanceof ApiError ? err.message : 'Could not create profile');
    }
  };

  return (
    <div className="min-h-screen bolo-mist-bg px-5 sm:px-8 py-6">
      <div className="max-w-xl mx-auto space-y-6">
        {/* Top Bar */}
        <div className="flex items-center justify-between">
          <Button
            variant="outline"
            size="admin"
            onClick={() => {
              if (step === 1 && confirmingName) {
                setConfirmingName(false);
              } else if (step > 1) {
                setStep((s) => (s - 1) as 1 | 2 | 3);
              } else {
                navigate('/profiles');
              }
            }}
          >
            <ArrowLeft className="w-4 h-4" />
            {t(language, 'back')}
          </Button>
          <span className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9] tabular-nums">
            {step} / 3
          </span>
        </div>

        <div className="flex justify-center">
          <LanguagePills value={language} onChange={setLanguage} compact />
        </div>

        {/* Step 1: Dictated Name + Confirm */}
        {step === 1 && (
          <Card surface="cream" padding="lg" className="space-y-6">
            <div className="flex items-start justify-between gap-3">
              <h1 className="text-3xl font-extrabold tracking-tight text-[#17181a]">
                {confirmingName
                  ? t(language, 'signupConfirmPrompt', { name: name.trim() })
                  : t(language, 'signupStep1Title')}
              </h1>
              <button
                type="button"
                onClick={() =>
                  speakText(
                    confirmingName
                      ? t(language, 'signupConfirmPrompt', { name: name.trim() })
                      : t(language, 'signupStep1Speak'),
                    language
                  )
                }
                aria-label={t(language, 'quizReplay')}
                className="min-h-[48px] min-w-[48px] rounded-full border-[1.5px] border-[#17181a] bg-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Volume2 className="w-5 h-5" />
              </button>
            </div>

            {!confirmingName ? (
              <div className="space-y-4">
                <div className="relative">
                  <input
                    ref={nameInputRef}
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && name.trim()) {
                        setConfirmingName(true);
                      }
                    }}
                    placeholder={t(language, 'signupNamePlaceholder')}
                    maxLength={60}
                    autoFocus
                    className="w-full min-h-[64px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-5 pr-14 text-2xl font-bold text-[#17181a] focus:outline-none focus:ring-2 focus:ring-[#0b3fd9]"
                  />
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-[#e0e9ff] border border-[#17181a] flex items-center justify-center text-[#0b3fd9] bolo-mic-pulse">
                    <Mic className="w-5 h-5" />
                  </div>
                </div>
                <Button
                  variant="brand"
                  size="student"
                  fullWidth
                  disabled={!name.trim()}
                  onClick={() => setConfirmingName(true)}
                >
                  {t(language, 'next')}
                </Button>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="rounded-2xl border-[1.5px] border-[#17181a] bg-white px-5 py-6 text-center text-3xl font-extrabold text-[#0b3fd9]">
                  {name.trim()}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Button
                    variant="outline"
                    size="student"
                    onClick={() => {
                      setConfirmingName(false);
                      setName('');
                    }}
                  >
                    <X className="w-5 h-5" />
                    {t(language, 'no')}
                  </Button>
                  <Button variant="brand" size="student" onClick={() => setStep(2)}>
                    <Check className="w-5 h-5" />
                    {t(language, 'yes')}
                  </Button>
                </div>
              </div>
            )}
          </Card>
        )}

        {/* Step 2: Avatar + DB Standard */}
        {step === 2 && (
          <Card surface="cream" padding="lg" className="space-y-6">
            <h1 className="text-3xl font-extrabold tracking-tight text-[#17181a]">
              {t(language, 'signupStep2Title')}
            </h1>

            <div className="space-y-2.5">
              <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                {t(language, 'pickAvatar')}
              </p>
              <div className="grid grid-cols-3 gap-3">
                {AVATAR_OPTIONS.map((opt) => {
                  const Icon = opt.Icon;
                  const active = avatar === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setAvatar(opt.key)}
                      aria-label={opt.label}
                      aria-pressed={active}
                      className={`rounded-2xl border-[1.5px] border-[#17181a] p-4 flex items-center justify-center transition-transform active:scale-95 cursor-pointer ${
                        active ? 'bg-[#0b3fd9] ring-2 ring-[#0b3fd9] ring-offset-2 ring-offset-[#fffde8]' : 'bg-white hover:bg-[#e0e9ff]'
                      }`}
                    >
                      <div
                        className={`w-14 h-14 rounded-full border-[1.5px] border-[#17181a] ${opt.bg} ${opt.iconColor} flex items-center justify-center`}
                      >
                        <Icon className="w-7 h-7" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                {t(language, 'pickStandard')}
              </p>
              <div className="grid grid-cols-2 gap-3">
                {standards.map((std) => {
                  const active = standardId === std.id;
                  return (
                    <button
                      key={std.id}
                      type="button"
                      onClick={() => setStandardId(std.id)}
                      aria-pressed={active}
                      className={`min-h-[56px] rounded-2xl border-[1.5px] border-[#17181a] px-4 py-3 text-base font-extrabold transition-transform active:scale-[0.97] cursor-pointer ${
                        active ? 'bg-[#0b3fd9] text-white' : 'bg-white text-[#17181a] hover:bg-[#e0e9ff]'
                      }`}
                    >
                      {getLocalizedName(std, language)}
                    </button>
                  );
                })}
              </div>
              {standardsLoading && (
                <p role="status" className="text-sm font-bold text-[#17181a]/70">
                  Loading classes…
                </p>
              )}
              {standardsError && (
                <div role="alert" className="space-y-2 rounded-xl bg-rose-50 p-3 text-sm font-bold text-rose-900">
                  <p>{standardsError}</p>
                  <button type="button" onClick={() => void loadStandards()} className="underline underline-offset-2">
                    Retry
                  </button>
                </div>
              )}
            </div>

            <Button variant="primary" size="student" fullWidth disabled={!standardId} onClick={() => setStep(3)}>
              {t(language, 'next')}
            </Button>
          </Card>
        )}

        {/* Step 3: 4-Digit PIN */}
        {step === 3 && (
          <Card surface="cream" padding="lg" className="space-y-6 text-center">
            <h1 className="text-3xl font-extrabold tracking-tight text-[#17181a]">
              {t(language, 'signupStep3Title')}
            </h1>
            {error && (
              <div className="rounded-2xl border-[1.5px] border-rose-700 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-900">
                {error}
              </div>
            )}
            <PinPad value={pin} onChange={setPin} onComplete={handlePinComplete} disabled={saving} />
            {saving && <p className="text-sm font-bold text-[#0b3fd9]">{t(language, 'creatingAccount')}</p>}
          </Card>
        )}
      </div>
    </div>
  );
}
