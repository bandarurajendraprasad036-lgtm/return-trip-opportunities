/** Weight choices are stored as tons in posts.capacity_tons (KG choices are fractions of a ton). */
export const WEIGHT_OPTIONS: { tons: number; te: string; en: string }[] = [
  { tons: 0.05, te: '50 కేజీలు', en: '50 kg' },
  { tons: 0.1, te: '100 కేజీలు', en: '100 kg' },
  { tons: 0.25, te: '250 కేజీలు', en: '250 kg' },
  { tons: 0.5, te: '500 కేజీలు', en: '500 kg' },
  { tons: 0.75, te: '750 కేజీలు', en: '750 kg' },
  { tons: 1, te: '1 టన్ను', en: '1 ton' },
  { tons: 1.5, te: '1.5 టన్నులు', en: '1.5 tons' },
  { tons: 2, te: '2 టన్నులు', en: '2 tons' },
  { tons: 3, te: '3 టన్నులు', en: '3 tons' },
  { tons: 5, te: '5 టన్నులు', en: '5 tons' },
  { tons: 7, te: '7 టన్నులు', en: '7 tons' },
  { tons: 10, te: '10 టన్నులు', en: '10 tons' },
  { tons: 15, te: '15 టన్నులు', en: '15 tons' },
  { tons: 20, te: '20 టన్నులు', en: '20 tons' },
  { tons: 25, te: '25 టన్నులు', en: '25 tons' },
  { tons: 30, te: '30 టన్నులు', en: '30 tons' },
  { tons: 35, te: '35 టన్నులు', en: '35 tons' },
  { tons: 40, te: '40 టన్నులు', en: '40 tons' },
];

/** Readable weight for any stored value, including older free-typed tons. */
export function formatWeight(tons: number | string | null | undefined): string {
  const value = typeof tons === 'string' ? Number(tons) : tons;
  if (value == null || !Number.isFinite(value) || value <= 0) return '';
  const listed = WEIGHT_OPTIONS.find(option => Math.abs(option.tons - value) < 1e-9);
  if (listed) return listed.te;
  if (value < 1) return `${Math.round(value * 1000)} కేజీలు`;
  return `${Number(value.toFixed(2))} టన్నులు`;
}

export const GOODS_NAMES = [
  'బియ్యం బస్తాలు', 'సిమెంట్', 'ఇసుక', 'ఇటుకలు', 'కంకర', 'ఇనుము / స్టీల్', 'పత్తి', 'వడ్లు', 'మొక్కజొన్న', 'కూరగాయలు',
  'పండ్లు', 'ఎరువులు', 'ఇంటి సామాను (షిఫ్టింగ్)', 'ఫర్నిచర్', 'కలప', 'బొగ్గు', 'పశువుల మేత', 'నీళ్ల ట్యాంకర్',
];

export const CAR_NAMES = [
  'Maruti Swift', 'Maruti Swift Dzire', 'Maruti Ertiga', 'Maruti WagonR', 'Maruti Alto', 'Maruti Baleno', 'Maruti Brezza', 'Maruti Eeco',
  'Hyundai i10', 'Hyundai i20', 'Hyundai Creta', 'Hyundai Verna', 'Hyundai Aura',
  'Toyota Innova', 'Toyota Innova Crysta', 'Toyota Etios', 'Toyota Fortuner',
  'Mahindra Bolero', 'Mahindra Scorpio', 'Mahindra XUV700', 'Mahindra Xylo', 'Mahindra Marazzo',
  'Tata Indica', 'Tata Tiago', 'Tata Nexon', 'Tata Punch', 'Tata Sumo',
  'Honda City', 'Honda Amaze', 'Kia Carens', 'Kia Seltos', 'Renault Kwid', 'Renault Triber', 'Tempo Traveller',
];

/** Goods vehicles are chosen by carrying capacity, not by vehicle name. */
export const GOODS_CAPACITY_CATEGORIES = [
  '100 (క్వింటల్)', '500 (క్వింటల్)', '1 ton (1000 kgs)', '2 ton (2000 kgs)',
  '3 ton (3000 kgs)', '5 ton (5000 kgs)', '10 ton (10,000 kgs)', '20 ton (20,000 kgs)',
];

/** Hint in the goods "+ Add Category" box, in the visitor's chosen language. */
export const GOODS_CAPACITY_HINT: Record<string, string> = {
  te: 'మీ సరుకు సామర్థ్యం తెలియజేయండి',
  en: 'Tell us your goods capacity',
  hi: 'अपने माल की क्षमता बताएं',
  mr: 'तुमच्या मालाची क्षमता सांगा',
};
