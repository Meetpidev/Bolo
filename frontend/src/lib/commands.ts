export type VoiceCommand = 'repeat' | 'slower' | 'explain' | 'skip' | 'stop';

function normalizeCommandText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[.,!?;:'"()[\]{}\-–—।|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const COMMAND_SETS: Record<VoiceCommand, string[]> = {
  repeat: [
    'repeat',
    'again',
    'phir se bolo',
    'fir se bolo',
    'phir se',
    'fari kaho',
    'punha sanga',
    'फिर से बोलो',
    'ફરી કહો',
    'पुन्हा सांगा',
  ],
  slower: ['slower', 'slow', 'dhire', 'धीरे', 'हळू', 'ધીમે'],
  explain: ['explain', 'samjhao', 'समझाओ', 'समजवा', 'સમજાવો'],
  skip: ['skip', 'next', 'chhodo', 'छोड़ो', 'अगला', 'वगळा', 'છોડો'],
  stop: ['stop', 'band', 'बंद', 'रुको', 'थांबा', 'બંધ'],
};

/**
 * Only treats the transcript as a command if the ENTIRE normalized transcript matches a command phrase.
 */
export function detectVoiceCommand(transcript: string): VoiceCommand | null {
  const norm = normalizeCommandText(transcript);
  if (!norm) return null;
  for (const [cmd, phrases] of Object.entries(COMMAND_SETS) as Array<[VoiceCommand, string[]]>) {
    if (phrases.includes(norm)) {
      return cmd;
    }
  }
  return null;
}

const YES_WORDS = new Set(['yes', 'yeah', 'yup', 'ok', 'haan', 'han', 'ha', 'हाँ', 'हां', 'હા', 'हो', 'होय']);
const NO_WORDS = new Set(['no', 'nope', 'na', 'nahi', 'nahin', 'नहीं', 'ना', 'ના', 'नाही']);

export function detectYesNo(transcript: string): 'yes' | 'no' | null {
  const norm = normalizeCommandText(transcript);
  if (!norm) return null;
  if (YES_WORDS.has(norm)) return 'yes';
  if (NO_WORDS.has(norm)) return 'no';
  return null;
}

export type LearnVoiceCommand = 'next' | 'back' | 'repeat' | 'slower' | 'simpler' | 'example' | 'stop';

const LEARN_COMMAND_SETS: Record<LearnVoiceCommand, string[]> = {
  next: ['next', 'aage', 'age', 'अगला', 'आगे', 'આગળ', 'पुढे'],
  back: ['back', 'pichhe', 'piche', 'पीछे', 'પાછળ', 'मागे'],
  repeat: [
    'repeat',
    'again',
    'phir se',
    'fir se',
    'phir se bolo',
    'फिर से',
    'फिर से बोलो',
    'ફરી',
    'ફરી કહો',
    'पुन्हा',
    'पुन्हा सांगा',
  ],
  slower: ['slower', 'slow', 'dhire', 'धीरे', 'ધીમે', 'हळू'],
  simpler: ['samjhao', 'simple', 'simpler', 'समझाओ', 'સમજાવો', 'समजवा'],
  example: ['example', 'udaharan', 'उदाहरण', 'ઉદાહરણ'],
  stop: ['stop', 'pause', 'ruko', 'band', 'रुको', 'बंद', 'બંધ', 'थांबा'],
};

/**
 * Whole-transcript Learn voice command matcher in hi/gu/mr/en.
 */
export function detectLearnCommand(transcript: string): LearnVoiceCommand | null {
  const norm = normalizeCommandText(transcript);
  if (!norm) return null;
  for (const [cmd, phrases] of Object.entries(LEARN_COMMAND_SETS) as Array<[LearnVoiceCommand, string[]]>) {
    if (phrases.includes(norm)) {
      return cmd;
    }
  }
  return null;
}
