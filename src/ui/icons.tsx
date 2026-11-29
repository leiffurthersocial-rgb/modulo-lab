import { Calendar, Hash, Tag, Type, User } from 'lucide-react';
import type { VariableType } from '@/model/types';

export function TypeIcon({ type, size = 13 }: { type: VariableType | 'subject'; size?: number }) {
  const props = { size, strokeWidth: 1.75, 'aria-hidden': true as const };
  switch (type) {
    case 'number':
      return <Hash {...props} />;
    case 'category':
      return <Tag {...props} />;
    case 'text':
      return <Type {...props} />;
    case 'date':
      return <Calendar {...props} />;
    default:
      return <User {...props} />;
  }
}

export const TYPE_LABEL: Record<VariableType, string> = {
  number: 'Number',
  category: 'Category',
  text: 'Text',
  date: 'Date',
};

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const MOD = isMac ? '⌘' : 'Ctrl';
export const ALT = isMac ? '⌥' : 'Alt+';
