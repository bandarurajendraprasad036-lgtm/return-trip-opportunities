import { Link } from "@tanstack/react-router";
import { formatWeight } from '@/lib/load-options';
import { SignedImg } from '@/components/SignedImg';
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Send, ImagePlus, Plus, X, Phone, Bell, Globe } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMe } from "@/lib/session";
import { useServerFn } from "@tanstack/react-start";
import { sendSupportMessage } from "@/lib/support.functions";
import { PostEvidence } from '@/components/PostEvidence';
import { sendChatEntry, viewChatImage } from '@/lib/chat-upload.functions';
import { DeleteChatItems } from '@/components/DeleteChatItems';
import { CHAT_IMAGE_LIMIT, chatEntrySchema } from '@/lib/chat-rules';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { hidePaymentEvidence } from '@/lib/payment-status';
import { toast } from 'sonner';
import { paymentUtr } from '@/lib/november-profile';
import { AboutVideos } from '@/components/AboutVideos';
import { BellPaymentNotice } from '@/components/BellPaymentNotice';
import { ringChat } from '@/lib/chat-bell';
import { bellErrorMessage } from '@/lib/bell-request';
import { CallButtons } from '@/components/CallManager';
import { ResponsibilityNotice } from '@/components/ResponsibilityNotice';
import { bellDateTime } from '@/lib/bell-details';
import { usePrime99 } from '@/lib/prime99';
import { AdminSaveAskedNumber } from '@/components/AdminSaveAskedNumber';
import { ADMIN_CHAT_WARNING, WRONG_QUESTION_REPLY, isWrongQuestion } from '@/lib/wrong-question';
import { PeerTripLink } from '@/components/LiveTracking';
import { pickPhoneContact } from '@/components/GiveNumberForm';
import { ADMIN_ASK_PLACEHOLDER, adminAskNote, readAdminAsk } from '@/lib/admin-ask';

function detectTargetLangFromLocation(loc: string): { code: string; label: string } {
  const l = loc.toLowerCase();
  if (/(maharashtra|mumbai|pune|nagpur|nashik|aurangabad|thane|chandrapur|gadchiroli|nanded)/.test(l)) {
    return { code: 'mr', label: 'मराठी (Marathi)' };
  }
  if (/(odisha|orissa|bhubaneswar|cuttack|rourkela|berhampur|sambalpur)/.test(l)) {
    return { code: 'or', label: 'ଓଡ଼ିଆ (Odia)' };
  }
  if (/(karnataka|bengaluru|bangalore|mysuru|hubli|mangaluru|belagavi|kalaburagi)/.test(l)) {
    return { code: 'kn', label: 'ಕನ್ನಡ (Kannada)' };
  }
  if (/(tamil nadu|chennai|coimbatore|madurai|salem|tiruchirappalli)/.test(l)) {
    return { code: 'ta', label: 'தமிழ் (Tamil)' };
  }
  if (/(delhi|uttar pradesh|madhya pradesh|bihar|rajasthan|gujarat|haryana|punjab|chhattisgarh|jharkhand)/.test(l)) {
    return { code: 'hi', label: 'हिंदी (Hindi)' };
  }
  return { code: 'te', label: 'తెలుగు (Telugu)' };
}

async function translateChatText(text: string, targetLang: string): Promise<string> {
  if (!text.trim()) return text;
  try {
    const base = 'https://googleapis.com';
    const res = await fetch(`${base}?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`);
    const json = await res.json();
    const translated = (json?.[0] || []).map((item: unknown[]) => item[0]).join('');
    return translated || text;
  } catch {
    return text;
  }
}

