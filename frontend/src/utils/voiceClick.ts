import type { LanguageCode } from '../types.ts';

// Cross-language synonym & transliteration groups so saying a button's label in Gujarati, Hindi, Marathi,
// English, or Romanized phonetics reliably clicks the matching button on screen.
const ALIAS_GROUPS: string[][] = [
  ['yes', 'yeah', 'yep', 'ok', 'okay', 'ha', 'haa', 'haan', 'han', 'હા', 'हाँ', 'हां', 'हो', 'होय', 'સાચું'],
  ['no', 'nope', 'na', 'naa', 'nahi', 'nahin', 'ના', 'नहीं', 'नही', 'नाही', 'ખોટું'],
  ['next', 'continue', 'forward', 'aagal', 'agal', 'aage', 'agla', 'pudhe', 'આગળ', 'આગળ વધો', 'ચાલુ રાખો', 'आगे', 'अगला', 'जारी रखें', 'पुढे'],
  ['back', 'previous', 'pachha', 'pachhu', 'wapas', 'vapas', 'piche', 'mage', 'પાછા', 'वापस', 'पीछे', 'मागे'],
  ['start', 'begin', 'start learning', 'shuru', 'sharu', 'શરૂ', 'શરૂ કરો', 'ભણવાનું શરૂ કરો', 'शुरू', 'शुरू करें', 'पढ़ाई शुरू करें', 'सुरू', 'सुरू करा', 'अभ्यास सुरू करा'],
  ['learn', 'study', 'lesson', 'shikho', 'sikho', 'sikhe', 'shika', 'શીખો', 'સીખો', 'सीखें', 'सीखो', 'शिका'],
  ['quiz', 'test', 'practice', 'kviz', 'ક્વિઝ', 'ક્વીઝ', 'क्विज़', 'क्विज', 'प्रश्नमंजुषा', 'હવે ક્વિઝ આપો'],
  ['replay', 'repeat', 'listen', 'play', 'fari', 'phir', 'suno', 'sambhalo', 'ફરી સાંભળો', 'સાંભળો', 'फिर सुनें', 'सुनें', 'सुनो', 'पुन्हा ऐका', 'ऐका'],
  ['pause', 'thobho', 'ruko', 'thamba', 'થોભો', 'रुकें', 'थांबा'],
  ['slow', 'slower', 'dhime', 'dheeme', 'dhire', 'dheere', 'halu', 'ધીમે', 'ધીમે સાંભળો', 'धीरे', 'धीरे सुनें', 'हळू'],
  ['explain', 'help', 'samjavo', 'samjhao', 'samjho', 'સમજાવો', 'समझाओ', 'समझाएँ', 'समजावून सांगा'],
  ['skip', 'chhodo', 'chodo', 'soda', 'છોડો', 'હમણાં છોડો', 'छोड़ें', 'छोड़ो', 'सोडा', 'वगळा'],
  ['stop', 'close', 'bandh', 'band', 'બંધ કરો', 'બંધ', 'बंद करें', 'बंद', 'थांबा'],
  ['send', 'submit', 'bhejo', 'moklo', 'pathva', 'જવાબ મોકલો', 'મોકલો', 'जवाब भेजें', 'भेजें', 'उत्तर पाठवा'],
  ['example', 'udaharan', 'ઉદાહરણ', 'उदाहरण'],
  ['simpler', 'simple', 'didnt understand', 'did not understand', 'samjayu nahi', 'samajh nahi aaya', 'સમજાયું નહીં', 'સરળ', 'समझ नहीं आया', 'सरल', 'समजले नाही'],
  ['ask', 'ask question', 'doubt', 'saval pucho', 'sawal pucho', 'સવાલ પૂછો', 'સવાલ', 'सवाल पूछें', 'प्रश्न विचारा'],
  ['home', 'back home', 'હોમ', 'હોમ પર જાઓ', 'होम', 'होम जाएँ', 'मुख्यपृष्ठ'],
  ['settings', 'setting', 'સેટિંગ્સ', 'सेटिंग्स'],
  ['gujarati', 'ગુજરાતી', 'गुजराती', 'gujrati'],
  ['hindi', 'हिन्दी', 'हिंदी', 'હિન્દી'],
  ['marathi', 'मराठी', 'મરાઠી'],
  ['english', 'અંગ્રેજી', 'अंग्रेजी', 'इंग्रजी'],
  ['guest', 'try as guest', 'mehaman', 'mehman', 'મહેમાન', 'મહેમાન તરીકે અજમાવો', 'मेहमान', 'मेहमान के रूप में आज़माएँ', 'पाहुणे'],
  ['new learner', 'new', 'naya', 'navo', 'nava', 'નવા વિદ્યાર્થી', 'नया छात्र', 'नवीन विद्यार्थी'],
  ['forgot pin', 'પિન ભૂલી ગયા', 'पिन भूल गए', 'पिन विसरलात'],
  ['logout', 'log out', 'લોગ આઉટ', 'लॉग आउट'],
  ['switch learner', 'બીજા વિદ્યાર્થી પસંદ કરો', 'दूसरा छात्र चुनें', 'इतर विद्यार्थी निवडा'],
  ['cancel', 'રદ કરો', 'रद्द करें', 'रद्द करा'],
  ['save', 'સેવ કરો', 'सेव करें', 'सेव्ह करा'],
  // PIN pad digits 0-9 across Gujarati, Hindi, Marathi, English
  ['0', '૦', '०', 'zero', 'shunya', 'શૂન્ય', 'शून्य'],
  ['1', '૧', '१', 'one', 'ek', 'એક', 'एक'],
  ['2', '૨', '२', 'two', 'be', 'do', 'don', 'બે', 'दो', 'दोन'],
  ['3', '૩', '३', 'three', 'tran', 'teen', 'tin', 'ત્રણ', 'तीन'],
  ['4', '૪', '४', 'four', 'char', 'ચાર', 'चार'],
  ['5', '૫', '५', 'five', 'panch', 'paanch', 'પાંચ', 'पांच', 'पाँच', 'पाच'],
  ['6', '૬', '६', 'six', 'chha', 'chh', 'che', 'saha', 'છ', 'छह', 'छः', 'सहा'],
  ['7', '૭', '७', 'seven', 'saat', 'sat', 'સાત', 'सात'],
  ['8', '૮', '८', 'eight', 'aath', 'ath', 'આઠ', 'आठ'],
  ['9', '૯', '९', 'nine', 'nav', 'nau', 'નવ', 'नौ', 'नऊ'],
  ['backspace', 'delete', 'clear', 'mitao', 'ભૂંસો', 'मिटाएँ'],
];

