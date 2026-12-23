import { tonnageOptions } from '@/lib/tonnage';

/** Tonnage buttons that appear as soon as a goods vehicle type is picked. */
export function TonnagePills({ vehicleType, value, disabled, owner, onChange }: {
  vehicleType: string; value: string; disabled?: boolean; owner: boolean; onChange: (tons: string) => void;
}) {
  const options = tonnageOptions(vehicleType);
  if (!options.length) return null;
  return <fieldset className="flex flex-col gap-2">
    <legend className="mb-1 text-base font-medium">{owner ? 'బండి సామర్థ్యం · Tonnage' : 'సరుకు బరువు · Load (Ton)'}</legend>
    <div id="post-tonnage" tabIndex={-1} className="flex flex-wrap gap-2">
      {options.map(option => {
        const selected = Number(value) === option.tons;
        return <button
          key={option.tons}
          type="button"
          aria-pressed={selected}
          disabled={disabled}
          onClick={() => onChange(String(option.tons))}
          className={`min-h-11 rounded-full border-2 px-4 text-base font-bold tabular-nums transition-colors disabled:opacity-50 ${selected ? 'border-gold bg-gold text-success-foreground' : 'border-border bg-card text-card-foreground'}`}
        >{option.label}</button>;
      })}
    </div>
  </fieldset>;
}
