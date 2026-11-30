import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Mic, Volume2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest, ApiError } from '../../lib/api.ts';
import { getLocalizedName, t } from '../../lib/i18n.ts';
import { speakText, stopSpeaking } from '../../utils/speech.ts';
import type { StandardItem, StudentProfile } from '../../types.ts';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { PinPad } from '../../components/ui/PinPad.tsx';

export function ForgotPinPage() {
  const navigate = useNavigate();
  const { language, setStudentSession } = useAuth();

  const [standards, setStandards] = useState<StandardItem[]>([]);
  const [standardsLoading, setStandardsLoading] = useState(true);
  const [standardsError, setStandardsError] = useState('');
  const [name, setName] = useState('');
  const [standardId, setStandardId] = useState('');
  const [step, setStep] = useState<1 | 2>(1);
  const [newPin, setNewPin] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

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
    speakText(t(language, step === 1 ? 'forgotSpeak' : 'forgotStep2Speak'), language);
    return () => stopSpeaking();
  }, [step, language]);

  const handlePinComplete = async (pin: string) => {
    setSaving(true);
    setError('');
    try {
      const res = await apiRequest<{ token: string; profile: StudentProfile }>('/api/auth/forgot-pin', {
        method: 'POST',
        body: { name: name.trim(), standardId, newPin: pin },
      });
      setStudentSession(res.token, res.profile);
      navigate('/home');
    } catch (err) {
      setSaving(false);
      setNewPin('');
      if (err instanceof ApiError && err.status === 404) {
        setStep(1);
        setError(t(language, 'forgotNotFound'));
      } else {
        setError(t(language, 'forgotNotFound'));
      }
    }
  };

  return (
    <div className="min-h-screen bolo-mist-bg px-5 sm:px-8 py-6">
      <div className="max-w-md mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Button variant="outline" size="admin" onClick={() => (step === 2 ? setStep(1) : navigate('/profiles'))}>
            <ArrowLeft className="w-4 h-4" />
            {t(language, 'back')}
          </Button>
          <button
            type="button"
            onClick={() => speakText(t(language, step === 1 ? 'forgotSpeak' : 'forgotStep2Speak'), language)}
            aria-label={t(language, 'quizReplay')}
            className="min-h-[48px] min-w-[48px] rounded-full border-[1.5px] border-[#17181a] bg-white flex items-center justify-center cursor-pointer"
          >
            <Volume2 className="w-5 h-5" />
          </button>
        </div>

        <Card surface="cream" padding="lg" className="space-y-6">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#17181a]">
            {t(language, step === 1 ? 'forgotTitle' : 'forgotStep2Title')}
          </h1>

          {error && (
            <div className="rounded-2xl border-[1.5px] border-rose-700 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-900">
              {error}
            </div>
          )}

          {step === 1 ? (
            <div className="space-y-5">
              <div className="relative">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t(language, 'signupNamePlaceholder')}
                  autoFocus
                  className="w-full min-h-[58px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-4 pr-12 text-xl font-bold focus:outline-none focus:ring-2 focus:ring-[#0b3fd9]"
                />
                <Mic className="w-5 h-5 text-[#0b3fd9] absolute right-4 top-1/2 -translate-y-1/2" />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                  {t(language, 'pickStandard')}
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {standards.map((std) => {
                    const active = standardId === std.id;
                    return (
                      <button
                        key={std.id}
                        type="button"
                        onClick={() => setStandardId(std.id)}
                        className={`min-h-[52px] rounded-2xl border-[1.5px] border-[#17181a] px-3 py-2 text-sm font-extrabold cursor-pointer ${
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

              <Button
                variant="brand"
                size="student"
                fullWidth
                disabled={!name.trim() || !standardId}
                onClick={() => {
                  setError('');
                  setStep(2);
                }}
              >
                {t(language, 'next')}
              </Button>
            </div>
          ) : (
            <PinPad value={newPin} onChange={setNewPin} onComplete={handlePinComplete} disabled={saving} />
          )}
        </Card>
      </div>
    </div>
  );
}
