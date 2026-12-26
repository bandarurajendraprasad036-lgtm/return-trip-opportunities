import { Link } from '@tanstack/react-router';
import { useAddedCategories } from '@/components/AddCategoryBox';

/** Every service category, right on the home page: a tap opens that category's providers in the area. */
export function HomeServiceCategories() {
  const { data: categories = [], isPending } = useAddedCategories('service-providers');
  if (isPending || !categories.length) return null;
  return <nav aria-label="అన్ని సర్వీస్ కేటగిరీలు" className="flex flex-col gap-2 pt-3">
    <h3 className="text-base font-bold">అన్ని సర్వీసులు · All services</h3>
    <ul className="flex flex-wrap gap-2">
      {categories.map(row => <li key={row.id}>
        <Link to="/bell-board" search={{ section: 'service-providers', category: row.name }} translate="no"
          className="inline-flex min-h-11 items-center rounded-full border-2 border-gold px-4 text-base font-semibold text-foreground hover:bg-gold hover:text-royal focus-visible:outline-2 focus-visible:outline-gold">
          {row.name}
        </Link>
      </li>)}
    </ul>
  </nav>;
}
