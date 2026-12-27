import type { StudyTarget, SubjectId, TargetPriority, TimeSlot } from '../types';

export type PlanMonthId = 'jan' | 'feb' | 'mar' | 'apr';
export type PlanSectionKey = 'maths' | 'english' | 'gk' | 'reasoning' | 'revision' | 'evening';

export interface PlanDayItem {
  day: number;
  dateKey: string; // YYYY-MM-DD (2027-01-01 to 2027-04-30)
  displayDate: string; // e.g. Jan 1
  monthId: PlanMonthId;
  isRest: boolean;
  maths?: string;
  english?: string;
  gk?: string;
  reasoning?: string;
  isCompletedMathsChapter?: boolean;
  isMockOrTestDay?: boolean;
  isComputerSlot?: boolean; // Two days per week (Tue & Fri) note for computer/typing in revision slot
}

export interface PlanMonthMeta {
  id: PlanMonthId;
  monthNumber: number;
  titleEn: string;
  titleHi: string;
  goalEn: string;
  goalHi: string;
  focusEn?: string;
  focusHi?: string;
  noteEn?: string;
  noteHi?: string;
  milestoneTitleEn: string;
  milestoneTitleHi: string;
  milestonesEn: string[];
  milestonesHi: string[];
}

export interface TimetableSlot {
  id: string;
  timeRange: string;
  scheduledTime: string;
  subjectLabel: string;
  subjectLabelHi: string;
  work: string;
  workHi: string;
  durationMinutes: number;
  isBreak: boolean;
  isOptionalPersonal?: boolean;
  subjectId?: SubjectId;
  timeSlot: TimeSlot;
  sectionKey?: PlanSectionKey;
}

export const PLAN_120_SUMMARY = {
  totalDays: 120,
  studyDays: 103,
  restDays: 17,
  maxDailyHours: 6,
  primaryTargetEn: 'SSC CGL Tier II, top-rank preparation',
  primaryTargetHi: 'SSC CGL Tier II, टॉप-रैंक तैयारी',
  secondaryTargetEn: 'Strong Tier I performance',
  secondaryTargetHi: 'मज़बूत Tier I प्रदर्शन',
  completedMathsChapters: [
    'Percentage',
    'Time and Work',
    'Simple Interest',
    'Compound Interest',
    'Data Interpretation',
  ],
  completedMathsNoteEn:
    'These chapters will receive regular revision and PYQ practice rather than complete lectures.',
  completedMathsNoteHi:
    'इन अध्यायों के पूरे लेक्चर की बजाय नियमित रिवीज़न और PYQ अभ्यास किया जाएगा।',
};

export const FIXED_DAILY_TIMETABLE: TimetableSlot[] = [
  {
    id: 'tt_maths',
    timeRange: '5:00–7:00 AM',
    scheduledTime: '05:00',
    subjectLabel: 'Maths',
    subjectLabelHi: 'गणित (Maths)',
    work: 'Lecture, notes and practice',
    workHi: 'लेक्चर, नोट्स और अभ्यास',
    durationMinutes: 120,
    isBreak: false,
    subjectId: 'math',
    timeSlot: 'morning',
    sectionKey: 'maths',
  },
  {
    id: 'tt_breakfast',
    timeRange: '7:00–7:30 AM',
    scheduledTime: '07:00',
    subjectLabel: 'Breakfast',
    subjectLabelHi: 'नाश्ता (Breakfast)',
    work: 'Break',
    workHi: 'ब्रेक',
    durationMinutes: 30,
    isBreak: true,
    timeSlot: 'morning',
  },
  {
    id: 'tt_english',
    timeRange: '7:30–8:45 AM',
    scheduledTime: '07:30',
    subjectLabel: 'English',
    subjectLabelHi: 'अंग्रेज़ी (English)',
    work: 'Grammar, vocabulary and PYQs',
    workHi: 'ग्रामर, वोकैबुलरी और PYQs',
    durationMinutes: 75,
    isBreak: false,
    subjectId: 'english',
    timeSlot: 'morning',
    sectionKey: 'english',
  },
  {
    id: 'tt_break1',
    timeRange: '8:45–9:00 AM',
    scheduledTime: '08:45',
    subjectLabel: 'Break',
    subjectLabelHi: 'ब्रेक',
    work: 'Rest',
    workHi: 'आराम',
    durationMinutes: 15,
    isBreak: true,
    timeSlot: 'morning',
  },
  {
    id: 'tt_gk',
    timeRange: '9:00–10:15 AM',
    scheduledTime: '09:00',
    subjectLabel: 'GK/GS',
    subjectLabelHi: 'सामान्य ज्ञान (GK/GS)',
    work: 'Concepts and MCQs',
    workHi: 'कॉन्सेप्ट्स और MCQs',
    durationMinutes: 75,
    isBreak: false,
    subjectId: 'gk',
    timeSlot: 'morning',
    sectionKey: 'gk',
  },
  {
    id: 'tt_break2',
    timeRange: '10:15–10:30 AM',
    scheduledTime: '10:15',
    subjectLabel: 'Break',
    subjectLabelHi: 'ब्रेक',
    work: 'Rest',
    workHi: 'आराम',
    durationMinutes: 15,
    isBreak: true,
    timeSlot: 'morning',
  },
  {
    id: 'tt_reasoning',
    timeRange: '10:30–11:15 AM',
    scheduledTime: '10:30',
    subjectLabel: 'Reasoning',
    subjectLabelHi: 'रीज़निंग (Reasoning)',
    work: 'Concepts and practice',
    workHi: 'कॉन्सेप्ट्स और अभ्यास',
    durationMinutes: 45,
    isBreak: false,
    subjectId: 'other',
    timeSlot: 'morning',
    sectionKey: 'reasoning',
  },
  {
    id: 'tt_revision',
    timeRange: '11:15 AM–12:00 PM',
    scheduledTime: '11:15',
    subjectLabel: 'Revision',
    subjectLabelHi: 'रिवीज़न',
    work: 'PYQs, error notebook or computer',
    workHi: 'PYQs, मिस्टेक नोटबुक या कंप्यूटर',
    durationMinutes: 45,
    isBreak: false,
    subjectId: 'other',
    timeSlot: 'morning',
    sectionKey: 'revision',
  },
  {
    id: 'tt_evening',
    timeRange: 'Evening',
    scheduledTime: '18:00',
    subjectLabel: 'Gym + classes',
    subjectLabelHi: 'जिम + क्लासेस',
    work: 'Personal schedule',
    workHi: 'व्यक्तिगत शेड्यूल',
    durationMinutes: 60,
    isBreak: false,
    isOptionalPersonal: true,
    subjectId: 'other',
    timeSlot: 'evening',
    sectionKey: 'evening',
  },
];

