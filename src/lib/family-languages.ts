/** Shared (client + server): the avatar's languages, Microsoft Neural voices, greetings and fixed spoken lines. */
import { familyAddress, type AvatarGender, type MemberGender } from '@/lib/family-voice';

export const FAMILY_LANGS = ['te', 'hi', 'en', 'ta', 'kn', 'ml', 'mr', 'bn', 'or', 'pa', 'gu', 'ur'] as const;
export type FamilyLang = (typeof FAMILY_LANGS)[number];

export const isFamilyLang = (value: unknown): value is FamilyLang => FAMILY_LANGS.includes(value as FamilyLang);

/** Speech locale and the two Azure Neural voices (female / male) of each language. */
export const LANG_VOICE: Record<FamilyLang, { locale: string; english: string; female: string; male: string }> = {
  te: { locale: 'te-IN', english: 'Telugu', female: 'te-IN-ShrutiNeural', male: 'te-IN-MohanNeural' },
  hi: { locale: 'hi-IN', english: 'Hindi', female: 'hi-IN-SwaraNeural', male: 'hi-IN-MadhurNeural' },
  en: { locale: 'en-IN', english: 'English (Indian)', female: 'en-IN-NeerjaNeural', male: 'en-IN-PrabhatNeural' },
  ta: { locale: 'ta-IN', english: 'Tamil', female: 'ta-IN-PallaviNeural', male: 'ta-IN-ValluvarNeural' },
  kn: { locale: 'kn-IN', english: 'Kannada', female: 'kn-IN-SapnaNeural', male: 'kn-IN-GaganNeural' },
  ml: { locale: 'ml-IN', english: 'Malayalam', female: 'ml-IN-SobhanaNeural', male: 'ml-IN-MidhunNeural' },
  mr: { locale: 'mr-IN', english: 'Marathi', female: 'mr-IN-AarohiNeural', male: 'mr-IN-ManoharNeural' },
  bn: { locale: 'bn-IN', english: 'Bengali', female: 'bn-IN-TanishaaNeural', male: 'bn-IN-BashkarNeural' },
  or: { locale: 'or-IN', english: 'Odia', female: 'or-IN-SubhasiniNeural', male: 'or-IN-SukantNeural' },
  pa: { locale: 'pa-IN', english: 'Punjabi', female: 'pa-IN-VaaniNeural', male: 'pa-IN-OjasNeural' },
  gu: { locale: 'gu-IN', english: 'Gujarati', female: 'gu-IN-DhwaniNeural', male: 'gu-IN-NiranjanNeural' },
  ur: { locale: 'ur-IN', english: 'Urdu', female: 'ur-IN-GulNeural', male: 'ur-IN-SalmanNeural' },
};

export const neuralVoice = (lang: FamilyLang, gender: AvatarGender) => LANG_VOICE[lang][gender];

/**
 * Google Cloud TTS has no te-IN Neural2 voices; its most natural Indian voices are Chirp 3: HD
 * (te-IN-Chirp3-HD-Kore female, te-IN-Chirp3-HD-Charon male). Odia and Punjabi are not offered: Azure / browser speak those.
 */
const GOOGLE_LANGS: FamilyLang[] = ['te', 'hi', 'en', 'ta', 'kn', 'ml', 'mr', 'bn', 'gu', 'ur'];
export const googleVoice = (lang: FamilyLang, gender: AvatarGender) =>
  GOOGLE_LANGS.includes(lang) ? `${LANG_VOICE[lang].locale}-Chirp3-HD-${gender === 'female' ? 'Kore' : 'Charon'}` : null;

/** Respectful way to call someone in each language (Telugu has its own loving form for women). */
const HONOR: Record<Exclude<FamilyLang, 'te'>, (first: string) => string> = {
  hi: first => (first ? `${first} जी` : 'जी'), mr: first => (first ? `${first} जी` : ''),
  pa: first => (first ? `${first} ਜੀ` : 'ਜੀ'), ur: first => (first ? `${first} جی` : ''),
  kn: first => (first ? `${first} ಅವರೇ` : ''), en: first => first, ta: first => first, ml: first => first,
  bn: first => first, or: first => first, gu: first => first,
};

export function callFor(lang: FamilyLang, gender: MemberGender, name?: string | null) {
  if (lang === 'te') return familyAddress(gender, name).call;
  return HONOR[lang](name?.trim().split(/\s+/)[0]?.slice(0, 40) ?? '');
}

const fill = (template: string, who: string) =>
  template.replaceAll('{n}', who).replace(/\s+([,،?!.])/g, '$1').replace(/^[,،]\s*/, '').replace(/\s{2,}/g, ' ').trim();

