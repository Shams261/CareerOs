import { cn } from '@/lib/utils';
import { markClass } from '@/lib/mark';
import {
  AtSign,
  Boxes,
  BookOpen,
  Briefcase,
  Circle,
  Code2,
  Dumbbell,
  Home,
  MessagesSquare,
  Monitor,
} from 'lucide-react';
import { categoryKey } from '@/lib/categories';
import { CATEGORY_ICON } from '@/components/ui/classes';

const icons = {
  DSA: Code2,
  SYSTEM_DESIGN: Boxes,
  TECHNICAL: BookOpen,
  JOB_SEARCH: Briefcase,
  LINKEDIN: AtSign,
  GYM: Dumbbell,
  WORK: Monitor,
  PERSONAL: Home,
  INTERVIEW: MessagesSquare,
} as const;

/** A small glyph per block category so a day scans without reading. Decorative only. */
export function CategoryIcon({
  category,
  size = 14,
  mark,
}: {
  category: string;
  size?: number;
  /** The goal's name: its mark takes the goal's own colour (WI-183). */
  mark?: string;
}) {
  const Icon = icons[categoryKey(category) as keyof typeof icons] ?? Circle;
  return (
    <Icon
      size={size}
      aria-hidden="true"
      className={cn(CATEGORY_ICON, mark && markClass(mark))}
      data-ui="category-icon"
    />
  );
}
