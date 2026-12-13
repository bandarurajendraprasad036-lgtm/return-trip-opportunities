import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { queryOptions, useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import { canPublishPhoto } from "@/lib/service-profile-rules";
import { blockProfanity, isProfanityError, PROFANITY_MESSAGE } from "@/lib/profanity";

const editorQuery = queryOptions({ queryKey: ["service-editor"], queryFn: async () => {
  const { data: auth } = await supabase.auth.getUser(); if (!auth.user) throw new Error("నమోదు అవసరం");
  const [profile, photos] = await Promise.all([supabase.from("service_profiles").select("*").eq("user_id", auth.user.id).maybeSingle(), supabase.from("service_photos").select("*").eq("user_id", auth.user.id)]);
  if (profile.error || photos.error) throw new Error("వివరాలు తెరుచుకోలేదు");
  return { id: auth.user.id, profile: profile.data, photos: photos.data ?? [] };
} });
export const Route = createFileRoute("/_authenticated/service-profile")({
  loader: ({ context }) => context.queryClient.ensureQueryData(editorQuery),
  head: () => ({ meta: [{ title: "నా సేవల పరిచయం — గాయత్రి వన్" }, { name: "description", content: "మీ సేవలు, ఫోటోలు, పంచుకునే పరిచయం సిద్ధం చేయండి." }, { property: "og:title", content: "నా సేవల పరిచయం — గాయత్రి వన్" }, { property: "og:description", content: "గాయత్రి వన్ సేవల పరిచయ వివరాలు." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  errorComponent: () => <p role="alert" className="p-4">వివరాలు తెరుచుకోలేదు · Could not load</p>, notFoundComponent: () => <p>పరిచయం లేదు · Not found</p>, component: Editor,
});
function Editor() {
  const { data } = useSuspenseQuery(editorQuery);
  return data.profile ? <LockedListing data={data} /> : <NewListing data={data} />;
}

type EditorData = Awaited<ReturnType<NonNullable<typeof editorQuery.queryFn>>>;
const PHOTO_TYPES = "image/jpeg,image/png,image/webp";

/** Uploads a photo into the member's own folder and returns its storage path. */
async function uploadPhoto(userId: string, file: File) {
  const path = `${userId}/${crypto.randomUUID()}.${file.type.split("/")[1]}`;
  const result = await supabase.storage.from("service-photos").upload(path, file, { contentType: file.type });
  if (result.error) throw result.error;
  return path;
}

/** Members add their service listing once; changes and removal go through the admin. */
function NewListing({ data }: { data: EditorData }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [service, setService] = useState("");
  const [town, setTown] = useState("");
  const [category, setCategory] = useState("");
  const [bio, setBio] = useState("");
  const [photo, setPhoto] = useState("");
  const [consent, setConsent] = useState(false);
  const [published, setPublished] = useState(true);
  const [busy, setBusy] = useState(false);

  const chooseAvatar = async (file: File | undefined) => {
    if (!file) return;
    if (!consent) { toast.error("ఫోటో అనుమతి ఎంచుకోండి · Confirm photo permission"); return; }
    if (!canPublishPhoto(file.type, file.size, consent)) { toast.error("5 మెగాబైట్లలోపు ఫోటో ఇవ్వండి · JPEG, PNG or WebP under 5MB"); return; }
    setBusy(true);
    try { setPhoto(await uploadPhoto(data.id, file)); toast.success("ఫోటో సిద్ధం · Photo ready"); }
    catch { toast.error("ఫోటో సేవ్ కాలేదు · Upload failed"); }
    finally { setBusy(false); }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || blockProfanity(name, service, town, category, bio)) return;
    setBusy(true);
    try {
      const result = await supabase.rpc("create_service_listing", { _name: name, _service: service, _town: town, _category: category, _bio: bio, _photo: photo, _published: published });
      if (result.error) throw result.error;
      toast.success("పరిచయం సేవ్ అయింది · Profile saved");
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["service-editor"] }), queryClient.invalidateQueries({ queryKey: ["service-directory"] })]);
    } catch (error) {
      toast.error(isProfanityError(error) ? PROFANITY_MESSAGE : "పరిచయం సేవ్ కాలేదు");
    } finally { setBusy(false); }
  };

  return <form className="flex flex-col gap-4 p-4 pb-28" onSubmit={event => void submit(event)}>
    <h1 className="text-2xl font-bold">నా సేవల పరిచయం · My services</h1>
    <p className="text-sm leading-relaxed">ఒకసారి సేవ్ చేసిన తర్వాత మార్పులు లేదా తొలగింపు అడ్మిన్ మాత్రమే చేయగలరు. దయచేసి సరిగ్గా నింపండి.</p>
    <div><Label htmlFor="profile-name">పేరు · Name</Label><Input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required /></div>
    <div><Label htmlFor="profile-service">సేవలు · Services</Label><Input id="profile-service" value={service} onChange={(e) => setService(e.target.value)} maxLength={100} required /></div>
    <div><Label htmlFor="profile-town">సేవ అందించే ఊరు · Service town</Label><Input id="profile-town" value={town} onChange={event => setTown(event.target.value)} maxLength={80} required /></div>
    <div><Label htmlFor="profile-category">సేవ వర్గం · Service category</Label><Input id="profile-category" value={category} onChange={event => setCategory(event.target.value)} maxLength={100} required /></div>
    <div><Label htmlFor="profile-bio">చేసిన పనుల వివరాలు · Work history</Label><Textarea id="profile-bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={1000} /></div>
    <label className="flex gap-2 text-sm"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />ఫోటోలు పెట్టడానికి నాకు అనుమతి ఉంది · I have permission to publish these photos</label>
    <label className="flex gap-2 text-sm"><input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} />ఈ పరిచయాన్ని అందరికీ చూపించండి · Make this service profile public</label>
    <Label className="flex items-center gap-2"><Upload />నా ఫోటో · Profile photo{photo && " (సిద్ధం)"}<Input aria-label="నా ఫోటో" type="file" accept={PHOTO_TYPES} disabled={busy} onChange={(e) => void chooseAvatar(e.target.files?.[0])} /></Label>
    <Button className="w-full" disabled={busy} type="submit">సేవ్ చేయండి · Save</Button>
  </form>;
}

