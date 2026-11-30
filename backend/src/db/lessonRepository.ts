import crypto from 'node:crypto';
import { Pool, type PoolClient } from 'pg';
import type {
  CardEventRecord,
  CardEventType,
  CardWarning,
  DoubtLogRecord,
  GlossaryTermRecord,
  LanguageCode,
  LessonCardKind,
  LessonCardRecord,
  LessonProgressRecord,
  LessonRecord,
  LessonSourceRecord,
  LessonStatus,
  ReadingLevel,
} from '../types.ts';
import { getRepository } from './repository.ts';

function cuid(): string {
  return 'l' + crypto.randomBytes(12).toString('hex');
}

function nowIso(): string {
  return new Date().toISOString();
}

function parseWarnings(raw: unknown): CardWarning[] {
  if (Array.isArray(raw)) return raw as CardWarning[];
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as CardWarning[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export interface FullLessonBundle {
  lesson: LessonRecord;
  source: LessonSourceRecord | null;
  cards: LessonCardRecord[];
  glossary: GlossaryTermRecord[];
}

export interface ChapterLessonSummary {
  chapterId: string;
  status: 'NONE' | LessonStatus;
  latestLessonId: string | null;
  publishedLessonId: string | null;
  publishedCardCount: number;
}

export interface LessonCardAnalytics {
  cardId: string;
  order: number;
  titleEn: string;
  emoji: string;
  viewed: number;
  replayed: number;
  simpler: number;
  example: number;
  wordLookup: number;
  doubts: number;
  checkPassed: number;
  checkFailed: number;
  checkPassRate: number | null;
  confusionScore: number;
  isConfusing: boolean;
}

export interface LessonAnalyticsResult {
  lessonId: string;
  startedCount: number;
  completedCount: number;
  completionRate: number;
  cards: LessonCardAnalytics[];
  recentDoubts: DoubtLogRecord[];
}

export interface ContinueLearningItem {
  chapterId: string;
  lessonId: string;
  chapterNameEn: string;
  chapterNameHi: string;
  chapterNameGu: string;
  chapterNameMr: string;
  currentCardOrder: number;
  totalCards: number;
  updatedAt: string;
}

export type CreateCardInput = Omit<LessonCardRecord, 'id' | 'lessonId'>;
export type CreateGlossaryInput = Omit<GlossaryTermRecord, 'id' | 'lessonId'>;

export interface LessonRepository {
  mode: 'postgres' | 'memory';
  seedDefaultLesson(): Promise<void>;

  // Sources
  createSource(data: Omit<LessonSourceRecord, 'id' | 'createdAt'>): Promise<LessonSourceRecord>;
  getSourceById(id: string): Promise<LessonSourceRecord | null>;
  getLatestSourceForChapter(chapterId: string): Promise<LessonSourceRecord | null>;

  // Lessons
  listLessonsForChapter(chapterId: string): Promise<LessonRecord[]>;
  getLessonSummaryMap(chapterIds: string[]): Promise<Map<string, ChapterLessonSummary>>;
  getPublishedLessonForChapter(chapterId: string): Promise<FullLessonBundle | null>;
  getFullLessonById(lessonId: string): Promise<FullLessonBundle | null>;
  createLesson(data: {
    chapterId: string;
    sourceId: string | null;
    readingLevel: ReadingLevel;
    checkEveryCards?: number;
    readabilityAvgWords?: number | null;
    readabilityLongWordPct?: number | null;
    createdByAdminId?: string | null;
    status?: LessonStatus;
    publishedAt?: string | null;
  }): Promise<LessonRecord>;
  updateLesson(
    lessonId: string,
    patch: Partial<{
      readingLevel: ReadingLevel;
      checkEveryCards: number;
      readabilityAvgWords: number | null;
      readabilityLongWordPct: number | null;
      status: LessonStatus;
      publishedAt: string | null;
    }>
  ): Promise<LessonRecord | null>;
  publishLessonAtomically(lessonId: string): Promise<LessonRecord | null>;
  restoreLessonVersion(lessonId: string, adminId: string | null): Promise<FullLessonBundle | null>;

  // Cards & Glossary
  replaceCardsAndGlossary(
    lessonId: string,
    cards: CreateCardInput[],
    glossary: CreateGlossaryInput[]
  ): Promise<{ cards: LessonCardRecord[]; glossary: GlossaryTermRecord[] }>;
  replaceGlossary(lessonId: string, glossary: CreateGlossaryInput[]): Promise<GlossaryTermRecord[]>;
  getCardById(cardId: string): Promise<LessonCardRecord | null>;
  createCard(lessonId: string, data: CreateCardInput): Promise<LessonCardRecord>;
  updateCard(cardId: string, patch: Partial<CreateCardInput>): Promise<LessonCardRecord | null>;
  deleteCard(lessonId: string, cardId: string): Promise<boolean>;
  reorderCards(lessonId: string, orderedCardIds: string[]): Promise<void>;

  // Student Progress, Events, Doubts
  getProgress(profileId: string, lessonId: string): Promise<LessonProgressRecord | null>;
  getProgressForProfileChapterLessons(profileId: string, lessonIds: string[]): Promise<Map<string, LessonProgressRecord>>;
  getLatestUnfinishedLearningForProfile(profileId: string, standardId: string): Promise<ContinueLearningItem | null>;
  upsertProgress(data: {
    profileId: string;
    lessonId: string;
    currentCardOrder: number;
    cardsUnderstood?: number;
    completed?: boolean;
  }): Promise<LessonProgressRecord>;
  recordCardEvents(
    profileId: string,
    events: Array<{ lessonId: string; cardId: string; type: CardEventType }>
  ): Promise<number>;
  createDoubtLog(data: Omit<DoubtLogRecord, 'id' | 'createdAt' | 'studentName' | 'cardTitleEn'>): Promise<DoubtLogRecord>;

  // Analytics
  getLessonAnalytics(lessonId: string): Promise<LessonAnalyticsResult>;
}

const SEED_PHOTOSYNTHESIS_SOURCE = `Photosynthesis is the process by which green plants make their own food. Plants take in sunlight through their green leaves, absorb water from the soil through their roots, and breathe in carbon dioxide gas from the air through tiny holes on the underside of leaves called stomata. Inside the leaves is a green substance called chlorophyll, which traps energy from sunlight. Using sunlight energy, the plant combines water and carbon dioxide to make glucose (a simple sugar that feeds the plant) and releases oxygen gas back into the air. Oxygen is essential because humans and animals need to breathe it to stay alive. Without green plants, there would be no food and no fresh oxygen on Earth.`;

const SEED_PHOTOSYNTHESIS_CARDS: CreateCardInput[] = [
  {
    order: 1,
    kind: 'INTRO',
    titleEn: 'Plants cook their own food',
    titleHi: 'पौधे अपना खाना खुद बनाते हैं',
    titleGu: 'છોડ પોતાનો ખોરાક જાતે બનાવે છે',
    titleMr: 'झाडे स्वतःचे अन्न स्वतः बनवतात',
    bodyEn:
      'You eat food cooked in your kitchen. Green plants cannot walk to a shop. They make their own food right inside their leaves. This process is called photosynthesis.',
    bodyHi:
      'आप रसोई में बना खाना खाते हैं। हरे पौधे दुकान नहीं जा सकते। वे अपनी पत्तियों में ही अपना खाना बनाते हैं। इस काम को photosynthesis कहते हैं।',
    bodyGu:
      'તમે રસોડામાં બનેલો ખોરાક ખાઓ છો. લીલા છોડ દુકાને જઈ શકતા નથી. તેઓ પોતાના પાંદડામાં જ ખોરાક બનાવે છે. આ રીતને photosynthesis કહે છે.',
    bodyMr:
      'तुम्ही स्वयंपाकघरात बनवलेले अन्न खाता. हिरवी झाडे दुकानात जाऊ शकत नाहीत. ती आपल्या पानांमध्ये स्वतःचे अन्न बनवतात. या क्रियेला photosynthesis म्हणतात.',
    simplerEn: 'Green plants make their own food inside their leaves. We call this photosynthesis.',
    simplerHi: 'हरे पौधे अपनी पत्तियों में अपना खाना खुद बनाते हैं। इसे photosynthesis कहते हैं।',
    simplerGu: 'લીલા છોડ પોતાના પાંદડામાં પોતાનો ખોરાક જાતે બનાવે છે. આને photosynthesis કહે છે.',
    simplerMr: 'हिरवी झाडे पानांमध्ये स्वतःचे अन्न बनवतात. यालाच photosynthesis म्हणतात.',
    exampleEn: 'Think of a green leaf like a tiny kitchen on every branch of a mango tree in your yard.',
    exampleHi: 'अपने आँगन के आम के पेड़ की हर हरी पत्ती को एक छोटी रसोई समझिए।',
    exampleGu: 'તમારા આંગણાના આંબાના ઝાડના દરેક લીલા પાંદડાને એક નાનું રસોડું સમજો.',
    exampleMr: 'तुमच्या अंगणातील आंब्याच्या झाडाचे प्रत्येक हिरवे पान हे एक छोटे स्वयंपाकघर आहे असे समजा.',
    emoji: '🌱',
    checkQuestionEn: 'Where does a green plant make its own food?',
    checkQuestionHi: 'हरा पौधा अपना खाना कहाँ बनाता है?',
    checkQuestionGu: 'લીલો છોડ પોતાનો ખોરાક ક્યાં બનાવે છે?',
    checkQuestionMr: 'हिरवे झाड स्वतःचे अन्न कुठे बनवते?',
    checkKeyIdeas: 'green leaves, inside leaves',
    checkModelAnswerEn: 'A green plant makes its food inside its green leaves.',
    checkModelAnswerHi: 'हरा पौधा अपना खाना अपनी हरी पत्तियों में बनाता है।',
    checkModelAnswerGu: 'લીલો છોડ પોતાનો ખોરાક પોતાના લીલા પાંદડામાં બનાવે છે.',
    checkModelAnswerMr: 'हिरवे झाड स्वतःचे अन्न आपल्या हिरव्या पानांमध्ये बनवते.',
    sourceExcerpt: 'Photosynthesis is the process by which green plants make their own food.',
    warnings: [],
    generationFailed: false,
  },
  {
    order: 2,
    kind: 'CONCEPT',
    titleEn: 'Three things plants need',
    titleHi: 'पौधों को तीन चीज़ें चाहिए',
    titleGu: 'છોડને ત્રણ વસ્તુઓ જોઈએ',
    titleMr: 'झाडांना तीन गोष्टी लागतात',
    bodyEn:
      'To make food, a plant needs three things. First, it needs sunlight from the sky. Second, its roots drink water from the soil. Third, its leaves take carbon dioxide gas from the air.',
    bodyHi:
      'खाना बनाने के लिए पौधे को तीन चीज़ें चाहिए। पहला, आसमान से सूरज की रोशनी। दूसरा, जड़ें मिट्टी से पानी पीती हैं। तीसरा, पत्तियाँ हवा से carbon dioxide गैस लेती हैं।',
    bodyGu:
      'ખોરાક બનાવવા માટે છોડને ત્રણ વસ્તુઓ જોઈએ. પહેલું, આકાશમાંથી સૂર્યપ્રકાશ. બીજું, મૂળ માટીમાંથી પાણી પીવે છે. ત્રીજું, પાંદડા હવામાંથી carbon dioxide વાયુ લે છે.',
    bodyMr:
      'अन्न बनवण्यासाठी झाडाला तीन गोष्टी लागतात. पहिले, आकाशातून सूर्यप्रकाश. दुसरे, मुळे मातीतून पाणी शोषतात. तिसरे, पाने हवेतून carbon dioxide वायू घेतात.',
    simplerEn: 'Plants mix sunlight, water from roots, and carbon dioxide from air to make food.',
    simplerHi: 'पौधे सूरज की रोशनी, पानी और हवा की carbon dioxide मिलाकर खाना बनाते हैं।',
    simplerGu: 'છોડ સૂર્યપ્રકાશ, પાણી અને હવાના carbon dioxide ભેગા કરીને ખોરાક બનાવે છે.',
    simplerMr: 'झाडे सूर्यप्रकाश, पाणी आणि हवेतील carbon dioxide एकत्र करून अन्न बनवतात.',
    exampleEn: 'Just like making roti needs flour, water, and fire, a plant needs water, air, and sunlight.',
    exampleHi: 'जैसे रोटी बनाने के लिए आटा, पानी और आग चाहिए, वैसे ही पौधे को पानी, हवा और धूप चाहिए।',
    exampleGu: 'જેમ રોટલી બનાવવા લોટ, પાણી અને તાપ જોઈએ, તેમ છોડને પાણી, હવા અને તડકો જોઈએ.',
    exampleMr: 'जसे भाकरी बनवायला पीठ, पाणी आणि आग लागते, तसेच झाडाला पाणी, हवा आणि ऊन लागते.',
    emoji: '☀️',
    checkQuestionEn: 'What three things does a plant use to make food?',
    checkQuestionHi: 'पौधा खाना बनाने के लिए कौन सी तीन चीज़ें लेता है?',
    checkQuestionGu: 'છોડ ખોરાક બનાવવા કઈ ત્રણ વસ્તુઓ વાપરે છે?',
    checkQuestionMr: 'झाड अन्न बनवण्यासाठी कोणत्या तीन गोष्टी वापरते?',
    checkKeyIdeas: 'sunlight, water, carbon dioxide',
    checkModelAnswerEn: 'Sunlight, water from the soil, and carbon dioxide from the air.',
    checkModelAnswerHi: 'सूरज की रोशनी, मिट्टी से पानी और हवा से कार्बन डाइऑक्साइड।',
    checkModelAnswerGu: 'સૂર્યપ્રકાશ, માટીમાંથી પાણી અને હવામાંથી કાર્બન ડાયોક્સાઇડ.',
    checkModelAnswerMr: 'सूर्यप्रकाश, मातीतून पाणी आणि हवेतून कार्बन डायऑक्साइड.',
    sourceExcerpt: 'Plants take in sunlight through their green leaves, absorb water from the soil through their roots, and breathe in carbon dioxide gas from the air',
    warnings: [],
    generationFailed: false,
  },
  {
    order: 3,
    kind: 'CONCEPT',
    titleEn: 'Why leaves are green',
    titleHi: 'पत्तियाँ हरी क्यों होती हैं?',
    titleGu: 'પાંદડા લીલા કેમ હોય છે?',
    titleMr: 'पाने हिरवी का असतात?',
    bodyEn:
      'Leaves have a green substance inside called chlorophyll. Chlorophyll acts like a sunlight catcher. It traps energy from the sun so the plant can cook its food.',
    bodyHi:
      'पत्तियों के अंदर एक हरा रंग होता है जिसे chlorophyll कहते हैं। Chlorophyll धूप पकड़ने वाले जाल जैसा काम करता है। यह सूरज की ताकत पकड़ता है ताकि पौधा खाना बना सके।',
    bodyGu:
      'પાંદડાની અંદર એક લીલો પદાર્થ હોય છે જેને chlorophyll કહે છે. Chlorophyll તડકો પકડવાનું કામ કરે છે. તે સૂરજની શક્તિ પકડે છે જેથી છોડ ખોરાક બનાવી શકે.',
    bodyMr:
      'पानांमध्ये chlorophyll नावाचा हिरवा पदार्थ असतो. Chlorophyll सूर्यप्रकाश पकडण्याचे काम करते. ते सूर्याची ऊर्जा घेते, ज्यामुळे झाड अन्न बनवू शकते.',
    simplerEn: 'Chlorophyll makes leaves green and catches sunlight energy for the plant.',
    simplerHi: 'Chlorophyll पत्तियों को हरा बनाता है और सूरज की रोशनी पकड़ता है।',
    simplerGu: 'Chlorophyll પાંદડાને લીલા બનાવે છે અને સૂરજની શક્તિ પકડે છે.',
    simplerMr: 'Chlorophyll पानांना हिरवा रंग देते आणि सूर्यप्रकाश पकडते.',
    exampleEn: 'Chlorophyll works just like a solar panel on a village roof that catches sunlight.',
    exampleHi: 'Chlorophyll गाँव की छत पर लगे सोलर पैनल जैसा है जो सूरज की धूप पकड़ता है।',
    exampleGu: 'Chlorophyll ગામના ઘરની છત પરના સોલર પેનલ જેવું છે જે તડકાની શક્તિ પકડે છે.',
    exampleMr: 'Chlorophyll गावातील घराच्या छतावरील सोलर पॅनेलसारखे सूर्यप्रकाश पकडते.',
    emoji: '🍃',
    checkQuestionEn: 'What does chlorophyll do inside a green leaf?',
    checkQuestionHi: 'हरी पत्ती के अंदर chlorophyll क्या काम करता है?',
    checkQuestionGu: 'લીલા પાંદડાની અંદર chlorophyll શું કામ કરે છે?',
    checkQuestionMr: 'हिरव्या पानामध्ये chlorophyll काय काम करते?',
    checkKeyIdeas: 'traps sunlight, absorbs light energy, makes leaves green',
    checkModelAnswerEn: 'Chlorophyll makes leaves green and traps sunlight energy to make food.',
    checkModelAnswerHi: 'Chlorophyll पत्तियों को हरा बनाता है और खाना बनाने के लिए सूरज की रोशनी पकड़ता है।',
    checkModelAnswerGu: 'Chlorophyll પાંદડાને લીલા બનાવે છે અને ખોરાક બનાવવા સૂર્યપ્રકાશ પકડે છે.',
    checkModelAnswerMr: 'Chlorophyll पानांना हिरवा रंग देते आणि अन्न बनवण्यासाठी सूर्यप्रकाश पकडते.',
    sourceExcerpt: 'Inside the leaves is a green substance called chlorophyll, which traps energy from sunlight.',
    warnings: [],
    generationFailed: false,
  },
  {
    order: 4,
    kind: 'EXAMPLE',
    titleEn: 'Tiny holes called stomata',
    titleHi: 'पत्तियों के छोटे छेद — stomata',
    titleGu: 'પાંદડાના નાના છિદ્રો — stomata',
    titleMr: 'पानांवरील लहान छिद्रे — stomata',
    bodyEn:
      'Look closely under a leaf. It has tiny holes called stomata that your eyes cannot see. Air goes in and out through stomata. That is how the plant takes in carbon dioxide and gives out oxygen.',
    bodyHi:
      'पत्ती के नीचे बहुत छोटे-छोटे छेद होते हैं। इन्हें stomata कहते हैं और ये आँखों से नहीं दिखते। हवा इन्हीं छेदों से अंदर-बाहर जाती है। पौधा इनसे carbon dioxide लेता है और oxygen छोड़ता है।',
    bodyGu:
      'પાંદડાની નીચે ખૂબ જ નાના છિદ્રો હોય છે. તેને stomata કહે છે, જે આંખે દેખાતા નથી. હવા આ છિદ્રોમાંથી અંદર-બહાર જાય છે. છોડ આમાંથી carbon dioxide લે છે અને oxygen બહાર કાઢે છે.',
    bodyMr:
      'पानाच्या खालच्या बाजूला खूप बारीक छिद्रे असतात. त्यांना stomata म्हणतात, ती डोळ्यांना दिसत नाहीत. हवा या छिद्रांतून आत-बाहेर जाते. झाड त्यातून carbon dioxide घेते आणि oxygen सोडते.',
    simplerEn: 'Stomata are tiny holes under leaves. They let air move in and out of the plant.',
    simplerHi: 'Stomata पत्ती के नीचे के छोटे छेद हैं जिनसे हवा अंदर-बाहर जाती है।',
    simplerGu: 'Stomata પાંદડાની નીચેના નાના છિદ્રો છે જેનાથી હવા અંદર-બહાર જાય છે.',
    simplerMr: 'Stomata ही पानाखालील बारीक छिद्रे आहेत ज्यातून हवा आत-बाहेर जाते.',
    exampleEn: 'Stomata are like tiny windows in a room that let fresh air move in and out.',
    exampleHi: 'Stomata कमरे की छोटी खिड़कियों जैसे हैं जिनसे हवा अंदर और बाहर आती-जाती है।',
    exampleGu: 'Stomata રૂમની નાની બારીઓ જેવા છે જેમાંથી હવા અંદર અને બહાર જાય છે.',
    exampleMr: 'Stomata खोलीच्या छोट्या खिडक्यांसारखी आहेत ज्यातून हवा आत-बाहेर येते.',
    emoji: '🌬️',
    checkQuestionEn: 'How does air enter a plant leaf?',
    checkQuestionHi: 'पौधे की पत्ती के अंदर हवा कैसे जाती है?',
    checkQuestionGu: 'છોડના પાંદડાની અંદર હવા કેવી રીતે જાય છે?',
    checkQuestionMr: 'झाडाच्या पानामध्ये हवा कशी आत जाते?',
    checkKeyIdeas: 'stomata, tiny holes, pores under leaf',
    checkModelAnswerEn: 'Air enters through tiny holes under the leaf called stomata.',
    checkModelAnswerHi: 'हवा पत्ती के नीचे बने छोटे छेदों (stomata) से अंदर जाती है।',
    checkModelAnswerGu: 'હવા પાંદડાની નીચે રહેલા નાના છિદ્રો (stomata) દ્વારા અંદર જાય છે.',
    checkModelAnswerMr: 'हवा पानाखाली असलेल्या बारीक छिद्रांमधून (stomata) आत जाते.',
    sourceExcerpt: 'breathe in carbon dioxide gas from the air through tiny holes on the underside of leaves called stomata.',
    warnings: [],
    generationFailed: false,
  },
  {
    order: 5,
    kind: 'SUMMARY',
    titleEn: 'Food for plants, oxygen for you',
    titleHi: 'पौधे को खाना, हमें ऑक्सीजन',
    titleGu: 'છોડને ખોરાક, આપણને ઓક્સિજન',
    titleMr: 'झाडाला अन्न, आपल्याला ऑक्सिजन',
    bodyEn:
      'When plants finish photosynthesis, they make glucose sugar for themselves. They also release fresh oxygen gas into the air. You and all animals breathe this oxygen every second to stay alive.',
    bodyHi:
      'Photosynthesis से पौधे अपने लिए glucose नाम की मीठी ऊर्जा बनाते हैं। साथ ही वे हवा में ताज़ा oxygen गैस छोड़ते हैं। आप और सभी जानवर ज़िंदा रहने के लिए हर पल यही oxygen साँस में लेते हैं।',
    bodyGu:
      'Photosynthesis થી છોડ પોતાના માટે glucose નામની ખાંડ બનાવે છે. સાથે જ તેઓ હવામાં તાજો oxygen વાયુ છોડે છે. તમે અને બધા પ્રાણીઓ જીવવા માટે દર સેકન્ડે આ oxygen શ્વાસમાં લઈએ છીએ.',
    bodyMr:
      'Photosynthesis मध्ये झाडे स्वतःसाठी glucose ही साखर बनवतात. त्यासोबत ती हवेत ताजा oxygen वायू सोडतात. तुम्ही आणि सर्व प्राणी जिवंत राहण्यासाठी हाच oxygen श्वासात घेतो.',
    simplerEn: 'Plants make glucose food for themselves and give us fresh oxygen to breathe.',
    simplerHi: 'पौधे अपने लिए glucose खाना बनाते हैं और हमें साँस लेने के लिए oxygen देते हैं।',
    simplerGu: 'છોડ પોતાના માટે glucose બનાવે છે અને આપણને શ્વાસ માટે oxygen આપે છે.',
    simplerMr: 'झाडे स्वतःसाठी glucose बनवतात आणि आपल्याला श्वास घेण्यासाठी oxygen देतात.',
    exampleEn: 'Every time you sit under a neem tree and take a deep breath, you breathe oxygen made by leaves.',
    exampleHi: 'जब भी आप नीम के पेड़ के नीचे गहरी साँस लेते हैं, आप पत्तियों की बनाई oxygen लेते हैं।',
    exampleGu: 'જ્યારે પણ તમે લીમડાના ઝાડ નીચે ઊંડો શ્વાસ લો છો, ત્યારે તમે પાંદડાએ બનાવેલો oxygen લો છો.',
    exampleMr: 'जेव्हा तुम्ही कडुलिंबाच्या झाडाखाली मोठा श्वास घेता, तेव्हा तुम्ही पानांनी बनवलेला oxygen घेता.',
    emoji: '🌟',
    checkQuestionEn: 'Which gas do plants release that helps us breathe?',
    checkQuestionHi: 'पौधे कौन सी गैस छोड़ते हैं जिसे हम साँस में लेते हैं?',
    checkQuestionGu: 'છોડ કયો વાયુ છોડે છે જે આપણે શ્વાસમાં લઈએ છીએ?',
    checkQuestionMr: 'झाडे कोणता वायू सोडतात जो आपण श्वासात घेतो?',
    checkKeyIdeas: 'oxygen',
    checkModelAnswerEn: 'Plants release oxygen gas, which humans and animals breathe to live.',
    checkModelAnswerHi: 'पौधे oxygen गैस छोड़ते हैं, जिसे इंसान और जानवर साँस में लेते हैं।',
    checkModelAnswerGu: 'છોડ oxygen વાયુ છોડે છે, જે માણસો અને પ્રાણીઓ શ્વાસમાં લે છે.',
    checkModelAnswerMr: 'झाडे oxygen वायू सोडतात, जो माणसे आणि प्राणी श्वासात घेतात.',
    sourceExcerpt: 'make glucose (a simple sugar that feeds the plant) and releases oxygen gas back into the air.',
    warnings: [],
    generationFailed: false,
  },
];

const SEED_PHOTOSYNTHESIS_GLOSSARY: CreateGlossaryInput[] = [
  {
    term: 'photosynthesis',
    meaningEn: 'The way green plants make their own food using sunlight, water, and air.',
    meaningHi: 'हरे पौधों द्वारा धूप, पानी और हवा से अपना खाना बनाने की प्रक्रिया।',
    meaningGu: 'લીલા છોડ દ્વારા તડકો, પાણી અને હવાથી પોતાનો ખોરાક બનાવવાની રીત.',
    meaningMr: 'हिरव्या झाडांनी ऊन, पाणी आणि हवेपासून स्वतःचे अन्न बनवण्याची क्रिया.',
    exampleEn: 'Plants do photosynthesis during the daytime when the sun is out.',
    exampleHi: 'पौधे दिन में धूप निकलने पर photosynthesis करते हैं।',
    exampleGu: 'છોડ દિવસે તડકો હોય ત્યારે photosynthesis કરે છે.',
    exampleMr: 'झाडे दिवसा ऊन असताना photosynthesis करतात.',
  },
  {
    term: 'chlorophyll',
    meaningEn: 'The green substance inside leaves that catches sunlight.',
    meaningHi: 'पत्तियों के अंदर का हरा पदार्थ जो सूरज की रोशनी पकड़ता है।',
    meaningGu: 'પાંદડાની અંદરનો લીલો પદાર્થ જે સૂર્યપ્રકાશ પકડે છે.',
    meaningMr: 'पानांमधील हिरवा पदार्थ जो सूर्यप्रकाश पकडतो.',
    exampleEn: 'Spinach leaves are dark green because they have lots of chlorophyll.',
    exampleHi: 'पालक के पत्ते गहरे हरे होते हैं क्योंकि उनमें खूब chlorophyll होता है।',
    exampleGu: 'પાલકના પાન ઘાટા લીલા હોય છે કારણ કે તેમાં ખૂબ chlorophyll હોય છે.',
    exampleMr: 'पालकाची पाने गडद हिरवी असतात कारण त्यात खूप chlorophyll असते.',
  },
  {
    term: 'stomata',
    meaningEn: 'Tiny invisible holes on the bottom of a leaf that let air pass through.',
    meaningHi: 'पत्ती के नीचे बने बहुत छोटे छेद जिनसे हवा अंदर-बाहर जाती है।',
    meaningGu: 'પાંદડાની નીચેના નાના છિદ્રો જેમાંથી હવા અંદર-બહાર જાય છે.',
    meaningMr: 'पानाखालील बारीक छिद्रे ज्यातून हवा आत-बाहेर जाते.',
    exampleEn: 'Leaves breathe in carbon dioxide through their stomata.',
    exampleHi: 'पत्तियाँ अपने stomata से carbon dioxide अंदर लेती हैं।',
    exampleGu: 'પાંદડા પોતાના stomata માંથી carbon dioxide અંદર લે છે.',
    exampleMr: 'पाने आपल्या stomata मधून carbon dioxide आत घेतात.',
  },
  {
    term: 'carbon dioxide',
    meaningEn: 'A gas in the air that we breathe out and plants use to make food.',
    meaningHi: 'हवा में मौजूद वह गैस जिसे हम साँस छोड़ते समय निकालते हैं और पौधे इस्तेमाल करते हैं।',
    meaningGu: 'હવામાં રહેલો એ વાયુ જે આપણે ઉચ્છવાસમાં બહાર કાઢીએ છીએ અને છોડ વાપરે છે.',
    meaningMr: 'हवेतील असा वायू जो आपण उच्छ्वासातून सोडतो आणि झाडे अन्न बनवायला वापरतात.',
    exampleEn: 'Trees clean the air by taking in carbon dioxide.',
    exampleHi: 'पेड़ हवा से carbon dioxide लेकर हवा को साफ रखते हैं।',
    exampleGu: 'ઝાડ હવામાંથી carbon dioxide લઈને હવા ચોખ્ખી રાખે છે.',
    exampleMr: 'झाडे हवेतील carbon dioxide घेऊन हवा स्वच्छ ठेवतात.',
  },
  {
    term: 'glucose',
    meaningEn: 'A simple sugar that gives energy to the plant.',
    meaningHi: 'एक सरल मीठी शक्कर जो पौधे को बढ़ने की ताकत देती है।',
    meaningGu: 'એક સાદી ખાંડ જે છોડને વધવાની શક્તિ આપે છે.',
    meaningMr: 'एक साधी साखर जी झाडाला वाढण्याची ऊर्जा देते.',
    exampleEn: 'Plants use glucose to grow new leaves and fruits.',
    exampleHi: 'पौधे नए पत्ते और फल उगाने के लिए glucose का उपयोग करते हैं।',
    exampleGu: 'છોડ નવા પાન અને ફળ ઉગાડવા glucose નો ઉપયોગ કરે છે.',
    exampleMr: 'झाडे नवीन पाने आणि फळे वाढवण्यासाठी glucose वापरतात.',
  },
  {
    term: 'oxygen',
    meaningEn: 'The fresh gas in the air that humans and animals must breathe to live.',
    meaningHi: 'हवा की वह ताज़ा गैस जिसे इंसान और जानवर ज़िंदा रहने के लिए साँस में लेते हैं।',
    meaningGu: 'હવાનો એ તાજો વાયુ જે માણસો અને પ્રાણીઓ જીવવા માટે શ્વાસમાં લે છે.',
    meaningMr: 'हवेतील ताजा वायू जो माणसे आणि प्राणी जिवंत राहण्यासाठी श्वासात घेतात.',
    exampleEn: 'Green trees give us fresh oxygen all day.',
    exampleHi: 'हरे पेड़ हमें दिन भर ताज़ा oxygen देते हैं।',
    exampleGu: 'લીલા ઝાડ આપણને આખો દિવસ તાજો oxygen આપે છે.',
    exampleMr: 'हिरवी झाडे आपल्याला दिवसभर ताजा oxygen देतात.',
  },
];

export function computeEnglishReadability(cards: Array<{ bodyEn: string }>): {
  avgWordsPerSentence: number;
  longWordPercent: number;
} {
  const fullText = cards
    .map((c) => c.bodyEn || '')
    .join(' ')
    .trim();
  if (!fullText) return { avgWordsPerSentence: 0, longWordPercent: 0 };

  const sentences = fullText
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const words = fullText
    .replace(/[^a-zA-Z0-9\s'-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return { avgWordsPerSentence: 0, longWordPercent: 0 };
  const sentenceCount = Math.max(1, sentences.length);
  const longWords = words.filter((w) => w.replace(/[^a-zA-Z]/g, '').length > 8).length;

  return {
    avgWordsPerSentence: Math.round((words.length / sentenceCount) * 10) / 10,
    longWordPercent: Math.round((longWords / words.length) * 1000) / 10,
  };
}

// ============================================================================
// MEMORY IMPLEMENTATION
// ============================================================================
class MemoryLessonRepository implements LessonRepository {
  mode: 'memory' = 'memory';
  private sources: LessonSourceRecord[] = [];
  private lessons: LessonRecord[] = [];
  private cards: LessonCardRecord[] = [];
  private glossary: GlossaryTermRecord[] = [];
  private progress: LessonProgressRecord[] = [];
  private events: CardEventRecord[] = [];
  private doubts: DoubtLogRecord[] = [];

  async seedDefaultLesson(): Promise<void> {
    const coreRepo = await getRepository();
    const chaptersRes = await coreRepo.listChaptersAdmin({ page: 1, limit: 100 });
    const photoChapter = chaptersRes.items.find((c) => c.nameEn.toLowerCase().includes('photosynthesis'));
    if (!photoChapter) return;
    if (this.lessons.some((l) => l.chapterId === photoChapter.id)) return;

    const source = await this.createSource({
      chapterId: photoChapter.id,
      title: 'Plants and Photosynthesis — Textbook Summary',
      rawText: SEED_PHOTOSYNTHESIS_SOURCE,
      sourceLanguage: 'en',
      teacherNotes: 'Focus on leaves, sunlight, water, carbon dioxide, chlorophyll, stomata, and oxygen.',
      uploadedByAdminId: null,
    });
    const readability = computeEnglishReadability(SEED_PHOTOSYNTHESIS_CARDS);
    const lesson = await this.createLesson({
      chapterId: photoChapter.id,
      sourceId: source.id,
      readingLevel: 'VERY_SIMPLE',
      checkEveryCards: 1,
      readabilityAvgWords: readability.avgWordsPerSentence,
      readabilityLongWordPct: readability.longWordPercent,
      createdByAdminId: null,
      status: 'PUBLISHED',
      publishedAt: nowIso(),
    });
    await this.replaceCardsAndGlossary(lesson.id, SEED_PHOTOSYNTHESIS_CARDS, SEED_PHOTOSYNTHESIS_GLOSSARY);
  }

  async createSource(data: Omit<LessonSourceRecord, 'id' | 'createdAt'>): Promise<LessonSourceRecord> {
    const rec: LessonSourceRecord = { id: cuid(), ...data, createdAt: nowIso() };
    this.sources.push(rec);
    return rec;
  }

  async getSourceById(id: string) {
    return this.sources.find((s) => s.id === id) ?? null;
  }

  async getLatestSourceForChapter(chapterId: string) {
    const list = this.sources
      .filter((s) => s.chapterId === chapterId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return list[0] ?? null;
  }

  async listLessonsForChapter(chapterId: string) {
    return this.lessons
      .filter((l) => l.chapterId === chapterId)
      .sort((a, b) => b.version - a.version);
  }

  async getLessonSummaryMap(chapterIds: string[]) {
    const map = new Map<string, ChapterLessonSummary>();
    for (const cid of chapterIds) {
      const list = this.lessons
        .filter((l) => l.chapterId === cid)
        .sort((a, b) => b.version - a.version);
      const published = list.find((l) => l.status === 'PUBLISHED') ?? null;
      const latest = list[0] ?? null;
      const status = published ? 'PUBLISHED' : latest ? latest.status : 'NONE';
      const publishedCardCount = published
        ? this.cards.filter((c) => c.lessonId === published.id).length
        : 0;
      map.set(cid, {
        chapterId: cid,
        status,
        latestLessonId: latest?.id ?? null,
        publishedLessonId: published?.id ?? null,
        publishedCardCount,
      });
    }
    return map;
  }

  async getPublishedLessonForChapter(chapterId: string): Promise<FullLessonBundle | null> {
    const lesson = this.lessons.find((l) => l.chapterId === chapterId && l.status === 'PUBLISHED');
    if (!lesson) return null;
    return this.getFullLessonById(lesson.id);
  }

  async getFullLessonById(lessonId: string): Promise<FullLessonBundle | null> {
    const lesson = this.lessons.find((l) => l.id === lessonId);
    if (!lesson) return null;
    const source = lesson.sourceId ? (this.sources.find((s) => s.id === lesson.sourceId) ?? null) : null;
    const cards = this.cards.filter((c) => c.lessonId === lessonId).sort((a, b) => a.order - b.order);
    const glossary = this.glossary.filter((g) => g.lessonId === lessonId);
    return { lesson, source, cards, glossary };
  }

  async createLesson(data: {
    chapterId: string;
    sourceId: string | null;
    readingLevel: ReadingLevel;
    checkEveryCards?: number;
    readabilityAvgWords?: number | null;
    readabilityLongWordPct?: number | null;
    createdByAdminId?: string | null;
    status?: LessonStatus;
    publishedAt?: string | null;
  }): Promise<LessonRecord> {
    const existingVersions = this.lessons.filter((l) => l.chapterId === data.chapterId).map((l) => l.version);
    const nextVersion = existingVersions.length > 0 ? Math.max(...existingVersions) + 1 : 1;
    const now = nowIso();
    const rec: LessonRecord = {
      id: cuid(),
      chapterId: data.chapterId,
      sourceId: data.sourceId,
      version: nextVersion,
      status: data.status ?? 'DRAFT',
      readingLevel: data.readingLevel,
      checkEveryCards: data.checkEveryCards ?? 1,
      readabilityAvgWords: data.readabilityAvgWords ?? null,
      readabilityLongWordPct: data.readabilityLongWordPct ?? null,
      createdByAdminId: data.createdByAdminId ?? null,
      createdAt: now,
      updatedAt: now,
      publishedAt: data.publishedAt ?? null,
    };
    this.lessons.push(rec);
    return rec;
  }

  async updateLesson(
    lessonId: string,
    patch: Partial<{
      readingLevel: ReadingLevel;
      checkEveryCards: number;
      readabilityAvgWords: number | null;
      readabilityLongWordPct: number | null;
      status: LessonStatus;
      publishedAt: string | null;
    }>
  ) {
    const found = this.lessons.find((l) => l.id === lessonId);
    if (!found) return null;
    Object.assign(found, patch, { updatedAt: nowIso() });
    return found;
  }

  async publishLessonAtomically(lessonId: string) {
    const target = this.lessons.find((l) => l.id === lessonId);
    if (!target) return null;
    const now = nowIso();
    for (const l of this.lessons) {
      if (l.chapterId === target.chapterId && l.id !== target.id && l.status === 'PUBLISHED') {
        l.status = 'ARCHIVED';
        l.updatedAt = now;
      }
    }
    target.status = 'PUBLISHED';
    target.publishedAt = now;
    target.updatedAt = now;
    return target;
  }

  async restoreLessonVersion(lessonId: string, adminId: string | null): Promise<FullLessonBundle | null> {
    const original = await this.getFullLessonById(lessonId);
    if (!original) return null;
    const created = await this.createLesson({
      chapterId: original.lesson.chapterId,
      sourceId: original.lesson.sourceId,
      readingLevel: original.lesson.readingLevel,
      checkEveryCards: original.lesson.checkEveryCards,
      readabilityAvgWords: original.lesson.readabilityAvgWords,
      readabilityLongWordPct: original.lesson.readabilityLongWordPct,
      createdByAdminId: adminId,
      status: 'DRAFT',
    });
    const copiedCards = original.cards.map(({ id: _id, lessonId: _lid, ...rest }) => rest);
    const copiedGlossary = original.glossary.map(({ id: _id, lessonId: _lid, ...rest }) => rest);
    await this.replaceCardsAndGlossary(created.id, copiedCards, copiedGlossary);
    return this.getFullLessonById(created.id);
  }

  async replaceCardsAndGlossary(lessonId: string, cards: CreateCardInput[], glossary: CreateGlossaryInput[]) {
    this.cards = this.cards.filter((c) => c.lessonId !== lessonId);
    this.glossary = this.glossary.filter((g) => g.lessonId !== lessonId);

    const insertedCards: LessonCardRecord[] = cards.map((c, idx) => ({
      ...c,
      id: cuid(),
      lessonId,
      order: c.order || idx + 1,
      warnings: Array.isArray(c.warnings) ? c.warnings : [],
    }));
    const insertedGlossary: GlossaryTermRecord[] = glossary.map((g) => ({
      ...g,
      id: cuid(),
      lessonId,
    }));
    this.cards.push(...insertedCards);
    this.glossary.push(...insertedGlossary);

    const readability = computeEnglishReadability(insertedCards);
    await this.updateLesson(lessonId, {
      readabilityAvgWords: readability.avgWordsPerSentence,
      readabilityLongWordPct: readability.longWordPercent,
    });
    return { cards: insertedCards, glossary: insertedGlossary };
  }

  async replaceGlossary(lessonId: string, glossary: CreateGlossaryInput[]) {
    this.glossary = this.glossary.filter((g) => g.lessonId !== lessonId);
    const inserted: GlossaryTermRecord[] = glossary.map((g) => ({
      ...g,
      id: cuid(),
      lessonId,
    }));
    this.glossary.push(...inserted);
    await this.updateLesson(lessonId, {});
    return inserted;
  }

  async getCardById(cardId: string) {
    return this.cards.find((c) => c.id === cardId) ?? null;
  }

  async createCard(lessonId: string, data: CreateCardInput) {
    const current = this.cards.filter((c) => c.lessonId === lessonId);
    const rec: LessonCardRecord = {
      ...data,
      id: cuid(),
      lessonId,
      order: data.order || current.length + 1,
      warnings: Array.isArray(data.warnings) ? data.warnings : [],
    };
    this.cards.push(rec);
    const all = this.cards.filter((c) => c.lessonId === lessonId);
    const readability = computeEnglishReadability(all);
    await this.updateLesson(lessonId, {
      readabilityAvgWords: readability.avgWordsPerSentence,
      readabilityLongWordPct: readability.longWordPercent,
    });
    return rec;
  }

  async updateCard(cardId: string, patch: Partial<CreateCardInput>) {
    const found = this.cards.find((c) => c.id === cardId);
    if (!found) return null;
    Object.assign(found, patch);
    const all = this.cards.filter((c) => c.lessonId === found.lessonId);
    const readability = computeEnglishReadability(all);
    await this.updateLesson(found.lessonId, {
      readabilityAvgWords: readability.avgWordsPerSentence,
      readabilityLongWordPct: readability.longWordPercent,
    });
    return found;
  }

  async deleteCard(lessonId: string, cardId: string) {
    const before = this.cards.length;
    this.cards = this.cards.filter((c) => !(c.id === cardId && c.lessonId === lessonId));
    if (this.cards.length === before) return false;
    const remaining = this.cards
      .filter((c) => c.lessonId === lessonId)
      .sort((a, b) => a.order - b.order);
    remaining.forEach((c, idx) => {
      c.order = idx + 1;
    });
    const readability = computeEnglishReadability(remaining);
    await this.updateLesson(lessonId, {
      readabilityAvgWords: readability.avgWordsPerSentence,
      readabilityLongWordPct: readability.longWordPercent,
    });
    return true;
  }

  async reorderCards(lessonId: string, orderedCardIds: string[]) {
    orderedCardIds.forEach((cid, idx) => {
      const c = this.cards.find((item) => item.id === cid && item.lessonId === lessonId);
      if (c) c.order = idx + 1;
    });
    await this.updateLesson(lessonId, {});
  }

  async getProgress(profileId: string, lessonId: string) {
    return this.progress.find((p) => p.profileId === profileId && p.lessonId === lessonId) ?? null;
  }

  async getProgressForProfileChapterLessons(profileId: string, lessonIds: string[]) {
    const set = new Set(lessonIds);
    const map = new Map<string, LessonProgressRecord>();
    for (const p of this.progress) {
      if (p.profileId === profileId && set.has(p.lessonId)) {
        map.set(p.lessonId, p);
      }
    }
    return map;
  }

  async getLatestUnfinishedLearningForProfile(profileId: string, standardId: string): Promise<ContinueLearningItem | null> {
    const coreRepo = await getRepository();
    const unfinished = this.progress
      .filter((p) => p.profileId === profileId && !p.completedAt)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    for (const prog of unfinished) {
      const lesson = this.lessons.find((l) => l.id === prog.lessonId && l.status === 'PUBLISHED');
      if (!lesson) continue;
      const ch = await coreRepo.getChapterById(lesson.chapterId);
      if (!ch || !ch.isPublished || ch.standardId !== standardId) continue;
      const totalCards = this.cards.filter((c) => c.lessonId === lesson.id).length;
      if (totalCards === 0) continue;
      return {
        chapterId: ch.id,
        lessonId: lesson.id,
        chapterNameEn: ch.nameEn,
        chapterNameHi: ch.nameHi,
        chapterNameGu: ch.nameGu,
        chapterNameMr: ch.nameMr,
        currentCardOrder: prog.currentCardOrder,
        totalCards,
        updatedAt: prog.updatedAt,
      };
    }
    return null;
  }

  async upsertProgress(data: {
    profileId: string;
    lessonId: string;
    currentCardOrder: number;
    cardsUnderstood?: number;
    completed?: boolean;
  }) {
    const now = nowIso();
    let found = this.progress.find((p) => p.profileId === data.profileId && p.lessonId === data.lessonId);
    if (!found) {
      found = {
        id: cuid(),
        profileId: data.profileId,
        lessonId: data.lessonId,
        currentCardOrder: data.currentCardOrder,
        completedAt: data.completed ? now : null,
        cardsUnderstood: data.cardsUnderstood ?? 0,
        startedAt: now,
        updatedAt: now,
      };
      this.progress.push(found);
      return found;
    }
    found.currentCardOrder = Math.max(found.currentCardOrder, data.currentCardOrder);
    if (data.cardsUnderstood !== undefined) {
      found.cardsUnderstood = Math.max(found.cardsUnderstood, data.cardsUnderstood);
    }
    if (data.completed && !found.completedAt) {
      found.completedAt = now;
    }
    found.updatedAt = now;
    return found;
  }

  async recordCardEvents(profileId: string, events: Array<{ lessonId: string; cardId: string; type: CardEventType }>) {
    const now = nowIso();
    for (const ev of events) {
      this.events.push({
        id: cuid(),
        profileId,
        lessonId: ev.lessonId,
        cardId: ev.cardId,
        type: ev.type,
        createdAt: now,
      });
    }
    return events.length;
  }

  async createDoubtLog(data: Omit<DoubtLogRecord, 'id' | 'createdAt' | 'studentName' | 'cardTitleEn'>) {
    const rec: DoubtLogRecord = { id: cuid(), ...data, createdAt: nowIso() };
    this.doubts.push(rec);
    return rec;
  }

  async getLessonAnalytics(lessonId: string): Promise<LessonAnalyticsResult> {
    const coreRepo = await getRepository();
    const progList = this.progress.filter((p) => p.lessonId === lessonId);
    const startedCount = progList.length;
    const completedCount = progList.filter((p) => Boolean(p.completedAt)).length;
    const completionRate = startedCount > 0 ? Math.round((completedCount / startedCount) * 100) : 0;

    const lessonCards = this.cards.filter((c) => c.lessonId === lessonId).sort((a, b) => a.order - b.order);
    const lessonEvents = this.events.filter((e) => e.lessonId === lessonId);

    const cardRows: LessonCardAnalytics[] = lessonCards.map((c) => {
      const cEv = lessonEvents.filter((e) => e.cardId === c.id);
      const count = (t: CardEventType) => cEv.filter((e) => e.type === t).length;
      const viewed = count('VIEWED');
      const replayed = count('REPLAYED');
      const simpler = count('SIMPLER');
      const example = count('EXAMPLE');
      const wordLookup = count('WORD_LOOKUP');
      const doubts = count('DOUBT');
      const checkPassed = count('CHECK_PASSED');
      const checkFailed = count('CHECK_FAILED');
      const totalChecks = checkPassed + checkFailed;
      const checkPassRate = totalChecks > 0 ? Math.round((checkPassed / totalChecks) * 100) : null;
      const confusionScore = simpler * 3 + doubts * 3 + checkFailed * 4 + replayed * 2 + wordLookup;
      return {
        cardId: c.id,
        order: c.order,
        titleEn: c.titleEn,
        emoji: c.emoji,
        viewed,
        replayed,
        simpler,
        example,
        wordLookup,
        doubts,
        checkPassed,
        checkFailed,
        checkPassRate,
        confusionScore,
        isConfusing: false,
      };
    });

    const topConfusingIds = new Set(
      [...cardRows]
        .filter((c) => c.confusionScore > 0)
        .sort((a, b) => b.confusionScore - a.confusionScore)
        .slice(0, 3)
        .map((c) => c.cardId)
    );
    cardRows.forEach((r) => {
      r.isConfusing = topConfusingIds.has(r.cardId);
    });

    const cardTitleMap = new Map(lessonCards.map((c) => [c.id, c.titleEn]));
    const recentDoubtsRaw = this.doubts
      .filter((d) => d.lessonId === lessonId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 20);

    const recentDoubts: DoubtLogRecord[] = await Promise.all(
      recentDoubtsRaw.map(async (d) => {
        const prof = await coreRepo.getProfileById(d.profileId);
        return {
          ...d,
          studentName: prof?.name ?? 'Student',
          cardTitleEn: d.cardId ? (cardTitleMap.get(d.cardId) ?? null) : null,
        };
      })
    );

    return {
      lessonId,
      startedCount,
      completedCount,
      completionRate,
      cards: cardRows,
      recentDoubts,
    };
  }
}

// ============================================================================
// POSTGRES IMPLEMENTATION
// ============================================================================
class PgLessonRepository implements LessonRepository {
  mode: 'postgres' = 'postgres';
  private pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({
      connectionString,
      max: 8,
      ssl: connectionString.includes('sslmode=require') ? { rejectUnauthorized: false } : undefined,
    });
  }

  private mapIso(val: unknown): string {
    if (!val) return nowIso();
    return val instanceof Date ? val.toISOString() : String(val);
  }

  private mapNullableIso(val: unknown): string | null {
    if (!val) return null;
    return val instanceof Date ? val.toISOString() : String(val);
  }

  private async withTx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async ensureTables(): Promise<void> {
    await this.pool.query(`
      ALTER TABLE "Chapter" ADD COLUMN IF NOT EXISTS "requireLesson" BOOLEAN NOT NULL DEFAULT false;

      CREATE TABLE IF NOT EXISTS "LessonSource" (
        "id" TEXT PRIMARY KEY,
        "chapterId" TEXT NOT NULL REFERENCES "Chapter"("id") ON DELETE CASCADE,
        "title" TEXT NOT NULL,
        "rawText" TEXT NOT NULL,
        "sourceLanguage" TEXT NOT NULL DEFAULT 'en',
        "teacherNotes" TEXT,
        "uploadedByAdminId" TEXT REFERENCES "Admin"("id") ON DELETE SET NULL,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS "LessonSource_chapterId_idx" ON "LessonSource"("chapterId", "createdAt");

      CREATE TABLE IF NOT EXISTS "Lesson" (
        "id" TEXT PRIMARY KEY,
        "chapterId" TEXT NOT NULL REFERENCES "Chapter"("id") ON DELETE CASCADE,
        "sourceId" TEXT REFERENCES "LessonSource"("id") ON DELETE SET NULL,
        "version" INTEGER NOT NULL DEFAULT 1,
        "status" TEXT NOT NULL DEFAULT 'DRAFT',
        "readingLevel" TEXT NOT NULL DEFAULT 'VERY_SIMPLE',
        "checkEveryCards" INTEGER NOT NULL DEFAULT 1,
        "readabilityAvgWords" DOUBLE PRECISION,
        "readabilityLongWordPct" DOUBLE PRECISION,
        "createdByAdminId" TEXT,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "publishedAt" TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS "Lesson_chapterId_status_idx" ON "Lesson"("chapterId", "status");

      CREATE TABLE IF NOT EXISTS "LessonCard" (
        "id" TEXT PRIMARY KEY,
        "lessonId" TEXT NOT NULL REFERENCES "Lesson"("id") ON DELETE CASCADE,
        "order" INTEGER NOT NULL DEFAULT 0,
        "kind" TEXT NOT NULL DEFAULT 'CONCEPT',
        "titleEn" TEXT NOT NULL,
        "titleHi" TEXT NOT NULL DEFAULT '',
        "titleGu" TEXT NOT NULL DEFAULT '',
        "titleMr" TEXT NOT NULL DEFAULT '',
        "bodyEn" TEXT NOT NULL,
        "bodyHi" TEXT NOT NULL DEFAULT '',
        "bodyGu" TEXT NOT NULL DEFAULT '',
        "bodyMr" TEXT NOT NULL DEFAULT '',
        "simplerEn" TEXT NOT NULL DEFAULT '',
        "simplerHi" TEXT NOT NULL DEFAULT '',
        "simplerGu" TEXT NOT NULL DEFAULT '',
        "simplerMr" TEXT NOT NULL DEFAULT '',
        "exampleEn" TEXT NOT NULL DEFAULT '',
        "exampleHi" TEXT NOT NULL DEFAULT '',
        "exampleGu" TEXT NOT NULL DEFAULT '',
        "exampleMr" TEXT NOT NULL DEFAULT '',
        "emoji" TEXT NOT NULL DEFAULT '🌱',
        "checkQuestionEn" TEXT NOT NULL DEFAULT '',
        "checkQuestionHi" TEXT NOT NULL DEFAULT '',
        "checkQuestionGu" TEXT NOT NULL DEFAULT '',
        "checkQuestionMr" TEXT NOT NULL DEFAULT '',
        "checkKeyIdeas" TEXT NOT NULL DEFAULT '',
        "checkModelAnswerEn" TEXT NOT NULL DEFAULT '',
        "checkModelAnswerHi" TEXT NOT NULL DEFAULT '',
        "checkModelAnswerGu" TEXT NOT NULL DEFAULT '',
        "checkModelAnswerMr" TEXT NOT NULL DEFAULT '',
        "sourceExcerpt" TEXT NOT NULL DEFAULT '',
        "warningsJson" TEXT NOT NULL DEFAULT '[]',
        "generationFailed" BOOLEAN NOT NULL DEFAULT false
      );
      CREATE INDEX IF NOT EXISTS "LessonCard_lessonId_order_idx" ON "LessonCard"("lessonId", "order");

      CREATE TABLE IF NOT EXISTS "GlossaryTerm" (
        "id" TEXT PRIMARY KEY,
        "lessonId" TEXT NOT NULL REFERENCES "Lesson"("id") ON DELETE CASCADE,
        "term" TEXT NOT NULL,
        "meaningEn" TEXT NOT NULL,
        "meaningHi" TEXT NOT NULL DEFAULT '',
        "meaningGu" TEXT NOT NULL DEFAULT '',
        "meaningMr" TEXT NOT NULL DEFAULT '',
        "exampleEn" TEXT NOT NULL DEFAULT '',
        "exampleHi" TEXT NOT NULL DEFAULT '',
        "exampleGu" TEXT NOT NULL DEFAULT '',
        "exampleMr" TEXT NOT NULL DEFAULT ''
      );
      CREATE INDEX IF NOT EXISTS "GlossaryTerm_lessonId_idx" ON "GlossaryTerm"("lessonId");

      CREATE TABLE IF NOT EXISTS "LessonProgress" (
        "id" TEXT PRIMARY KEY,
        "profileId" TEXT NOT NULL REFERENCES "Profile"("id") ON DELETE CASCADE,
        "lessonId" TEXT NOT NULL REFERENCES "Lesson"("id") ON DELETE CASCADE,
        "currentCardOrder" INTEGER NOT NULL DEFAULT 0,
        "completedAt" TIMESTAMPTZ,
        "cardsUnderstood" INTEGER NOT NULL DEFAULT 0,
        "startedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE ("profileId", "lessonId")
      );
      CREATE INDEX IF NOT EXISTS "LessonProgress_profile_idx" ON "LessonProgress"("profileId", "updatedAt");

      CREATE TABLE IF NOT EXISTS "CardEvent" (
        "id" TEXT PRIMARY KEY,
        "profileId" TEXT NOT NULL REFERENCES "Profile"("id") ON DELETE CASCADE,
        "lessonId" TEXT NOT NULL REFERENCES "Lesson"("id") ON DELETE CASCADE,
        "cardId" TEXT NOT NULL REFERENCES "LessonCard"("id") ON DELETE CASCADE,
        "type" TEXT NOT NULL,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS "CardEvent_lesson_card_idx" ON "CardEvent"("lessonId", "cardId", "type");

      CREATE TABLE IF NOT EXISTS "DoubtLog" (
        "id" TEXT PRIMARY KEY,
        "profileId" TEXT NOT NULL REFERENCES "Profile"("id") ON DELETE CASCADE,
        "lessonId" TEXT NOT NULL REFERENCES "Lesson"("id") ON DELETE CASCADE,
        "cardId" TEXT REFERENCES "LessonCard"("id") ON DELETE SET NULL,
        "question" TEXT NOT NULL,
        "answer" TEXT NOT NULL,
        "inLesson" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS "DoubtLog_lesson_idx" ON "DoubtLog"("lessonId", "createdAt");
    `);
  }

  async seedDefaultLesson(): Promise<void> {
    await this.ensureTables();
    const { rows: chRows } = await this.pool.query(
      `SELECT "id" FROM "Chapter" WHERE LOWER("nameEn") LIKE '%photosynthesis%' LIMIT 1`
    );
    if (!chRows[0]) return;
    const chapterId = String(chRows[0].id);
    const { rows: existing } = await this.pool.query(
      `SELECT COUNT(*)::int AS cnt FROM "Lesson" WHERE "chapterId" = $1`,
      [chapterId]
    );
    if (existing[0].cnt > 0) return;

    const source = await this.createSource({
      chapterId,
      title: 'Plants and Photosynthesis — Textbook Summary',
      rawText: SEED_PHOTOSYNTHESIS_SOURCE,
      sourceLanguage: 'en',
      teacherNotes: 'Focus on leaves, sunlight, water, carbon dioxide, chlorophyll, stomata, and oxygen.',
      uploadedByAdminId: null,
    });
    const readability = computeEnglishReadability(SEED_PHOTOSYNTHESIS_CARDS);
    const lesson = await this.createLesson({
      chapterId,
      sourceId: source.id,
      readingLevel: 'VERY_SIMPLE',
      checkEveryCards: 1,
      readabilityAvgWords: readability.avgWordsPerSentence,
      readabilityLongWordPct: readability.longWordPercent,
      createdByAdminId: null,
      status: 'PUBLISHED',
      publishedAt: nowIso(),
    });
    await this.replaceCardsAndGlossary(lesson.id, SEED_PHOTOSYNTHESIS_CARDS, SEED_PHOTOSYNTHESIS_GLOSSARY);
  }

  private mapSource(r: Record<string, unknown>): LessonSourceRecord {
    return {
      id: String(r.id),
      chapterId: String(r.chapterId),
      title: String(r.title),
      rawText: String(r.rawText),
      sourceLanguage: (r.sourceLanguage as LanguageCode) || 'en',
      teacherNotes: r.teacherNotes ? String(r.teacherNotes) : null,
      uploadedByAdminId: r.uploadedByAdminId ? String(r.uploadedByAdminId) : null,
      createdAt: this.mapIso(r.createdAt),
    };
  }

  private mapLesson(r: Record<string, unknown>): LessonRecord {
    return {
      id: String(r.id),
      chapterId: String(r.chapterId),
      sourceId: r.sourceId ? String(r.sourceId) : null,
      version: Number(r.version),
      status: r.status as LessonStatus,
      readingLevel: r.readingLevel as ReadingLevel,
      checkEveryCards: Number(r.checkEveryCards ?? 1),
      readabilityAvgWords: r.readabilityAvgWords != null ? Number(r.readabilityAvgWords) : null,
      readabilityLongWordPct: r.readabilityLongWordPct != null ? Number(r.readabilityLongWordPct) : null,
      createdByAdminId: r.createdByAdminId ? String(r.createdByAdminId) : null,
      createdByName: r.createdByName ? String(r.createdByName) : null,
      createdAt: this.mapIso(r.createdAt),
      updatedAt: this.mapIso(r.updatedAt),
      publishedAt: this.mapNullableIso(r.publishedAt),
    };
  }

  private mapCard(r: Record<string, unknown>): LessonCardRecord {
    return {
      id: String(r.id),
      lessonId: String(r.lessonId),
      order: Number(r.order),
      kind: (r.kind as LessonCardKind) || 'CONCEPT',
      titleEn: String(r.titleEn ?? ''),
      titleHi: String(r.titleHi ?? ''),
      titleGu: String(r.titleGu ?? ''),
      titleMr: String(r.titleMr ?? ''),
      bodyEn: String(r.bodyEn ?? ''),
      bodyHi: String(r.bodyHi ?? ''),
      bodyGu: String(r.bodyGu ?? ''),
      bodyMr: String(r.bodyMr ?? ''),
      simplerEn: String(r.simplerEn ?? ''),
      simplerHi: String(r.simplerHi ?? ''),
      simplerGu: String(r.simplerGu ?? ''),
      simplerMr: String(r.simplerMr ?? ''),
      exampleEn: String(r.exampleEn ?? ''),
      exampleHi: String(r.exampleHi ?? ''),
      exampleGu: String(r.exampleGu ?? ''),
      exampleMr: String(r.exampleMr ?? ''),
      emoji: String(r.emoji ?? '🌱'),
      checkQuestionEn: String(r.checkQuestionEn ?? ''),
      checkQuestionHi: String(r.checkQuestionHi ?? ''),
      checkQuestionGu: String(r.checkQuestionGu ?? ''),
      checkQuestionMr: String(r.checkQuestionMr ?? ''),
      checkKeyIdeas: String(r.checkKeyIdeas ?? ''),
      checkModelAnswerEn: String(r.checkModelAnswerEn ?? ''),
      checkModelAnswerHi: String(r.checkModelAnswerHi ?? ''),
      checkModelAnswerGu: String(r.checkModelAnswerGu ?? ''),
      checkModelAnswerMr: String(r.checkModelAnswerMr ?? ''),
      sourceExcerpt: String(r.sourceExcerpt ?? ''),
      warnings: parseWarnings(r.warningsJson),
      generationFailed: Boolean(r.generationFailed),
    };
  }

  private mapGlossary(r: Record<string, unknown>): GlossaryTermRecord {
    return {
      id: String(r.id),
      lessonId: String(r.lessonId),
      term: String(r.term ?? ''),
      meaningEn: String(r.meaningEn ?? ''),
      meaningHi: String(r.meaningHi ?? ''),
      meaningGu: String(r.meaningGu ?? ''),
      meaningMr: String(r.meaningMr ?? ''),
      exampleEn: String(r.exampleEn ?? ''),
      exampleHi: String(r.exampleHi ?? ''),
      exampleGu: String(r.exampleGu ?? ''),
      exampleMr: String(r.exampleMr ?? ''),
    };
  }

  private mapProgress(r: Record<string, unknown>): LessonProgressRecord {
    return {
      id: String(r.id),
      profileId: String(r.profileId),
      lessonId: String(r.lessonId),
      currentCardOrder: Number(r.currentCardOrder ?? 0),
      completedAt: this.mapNullableIso(r.completedAt),
      cardsUnderstood: Number(r.cardsUnderstood ?? 0),
      startedAt: this.mapIso(r.startedAt),
      updatedAt: this.mapIso(r.updatedAt),
    };
  }

  async createSource(data: Omit<LessonSourceRecord, 'id' | 'createdAt'>): Promise<LessonSourceRecord> {
    const id = cuid();
    const { rows } = await this.pool.query(
      `INSERT INTO "LessonSource" ("id","chapterId","title","rawText","sourceLanguage","teacherNotes","uploadedByAdminId")
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [id, data.chapterId, data.title, data.rawText, data.sourceLanguage, data.teacherNotes ?? null, data.uploadedByAdminId ?? null]
    );
    return this.mapSource(rows[0]);
  }

  async getSourceById(id: string) {
    const { rows } = await this.pool.query(`SELECT * FROM "LessonSource" WHERE "id" = $1`, [id]);
    return rows[0] ? this.mapSource(rows[0]) : null;
  }

  async getLatestSourceForChapter(chapterId: string) {
    const { rows } = await this.pool.query(
      `SELECT * FROM "LessonSource" WHERE "chapterId" = $1 ORDER BY "createdAt" DESC LIMIT 1`,
      [chapterId]
    );
    return rows[0] ? this.mapSource(rows[0]) : null;
  }

  async listLessonsForChapter(chapterId: string) {
    const { rows } = await this.pool.query(
      `SELECT l.*, a."name" AS "createdByName"
       FROM "Lesson" l
       LEFT JOIN "Admin" a ON a."id" = l."createdByAdminId"
       WHERE l."chapterId" = $1
       ORDER BY l."version" DESC`,
      [chapterId]
    );
    return rows.map((r) => this.mapLesson(r));
  }

  async getLessonSummaryMap(chapterIds: string[]) {
    const map = new Map<string, ChapterLessonSummary>();
    for (const cid of chapterIds) {
      map.set(cid, {
        chapterId: cid,
        status: 'NONE',
        latestLessonId: null,
        publishedLessonId: null,
        publishedCardCount: 0,
      });
    }
    if (chapterIds.length === 0) return map;

    const { rows } = await this.pool.query(
      `SELECT l."id", l."chapterId", l."status", l."version",
         (SELECT COUNT(*)::int FROM "LessonCard" lc WHERE lc."lessonId" = l."id") AS "cardCount"
       FROM "Lesson" l
       WHERE l."chapterId" = ANY($1::text[])
       ORDER BY l."version" DESC`,
      [chapterIds]
    );

    const byChapter = new Map<string, Array<{ id: string; status: LessonStatus; cardCount: number }>>();
    for (const r of rows) {
      const cid = String(r.chapterId);
      const arr = byChapter.get(cid) ?? [];
      arr.push({ id: String(r.id), status: r.status as LessonStatus, cardCount: Number(r.cardCount) });
      byChapter.set(cid, arr);
    }

    for (const [cid, list] of byChapter.entries()) {
      const published = list.find((l) => l.status === 'PUBLISHED') ?? null;
      const latest = list[0] ?? null;
      map.set(cid, {
        chapterId: cid,
        status: published ? 'PUBLISHED' : latest ? latest.status : 'NONE',
        latestLessonId: latest?.id ?? null,
        publishedLessonId: published?.id ?? null,
        publishedCardCount: published?.cardCount ?? 0,
      });
    }
    return map;
  }

  async getPublishedLessonForChapter(chapterId: string): Promise<FullLessonBundle | null> {
    const { rows } = await this.pool.query(
      `SELECT "id" FROM "Lesson" WHERE "chapterId" = $1 AND "status" = 'PUBLISHED' ORDER BY "version" DESC LIMIT 1`,
      [chapterId]
    );
    if (!rows[0]) return null;
    return this.getFullLessonById(String(rows[0].id));
  }

  async getFullLessonById(lessonId: string): Promise<FullLessonBundle | null> {
    const { rows } = await this.pool.query(
      `SELECT l.*, a."name" AS "createdByName"
       FROM "Lesson" l
       LEFT JOIN "Admin" a ON a."id" = l."createdByAdminId"
       WHERE l."id" = $1`,
      [lessonId]
    );
    if (!rows[0]) return null;
    const lesson = this.mapLesson(rows[0]);
    const [source, cardsRes, glossRes] = await Promise.all([
      lesson.sourceId ? this.getSourceById(lesson.sourceId) : Promise.resolve(null),
      this.pool.query(`SELECT * FROM "LessonCard" WHERE "lessonId" = $1 ORDER BY "order" ASC`, [lessonId]),
      this.pool.query(`SELECT * FROM "GlossaryTerm" WHERE "lessonId" = $1 ORDER BY "term" ASC`, [lessonId]),
    ]);
    return {
      lesson,
      source,
      cards: cardsRes.rows.map((r) => this.mapCard(r)),
      glossary: glossRes.rows.map((r) => this.mapGlossary(r)),
    };
  }

  async createLesson(data: {
    chapterId: string;
    sourceId: string | null;
    readingLevel: ReadingLevel;
    checkEveryCards?: number;
    readabilityAvgWords?: number | null;
    readabilityLongWordPct?: number | null;
    createdByAdminId?: string | null;
    status?: LessonStatus;
    publishedAt?: string | null;
  }) {
    const { rows: vRows } = await this.pool.query(
      `SELECT COALESCE(MAX("version"), 0)::int AS maxv FROM "Lesson" WHERE "chapterId" = $1`,
      [data.chapterId]
    );
    const nextVersion = Number(vRows[0].maxv) + 1;
    const id = cuid();
    const { rows } = await this.pool.query(
      `INSERT INTO "Lesson" ("id","chapterId","sourceId","version","status","readingLevel","checkEveryCards","readabilityAvgWords","readabilityLongWordPct","createdByAdminId","publishedAt")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [
        id,
        data.chapterId,
        data.sourceId,
        nextVersion,
        data.status ?? 'DRAFT',
        data.readingLevel,
        data.checkEveryCards ?? 1,
        data.readabilityAvgWords ?? null,
        data.readabilityLongWordPct ?? null,
        data.createdByAdminId ?? null,
        data.publishedAt ?? null,
      ]
    );
    return this.mapLesson(rows[0]);
  }

  async updateLesson(
    lessonId: string,
    patch: Partial<{
      readingLevel: ReadingLevel;
      checkEveryCards: number;
      readabilityAvgWords: number | null;
      readabilityLongWordPct: number | null;
      status: LessonStatus;
      publishedAt: string | null;
    }>
  ) {
    const existing = await this.pool.query(`SELECT * FROM "Lesson" WHERE "id" = $1`, [lessonId]);
    if (!existing.rows[0]) return null;
    const cur = this.mapLesson(existing.rows[0]);
    const { rows } = await this.pool.query(
      `UPDATE "Lesson"
       SET "readingLevel"=$2, "checkEveryCards"=$3, "readabilityAvgWords"=$4, "readabilityLongWordPct"=$5,
           "status"=$6, "publishedAt"=$7, "updatedAt"=NOW()
       WHERE "id"=$1 RETURNING *`,
      [
        lessonId,
        patch.readingLevel ?? cur.readingLevel,
        patch.checkEveryCards ?? cur.checkEveryCards,
        patch.readabilityAvgWords !== undefined ? patch.readabilityAvgWords : cur.readabilityAvgWords,
        patch.readabilityLongWordPct !== undefined ? patch.readabilityLongWordPct : cur.readabilityLongWordPct,
        patch.status ?? cur.status,
        patch.publishedAt !== undefined ? patch.publishedAt : cur.publishedAt,
      ]
    );
    return this.mapLesson(rows[0]);
  }

  async publishLessonAtomically(lessonId: string) {
    return this.withTx(async (client) => {
      const { rows } = await client.query(`SELECT * FROM "Lesson" WHERE "id" = $1`, [lessonId]);
      if (!rows[0]) return null;
      const chapterId = String(rows[0].chapterId);
      await client.query(
        `UPDATE "Lesson" SET "status" = 'ARCHIVED', "updatedAt" = NOW()
         WHERE "chapterId" = $1 AND "id" != $2 AND "status" = 'PUBLISHED'`,
        [chapterId, lessonId]
      );
      const { rows: updated } = await client.query(
        `UPDATE "Lesson" SET "status" = 'PUBLISHED', "publishedAt" = NOW(), "updatedAt" = NOW()
         WHERE "id" = $1 RETURNING *`,
        [lessonId]
      );
      return this.mapLesson(updated[0]);
    });
  }

  async restoreLessonVersion(lessonId: string, adminId: string | null): Promise<FullLessonBundle | null> {
    const original = await this.getFullLessonById(lessonId);
    if (!original) return null;
    const created = await this.createLesson({
      chapterId: original.lesson.chapterId,
      sourceId: original.lesson.sourceId,
      readingLevel: original.lesson.readingLevel,
      checkEveryCards: original.lesson.checkEveryCards,
      readabilityAvgWords: original.lesson.readabilityAvgWords,
      readabilityLongWordPct: original.lesson.readabilityLongWordPct,
      createdByAdminId: adminId,
      status: 'DRAFT',
    });
    const copiedCards = original.cards.map(({ id: _id, lessonId: _lid, ...rest }) => rest);
    const copiedGlossary = original.glossary.map(({ id: _id, lessonId: _lid, ...rest }) => rest);
    await this.replaceCardsAndGlossary(created.id, copiedCards, copiedGlossary);
    return this.getFullLessonById(created.id);
  }

  async replaceCardsAndGlossary(lessonId: string, cards: CreateCardInput[], glossary: CreateGlossaryInput[]) {
    const readability = computeEnglishReadability(cards);
    return this.withTx(async (client) => {
      await client.query(`DELETE FROM "LessonCard" WHERE "lessonId" = $1`, [lessonId]);
      await client.query(`DELETE FROM "GlossaryTerm" WHERE "lessonId" = $1`, [lessonId]);

      const insertedCards: LessonCardRecord[] = [];
      for (let i = 0; i < cards.length; i++) {
        const c = cards[i];
        const id = cuid();
        const { rows } = await client.query(
          `INSERT INTO "LessonCard" (
            "id","lessonId","order","kind",
            "titleEn","titleHi","titleGu","titleMr",
            "bodyEn","bodyHi","bodyGu","bodyMr",
            "simplerEn","simplerHi","simplerGu","simplerMr",
            "exampleEn","exampleHi","exampleGu","exampleMr",
            "emoji",
            "checkQuestionEn","checkQuestionHi","checkQuestionGu","checkQuestionMr",
            "checkKeyIdeas",
            "checkModelAnswerEn","checkModelAnswerHi","checkModelAnswerGu","checkModelAnswerMr",
            "sourceExcerpt","warningsJson","generationFailed"
          ) VALUES (
            $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,
            $22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33
          ) RETURNING *`,
          [
            id,
            lessonId,
            c.order || i + 1,
            c.kind || 'CONCEPT',
            c.titleEn,
            c.titleHi,
            c.titleGu,
            c.titleMr,
            c.bodyEn,
            c.bodyHi,
            c.bodyGu,
            c.bodyMr,
            c.simplerEn,
            c.simplerHi,
            c.simplerGu,
            c.simplerMr,
            c.exampleEn,
            c.exampleHi,
            c.exampleGu,
            c.exampleMr,
            c.emoji || '🌱',
            c.checkQuestionEn,
            c.checkQuestionHi,
            c.checkQuestionGu,
            c.checkQuestionMr,
            c.checkKeyIdeas,
            c.checkModelAnswerEn,
            c.checkModelAnswerHi,
            c.checkModelAnswerGu,
            c.checkModelAnswerMr,
            c.sourceExcerpt || '',
            JSON.stringify(c.warnings ?? []),
            Boolean(c.generationFailed),
          ]
        );
        insertedCards.push(this.mapCard(rows[0]));
      }

      const insertedGlossary: GlossaryTermRecord[] = [];
      for (const g of glossary) {
        const id = cuid();
        const { rows } = await client.query(
          `INSERT INTO "GlossaryTerm" ("id","lessonId","term","meaningEn","meaningHi","meaningGu","meaningMr","exampleEn","exampleHi","exampleGu","exampleMr")
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
          [id, lessonId, g.term, g.meaningEn, g.meaningHi, g.meaningGu, g.meaningMr, g.exampleEn, g.exampleHi, g.exampleGu, g.exampleMr]
        );
        insertedGlossary.push(this.mapGlossary(rows[0]));
      }

      await client.query(
        `UPDATE "Lesson" SET "readabilityAvgWords"=$2, "readabilityLongWordPct"=$3, "updatedAt"=NOW() WHERE "id"=$1`,
        [lessonId, readability.avgWordsPerSentence, readability.longWordPercent]
      );

      return { cards: insertedCards, glossary: insertedGlossary };
    });
  }

  async replaceGlossary(lessonId: string, glossary: CreateGlossaryInput[]) {
    return this.withTx(async (client) => {
      await client.query(`DELETE FROM "GlossaryTerm" WHERE "lessonId" = $1`, [lessonId]);
      const inserted: GlossaryTermRecord[] = [];
      for (const g of glossary) {
        const id = cuid();
        const { rows } = await client.query(
          `INSERT INTO "GlossaryTerm" ("id","lessonId","term","meaningEn","meaningHi","meaningGu","meaningMr","exampleEn","exampleHi","exampleGu","exampleMr")
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
          [id, lessonId, g.term, g.meaningEn, g.meaningHi, g.meaningGu, g.meaningMr, g.exampleEn, g.exampleHi, g.exampleGu, g.exampleMr]
        );
        inserted.push(this.mapGlossary(rows[0]));
      }
      await client.query(`UPDATE "Lesson" SET "updatedAt"=NOW() WHERE "id"=$1`, [lessonId]);
      return inserted;
    });
  }

  private async refreshReadability(lessonId: string) {
    const { rows } = await this.pool.query(`SELECT "bodyEn" FROM "LessonCard" WHERE "lessonId" = $1`, [lessonId]);
    const r = computeEnglishReadability(rows.map((row) => ({ bodyEn: String(row.bodyEn ?? '') })));
    await this.pool.query(
      `UPDATE "Lesson" SET "readabilityAvgWords"=$2, "readabilityLongWordPct"=$3, "updatedAt"=NOW() WHERE "id"=$1`,
      [lessonId, r.avgWordsPerSentence, r.longWordPercent]
    );
  }

  async getCardById(cardId: string) {
    const { rows } = await this.pool.query(`SELECT * FROM "LessonCard" WHERE "id" = $1`, [cardId]);
    return rows[0] ? this.mapCard(rows[0]) : null;
  }

  async createCard(lessonId: string, data: CreateCardInput) {
    const { rows: maxR } = await this.pool.query(
      `SELECT COALESCE(MAX("order"), 0)::int AS maxo FROM "LessonCard" WHERE "lessonId" = $1`,
      [lessonId]
    );
    const id = cuid();
    const { rows } = await this.pool.query(
      `INSERT INTO "LessonCard" (
        "id","lessonId","order","kind",
        "titleEn","titleHi","titleGu","titleMr",
        "bodyEn","bodyHi","bodyGu","bodyMr",
        "simplerEn","simplerHi","simplerGu","simplerMr",
        "exampleEn","exampleHi","exampleGu","exampleMr",
        "emoji",
        "checkQuestionEn","checkQuestionHi","checkQuestionGu","checkQuestionMr",
        "checkKeyIdeas",
        "checkModelAnswerEn","checkModelAnswerHi","checkModelAnswerGu","checkModelAnswerMr",
        "sourceExcerpt","warningsJson","generationFailed"
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,
        $22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33
      ) RETURNING *`,
      [
        id,
        lessonId,
        data.order || Number(maxR[0].maxo) + 1,
        data.kind || 'CONCEPT',
        data.titleEn,
        data.titleHi,
        data.titleGu,
        data.titleMr,
        data.bodyEn,
        data.bodyHi,
        data.bodyGu,
        data.bodyMr,
        data.simplerEn,
        data.simplerHi,
        data.simplerGu,
        data.simplerMr,
        data.exampleEn,
        data.exampleHi,
        data.exampleGu,
        data.exampleMr,
        data.emoji || '🌱',
        data.checkQuestionEn,
        data.checkQuestionHi,
        data.checkQuestionGu,
        data.checkQuestionMr,
        data.checkKeyIdeas,
        data.checkModelAnswerEn,
        data.checkModelAnswerHi,
        data.checkModelAnswerGu,
        data.checkModelAnswerMr,
        data.sourceExcerpt || '',
        JSON.stringify(data.warnings ?? []),
        Boolean(data.generationFailed),
      ]
    );
    await this.refreshReadability(lessonId);
    return this.mapCard(rows[0]);
  }

  async updateCard(cardId: string, patch: Partial<CreateCardInput>) {
    const cur = await this.getCardById(cardId);
    if (!cur) return null;
    const merged: LessonCardRecord = { ...cur, ...patch, warnings: patch.warnings ?? cur.warnings };
    const { rows } = await this.pool.query(
      `UPDATE "LessonCard" SET
        "order"=$2,"kind"=$3,
        "titleEn"=$4,"titleHi"=$5,"titleGu"=$6,"titleMr"=$7,
        "bodyEn"=$8,"bodyHi"=$9,"bodyGu"=$10,"bodyMr"=$11,
        "simplerEn"=$12,"simplerHi"=$13,"simplerGu"=$14,"simplerMr"=$15,
        "exampleEn"=$16,"exampleHi"=$17,"exampleGu"=$18,"exampleMr"=$19,
        "emoji"=$20,
        "checkQuestionEn"=$21,"checkQuestionHi"=$22,"checkQuestionGu"=$23,"checkQuestionMr"=$24,
        "checkKeyIdeas"=$25,
        "checkModelAnswerEn"=$26,"checkModelAnswerHi"=$27,"checkModelAnswerGu"=$28,"checkModelAnswerMr"=$29,
        "sourceExcerpt"=$30,"warningsJson"=$31,"generationFailed"=$32
       WHERE "id"=$1 RETURNING *`,
      [
        cardId,
        merged.order,
        merged.kind,
        merged.titleEn,
        merged.titleHi,
        merged.titleGu,
        merged.titleMr,
        merged.bodyEn,
        merged.bodyHi,
        merged.bodyGu,
        merged.bodyMr,
        merged.simplerEn,
        merged.simplerHi,
        merged.simplerGu,
        merged.simplerMr,
        merged.exampleEn,
        merged.exampleHi,
        merged.exampleGu,
        merged.exampleMr,
        merged.emoji,
        merged.checkQuestionEn,
        merged.checkQuestionHi,
        merged.checkQuestionGu,
        merged.checkQuestionMr,
        merged.checkKeyIdeas,
        merged.checkModelAnswerEn,
        merged.checkModelAnswerHi,
        merged.checkModelAnswerGu,
        merged.checkModelAnswerMr,
        merged.sourceExcerpt,
        JSON.stringify(merged.warnings),
        Boolean(merged.generationFailed),
      ]
    );
    await this.refreshReadability(cur.lessonId);
    return this.mapCard(rows[0]);
  }

  async deleteCard(lessonId: string, cardId: string) {
    const res = await this.pool.query(`DELETE FROM "LessonCard" WHERE "id" = $1 AND "lessonId" = $2`, [cardId, lessonId]);
    if ((res.rowCount ?? 0) === 0) return false;
    const { rows } = await this.pool.query(
      `SELECT "id" FROM "LessonCard" WHERE "lessonId" = $1 ORDER BY "order" ASC`,
      [lessonId]
    );
    await this.reorderCards(lessonId, rows.map((r) => String(r.id)));
    await this.refreshReadability(lessonId);
    return true;
  }

  async reorderCards(lessonId: string, orderedCardIds: string[]) {
    await this.withTx(async (client) => {
      for (let i = 0; i < orderedCardIds.length; i++) {
        await client.query(`UPDATE "LessonCard" SET "order" = $3 WHERE "id" = $1 AND "lessonId" = $2`, [
          orderedCardIds[i],
          lessonId,
          i + 1,
        ]);
      }
      await client.query(`UPDATE "Lesson" SET "updatedAt"=NOW() WHERE "id"=$1`, [lessonId]);
    });
  }

  async getProgress(profileId: string, lessonId: string) {
    const { rows } = await this.pool.query(
      `SELECT * FROM "LessonProgress" WHERE "profileId" = $1 AND "lessonId" = $2 LIMIT 1`,
      [profileId, lessonId]
    );
    return rows[0] ? this.mapProgress(rows[0]) : null;
  }

  async getProgressForProfileChapterLessons(profileId: string, lessonIds: string[]) {
    const map = new Map<string, LessonProgressRecord>();
    if (lessonIds.length === 0) return map;
    const { rows } = await this.pool.query(
      `SELECT * FROM "LessonProgress" WHERE "profileId" = $1 AND "lessonId" = ANY($2::text[])`,
      [profileId, lessonIds]
    );
    for (const r of rows) {
      const p = this.mapProgress(r);
      map.set(p.lessonId, p);
    }
    return map;
  }

  async getLatestUnfinishedLearningForProfile(profileId: string, standardId: string): Promise<ContinueLearningItem | null> {
    const { rows } = await this.pool.query(
      `SELECT lp."lessonId", lp."currentCardOrder", lp."updatedAt",
              c."id" AS "chapterId", c."nameEn" AS "chapterNameEn", c."nameHi" AS "chapterNameHi",
              c."nameGu" AS "chapterNameGu", c."nameMr" AS "chapterNameMr",
              (SELECT COUNT(*)::int FROM "LessonCard" lc WHERE lc."lessonId" = l."id") AS "totalCards"
       FROM "LessonProgress" lp
       JOIN "Lesson" l ON l."id" = lp."lessonId"
       JOIN "Chapter" c ON c."id" = l."chapterId"
       JOIN "Subject" s ON s."id" = c."subjectId"
       WHERE lp."profileId" = $1
         AND lp."completedAt" IS NULL
         AND l."status" = 'PUBLISHED'
         AND c."isPublished" = true
         AND s."isPublished" = true
         AND s."standardId" = $2
       ORDER BY lp."updatedAt" DESC
       LIMIT 1`,
      [profileId, standardId]
    );
    if (!rows[0] || Number(rows[0].totalCards) === 0) return null;
    const r = rows[0];
    return {
      chapterId: String(r.chapterId),
      lessonId: String(r.lessonId),
      chapterNameEn: String(r.chapterNameEn),
      chapterNameHi: String(r.chapterNameHi),
      chapterNameGu: String(r.chapterNameGu),
      chapterNameMr: String(r.chapterNameMr),
      currentCardOrder: Number(r.currentCardOrder),
      totalCards: Number(r.totalCards),
      updatedAt: this.mapIso(r.updatedAt),
    };
  }

  async upsertProgress(data: {
    profileId: string;
    lessonId: string;
    currentCardOrder: number;
    cardsUnderstood?: number;
    completed?: boolean;
  }) {
    const id = cuid();
    const { rows } = await this.pool.query(
      `INSERT INTO "LessonProgress" ("id","profileId","lessonId","currentCardOrder","cardsUnderstood","completedAt")
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT ("profileId","lessonId")
       DO UPDATE SET
         "currentCardOrder" = GREATEST("LessonProgress"."currentCardOrder", EXCLUDED."currentCardOrder"),
         "cardsUnderstood" = GREATEST("LessonProgress"."cardsUnderstood", EXCLUDED."cardsUnderstood"),
         "completedAt" = COALESCE("LessonProgress"."completedAt", EXCLUDED."completedAt"),
         "updatedAt" = NOW()
       RETURNING *`,
      [id, data.profileId, data.lessonId, data.currentCardOrder, data.cardsUnderstood ?? 0, data.completed ? nowIso() : null]
    );
    return this.mapProgress(rows[0]);
  }

  async recordCardEvents(profileId: string, events: Array<{ lessonId: string; cardId: string; type: CardEventType }>) {
    if (events.length === 0) return 0;
    await this.withTx(async (client) => {
      for (const ev of events) {
        await client.query(
          `INSERT INTO "CardEvent" ("id","profileId","lessonId","cardId","type")
           VALUES ($1,$2,$3,$4,$5)`,
          [cuid(), profileId, ev.lessonId, ev.cardId, ev.type]
        );
      }
    });
    return events.length;
  }

  async createDoubtLog(data: Omit<DoubtLogRecord, 'id' | 'createdAt' | 'studentName' | 'cardTitleEn'>) {
    const id = cuid();
    const { rows } = await this.pool.query(
      `INSERT INTO "DoubtLog" ("id","profileId","lessonId","cardId","question","answer","inLesson")
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [id, data.profileId, data.lessonId, data.cardId, data.question, data.answer, data.inLesson]
    );
    return {
      id: String(rows[0].id),
      profileId: String(rows[0].profileId),
      lessonId: String(rows[0].lessonId),
      cardId: rows[0].cardId ? String(rows[0].cardId) : null,
      question: String(rows[0].question),
      answer: String(rows[0].answer),
      inLesson: Boolean(rows[0].inLesson),
      createdAt: this.mapIso(rows[0].createdAt),
    };
  }

  async getLessonAnalytics(lessonId: string): Promise<LessonAnalyticsResult> {
    const [progRes, cardsRes, eventsRes, doubtsRes] = await Promise.all([
      this.pool.query(
        `SELECT COUNT(*)::int AS started,
                COUNT("completedAt")::int AS completed
         FROM "LessonProgress" WHERE "lessonId" = $1`,
        [lessonId]
      ),
      this.pool.query(
        `SELECT "id","order","titleEn","emoji" FROM "LessonCard" WHERE "lessonId" = $1 ORDER BY "order" ASC`,
        [lessonId]
      ),
      this.pool.query(
        `SELECT "cardId","type",COUNT(*)::int AS cnt
         FROM "CardEvent" WHERE "lessonId" = $1 GROUP BY "cardId","type"`,
        [lessonId]
      ),
      this.pool.query(
        `SELECT d.*, p."name" AS "studentName", lc."titleEn" AS "cardTitleEn"
         FROM "DoubtLog" d
         LEFT JOIN "Profile" p ON p."id" = d."profileId"
         LEFT JOIN "LessonCard" lc ON lc."id" = d."cardId"
         WHERE d."lessonId" = $1
         ORDER BY d."createdAt" DESC
         LIMIT 20`,
        [lessonId]
      ),
    ]);

    const startedCount = Number(progRes.rows[0]?.started ?? 0);
    const completedCount = Number(progRes.rows[0]?.completed ?? 0);
    const completionRate = startedCount > 0 ? Math.round((completedCount / startedCount) * 100) : 0;

    const eventMap = new Map<string, Record<string, number>>();
    for (const r of eventsRes.rows) {
      const cid = String(r.cardId);
      const counts = eventMap.get(cid) ?? {};
      counts[String(r.type)] = Number(r.cnt);
      eventMap.set(cid, counts);
    }

    const cardRows: LessonCardAnalytics[] = cardsRes.rows.map((c) => {
      const counts = eventMap.get(String(c.id)) ?? {};
      const viewed = counts['VIEWED'] ?? 0;
      const replayed = counts['REPLAYED'] ?? 0;
      const simpler = counts['SIMPLER'] ?? 0;
      const example = counts['EXAMPLE'] ?? 0;
      const wordLookup = counts['WORD_LOOKUP'] ?? 0;
      const doubts = counts['DOUBT'] ?? 0;
      const checkPassed = counts['CHECK_PASSED'] ?? 0;
      const checkFailed = counts['CHECK_FAILED'] ?? 0;
      const totalChecks = checkPassed + checkFailed;
      const checkPassRate = totalChecks > 0 ? Math.round((checkPassed / totalChecks) * 100) : null;
      const confusionScore = simpler * 3 + doubts * 3 + checkFailed * 4 + replayed * 2 + wordLookup;
      return {
        cardId: String(c.id),
        order: Number(c.order),
        titleEn: String(c.titleEn),
        emoji: String(c.emoji ?? '🌱'),
        viewed,
        replayed,
        simpler,
        example,
        wordLookup,
        doubts,
        checkPassed,
        checkFailed,
        checkPassRate,
        confusionScore,
        isConfusing: false,
      };
    });

    const topConfusingIds = new Set(
      [...cardRows]
        .filter((c) => c.confusionScore > 0)
        .sort((a, b) => b.confusionScore - a.confusionScore)
        .slice(0, 3)
        .map((c) => c.cardId)
    );
    cardRows.forEach((r) => {
      r.isConfusing = topConfusingIds.has(r.cardId);
    });

    const recentDoubts: DoubtLogRecord[] = doubtsRes.rows.map((d) => ({
      id: String(d.id),
      profileId: String(d.profileId),
      lessonId: String(d.lessonId),
      cardId: d.cardId ? String(d.cardId) : null,
      question: String(d.question),
      answer: String(d.answer),
      inLesson: Boolean(d.inLesson),
      createdAt: this.mapIso(d.createdAt),
      studentName: d.studentName ? String(d.studentName) : 'Student',
      cardTitleEn: d.cardTitleEn ? String(d.cardTitleEn) : null,
    }));

    return {
      lessonId,
      startedCount,
      completedCount,
      completionRate,
      cards: cardRows,
      recentDoubts,
    };
  }
}

let cachedLessonRepo: LessonRepository | null = null;
let lessonInitPromise: Promise<LessonRepository> | null = null;

export async function getLessonRepository(): Promise<LessonRepository> {
  if (cachedLessonRepo) return cachedLessonRepo;
  if (lessonInitPromise) return lessonInitPromise;

  lessonInitPromise = (async () => {
    const coreRepo = await getRepository();
    const dbUrl = process.env.DATABASE_URL?.trim();
    if (coreRepo.mode === 'postgres' && dbUrl && !dbUrl.includes('USER:PASSWORD')) {
      try {
        const pgRepo = new PgLessonRepository(dbUrl);
        await pgRepo.ensureTables();
        await pgRepo.seedDefaultLesson();
        cachedLessonRepo = pgRepo;
        return pgRepo;
      } catch (err) {
        console.warn('[Bolo Learn DB] Falling back to in-memory lesson store:', err instanceof Error ? err.message : err);
      }
    }
    const mem = new MemoryLessonRepository();
    await mem.seedDefaultLesson();
    cachedLessonRepo = mem;
    return mem;
  })();

  return lessonInitPromise;
}
