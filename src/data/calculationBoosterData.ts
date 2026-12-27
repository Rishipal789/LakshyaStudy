export interface PythagoreanTriplet {
  a: number;
  b: number;
  c: number;
  scaledExample: string;
  examNoteHi: string;
  examNoteEn: string;
}

export interface FractionPercentageItem {
  fraction: string;
  decimal: string;
  percent: string;
}

export interface FormulaItem {
  id: string;
  nameHi: string;
  nameEn: string;
  latex: string;
  noteHi?: string;
  noteEn?: string;
  isCustom?: boolean;
}

export interface FormulaChapter {
  id: string;
  titleHi: string;
  titleEn: string;
  shortHi: string;
  shortEn: string;
  formulas: FormulaItem[];
}

export const SQUARES_1_TO_50 = Array.from({ length: 50 }, (_, i) => {
  const n = i + 1;
  return { n, value: n * n };
});

export const CUBES_1_TO_30 = Array.from({ length: 30 }, (_, i) => {
  const n = i + 1;
  return { n, value: n * n * n };
});

export const KEY_SQUARE_ROOTS = [
  { expr: '√2', value: '1.4142' },
  { expr: '√3', value: '1.7321' },
  { expr: '√5', value: '2.2361' },
  { expr: '√6', value: '2.4495' },
  { expr: '√7', value: '2.6458' },
  { expr: '√8', value: '2.8284' },
  { expr: '√10', value: '3.1623' },
  { expr: '√11', value: '3.3166' },
];

export const CUBE_UNIT_DIGIT_TRICK = [
  { digit: 0, cubeUnit: 0 },
  { digit: 1, cubeUnit: 1 },
  { digit: 2, cubeUnit: 8 },
  { digit: 3, cubeUnit: 7 },
  { digit: 4, cubeUnit: 4 },
  { digit: 5, cubeUnit: 5 },
  { digit: 6, cubeUnit: 6 },
  { digit: 7, cubeUnit: 3 },
  { digit: 8, cubeUnit: 2 },
  { digit: 9, cubeUnit: 9 },
];

export const PYTHAGOREAN_TRIPLETS: PythagoreanTriplet[] = [
  { a: 3, b: 4, c: 5, scaledExample: '6, 8, 10 · 9, 12, 15 · 15, 20, 25', examNoteHi: 'सबसे ज़्यादा पूछा जाने वाला त्रिक', examNoteEn: 'Most frequently tested triplet' },
  { a: 5, b: 12, c: 13, scaledExample: '10, 24, 26 · 15, 36, 39', examNoteHi: 'त्रिकोणमिति व क्षेत्रमिति में आम', examNoteEn: 'Very common in Trigonometry & Mensuration' },
  { a: 7, b: 24, c: 25, scaledExample: '14, 48, 50 · 21, 72, 75', examNoteHi: 'SSC व Railway का पसंदीदा', examNoteEn: 'SSC & Railway exam favorite' },
  { a: 8, b: 15, c: 17, scaledExample: '16, 30, 34 · 24, 45, 51', examNoteHi: 'ऊँचाई और दूरी में उपयोगी', examNoteEn: 'Useful in Heights & Distances' },
  { a: 9, b: 40, c: 41, scaledExample: '18, 80, 82', examNoteHi: 'विषम संख्या नियम से बना', examNoteEn: 'Generated via odd-number rule' },
  { a: 11, b: 60, c: 61, scaledExample: '22, 120, 122', examNoteHi: 'बड़े कर्ण वाले सवालों के लिए', examNoteEn: 'Large hypotenuse shortcut' },
  { a: 12, b: 35, c: 37, scaledExample: '24, 70, 74', examNoteHi: 'सम संख्या नियम से बना', examNoteEn: 'Even-number triplet family' },
  { a: 13, b: 84, c: 85, scaledExample: '26, 168, 170', examNoteHi: 'उच्च-स्तरीय ज्यामिति प्रश्न', examNoteEn: 'Advanced geometry problems' },
  { a: 16, b: 63, c: 65, scaledExample: '32, 126, 130', examNoteHi: '65 कर्ण के दो त्रिक (16,63,65 व 33,56,65)', examNoteEn: 'Shares hypotenuse 65 with (33,56,65)' },
  { a: 20, b: 21, c: 29, scaledExample: '40, 42, 58', examNoteHi: 'लगभग समद्विबाहु समकोण त्रिभुज', examNoteEn: 'Near-isosceles right triangle' },
  { a: 28, b: 45, c: 53, scaledExample: '56, 90, 106', examNoteHi: 'CGL Tier-2 स्तर', examNoteEn: 'CGL Tier-2 / JEE level' },
  { a: 33, b: 56, c: 65, scaledExample: '66, 112, 130', examNoteHi: 'वृत्त व जीवा (Chord) के सवालों में', examNoteEn: 'Used in circle & chord problems' },
  { a: 36, b: 77, c: 85, scaledExample: '72, 154, 170', examNoteHi: '85 कर्ण वाला दूसरा त्रिक', examNoteEn: 'Second triplet with hypotenuse 85' },
  { a: 39, b: 80, c: 89, scaledExample: '78, 160, 178', examNoteHi: 'तेज़ कर्ण पहचान के लिए', examNoteEn: 'Rapid hypotenuse recognition' },
  { a: 48, b: 55, c: 73, scaledExample: '96, 110, 146', examNoteHi: 'उच्च स्तरीय प्रतियोगी परीक्षा', examNoteEn: 'High-level competitive exams' },
];