export const DAILY_QUESTION_TARGETS = [
  { subject: 'Maths', subjectHi: 'गणित', target: '25–35 questions', targetHi: '25–35 सवाल', subjectId: 'math' as SubjectId },
  { subject: 'English', subjectHi: 'अंग्रेज़ी', target: '20–25 questions', targetHi: '20–25 सवाल', subjectId: 'english' as SubjectId },
  { subject: 'GK/GS', subjectHi: 'GK/GS', target: '20 questions', targetHi: '20 सवाल', subjectId: 'gk' as SubjectId },
  { subject: 'Reasoning', subjectHi: 'रीज़निंग', target: '15–20 questions', targetHi: '15–20 सवाल', subjectId: 'other' as SubjectId },
];

export const PLAN_MONTHS: PlanMonthMeta[] = [
  {
    id: 'jan',
    monthNumber: 1,
    titleEn: 'Month 1: January 2027',
    titleHi: 'महीना 1: जनवरी 2027',
    goalEn: 'Build strong foundations',
    goalHi: 'मज़बूत नींव बनाना',
    focusEn: 'Arithmetic, English grammar, Indian history and reasoning fundamentals.',
    focusHi: 'अंकगणित, अंग्रेज़ी ग्रामर, भारतीय इतिहास और रीज़निंग की बुनियाद।',
    milestoneTitleEn: 'January Milestone',
    milestoneTitleHi: 'जनवरी लक्ष्य (Milestone)',
    milestonesEn: [
      'Complete the planned arithmetic foundation topics.',
      'Cover major Ancient, Medieval and Modern History areas.',
      'Complete core grammar rules.',
      'Start a dedicated mistake notebook.',
    ],
    milestonesHi: [
      'योजना के सभी अंकगणित (Arithmetic) बेसिक टॉपिक पूरे करें।',
      'प्राचीन, मध्यकालीन और आधुनिक इतिहास के मुख्य भाग पूरा करें।',
      'अंग्रेज़ी के मुख्य ग्रामर नियम पूरे करें।',
      'एक अलग मिस्टेक नोटबुक शुरू करें।',
    ],
  },
  {
    id: 'feb',
    monthNumber: 2,
    titleEn: 'Month 2: February 2027',
    titleHi: 'महीना 2: फ़रवरी 2027',
    goalEn: 'Advanced Maths + Polity + English practice',
    goalHi: 'एडवांस मैथ्स + राजव्यवस्था (Polity) + अंग्रेज़ी अभ्यास',
    milestoneTitleEn: 'February Milestone',
    milestoneTitleHi: 'फ़रवरी लक्ष्य (Milestone)',
    milestonesEn: [
      'Number System completed.',
      'Algebra completed at foundation level.',
      'Major Geometry topics covered.',
      'Indian Polity largely covered.',
      'English grammar and vocabulary practice progressing.',
    ],
    milestonesHi: [
      'Number System पूरा हुआ।',
      'Algebra फाउंडेशन स्तर पर पूरा हुआ।',
      'Geometry के मुख्य टॉपिक कवर हुए।',
      'भारतीय राजव्यवस्था (Polity) लगभग पूरी हुई।',
      'अंग्रेज़ी ग्रामर और वोकैबुलरी का अभ्यास नियमित आगे बढ़ा।',
    ],
  },
  {
    id: 'mar',
    monthNumber: 3,
    titleEn: 'Month 3: March 2027',
    titleHi: 'महीना 3: मार्च 2027',
    goalEn: 'Finish advanced topics and strengthen weak areas',
    goalHi: 'एडवांस टॉपिक पूरे करें और कमज़ोर क्षेत्र मज़बूत करें',
    milestoneTitleEn: 'March Milestone',
    milestoneTitleHi: 'मार्च लक्ष्य (Milestone)',
    milestonesEn: [
      'Major Maths syllabus coverage completed.',
      'Geography and Economics fundamentals completed.',
      'Regular sectional practice established.',
      'Identify your ten weakest chapters for April.',
    ],
    milestonesHi: [
      'गणित का मुख्य सिलेबस पूरा हुआ।',
      'भूगोल (Geography) और अर्थशास्त्र (Economics) की बुनियाद पूरी।',
      'नियमित सेक्शनल अभ्यास की आदत बनी।',
      'अप्रैल के लिए अपने 10 सबसे कमज़ोर अध्याय चुनें।',
    ],
  },
  {
    id: 'apr',
    monthNumber: 4,
    titleEn: 'Month 4: April 2027',
    titleHi: 'महीना 4: अप्रैल 2027',
    goalEn: 'Revision, science, mock tests and Tier II preparation',
    goalHi: 'रिवीज़न, विज्ञान, मॉक टेस्ट और Tier II तैयारी',
    noteEn:
      'April will be different from the first three months. We will progressively replace lecture time with timed tests and error analysis.',
    noteHi:
      'अप्रैल पहले तीन महीनों से अलग होगा। लेक्चर का समय धीरे-धीरे टाइम्ड टेस्ट और गलती विश्लेषण (Error Analysis) में बदलेंगे।',
    milestoneTitleEn: 'Official 2027 Exam Note',
    milestoneTitleHi: '2027 परीक्षा सूचना',
    milestonesEn: [
      'The 2027 official syllabus and examination instructions should take precedence if SSC changes its scheme.',
      'The current published CGL scheme includes a separate Computer Knowledge Module and Data Entry Speed Test in Tier II.',
    ],
    milestonesHi: [
      'यदि SSC परीक्षा पैटर्न बदलता है, तो 2027 का आधिकारिक सिलेबस और निर्देश ही मान्य होंगे।',
      'वर्तमान CGL योजना में Tier II के लिए अलग Computer Knowledge Module और Data Entry Speed Test शामिल है।',
    ],
  },
];

