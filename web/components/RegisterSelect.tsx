import type { ComponentProps } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Icon } from './Icon';

type Option = {value: string; label: string; lang?: string};

export function RegisterSelect({id, labelId, options, globe, placeholder, ...props}: ComponentProps<typeof Select> & {
  id: string;
  labelId: string;
  options: Option[];
  globe?: boolean;
  placeholder?: string;
}) {
  return (
    <Select {...props}>
      <SelectTrigger id={id} aria-labelledby={labelId} className="min-h-11 w-full bg-card shadow-none">
        <span className="select-current">
          {globe && <Icon name="globe" />}
          <SelectValue placeholder={placeholder} />
        </span>
      </SelectTrigger>
      <SelectContent position="popper" align="start" sideOffset={6} className="register-menu">
        {options.map(({value, label, lang}) => <SelectItem key={value} value={value} lang={lang}>{label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