export const FRACTION_PERCENTAGES: FractionPercentageItem[] = [
  { fraction: '1/2', decimal: '0.50', percent: '50%' },
  { fraction: '1/3', decimal: '0.333', percent: '33.33% (33⅓%)' },
  { fraction: '2/3', decimal: '0.667', percent: '66.67% (66⅔%)' },
  { fraction: '1/4', decimal: '0.25', percent: '25%' },
  { fraction: '3/4', decimal: '0.75', percent: '75%' },
  { fraction: '1/5', decimal: '0.20', percent: '20%' },
  { fraction: '1/6', decimal: '0.1667', percent: '16.67% (16⅔%)' },
  { fraction: '5/6', decimal: '0.8333', percent: '83.33% (83⅓%)' },
  { fraction: '1/7', decimal: '0.1428', percent: '14.28% (14²⁄₇%)' },
  { fraction: '2/7', decimal: '0.2857', percent: '28.57% (28⁴⁄₇%)' },
  { fraction: '1/8', decimal: '0.125', percent: '12.5% (12½%)' },
  { fraction: '3/8', decimal: '0.375', percent: '37.5% (37½%)' },
  { fraction: '5/8', decimal: '0.625', percent: '62.5% (62½%)' },
  { fraction: '7/8', decimal: '0.875', percent: '87.5% (87½%)' },
  { fraction: '1/9', decimal: '0.1111', percent: '11.11% (11⅑%)' },
  { fraction: '1/11', decimal: '0.0909', percent: '9.09% (9¹⁄₁₁%)' },
  { fraction: '1/12', decimal: '0.0833', percent: '8.33% (8⅓%)' },
  { fraction: '1/13', decimal: '0.0769', percent: '7.69%' },
  { fraction: '1/14', decimal: '0.0714', percent: '7.14%' },
  { fraction: '1/15', decimal: '0.0667', percent: '6.67% (6⅔%)' },
  { fraction: '1/16', decimal: '0.0625', percent: '6.25% (6¼%)' },
  { fraction: '1/18', decimal: '0.0556', percent: '5.55%' },
  { fraction: '1/20', decimal: '0.05', percent: '5%' },
  { fraction: '1/25', decimal: '0.04', percent: '4%' },
];

export const POWERS_QUICK_TABLE = [
  { base: 2, exp: 4, value: 16 },
  { base: 2, exp: 5, value: 32 },
  { base: 2, exp: 6, value: 64 },
  { base: 2, exp: 7, value: 128 },
  { base: 2, exp: 8, value: 256 },
  { base: 2, exp: 9, value: 512 },
  { base: 2, exp: 10, value: 1024 },
  { base: 2, exp: 11, value: 2048 },
  { base: 2, exp: 12, value: 4096 },
  { base: 3, exp: 4, value: 81 },
  { base: 3, exp: 5, value: 243 },
  { base: 3, exp: 6, value: 729 },
  { base: 3, exp: 7, value: 2187 },
  { base: 5, exp: 4, value: 625 },
  { base: 5, exp: 5, value: 3125 },
];