const RAW_DAYS: Array<
  [number, string, string, PlanMonthId, boolean, string?, string?, string?, string?]
> = [
  // MONTH 1: JANUARY 2027
  [1, '2027-01-01', 'Jan 1', 'jan', false, 'Ratio basics', 'Parts of speech', 'Indus Valley Civilisation', 'Analogy'],
  [2, '2027-01-02', 'Jan 2', 'jan', false, 'Ratio applications', 'Nouns', 'Vedic Age', 'Number analogy'],
  [3, '2027-01-03', 'Jan 3', 'jan', true],
  [4, '2027-01-04', 'Jan 4', 'jan', false, 'Proportion', 'Pronouns', 'Buddhism', 'Alphabet series'],
  [5, '2027-01-05', 'Jan 5', 'jan', false, 'Continued proportion', 'Adjectives', 'Jainism', 'Number series'],
  [6, '2027-01-06', 'Jan 6', 'jan', false, 'Average basics', 'Verbs', 'Mauryan Empire', 'Coding-decoding'],
  [7, '2027-01-07', 'Jan 7', 'jan', false, 'Weighted average', 'Tenses I', 'Gupta Empire', 'Letter coding'],
  [8, '2027-01-08', 'Jan 8', 'jan', false, 'Average applications', 'Tenses II', 'Ancient Indian literature', 'Classification'],
  [9, '2027-01-09', 'Jan 9', 'jan', false, 'Ratio + average PYQs', 'Tense practice', 'Ancient history revision', 'Mixed practice'],
  [10, '2027-01-10', 'Jan 10', 'jan', true],
  [11, '2027-01-11', 'Jan 11', 'jan', false, 'Profit and loss basics', 'Subject-verb agreement', 'Delhi Sultanate', 'Blood relations'],
  [12, '2027-01-12', 'Jan 12', 'jan', false, 'Profit percentage', 'Articles', 'Mughal Empire I', 'Direction sense'],
  [13, '2027-01-13', 'Jan 13', 'jan', false, 'Loss and discount', 'Determiners', 'Mughal Empire II', 'Ranking'],
  [14, '2027-01-14', 'Jan 14', 'jan', false, 'Successive discount', 'Prepositions I', 'Bhakti Movement', 'Order and sequence'],
  [15, '2027-01-15', 'Jan 15', 'jan', false, 'Marked price problems', 'Prepositions II', 'Sufi Movement', 'Syllogism'],
  [16, '2027-01-16', 'Jan 16', 'jan', false, 'Profit and loss PYQs', 'Grammar revision', 'Medieval history revision', 'Mixed quiz'],
  [17, '2027-01-17', 'Jan 17', 'jan', true],
  [18, '2027-01-18', 'Jan 18', 'jan', false, 'Mixture basics', 'Conjunctions', 'European arrival', 'Venn diagrams'],
  [19, '2027-01-19', 'Jan 19', 'jan', false, 'Alligation', 'Modals', 'British expansion', 'Mathematical operations'],
  [20, '2027-01-20', 'Jan 20', 'jan', false, 'Mixture applications', 'Active/passive I', 'Revolt of 1857', 'Missing numbers'],
  [21, '2027-01-21', 'Jan 21', 'jan', false, 'Partnership basics', 'Active/passive II', 'Social reform movements', 'Number puzzles'],
  [22, '2027-01-22', 'Jan 22', 'jan', false, 'Partnership applications', 'Narration I', 'INC formation', 'Alphabet puzzles'],
  [23, '2027-01-23', 'Jan 23', 'jan', false, 'Mixture + partnership PYQs', 'Narration II', 'National movement', 'Mixed reasoning'],
  [24, '2027-01-24', 'Jan 24', 'jan', true],
  [25, '2027-01-25', 'Jan 25', 'jan', false, 'Speed, time, distance basics', 'Narration practice', 'Gandhian movements', 'Direction PYQs'],
  [26, '2027-01-26', 'Jan 26', 'jan', false, 'Relative speed', 'Error spotting I', 'Freedom struggle', 'Coding PYQs'],
  [27, '2027-01-27', 'Jan 27', 'jan', false, 'Trains', 'Error spotting II', 'Indian independence', 'Series PYQs'],
  [28, '2027-01-28', 'Jan 28', 'jan', false, 'Boats and streams', 'Sentence improvement', 'History revision', 'Syllogism PYQs'],
  [29, '2027-01-29', 'Jan 29', 'jan', false, 'Races', 'Fill in the blanks', 'Constitution introduction', 'Classification PYQs'],
  [30, '2027-01-30', 'Jan 30', 'jan', false, 'Arithmetic sectional test', 'Grammar sectional test', 'History sectional test', 'Reasoning test'],
  [31, '2027-01-31', 'Jan 31', 'jan', true],

  // MONTH 2: FEBRUARY 2027
  [32, '2027-02-01', 'Feb 1', 'feb', false, 'Number system basics', 'Synonyms I', 'Constitution sources', 'Mirror images'],
  [33, '2027-02-02', 'Feb 2', 'feb', false, 'Divisibility rules', 'Antonyms I', 'Preamble', 'Water images'],
  [34, '2027-02-03', 'Feb 3', 'feb', false, 'HCF and LCM', 'One-word substitution I', 'Fundamental Rights', 'Paper folding'],
  [35, '2027-02-04', 'Feb 4', 'feb', false, 'Remainders', 'Idioms I', 'Fundamental Duties', 'Paper cutting'],
  [36, '2027-02-05', 'Feb 5', 'feb', false, 'Unit digits', 'Spelling errors', 'DPSP', 'Embedded figures'],
  [37, '2027-02-06', 'Feb 6', 'feb', false, 'Number system PYQs', 'Vocabulary test', 'Polity revision', 'Figure counting'],
  [38, '2027-02-07', 'Feb 7', 'feb', true],
  [39, '2027-02-08', 'Feb 8', 'feb', false, 'Algebra identities', 'Synonyms II', 'President', 'Cube and dice'],
  [40, '2027-02-09', 'Feb 9', 'feb', false, 'Linear equations', 'Antonyms II', 'Vice President', 'Dice problems'],
  [41, '2027-02-10', 'Feb 10', 'feb', false, 'Simplification', 'Idioms II', 'Prime Minister', 'Figure series'],
  [42, '2027-02-11', 'Feb 11', 'feb', false, 'Quadratic equations', 'One-word substitution II', 'Parliament', 'Figure completion'],
  [43, '2027-02-12', 'Feb 12', 'feb', false, 'Algebra fractions', 'Cloze test I', 'Lok Sabha', 'Non-verbal classification'],
  [44, '2027-02-13', 'Feb 13', 'feb', false, 'Algebra PYQs', 'Cloze test II', 'Rajya Sabha', 'Non-verbal PYQs'],
  [45, '2027-02-14', 'Feb 14', 'feb', true],
  [46, '2027-02-15', 'Feb 15', 'feb', false, 'Geometry: lines and angles', 'Reading comprehension I', 'Supreme Court', 'Calendar'],
  [47, '2027-02-16', 'Feb 16', 'feb', false, 'Triangles', 'Reading comprehension II', 'High Courts', 'Clock'],
  [48, '2027-02-17', 'Feb 17', 'feb', false, 'Triangle similarity', 'Para jumbles', 'Governor', 'Seating arrangement'],
  [49, '2027-02-18', 'Feb 18', 'feb', false, 'Triangle congruence', 'Sentence rearrangement', 'Chief Minister', 'Logical sequence'],
  [50, '2027-02-19', 'Feb 19', 'feb', false, 'Quadrilaterals', 'Error spotting III', 'State legislature', 'Statement-conclusion'],
  [51, '2027-02-20', 'Feb 20', 'feb', false, 'Geometry revision', 'English sectional test', 'Judiciary revision', 'Reasoning test'],
  [52, '2027-02-21', 'Feb 21', 'feb', true],
  [53, '2027-02-22', 'Feb 22', 'feb', false, 'Circles I', 'Sentence improvement', 'Constitutional bodies', 'Counting figures'],
  [54, '2027-02-23', 'Feb 23', 'feb', false, 'Circles II', 'Voice revision', 'Election Commission', 'Mathematical reasoning'],
  [55, '2027-02-24', 'Feb 24', 'feb', false, 'Chords and tangents', 'Narration revision', 'CAG and UPSC', 'Mixed reasoning'],
  [56, '2027-02-25', 'Feb 25', 'feb', false, 'Polygons', 'Vocabulary revision', 'Panchayati Raj', 'Coding practice'],
  [57, '2027-02-26', 'Feb 26', 'feb', false, 'Geometry PYQs', 'Cloze and comprehension', 'Important amendments', 'Number series'],
  [58, '2027-02-27', 'Feb 27', 'feb', false, 'Maths sectional test', 'English test', 'Polity test', 'Reasoning test'],
  [59, '2027-02-28', 'Feb 28', 'feb', true],

  // MONTH 3: MARCH 2027
  [60, '2027-03-01', 'Mar 1', 'mar', false, 'Mensuration 2D: square and rectangle', 'Vocabulary I', 'Earth and solar system', 'Mixed series'],
  [61, '2027-03-02', 'Mar 2', 'mar', false, 'Triangle areas', 'Vocabulary II', 'Latitude and longitude', 'Coding'],
  [62, '2027-03-03', 'Mar 3', 'mar', false, 'Circle mensuration', 'Grammar PYQs', "Earth's motions", 'Syllogism'],
  [63, '2027-03-04', 'Mar 4', 'mar', false, 'Sector and semicircle', 'Cloze test', 'Rocks', 'Direction'],
  [64, '2027-03-05', 'Mar 5', 'mar', false, 'Cube and cuboid', 'Error spotting', 'Mountains', 'Blood relations'],
  [65, '2027-03-06', 'Mar 6', 'mar', false, 'Cylinder', 'Reading comprehension', 'Plateaus and plains', 'Reasoning sectional test'],
  [66, '2027-03-07', 'Mar 7', 'mar', true],
  [67, '2027-03-08', 'Mar 8', 'mar', false, 'Cone', 'Idioms', 'Rivers of India', 'Analogy'],
  [68, '2027-03-09', 'Mar 9', 'mar', false, 'Sphere and hemisphere', 'One-word substitution', 'Indian climate', 'Classification'],
  [69, '2027-03-10', 'Mar 10', 'mar', false, 'Combined solids', 'Grammar revision', 'Indian soils', 'Non-verbal reasoning'],
  [70, '2027-03-11', 'Mar 11', 'mar', false, 'Mensuration PYQs', 'English sectional test', 'Indian agriculture', 'Number puzzles'],
  [71, '2027-03-12', 'Mar 12', 'mar', false, 'Trigonometry ratios', 'Vocabulary revision', 'Natural vegetation', 'Series'],
  [72, '2027-03-13', 'Mar 13', 'mar', false, 'Standard angles', 'English PYQs', 'Indian geography revision', 'Reasoning test'],
  [73, '2027-03-14', 'Mar 14', 'mar', true],
  [74, '2027-03-15', 'Mar 15', 'mar', false, 'Trigonometric identities I', 'Error spotting', 'Physical geography', 'Coding-decoding'],
  [75, '2027-03-16', 'Mar 16', 'mar', false, 'Trigonometric identities II', 'Sentence improvement', 'World geography', 'Syllogism'],
  [76, '2027-03-17', 'Mar 17', 'mar', false, 'Trigonometric expressions', 'Cloze test', 'Indian economy basics', 'Direction'],
  [77, '2027-03-18', 'Mar 18', 'mar', false, 'Heights and distances I', 'Comprehension', 'National income', 'Blood relations'],
  [78, '2027-03-19', 'Mar 19', 'mar', false, 'Heights and distances II', 'Vocabulary', 'Inflation', 'Non-verbal PYQs'],
  [79, '2027-03-20', 'Mar 20', 'mar', false, 'Trigonometry PYQs', 'English sectional test', 'Economy revision', 'Reasoning test'],
  [80, '2027-03-21', 'Mar 21', 'mar', true],
  [81, '2027-03-22', 'Mar 22', 'mar', false, 'Percentage revision', 'Grammar PYQs', 'Banking basics', 'Coding'],
  [82, '2027-03-23', 'Mar 23', 'mar', false, 'SI and CI revision', 'Vocabulary', 'RBI', 'Series'],
  [83, '2027-03-24', 'Mar 24', 'mar', false, 'Time and work revision', 'Error spotting', 'Budget and taxation', 'Syllogism'],
  [84, '2027-03-25', 'Mar 25', 'mar', false, 'Pipes and cisterns', 'Cloze test', 'Demand and supply', 'Figure counting'],
  [85, '2027-03-26', 'Mar 26', 'mar', false, 'DI: tables and charts', 'Comprehension', 'Economic reforms', 'Mathematical operations'],
  [86, '2027-03-27', 'Mar 27', 'mar', false, 'Arithmetic mixed test', 'English mixed test', 'Economics test', 'Reasoning test'],
  [87, '2027-03-28', 'Mar 28', 'mar', true],
  [88, '2027-03-29', 'Mar 29', 'mar', false, 'Geometry mixed PYQs', 'Vocabulary', 'Physics: units and motion', 'Reasoning PYQs'],
  [89, '2027-03-30', 'Mar 30', 'mar', false, 'Algebra mixed PYQs', 'Grammar revision', 'Physics: force and work', 'Non-verbal PYQs'],
  [90, '2027-03-31', 'Mar 31', 'mar', false, 'Advanced Maths sectional test', 'English sectional test', 'Physics: energy and heat', 'Reasoning sectional test'],

  // MONTH 4: APRIL 2027
  [91, '2027-04-01', 'Apr 1', 'apr', false, 'Arithmetic revision I', 'Grammar revision', 'Physics: light', 'Mixed PYQs'],
  [92, '2027-04-02', 'Apr 2', 'apr', false, 'Arithmetic revision II', 'Vocabulary test', 'Physics: sound', 'Coding PYQs'],
  [93, '2027-04-03', 'Apr 3', 'apr', false, 'Full Tier I mock + analysis', 'Integrated mock', 'Physics: electricity recap', 'Integrated mock'],
  [94, '2027-04-04', 'Apr 4', 'apr', true],
  [95, '2027-04-05', 'Apr 5', 'apr', false, 'Algebra revision', 'Error spotting', 'Physics: magnetism', 'Series PYQs'],
  [96, '2027-04-06', 'Apr 6', 'apr', false, 'Geometry revision', 'Cloze test', 'Chemistry: atoms and molecules', 'Non-verbal PYQs'],
  [97, '2027-04-07', 'Apr 7', 'apr', false, 'Mensuration revision', 'Comprehension', 'Chemistry: periodic table', 'Reasoning sectional'],
  [98, '2027-04-08', 'Apr 8', 'apr', false, 'Trigonometry revision', 'Vocabulary', 'Chemistry: acids and bases', 'Mixed reasoning'],
  [99, '2027-04-09', 'Apr 9', 'apr', false, 'DI timed practice', 'English PYQs', 'Chemistry: metals and non-metals', 'Reasoning PYQs'],
  [100, '2027-04-10', 'Apr 10', 'apr', false, 'Full Tier I mock + analysis', 'Integrated mock', 'Chemistry revision', 'Integrated mock'],
  [101, '2027-04-11', 'Apr 11', 'apr', true],
  [102, '2027-04-12', 'Apr 12', 'apr', false, 'Maths weak-topic repair I', 'Grammar weak-topic repair', 'Biology: cells and tissues', 'Reasoning accuracy'],
  [103, '2027-04-13', 'Apr 13', 'apr', false, 'Arithmetic speed test', 'Vocabulary', 'Biology: human systems', 'Reasoning speed'],
  [104, '2027-04-14', 'Apr 14', 'apr', false, 'Advanced Maths speed test', 'Comprehension', 'Biology: nutrition and diseases', 'Non-verbal practice'],
  [105, '2027-04-15', 'Apr 15', 'apr', false, 'Tier II Maths practice', 'Tier II English practice', 'Biology: plant biology', 'Tier II reasoning'],
  [106, '2027-04-16', 'Apr 16', 'apr', false, 'Tier II Maths sectional', 'Tier II English sectional', 'Biology revision', 'Tier II reasoning sectional'],
  [107, '2027-04-17', 'Apr 17', 'apr', false, 'Tier I mock + analysis', 'Integrated mock', 'Science revision', 'Integrated mock'],
  [108, '2027-04-18', 'Apr 18', 'apr', true],
  [109, '2027-04-19', 'Apr 19', 'apr', false, 'Maths error notebook', 'English error notebook', 'Static GK: books and authors', 'Reasoning error notebook'],
  [110, '2027-04-20', 'Apr 20', 'apr', false, 'Ratio, average and profit-loss PYQs', 'Vocabulary revision', 'Awards and honours', 'Series revision'],
  [111, '2027-04-21', 'Apr 21', 'apr', false, 'Geometry and trigonometry PYQs', 'Grammar revision', 'Sports and important organisations', 'Coding revision'],
  [112, '2027-04-22', 'Apr 22', 'apr', false, 'Tier II sectional practice', 'Tier II English', 'Computer fundamentals', 'Tier II reasoning'],
  [113, '2027-04-23', 'Apr 23', 'apr', false, 'Tier II sectional practice', 'English speed test', 'MS Office and Internet basics', 'Reasoning speed test'],
  [114, '2027-04-24', 'Apr 24', 'apr', false, 'Tier I mock + analysis', 'Integrated mock', 'Static GK revision', 'Integrated mock'],
  [115, '2027-04-25', 'Apr 25', 'apr', true],
  [116, '2027-04-26', 'Apr 26', 'apr', false, 'Arithmetic final revision', 'Grammar final revision', 'History revision', 'Verbal reasoning'],
  [117, '2027-04-27', 'Apr 27', 'apr', false, 'Advanced Maths final revision', 'Vocabulary final revision', 'Polity revision', 'Non-verbal reasoning'],
  [118, '2027-04-28', 'Apr 28', 'apr', false, 'Tier II Maths practice', 'Tier II English practice', 'Geography and Economy revision', 'Tier II reasoning'],
  [119, '2027-04-29', 'Apr 29', 'apr', false, 'Weak chapter recovery', 'English comprehension', 'Science and static GK revision', 'Weak-topic recovery'],
  [120, '2027-04-30', 'Apr 30', 'apr', false, 'Final combined assessment', 'English assessment', 'GK assessment', 'Reasoning assessment'],
];