export function DashboardChat({ userId, postId }: { userId: string; postId?: string | undefined }) {
  const { data: me } = useMe();
  const { data: packageAccess } = usePrime99(me?.id);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const bottom = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState("");
  const [phoneConsent, setPhoneConsent] = useState(false);
  const [phone, setPhone] = useState('');
  const [image, setImage] = useState<File | null>(null);

  const [imageUrl, setImageUrl] = useState('');
  const [translatedIncoming, setTranslatedIncoming] = useState<Record<string, string>>({});
  const fileInput = useRef<HTMLInputElement>(null);
  const sendEntry = useServerFn(sendChatEntry);
  const showImage = useServerFn(viewChatImage);

  const hasMultiLang749 = Boolean(me?.isAdmin || (packageAccess?.active && packageAccess?.bell_active));

  const { data: adminId } = useQuery({
    queryKey: ['support-admin-id'],
    queryFn: async () => {
      const result = await supabase.rpc('support_admin_id');
      if (result.error) throw result.error;
      return result.data;
    },
  });

  // A member's chat with the admin is for sending the number they were asked for: a fixed note, and the + button
  // opens only the phone's contacts (never the gallery).
  const numberChat = !!adminId && userId === adminId && !me?.isAdmin;
  const [askLabel] = useState(readAdminAsk);
  const pickContact = async () => {
    const picked = await pickPhoneContact();
    if (picked === 'unsupported') { toast.info('ఈ ఫోన్‌లో కాంటాక్ట్స్ తెరవడం కుదరదు. పేరు, నంబర్ ఇక్కడే టైప్ చేయండి'); return; }
    if (!picked) return;
    setText(current => [current.trim(), [picked.name, picked.phone].filter(Boolean).join(' - ')].filter(Boolean).join('\n').slice(0, 1000));
  };

  const { data: chatAllowed } = useQuery({
    queryKey: ['chat-allowed', me?.id, userId, postId],
    enabled: !!me,
    refetchInterval: 5000,
    queryFn: async () => {
      const result = await supabase.rpc('can_post_chat', { ...(postId ? { _post: postId } : {}), _other: userId });
      if (result.error) throw result.error;
      return result.data;
    },
  });

  const { data: contactAllowed } = useQuery({
    queryKey: ['service-chat-open', me?.id, userId],
    enabled: !!me && !!chatAllowed,
    refetchInterval: 5000,
    queryFn: async () => {
      const result = await supabase.rpc('open_service_chat', { _other: userId });
      if (result.error) throw result.error;
      return result.data;
    },
  });

  const { data: contextPost } = useQuery({
    queryKey: ["chat-post", postId],
    enabled: !!postId,
    queryFn: async () => {
      if (!postId) return null;
      const { data, error } = await supabase
        .from("posts")
        .select("id,title,module,from_place,to_place,trip_date,vehicle_type,capacity_tons,location")
        .eq("id", postId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const { data: peer } = useQuery({
    queryKey: ['chat-peer', me?.id, userId],
    enabled: !!me && userId !== me?.id,
    queryFn: async () => {
      const result = await supabase.rpc('chat_peer_identity', { _other: userId });
      if (result.error) return null;
      return result.data?.[0] ?? null;
    },
    refetchInterval: 5000,
  });

  const { data: peerProfile } = useQuery({
    queryKey: ['chat-peer-loc', userId],
    enabled: !!userId && userId !== adminId,
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('location').eq('id', userId).maybeSingle();
      return data;
    },
  });

  const peerDigits = (peer?.phone ?? '').replace(/\D/g, '').slice(-10);
  const peerName = peer?.full_name.trim() || peerDigits;
  const targetLang = detectTargetLangFromLocation(peerProfile?.location || contextPost?.location || '');

  const key = ["chat", userId, postId];
  const { data: msgs = [] } = useQuery({
    queryKey: [...key, adminId],
    enabled: !!me && adminId !== undefined,
    refetchInterval: 5000,
    queryFn: async () => {
      if (!me) return [];
      const { data, error } = await supabase.rpc('list_chat_messages', { _other: userId, ...(postId ? { _post: postId } : {}) });
      if (error) throw error;
      return [...data].reverse();
    },
  });

  useEffect(() => {
    if (!hasMultiLang749 || !me || msgs.length === 0) return;
    let cancelled = false;
    (async () => {
      for (const m of msgs) {
        if (m.sender_id !== me.id && m.body && !translatedIncoming[m.id] && !/[\u0C00-\u0C7F]/.test(m.body)) {
          const teText = await translateChatText(m.body, 'te');
          if (!cancelled && teText && teText !== m.body) {
            setTranslatedIncoming(prev => ({ ...prev, [m.id]: teText }));
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [msgs, hasMultiLang749, me, translatedIncoming]);

  useEffect(() => {
    if (!me) return;
    const ch = supabase
      .channel(`chat-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `receiver_id=eq.${me.id}` }, () =>
        qc.invalidateQueries({ queryKey: key }),
      )
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `sender_id=eq.${me.id}` }, payload => {
        if (payload.new['app_call_id']) void qc.invalidateQueries({ queryKey: key });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, userId, postId]);

  useEffect(() => {
    bottom.current?.scrollIntoView();
  }, [msgs.length]);
  const sendSupport = useServerFn(sendSupportMessage);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawBody = text.trim().slice(0, 900);
    if ((!rawBody && !phone && !image) || !me || busy || !chatAllowed) return;
    if (userId === adminId && !me.isAdmin && isWrongQuestion(rawBody)) { setSendError(WRONG_QUESTION_REPLY); return; }
    setBusy(true);
    setSendError("");
    try {
      let body = rawBody;
      if (hasMultiLang749 && rawBody && targetLang.code !== 'te' && userId !== adminId) {
        const converted = await translateChatText(rawBody, targetLang.code);
        if (converted && converted !== rawBody) {
          body = `${converted}\n(${rawBody})`;
        }
      }

      chatEntrySchema.parse({ receiver: userId, post: postId || null, body, phone });
      const plainText = !phone && !image && !(userId === adminId && paymentUtr(body));
      const direct = plainText
        ? await supabase.from('messages').insert({ sender_id: me.id, receiver_id: userId, post_id: postId ?? null, body })
        : null;
      if (direct?.error?.message.includes('WRONG_QUESTION')) {
        setSendError(WRONG_QUESTION_REPLY);
        return;
      }
      if (direct && !direct.error) {
        /* saved */
      } else if (postId || phone || image || userId === adminId) {
        const form = new FormData();
        form.set('receiver', userId);
        form.set('post', postId || '');
        form.set('body', body);
        form.set('phone', phone);
        if (image) form.set('image', image);
        const result = await sendEntry({ data: form });
        if (result.provisional) await qc.invalidateQueries({ queryKey: ['prime99'] });
      } else {
        const form = new FormData();
        form.set('receiver', userId);
        form.set('body', body);
        await sendEntry({ data: form });
      }
      setText('');
      setPhone('');
      setImage(null);
      if (fileInput.current) fileInput.current.value = '';
      await qc.invalidateQueries({ queryKey: key });
      await qc.invalidateQueries({ queryKey: ["chats"] });
    } catch (error) {
      if (error instanceof Error && error.message.includes('WRONG_QUESTION')) { setSendError(WRONG_QUESTION_REPLY); return; }
      setSendError("సందేశం పంపలేకపోయాం. మళ్లీ ప్రయత్నించండి · Could not send. Please retry.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-[calc(100svh-12rem)] min-h-80 flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b bg-card px-3 py-2">
        <Link to="/dashboard" search={{ view: "chats" }} aria-label="సంభాషణల జాబితా"><ArrowLeft /></Link>
        {userId !== adminId && peerName && (
          peer?.photo ? (
            <SignedImg src={peer.photo} alt="" className="size-10 shrink-0 rounded-full object-cover" />
          ) : (
            <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground">
              {(peerName[0] ?? '?').toUpperCase()}
            </span>
          )
        )}
        <div className="min-w-0 flex-1" translate="no">
          <p className="break-words font-bold">
            {userId === adminId ? 'అడ్మిన్ తో చాట్ చేయండి / Chat with Admin' : peerName || 'సభ్యుడు · Member'}
          </p>
          {userId !== adminId && peerDigits && peerName !== peerDigits && <p className="text-sm">{peerDigits}</p>}
        </div>
        {/* Members never get the admin's number or an audio/video call to the admin; the admin can still call members. */}
        {userId !== me?.id && userId !== adminId && <CallButtons peer={userId} />}
        {userId !== me?.id && <PeerTripLink peerId={userId} className="h-auto min-h-10 basis-full whitespace-normal" />}
        {msgs.length > 0 && <DeleteChatItems other={userId} post={postId} />}
        {me?.isAdmin && userId !== me.id && (
          <Button
            size="sm"
            onClick={async () => {
              const r = await supabase.rpc('admin_membership_access', { _user: userId, _enable: true });
              if (r.error) toast.error('ప్రైమ్ ఇవ్వలేదు');
              else toast.success('ప్రైమ్ ఆన్ చేశాం - గంట, చాట్ తెరుచుకున్నాయి');
            }}
          >
            Give Prime
          </Button>
        )}
      </div>

      {me?.isAdmin && userId !== me.id && <AdminSaveAskedNumber />}

      {userId !== adminId && (
        <div className="flex items-center justify-between gap-2 border-b bg-amber-500/10 px-3 py-1.5 text-xs">
          <span className="flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-200">
            <Globe className="size-4 shrink-0 text-amber-600" />
            {hasMultiLang749
              ? `₹749 ఆటో-ట్రాన్స్‌లేట్ యాక్టివ్: మీరు తెలుగులో రాస్తే వారికి ${targetLang.label} లో కనిపిస్తుంది`
              : '₹749 ప్లాన్‌లో ఏ రాష్ట్రం వారితోనైనా మీ తెలుగులోనే చాట్ చేయవచ్చు (Auto-Translate)'}
          </span>
          {!hasMultiLang749 && (
            <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={() => setPaymentOpen(true)}>
              ₹749 ప్లాన్
            </Button>
          )}
        </div>
      )}

      {contextPost && (
        <section className="space-y-1 border-b bg-muted px-3 py-3 text-sm" aria-label="ప్రయాణ వివరాలు · Route details">
          <p className="font-bold">{contextPost.title}</p>
          {contextPost.module === "vehicle" ? (
            <>
              <p>{contextPost.from_place} → {contextPost.to_place}</p>
              <p>{contextPost.vehicle_type} {contextPost.capacity_tons != null && `· ${formatWeight(contextPost.capacity_tons)}`} · {contextPost.trip_date}</p>
            </>
          ) : (
            <p>{contextPost.location}</p>
          )}
        </section>
      )}

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        <ResponsibilityNotice />
        <p className="font-bold">సమాచారం కోసం మాట్లాడండి</p>
        {userId === adminId && (
          <details className="border-b pb-3">
            <summary className="cursor-pointer py-2 text-lg font-bold">నిర్వాహకుల వీడియోలు చూడండి</summary>
            <AboutVideos />
          </details>
        )}
        {postId && (userId === adminId || me?.isAdmin) && <PostEvidence postId={postId} admin={!!me?.isAdmin} />}
        {msgs.length === 0 && <p className="pt-10 text-center text-muted-foreground">నమస్కారం చెప్పండి 🙏 Say hello</p>}
        {msgs.map((m) => {
          const mine = m.sender_id === me?.id;
          const paymentHidden = hidePaymentEvidence(m.body, userId === adminId, me?.isAdmin === true);
          if (paymentHidden) {
            return (
              <div key={m.id}>
                <p role="status">చెల్లింపు పరిశీలనలో ఉంది</p>
                <DeleteChatItems message={m.id} />
              </div>
            );
          }
          const autoTe = !mine ? translatedIncoming[m.id] : undefined;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] space-y-2 break-words rounded-2xl px-3 py-2 text-base ${mine ? "bg-primary text-primary-foreground" : "bg-card shadow-card"}`}>
                <p translate="no" className="whitespace-pre-wrap">
                  {m.body.replace(/\/chat\/[0-9a-f-]{36}/g, 'ప్రకటన గంట నొక్కండి · Ring listing bell')}
                </p>
                {autoTe && (
                  <p className="rounded bg-amber-500/15 px-2 py-1 text-sm font-medium text-amber-950 dark:text-amber-200">
                    తెలుగు అర్థం: {autoTe}
                  </p>
                )}
                {m.app_call_id && (
                  <time dateTime={m.created_at} translate="no" className="block text-xs opacity-80">
                    {bellDateTime(m.created_at)}
                  </time>
                )}
                {m.chat_phone && (
                  <p className="flex items-center gap-1">
                    <Phone className="size-4" />
                    {m.chat_phone}
                  </p>
                )}
                {m.image_path && (
                  <Button
                    variant="outline"
                    onClick={async () => {
                      try {
                        const result = await showImage({ data: { message: m.id } });
                        setImageUrl(result.url);
                      } catch {
                        setSendError('చిత్రం తెరవలేకపోయాం · Image unavailable');
                      }
                    }}
                  >
                    <ImagePlus />
                    ఫోటో చూడండి · View image
                  </Button>
                )}
                <DeleteChatItems message={m.id} />
              </div>
            </div>
          );
        })}
        <div ref={bottom} />
      </div>

      {sendError && <p role="alert" className="px-3 py-2 text-sm text-destructive">{sendError}</p>}

      {chatAllowed === false && packageAccess?.active && !packageAccess.bell_active ? (
        <p className="mx-3 py-2">వాహన ప్రకటనలో చాట్ గుర్తు నొక్కి మాట్లాడండి. మీ చందాలో గంట లేదు.</p>
      ) : (
        chatAllowed === false && (
          <div className="mx-3 flex items-center gap-2 py-2">
            <p className="min-w-0 flex-1">మీరు గంట కొడితేనే చాట్ ప్రారంభించవచ్చు</p>
            <Button
              variant="outline"
              size="icon"
              disabled={busy}
              aria-label="గంట కొట్టి చాట్ ప్రారంభించండి"
              title="గంట కొట్టి చాట్ ప్రారంభించండి"
              onClick={async () => {
                if (!window.confirm('ఈ వ్యక్తికి గంట కొట్టి సంభాషణ ప్రారంభించాలా?')) return;
                setBusy(true);
                setSendError('');
                try {
                  await ringChat(userId, postId);
                  await qc.invalidateQueries({ queryKey: ['chat-allowed'] });
                  await qc.invalidateQueries({ queryKey: key });
                  toast.success('గంట కొట్టారు; సందేశం రాయవచ్చు');
                } catch (error) {
                  const message = error && typeof error === 'object' && 'message' in error ? String(error.message) : '';
                  if (/SUBSCRIPTION_REQUIRED|PAID_BELL_REQUIRED/.test(message)) setPaymentOpen(true);
                  else setSendError(bellErrorMessage(error));
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Bell />
            </Button>
          </div>
        )
      )}

      <BellPaymentNotice open={paymentOpen} onOpenChange={setPaymentOpen} />
      {userId === adminId && !me?.isAdmin && (
        <p role="note" className="border-t border-gold bg-card px-3 py-2 text-pretty text-sm font-bold leading-relaxed text-gold">{ADMIN_CHAT_WARNING}</p>
      )}
      <form onSubmit={send} className="space-y-2 border-t bg-card p-2">
        {userId === adminId && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={phoneConsent}
              onChange={e => {
                setPhoneConsent(e.target.checked);
                setPhone('');
              }}
            />
            నా సంఖ్యను నిర్వాహకుడికి పంపేందుకు అంగీకరిస్తున్నాను
          </label>
        )}
        {(userId !== adminId || phoneConsent) && (
          <Input
            type="tel"
            inputMode="numeric"
            aria-label="ఫోన్ నంబరు · Phone number"
            value={phone}
            onChange={e => setPhone(e.target.value.replace(/\D/g, ''))}
            maxLength={10}
            placeholder="ఫోన్ నంబరు · Phone number"
            disabled={busy || !chatAllowed || (userId !== adminId && contactAllowed !== true)}
          />
        )}
        {!numberChat && <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={e => {
            const file = e.target.files?.[0];
            if (file && (file.size > CHAT_IMAGE_LIMIT || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
              setSendError('ఐదు మెగాబైట్ల లోపు చిత్రం ఎంచుకోండి · Choose an image under 5MB');
              e.target.value = '';
              return;
            }
            setImage(file || null);
            setSendError('');
          }}
        />}
        {numberChat && <p className="text-pretty rounded-md bg-muted px-3 py-2 text-sm font-bold leading-relaxed">{adminAskNote(askLabel)}</p>}
        {image && (
          <div className="flex items-center gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate">{image.name}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="చిత్రం తీసేయండి · Remove image"
              onClick={() => {
                setImage(null);
                if (fileInput.current) fileInput.current.value = '';
              }}
            >
              <X />
            </Button>
          </div>
        )}
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={numberChat ? 'ఫోన్ కాంటాక్ట్స్ నుండి నంబర్ ఎంచుకోండి' : 'ఫోటో లేదా స్క్రీన్ షాట్ జత చేయండి'}
            title={numberChat ? 'ఫోన్ కాంటాక్ట్స్ నుండి నంబర్ ఎంచుకోండి' : 'ఫోటో లేదా స్క్రీన్ షాట్ జత చేయండి'}
            disabled={busy || !chatAllowed}
            onClick={() => { if (numberChat) void pickContact(); else fileInput.current?.click(); }}
          >
            <Plus />
          </Button>
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            placeholder={numberChat ? ADMIN_ASK_PLACEHOLDER : hasMultiLang749 && targetLang.code !== 'te' && userId !== adminId ? `తెలుగులో రాయండి (${targetLang.label} లో వెళ్తుంది)` : "సందేశం రాయండి"}
            className="h-12 min-w-0 text-base placeholder:font-light"
            disabled={busy || !chatAllowed}
          />
          <Button
            type="submit"
            disabled={busy || !chatAllowed || (!text.trim() && !phone && !image)}
            size="icon"
            className="size-12 shrink-0"
            aria-label="పంపండి · Send"
          >
            <Send />
          </Button>
        </div>
      </form>

      <Dialog open={!!imageUrl} onOpenChange={open => { if (!open) setImageUrl(''); }}>
        <DialogContent>
          <DialogTitle>వ్యక్తిగత చిత్రం · Private image</DialogTitle>
          {imageUrl && <img src={imageUrl} alt="సంభాషణ చిత్రం · Chat image" className="max-h-[70svh] w-full object-contain" />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function indiaDayStartIso(now = new Date()) {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
  return new Date(`${day}T00:00:00+05:30`).toISOString();
}