export const CHAPTERWISE_FORMULAS: FormulaChapter[] = [
  {
    id: 'number-system',
    titleHi: '1. संख्या पद्धति और सरलीकरण',
    titleEn: '1. Number System & Simplification',
    shortHi: 'संख्या पद्धति',
    shortEn: 'Number System',
    formulas: [
      {
        id: 'ns-1',
        nameHi: 'प्रथम n प्राकृत संख्याओं का योग',
        nameEn: 'Sum of first n natural numbers',
        latex: '$S_n = \\frac{n(n+1)}{2}$',
      },
      {
        id: 'ns-2',
        nameHi: 'प्रथम n वर्गों का योग',
        nameEn: 'Sum of squares of first n natural numbers',
        latex: '$1^2 + 2^2 + \\dots + n^2 = \\frac{n(n+1)(2n+1)}{6}$',
      },
      {
        id: 'ns-3',
        nameHi: 'प्रथम n घनों का योग',
        nameEn: 'Sum of cubes of first n natural numbers',
        latex: '$1^3 + 2^3 + \\dots + n^3 = \\left(\\frac{n(n+1)}{2}\\right)^2$',
      },
      {
        id: 'ns-4',
        nameHi: 'समांतर श्रेणी (AP) का n-वाँ पद व योग',
        nameEn: 'Arithmetic Progression (AP) nth term & sum',
        latex: '$T_n = a + (n-1)d, \\quad S_n = \\frac{n}{2}[2a + (n-1)d] = \\frac{n}{2}(a + l)$',
      },
      {
        id: 'ns-5',
        nameHi: 'गुणोत्तर श्रेणी (GP) का योग',
        nameEn: 'Geometric Progression (GP) sum',
        latex: '$T_n = ar^{n-1}, \\quad S_n = a\\frac{r^n - 1}{r - 1}, \\quad S_\\infty = \\frac{a}{1-r}\\ (|r|<1)$',
      },
      {
        id: 'ns-6',
        nameHi: 'भाज्य-भाजक संबंध व HCF × LCM',
        nameEn: 'Division Algorithm & HCF × LCM',
        latex: '$\\text{Dividend} = \\text{Divisor} \\times \\text{Quotient} + \\text{Remainder}, \\quad \\text{HCF} \\times \\text{LCM} = a \\times b$',
      },
    ],
  },
  {
    id: 'percentage-profit',
    titleHi: '2. प्रतिशत, लाभ-हानि और बट्टा',
    titleEn: '2. Percentage, Profit & Loss, Discount',
    shortHi: 'प्रतिशत व लाभ-हानि',
    shortEn: 'Percentage & P/L',
    formulas: [
      {
        id: 'pp-1',
        nameHi: 'क्रमिक प्रतिशत परिवर्तन (Successive Change)',
        nameEn: 'Net Successive Percentage Change',
        latex: '$\\text{Net \\%} = x + y + \\frac{xy}{100}$',
        noteHi: 'कमी होने पर माइनस (-) चिह्न लगाएं',
        noteEn: 'Use negative sign for decrease',
      },
      {
        id: 'pp-2',
        nameHi: 'लाभ / हानि प्रतिशत',
        nameEn: 'Profit & Loss Percentage',
        latex: '$\\text{Profit \\%} = \\frac{\\text{SP} - \\text{CP}}{\\text{CP}} \\times 100, \\quad \\text{Loss \\%} = \\frac{\\text{CP} - \\text{SP}}{\\text{CP}} \\times 100$',
      },
      {
        id: 'pp-3',
        nameHi: 'अंकित मूल्य (MP) और क्रय मूल्य (CP) अनुपात',
        nameEn: 'Marked Price to Cost Price Ratio',
        latex: '$\\frac{\\text{CP}}{\\text{MP}} = \\frac{100 - D\\%}{100 + P\\%}$',
        noteHi: 'सीधा परीक्षा शॉर्टकट (D = छूट%, P = लाभ%)',
        noteEn: 'Direct exam shortcut (D = Discount%, P = Profit%)',
      },
      {
        id: 'pp-4',
        nameHi: 'दो क्रमिक बट्टों का समतुल्य बट्टा',
        nameEn: 'Equivalent Single Discount',
        latex: '$D_{\\text{eq}} = d_1 + d_2 - \\frac{d_1 d_2}{100}$',
      },
      {
        id: 'pp-5',
        nameHi: 'बेईमान दुकानदार (गलत बाट)',
        nameEn: 'Dishonest Dealer (False Weight)',
        latex: '$\\text{Gain \\%} = \\frac{\\text{Error}}{\\text{True Value} - \\text{Error}} \\times 100$',
      },
    ],
  },
  {
    id: 'si-ci',
    titleHi: '3. साधारण और चक्रवृद्धि ब्याज (SI & CI)',
    titleEn: '3. Simple & Compound Interest',
    shortHi: 'SI और CI',
    shortEn: 'SI & CI',
    formulas: [
      {
        id: 'sc-1',
        nameHi: 'साधारण ब्याज (Simple Interest)',
        nameEn: 'Simple Interest & Amount',
        latex: '$\\text{SI} = \\frac{P \\times R \\times T}{100}, \\quad A = P + \\text{SI}$',
      },
      {
        id: 'sc-2',
        nameHi: 'चक्रवृद्धि मिश्रधन व ब्याज',
        nameEn: 'Compound Interest (Annual)',
        latex: '$A = P\\left(1 + \\frac{R}{100}\\right)^T, \\quad \\text{CI} = A - P$',
      },
      {
        id: 'sc-3',
        nameHi: '2 वर्षों के लिए CI और SI का अंतर',
        nameEn: 'CI − SI Difference for 2 Years',
        latex: '$\\text{CI} - \\text{SI} = P\\left(\\frac{R}{100}\\right)^2$',
      },
      {
        id: 'sc-4',
        nameHi: '3 वर्षों के लिए CI और SI का अंतर',
        nameEn: 'CI − SI Difference for 3 Years',
        latex: '$\\text{CI} - \\text{SI} = P\\left(\\frac{R}{100}\\right)^2 \\left(3 + \\frac{R}{100}\\right)$',
      },
      {
        id: 'sc-5',
        nameHi: 'अर्धवार्षिक व त्रैमासिक संयोजन',
        nameEn: 'Half-Yearly & Quarterly Compounding',
        latex: '$\\text{Half-yearly: } R \\to \\frac{R}{2},\\ T \\to 2T \\quad | \\quad \\text{Quarterly: } R \\to \\frac{R}{4},\\ T \\to 4T$',
      },
    ],
  },
  {
    id: 'ratio-mixture',
    titleHi: '4. अनुपात, समानुपात और मिश्रण',
    titleEn: '4. Ratio, Proportion & Alligation',
    shortHi: 'अनुपात व मिश्रण',
    shortEn: 'Ratio & Mixture',
    formulas: [
      {
        id: 'rm-1',
        nameHi: 'मध्यानुपाती, तृतीयानुपाती व चतुर्थानुपाती',
        nameEn: 'Mean, Third & Fourth Proportional',
        latex: '$\\text{Mean} = \\sqrt{ab}, \\quad \\text{Third} = \\frac{b^2}{a}, \\quad \\text{Fourth} = \\frac{bc}{a}$',
      },
      {
        id: 'rm-2',
        nameHi: 'मिश्रण नियम (Rule of Alligation)',
        nameEn: 'Rule of Alligation',
        latex: '$\\frac{\\text{Qty of Cheaper}}{\\text{Qty of Dearer}} = \\frac{d - m}{m - c}$',
      },
      {
        id: 'rm-3',
        nameHi: 'बार-बार प्रतिस्थापन (Repeated Replacement)',
        nameEn: 'Repeated Replacement Formula',
        latex: '$\\text{Final Pure Qty} = x\\left(1 - \\frac{y}{x}\\right)^n$',
        noteHi: 'x = प्रारंभिक मात्रा, y = हर बार निकाली गई मात्रा, n = प्रक्रिया की संख्या',
        noteEn: 'x = initial quantity, y = replaced each time, n = iterations',
      },
    ],
  },
  {
    id: 'tsd-boats',
    titleHi: '5. समय, चाल, दूरी, ट्रेन और नाव-धारा',
    titleEn: '5. Time, Speed, Distance, Trains & Boats',
    shortHi: 'चाल व दूरी',
    shortEn: 'Speed & Distance',
    formulas: [
      {
        id: 'tsd-1',
        nameHi: 'इकाई रूपांतरण (km/h ↔ m/s)',
        nameEn: 'Unit Conversion (km/h ↔ m/s)',
        latex: '$1\\text{ km/h} = \\frac{5}{18}\\text{ m/s}, \\quad 1\\text{ m/s} = \\frac{18}{5}\\text{ km/h}$',
      },
      {
        id: 'tsd-2',
        nameHi: 'समान दूरी के लिए औसत चाल',
        nameEn: 'Average Speed (Equal Distances)',
        latex: '$v_{\\text{avg}} = \\frac{2xy}{x+y}$',
      },
      {
        id: 'tsd-3',
        nameHi: 'सापेक्ष चाल (Relative Speed)',
        nameEn: 'Relative Speed (Trains)',
        latex: '$\\text{Same dir: } |v_1 - v_2|, \\quad \\text{Opposite dir: } v_1 + v_2$',
      },
      {
        id: 'tsd-4',
        nameHi: 'नाव और धारा (Boats & Streams)',
        nameEn: 'Boats & Streams',
        latex: '$D = u + v,\\quad U = u - v \\implies u = \\frac{D+U}{2},\\quad v = \\frac{D-U}{2}$',
        noteHi: 'u = शांत जल में नाव की चाल, v = धारा की चाल',
        noteEn: 'u = boat speed in still water, v = stream speed',
      },
    ],
  },
  {
    id: 'time-work',
    titleHi: '6. समय और कार्य, नल और टंकी',
    titleEn: '6. Time & Work, Pipes & Cisterns',
    shortHi: 'समय व कार्य',
    shortEn: 'Time & Work',
    formulas: [
      {
        id: 'tw-1',
        nameHi: 'कुल कार्य और दक्षता (Efficiency)',
        nameEn: 'Total Work & Efficiency',
        latex: '$\\text{Work} = \\text{Efficiency} \\times \\text{Time}, \\quad \\text{Efficiency} \\propto \\frac{1}{\\text{Time}}$',
      },
      {
        id: 'tw-2',
        nameHi: 'MDH चेन नियम (Chain Rule)',
        nameEn: 'MDH Chain Rule Formula',
        latex: '$\\frac{M_1 D_1 H_1}{W_1} = \\frac{M_2 D_2 H_2}{W_2}$',
      },
      {
        id: 'tw-3',
        nameHi: 'A और B मिलकर कार्य करें',
        nameEn: 'A & B Working Together',
        latex: '$T_{A+B} = \\frac{xy}{x+y}$',
      },
    ],
  },
  {
    id: 'algebra',
    titleHi: '7. बीजगणित और सर्वसमिकाएँ (Algebra)',
    titleEn: '7. Algebra & Identities',
    shortHi: 'बीजगणित',
    shortEn: 'Algebra',
    formulas: [
      {
        id: 'alg-1',
        nameHi: 'वर्ग सर्वसमिकाएँ',
        nameEn: 'Square Identities',
        latex: '$(a+b)^2 = a^2 + 2ab + b^2, \\quad (a-b)^2 = a^2 - 2ab + b^2, \\quad a^2 - b^2 = (a+b)(a-b)$',
      },
      {
        id: 'alg-2',
        nameHi: 'घन सर्वसमिकाएँ',
        nameEn: 'Cube Identities',
        latex: '$(a+b)^3 = a^3 + b^3 + 3ab(a+b), \\quad a^3 + b^3 = (a+b)(a^2 - ab + b^2)$',
      },
      {
        id: 'alg-3',
        nameHi: 'तीन पदों की महत्वपूर्ण सर्वसमिका',
        nameEn: 'Three-Term Cubic Identity',
        latex: '$a^3 + b^3 + c^3 - 3abc = (a+b+c)(a^2+b^2+c^2-ab-bc-ca)$',
        noteHi: 'यदि a + b + c = 0 हो, तो a³ + b³ + c³ = 3abc',
        noteEn: 'If a + b + c = 0, then a³ + b³ + c³ = 3abc',
      },
      {
        id: 'alg-4',
        nameHi: 'x + 1/x परीक्षा शॉर्टकट',
        nameEn: 'x + 1/x Exam Shortcuts',
        latex: '$x + \\frac{1}{x} = k \\implies x^2 + \\frac{1}{x^2} = k^2 - 2, \\quad x^3 + \\frac{1}{x^3} = k^3 - 3k$',
      },
      {
        id: 'alg-5',
        nameHi: 'द्विघात समीकरण (Quadratic Formula)',
        nameEn: 'Quadratic Roots & Relations',
        latex: '$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}, \\quad \\alpha + \\beta = -\\frac{b}{a}, \\quad \\alpha\\beta = \\frac{c}{a}$',
      },
    ],
  },
  {
    id: 'geometry-mensuration',
    titleHi: '8. ज्यामिति और क्षेत्रमिति (2D & 3D)',
    titleEn: '8. Geometry & Mensuration (2D & 3D)',
    shortHi: 'क्षेत्रमिति व ज्यामिति',
    shortEn: 'Geometry & 3D',
    formulas: [
      {
        id: 'gm-1',
        nameHi: 'त्रिभुज का क्षेत्रफल (Heron व समबाहु)',
        nameEn: 'Triangle Area (Heron & Equilateral)',
        latex: '$\\Delta = \\sqrt{s(s-a)(s-b)(s-c)}, \\quad \\text{Equilateral: } A = \\frac{\\sqrt{3}}{4}a^2,\\ h = \\frac{\\sqrt{3}}{2}a$',
      },
      {
        id: 'gm-2',
        nameHi: 'वृत्त व त्रिज्यखंड (Circle & Sector)',
        nameEn: 'Circle, Sector & Arc',
        latex: '$A = \\pi r^2, \\quad C = 2\\pi r, \\quad \\text{Sector} = \\frac{\\theta}{360^\\circ}\\pi r^2$',
      },
      {
        id: 'gm-3',
        nameHi: 'घन और घनाभ (Cube & Cuboid)',
        nameEn: 'Cube & Cuboid',
        latex: '$\\text{Cube: } V = a^3,\\ \\text{TSA} = 6a^2,\\ d = \\sqrt{3}a \\quad | \\quad \\text{Cuboid: } V = lbh,\\ d = \\sqrt{l^2+b^2+h^2}$',
      },
      {
        id: 'gm-4',
        nameHi: 'बेलन और शंकु (Cylinder & Cone)',
        nameEn: 'Cylinder & Cone',
        latex: '$\\text{Cylinder: } V = \\pi r^2 h,\\ \\text{CSA} = 2\\pi rh \\quad | \\quad \\text{Cone: } V = \\frac{1}{3}\\pi r^2 h,\\ \\text{CSA} = \\pi rl$',
      },
      {
        id: 'gm-5',
        nameHi: 'गोला और अर्धगोला (Sphere & Hemisphere)',
        nameEn: 'Sphere & Hemisphere',
        latex: '$\\text{Sphere: } V = \\frac{4}{3}\\pi r^3,\\ \\text{SA} = 4\\pi r^2 \\quad | \\quad \\text{Hemisphere: } V = \\frac{2}{3}\\pi r^3,\\ \\text{TSA} = 3\\pi r^2$',
      },
      {
        id: 'gm-6',
        nameHi: 'बहुभुज के आंतरिक कोण व विकर्ण',
        nameEn: 'Polygon Interior Angles & Diagonals',
        latex: '$\\text{Sum of interior angles} = (n-2)\\times 180^\\circ, \\quad \\text{Diagonals} = \\frac{n(n-3)}{2}$',
      },
    ],
  },
  {
    id: 'trigonometry',
    titleHi: '9. त्रिकोणमिति (Trigonometry)',
    titleEn: '9. Trigonometry & Identities',
    shortHi: 'त्रिकोणमिति',
    shortEn: 'Trigonometry',
    formulas: [
      {
        id: 'trig-1',
        nameHi: 'तीन मौलिक सर्वसमिकाएँ',
        nameEn: 'Fundamental Pythagorean Identities',
        latex: '$\\sin^2\\theta + \\cos^2\\theta = 1, \\quad 1 + \\tan^2\\theta = \\sec^2\\theta, \\quad 1 + \\cot^2\\theta = \\csc^2\\theta$',
      },
      {
        id: 'trig-2',
        nameHi: 'Sec–Tan व Cosec–Cot शॉर्टकट',
        nameEn: 'Sec–Tan Reciprocal Shortcut',
        latex: '$\\sec\\theta + \\tan\\theta = p \\iff \\sec\\theta - \\tan\\theta = \\frac{1}{p}$',
      },
      {
        id: 'trig-3',
        nameHi: 'द्विगुण कोण सूत्र (Double Angle)',
        nameEn: 'Double Angle Formulas',
        latex: '$\\sin 2\\theta = 2\\sin\\theta\\cos\\theta, \\quad \\cos 2\\theta = \\cos^2\\theta - \\sin^2\\theta = 2\\cos^2\\theta - 1$',
      },
      {
        id: 'trig-4',
        nameHi: 'अधिकतम और न्यूनतम मान',
        nameEn: 'Max & Min Value of a sinθ + b cosθ',
        latex: '$-\\sqrt{a^2 + b^2} \\le a\\sin\\theta + b\\cos\\theta \\le +\\sqrt{a^2 + b^2}$',
      },
      {
        id: 'trig-5',
        nameHi: 'मानक कोण तालिका (0°, 30°, 45°, 60°, 90°)',
        nameEn: 'Standard Angle Values',
        latex: '$\\sin(0^\\circ,30^\\circ,45^\\circ,60^\\circ,90^\\circ) = 0,\\ \\frac{1}{2},\\ \\frac{1}{\\sqrt{2}},\\ \\frac{\\sqrt{3}}{2},\\ 1$',
      },
    ],
  },
  {
    id: 'stats-coord',
    titleHi: '10. सांख्यिकी, प्रायिकता और निर्देशांक ज्यामिति',
    titleEn: '10. Statistics, Probability & Coordinate Geometry',
    shortHi: 'सांख्यिकी व निर्देशांक',
    shortEn: 'Stats & Coord',
    formulas: [
      {
        id: 'st-1',
        nameHi: 'माध्य, माध्यिका और बहुलक संबंध',
        nameEn: 'Empirical Relation (Mean, Median, Mode)',
        latex: '$\\text{Mode} = 3\\,\\text{Median} - 2\\,\\text{Mean}$',
      },
      {
        id: 'st-2',
        nameHi: 'प्रसरण व मानक विचलन (Variance & SD)',
        nameEn: 'Standard Deviation & Variance',
        latex: '$\\sigma = \\sqrt{\\text{Variance}} = \\sqrt{\\frac{\\sum (x_i - \\bar{x})^2}{n}}$',
      },
      {
        id: 'st-3',
        nameHi: 'दूरी व मध्यबिंदु सूत्र',
        nameEn: 'Distance & Midpoint Formula',
        latex: '$d = \\sqrt{(x_2-x_1)^2 + (y_2-y_1)^2}, \\quad M = \\left(\\frac{x_1+x_2}{2},\\ \\frac{y_1+y_2}{2}\\right)$',
      },
      {
        id: 'st-4',
        nameHi: 'प्रायिकता व क्रमचय-संचय',
        nameEn: 'Probability, Permutation & Combination',
        latex: '$P(E) = \\frac{n(E)}{n(S)}, \\quad ^nP_r = \\frac{n!}{(n-r)!}, \\quad ^nC_r = \\frac{n!}{r!(n-r)!}$',
      },
    ],
  },
];

const CUSTOM_FORMULAS_KEY = 'lakshyastudy_custom_formulas_v1';

export type CustomFormulaMap = Record<string, FormulaItem[]>;

export function loadCustomFormulas(): CustomFormulaMap {
  try {
    const raw = localStorage.getItem(CUSTOM_FORMULAS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as CustomFormulaMap) : {};
  } catch {
    return {};
  }
}

export function saveCustomFormulas(map: CustomFormulaMap): void {
  try {
    localStorage.setItem(CUSTOM_FORMULAS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}
