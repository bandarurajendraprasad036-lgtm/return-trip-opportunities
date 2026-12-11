import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** Car model from the shared list, or a new name typed after pressing "+". */
export function CarNamePicker({ value, options, onChange, disabled }: { value: string; options: string[]; onChange: (value: string) => void; disabled?: boolean }) {
  const listed = !value || options.includes(value);
  const [adding, setAdding] = useState(!listed);

  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={adding ? 'car-name-new' : 'car-name'} className="text-base">కారు పేరు · Car name</Label>
      <div className="flex gap-2">
        {adding ? (
          <Input id="car-name-new" className="h-12 text-lg" value={value} maxLength={60} required disabled={disabled} placeholder="కొత్త కారు పేరు · New car name" onChange={event => onChange(event.target.value)} />
        ) : (
          <select id="car-name" className="h-12 w-full rounded-md border bg-card px-3 text-lg" value={value} required disabled={disabled} onChange={event => onChange(event.target.value)}>
            <option value="">ఎంచుకోండి · Choose</option>
            {options.map(name => <option key={name} value={name}>{name}</option>)}
          </select>
        )}
        <Button type="button" variant="outline" className="size-12 shrink-0" disabled={disabled} aria-label={adding ? 'జాబితా నుండి ఎంచుకోండి' : 'కొత్త కారు పేరు జోడించండి'} onClick={() => { setAdding(current => !current); onChange(''); }}>
          {adding ? <X aria-hidden="true" /> : <Plus aria-hidden="true" />}
        </Button>
      </div>
    </div>
  );
}
