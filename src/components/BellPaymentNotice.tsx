import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Prime99Payment } from '@/components/Prime99Payment';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { toast } from 'sonner';
import { Share2, MessageCircle, Plus, Bell, Award } from 'lucide-react';

export const GAYATRI_PLANS = {
  amount: 349,
  validityDays: 90,
  validityLabel: '3 నెలలు',
  freeRules: [
    'చూడడం అందరికీ ఫ్రీ, చాటింగ్ ఎవరికైనా ఫ్రీ — రియల్-టైమ్‌లో ఎవరు చాట్ చేసినా ఇద్దరి స్క్రీన్ పైన వెంటనే డిస్ప్లే అవుతుంది.',
    'ఫ్రీగా చాట్ చేయాలన్నా లేదా గంట (Bell) కొట్టాలన్నా: మీకు తెలిసిన ప్లంబర్, ఎలక్ట్రిషియన్, డ్రైవర్ లేదా మీ స్నేహితుడు (Friend - Student/General) వంటి 5 మంది నంబర్లు యాడ్ చేయాలి — మీరు యాడ్ చేసిన వెంటనే (మేము చూడకపోయినా) మీ పోస్ట్ & గంట ఆటోమేటిక్‌గా యాక్టివ్ అవుతాయి.',
    'లేదా మీ WhatsApp స్టేటస్‌లో పెట్టుకోవడంతో పాటు 4 WhatsApp గ్రూపులలో షేర్ చేసి, ఆ షేర్లను "Chat with Admin" లో షేర్ చేయాలి.',
    '5 మందిని యాడ్ చేస్తే 1 రోజు పూర్తి Prime Membership (Swiggy Bell సౌండ్, 1 ఫ్రీ పోస్ట్, అన్ని లొకేషన్లు, Direct Call/Video Call) ఉచితంగా లభిస్తుంది.',
  ],
  pro349Benefits: [
    'చూడడం ఫ్రీ, చాట్ ఫ్రీ — అప్పటికప్పుడు చాట్ డిస్ప్లే అవుతుంది.',
    'పోస్ట్ చేస్తే అప్పటికప్పుడు పోస్ట్ అవుతుంది (డిలే లేదు).',
    'Bell కొట్టొచ్చు, అప్పటికప్పుడు తెలుస్తుంది.',
    'పేరు, ఫోటో, మొబైల్ నంబర్ డిస్ప్లే + Voice Call, Video Call చేయొచ్చు.',
    'స్క్రీన్ నోటిఫికేషన్‌తో పాటు Swiggy Bell టైప్ నోటిఫికేషన్ + Live Location వస్తుంది.',
  ],
  pro749Benefits: [
    'రిటర్న్ ట్రిప్స్ ఎక్కువగా ₹749/- ప్యాకేజీ వాళ్లకే వస్తాయి!',
    'Live Route Map & మధ్యలో ఊర్ల ఆటో-మ్యాచింగ్: ఉదాహరణకు బండి వైజాగ్ నుండి మంచిర్యాల వస్తుంటే — మధ్యలో ఉండే అనకాపల్లి, రాజమండ్రి, ఖమ్మం, వరంగల్, కరీంనగర్ లేదా ఆ దారిలో ఉండే ఏ చిన్న ఊరి నుండి బండి కావాలని అడిగినా వెంటనే ఆటోమేటిక్ నోటిఫికేషన్ అందుతుంది.',
    '₹749/- లో జాయిన్ అయిన కొందరు యాక్టివ్ మెంబర్స్‌కు మా పబ్లిక్ యాడ్స్ & అడ్వర్టైజ్‌మెంట్లలో మీరు కనబడే అవకాశం ఉంటుంది.',
    '₹349/- ప్లాన్‌లోని అన్ని ప్రయోజనాలు (అప్పటికప్పుడు పోస్ట్, Direct Call & Video Call, Swiggy Bell, Live Location) ఇందులో ఉంటాయి.',
  ],
};

type ContactRow = { town: string; service: string; mobile: string };