const TE_RESPECTFUL = [
  'చెప్పండి {n}, ఏం చేద్దాం? బాగున్నారా?',
  'నమస్కారం {n}, ఎలా ఉన్నారు? ఏం సహాయం కావాలి?',
  '{n}, బాగున్నారా? తిన్నారా? ఏం చేస్తున్నారు?',
];
const TE_LOVING = [
  'చెప్పండి {n}, ఎలా ఉన్నావు?',
  '{n}, బాగున్నావా? తిన్నావా? ఏం చేస్తున్నావు?',
  'నమస్కారం {n}, ఏం సహాయం కావాలి చెప్పు?',
];

const GREETINGS: Record<Exclude<FamilyLang, 'te'>, string[]> = {
  hi: ['नमस्ते {n}, कैसे हैं आप? बताइए, क्या मदद करूँ?', '{n}, आप कैसे हैं? खाना खाया? क्या चल रहा है?', 'बताइए {n}, आज क्या करें? सब ठीक है?'],
  en: ['Hello {n}, how are you? How can I help you today?', 'Hi {n}, so good to hear from you! Have you eaten? What shall we do?', 'Tell me {n}, how are you doing? What do you need?'],
  ta: ['வணக்கம் {n}, எப்படி இருக்கீங்க? என்ன உதவி வேணும்?', '{n}, நல்லா இருக்கீங்களா? சாப்பிட்டீங்களா? என்ன பண்றீங்க?', 'சொல்லுங்க {n}, இன்னைக்கு என்ன செய்யலாம்?'],
  kn: ['ನಮಸ್ಕಾರ {n}, ಹೇಗಿದ್ದೀರಿ? ಏನು ಸಹಾಯ ಬೇಕು?', '{n}, ಚೆನ್ನಾಗಿದ್ದೀರಾ? ಊಟ ಆಯ್ತಾ? ಏನು ಮಾಡ್ತಿದ್ದೀರಿ?', 'ಹೇಳಿ {n}, ಇವತ್ತು ಏನು ಮಾಡೋಣ?'],
  ml: ['നമസ്കാരം {n}, സുഖമാണോ? എന്ത് സഹായം വേണം?', '{n}, സുഖമല്ലേ? കഴിച്ചോ? എന്ത് ചെയ്യുന്നു?', 'പറയൂ {n}, ഇന്ന് എന്ത് ചെയ്യാം?'],
  mr: ['नमस्कार {n}, कसे आहात? काय मदत हवी?', '{n}, बरे आहात ना? जेवण झालं का? काय करताय?', 'सांगा {n}, आज काय करूया?'],
  bn: ['নমস্কার {n}, কেমন আছেন? কী সাহায্য লাগবে?', '{n}, ভালো আছেন তো? খাওয়া হয়েছে? কী করছেন?', 'বলুন {n}, আজ কী করা যায়?'],
  or: ['ନମସ୍କାର {n}, କେମିତି ଅଛନ୍ତି? କଣ ସାହାଯ୍ୟ ଦରକାର?', '{n}, ଭଲ ଅଛନ୍ତି ତ? ଖାଇଲେଣି? କଣ କରୁଛନ୍ତି?', 'କୁହନ୍ତୁ {n}, ଆଜି କଣ କରିବା?'],
  pa: ['ਸਤ ਸ੍ਰੀ ਅਕਾਲ {n}, ਕੀ ਹਾਲ ਹੈ? ਦੱਸੋ, ਕੀ ਮਦਦ ਕਰਾਂ?', '{n}, ਤੁਸੀਂ ਠੀਕ ਹੋ? ਖਾਣਾ ਖਾਧਾ? ਕੀ ਕਰ ਰਹੇ ਹੋ?', 'ਦੱਸੋ {n}, ਅੱਜ ਕੀ ਕਰੀਏ?'],
  gu: ['નમસ્તે {n}, કેમ છો? શું મદદ જોઈએ?', '{n}, મજામાં છો? જમ્યા? શું કરો છો?', 'બોલો {n}, આજે શું કરીએ?'],
  ur: ['السلام علیکم {n}، آپ کیسے ہیں؟ بتائیے، کیا مدد کروں؟', '{n}، آپ ٹھیک ہیں؟ کھانا کھایا؟ کیا کر رہے ہیں؟', 'بتائیے {n}، آج کیا کریں؟'],
};

export const GREETING_COUNT = 3;

/** A fresh greeting each time the mic opens: `turn` picks one of three, in the member's language and form. */
export function variedGreeting(lang: FamilyLang, gender: MemberGender, name: string | null | undefined, turn: number) {
  const index = ((turn % GREETING_COUNT) + GREETING_COUNT) % GREETING_COUNT;
  if (lang === 'te') {
    const address = familyAddress(gender, name);
    return fill((address.respectful ? TE_RESPECTFUL : TE_LOVING)[index]!, address.call);
  }
  return fill(GREETINGS[lang][index]!, callFor(lang, gender, name));
}

