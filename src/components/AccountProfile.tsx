import { useEffect, useMemo, useRef, useState } from 'react';
import { focusFirstEmptyField } from '@/lib/focus-empty-field';
import { useQueryClient } from '@tanstack/react-query';
import { Bell, Check, Loader2, Plus } from 'lucide-react';
import { BlockedNotificationsGuide } from '@/components/BlockedNotificationsGuide';
import { browserPermission, rememberBellStatus, requestBrowserPermission } from '@/lib/browser-notifications';
import { deviceSound, enablePush, pushDeviceId } from '@/lib/firebase-push';
import { registerPushDevice } from '@/lib/push-client';
import { playTapBell } from '@/lib/bell';
import { useNotificationsAllowed } from '@/lib/use-notifications-allowed';
import { CUSTOMER_CATEGORY, LOCAL_VEHICLE } from '@/lib/use-profile-complete';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { useAccountProgram } from '@/lib/use-account-program';
import { hasValidMobile } from '@/lib/phone';
import { isCar, VEHICLE_TYPES } from '@/lib/vehicle-types';
import { parseVehicleCategory, vehicleCategory } from '@/lib/profile-vehicle';
import { markAccountBellActivated } from '@/lib/bell-activation';
import { FINAL_PROFILE_PARAGRAPHS } from '@/lib/november-profile';
import {
  findExistingCategory,
  normalizeCategory,
  type CategoryOption,
} from '@/lib/account-roles';
import {
  FALLBACK_CATEGORIES,
  FALLBACK_ROLES,
  MAX_PROFILE_CATEGORIES,
  categoryGroupFor,
  roleFromStorage,
  roleKind,
  roleStorage,
  useProfileCategories,
  useProfileRoles,
} from '@/lib/profile-options';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { IndiaPlaceInput } from '@/components/IndiaPlaceInput';
import { MyPhoneVerification } from '@/components/MyPhoneVerification';
import { ProfilePhotoBox } from '@/components/ProfilePhotoBox';
import { PublicPlaceBox } from '@/components/PublicPlaceBox';
import { AadhaarBox } from '@/components/AadhaarBox';
import { PrivacyToggles } from '@/components/PrivacyToggles';
import { AdminProfileEditor } from '@/components/AdminProfileEditor';
import { ProfileVehicleExtras } from '@/components/ProfileVehicleExtras';
import { SavedVehicleRoutes } from '@/components/SavedVehicleRoutes';
import { MyDirectoryListings } from '@/components/MyDirectoryListings';
import { ProviderContacts } from '@/components/ProviderContacts';
import { SubscribeAfterProfile } from '@/components/SubscribeAfterProfile';
import { useAddedCategories } from '@/components/AddCategoryBox';
import { safeSession } from '@/lib/safe-storage';
import { blockProfanity, PROFANITY_MESSAGE } from '@/lib/profanity';

const AUTOSAVE_DELAY_MS = 1200;
const SAVE_RETRY_DELAYS_MS = [800, 2000, 4000];
const BACKGROUND_RETRY_MS = 15_000;
const PERMANENT_SAVE_ERROR = /SIGN_IN_REQUIRED|PROFILE_REQUIRED|permission denied|violates/i;
type SaveStatus = 'idle' | 'saving' | 'saved';

