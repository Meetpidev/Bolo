import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, UserRound, Volume2, Flame } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import { getDeviceId } from '../../lib/device.ts';
import { getLocalizedName, t } from '../../lib/i18n.ts';
import { speakText, stopSpeaking } from '../../utils/speech.ts';
import type { StudentProfile } from '../../types.ts';
import { Avatar, LanguagePills } from '../../components/ui/Avatar.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';

export function ProfilesPage() {
  const navigate = useNavigate();
  const { language, setLanguage, setStudentSession } = useAuth();
  const [profiles, setProfiles] = useState<StudentProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [guestLoading, setGuestLoading] = useState(false);
  const [profilesError, setProfilesError] = useState('');
  const [guestError, setGuestError] = useState('');

  useEffect(() => {
    speakText(t(language, 'whoIsLearningSpeak'), language);
    return () => stopSpeaking();
  }, [language]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<{ profiles: StudentProfile[] }>(`/api/auth/profiles?deviceId=${encodeURIComponent(getDeviceId())}`)
      .then((res) => {
        if (active) {
          setProfiles(res.profiles);
          setProfilesError('');
        }
      })
      .catch(() => {
        if (active) {
          setProfiles([]);
          setProfilesError(
            'Could not load profiles. Check that the Netlify API function is deployed and DATABASE_URL and JWT_SECRET are configured.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleGuest = async () => {
    setGuestLoading(true);
    setGuestError('');
    try {
      const res = await apiRequest<{ token: string; profile: StudentProfile }>('/api/auth/guest', {
        method: 'POST',
        body: { deviceId: getDeviceId(), language },
      });
      setStudentSession(res.token, res.profile);
      navigate('/home');
    } catch {
      setGuestError(
        'Could not start guest mode. Check that the Netlify API function is deployed and DATABASE_URL and JWT_SECRET are configured.'
      );
    } finally {
      setGuestLoading(false);
    }
  };

  return (
    <div className="min-h-screen bolo-mist-bg px-5 sm:px-8 py-6">
      <div className="max-w-3xl mx-auto space-y-7">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <Button variant="outline" size="admin" onClick={() => navigate('/')} aria-label={t(language, 'back')}>
            <ArrowLeft className="w-4 h-4" />
            {t(language, 'back')}
          </Button>
          <button
            type="button"
            onClick={() => speakText(t(language, 'whoIsLearningSpeak'), language)}
            aria-label={t(language, 'quizReplay')}
            className="min-h-[48px] min-w-[48px] rounded-full border-[1.5px] border-[#17181a] bg-white hover:bg-[#e0e9ff] flex items-center justify-center cursor-pointer"
          >
            <Volume2 className="w-5 h-5" />
          </button>
        </div>

        {/* Title & language pills */}
        <div className="space-y-4">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#17181a]">
            {t(language, 'whoIsLearning')}
          </h1>
          <LanguagePills value={language} onChange={setLanguage} compact />
        </div>

        {/* Profile Grid */}
        {profilesError && (
          <div role="alert" className="rounded-xl bg-rose-50 p-3 text-sm font-bold text-rose-900">
            {profilesError}
          </div>
        )}
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 rounded-[24px] border-[1.5px] border-[#17181a]/20 bg-white animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {profiles.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => navigate('/login', { state: { profile: p } })}
                className="rounded-[24px] border-[1.5px] border-[#17181a] bg-[#fffde8] hover:bg-[#e0e9ff] p-5 flex flex-col items-center text-center gap-3 transition-transform active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3fd9]"
              >
                <Avatar avatar={p.avatar} size="lg" />
                <div>
                  <p className="text-lg font-extrabold text-[#17181a] truncate max-w-[140px]">{p.name}</p>
                  <p className="text-xs font-bold text-[#0b3fd9] mt-0.5">
                    {getLocalizedName(p.standard, language)}
                  </p>
                </div>
                {p.streak > 0 && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-800">
                    <Flame className="w-3.5 h-3.5 text-amber-600" />
                    {p.streak}
                  </span>
                )}
              </button>
            ))}

            {/* Dashed "+ New learner" */}
            {profiles.length < 8 && (
              <button
                type="button"
                onClick={() => navigate('/signup')}
                className="rounded-[24px] border-[2px] border-dashed border-[#17181a] bg-white/70 hover:bg-[#e0e9ff] p-5 min-h-[176px] flex flex-col items-center justify-center gap-3 transition-transform active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3fd9]"
              >
                <div className="w-14 h-14 rounded-full border-[1.5px] border-[#17181a] bg-[#e0e9ff] flex items-center justify-center text-[#0b3fd9]">
                  <Plus className="w-7 h-7" />
                </div>
                <span className="text-base font-extrabold text-[#17181a]">+ {t(language, 'newLearner')}</span>
              </button>
            )}
          </div>
        )}

        {/* Try as Guest */}
        {guestError && (
          <p role="alert" className="text-sm font-bold text-rose-900">
            {guestError}
          </p>
        )}
        <Card surface="white" padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full border-[1.5px] border-[#17181a] bg-[#e0e9ff] flex items-center justify-center text-[#0b3fd9] shrink-0">
              <UserRound className="w-6 h-6" />
            </div>
            <div>
              <p className="text-base font-extrabold text-[#17181a]">{t(language, 'tryAsGuest')}</p>
              <p className="text-sm text-[#17181a]/70">{t(language, 'guestNote')}</p>
            </div>
          </div>
          <Button variant="mist" size="student" onClick={handleGuest} loading={guestLoading}>
            {t(language, 'tryAsGuest')}
          </Button>
        </Card>
      </div>
    </div>
  );
}
