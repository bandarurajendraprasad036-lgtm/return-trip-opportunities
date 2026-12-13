import { useLayoutEffect, useRef, type ComponentProps } from 'react';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

/** A textarea that grows with its text, so long Telugu paragraphs are never clipped while editing. */
export function AutoGrowTextarea({ className, value, ...props }: ComponentProps<'textarea'>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  return <Textarea ref={ref} value={value} rows={2} className={cn('resize-none overflow-hidden text-base leading-relaxed', className)} {...props} />;
}
