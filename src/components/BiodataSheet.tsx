import { forwardRef } from 'react';
import { BIODATA_FORMS, displayValue, filledCustom, visibleValue, type BiodataKind, type BiodataValues } from '@/lib/biodata';
import { translateText, useLanguage } from '@/lib/language';

/**
 * The paper itself: Gayatri One header, the filled details, gayatrione.com footer and a very light centre watermark.
 * Removed boxes never appear here (so never in the PDF); the member's own boxes follow with their own headings.
 */
export const BiodataSheet = forwardRef<HTMLDivElement, { kind: BiodataKind; values: BiodataValues }>(function BiodataSheet({ kind, values }, ref) {
  const language = useLanguage();
  const t = (text: string) => translateText(text, language);
  const form = BIODATA_FORMS[kind];
  const photo = values['photo'];
  const custom = filledCustom(values);
  return <div ref={ref} className="biodata-sheet relative flex flex-col gap-4 overflow-hidden bg-scanner-paper p-6 text-paper-ink">
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
      <span className="-rotate-30 select-none whitespace-nowrap font-serif text-5xl font-bold text-paper-ink opacity-[0.06]" translate="no">gayatrione.com</span>
    </div>
    <header className="relative flex flex-col items-center gap-1 border-b-2 border-paper-accent pb-3 text-center">
      <p className="font-serif text-2xl font-bold text-paper-accent" translate="no">గాయత్రి వన్ (Gayatri One)</p>
      <h2 className="text-lg font-extrabold">{t(form.title)}</h2>
    </header>
    <div className="relative flex flex-col gap-4">
      {photo && <img src={photo} alt={t('ఫోటో')} className="mx-auto h-36 w-28 rounded-md border-2 border-paper-accent object-cover" />}
      {form.sections.map(section => {
        const filled = section.fields.filter(field => visibleValue(values, field.key));
        if (!filled.length) return null;
        return <section key={section.title} className="flex flex-col gap-1.5">
          <h3 className="border-b border-paper-accent pb-1 text-base font-bold text-paper-accent">{t(section.title)}</h3>
          <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-3 gap-y-1 text-sm leading-relaxed">
            {filled.map(field => <div key={field.key} className="contents">
              <dt className="font-bold">{t(field.label)}</dt>
              <dd className="whitespace-pre-line break-words">{displayValue(field.type, visibleValue(values, field.key))}</dd>
            </div>)}
          </dl>
        </section>;
      })}
      {custom.map(field => <section key={field.id} className="flex flex-col gap-1.5">
        {field.title.trim() && <h3 className="border-b border-paper-accent pb-1 text-base font-bold text-paper-accent">{field.title.trim()}</h3>}
        {field.body.trim() && <p className="whitespace-pre-line break-words text-sm leading-relaxed">{field.body.trim()}</p>}
      </section>)}
    </div>
    <footer className="relative mt-auto border-t border-paper-accent pt-2 text-center text-xs font-bold" translate="no">gayatrione.com</footer>
  </div>;
});
