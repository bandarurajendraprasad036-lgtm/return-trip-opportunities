import guruji from '@/assets/ai-guruji.jpg';
import { setLanguage, useLanguage } from '@/lib/language';
import { GURUJI_LANGUAGES, useGurujiText } from '@/components/horoscope/guruji-text';

/** Language switch (తెలుగు | हिन्दी | English), the Guruji in a golden circle, title and subtitle. */
export function GurujiHeader() {
  const text = useGurujiText();
  const language = useLanguage();
  return <header className="flex flex-col items-center gap-3 text-center">
    <div role="group" aria-label={text.languageLabel} translate="no" className="flex items-center rounded-full border border-gold/60 p-0.5">
      {GURUJI_LANGUAGES.map(option => <button key={option.code} type="button" aria-pressed={language === option.code}
        onClick={() => setLanguage(option.code)}
        className={`min-h-9 rounded-full px-3 text-sm font-bold transition-colors ${language === option.code ? 'bg-gold text-royal' : 'text-foreground hover:bg-muted'}`}>
        {option.label}
      </button>)}
    </div>
    <div className="rounded-full bg-gold p-1 shadow-[0_0_24px_-4px_var(--gold)]">
      <img src={guruji} alt={text.avatarAlt} width={112} height={112} className="size-28 rounded-full border-2 border-royal object-cover" />
    </div>
    <div className="flex flex-col gap-1">
      <h2 className="text-balance font-display text-2xl font-extrabold leading-tight text-gold">{text.title}</h2>
      <p className="text-pretty text-sm leading-relaxed text-muted-foreground">{text.subtitle}</p>
    </div>
  </header>;
}