const COMPLETED_MATH_KEYWORDS = ['percentage revision', 'si and ci revision', 'time and work revision', 'di: tables', 'di timed'];

function isTuesdayOrFriday(dateKey: string): boolean {
  const [y, m, d] = dateKey.split('-').map(Number);
  const weekday = new Date(y, m - 1, d).getDay();
  return weekday === 2 || weekday === 5;
}

export const SSC_CGL_120_DAYS: PlanDayItem[] = RAW_DAYS.map(
  ([day, dateKey, displayDate, monthId, isRest, maths, english, gk, reasoning]) => {
    const mathLower = (maths || '').toLowerCase();
    const isCompletedMathsChapter = COMPLETED_MATH_KEYWORDS.some((kw) => mathLower.includes(kw));
    const isMockOrTestDay =
      mathLower.includes('test') ||
      mathLower.includes('mock') ||
      mathLower.includes('assessment') ||
      (reasoning || '').toLowerCase().includes('test');

    return {
      day,
      dateKey,
      displayDate,
      monthId,
      isRest,
      maths,
      english,
      gk,
      reasoning,
      isCompletedMathsChapter,
      isMockOrTestDay,
      isComputerSlot: !isRest && isTuesdayOrFriday(dateKey),
    };
  }
);

export const DAILY_EXECUTION_STEPS = [
  {
    step: 1,
    titleEn: 'Concept learning',
    titleHi: 'कॉन्सेप्ट सीखना',
    descEn: 'Study the assigned topic through your lecture or textbook.',
    descHi: 'दिए गए टॉपिक को अपने लेक्चर या किताब से ध्यान से पढ़ें।',
  },
  {
    step: 2,
    titleEn: 'Short notes',
    titleHi: 'शॉर्ट नोट्स बनाएं',
    descEn: 'Include formulas, tricks, important rules, and common examination patterns.',
    descHi: 'नोट्स में फ़ॉर्मूले, ट्रिक्स, महत्वपूर्ण नियम और परीक्षा पैटर्न लिखें।',
  },
  {
    step: 3,
    titleEn: 'Topic-wise PYQs',
    titleHi: 'टॉपिक-वाइज़ PYQs',
    descEn: 'Solve previous-year questions related to that topic.',
    descHi: 'उसी टॉपिक से जुड़े पिछले वर्षों के प्रश्न हल करें।',
  },
  {
    step: 4,
    titleEn: 'Error analysis',
    titleHi: 'गलती विश्लेषण (Error Analysis)',
    descEn: 'Record: wrong question, reason for the mistake, correct method, and date for revision.',
    descHi: 'लिखें: गलत सवाल, गलती का कारण, सही तरीका, और अगली रिवीज़न तारीख।',
  },
  {
    step: 5,
    titleEn: 'Revision (Final 45-min slot)',
    titleHi: 'रिवीज़न (आखिरी 45 मिनट)',
    descEn:
      '20 min Maths revision · 15 min English or GK recall · 10 min error review. On 2 days/week, include computer knowledge or typing practice.',
    descHi:
      '20 मिनट मैथ्स रिवीज़न · 15 मिनट अंग्रेज़ी/GK रिकॉल · 10 मिनट मिस्टेक रिव्यू। सप्ताह में 2 दिन कंप्यूटर या टाइपिंग अभ्यास।',
  },
];