type Lines = {
  /** Shown on the card and spoken before numbers unlock. */
  shareGate: string;
  /** After the share: numbers are listed and the area got a bell. `{s}` = plumbers / vehicle owners. */
  unlocked: string;
  /** After the share, nobody listed: up to 100 members in that town were asked. */
  askedTown: string;
  /** Custom photo: vulgar words or talking as a politician / film actor. */
  decentOnly: string;
  /** After the official-photo rule: a personal chat needs the member's own photo. */
  photoHint: string;
  vehicleOwners: string;
};

export const LINES: Record<FamilyLang, Lines> = {
  te: {
    shareGate: 'మా సేవలు మీరు మరొక 10 వాట్సాప్‌ గ్రూపులకు షేర్ చేయండి. ఆ తర్వాత మీ సేవలు కంటిన్యూ అవుతాయి.',
    unlocked: 'మీకు సంబంధించిన {s} మా దగ్గర లిస్టులో ఉన్నారు చూడండి, మీరు కాల్ చేయండి. అలాగే ఆ ప్రాంతంలో ఉన్న వారందరికీ ఆటోమేటిక్‌గా బెల్ నోటిఫికేషన్ వెళ్లడం జరిగింది, వారు మీకు ఫోన్ చేస్తారు. ఒకవేళ ఫోన్ చేయకుంటే మళ్లీ మమ్మల్ని సంప్రదించండి.',
    askedTown: '{s} ఇప్పుడు మా లిస్టులో లేరు. అందుకే ఆ ప్రాంతంలోని 100 మంది గాయత్రి సభ్యులకు మీకు {s} కావాలని నోటిఫికేషన్ పంపాం. వాళ్ళు నంబర్ పంపగానే ఆటోమేటిక్‌గా మీకు వస్తుంది.',
    decentOnly: 'క్షమించండి, మనం మర్యాదపూర్వకమైన మరియు సురక్షితమైన విషయాలు మాత్రమే మాట్లాడుకుందాం.',
    photoHint: 'లవర్‌తో లేదా ఇతర పర్సనల్ వ్యక్తులతో మాట్లాడాలని ఉంటే, మీరు వేరే ఫోటో అప్లోడ్ చేసుకోండి, మీకు నచ్చింది మాట్లాడుకోండి. మీరు ఏది మాట్లాడినా సమాధానంతో పాటు సహాయం కూడా చేస్తాను.',
    vehicleOwners: 'వెహికల్ ఓనర్స్',
  },
  hi: {
    shareGate: 'कृपया हमारी सेवाएँ और 10 WhatsApp ग्रुप में शेयर करें। उसके बाद आपकी सेवाएँ जारी रहेंगी।',
    unlocked: 'आपके लिए {s} हमारी लिस्ट में हैं, देखिए और कॉल कीजिए। उस इलाके के सभी लोगों को अपने आप बेल नोटिफिकेशन भेज दिया गया है, वे आपको फ़ोन करेंगे। अगर फ़ोन न आए तो हमसे फिर संपर्क करें।',
    askedTown: '{s} अभी हमारी लिस्ट में नहीं हैं। इसलिए उस इलाके के 100 गायत्री सदस्यों को नोटिफिकेशन भेजा है कि आपको {s} चाहिए। नंबर मिलते ही आपको अपने आप भेज दिया जाएगा।',
    decentOnly: 'माफ़ कीजिए, हम सिर्फ़ शालीन और सुरक्षित बातें ही करेंगे।',
    photoHint: 'अगर आप अपने प्रिय या किसी निजी व्यक्ति से बात करना चाहते हैं, तो अपनी अलग फ़ोटो अपलोड करें और मन की बात करें। आप जो भी कहेंगे, मैं जवाब के साथ मदद भी करूँगी।',
    vehicleOwners: 'वाहन मालिक',
  },
  en: {
    shareGate: 'Please share our services with 10 more WhatsApp groups. After that, your services will continue.',
    unlocked: 'The {s} for you are in our list, please have a look and call them. A bell notification has also gone automatically to everyone in that area, and they will call you. If nobody calls, please contact us again.',
    askedTown: 'No {s} are in our list yet. So we notified 100 Gayatri members in that area that you need {s}. As soon as they send a number, it will reach you automatically.',
    decentOnly: 'Sorry, let us talk only about decent and safe things.',
    photoHint: 'If you want to talk with a loved one or someone personal, upload a different photo and talk about whatever you like. Whatever you say, I will answer and help you too.',
    vehicleOwners: 'vehicle owners',
  },
  ta: {
    shareGate: 'தயவுசெய்து எங்கள் சேவைகளை இன்னும் 10 வாட்ஸ்அப் குழுக்களுக்கு பகிருங்கள். அதன் பிறகு உங்கள் சேவைகள் தொடரும்.',
    unlocked: 'உங்களுக்கான {s} எங்கள் பட்டியலில் உள்ளனர், பார்த்து அழையுங்கள். அந்தப் பகுதியில் உள்ள அனைவருக்கும் தானாகவே மணி அறிவிப்பு அனுப்பப்பட்டது, அவர்கள் உங்களை அழைப்பார்கள். அழைக்காவிட்டால் மீண்டும் எங்களைத் தொடர்பு கொள்ளுங்கள்.',
    askedTown: '{s} இப்போது எங்கள் பட்டியலில் இல்லை. அதனால் அந்தப் பகுதியில் உள்ள 100 காயத்ரி உறுப்பினர்களுக்கு அறிவிப்பு அனுப்பினோம். எண் கிடைத்ததும் உங்களுக்கு தானாக வரும்.',
    decentOnly: 'மன்னிக்கவும், நாம் கண்ணியமான மற்றும் பாதுகாப்பான விஷயங்களை மட்டுமே பேசுவோம்.',
    photoHint: 'அன்புக்குரியவருடனோ தனிப்பட்ட நபருடனோ பேச விரும்பினால், வேறு புகைப்படத்தைப் பதிவேற்றி விரும்பியதைப் பேசுங்கள். நீங்கள் எதைப் பேசினாலும் பதிலுடன் உதவியும் செய்வேன்.',
    vehicleOwners: 'வாகன உரிமையாளர்கள்',
  },
  kn: {
    shareGate: 'ದಯವಿಟ್ಟು ನಮ್ಮ ಸೇವೆಗಳನ್ನು ಇನ್ನೂ 10 ವಾಟ್ಸಾಪ್ ಗುಂಪುಗಳಿಗೆ ಹಂಚಿಕೊಳ್ಳಿ. ನಂತರ ನಿಮ್ಮ ಸೇವೆಗಳು ಮುಂದುವರಿಯುತ್ತವೆ.',
    unlocked: 'ನಿಮಗೆ ಬೇಕಾದ {s} ನಮ್ಮ ಪಟ್ಟಿಯಲ್ಲಿದ್ದಾರೆ, ನೋಡಿ ಕರೆ ಮಾಡಿ. ಆ ಪ್ರದೇಶದ ಎಲ್ಲರಿಗೂ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಬೆಲ್ ಅಧಿಸೂಚನೆ ಹೋಗಿದೆ, ಅವರು ನಿಮಗೆ ಕರೆ ಮಾಡುತ್ತಾರೆ. ಕರೆ ಬರದಿದ್ದರೆ ಮತ್ತೆ ನಮ್ಮನ್ನು ಸಂಪರ್ಕಿಸಿ.',
    askedTown: '{s} ಈಗ ನಮ್ಮ ಪಟ್ಟಿಯಲ್ಲಿ ಇಲ್ಲ. ಆದ್ದರಿಂದ ಆ ಪ್ರದೇಶದ 100 ಗಾಯತ್ರಿ ಸದಸ್ಯರಿಗೆ ಅಧಿಸೂಚನೆ ಕಳುಹಿಸಿದ್ದೇವೆ. ನಂಬರ್ ಸಿಕ್ಕ ತಕ್ಷಣ ನಿಮಗೆ ಬರುತ್ತದೆ.',
    decentOnly: 'ಕ್ಷಮಿಸಿ, ನಾವು ಸಭ್ಯ ಮತ್ತು ಸುರಕ್ಷಿತ ವಿಷಯಗಳನ್ನು ಮಾತ್ರ ಮಾತನಾಡೋಣ.',
    photoHint: 'ಪ್ರೀತಿಪಾತ್ರರೊಂದಿಗೆ ಅಥವಾ ವೈಯಕ್ತಿಕ ವ್ಯಕ್ತಿಯೊಂದಿಗೆ ಮಾತನಾಡಬೇಕಿದ್ದರೆ, ಬೇರೆ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ ಇಷ್ಟವಾದುದನ್ನು ಮಾತನಾಡಿ. ನೀವು ಏನು ಹೇಳಿದರೂ ಉತ್ತರದ ಜೊತೆಗೆ ಸಹಾಯವನ್ನೂ ಮಾಡುತ್ತೇನೆ.',
    vehicleOwners: 'ವಾಹನ ಮಾಲೀಕರು',
  },
  ml: {
    shareGate: 'ദയവായി ഞങ്ങളുടെ സേവനങ്ങൾ ഇനിയും 10 വാട്സ്ആപ്പ് ഗ്രൂപ്പുകളിലേക്ക് ഷെയർ ചെയ്യൂ. അതിനുശേഷം നിങ്ങളുടെ സേവനങ്ങൾ തുടരും.',
    unlocked: 'നിങ്ങൾക്കുള്ള {s} ഞങ്ങളുടെ ലിസ്റ്റിലുണ്ട്, നോക്കി വിളിക്കൂ. ആ പ്രദേശത്തെ എല്ലാവർക്കും ഓട്ടോമാറ്റിക്കായി ബെൽ അറിയിപ്പ് പോയിട്ടുണ്ട്, അവർ നിങ്ങളെ വിളിക്കും. വിളിച്ചില്ലെങ്കിൽ വീണ്ടും ഞങ്ങളെ ബന്ധപ്പെടൂ.',
    askedTown: '{s} ഇപ്പോൾ ഞങ്ങളുടെ ലിസ്റ്റിൽ ഇല്ല. അതിനാൽ ആ പ്രദേശത്തെ 100 ഗായത്രി അംഗങ്ങൾക്ക് അറിയിപ്പ് അയച്ചു. നമ്പർ കിട്ടിയാലുടൻ നിങ്ങൾക്ക് ലഭിക്കും.',
    decentOnly: 'ക്ഷമിക്കണം, നമുക്ക് മാന്യവും സുരക്ഷിതവുമായ കാര്യങ്ങൾ മാത്രം സംസാരിക്കാം.',
    photoHint: 'പ്രിയപ്പെട്ടവരോടോ വ്യക്തിപരമായ ഒരാളോടോ സംസാരിക്കണമെങ്കിൽ, മറ്റൊരു ഫോട്ടോ അപ്‌ലോഡ് ചെയ്ത് ഇഷ്ടമുള്ളത് സംസാരിക്കൂ. നിങ്ങൾ എന്ത് പറഞ്ഞാലും മറുപടിയോടൊപ്പം സഹായവും ചെയ്യും.',
    vehicleOwners: 'വാഹന ഉടമകൾ',
  },
  mr: {
    shareGate: 'कृपया आमच्या सेवा आणखी 10 व्हॉट्सअ‍ॅप ग्रुपमध्ये शेअर करा. त्यानंतर तुमच्या सेवा सुरू राहतील.',
    unlocked: 'तुमच्यासाठी {s} आमच्या यादीत आहेत, पाहा आणि कॉल करा. त्या भागातील सर्वांना आपोआप बेल नोटिफिकेशन गेले आहे, ते तुम्हाला फोन करतील. फोन न आल्यास पुन्हा आमच्याशी संपर्क साधा.',
    askedTown: '{s} सध्या आमच्या यादीत नाहीत. म्हणून त्या भागातील 100 गायत्री सदस्यांना नोटिफिकेशन पाठवले आहे. नंबर मिळताच तो तुम्हाला आपोआप मिळेल.',
    decentOnly: 'माफ करा, आपण फक्त सभ्य आणि सुरक्षित गोष्टीच बोलूया.',
    photoHint: 'प्रिय व्यक्तीशी किंवा वैयक्तिक व्यक्तीशी बोलायचे असल्यास, वेगळा फोटो अपलोड करा आणि हवे ते बोला. तुम्ही काहीही बोललात तरी उत्तरासोबत मदतही करेन.',
    vehicleOwners: 'वाहन मालक',
  },
  bn: {
    shareGate: 'অনুগ্রহ করে আমাদের পরিষেবা আরও 10টি হোয়াটসঅ্যাপ গ্রুপে শেয়ার করুন। তারপর আপনার পরিষেবা চালু থাকবে।',
    unlocked: 'আপনার জন্য {s} আমাদের তালিকায় আছেন, দেখে ফোন করুন। ওই এলাকার সবাইকে স্বয়ংক্রিয়ভাবে বেল নোটিফিকেশন পাঠানো হয়েছে, তাঁরা আপনাকে ফোন করবেন। ফোন না এলে আবার আমাদের সঙ্গে যোগাযোগ করুন।',
    askedTown: '{s} এখন আমাদের তালিকায় নেই। তাই ওই এলাকার 100 জন গায়ত্রী সদস্যকে নোটিফিকেশন পাঠানো হয়েছে। নম্বর পেলেই আপনার কাছে স্বয়ংক্রিয়ভাবে পৌঁছে যাবে।',
    decentOnly: 'দুঃখিত, চলুন আমরা শুধু ভদ্র ও নিরাপদ বিষয়েই কথা বলি।',
    photoHint: 'প্রিয়জন বা ব্যক্তিগত কারও সঙ্গে কথা বলতে চাইলে, অন্য একটি ছবি আপলোড করে মন খুলে কথা বলুন। আপনি যা-ই বলুন, উত্তরের সঙ্গে সাহায্যও করব।',
    vehicleOwners: 'গাড়ির মালিক',
  },
  or: {
    shareGate: 'ଦୟାକରି ଆମ ସେବାକୁ ଆଉ 10ଟି ହ୍ୱାଟସଆପ୍ ଗ୍ରୁପରେ ସେୟାର କରନ୍ତୁ। ତାପରେ ଆପଣଙ୍କ ସେବା ଜାରି ରହିବ।',
    unlocked: 'ଆପଣଙ୍କ ପାଇଁ {s} ଆମ ତାଲିକାରେ ଅଛନ୍ତି, ଦେଖି କଲ୍ କରନ୍ତୁ। ସେହି ଅଞ୍ଚଳର ସମସ୍ତଙ୍କୁ ସ୍ୱୟଂଚାଳିତ ଭାବେ ବେଲ୍ ବିଜ୍ଞପ୍ତି ଯାଇଛି, ସେମାନେ ଆପଣଙ୍କୁ ଫୋନ୍ କରିବେ। ଫୋନ୍ ନ ଆସିଲେ ପୁଣି ଆମକୁ ଯୋଗାଯୋଗ କରନ୍ତୁ।',
    askedTown: '{s} ଏବେ ଆମ ତାଲିକାରେ ନାହାନ୍ତି। ତେଣୁ ସେହି ଅଞ୍ଚଳର 100 ଜଣ ଗାୟତ୍ରୀ ସଦସ୍ୟଙ୍କୁ ବିଜ୍ଞପ୍ତି ପଠାଯାଇଛି। ନମ୍ବର ମିଳିବା ମାତ୍ରେ ଆପଣଙ୍କ ପାଖରେ ପହଞ୍ଚିବ।',
    decentOnly: 'କ୍ଷମା କରିବେ, ଆସନ୍ତୁ ଆମେ କେବଳ ଶିଷ୍ଟ ଓ ସୁରକ୍ଷିତ କଥା ହିଁ କହିବା।',
    photoHint: 'ପ୍ରିୟଜନ କିମ୍ବା ବ୍ୟକ୍ତିଗତ କାହା ସହ କଥା ହେବାକୁ ଚାହିଁଲେ, ଅନ୍ୟ ଏକ ଫଟୋ ଅପଲୋଡ୍ କରି ମନ ଇଚ୍ଛା କଥା ହୁଅନ୍ତୁ। ଆପଣ ଯାହା କହିବେ, ଉତ୍ତର ସହ ସାହାଯ୍ୟ ବି କରିବି।',
    vehicleOwners: 'ଗାଡ଼ି ମାଲିକ',
  },
  pa: {
    shareGate: 'ਕਿਰਪਾ ਕਰਕੇ ਸਾਡੀਆਂ ਸੇਵਾਵਾਂ ਹੋਰ 10 ਵਟਸਐਪ ਗਰੁੱਪਾਂ ਵਿੱਚ ਸ਼ੇਅਰ ਕਰੋ। ਉਸ ਤੋਂ ਬਾਅਦ ਤੁਹਾਡੀਆਂ ਸੇਵਾਵਾਂ ਜਾਰੀ ਰਹਿਣਗੀਆਂ।',
    unlocked: 'ਤੁਹਾਡੇ ਲਈ {s} ਸਾਡੀ ਸੂਚੀ ਵਿੱਚ ਹਨ, ਵੇਖ ਕੇ ਕਾਲ ਕਰੋ। ਉਸ ਇਲਾਕੇ ਦੇ ਸਾਰਿਆਂ ਨੂੰ ਆਪਣੇ ਆਪ ਘੰਟੀ ਨੋਟੀਫਿਕੇਸ਼ਨ ਚਲਾ ਗਿਆ ਹੈ, ਉਹ ਤੁਹਾਨੂੰ ਫ਼ੋਨ ਕਰਨਗੇ। ਜੇ ਫ਼ੋਨ ਨਾ ਆਵੇ ਤਾਂ ਸਾਡੇ ਨਾਲ ਦੁਬਾਰਾ ਸੰਪਰਕ ਕਰੋ।',
    askedTown: '{s} ਹਾਲੇ ਸਾਡੀ ਸੂਚੀ ਵਿੱਚ ਨਹੀਂ ਹਨ। ਇਸ ਲਈ ਉਸ ਇਲਾਕੇ ਦੇ 100 ਗਾਇਤਰੀ ਮੈਂਬਰਾਂ ਨੂੰ ਨੋਟੀਫਿਕੇਸ਼ਨ ਭੇਜਿਆ ਹੈ। ਨੰਬਰ ਮਿਲਦੇ ਹੀ ਤੁਹਾਨੂੰ ਆਪਣੇ ਆਪ ਮਿਲ ਜਾਵੇਗਾ।',
    decentOnly: 'ਮਾਫ਼ ਕਰਨਾ, ਆਓ ਅਸੀਂ ਸਿਰਫ਼ ਸ਼ਿਸ਼ਟ ਅਤੇ ਸੁਰੱਖਿਅਤ ਗੱਲਾਂ ਹੀ ਕਰੀਏ।',
    photoHint: 'ਜੇ ਤੁਸੀਂ ਕਿਸੇ ਪਿਆਰੇ ਜਾਂ ਨਿੱਜੀ ਵਿਅਕਤੀ ਨਾਲ ਗੱਲ ਕਰਨੀ ਚਾਹੁੰਦੇ ਹੋ, ਤਾਂ ਵੱਖਰੀ ਫ਼ੋਟੋ ਅਪਲੋਡ ਕਰੋ ਅਤੇ ਜੋ ਚਾਹੋ ਗੱਲ ਕਰੋ। ਤੁਸੀਂ ਜੋ ਵੀ ਕਹੋਗੇ, ਜਵਾਬ ਦੇ ਨਾਲ ਮਦਦ ਵੀ ਕਰਾਂਗੀ।',
    vehicleOwners: 'ਵਾਹਨ ਮਾਲਕ',
  },
  gu: {
    shareGate: 'કૃપા કરીને અમારી સેવાઓ બીજા 10 વોટ્સએપ ગ્રુપમાં શેર કરો. ત્યાર બાદ તમારી સેવાઓ ચાલુ રહેશે.',
    unlocked: 'તમારા માટે {s} અમારી યાદીમાં છે, જોઈને કૉલ કરો. તે વિસ્તારના બધાને આપમેળે બેલ નોટિફિકેશન ગયું છે, તેઓ તમને ફોન કરશે. ફોન ન આવે તો ફરી અમારો સંપર્ક કરો.',
    askedTown: '{s} હાલ અમારી યાદીમાં નથી. તેથી તે વિસ્તારના 100 ગાયત્રી સભ્યોને નોટિફિકેશન મોકલ્યું છે. નંબર મળતાં જ તમને આપમેળે મળી જશે.',
    decentOnly: 'માફ કરશો, ચાલો આપણે ફક્ત શિષ્ટ અને સુરક્ષિત વાતો જ કરીએ.',
    photoHint: 'પ્રિયજન કે અંગત વ્યક્તિ સાથે વાત કરવી હોય, તો અલગ ફોટો અપલોડ કરો અને મનગમતી વાત કરો. તમે જે પણ કહેશો, જવાબ સાથે મદદ પણ કરીશ.',
    vehicleOwners: 'વાહન માલિકો',
  },
  ur: {
    shareGate: 'براہ کرم ہماری سروسز مزید 10 واٹس ایپ گروپس میں شیئر کریں۔ اس کے بعد آپ کی سروسز جاری رہیں گی۔',
    unlocked: 'آپ کے لیے {s} ہماری فہرست میں ہیں، دیکھ کر کال کریں۔ اس علاقے کے سب لوگوں کو خود بخود بیل نوٹیفکیشن بھیج دیا گیا ہے، وہ آپ کو فون کریں گے۔ اگر فون نہ آئے تو دوبارہ ہم سے رابطہ کریں۔',
    askedTown: '{s} ابھی ہماری فہرست میں نہیں ہیں۔ اس لیے اس علاقے کے 100 گایتری ممبران کو نوٹیفکیشن بھیجا ہے۔ نمبر ملتے ہی آپ کو خود بخود مل جائے گا۔',
    decentOnly: 'معاف کیجیے، آئیے ہم صرف شائستہ اور محفوظ باتیں ہی کریں۔',
    photoHint: 'اگر آپ کسی پیارے یا ذاتی شخص سے بات کرنا چاہتے ہیں تو دوسری تصویر اپلوڈ کریں اور جو چاہیں بات کریں۔ آپ جو بھی کہیں گے، جواب کے ساتھ مدد بھی کروں گی۔',
    vehicleOwners: 'گاڑی مالکان',
  },
};