const NORMALIZED_GROUPS: string[][] = ALIAS_GROUPS.map((g) => g.map(normalizeSpeechText).filter(Boolean));

export function normalizeSpeechText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/[.,!?;:'"()[\]{}।\-+/_•·]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getGroupIndex(normalized: string): number {
  if (!normalized) return -1;
  for (let i = 0; i < NORMALIZED_GROUPS.length; i++) {
    if (NORMALIZED_GROUPS[i].includes(normalized)) return i;
  }
  return -1;
}

function findGroupIndicesContainingPhrase(normalized: string): Set<number> {
  const hits = new Set<number>();
  if (!normalized) return hits;
  const tokens = normalized.split(' ').filter(Boolean);
  for (let i = 0; i < NORMALIZED_GROUPS.length; i++) {
    const group = NORMALIZED_GROUPS[i];
    if (group.includes(normalized)) {
      hits.add(i);
      continue;
    }
    for (const term of group) {
      if (term.length >= 2 && (normalized === term || tokens.includes(term))) {
        hits.add(i);
        break;
      }
      if (term.includes(' ') && normalized.includes(term)) {
        hits.add(i);
        break;
      }
    }
  }
  return hits;
}

function isElementVisible(el: HTMLElement): boolean {
  if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') return false;
  if (el.closest('[data-voice-ignore="true"]')) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 4 && rect.height > 4;
}

function extractElementLabels(el: HTMLElement): string[] {
  const labels: string[] = [];
  const dataLabel = el.getAttribute('data-voice-label');
  if (dataLabel) labels.push(dataLabel);
  const ariaLabel = el.getAttribute('aria-label');
  if (ariaLabel) labels.push(ariaLabel);
  const inner = (el.innerText || el.textContent || '').trim();
  if (inner) {
    labels.push(inner);
    // Also add first line separately for multi-line subject/chapter/profile card buttons
    const firstLine = inner.split('\n')[0]?.trim();
    if (firstLine && firstLine !== inner) labels.push(firstLine);
  }
  return labels.map((l) => l.trim()).filter(Boolean);
}

export interface VoiceClickMatch {
  element: HTMLElement;
  label: string;
  score: number;
}