export const WEEKLY_TESTING_STRATEGY = [
  {
    period: 'January',
    periodHi: 'जनवरी',
    tests: 'One weekly set of subject-wise tests',
    testsHi: 'सप्ताह में 1 बार विषय-वार टेस्ट सेट',
  },
  {
    period: 'February',
    periodHi: 'फ़रवरी',
    tests: 'One weekly set of sectional tests',
    testsHi: 'सप्ताह में 1 बार सेक्शनल टेस्ट सेट',
  },
  {
    period: 'March',
    periodHi: 'मार्च',
    tests: 'Two timed sectional practice sessions weekly',
    testsHi: 'सप्ताह में 2 बार टाइम्ड सेक्शनल प्रैक्टिस',
  },
  {
    period: 'April',
    periodHi: 'अप्रैल',
    tests: 'Weekly Tier I mocks and additional Tier II sectionals',
    testsHi: 'साप्ताहिक Tier I मॉक और अतिरिक्त Tier II सेक्शनल',
  },
];

export const MOCK_ANALYSIS_CHECKLIST = [
  { en: 'Marks obtained', hi: 'प्राप्त अंक' },
  { en: 'Accuracy percentage', hi: 'सटीकता प्रतिशत (Accuracy %)' },
  { en: 'Time consumed', hi: 'लिया गया समय' },
  { en: 'Questions left unanswered', hi: 'छोड़े गए प्रश्न' },
  { en: 'Weak chapters', hi: 'कमज़ोर अध्याय' },
  { en: 'Silly mistakes', hi: 'छोटी/सिली गलतियाँ' },
];