/** Official photos only give Gayatri One information (Telugu wording is the established rule). */
export const PHOTO_RULE: Record<FamilyLang, string> = {
  te: 'దయచేసి ఫోటో మార్చుకోండి, ఈ రెండు ఫోటోలు కేవలం గాయత్రి వన్ సమాచారం ఇవ్వడం కొరకు మాత్రమే',
  hi: 'कृपया फ़ोटो बदल लीजिए, ये दोनों फ़ोटो सिर्फ़ गायत्री वन की जानकारी देने के लिए हैं।',
  en: 'Please change the photo, these two photos are only for giving Gayatri One information.',
  ta: 'தயவுசெய்து புகைப்படத்தை மாற்றுங்கள், இந்த இரண்டு புகைப்படங்களும் காயத்ரி ஒன் தகவல் தருவதற்கு மட்டுமே.',
  kn: 'ದಯವಿಟ್ಟು ಫೋಟೋ ಬದಲಾಯಿಸಿ, ಈ ಎರಡು ಫೋಟೋಗಳು ಗಾಯತ್ರಿ ಒನ್ ಮಾಹಿತಿ ನೀಡಲು ಮಾತ್ರ.',
  ml: 'ദയവായി ഫോട്ടോ മാറ്റൂ, ഈ രണ്ട് ഫോട്ടോകളും ഗായത്രി വൺ വിവരങ്ങൾ നൽകാൻ മാത്രമാണ്.',
  mr: 'कृपया फोटो बदला, हे दोन फोटो फक्त गायत्री वनची माहिती देण्यासाठी आहेत.',
  bn: 'অনুগ্রহ করে ছবি বদলে নিন, এই দুটি ছবি শুধু গায়ত্রী ওয়ানের তথ্য দেওয়ার জন্য।',
  or: 'ଦୟାକରି ଫଟୋ ବଦଳାନ୍ତୁ, ଏହି ଦୁଇଟି ଫଟୋ କେବଳ ଗାୟତ୍ରୀ ୱାନ୍ ସୂଚନା ଦେବା ପାଇଁ।',
  pa: 'ਕਿਰਪਾ ਕਰਕੇ ਫ਼ੋਟੋ ਬਦਲੋ, ਇਹ ਦੋਵੇਂ ਫ਼ੋਟੋਆਂ ਸਿਰਫ਼ ਗਾਇਤਰੀ ਵਨ ਦੀ ਜਾਣਕਾਰੀ ਦੇਣ ਲਈ ਹਨ।',
  gu: 'કૃપા કરીને ફોટો બદલો, આ બંને ફોટા ફક્ત ગાયત્રી વનની માહિતી આપવા માટે છે.',
  ur: 'براہ کرم تصویر بدل لیں، یہ دونوں تصویریں صرف گایتری ون کی معلومات دینے کے لیے ہیں۔',
};

