import React from 'react';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/utils';

interface AmountProps {
  value: number;
  className?: string;
  as?: 'span' | 'p' | 'div';
}

export function Amount({ value, className, as: Tag = 'span' }: AmountProps) {
  const { format } = useMoney();
  return <Tag className={cn(className)}>{format(value)}</Tag>;
}