export function AccountProfile({ completionOnly = false }: { completionOnly?: boolean }) {
  const { data: me } = useMe();
  const { data: program, isLoading } = useAccountProgram(me?.id);
  const { data: addedServiceRows = [] } = useAddedCategories('service-providers');
  const qc = useQueryClient();

  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const rolesQuery = useProfileRoles();
  const roles = rolesQuery.data ?? FALLBACK_ROLES;
  const rolesReady = !rolesQuery.isPlaceholderData || rolesQuery.isError;
  const { data: categoryLists = FALLBACK_CATEGORIES } = useProfileCategories();
  const [role, setRole] = useState('service');
  const [category, setCategory] = useState('');
  const [extraCategories, setExtraCategories] = useState<string[]>([]);
  const [legacyOccupation, setLegacyOccupation] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [tons, setTons] = useState('');
  const [publicService, setPublicService] = useState(false);
  const [customCategoryOpen, setCustomCategoryOpen] = useState(false);
  const [customCategoryText, setCustomCategoryText] = useState('');
  const [customVehicle, setCustomVehicle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [subscribeOpen, setSubscribeOpen] = useState(false);
  // Step 1 counts only once the member ticks one of the two choices (or already has a saved profile).
  const [roleChosen, setRoleChosen] = useState(false);
  const [blockedGuide, setBlockedGuide] = useState(false);
  const allowed = useNotificationsAllowed();

  const hydratedFor = useRef<string | null>(null);
  const loadedAsSeeker = useRef(false);
  const dirty = useRef(false);
  const saveSeq = useRef(0);
  const retryWhenOnline = useRef(false);
  const backgroundRetry = useRef<number | undefined>(undefined);
  const persistRef = useRef<() => Promise<boolean>>(() => Promise.resolve(true));

  // Arriving from "ప్రొఫైల్ (మీ వివరాలు) నింపండి" (/dashboard#account-profile): go to the first empty field.
  const ready = !!me && !isLoading;
  useEffect(() => {
    if (ready && window.location.hash === '#account-profile') focusFirstEmptyField('account-profile');
  }, [ready]);

  useEffect(() => {
    if (!me || isLoading || !rolesReady || hydratedFor.current === me.id) return;
    hydratedFor.current = me.id;
    setName(me.profile?.full_name || '');
    setLocation(me.profile?.location || '');
    if (program) {
      const loadedRole = roleFromStorage(program.member_kind, program.occupation, roles);
      const loadedKind = roleKind(loadedRole, roles);
      loadedAsSeeker.current = loadedRole === 'seeker';
      setRole(loadedRole);
      setRoleChosen(true);
      setLegacyOccupation(program.occupation);
      if (loadedKind === 'owner') {
        const vehicle = parseVehicleCategory(program.category);
        setVehicleType(vehicle.vehicleType);
        setTons(vehicle.tons);
        setCustomVehicle(Boolean(vehicle.vehicleType) && !VEHICLE_TYPES.some(type => type.value === vehicle.vehicleType));
      } else {
        // Use the dropdown's own spelling (e.g. saved "mason" -> option "Mason") so the shown option is the saved one.
        const base = categoryLists[categoryGroupFor(loadedKind)];
        const canonical = (raw: string) => {
          const key = normalizeCategory(raw);
          return base.find(option => key && normalizeCategory(option.value) === key)?.value ?? raw;
        };
        // A customer saved without a needed service is stored as "Customer"; the dropdown shows that as "None".
        const stored = loadedKind === 'employer' && program.category?.trim() === 'Customer' ? '' : program.category ?? '';
        const main = canonical(stored);
        setCategory(main);
        const saved = (program.categories ?? []).map(item => canonical(item.trim())).filter(Boolean);
        setExtraCategories([...new Set(saved.filter(item => normalizeCategory(item) !== normalizeCategory(main)))].slice(0, MAX_PROFILE_CATEGORIES - 1));
      }
    } else if (['cars', 'goods', 'return'].includes(safeSession.getItem('gayatri-interest') || '')) {
      setRole(roles.find(item => item.kind === 'business')?.value ?? 'business');
    }
    // Category lists are only read once, when the saved profile first loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, program, isLoading, rolesReady, roles]);

  useEffect(() => {
    if (!me || window.location.hash !== '#account-profile') return;
    const timer = window.setTimeout(() => document.getElementById('account-profile')?.scrollIntoView({ block: 'start' }), 300);
    return () => window.clearTimeout(timer);
  }, [me, program]);

  const kind = roleKind(role, roles);
  const vehicleProfile = kind === 'owner';
  const group = categoryGroupFor(kind);
  const categoryOptions = useMemo<CategoryOption[]>(() => {
    const base = categoryLists[group];
    const seen = new Set(base.map(item => normalizeCategory(item.value)));
    const extras: CategoryOption[] = [];
    const add = (raw: string | undefined, skipSimilar: boolean) => {
      const value = raw?.trim();
      if (!value) return;
      const key = normalizeCategory(value);
      if (seen.has(key) || (skipSimilar && findExistingCategory(value, [...base, ...extras]))) return;
      seen.add(key);
      extras.push({ value, te: value, en: value });
    };
    if (group === 'service') addedServiceRows.forEach(row => add(row.name, true));
    add(category, false);
    extraCategories.forEach(item => add(item, false));
    return [...base, ...extras];
  }, [group, categoryLists, category, extraCategories, addedServiceRows]);

  const edit = <T,>(setter: (value: T) => void) => (value: T) => {
    dirty.current = true;
    setStatus('idle');
    setter(value);
  };

  type Choice = { role: string; category: string };
  const isCustomer = kind === 'employer';
  /**
   * Only 3 things are required: "మీరు ఎవరు?" (a provider ticks at least one work), the 10-digit mobile, and the
   * final bell tap. Name and town are optional; a blank one keeps what is already saved (e.g. the Google name).
   */
  const buildPayload = (choice: Choice = { role, category }) => {
    if (!roleChosen) return null;
    const choiceKind = roleKind(choice.role, roles);
    const vehicle = choiceKind === 'owner';
    // A customer is never asked for a work category.
    const savedCategory = vehicle ? vehicleCategory(vehicleType, isCar(vehicleType) ? '' : tons)
      : choiceKind === 'employer' ? CUSTOMER_CATEGORY : choice.category.trim();
    if (!savedCategory) return null;
    if (!hasValidMobile(me?.profile?.phone)) return null;
    const { kind: storedKind, occupation } = roleStorage(choice.role, roles, savedCategory, legacyOccupation);
    // Extra categories belong to the list shown now; a role from another list starts with only its main category.
    const extras = !vehicle && choiceKind !== 'employer' && categoryGroupFor(choiceKind) === group ? extraCategories : [];
    return {
      _name: (name.trim() || me?.profile?.full_name?.trim() || '').slice(0, 80),
      _location: (location.trim() || me?.profile?.location?.trim() || '').slice(0, 80),
      _occupation: occupation.slice(0, 100),
      _category: savedCategory.slice(0, 100),
      _kind: storedKind,
      ...(vehicle ? {} : { _categories: [savedCategory, ...extras].map(item => item.slice(0, 100)).slice(0, MAX_PROFILE_CATEGORIES) }),
    };
  };

  const persist = async (choice?: Choice) => {
    const payload = buildPayload(choice);
    if (!payload || !me) return false;
    const seq = ++saveSeq.current;
    setStatus('saving');
    window.clearTimeout(backgroundRetry.current);
    // Slow or dropped connections: retry quietly before telling the member anything.
    for (let attempt = 0; ; attempt++) {
      let failure: string | null;
      try {
        const saved = await supabase.rpc('complete_account_profile', payload);
        failure = saved.error ? saved.error.message || 'error' : null;
      } catch (error) {
        failure = error instanceof Error ? error.message : 'network';
      }
      if (seq !== saveSeq.current) return failure === null;
      if (failure === null) break;
      if (attempt >= SAVE_RETRY_DELAYS_MS.length || PERMANENT_SAVE_ERROR.test(failure)) {
        setStatus('idle');
        if (!PERMANENT_SAVE_ERROR.test(failure)) {
          retryWhenOnline.current = true;
          backgroundRetry.current = window.setTimeout(() => void persistRef.current(), BACKGROUND_RETRY_MS);
        }
        return false;
      }
      await new Promise(resolve => window.setTimeout(resolve, SAVE_RETRY_DELAYS_MS[attempt]));
      if (seq !== saveSeq.current) return true;
    }
    retryWhenOnline.current = false;
    dirty.current = false;
    setStatus('saved');
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['account-program', me.id] }),
      qc.invalidateQueries({ queryKey: ['me'] }),
    ]);
    return true;
  };
  persistRef.current = () => (dirty.current ? persist() : Promise.resolve(true));

  useEffect(() => {
    const onOnline = () => {
      if (retryWhenOnline.current) void persistRef.current();
    };
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.clearTimeout(backgroundRetry.current);
    };
  }, []);

  // Changes save by themselves only on a phone that has already pressed Allow; the first save is the bell tap.
  useEffect(() => {
    if (!dirty.current || !allowed) return;
    const timer = window.setTimeout(() => void persist(), AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
    // persist reads the latest state on each render; only field changes should restart the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, location, role, category, extraCategories, vehicleType, tons]);

  /** Works ticked, main one first (up to 5); stored as category + extra categories. */
  const picked = category ? [category, ...extraCategories] : extraCategories;
  const isPicked = (value: string) => picked.some(item => normalizeCategory(item) === normalizeCategory(value));
  const setPicked = (next: string[]) => {
    dirty.current = true;
    setStatus('idle');
    setCategory(next[0] ?? '');
    setExtraCategories(next.slice(1));
  };
  const togglePick = (value: string) => {
    if (isPicked(value)) { setPicked(picked.filter(item => normalizeCategory(item) !== normalizeCategory(value))); return; }
    if (picked.length >= MAX_PROFILE_CATEGORIES) { toast.info(`ఒకేసారి ${MAX_PROFILE_CATEGORIES} పనుల వరకు టిక్ చేయవచ్చు`); return; }
    setPicked([...picked, value]);
  };

  const chooseCustomer = () => {
    dirty.current = true;
    setStatus('idle');
    setRoleChosen(true);
    setRole(roles.find(item => item.kind === 'employer')?.value ?? 'customer');
    setCategory('');
    setExtraCategories([]);
  };
  const chooseProvider = () => {
    dirty.current = true;
    setStatus('idle');
    setRoleChosen(true);
    // An existing provider role (service, business, vehicle owner…) is kept as saved.
    if (kind === 'employer') {
      setRole(roles.find(item => item.kind === 'service')?.value ?? 'service');
      setCategory('');
      setExtraCategories([]);
    }
  };

  const addCustomCategory = () => {
    const text = customCategoryText.trim().replace(/\s+/g, ' ');
    if (text.length < 2) return;
    const existing = findExistingCategory(text, categoryOptions);
    const chosen = existing?.value ?? text.slice(0, 40);
    if (existing) {
      toast.info(`ఆల్రెడీ ఈ విభాగం ఉంది: ${existing.te} / ${existing.en}`);
    } else {
      toast.success(`కొత్త విభాగం "${chosen}" జతచేయబడింది`);
    }
    if (!isPicked(chosen)) togglePick(chosen);
    setCustomCategoryText('');
    setCustomCategoryOpen(false);
  };

  /** After the bell tap (and Allow): save, then switch this phone's notifications on for the account. */
  const saveAfterBell = async (granted: boolean) => {
    if (!me) return;
    setBusy(true);
    try {
      dirty.current = true;
      const ok = await persist();
      if (!ok) {
        toast.info('నెట్ నెమ్మదిగా ఉంది. నెట్ రాగానే మీ వివరాలు ఆటోమేటిక్‌గా భద్రపడతాయి.');
        return;
      }
      if (kind === 'service' && publicService) {
        await supabase.rpc('save_service_listing', {
          _name: '',
          _service: category.trim(),
          _town: location.trim(),
          _category: category.trim(),
          _published: true,
        });
      }
      toast.success('మీ వివరాలు భద్రపడ్డాయి · Profile saved');
      if (granted) {
        rememberBellStatus('granted');
        await supabase.from('notification_preferences').upsert({ user_id: me.id, enabled: true });
        try {
          const push = await enablePush();
          if (push.status === 'registered' && push.token) await registerPushDevice({ data: { id: pushDeviceId(), token: push.token, sound: deviceSound() } });
        } catch (error) {
          console.warn('profile bell: push registration incomplete', error);
        }
      }
      if (completionOnly || me.isAdmin) return;
      const paid = await supabase.rpc('has_paid_bell', { _user: me.id });
      if (paid.data) await markAccountBellActivated(me.id);
      else setSubscribeOpen(true);
    } finally {
      setBusy(false);
    }
  };

  // Step 3: the bell. Allow is asked only here, inside this tap (browsers show it only during a touch).
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || !me) return;
    playTapBell();
    if (!roleChosen) {
      toast.info('ముందుగా "మీరు ఎవరు?" టిక్ చేయండి');
      document.getElementById('profile-who')?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (blockProfanity(name, location, category)) return;
    if (!hasValidMobile(me.profile?.phone)) {
      toast.info('ముందుగా మీ 10 అంకెల మొబైల్ నంబర్ భద్రపరచండి');
      return;
    }
    if (!buildPayload()) {
      toast.info(kind === 'owner' ? 'వాహనం, సరైన టన్నులు ఎంచుకోండి' : 'మీరు చేసే పని కనీసం ఒకటి టిక్ చేయండి');
      return;
    }
    if (browserPermission() === 'denied') { setBlockedGuide(true); return; }
    const permission = await requestBrowserPermission();
    if (permission === 'denied') { rememberBellStatus('denied'); setBlockedGuide(true); return; }
    if (permission === 'default') { toast.info('Allow నొక్కిన తర్వాతే మీ వివరాలు భద్రపడతాయి. మళ్ళీ గంట కొట్టండి'); return; }
    // Phones that cannot show notifications at all (e.g. iPhone Safari outside the home-screen app) still save.
    await saveAfterBell(permission === 'granted');
  };

  const applyServicePriority = async () => {
    setBusy(true);
    try {
      const result = await supabase.rpc('apply_service_priority', { _area: location.trim(), _category: category.trim() });
      if (result.error) {
        if (result.error.message.includes('PAID_BELL_REQUIRED')) setSubscribeOpen(true);
        else toast.info('ముందుగా సేవా వివరాలు భద్రపరచండి');
        return;
      }
      await qc.invalidateQueries({ queryKey: ['service-priority'] });
      toast.success('మీ దరఖాస్తు నమోదైంది; ఈ ప్రాంతంలో మొదటి పది అర్హమైన దరఖాస్తులకే ప్రత్యేక స్థానం');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SubscribeAfterProfile open={subscribeOpen} onOpenChange={setSubscribeOpen} />
      <section id="account-profile" className="profile-panel flex flex-col gap-4 border-y px-3 py-5">
        <div className="flex flex-col gap-2">
          <ProfilePhotoBox />
          <PublicPlaceBox />
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xl font-bold">నా వివరాలు · My profile</h2>
            <p className="flex min-h-5 items-center gap-1 text-xs text-muted-foreground" aria-live="polite">
              {status === 'saving' && 'భద్రపరుస్తోంది…'}
              {status === 'saved' && (
                <>
                  <Check className="size-3.5 text-primary" aria-hidden="true" />
                  భద్రపడింది
                </>
              )}
            </p>
          </div>
          {!completionOnly &&
            FINAL_PROFILE_PARAGRAPHS.map(paragraph => (
              <p key={paragraph} className="profile-copy">
                {paragraph}
              </p>
            ))}
        </div>

        {me?.isAdmin && !completionOnly && <AdminProfileEditor />}

        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <fieldset id="profile-who" className="profile-section flex flex-col gap-3 rounded-xl p-3">
            <legend className="sr-only">మీరు ఎవరు? · Who are you?</legend>
            <p className="text-lg font-extrabold" aria-hidden="true">1. మీరు ఎవరు? <span className="text-destructive">*</span></p>
            <label className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border-2 p-3 text-base font-bold ${roleChosen && isCustomer ? 'border-primary bg-primary/10' : 'border-border'}`}>
              <input type="radio" name="profile-who" className="size-5 accent-primary" checked={roleChosen && isCustomer} onChange={chooseCustomer} />
              వినియోగదారుడు (Customer)
            </label>
            <label className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border-2 p-3 text-base font-bold ${roleChosen && !isCustomer ? 'border-primary bg-primary/10' : 'border-border'}`}>
              <input type="radio" name="profile-who" className="size-5 accent-primary" checked={roleChosen && !isCustomer} onChange={chooseProvider} />
              వ్యాపారస్తుడు / సర్వీస్ ప్రొవైడర్ (Business/Provider)
            </label>

            {roleChosen && !isCustomer && !vehicleProfile && (
              <fieldset className="flex flex-col gap-2">
                <legend className="text-pretty pb-1 text-base font-bold leading-relaxed">
                  మీరు చేసే పనులు టిక్ చేయండి (2-3 ఒకేసారి ఎంచుకోవచ్చు). వీటిలో ఏ పని అవసరం వచ్చినా మీకు గంట నోటిఫికేషన్ వస్తుంది.
                </legend>
                <label className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border-2 p-3 text-base font-extrabold ${isPicked(LOCAL_VEHICLE) ? 'border-primary bg-primary/10' : 'border-gold'}`}>
                  <input type="checkbox" className="size-5 accent-primary" checked={isPicked(LOCAL_VEHICLE)} onChange={() => togglePick(LOCAL_VEHICLE)} />
                  లోకల్ వెహికల్ (Local Vehicle)
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {categoryOptions.filter(item => normalizeCategory(item.value) !== normalizeCategory(LOCAL_VEHICLE)).map(item => (
                    <label key={item.value} translate="no" className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border p-2 text-sm ${isPicked(item.value) ? 'border-primary bg-primary/10 font-bold' : ''}`}>
                      <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={isPicked(item.value)} onChange={() => togglePick(item.value)} />
                      {item.te === item.en ? item.te : `${item.te} / ${item.en}`}
                    </label>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 self-start"
                  aria-expanded={customCategoryOpen}
                  onClick={() => setCustomCategoryOpen(value => !value)}
                >
                  <Plus aria-hidden="true" />లిస్ట్‌లో లేని పని జతచేయండి
                </Button>
                {customCategoryOpen && (
                  <div className="flex gap-2">
                    <Input
                      aria-label="కొత్త విభాగం పేరు"
                      translate="no"
                      value={customCategoryText}
                      onChange={event => setCustomCategoryText(event.target.value)}
                      onKeyDown={event => {
                        if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229) return;
                        event.preventDefault();
                        addCustomCategory();
                      }}
                      placeholder="లిస్ట్‌లో లేని విభాగం రాయండి - ఉదా: Software, టైలర్"
                      maxLength={40}
                      className="min-w-0 flex-1"
                    />
                    <Button type="button" className="min-h-10" disabled={customCategoryText.trim().length < 2} onClick={addCustomCategory}>
                      జతచేయండి
                    </Button>
                  </div>
                )}
                <p className="text-sm text-muted-foreground" aria-live="polite">టిక్ చేసినవి: {picked.length} / {MAX_PROFILE_CATEGORIES}</p>
              </fieldset>
            )}
          </fieldset>

          <div className="profile-section flex flex-col gap-2 rounded-xl p-3">
            <p className="text-lg font-extrabold">2. మొబైల్ నంబర్ <span className="text-destructive">*</span></p>
            {completionOnly
              ? <p className="text-sm leading-relaxed">కింద మీ 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి.</p>
              : <MyPhoneVerification />}
          </div>

          <div className="profile-section-secondary flex flex-col gap-3 rounded-xl p-3">
            <p className="text-sm font-bold text-muted-foreground">ఇవి ఐచ్ఛికం (ఖాళీగా వదిలేసినా పరవాలేదు) · Optional</p>
            <div className="flex flex-col gap-1">
              <Label htmlFor="account-name">మీ పేరు · Your name</Label>
              <Input id="account-name" translate="no" value={name} onChange={event => edit(setName)(event.target.value)} maxLength={80} />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="account-area">మీ ఊరు · Your place</Label>
              <IndiaPlaceInput id="account-area" value={location} onChange={edit(setLocation)} maxLength={80} placeholder="మీ ఊరి పేరు రాయండి" />
            </div>
          </div>

          {vehicleProfile && (
            <div className="profile-vehicle-panel flex flex-col gap-3 rounded-xl p-3">
              <div className="flex flex-col gap-1">
                <Label htmlFor="account-vehicle">ఏ వాహనం పేరు? · Which vehicle?</Label>
                <div className="flex gap-2">
                  <select
                    id="account-vehicle"
                    className="h-12 min-w-0 flex-1 rounded-md border bg-card px-3"
                    value={vehicleType}
                    onChange={event => {
                      edit(setVehicleType)(event.target.value);
                      if (isCar(event.target.value)) setTons('');
                    }}
                    required
                  >
                    <option value="">ఎంచుకోండి · Choose</option>
                    {vehicleType && !VEHICLE_TYPES.some(type => type.value === vehicleType) && (
                      <option translate="no" value={vehicleType}>
                        {vehicleType}
                      </option>
                    )}
                    {VEHICLE_TYPES.map(type => (
                      <option key={type.value} value={type.value}>
                        {type.te} · {type.en}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-12"
                    aria-label="సొంత వాహనం పేరు రాయండి"
                    aria-expanded={customVehicle}
                    onClick={() => setCustomVehicle(value => !value)}
                  >
                    <Plus aria-hidden="true" />
                  </Button>
                </div>
                {customVehicle && (
                  <Input
                    aria-label="సొంత వాహనం పేరు"
                    translate="no"
                    value={VEHICLE_TYPES.some(type => type.value === vehicleType) ? '' : vehicleType}
                    onChange={event => {
                      edit(setVehicleType)(event.target.value);
                      if (isCar(event.target.value)) setTons('');
                    }}
                    placeholder="వాహనం పేరు రాయండి - ఉదా: Ashok Leyland Dost, DCM"
                    maxLength={60}
                  />
                )}
              </div>
              {!isCar(vehicleType) && (
                <div className="flex flex-col gap-1">
                  <Label htmlFor="account-tons">ఎన్ని టన్నులు? · How many tons?</Label>
                  <Input
                    id="account-tons"
                    type="number"
                    inputMode="decimal"
                    min="0.1"
                    max="100"
                    step="0.1"
                    value={tons}
                    onChange={event => edit(setTons)(event.target.value)}
                    placeholder="ఉదా: 3"
                  />
                </div>
              )}
              <ProfileVehicleExtras mode="owner" />
            </div>
          )}

          {kind === 'business' && (
            <div className="profile-vehicle-panel flex flex-col gap-3 rounded-xl p-3">
              <ProfileVehicleExtras mode="business" />
            </div>
          )}

          {kind === 'service' && (
            <label className="profile-copy flex items-start gap-2 rounded-xl border p-3 text-sm">
              <input type="checkbox" className="mt-1" checked={publicService} onChange={event => setPublicService(event.target.checked)} />
              నా పని, ఊరు, వర్గం సేవల జాబితాలో అందరికీ చూపించండి; వ్యక్తిగత పేరు, నంబరు, ఫోటో జోడించవద్దు · Publish my service, town and category only
            </label>
          )}
          {kind === 'service' && (
            <Button
              type="button"
              variant="outline"
              className="min-h-12 w-full whitespace-normal"
              disabled={busy || !location.trim() || !category.trim()}
              onClick={() => void applyServicePriority()}
            >
              నేను సర్వీస్ పాయింట్ లో ఉన్నాను
            </Button>
          )}

          <div className="profile-section flex flex-col items-center gap-3 rounded-xl border-2 border-gold p-4 text-center">
            <p className="self-start text-lg font-extrabold">3. గంట కొట్టండి <span className="text-destructive">*</span></p>
            <div className="flex items-center gap-3">
              <p className="text-pretty text-base font-bold leading-relaxed">
                మీరు బెల్ కొట్టండి. బెల్ కొట్టిన తర్వాత Allow ఆప్షన్ పై టచ్ చేసిన తర్వాత మీ వివరాలు భద్రపడతాయి
              </p>
              <Button
                type="submit"
                variant="ghost"
                disabled={busy || isLoading}
                aria-label="గంట కొట్టి వివరాలు భద్రపరచండి · Ring the bell to save"
                className="home-bell size-20 shrink-0 rounded-full border-2 border-gold text-gold [&_svg]:size-12"
              >
                {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Bell aria-hidden="true" />}
              </Button>
            </div>
          </div>
        </form>
        <BlockedNotificationsGuide open={blockedGuide} onOpenChange={setBlockedGuide} onAllowed={() => void saveAfterBell(true)} />

        {(vehicleProfile || kind === 'business') && <SavedVehicleRoutes owner={vehicleProfile && role !== 'driver'} />}
        <AadhaarBox />
        <PrivacyToggles />
      </section>
      {!completionOnly && <MyDirectoryListings />}
      {!completionOnly && <ProviderContacts />}
    </>
  );
}
