import { X } from 'lucide-react';
import { normalizeCategory, type CategoryOption } from '@/lib/account-roles';
import { MAX_PROFILE_CATEGORIES } from '@/lib/profile-options';

const optionText = (option: CategoryOption) => (option.te === option.en ? option.te : `${option.te} / ${option.en}`);

/** More categories after the main one (up to 5 in total); saved together in `account_programs.categories`. */
export function ExtraCategories({ options, main, selected, onChange }: {
  options: readonly CategoryOption[];
  main: string;
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const taken = new Set([main, ...selected].map(normalizeCategory));
  const available = options.filter(option => !taken.has(normalizeCategory(option.value)));
  const full = selected.length >= MAX_PROFILE_CATEGORIES - 1;
  const labelFor = (value: string) => {
    const option = options.find(item => normalizeCategory(item.value) === normalizeCategory(value));
    return option ? optionText(option) : value;
  };

  return (
    <div className="flex flex-col gap-2">
      {selected.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="ఇంకా ఎంచుకున్న విభాగాలు">
          {selected.map(value => (
            <li key={value} className="flex items-center gap-1 rounded-full border bg-card py-1 pl-3 pr-1 text-sm" translate="no">
              {labelFor(value)}
              <button
                type="button"
                className="flex size-8 items-center justify-center rounded-full hover:bg-muted"
                aria-label={`${labelFor(value)} తీసేయండి`}
                onClick={() => onChange(selected.filter(item => item !== value))}
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <label className="sr-only" htmlFor="account-extra-category">ఇంకో విభాగం జోడించండి</label>
      <select
        id="account-extra-category"
        className="h-11 w-full rounded-md border border-dashed bg-card px-3 text-sm"
        value=""
        disabled={!main.trim() || full || available.length === 0}
        onChange={event => {
          if (event.target.value) onChange([...selected, event.target.value]);
        }}
      >
        <option value="">
          {!main.trim() ? 'ముందు పై విభాగం ఎంచుకోండి' : full ? `గరిష్టం ${MAX_PROFILE_CATEGORIES} విభాగాలు` : '+ ఇంకో విభాగం జోడించండి (ఐచ్ఛికం) · Add another'}
        </option>
        {available.map(option => (
          <option translate="no" key={option.value} value={option.value}>
            {optionText(option)}
          </option>
        ))}
      </select>
    </div>
  );
}
