export type VoiceLangCode =
  | 'auto'
  | 'en'
  | 'te'
  | 'hi'
  | 'ta'
  | 'kn'
  | 'ml'
  | 'ur'
  | 'bn'
  | 'mr';

export interface VoiceLanguageMeta {
  code: VoiceLangCode;
  label: string;
  nativeName: string;
  bcp47: string;
  rtl?: boolean;
  welcome: string;
  tapToSpeak: string;
  listening: string;
  thinking: string;
  speaking: string;
  repeatLabel: string;
  stopLabel: string;
  slowLabel: string;
  cancelLabel: string;
  helpLabel: string;
  fullScreenLabel: string;
  exitFullScreenLabel: string;
  trySaying: string;
  examples: string[];
  errors: {
    micDenied: string;
    noSpeech: string;
    network: string;
    generic: string;
    ttsFallback: string;
  };
  helperHint: string;
}

export const VOICE_LANGUAGES: VoiceLanguageMeta[] = [
  {
    code: 'auto',
    label: 'Auto-Detect',
    nativeName: 'Auto Detect',
    bcp47: 'en-IN',
    welcome:
      'Hello! Tap the big microphone button and speak in your own language — Telugu, Hindi, English, Tamil, Kannada, Malayalam, Urdu, Bengali, or Marathi.',
    tapToSpeak: 'Tap to Speak',
    listening: 'Listening… Tap to finish',
    thinking: 'Understanding your request…',
    speaking: 'Speaking…',
    repeatLabel: 'Repeat',
    stopLabel: 'Stop',
    slowLabel: 'Slow',
    cancelLabel: 'Cancel',
    helpLabel: 'Staff Help',
    fullScreenLabel: 'Full Screen',
    exitFullScreenLabel: 'Exit Full Screen',
    trySaying: 'You can say:',
    examples: [
      'I want to book a doctor appointment',
      'నాకు డాక్టర్ అపాయింట్మెంట్ కావాలి',
      'मुझे डॉक्टर का अपॉइंटमेंट चाहिए',
      'Show my pending bill',
    ],
    errors: {
      micDenied:
        'Microphone access is blocked. Please allow microphone permission in your browser, or type your request below.',
      noSpeech: 'I did not hear anything clearly. Please tap the microphone and try again.',
      network: 'Unable to connect right now. Please check your connection and try again.',
      generic: 'Sorry, something went wrong. Please try again or ask hospital staff for help.',
      ttsFallback: 'Using your device voice for playback.',
    },
    helperHint: 'One simple question at a time. No typing needed.',
  },
  {
    code: 'te',
    label: 'Telugu',
    nativeName: 'తెలుగు',
    bcp47: 'te-IN',
    welcome:
      'నమస్కారం! నేను మీ మెడిఅడ్మిన్ వాయిస్ సహాయకుడిని. మైక్రోఫోన్ బటన్ నొక్కి తెలుగులో మాట్లాడండి. నేను అపాయింట్‌మెంట్ బుక్ చేయడానికి, నమోదు చేయడానికి లేదా బిల్లు వివరాలు చెప్పడానికి సహాయం చేస్తాను.',
    tapToSpeak: 'మాట్లాడటానికి నొక్కండి',
    listening: 'వింటున్నాను… ఆపడానికి మళ్ళీ నొక్కండి',
    thinking: 'మీ మాటను అర్థం చేసుకుంటున్నాను…',
    speaking: 'మాట్లాడుతున్నాను…',
    repeatLabel: 'మళ్ళీ చెప్పండి',
    stopLabel: 'ఆపండి',
    slowLabel: 'నెమ్మదిగా',
    cancelLabel: 'రద్దు చేయండి',
    helpLabel: 'సిబ్బంది సహాయం',
    fullScreenLabel: 'పెద్ద స్క్రీన్',
    exitFullScreenLabel: 'చిన్న స్క్రీన్',
    trySaying: 'మీరు ఇలా చెప్పవచ్చు:',
    examples: [
      'నాకు డాక్టర్ అపాయింట్మెంట్ కావాలి',
      'కొత్త పేషెంట్ నమోదు చేయాలి',
      'నా బిల్లు ఎంత ఉంది?',
      'సహాయం కావాలి',
    ],
    errors: {
      micDenied:
        'మైక్రోఫోన్ అనుమతి ఇవ్వబడలేదు. దయచేసి బ్రౌజర్‌లో మైక్రోఫోన్ అనుమతి ఇవ్వండి లేదా కింద టైప్ చేయండి.',
      noSpeech: 'మీ మాట స్పష్టంగా వినిపించలేదు. దయచేసి మైక్ నొక్కి మళ్ళీ చెప్పండి.',
      network: 'ఇప్పుడు కనెక్ట్ కాలేకపోయాను. దయచేసి మళ్ళీ ప్రయత్నించండి.',
      generic: 'క్షమించండి, సమస్య వచ్చింది. మళ్ళీ ప్రయత్నించండి లేదా సిబ్బందిని అడగండి.',
      ttsFallback: 'మీ ఫోన్ లేదా కంప్యూటర్ వాయిస్ ద్వారా చదువుతున్నాను.',
    },
    helperHint: 'ఒకసారి ఒకే చిన్న ప్రశ్న అడుగుతాను. టైప్ చేయాల్సిన అవసరం లేదు.',
  },
  {
    code: 'hi',
    label: 'Hindi',
    nativeName: 'हिन्दी',
    bcp47: 'hi-IN',
    welcome:
      'नमस्ते! मैं आपका मेडीएडमिन वॉयस सहायक हूँ। माइक बटन दबाएं और अपनी भाषा में बोलें। मैं अपॉइंटमेंट बुक करने, रजिस्ट्रेशन या बिल की जानकारी में मदद करूँगा।',
    tapToSpeak: 'बोलने के लिए दबाएं',
    listening: 'सुन रहा हूँ… खत्म करने के लिए फिर दबाएं',
    thinking: 'आपकी बात समझ रहा हूँ…',
    speaking: 'बोल रहा हूँ…',
    repeatLabel: 'दोहराएं',
    stopLabel: 'रोकें',
    slowLabel: 'धीरे बोलें',
    cancelLabel: 'रद्द करें',
    helpLabel: 'स्टाफ मदद',
    fullScreenLabel: 'बड़ी स्क्रीन',
    exitFullScreenLabel: 'बाहर निकलें',
    trySaying: 'आप ऐसे बोल सकते हैं:',
    examples: [
      'मुझे डॉक्टर का अपॉइंटमेंट चाहिए',
      'नए मरीज़ का रजिस्ट्रेशन करना है',
      'मेरा बकाया बिल बताइए',
      'मदद चाहिए',
    ],
    errors: {
      micDenied: 'माइक्रोफ़ोन की अनुमति नहीं मिली। कृपया ब्राउज़र में अनुमति दें या नीचे लिखें।',
      noSpeech: 'आवाज़ साफ़ सुनाई नहीं दी। कृपया फिर से बोलें।',
      network: 'अभी कनेक्ट नहीं हो पाया। कृपया दोबारा कोशिश करें।',
      generic: 'माफ़ कीजिए, कोई समस्या आई। कृपया फिर कोशिश करें या स्टाफ से बात करें।',
      ttsFallback: 'आपके डिवाइस की आवाज़ में बोल रहा हूँ।',
    },
    helperHint: 'एक समय में एक सरल सवाल। टाइप करने की ज़रूरत नहीं।',
  },
  {
    code: 'en',
    label: 'English',
    nativeName: 'English',
    bcp47: 'en-IN',
    welcome:
      'Hello! I am your MediAdmin Voice Assistant. Tap the big microphone button and tell me how I can help you book an appointment, register a patient, check bills, or find a doctor.',
    tapToSpeak: 'Tap to Speak',
    listening: 'Listening… Tap to finish',
    thinking: 'Understanding your request…',
    speaking: 'Speaking…',
    repeatLabel: 'Repeat',
    stopLabel: 'Stop',
    slowLabel: 'Slow',
    cancelLabel: 'Cancel',
    helpLabel: 'Staff Help',
    fullScreenLabel: 'Full Screen',
    exitFullScreenLabel: 'Exit Full Screen',
    trySaying: 'You can say:',
    examples: [
      'Book an appointment',
      'Register me as a new patient',
      'Tell me about my pending bill',
      'Open appointments',
    ],
    errors: {
      micDenied:
        'Microphone permission was denied. Please enable it in your browser settings or type below.',
      noSpeech: 'No clear speech was detected. Please tap the microphone and speak again.',
      network: 'Network interruption. Please try again in a moment.',
      generic: 'Something went wrong. Please retry or tap Staff Help.',
      ttsFallback: 'Using your device voice for playback.',
    },
    helperHint: 'Simple step-by-step voice help. No typing required.',
  },
  {
    code: 'ta',
    label: 'Tamil',
    nativeName: 'தமிழ்',
    bcp47: 'ta-IN',
    welcome:
      'வணக்கம்! நான் உங்கள் மெடிஅட்மின் குரல் உதவியாளர். மைக்ரோஃபோன் பொத்தானை அழுத்தி தமிழில் பேசுங்கள். அப்பாயிண்ட்மெண்ட் பதிவு அல்லது பில் விவரங்களுக்கு உதவுகிறேன்.',
    tapToSpeak: 'பேச அழுத்தவும்',
    listening: 'கேட்கிறேன்… முடிக்க மீண்டும் அழுத்தவும்',
    thinking: 'உங்கள் கோரிக்கையைப் புரிந்துகொள்கிறேன்…',
    speaking: 'பேசுகிறேன்…',
    repeatLabel: 'மீண்டும் சொல்',
    stopLabel: 'நிறுத்து',
    slowLabel: 'மெதுவாக',
    cancelLabel: 'ரத்து செய்',
    helpLabel: 'ஊழியர் உதவி',
    fullScreenLabel: 'முழு திரை',
    exitFullScreenLabel: 'வெளியேறு',
    trySaying: 'இப்படி சொல்லலாம்:',
    examples: [
      'டாக்டர் அப்பாயிண்ட்மெண்ட் வேண்டும்',
      'புதிய நோயாளி பதிவு செய்ய வேண்டும்',
      'எனது பில் எவ்வளவு?',
      'உதவி வேண்டும்',
    ],
    errors: {
      micDenied: 'மைக்ரோஃபோன் அனுமதி மறுக்கப்பட்டது. அனுமதி வழங்கவும் அல்லது கீழே தட்டச்சு செய்யவும்.',
      noSpeech: 'குரல் தெளிவாகக் கேட்கவில்லை. மீண்டும் பேசவும்.',
      network: 'இணைப்பில் சிக்கல் உள்ளது. மீண்டும் முயற்சிக்கவும்.',
      generic: 'மன்னிக்கவும், பிழை ஏற்பட்டது. மீண்டும் முயற்சிக்கவும்.',
      ttsFallback: 'உங்கள் சாதனக் குரல் பயன்படுத்தப்படுகிறது.',
    },
    helperHint: 'ஒவ்வொரு முறையும் ஒரு எளிய கேள்வி மட்டுமே.',
  },
  {
    code: 'kn',
    label: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    bcp47: 'kn-IN',
    welcome:
      'ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ ಮೆಡಿಅಡ್ಮಿನ್ ಧ್ವನಿ ಸಹಾಯಕ. ಮೈಕ್ರೊಫೋನ್ ಬಟನ್ ಒತ್ತಿ ಕನ್ನಡದಲ್ಲಿ ಮಾತನಾಡಿ. ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್, ನೋಂದಣಿ ಅಥವಾ ಬಿಲ್ ಮಾಹಿತಿಗೆ ಸಹಾಯ ಮಾಡುತ್ತೇನೆ.',
    tapToSpeak: 'ಮಾತನಾಡಲು ಒತ್ತಿ',
    listening: 'ಕೇಳುತ್ತಿದ್ದೇನೆ… ಮುಗಿಸಲು ಮತ್ತೆ ಒತ್ತಿ',
    thinking: 'ನಿಮ್ಮ ಮಾತನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ…',
    speaking: 'ಮಾತನಾಡುತ್ತಿದ್ದೇನೆ…',
    repeatLabel: 'ಮತ್ತೆ ಹೇಳಿ',
    stopLabel: 'ನಿಲ್ಲಿಸಿ',
    slowLabel: 'ನಿಧಾನವಾಗಿ',
    cancelLabel: 'ರದ್ದುಮಾಡಿ',
    helpLabel: 'ಸಿಬ್ಬಂದಿ ಸಹಾಯ',
    fullScreenLabel: 'ಪೂರ್ಣ ಪರದೆ',
    exitFullScreenLabel: 'ಹೊರಬನ್ನಿ',
    trySaying: 'ಹೀಗೆ ಹೇಳಬಹುದು:',
    examples: [
      'ನನಗೆ ಡಾಕ್ಟರ್ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಬೇಕು',
      'ಹೊಸ ರೋಗಿ ನೋಂದಣಿ ಮಾಡಬೇಕು',
      'ನನ್ನ ಬಾಕಿ ಬಿಲ್ ಎಷ್ಟು?',
      'ಸಹಾಯ ಬೇಕು',
    ],
    errors: {
      micDenied: 'ಮೈಕ್ರೊಫೋನ್ ಅನುಮತಿ ಸಿಕ್ಕಿಲ್ಲ. ದಯವಿಟ್ಟು ಅನುಮತಿ ನೀಡಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.',
      noSpeech: 'ಧ್ವನಿ ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಮಾತನಾಡಿ.',
      network: 'ಸಂಪರ್ಕ ಸಮಸ್ಯೆ ಇದೆ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
      generic: 'ಕ್ಷಮಿಸಿ, ತೊಂದರೆ ಉಂಟಾಗಿದೆ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
      ttsFallback: 'ನಿಮ್ಮ ಸಾಧನದ ಧ್ವನಿಯನ್ನು ಬಳಸಲಾಗುತ್ತಿದೆ.',
    },
    helperHint: 'ಒಂದು ಸಮಯದಲ್ಲಿ ಒಂದು ಸರಳ ಪ್ರಶ್ನೆ ಮಾತ್ರ.',
  },
  {
    code: 'ml',
    label: 'Malayalam',
    nativeName: 'മലയാളം',
    bcp47: 'ml-IN',
    welcome:
      'നമസ്കാരം! ഞാൻ നിങ്ങളുടെ മെഡിഅഡ്മിൻ വോയ്‌സ് സഹായിയാണ്. മൈക്ക് ബട്ടൺ അമർത്തി മലയാളത്തിൽ സംസാരിക്കൂ. അപ്പോയിന്റ്‌മെന്റ്, രജിസ്‌ട്രേഷൻ, ബിൽ വിവരങ്ങൾക്ക് ഞാൻ സഹായിക്കാം.',
    tapToSpeak: 'സംസാരിക്കാൻ അമർത്തുക',
    listening: 'കേൾക്കുന്നു… നിർത്താൻ വീണ്ടും അമർത്തുക',
    thinking: 'മനസ്സിലാക്കുന്നു…',
    speaking: 'സംസാരിക്കുന്നു…',
    repeatLabel: 'വീണ്ടും പറയുക',
    stopLabel: 'നിർത്തുക',
    slowLabel: 'പതുക്കെ',
    cancelLabel: 'റദ്ദാക്കുക',
    helpLabel: 'ജീവനക്കാരുടെ സഹായം',
    fullScreenLabel: 'വലിയ സ്ക്രീൻ',
    exitFullScreenLabel: 'പുറത്തുകടക്കുക',
    trySaying: 'ഇങ്ങനെ പറയാം:',
    examples: [
      'എനിക്ക് ഡോക്ടർ അപ്പോയിന്റ്മെന്റ് വേണം',
      'പുതിയ രോഗിയെ രജിസ്റ്റർ ചെയ്യണം',
      'എന്റെ ബിൽ തുക എത്രയാണ്?',
      'സഹായം വേണം',
    ],
    errors: {
      micDenied: 'മൈക്രോഫോൺ അനുമതി നൽകിയിട്ടില്ല. ദയവായി അനുമതി നൽകുക അല്ലെങ്കിൽ താഴെ ടൈപ്പ് ചെയ്യുക.',
      noSpeech: 'ശബ്ദം വ്യക്തമായി കേട്ടില്ല. വീണ്ടും ശ്രമിക്കുക.',
      network: 'കണക്ഷൻ തടസ്സപ്പെട്ടു. വീണ്ടും ശ്രമിക്കുക.',
      generic: 'ക്ഷമിക്കണം, ഒരു പ്രശ്നം ഉണ്ടായി. വീണ്ടും ശ്രമിക്കുക.',
      ttsFallback: 'നിങ്ങളുടെ ഉപകരണത്തിന്റെ ശബ്ദം ഉപയോഗിക്കുന്നു.',
    },
    helperHint: 'ഒരു സമയം ഒരു ലളിതമായ ചോദ്യം മാത്രം.',
  },
  {
    code: 'ur',
    label: 'Urdu',
    nativeName: 'اردو',
    bcp47: 'ur-PK',
    rtl: true,
    welcome:
      'السلام علیکم! میں آپ کا میڈی ایڈمن وائس اسسٹنٹ ہوں۔ مائیک کا بٹن دبائیں اور اردو میں بات کریں۔ میں اپوائنٹمنٹ، رجسٹریشن اور بل کی معلومات میں مدد کروں گا۔',
    tapToSpeak: 'بولنے کے لیے دبائیں',
    listening: 'سن رہا ہوں… مکمل کرنے کے لیے دوبارہ دبائیں',
    thinking: 'آپ کی بات سمجھ رہا ہوں…',
    speaking: 'بول رہا ہوں…',
    repeatLabel: 'دوبارہ سنیں',
    stopLabel: 'رکیں',
    slowLabel: 'آہستہ بولیں',
    cancelLabel: 'منسوخ کریں',
    helpLabel: 'عملے کی مدد',
    fullScreenLabel: 'بڑی اسکرین',
    exitFullScreenLabel: 'واپس جائیں',
    trySaying: 'آپ یہ کہہ سکتے ہیں:',
    examples: [
      'مجھے ڈاکٹر کی اپوائنٹمنٹ چاہیے',
      'نئے مریض کی رجسٹریشن کریں',
      'میرا باقی بل بتائیں',
      'مدد چاہیے',
    ],
    errors: {
      micDenied: 'مائیکروفون کی اجازت نہیں ملی۔ براہ کرم اجازت دیں یا نیچے لکھیں۔',
      noSpeech: 'آواز صاف سنائی نہیں دی۔ براہ کرم دوبارہ بولیں۔',
      network: 'انٹرنیٹ کا مسئلہ ہے۔ براہ کرم دوبارہ کوشش کریں۔',
      generic: 'معذرت، کوئی خرابی پیش آئی۔ دوبارہ کوشش کریں۔',
      ttsFallback: 'آپ کے ڈیوائس کی آواز استعمال ہو رہی ہے۔',
    },
    helperHint: 'ایک وقت میں ایک آسان سوال۔ لکھنے کی ضرورت نہیں۔',
  },
  {
    code: 'bn',
    label: 'Bengali',
    nativeName: 'বাংলা',
    bcp47: 'bn-IN',
    welcome:
      'নমস্কার! আমি আপনার মেডিঅ্যাডমিন ভয়েস সহায়ক। মাইক্রোফোন বোতামে চাপ দিয়ে বাংলায় কথা বলুন। আমি অ্যাপয়েন্টমেন্ট, রেজিস্ট্রেশন বা বিল জানতে সাহায্য করব।',
    tapToSpeak: 'কথা বলতে চাপুন',
    listening: 'শুনছি… শেষ করতে আবার চাপুন',
    thinking: 'আপনার কথা বুঝছি…',
    speaking: 'বলছি…',
    repeatLabel: 'আবার বলুন',
    stopLabel: 'থামুন',
    slowLabel: 'ধীরে বলুন',
    cancelLabel: 'বাতিল করুন',
    helpLabel: 'কর্মীর সাহায্য',
    fullScreenLabel: 'বড় স্ক্রিন',
    exitFullScreenLabel: 'বেরিয়ে যান',
    trySaying: 'আপনি বলতে পারেন:',
    examples: [
      'ডাক্তারের অ্যাপয়েন্টমেন্ট নিতে চাই',
      'নতুন রোগী রেজিস্টার করতে চাই',
      'আমার বাকি বিল কত?',
      'সাহায্য চাই',
    ],
    errors: {
      micDenied: 'মাইক্রোফোনের অনুমতি দেওয়া হয়নি। অনুগ্রহ করে অনুমতি দিন অথবা নিচে লিখুন।',
      noSpeech: 'কথা স্পষ্ট শোনা যায়নি। আবার চেষ্টা করুন।',
      network: 'সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।',
      generic: 'দুঃখিত, একটি সমস্যা হয়েছে। আবার চেষ্টা করুন।',
      ttsFallback: 'আপনার ডিভাইসের ভয়েস ব্যবহার করা হচ্ছে।',
    },
    helperHint: 'একবারে একটি সহজ প্রশ্ন। টাইপ করার দরকার নেই।',
  },
  {
    code: 'mr',
    label: 'Marathi',
    nativeName: 'मराठी',
    bcp47: 'mr-IN',
    welcome:
      'नमस्कार! मी तुमचा मेडीअ‍ॅडमिन व्हॉइस सहाय्यक आहे. माइक बटण दाबा आणि मराठीत बोला. अपॉइंटमेंट बुक करणे, नोंदणी किंवा बिलाची माहिती देण्यासाठी मी मदत करेन.',
    tapToSpeak: 'बोलण्यासाठी दाबा',
    listening: 'ऐकत आहे… थांबण्यासाठी पुन्हा दाबा',
    thinking: 'तुमची विनंती समजून घेत आहे…',
    speaking: 'बोलत आहे…',
    repeatLabel: 'पुन्हा सांगा',
    stopLabel: 'थांबवा',
    slowLabel: 'हळू बोला',
    cancelLabel: 'रद्द करा',
    helpLabel: 'कर्मचारी मदत',
    fullScreenLabel: 'मोठी स्क्रीन',
    exitFullScreenLabel: 'बाहेर पडा',
    trySaying: 'तुम्ही असे म्हणू शकता:',
    examples: [
      'मला डॉक्टरची अपॉइंटमेंट हवी आहे',
      'नवीन रुग्णाची नोंदणी करायची आहे',
      'माझे थकीत बिल किती आहे?',
      'मदत हवी आहे',
    ],
    errors: {
      micDenied: 'मायक्रोफोनची परवानगी मिळाली नाही. कृपया परवानगी द्या किंवा खाली टाइप करा.',
      noSpeech: 'आवाज स्पष्ट ऐकू आला नाही. कृपया पुन्हा बोला.',
      network: 'संपर्क तुटला आहे. कृपया पुन्हा प्रयत्न करा.',
      generic: 'क्षमस्व, समस्या आली. कृपया पुन्हा प्रयत्न करा.',
      ttsFallback: 'तुमच्या डिव्हाइसचा आवाज वापरला जात आहे.',
    },
    helperHint: 'एका वेळी एक सोपा प्रश्न. टाइप करण्याची गरज नाही.',
  },
];

export function getVoiceLanguage(code: VoiceLangCode): VoiceLanguageMeta {
  return VOICE_LANGUAGES.find((l) => l.code === code) || VOICE_LANGUAGES[0];
}