export const SUCCESS_TARGETS_120 = [
  { area: 'Maths', areaHi: 'गणित', target: 'Major syllabus coverage + PYQs', targetHi: 'मुख्य सिलेबस पूरा + PYQs' },
  { area: 'English', areaHi: 'अंग्रेज़ी', target: 'Grammar mastery + vocabulary practice', targetHi: 'ग्रामर महारत + वोकैबुलरी अभ्यास' },
  { area: 'Reasoning', areaHi: 'रीज़निंग', target: 'Speed and accuracy improvement', targetHi: 'रफ़्तार और सटीकता में सुधार' },
  { area: 'GK/GS', areaHi: 'GK/GS', target: 'Static GK + GS coverage', targetHi: 'स्टैटिक GK + GS पूरा' },
  { area: 'Computer', areaHi: 'कंप्यूटर', target: 'Tier II fundamentals', targetHi: 'Tier II बुनियादी ज्ञान' },
  { area: 'Testing', areaHi: 'टेस्टिंग', target: 'Consistent sectionals and mocks', targetHi: 'नियमित सेक्शनल और मॉक' },
  { area: 'Revision', areaHi: 'रिवीज़न', target: 'Every major chapter revised', targetHi: 'हर मुख्य अध्याय का रिवीज़न' },
  { area: 'Sundays', areaHi: 'रविवार', target: 'Full rest', targetHi: 'पूर्ण विश्राम' },
];