export function BellPaymentNotice({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reminderDay?: 1 | 2 | 3;
}) {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [selectedPlan, setSelectedPlan] = useState<'FREE' | 'PRO_349' | 'PRO_749'>('FREE');
  const [rows, setRows] = useState<ContactRow[]>([
    { town: '', service: 'స్నేహితుడు / Friend (Student / General)', mobile: '' },
    { town: '', service: '', mobile: '' },
    { town: '', service: '', mobile: '' },
    { town: '', service: '', mobile: '' },
    { town: '', service: '', mobile: '' },
  ]);
  const [busy, setBusy] = useState(false);

  const { data: rotatingCats = [] } = useQuery({
    queryKey: ['rotating-10-categories'],
    enabled: open,
    queryFn: async () => {
      const res = await supabase.rpc('get_rotating_10_categories');
      if (res.error) return [];
      return (res.data ?? []) as { id: string; name: string; is_rare: boolean }[];
    },
  });

  const profileData = (me?.profile ?? {}) as Record<string, any>;
  const currentPoints = Number(profileData.bell_points ?? 0);

  const validCount = rows.filter((r) => /^[6-9]\d{9}$/.test(r.mobile.trim())).length;

  const rankText =
    validCount >= 15
      ? '🏆 బంపర్! అద్భుతమైన సహకారం!'
      : validCount >= 10
        ? '🎉 చాలా సంతోషం! మీరు 10 కి 10 పూర్తి చేశారు — సూపర్ ర్యాంక్!'
        : validCount >= 5
          ? '⭐ వెరీ గుడ్! మీరు మంచి ర్యాంకులో ఉన్నారు!'
          : '';

  const shareOnWhatsApp = () => {
    const text = encodeURIComponent(
      'గాయత్రి వన్ (Gayatri One) — మన ఊరు, మన బండి, మన పని! ఉద్యోగాలు, సర్వీసులు & రిటర్న్ వాహనాల కోసం ఇప్పుడే చూడండి: https://gayatrione.com'
    );
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  const shareWithAdmin = () => {
    const text = encodeURIComponent(
      `నమస్కారం అడ్మిన్! నేను గాయత్రి వన్ పోస్ట్‌ను నా WhatsApp స్టేటస్‌లో పెట్టుకుని 4 గ్రూపులకు షేర్ చేశాను. నా మొబైల్ నంబర్: ${profileData.phone || ''}`
    );
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  const submitNumbers = async () => {
    if (validCount < 5) {
      toast.error('కనీసం 5 మంది 10 అంకెల మొబైల్ నంబర్లు ఇవ్వండి');
      return;
    }
    setBusy(true);
    try {
      const res = await supabase.rpc('submit_provider_contacts', {
        _rows: rows.filter((r) => r.mobile.trim().length >= 8),
      });
      if (res.error) throw res.error;
      const result = res.data as { added?: number; earned_points?: number; total_points?: number };
      await qc.invalidateQueries();
      toast.success(
        validCount >= 10
          ? `🎉 చాలా సంతోషం! 10/10 పూర్తి చేశారు! మీకు ${result?.earned_points ?? 2} పాయింట్లు జమ అయ్యాయి & 1 రోజు ఫ్రీ Prime యాక్టివ్ అయింది!`
          : `⭐ వెరీ గుడ్! మీ ${validCount} నంబర్లు జమ అయ్యాయి. మీ గంట & పోస్ట్ ఆటోమేటిక్‌గా యాక్టివ్ అయ్యాయి!`
      );
      onOpenChange(false);
    } catch {
      toast.error('నమోదు కాలేదు; దయచేసి మళ్లీ ప్రయత్నించండి');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88svh] overflow-y-auto space-y-4">
        <DialogTitle className="text-xl font-bold leading-relaxed">
          మెంబర్‌షిప్ & ఉచిత గంట యాక్టివేషన్
        </DialogTitle>
        <DialogDescription className="text-xs text-muted-foreground">
          చూడడం & చాటింగ్ అందరికీ ఫ్రీ — మీ అవసరానికి తగ్గ ఆప్షన్ ఎంచుకోండి.
        </DialogDescription>

        <div className="flex items-center justify-between rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs font-bold">
          <span className="flex items-center gap-1">
            <Bell className="size-4 text-primary" /> మీ పాయింట్లు: {currentPoints}
          </span>
          <span>ఈ నెలలో ఇంకా {currentPoints} సార్లు ఉచిత గంట వినియోగించుకోవచ్చు</span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <Button
            type="button"
            variant={selectedPlan === 'FREE' ? 'default' : 'outline'}
            className="h-auto py-2 text-xs font-bold"
            onClick={() => setSelectedPlan('FREE')}
          >
            1. FREE (5 నంబర్లు / షేర్)
          </Button>
          <Button
            type="button"
            variant={selectedPlan === 'PRO_349' ? 'default' : 'outline'}
            className="h-auto py-2 text-xs font-bold"
            onClick={() => setSelectedPlan('PRO_349')}
          >
            2. ₹349/- (3 నెలలు)
          </Button>
          <Button
            type="button"
            variant={selectedPlan === 'PRO_749' ? 'default' : 'outline'}
            className="h-auto border-amber-500 py-2 text-xs font-bold"
            onClick={() => setSelectedPlan('PRO_749')}
          >
            3. ₹749/- (మ్యాప్ + ట్రిప్స్)
          </Button>
        </div>

        {selectedPlan === 'FREE' && (
          <div className="space-y-3">
            <div className="space-y-2 rounded-lg border border-emerald-300 bg-emerald-50/70 p-3 text-xs">
              <p className="font-bold text-emerald-950">
                ఆప్షన్ A: WhatsApp స్టేటస్ + 4 గ్రూపులకు షేర్ చేయండి
              </p>
              <p>
                మీ WhatsApp స్టేటస్‌లో పెట్టుకోవడంతో పాటు మరో 4 గ్రూపులలో షేర్ చేసి, ఆ షేర్లను <b>Chat with Admin</b> లో షేర్ చేయండి.
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Button type="button" size="sm" variant="outline" onClick={shareOnWhatsApp}>
                  <Share2 className="mr-1 size-3.5" /> 4 గ్రూపులకు షేర్
                </Button>
                <Button type="button" size="sm" onClick={shareWithAdmin}>
                  <MessageCircle className="mr-1 size-3.5" /> Chat with Admin లో షేర్
                </Button>
              </div>
            </div>

            <div className="space-y-2.5 rounded-lg border p-3">
              <p className="text-sm font-bold">
                ఆప్షన్ B: ఈ 10 రకాల పనుల వారిలో మీకు తెలిసిన 5 మంది నంబర్లు ఇవ్వండి
              </p>
              <p className="text-xs text-muted-foreground">
                5 మందిని యాడ్ చేస్తే <b>1 రోజు పూర్తి Prime Membership</b> (Swiggy Bell సౌండ్, 1 ఫ్రీ పోస్ట్, అన్ని లొకేషన్లు, Direct Call & Video Call) ఉచితం! ప్రతి 5 నంబర్లకు 1 పాయింట్ చొప్పున <b>1 నెల (30 రోజులు)</b> వినియోగించుకోవచ్చు.
              </p>

              {rotatingCats.length > 0 && (
                <div className="flex flex-wrap gap-1 rounded bg-muted/50 p-2">
                  {rotatingCats.map((c) => (
                    <span
                      key={c.id}
                      className="rounded-full border bg-background px-2 py-0.5 text-[11px] font-medium"
                    >
                      {c.name}
                    </span>
                  ))}
                </div>
              )}

              <p className="rounded border border-amber-200 bg-amber-50 p-2 text-[11px] font-medium text-amber-900">
                ⚠️ గమనిక: జెన్యూన్ నంబర్లు యాడ్ చేస్తేనే ఇది వర్తిస్తుంది. మేము చెక్ చేస్తాము కాబట్టి ఫేక్ నంబర్లు ఇస్తే భవిష్యత్తులో మీ నంబర్‌ను బ్లాక్ చేయడం జరుగుతుంది.
              </p>

              {rankText && (
                <p className="flex items-center gap-1 rounded bg-green-100 p-2 text-xs font-bold text-green-900">
                  <Award className="size-4 shrink-0" /> {rankText}
                </p>
              )}

              <div className="space-y-2">
                {rows.map((r, i) => (
                  <div key={i} className="grid grid-cols-1 gap-2 rounded border p-2 sm:grid-cols-[1fr_1fr_1.2fr]">
                    <Input
                      aria-label={`ఓరి పేరు ${i + 1}`}
                      placeholder="ఊరి పేరు / Town"
                      value={r.town}
                      maxLength={80}
                      onChange={(event) => {
                        setRows((old) => old.map((row, index) =>
                          index === i ? { ...row, town: event.target.value } : row
                        ));
                      }}
                    />
                    <Input
                      aria-label={`సేవ ${i + 1}`}
                      placeholder="పని / Service"
                      value={r.service}
                      maxLength={100}
                      onChange={(event) => {
                        setRows((old) => old.map((row, index) =>
                          index === i ? { ...row, service: event.target.value } : row
                        ));
                      }}
                    />
                    <Input
                      aria-label={`మొబైల్ ${i + 1}`}
                      inputMode="numeric"
                      placeholder="10 అంకెల మొబైల్"
                      value={r.mobile}
                      maxLength={10}
                      onChange={(event) => {
                        setRows((old) => old.map((row, index) =>
                          index === i
                            ? { ...row, mobile: event.target.value.replace(/\D/g, '').slice(0, 10) }
                            : row
                        ));
                      }}
                    />
                  </div>
                ))}
              </div>

              <Button
                type="button"
                className="w-full"
                disabled={busy || validCount < 5}
                onClick={() => void submitNumbers()}
              >
                <Plus className="mr-1 size-4" />
                నంబర్లు జమ చేయండి · Submit
              </Button>
            </div>
          </div>
          )}

          {selectedPlan !== 'FREE' && (
            <Prime99Payment bellPayment userCategory={profileData.category} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
