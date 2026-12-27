import { createFileRoute } from '@tanstack/react-router';
import { AppShell } from '@/components/AppShell';
import { BiodataBuilder } from '@/components/BiodataBuilder';

export const Route = createFileRoute('/biodata')({
  head: () => ({
    meta: [
      { title: 'ఉచిత పెళ్లి / జాబ్ బయోడేటా — గాయత్రి వన్ · Gayatri One' },
      { name: 'description', content: 'Free marriage biodata and job resume maker in any Indian language. Saved on your phone, edit any time, download PDF, print or share on WhatsApp.' },
      { property: 'og:title', content: 'ఉచిత పెళ్లి / జాబ్ బయోడేటా — Gayatri One' },
      { property: 'og:description', content: 'Free marriage biodata and resume maker: PDF, print and WhatsApp share.' },
      { property: 'og:type', content: 'website' },
    ],
  }),
  component: BiodataPage,
});

function BiodataPage() {
  return <AppShell>
    <section className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-balance text-2xl font-extrabold text-gold">పెళ్లి / జాబ్ బయోడేటా <span className="align-middle text-sm font-bold text-primary">ఉచితం</span></h1>
        <p className="text-pretty text-sm leading-relaxed text-muted-foreground">నింపి, సేవ్ చేసి, PDF గా డౌన్‌లోడ్ చేయండి, ప్రింట్ తీయండి లేదా వాట్సాప్‌లో పంపండి.</p>
      </div>
      <BiodataBuilder />
    </section>
  </AppShell>;
}
