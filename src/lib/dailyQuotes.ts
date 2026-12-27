import type { Language } from '../types';

export interface DailyQuote {
  hi: string;
  en: string;
  authorHi: string;
  authorEn: string;
}

const DAILY_QUOTES: DailyQuote[] = [
  {
    hi: 'सफलता एक दिन में नहीं मिलती, लेकिन रोज़ की छोटी-छोटी मेहनत एक दिन बड़ा परिणाम जरूर देती है।',
    en: 'Success does not come in a single day, but small daily efforts always build extraordinary results.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
  {
    hi: 'उठो, जागो और तब तक मत रुको जब तक लक्ष्य की प्राप्ति न हो जाए।',
    en: 'Arise, awake, and stop not until the goal is reached.',
    authorHi: 'स्वामी विवेकानंद',
    authorEn: 'Swami Vivekananda',
  },
  {
    hi: 'सपने वो नहीं हैं जो आप नींद में देखते हैं, सपने वो हैं जो आपको सोने नहीं देते।',
    en: 'Dreams are not what you see in sleep; they are the things that do not let you sleep.',
    authorHi: 'डॉ. ए.पी.जे. अब्दुल कलाम',
    authorEn: 'Dr. A.P.J. Abdul Kalam',
  },
  {
    hi: 'आज की एक घंटे की सच्ची पढ़ाई, कल के बड़े पछतावे से कहीं बेहतर है।',
    en: 'One focused hour of study today is worth far more than a lifetime of regret tomorrow.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
  {
    hi: 'कठिन सवाल ही आपको तेज़ बनाते हैं — उनसे भागें नहीं, स्टेप-बाय-स्टेप हल करें।',
    en: 'Difficult problems are what sharpen your mind — face them step by step.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
  {
    hi: 'अनुशासन ही लक्ष्यों और उपलब्धियों के बीच का सबसे मजबूत पुल है।',
    en: 'Discipline is the strongest bridge between goals and accomplishment.',
    authorHi: 'जिम रोहन',
    authorEn: 'Jim Rohn',
  },
  {
    hi: 'अगर तुम सूरज की तरह चमकना चाहते हो, तो पहले सूरज की तरह तपना सीखो।',
    en: 'If you want to shine like a sun, first burn like a sun.',
    authorHi: 'डॉ. ए.पी.जे. अब्दुल कलाम',
    authorEn: 'Dr. A.P.J. Abdul Kalam',
  },
  {
    hi: 'अपनी स्ट्रीक मत टूटने दो — व्यस्त दिन में भी कम से कम एक टारगेट जरूर पूरा करो।',
    en: 'Protect your streak — even on a busy day, complete at least one target.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
  {
    hi: 'शिक्षा सबसे शक्तिशाली हथियार है, जिससे आप दुनिया को बदल सकते हैं।',
    en: 'Education is the most powerful weapon which you can use to change the world.',
    authorHi: 'नेल्सन मंडेला',
    authorEn: 'Nelson Mandela',
  },
  {
    hi: 'हर बड़ा विशेषज्ञ कभी एक शुरुआती छात्र था जिसने अभ्यास नहीं छोड़ा।',
    en: 'Every master was once a beginner who refused to quit practicing.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
  {
    hi: 'समय सीमित है, इसलिए आज के लक्ष्य को कल पर मत टालो।',
    en: 'Time is finite; never postpone today’s target to tomorrow.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
  {
    hi: 'लगातार किया गया छोटा अभ्यास, कभी-कभार की गई बड़ी मेहनत से हमेशा जीतता है।',
    en: 'Consistent daily practice always outperforms occasional bursts of intensity.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
  {
    hi: 'खुद पर विश्वास रखो — तुम जितना सोचते हो, उससे कहीं अधिक सीखने की क्षमता रखते हो।',
    en: 'Believe in yourself — you are capable of learning far more than you realize.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
  {
    hi: 'गलतियाँ इस बात का सबूत हैं कि आप कोशिश कर रहे हैं और सीख रहे हैं।',
    en: 'Mistakes are proof that you are trying and actively learning.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
  {
    hi: 'भविष्य उन्हीं का है जो आज अपने सपनों के लिए तैयारी करते हैं।',
    en: 'The future belongs to those who prepare for it today.',
    authorHi: 'मैल्कम एक्स',
    authorEn: 'Malcolm X',
  },
  {
    hi: 'ध्यान भटकाने वाली चीज़ों से दूर रहो और अगले 45 मिनट सिर्फ अपने लक्ष्य को दो।',
    en: 'Step away from distractions and give the next 45 minutes completely to your goal.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
  {
    hi: 'अभ्यास से आत्मविश्वास आता है, और आत्मविश्वास से परीक्षा में बेहतरीन प्रदर्शन।',
    en: 'Practice builds confidence, and confidence delivers clarity in every exam.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
  {
    hi: 'जहाँ चाह है, वहाँ राह है — बस पहला कदम ईमानदारी से बढ़ाओ।',
    en: 'Where there is a will, there is a way — take the first honest step today.',
    authorHi: 'भारतीय सुभाषित',
    authorEn: 'Classic Proverb',
  },
  {
    hi: 'किताबों और नोट्स के साथ बिताया हर मिनट आपके भविष्य में सबसे सुरक्षित निवेश है।',
    en: 'Every minute invested in your books and notes pays lifelong dividends.',
    authorHi: 'बेंजामिन फ्रैंकलिन',
    authorEn: 'Benjamin Franklin',
  },
  {
    hi: 'सिर्फ पढ़ने से नहीं, बल्कि सवाल हल करने और लिखकर दोहराने से विषय पक्का होता है।',
    en: 'True mastery comes not just from reading, but from solving problems and writing notes.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
  {
    hi: 'तुम्हारा आज का संघर्ष ही कल तुम्हारी सबसे बड़ी ताकत बनेगा।',
    en: 'The effort you put in today is developing the strength you will rely on tomorrow.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
  {
    hi: 'धीमे चलना भी ठीक है, बस रुकना नहीं है।',
    en: 'It does not matter how slowly you go as long as you do not stop.',
    authorHi: 'कन्फ्यूशियस',
    authorEn: 'Confucius',
  },
  {
    hi: 'अच्छा रूटीन आपके मन की उलझन खत्म कर देता है और पढ़ाई को आसान बनाता है।',
    en: 'A clear daily routine removes friction and makes deep study effortless.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
  {
    hi: 'प्रत्येक सुबह एक नया अवसर है — कल जो छूटा, आज उसे पूरा करो।',
    en: 'Every morning brings a fresh start — finish today what remained incomplete yesterday.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
  {
    hi: 'सवाल पूछने से कभी मत हिचकिचाओ; एक स्पष्ट डाउट दस नए कॉन्सेप्ट खोल देता है।',
    en: 'Never hesitate to ask a question; one cleared doubt unlocks ten new concepts.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
  {
    hi: 'लक्ष्य बड़ा हो तो रास्ता छोटा-छोटा करके तय किया जाता है — आज के टारगेट पर फोकस करो।',
    en: 'Big ambitions are achieved in daily milestones — focus fully on today’s targets.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
  {
    hi: 'मेहनत का कोई शॉर्टकट नहीं होता, लेकिन सही दिशा में की गई मेहनत समय जरूर बचाती है।',
    en: 'There is no shortcut to hard work, yet focused study saves countless hours.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
  {
    hi: 'आज खुद से वादा करो कि सोने से पहले अपनी टू-डू लिस्ट के सभी मुख्य लक्ष्य पूरे करोगे।',
    en: 'Promise yourself today that you will finish your core targets before you sleep.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
  {
    hi: 'ज्ञान वह धन है जिसे कोई चुरा नहीं सकता और बाँटने से यह और बढ़ता है।',
    en: 'Knowledge is the one treasure that cannot be stolen and grows when shared.',
    authorHi: 'संस्कृत सुभाषित',
    authorEn: 'Sanskrit Proverb',
  },
  {
    hi: 'जब मन न लगे, तब बस 10 मिनट के लिए किताब खोलो — शुरुआत होते ही लय बन जाती है।',
    en: 'When motivation is low, just study for 10 minutes — momentum follows action.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
  {
    hi: 'आपकी आदतें ही आपका भविष्य तय करती हैं — आज एक अच्छी स्टडी आदत मजबूत करो।',
    en: 'Your daily habits quietly build your future — strengthen one good study habit today.',
    authorHi: 'दैनिक अध्ययन प्रेरणा',
    authorEn: 'Daily Study Focus',
  },
];

/**
 * Returns a deterministic quote for the given local YYYY-MM-DD date key,
 * so the quote stays consistent throughout the day and automatically refreshes each new day.
 */
export function getDailyQuoteForDate(dateKey: string, lang: Language): { text: string; author: string } {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utcDayNumber = Math.floor(Date.UTC(y || 2026, (m || 1) - 1, d || 1) / 86400000);
  const index = Math.abs(utcDayNumber) % DAILY_QUOTES.length;
  const quote = DAILY_QUOTES[index];
  return {
    text: lang === 'hi' ? quote.hi : quote.en,
    author: lang === 'hi' ? quote.authorHi : quote.authorEn,
  };
}