export const PERSONAL_ADVICE_RISHI = {
  titleEn: 'My honest advice, Rishi',
  titleHi: 'मेरी ईमानदार सलाह, ऋषि',
  paragraphsEn: [
    'You have three weaker subjects, and Maths is particularly important for your preparation.',
    "Don't sacrifice understanding just to follow the calendar.",
    'Some chapters, especially Geometry, Algebra and Trigonometry, may require more time. If you need an additional day, take it from a later revision slot and update the plan.',
    'Also, since you attend evening classes and go to the gym, protect your sleep. Consistency over the full 120 days matters more than forcing six hours every single day.',
  ],
  paragraphsHi: [
    'आपके तीन कमज़ोर विषय हैं, और गणित आपकी तैयारी के लिए विशेष रूप से महत्वपूर्ण है।',
    'सिर्फ कैलेंडर पूरा करने के लिए कॉन्सेप्ट की समझ से समझौता न करें।',
    'कुछ अध्यायों (खासकर Geometry, Algebra और Trigonometry) में ज़्यादा समय लग सकता है। ज़रूरत हो तो बाद के रिवीज़न स्लॉट से एक दिन लेकर प्लान अपडेट करें।',
    'चूँकि आप शाम को क्लास और जिम दोनों करते हैं, अपनी नींद की रक्षा करें। हर दिन ज़बरदस्ती 6 घंटे पढ़ने से ज़्यादा ज़रूरी है पूरे 120 दिन लगातार बने रहना।',
  ],
};

