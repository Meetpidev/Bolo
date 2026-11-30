import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, GraduationCap, LogOut, Users, Volume2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest, ApiError } from '../../lib/api.ts';
import { getLearnManualMode, setLearnManualMode } from '../../lib/device.ts';
import { getLocalizedName, t } from '../../lib/i18n.ts';
import {
  getGujaratiVoicePref,
  setGujaratiVoicePref,
  speakText,
  stopSpeaking,
  type GujaratiVoiceChoice,
} from '../../utils/speech.ts';
import type { StandardItem, StudentProfile } from '../../types.ts';
import { Avatar, LanguagePills } from '../../components/ui/Avatar.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { Switch } from '../../components/ui/Controls.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { PinPad } from '../../components/ui/PinPad.tsx';
import { useToast } from '../../components/ui/Toast.tsx';

export function SettingsPage() {
  const navigate = useNavigate();
  const { student, studentToken, language, setLanguage, updateStudentProfile, logoutStudent } = useAuth();
  const { toast } = useToast();

  const [standards, setStandards] = useState<StandardItem[]>([]);
  const [standardsLoading, setStandardsLoading] = useState(true);
  const [standardsError, setStandardsError] = useState('');
  const [selectedStdId, setSelectedStdId] = useState(student?.standardId ?? '');
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [saving, setSaving] = useState(false);
  const [manualAudio, setManualAudio] = useState(() => getLearnManualMode());
  const [guVoice, setGuVoice] = useState<GujaratiVoiceChoice>(() => getGujaratiVoicePref());

  const loadStandards = useCallback(async () => {
    setStandardsLoading(true);
    setStandardsError('');
    try {
      const res = await apiRequest<{ standards: StandardItem[] }>('/api/standards');
      setStandards(res.standards);
      if (res.standards.length === 0) setStandardsError('No classes are available. Publish classes in the admin panel and try again.');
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
    if (!student) return;
    speakText(`${t(language, 'settingsTitle')}. ${t(language, 'languageLabel')}.`, language);
    return () => stopSpeaking();
  }, [language, student?.id]);

  if (!student) return null;

  const commitStandardChange = async (enteredPin?: string) => {
    setSaving(true);
    setPinError('');
    try {
      const res = await apiRequest<{ profile: StudentProfile }>('/api/auth/me', {
        method: 'PATCH',
        token: studentToken,
        body: {
          standardId: selectedStdId,
          ...(enteredPin ? { pin: enteredPin } : {}),
        },
      });
      updateStudentProfile(res.profile);
      setPinModalOpen(false);
      setPin('');
      toast(t(language, 'classUpdated'), 'success');
    } catch (err) {
      setPin('');
      setPinError(err instanceof ApiError ? err.message : 'Incorrect PIN');
    } finally {
      setSaving(false);
    }
  };

  const handleRequestClassChange = () => {
    if (!selectedStdId || selectedStdId === student.standardId) return;
    if (student.isGuest) {
      commitStandardChange();
    } else {
      setPin('');
      setPinError('');
      setPinModalOpen(true);
    }
  };

  return (
    <div className="min-h-screen bolo-mist-bg px-5 sm:px-8 py-6 pb-14">
      <div className="max-w-xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Button variant="outline" size="admin" onClick={() => navigate('/home')}>
            <ArrowLeft className="w-4 h-4" />
            {t(language, 'back')}
          </Button>
          <h1 className="text-xl font-extrabold text-[#17181a]">{t(language, 'settingsTitle')}</h1>
          <div className="w-20" />
        </div>

        {/* Profile summary */}
        <Card surface="cream" padding="md" className="flex items-center gap-4">
          <Avatar avatar={student.avatar} size="lg" />
          <div>
            <p className="text-xl font-extrabold text-[#17181a]">{student.name}</p>
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
              {getLocalizedName(student.standard, language)}
            </p>
          </div>
        </Card>

        {/* Language */}
        <Card surface="white" padding="md" className="space-y-3">
          <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
            {t(language, 'languageLabel')}
          </p>
          <LanguagePills value={language} onChange={setLanguage} />

          {language === 'gu' && (
            <div className="pt-3 border-t border-[#17181a]/10 space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-widest text-[#17181a]/65">
                {t(language, 'guVoiceLabel')}
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {(['niranjan', 'dhwani'] as const).map((v) => {
                  const active = guVoice === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => {
                        setGuVoice(v);
                        setGujaratiVoicePref(v);
                        speakText(t('gu', 'guVoiceSample'), 'gu');
                      }}
                      className={`min-h-[48px] rounded-2xl border-[1.5px] border-[#17181a] px-3 py-2 text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-95 ${
                        active ? 'bg-[#0b3fd9] text-white' : 'bg-[#fbf8ef] text-[#17181a] hover:bg-[#e0e9ff]'
                      }`}
                    >
                      <Volume2 className="w-4 h-4 shrink-0" />
                      <span>{t(language, v === 'niranjan' ? 'guVoiceNiranjan' : 'guVoiceDhwani')}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </Card>

        {/* Lesson Audio Preference */}
        <Card surface="white" padding="md" className="space-y-3">
          <div className="flex items-center gap-2">
            <Volume2 className="w-5 h-5 text-[#0b3fd9]" />
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
              {t(language, 'learnManualAudioLabel')}
            </p>
          </div>
          <Switch
            checked={manualAudio}
            onChange={(next) => {
              setManualAudio(next);
              setLearnManualMode(next);
            }}
            label={t(language, 'learnManualAudioToggle')}
          />
        </Card>

        {/* Change Class (requires PIN) */}
        <Card surface="white" padding="md" className="space-y-4">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-[#0b3fd9]" />
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
              {t(language, 'changeClassLabel')}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {standards.map((std) => {
              const active = selectedStdId === std.id;
              return (
                <button
                  key={std.id}
                  type="button"
                  onClick={() => setSelectedStdId(std.id)}
                  className={`min-h-[52px] rounded-2xl border-[1.5px] border-[#17181a] px-4 py-2 text-sm font-extrabold cursor-pointer ${
                    active ? 'bg-[#0b3fd9] text-white' : 'bg-[#fbf8ef] text-[#17181a] hover:bg-[#e0e9ff]'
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

          <Button
            variant="brand"
            size="student"
            fullWidth
            disabled={!selectedStdId || selectedStdId === student.standardId}
            loading={saving && student.isGuest}
            onClick={handleRequestClassChange}
          >
            {t(language, 'changeClassBtn')}
          </Button>
        </Card>

        {/* Switch Learner / Logout */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Button
            variant="outline"
            size="student"
            onClick={() => {
              logoutStudent();
              navigate('/profiles');
            }}
          >
            <Users className="w-5 h-5" />
            {t(language, 'switchLearner')}
          </Button>
          <Button
            variant="danger"
            size="student"
            onClick={() => {
              logoutStudent();
              navigate('/');
            }}
          >
            <LogOut className="w-5 h-5" />
            {t(language, 'logout')}
          </Button>
        </div>

        {/* PIN confirmation modal for changing standard */}
        <Modal
          open={pinModalOpen}
          onClose={() => setPinModalOpen(false)}
          title={t(language, 'changeClassLabel')}
          subtitle={t(language, 'enterPinToChange')}
          maxWidth="sm"
        >
          <div className="space-y-4 text-center">
            {pinError && (
              <div className="rounded-2xl border-[1.5px] border-rose-700 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-900">
                {pinError}
              </div>
            )}
            <PinPad value={pin} onChange={setPin} onComplete={(p) => commitStandardChange(p)} disabled={saving} />
          </div>
        </Modal>
      </div>
    </div>
  );
}