/** An existing listing is read-only for the member; they may still add work photos. */
function LockedListing({ data }: { data: EditorData }) {
  const profile = data.profile!;
  const [photos, setPhotos] = useState(data.photos);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const addWorkPhoto = async (file: File | undefined) => {
    if (!file) return;
    if (!consent) { toast.error("ఫోటో అనుమతి ఎంచుకోండి · Confirm photo permission"); return; }
    if (!canPublishPhoto(file.type, file.size, consent)) { toast.error("5 మెగాబైట్లలోపు ఫోటో ఇవ్వండి · JPEG, PNG or WebP under 5MB"); return; }
    setBusy(true);
    try {
      const path = await uploadPhoto(data.id, file);
      const row = await supabase.from("service_photos").insert({ user_id: data.id, path, caption: "" }).select().single();
      if (row.error) throw row.error;
      setPhotos(current => [...current, row.data]);
      toast.success("ఫోటో సేవ్ అయింది · Photo saved");
    } catch { toast.error("ఫోటో సేవ్ కాలేదు · Upload failed"); } finally { setBusy(false); }
  };
  const rows: [string, string][] = [["పేరు · Name", profile.display_name], ["సేవలు · Services", profile.service], ["సేవ అందించే ఊరు · Service town", profile.town ?? ""], ["సేవ వర్గం · Service category", profile.category ?? ""], ["చేసిన పనుల వివరాలు · Work history", profile.bio]];
  return <section className="flex flex-col gap-4 p-4 pb-28" aria-labelledby="my-services-title">
    <h1 id="my-services-title" className="text-2xl font-bold">నా సేవల పరిచయం · My services</h1>
    <p role="status" className="rounded-lg border border-gold bg-card p-3 text-sm leading-relaxed">మీ సేవల పరిచయం సేవ్ అయింది. మార్పులు లేదా తొలగింపు కోసం అడ్మిన్‌ను సంప్రదించండి.</p>
    <dl className="flex flex-col gap-2">
      {rows.filter(([, value]) => value).map(([label, value]) => <div key={label} className="border-b pb-2"><dt className="text-sm text-muted-foreground">{label}</dt><dd className="text-base font-semibold">{value}</dd></div>)}
      <div className="border-b pb-2"><dt className="text-sm text-muted-foreground">అందరికీ చూపిస్తున్నారా? · Public</dt><dd className="text-base font-semibold">{profile.published ? "అవును · Yes" : "లేదు · No"}</dd></div>
    </dl>
    <label className="flex gap-2 text-sm"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />ఫోటోలు పెట్టడానికి నాకు అనుమతి ఉంది · I have permission to publish these photos</label>
    <Label className="flex items-center gap-2"><Upload />పని ఫోటో జోడించండి · Add work photo<Input aria-label="పని ఫోటో" type="file" accept={PHOTO_TYPES} disabled={busy} onChange={(e) => void addWorkPhoto(e.target.files?.[0])} /></Label>
    {photos.length > 0 && <ul className="flex flex-col">{photos.map((photo, index) => <li key={photo.id} className="border-b py-2">పని ఫోటో · Work photo {index + 1}</li>)}</ul>}
    {profile.published && <Button asChild variant="outline" className="w-full"><Link to="/profile/$userId" params={{ userId: data.id }}>నా పరిచయం చూడండి · View profile</Link></Button>}
  </section>;
}
