import { ArrowDownLeft, ArrowRight, ArrowUpRight, BookOpen, Check, ClipboardCheck, Globe2, House, Mic, Search, SlidersHorizontal, Square } from 'lucide-react';

const icons = {home: House, accounts: BookOpen, voice: Mic, settings: SlidersHorizontal,
  review: ClipboardCheck, arrow: ArrowRight, globe: Globe2, incoming: ArrowDownLeft, outgoing: ArrowUpRight,
  search: Search, check: Check, stop: Square};

export function Icon({name}: {name: keyof typeof icons}) {
  const Glyph = icons[name];
  return <Glyph className="icon" aria-hidden="true" />;
}
