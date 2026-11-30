import type { Difficulty } from '../types.ts';

export interface SeedStandard {
  key: string;
  order: number;
  nameEn: string;
  nameHi: string;
  nameGu: string;
  nameMr: string;
  isPublished: boolean;
}

export interface SeedSubject {
  standardKey: string;
  order: number;
  nameEn: string;
  nameHi: string;
  nameGu: string;
  nameMr: string;
  icon: string;
  color: string;
  isPublished: boolean;
}

export interface SeedChapter {
  standardKey: string;
  subjectNameEn: string;
  order: number;
  nameEn: string;
  nameHi: string;
  nameGu: string;
  nameMr: string;
  descriptionEn: string;
  isPublished: boolean;
}

export interface SeedQuestion {
  chapterNameEn: string;
  order: number;
  topic: string;
  textEn: string;
  textHi: string;
  textGu: string;
  textMr: string;
  modelAnswerEn: string;
  modelAnswerHi: string;
  modelAnswerGu: string;
  modelAnswerMr: string;
  keyIdeas: string;
  difficulty: Difficulty;
  isPublished: boolean;
}

export const SEED_STANDARDS: SeedStandard[] = [
  {
    key: '8',
    order: 1,
    nameEn: 'Class 8',
    nameHi: 'कक्षा 8',
    nameGu: 'ધોરણ 8',
    nameMr: 'इयत्ता 8',
    isPublished: true,
  },
  {
    key: '9',
    order: 2,
    nameEn: 'Class 9',
    nameHi: 'कक्षा 9',
    nameGu: 'ધોરણ 9',
    nameMr: 'इयत्ता 9',
    isPublished: true,
  },
  {
    key: '10',
    order: 3,
    nameEn: 'Class 10',
    nameHi: 'कक्षा 10',
    nameGu: 'ધોરણ 10',
    nameMr: 'इयत्ता 10',
    isPublished: true,
  },
  {
    key: 'NIOS',
    order: 4,
    nameEn: 'NIOS Open School',
    nameHi: 'NIOS ओपन स्कूल',
    nameGu: 'NIOS ઓપન સ્કૂલ',
    nameMr: 'NIOS मुक्त विद्यालय',
    isPublished: true,
  },
  {
    key: 'JOB',
    order: 5,
    nameEn: 'Job Exam',
    nameHi: 'नौकरी परीक्षा',
    nameGu: 'નોકરી પરીક્ષા',
    nameMr: 'नोकरी परीक्षा',
    isPublished: true,
  },
];

export const SEED_SUBJECTS: SeedSubject[] = [
  {
    standardKey: '8',
    order: 1,
    nameEn: 'Science',
    nameHi: 'विज्ञान',
    nameGu: 'વિજ્ઞાન',
    nameMr: 'विज्ञान',
    icon: 'Leaf',
    color: 'emerald',
    isPublished: true,
  },
  {
    standardKey: '8',
    order: 2,
    nameEn: 'Maths',
    nameHi: 'गणित',
    nameGu: 'ગણિત',
    nameMr: 'गणित',
    icon: 'Calculator',
    color: 'blue',
    isPublished: true,
  },
];

export const SEED_CHAPTERS: SeedChapter[] = [
  {
    standardKey: '8',
    subjectNameEn: 'Science',
    order: 1,
    nameEn: 'Plants and Photosynthesis',
    nameHi: 'पौधे और प्रकाश संश्लेषण',
    nameGu: 'છોડ અને પ્રકાશસંશ્લેષણ',
    nameMr: 'वनस्पती आणि प्रकाशसंश्लेषण',
    descriptionEn: 'How green plants make food using sunlight, water, air, and chlorophyll.',
    isPublished: true,
  },
  {
    standardKey: '8',
    subjectNameEn: 'Maths',
    order: 1,
    nameEn: 'Fractions',
    nameHi: 'भिन्न',
    nameGu: 'અપૂર્ણાંક',
    nameMr: 'अपूर्णांक',
    descriptionEn: 'Understanding parts of a whole and comparing fractions.',
    isPublished: true,
  },
];