export const line = (lang: FamilyLang, key: keyof Omit<Lines, 'vehicleOwners'>, service = '') =>
  LINES[lang][key].replaceAll('{s}', service || LINES[lang].vehicleOwners);

/** Text shared on WhatsApp by the gate button. */
export function shareMessage(lang: FamilyLang, url: string) {
  const intro: Record<FamilyLang, string> = {
    te: 'గాయత్రి వన్: మీ ఊరిలో ప్లంబర్, ఎలక్ట్రిషియన్, రిటర్న్ వాహనాలు, ఉద్యోగాల నంబర్లు ఉచితంగా. AI అక్క / అన్నయ్యతో మీ భాషలో మాట్లాడండి.',
    hi: 'गायत्री वन: आपके शहर में प्लंबर, इलेक्ट्रीशियन, रिटर्न गाड़ियाँ और नौकरियों के नंबर मुफ़्त। अपनी भाषा में AI से बात करें।',
    en: 'Gayatri One: free numbers for plumbers, electricians, return vehicles and jobs in your town. Talk to the AI in your own language.',
    ta: 'காயத்ரி ஒன்: உங்கள் ஊரில் பிளம்பர், எலக்ட்ரீஷியன், ரிட்டர்ன் வாகனங்கள், வேலை எண்கள் இலவசம்.',
    kn: 'ಗಾಯತ್ರಿ ಒನ್: ನಿಮ್ಮ ಊರಿನ ಪ್ಲಂಬರ್, ಎಲೆಕ್ಟ್ರಿಷಿಯನ್, ರಿಟರ್ನ್ ವಾಹನಗಳು, ಉದ್ಯೋಗಗಳ ನಂಬರ್‌ಗಳು ಉಚಿತ.',
    ml: 'ഗായത്രി വൺ: നിങ്ങളുടെ നാട്ടിലെ പ്ലംബർ, ഇലക്ട്രീഷ്യൻ, റിട്ടേൺ വാഹനങ്ങൾ, ജോലി നമ്പറുകൾ സൗജന്യം.',
    mr: 'गायत्री वन: तुमच्या गावातील प्लंबर, इलेक्ट्रिशियन, रिटर्न वाहने आणि नोकऱ्यांचे नंबर मोफत.',
    bn: 'গায়ত্রী ওয়ান: আপনার এলাকার প্লাম্বার, ইলেকট্রিশিয়ান, রিটার্ন গাড়ি ও চাকরির নম্বর বিনামূল্যে।',
    or: 'ଗାୟତ୍ରୀ ୱାନ୍: ଆପଣଙ୍କ ଅଞ୍ଚଳର ପ୍ଲମ୍ବର, ଇଲେକ୍ଟ୍ରିସିଆନ୍, ରିଟର୍ନ ଗାଡ଼ି ଓ ଚାକିରି ନମ୍ବର ମାଗଣା।',
    pa: 'ਗਾਇਤਰੀ ਵਨ: ਤੁਹਾਡੇ ਸ਼ਹਿਰ ਦੇ ਪਲੰਬਰ, ਇਲੈਕਟ੍ਰੀਸ਼ੀਅਨ, ਰਿਟਰਨ ਗੱਡੀਆਂ ਅਤੇ ਨੌਕਰੀਆਂ ਦੇ ਨੰਬਰ ਮੁਫ਼ਤ।',
    gu: 'ગાયત્રી વન: તમારા શહેરના પ્લમ્બર, ઇલેક્ટ્રિશિયન, રિટર્ન વાહનો અને નોકરીઓના નંબર મફત.',
    ur: 'گایتری ون: آپ کے شہر میں پلمبر، الیکٹریشن، واپسی گاڑیاں اور نوکریوں کے نمبر مفت۔',
  };
  return `${intro[lang]}\n${url}`;
}
