import type { CategoryId, L } from './types';

/**
 * "Which one suits me" comparisons. Every cell restates a fact from the 2026 catalogue (see src/data/products.ts);
 * `best` is the situation the catalogue itself recommends the system for. No ratings, prices or invented limits.
 */
export interface CompareColumn {
  id: string;
  label: L;
  type: 'text' | 'yesno';
}
export interface CompareRow {
  productId: string;
  best: L;
  cells: Record<string, L | boolean>;
  /** ids of the needs this product answers */
  needs: string[];
}
export interface Comparison {
  title: L;
  intro: L;
  bestLabel: L;
  needs: { id: string; label: L }[];
  columns: CompareColumn[];
  rows: CompareRow[];
}

const manual: L = { bg: 'Ръчно', en: 'By hand' };
const fixedRoof: L = { bg: 'Неподвижен', en: 'Fixed' };
const louvres: L = { bg: 'Изолирани алуминиеви ламели', en: 'Insulated aluminium louvres' };
const fabric: L = { bg: 'Трислойно Blackout платно', en: 'Three-layer Blackout fabric' };

export const comparisons: Partial<Record<CategoryId, Comparison>> = {
  'bioclimatic-pergolas': {
    title: { bg: 'Кой покрив е за Вас', en: 'Which roof suits you' },
    intro: {
      bg: 'Седемте перголи се различават най-вече по покрива. Изберете какво е важно за Вас и ще останат подходящите.',
      en: 'The seven pergolas differ mainly in their roof. Pick what matters to you and the suitable ones remain.',
    },
    bestLabel: { bg: 'Подходяща, когато', en: 'Right for you when' },
    needs: [
      { id: 'shade', label: { bg: 'Регулируема сянка', en: 'Adjustable shade' } },
      { id: 'sky', label: { bg: 'Открито небе', en: 'Open sky' } },
      { id: 'daylight', label: { bg: 'Светлина и в дъжд', en: 'Daylight in the rain' } },
      { id: 'wind', label: { bg: 'Ветровито място', en: 'A windy spot' } },
      { id: 'static', label: { bg: 'Без движещи се части', en: 'No moving parts' } },
      { id: 'car', label: { bg: 'Навес за кола', en: 'A carport' } },
    ],
    columns: [
      { id: 'roof', label: { bg: 'Покрив', en: 'Roof' }, type: 'text' },
      { id: 'moves', label: { bg: 'Как се отваря', en: 'How it opens' }, type: 'text' },
      { id: 'sky', label: { bg: 'Открито небе', en: 'Open sky' }, type: 'yesno' },
      { id: 'daylight', label: { bg: 'Светлина при затворен покрив', en: 'Daylight when closed' }, type: 'yesno' },
    ],
    rows: [
      {
        productId: 'balance',
        best: { bg: 'искате сами да дозирате слънце, сянка и въздух', en: 'you want to set sun, shade and airflow yourself' },
        cells: { roof: louvres, moves: { bg: 'Ламелите се завъртат от 0° до 120°', en: 'The louvres turn from 0° to 120°' }, sky: false, daylight: false },
        needs: ['shade'],
      },
      {
        productId: 'infinity',
        best: { bg: 'искате и сянка, и покрив, който изчезва изцяло', en: 'you want shade as well as a roof that disappears' },
        cells: {
          roof: louvres,
          moves: { bg: 'Завъртат се от 0° до 120° и се прибират в единия край', en: 'They turn from 0° to 120° and stack at one end' },
          sky: true,
          daylight: false,
        },
        needs: ['shade', 'sky'],
      },
      {
        productId: 'flat',
        best: { bg: 'мястото е ветровито: устоява на пориви до 117 км/ч', en: 'the spot is windy: it withstands gusts of up to 117 km/h' },
        cells: { roof: fabric, moves: { bg: 'Платното се прибира по водачите', en: 'The fabric retracts along its guides' }, sky: true, daylight: false },
        needs: ['sky', 'wind'],
      },
      {
        productId: 'curved',
        best: { bg: 'искате извит силует, който отвежда водата по свода', en: 'you want a curved shape that sheds water along its arch' },
        cells: { roof: fabric, moves: { bg: 'Платното се прибира по извитите водачи', en: 'The fabric retracts along curved guides' }, sky: true, daylight: false },
        needs: ['sky', 'wind'],
      },
      {
        productId: 'automatic-glass-roof',
        best: { bg: 'искате светлина във всяко време и покрив, който се отваря', en: 'you want daylight in any weather and a roof that opens' },
        cells: {
          roof: { bg: 'Закалено и ламинирано стъкло', en: 'Tempered and laminated glass' },
          moves: { bg: 'Стъклените панели се прибират хоризонтално', en: 'The glass panels slide back horizontally' },
          sky: true,
          daylight: true,
        },
        needs: ['sky', 'daylight'],
      },
      {
        productId: 'fixed-glass-roof',
        best: { bg: 'правите зимна градина или веранда за целогодишно ползване', en: 'you are planning a winter garden or veranda for all year' },
        cells: { roof: { bg: 'Прозрачно, тонирано или огледално стъкло', en: 'Clear, tinted or mirrored glass' }, moves: fixedRoof, sky: false, daylight: true },
        needs: ['daylight', 'wind', 'static'],
      },
      {
        productId: 'thermo-panel-roof',
        best: { bg: 'Ви трябва навес за кола или плътна сянка на южна тераса', en: 'you need a carport or solid shade on a south-facing terrace' },
        cells: { roof: { bg: 'Многослойни термопанели', en: 'Multi-layer insulated panels' }, moves: fixedRoof, sky: false, daylight: false },
        needs: ['static', 'car'],
      },
    ],
  },
  'glass-systems': {
    title: { bg: 'Коя система е за Вас', en: 'Which system suits you' },
    intro: {
      bg: 'Разликата е в движението: нагоре с бутон, встрани по релси, като хармоника или панел по панел.',
      en: 'The difference is in how they move: up at the press of a button, sideways on tracks, folding, or panel by panel.',
    },
    bestLabel: { bg: 'Подходяща, когато', en: 'Right for you when' },
    needs: [
      { id: 'pergola', label: { bg: 'За пергола', en: 'For a pergola' } },
      { id: 'button', label: { bg: 'Отваряне без усилие', en: 'Effortless opening' } },
      { id: 'clear', label: { bg: 'Напълно свободен отвор', en: 'A fully clear opening' } },
      { id: 'floor', label: { bg: 'Без водач на пода', en: 'No floor guide' } },
      { id: 'inside', label: { bg: 'Вътрешна преграда', en: 'An indoor partition' } },
      { id: 'entrance', label: { bg: 'Вход на обект', en: 'A shop or office entrance' } },
    ],
    columns: [
      { id: 'moves', label: { bg: 'Движение', en: 'Movement' }, type: 'text' },
      { id: 'drive', label: { bg: 'Управление', en: 'Operation' }, type: 'text' },
      { id: 'open', label: { bg: 'Когато е отворена', en: 'When open' }, type: 'text' },
      { id: 'nofloor', label: { bg: 'Без водач на пода', en: 'No floor guide' }, type: 'yesno' },
    ],
    rows: [
      {
        productId: 'guillotine',
        best: { bg: 'искате парапет и стъклена стена в едно', en: 'you want a balustrade and a glass wall in one' },
        cells: {
          moves: { bg: 'Вертикално, спира във всяко положение', en: 'Vertical, stops in any position' },
          drive: { bg: 'Мотор с дистанционно', en: 'Motor with remote control' },
          open: { bg: 'Панелите се събират при фиксирания – долу или горе', en: 'The panels gather at the fixed one, below or above' },
          nofloor: false,
        },
        needs: ['pergola', 'button'],
      },
      {
        productId: 'dormakaba-es-200',
        best: { bg: 'оформяте вход на магазин, офис или медицински обект', en: 'you are fitting an entrance to a shop, office or clinic' },
        cells: {
          moves: { bg: 'Хоризонтално, автоматично', en: 'Horizontal, automatic' },
          drive: { bg: 'Радарен сензор или крачен бутон', en: 'Radar sensor or foot button' },
          open: { bg: 'Крилата се прибират встрани', en: 'The leaves slide aside' },
          nofloor: false,
        },
        needs: ['button', 'entrance'],
      },
      {
        productId: 'sliding-glass',
        best: { bg: 'затваряте пергола или тераса с широки стъклени стени', en: 'you are closing in a pergola or terrace with wide glass walls' },
        cells: {
          moves: { bg: 'Хоризонтално, по 2, 3 или 4 релси', en: 'Horizontal, on 2, 3 or 4 tracks' },
          drive: manual,
          open: { bg: 'Всички панели се събират от едната страна', en: 'All panels gather on one side' },
          nofloor: false,
        },
        needs: ['pergola'],
      },
      {
        productId: 'compact',
        best: { bg: 'стъклената стена трябва да изчезне, дори покрай завой', en: 'the glass wall has to disappear, even around a corner' },
        cells: {
          moves: { bg: 'Панел по панел, включително през завои', en: 'Panel by panel, around corners too' },
          drive: manual,
          open: { bg: 'Панелите паркират в ниша, зад колона или покрай стена', en: 'The panels park in a niche, behind a post or along a wall' },
          nofloor: true,
        },
        needs: ['clear', 'floor'],
      },
      {
        productId: 'accord',
        best: { bg: 'отваряте и затваряте често и искате да е лесно', en: 'you open and close it often and want it to be easy' },
        cells: {
          moves: { bg: 'Сгъване като хармоника', en: 'Folds like an accordion' },
          drive: manual,
          open: { bg: 'Крилата се подреждат в края на релсата', en: 'The leaves stack at the end of the track' },
          nofloor: true,
        },
        needs: ['clear', 'floor'],
      },
      {
        productId: 'harmonia',
        best: { bg: 'преграждате офис, ресторант или търговска зона', en: 'you are dividing an office, restaurant or retail space' },
        cells: {
          moves: { bg: 'Всеки панел се върти на 360° и се движи по релсата', en: 'Each panel turns 360° and travels along the track' },
          drive: manual,
          open: { bg: 'Панелите се групират в различни зони', en: 'The panels group in different zones' },
          nofloor: true,
        },
        needs: ['floor', 'inside'],
      },
    ],
  },
};