/** Build deterministic ID so repeated one-click syncs never duplicate tasks */
export function buildPlanTaskId(dayNumber: number, section: PlanSectionKey): string {
  return `cgl120_d${String(dayNumber).padStart(3, '0')}_${section}`;
}

export function isPlanTaskTitleMatch(title: string, dayNumber: number): boolean {
  const prefix = `[D${dayNumber}]`;
  return title.startsWith(prefix);
}

export function buildTargetsForPlanDay(
  day: PlanDayItem,
  options?: { includeEvening?: boolean; createdAt?: string; targetDateOverride?: string }
): StudyTarget[] {
  if (day.isRest) return [];
  const createdAt = options?.createdAt || new Date().toISOString();
  const tag = `[D${day.day}]`;
  const list: StudyTarget[] = [];

  if (day.maths) {
    const revNote = day.isCompletedMathsChapter
      ? 'Already completed chapter — focus on revision & PYQs rather than full lecture.'
      : 'Lecture, notes & practice.';
    list.push({
      id: buildPlanTaskId(day.day, 'maths'),
      title: `${tag} Maths: ${day.maths}`,
      subject: 'math',
      timeSlot: 'morning',
      scheduledTime: '05:00',
      durationMinutes: 120,
      priority: 'high' as TargetPriority,
      notes: `Target: 25–35 Qs · ${revNote} Step: Concept → Short notes → PYQs → Error log.`,
      completed: false,
      createdAt,
    });
  }

  if (day.english) {
    list.push({
      id: buildPlanTaskId(day.day, 'english'),
      title: `${tag} English: ${day.english}`,
      subject: 'english',
      timeSlot: 'morning',
      scheduledTime: '07:30',
      durationMinutes: 75,
      priority: 'medium' as TargetPriority,
      notes: 'Target: 20–25 Qs · Grammar, vocabulary and PYQs.',
      completed: false,
      createdAt,
    });
  }

  if (day.gk) {
    list.push({
      id: buildPlanTaskId(day.day, 'gk'),
      title: `${tag} GK/GS: ${day.gk}`,
      subject: 'gk',
      timeSlot: 'morning',
      scheduledTime: '09:00',
      durationMinutes: 75,
      priority: 'medium' as TargetPriority,
      notes: 'Target: 20 Qs · Concepts and MCQs.',
      completed: false,
      createdAt,
    });
  }

  if (day.reasoning) {
    list.push({
      id: buildPlanTaskId(day.day, 'reasoning'),
      title: `${tag} Reasoning: ${day.reasoning}`,
      subject: 'other',
      timeSlot: 'morning',
      scheduledTime: '10:30',
      durationMinutes: 45,
      priority: 'medium' as TargetPriority,
      notes: 'Target: 15–20 Qs · Concepts and timed practice.',
      completed: false,
      createdAt,
    });
  }

  const revisionNote = day.isComputerSlot
    ? '20m Maths revision · 15m English/GK recall · 10m error log + Computer/Typing practice day.'
    : '20m Maths revision · 15m English/GK recall · 10m error notebook review.';

  list.push({
    id: buildPlanTaskId(day.day, 'revision'),
    title: `${tag} Revision: PYQs, Error Notebook${day.isComputerSlot ? ' & Computer' : ''}`,
    subject: 'other',
    timeSlot: 'morning',
    scheduledTime: '11:15',
    durationMinutes: 45,
    priority: 'low' as TargetPriority,
    notes: revisionNote,
    completed: false,
    createdAt,
  });

  if (options?.includeEvening) {
    list.push({
      id: buildPlanTaskId(day.day, 'evening'),
      title: `${tag} Evening: Gym + Classes`,
      subject: 'other',
      timeSlot: 'evening',
      scheduledTime: '18:00',
      durationMinutes: 60,
      priority: 'low' as TargetPriority,
      notes: 'Personal schedule — protect your sleep for consistent 120-day progress.',
      completed: false,
      createdAt,
    });
  }

  return list;
}

const PROGRESS_STORAGE_KEY = 'lakshyastudy_cgl_120_progress_v1';

/** Map of `${day}_${section}` -> true when checked off inside the 120-day tab */
export type Plan120ProgressMap = Record<string, boolean>;

export function loadPlan120Progress(): Plan120ProgressMap {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function savePlan120Progress(map: Plan120ProgressMap): void {
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}
