import {
  createLucideIcon,
  Book,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Ellipsis,
  FileHeadphone,
  Headphones,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Search,
  Settings,
  SkipBack,
  SkipForward,
  Square,
  Trash,
  Upload,
  X,
} from 'lucide-react-native';

/**
 * The Settings tab of the mockups: three lines, each with a knob (Lucide's `SlidersHorizontal` has
 * ticks instead). Drawn on Lucide's 24-unit grid, so it takes the same size and stroke.
 */
const SlidersKnobs = createLucideIcon('sliders-knobs', [
  ['path', { d: 'M4 6h8M16 6h4', key: 'top' }],
  ['circle', { cx: '14', cy: '6', r: '2', key: 'top-knob' }],
  ['path', { d: 'M4 12h2M10 12h10', key: 'middle' }],
  ['circle', { cx: '8', cy: '12', r: '2', key: 'middle-knob' }],
  ['path', { d: 'M4 18h11M19 18h1', key: 'bottom' }],
  ['circle', { cx: '17', cy: '18', r: '2', key: 'bottom-knob' }],
]);

/** Lucide icons used by the mockups, under stable app names (kebab-case, like Lucide's own). */
export const icons = {
  book: Book,
  bookmark: Bookmark,
  check: Check,
  'chevron-down': ChevronDown,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  download: Download,
  'file-headphone': FileHeadphone,
  headphones: Headphones,
  moon: Moon,
  'more-horizontal': Ellipsis,
  pause: Pause,
  play: Play,
  plus: Plus,
  'rotate-ccw': RotateCcw,
  'rotate-cw': RotateCw,
  search: Search,
  settings: Settings,
  'skip-back': SkipBack,
  'skip-forward': SkipForward,
  square: Square,
  'sliders-knobs': SlidersKnobs,
  trash: Trash,
  upload: Upload,
  x: X,
} as const;

export type IconName = keyof typeof icons;

/** Playback glyphs are drawn filled in the mockups. */
export const FILLED_BY_DEFAULT: ReadonlySet<IconName> = new Set<IconName>([
  'play',
  'pause',
]);
