import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { mainCategories, useAppCategories } from '@/lib/app-categories';

/** Main categories the admin created (the built-in ones have their own home sections). */
export function CustomCategoryGrid() {
  const { data: rows = [] } = useAppCategories();
  const custom = mainCategories(rows).filter(row => row.visible && !row.builtin_key);
  if (!custom.length) return null;
  return <nav aria-label="మరిన్ని కేటగిరీలు · More categories" className="grid grid-cols-3 gap-2 mt-2">
    {custom.map(row => <Button key={row.id} asChild variant="outline" className="h-auto min-h-20 flex-col gap-1 whitespace-normal px-1 py-2 text-sm">
      <Link to="/categories/$id" params={{ id: row.id }}>
        {row.icon && <span className="text-xl" aria-hidden="true">{row.icon}</span>}
        <span>{row.name_te}</span>
        {row.name_en && <span translate="no" className="text-xs">{row.name_en}</span>}
      </Link>
    </Button>)}
  </nav>;
}