export const SEED_QUESTIONS: SeedQuestion[] = [
  {
    chapterNameEn: 'Plants and Photosynthesis',
    order: 1,
    topic: 'Photosynthesis ingredients',
    textEn: 'What do plants make their food from?',
    textHi: 'पौधे अपना भोजन किन चीज़ों से बनाते हैं?',
    textGu: 'છોડ પોતાનો ખોરાક કઈ વસ્તુઓમાંથી બનાવે છે?',
    textMr: 'वनस्पती स्वतःचे अन्न कोणत्या गोष्टींपासून तयार करतात?',
    modelAnswerEn: 'Plants make their food from sunlight, water, and carbon dioxide from the air.',
    modelAnswerHi: 'पौधे अपना भोजन सूरज की रोशनी, पानी और हवा की कार्बन डाइऑक्साइड से बनाते हैं।',
    modelAnswerGu: 'છોડ પોતાનો ખોરાક સૂર્યપ્રકાશ, પાણી અને હવાના કાર્બન ડાયોક્સાઈડમાંથી બનાવે છે.',
    modelAnswerMr: 'वनस्पती स्वतःचे अन्न सूर्यप्रकाश, पाणी आणि हवेतील कार्बन डायऑक्साइडपासून तयार करतात.',
    keyIdeas: 'sunlight, water, carbon dioxide (air)',
    difficulty: 'EASY',
    isPublished: true,
  },
  {
    chapterNameEn: 'Plants and Photosynthesis',
    order: 2,
    topic: 'Plant kitchen (leaves)',
    textEn: 'Which part of the plant makes food?',
    textHi: 'पौधे का कौन सा भाग भोजन बनाता है?',
    textGu: 'છોડનો કયો ભાગ ખોરાક બનાવે છે?',
    textMr: 'वनस्पतीचा कोणता भाग अन्न तयार करतो?',
    modelAnswerEn: 'The green leaves make food for the plant with the help of chlorophyll.',
    modelAnswerHi: 'पौधे की हरी पत्तियाँ क्लोरोफिल की मदद से भोजन बनाती हैं।',
    modelAnswerGu: 'છોડના લીલા પાંદડા ક્લોરોફિલની મદદથી ખોરાક બનાવે છે.',
    modelAnswerMr: 'वनस्पतीची हिरवी पाने क्लोरोफिलच्या मदतीने अन्न तयार करतात.',
    keyIdeas: 'leaves, chlorophyll',
    difficulty: 'EASY',
    isPublished: true,
  },
  {
    chapterNameEn: 'Plants and Photosynthesis',
    order: 3,
    topic: 'Oxygen release',
    textEn: 'Which gas do plants give out?',
    textHi: 'पौधे कौन सी गैस बाहर छोड़ते हैं?',
    textGu: 'છોડ કયો વાયુ બહાર છોડે છે?',
    textMr: 'वनस्पती कोणता वायू बाहेर सोडतात?',
    modelAnswerEn: 'Plants give out oxygen gas when they make their food.',
    modelAnswerHi: 'पौधे भोजन बनाते समय ऑक्सीजन गैस बाहर छोड़ते हैं।',
    modelAnswerGu: 'છોડ ખોરાક બનાવતી વખતે ઓક્સિજન વાયુ બહાર છોડે છે.',
    modelAnswerMr: 'वनस्पती अन्न तयार करताना ऑक्सिजन वायू बाहेर सोडतात.',
    keyIdeas: 'oxygen',
    difficulty: 'EASY',
    isPublished: true,
  },
  {
    chapterNameEn: 'Plants and Photosynthesis',
    order: 4,
    topic: 'Role of chlorophyll',
    textEn: 'What does chlorophyll do?',
    textHi: 'क्लोरोफिल क्या काम करता है?',
    textGu: 'ક્લોરોફિલ શું કામ કરે છે?',
    textMr: 'क्लोरोफिल काय काम करते?',
    modelAnswerEn: 'Chlorophyll is the green pigment in leaves that absorbs sunlight to help make food.',
    modelAnswerHi: 'क्लोरोफिल पत्तियों का हरा रंग है जो सूरज की रोशनी सोखकर भोजन बनाने में मदद करता है।',
    modelAnswerGu: 'ક્લોરોફિલ પાંદડાનું લીલું રંજકદ્રવ્ય છે જે સૂર્યપ્રકાશ શોષીને ખોરાક બનાવવામાં મદદ કરે છે.',
    modelAnswerMr: 'क्लोरोफिल हे पानांमधील हिरवे द्रव्य आहे जे सूर्यप्रकाश शोषून अन्न तयार करण्यास मदत करते.',
    keyIdeas: 'green pigment, absorbs sunlight',
    difficulty: 'MEDIUM',
    isPublished: true,
  },
  {
    chapterNameEn: 'Plants and Photosynthesis',
    order: 5,
    topic: 'Water absorption',
    textEn: 'Where do plants get water from?',
    textHi: 'पौधों को पानी कहाँ से मिलता है?',
    textGu: 'છોડને પાણી ક્યાંથી મળે છે?',
    textMr: 'वनस्पतींना पाणी कोठून मिळते?',
    modelAnswerEn: 'Plants absorb water from the soil through their roots.',
    modelAnswerHi: 'पौधे अपनी जड़ों से मिट्टी के अंदर से पानी सोखते हैं।',
    modelAnswerGu: 'છોડ પોતાના મૂળ દ્વારા જમીન (માટી) માંથી પાણી શોષે છે.',
    modelAnswerMr: 'वनस्पती त्यांच्या मुळांमधून जमिनीतील मातीमधून पाणी शोषून घेतात.',
    keyIdeas: 'roots, soil',
    difficulty: 'EASY',
    isPublished: true,
  },
];
