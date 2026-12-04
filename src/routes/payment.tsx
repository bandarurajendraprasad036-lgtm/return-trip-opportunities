import { createFileRoute } from '@tanstack/react-router';
import { AppShell } from '@/components/AppShell';
import { Prime99Payment } from '@/components/Prime99Payment';
import { PaymentScanner } from '@/components/PaymentScanner';
import { GoogleSignIn } from '@/components/GoogleSignIn';
import { useMe } from '@/lib/session';

export const Route = createFileRoute('/payment')({
  head: () => ({
    meta: [
      { title: 'మెంబర్‌షిప్ ప్లాన్‌లు & నియమాలు — గాయత్రి వన్' },
      {
        name: 'description',
        content:
          'FREE ప్లాన్, ₹349 ప్లాన్, ₹649 (3 నెలలు) ప్లాన్ వివరాలు, జాబ్ సీకర్స్ (100% ఉచితం), వ్యాపారస్తులు మరియు ప్లంబర్/బ్రౌజ్ నియమాలు — గాయత్రి వన్.',
      },
      { property: 'og:title', content: 'గాయత్రి వన్ — మెంబర్‌షిప్ ప్లాన్‌లు' },
      {
        property: 'og:description',
        content:
          'FREE, ₹349 మరియు ₹649 (3 నెలలు) ప్లాన్‌లతో పాటు జాబ్ సీకర్స్, వ్యాపారస్తులు మరియు ప్లంబర్/బ్రౌజ్ నియమాలు.',
      },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: Payment,
});

function Payment() {
  const { data: me, isPending } = useMe();

  return (
    <AppShell>
      <section className="space-y-6 p-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold">చందా వివరాలు &amp; మెంబర్‌షిప్ ప్లాన్‌లు</h1>
          <p className="text-sm text-muted-foreground">
            జస్ట్ చూడటం (Browse/View) అందరికీ ఉచితం. ప్లంబర్లు / ఇతర సేవలు ఆప్షన్స్ కోరకపోతే ప్లాన్ అవసరం లేదు.
          </p>
        </div>

        {/* రోల్ నియమాలు */}
        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-lg border p-4 space-y-1">
            <h2 className="font-semibold">జాబ్ సీకర్స్ (అన్-ఎంప్లాయ్)</h2>
            <p className="text-sm">
              100% ఉచితం — ఫ్రీ Voice Call మరియు Video Call సదుపాయం ఉంటుంది.
            </p>
          </div>

          <div className="rounded-lg border p-4 space-y-1">
            <h2 className="font-semibold">వ్యాపారస్తులు</h2>
            <p className="text-sm">
              జాబ్ పోస్టింగ్ పూర్తిగా ఉచితం. రిటర్న్ వెహికల్స్ / ట్రిప్ ఫీచర్లకు ప్లాన్ &amp; ట్రాకింగ్ నియమాలు వర్తిస్తాయి.
            </p>
          </div>

          <div className="rounded-lg border p-4 space-y-1">
            <h2 className="font-semibold">బ్రౌజ్ &amp; ప్లంబర్లు / ఇతరులు</h2>
            <p className="text-sm">
              చూడటం అందరికీ ఉచితం. ప్లంబర్లు లేదా ఇతరులు అదనపు ఆప్షన్స్ కోరకపోతే ఎలాంటి ప్లాన్ అవసరం లేదు.
            </p>
          </div>
        </div>

        {/* ప్లాన్ వివరాలు */}
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-lg border p-4 space-y-2">
            <h2 className="text-lg font-bold">FREE ప్లాన్</h2>
            <ul className="list-disc pl-5 text-sm space-y-1">
              <li>బెల్ అందరికీ కనిపిస్తుంది</li>
              <li>నోటిఫికేషన్ 2 గంటల ఆలస్యంతో వస్తుంది</li>
              <li>పేరు, ఫోటో, నెంబర్ హైడ్ (దాచి ఉంచబడతాయి)</li>
              <li>కాల్స్ (Voice / Video) మరియు లైవ్ లొకేషన్ లేవు</li>
              <li>నెలకు గరిష్టంగా 10 చాట్ మెసేజ్‌లు మాత్రమే</li>
            </ul>
          </div>

          <div className="rounded-lg border p-4 space-y-2">
            <h2 className="text-lg font-bold">₹349 ప్లాన్</h2>
            <ul className="list-disc pl-5 text-sm space-y-1">
              <li>బెల్ అందరికీ కనిపిస్తుంది</li>
              <li>వెంటనే స్క్రీన్ నోటిఫికేషన్ మాత్రమే (Swiggy Bell లేదు)</li>
              <li>పేరు, ఫోటో, నెంబర్ కనిపిస్తాయి</li>
              <li>చాట్, Voice Call మరియు Video Call అందుబాటులో ఉంటాయి</li>
              <li>లైవ్ లొకేషన్ లేదు</li>
            </ul>
          </div>

          <div className="rounded-lg border p-4 space-y-2">
            <h2 className="text-lg font-bold">₹649 ప్లాన్ (3 నెలలు)</h2>
            <ul className="list-disc pl-5 text-sm space-y-1">
              <li>బెల్ అందరికీ కనిపిస్తుంది</li>
              <li>వెంటనే స్క్రీన్ + Swiggy Bell నోటిఫికేషన్</li>
              <li>పేరు, ఫోటో, నెంబర్ కనిపిస్తాయి</li>
              <li>చాట్ / Live Chat, Voice Call మరియు Video Call అందుబాటులో ఉంటాయి</li>
              <li>పూర్తి Live Location &amp; ట్రిప్ ట్రాకింగ్ సదుపాయం</li>
            </ul>
          </div>
        </div>

        {isPending ? (
          <p>వివరాలు వస్తున్నాయి…</p>
        ) : (
          <>
            <Prime99Payment />
            <PaymentScanner />
            {!me && <GoogleSignIn returnTo="/payment" />}
          </>
        )}
      </section>
    </AppShell>
  );
        }