/**
 * Finds the highest-scoring visible clickable button/link on screen matching what the student spoke.
 */
export function findMatchingClickable(
  spokenRaw: string,
  _language: LanguageCode,
  options?: { strictOnly?: boolean }
): VoiceClickMatch | null {
  const spoken = normalizeSpeechText(spokenRaw);
  if (!spoken) return null;

  const spokenTokens = spoken.split(' ').filter((w) => w.length >= 1);
  const spokenExactGroup = getGroupIndex(spoken);
  const spokenGroups = findGroupIndicesContainingPhrase(spoken);

  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>('button, a[href], [role="button"]')
  ).filter(isElementVisible);

  let best: VoiceClickMatch | null = null;

  for (const el of candidates) {
    const rawLabels = extractElementLabels(el);
    if (rawLabels.length === 0) continue;

    let elBestScore = 0;
    let displayLabel = rawLabels[0];

    for (const rawLabel of rawLabels) {
      const norm = normalizeSpeechText(rawLabel);
      if (!norm) continue;

      let score = 0;

      // 1. Exact normalized text match
      if (spoken === norm) {
        score = 120;
      }
      // 2. Exact cross-language alias group match (e.g. "Yes" <-> "હા", "Next" <-> "આગળ", "Gujarati" <-> "ગુજરાતી")
      else {
        const labelExactGroup = getGroupIndex(norm);
        if (spokenExactGroup !== -1 && labelExactGroup === spokenExactGroup) {
          score = 110;
        } else {
          const labelGroups = findGroupIndicesContainingPhrase(norm);
          let sharedGroup = false;
          for (const g of spokenGroups) {
            if (labelGroups.has(g)) {
              sharedGroup = true;
              break;
            }
          }
          if (sharedGroup && spokenTokens.length <= 4) {
            score = 92;
          }
        }
      }

      // 3. Direct substring / word-overlap matching for dynamic buttons (subjects, chapters, profiles, classes)
      if (!options?.strictOnly && score < 90 && spoken.length >= 2) {
        if (norm.includes(spoken) && spoken.length >= 3) {
          // e.g. button says "વિજ્ઞાન 2 પ્રકરણ" and student says "વિજ્ઞાન"
          const ratio = spoken.length / norm.length;
          score = Math.max(score, Math.round(70 + ratio * 25));
        } else if (spoken.includes(norm) && norm.length >= 2) {
          // e.g. student says "હા આગળ વધો" or "ક્વિઝ આપો" and button says "આગળ વધો" or "ક્વિઝ"
          const normWords = norm.split(' ').filter(Boolean);
          const allWordsPresent = normWords.every((w) => spokenTokens.includes(w));
          if (allWordsPresent) {
            score = Math.max(score, normWords.length >= 2 ? 96 : 82);
          }
        } else {
          const labelTokens = norm.split(' ').filter((w) => w.length >= 2);
          if (labelTokens.length > 0 && spokenTokens.length > 0) {
            let overlap = 0;
            for (const st of spokenTokens) {
              if (labelTokens.some((lt) => lt === st || (st.length >= 4 && lt.startsWith(st)))) {
                overlap++;
              }
            }
            if (overlap > 0) {
              const coverage = overlap / Math.max(labelTokens.length, spokenTokens.length);
              if (coverage >= 0.5) {
                score = Math.max(score, Math.round(58 + coverage * 30));
              }
            }
          }
        }
      }

      if (score > elBestScore) {
        elBestScore = score;
        displayLabel = rawLabel.split('\n')[0].trim().slice(0, 40);
      }
    }

    const minThreshold = options?.strictOnly ? 90 : 68;
    if (elBestScore >= minThreshold && (!best || elBestScore > best.score)) {
      best = { element: el, label: displayLabel, score: elBestScore };
    }
  }

  return best;
}

/**
 * Highlights the matched button briefly and triggers a genuine click event.
 */
export function triggerVoiceClick(match: VoiceClickMatch): void {
  const el = match.element;
  try {
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch {
    // ignore
  }

  const prevOutline = el.style.outline;
  const prevOutlineOffset = el.style.outlineOffset;
  el.style.outline = '4px solid #0b3fd9';
  el.style.outlineOffset = '3px';

  setTimeout(() => {
    el.style.outline = prevOutline;
    el.style.outlineOffset = prevOutlineOffset;
  }, 650);

  el.click();
}
