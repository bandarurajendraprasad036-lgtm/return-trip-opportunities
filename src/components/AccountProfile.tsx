import { useState, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, ShieldCheck, Search, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { BilingualLabel } from "@/components/BilingualLabel";
import { AadhaarBox } from "@/components/AadhaarBox";
import { PrivacyToggles } from "@/components/PrivacyToggles";
import { AdminChatButton } from "@/components/AdminChatButton";
import { SavedVehicleRoutes } from "@/components/SavedVehicleRoutes";
import { ProviderContacts } from "@/components/ProviderContacts";
import { TECHNICIAN_WORKS } from "@/lib/november-profile";
import { VEHICLE_TYPES, isCar } from "@/lib/vehicle-types";

interface AccountProfileProps {
  completionOnly?: boolean;
}

type AccountKind = "service" | "business" | "owner" | "driver" | "customer";

const PAMPHLET_SERVICES = [
  { value: "Electrician", te: "ఎలక్ట్రికల్ వర్క్స్", en: "Electrical Works" },
  { value: "Plumber", te: "ప్లంబింగ్ వర్క్స్", en: "Plumbing Works" },
  { value: "AC Servicing", te: "ఏసి సర్వీసింగ్", en: "AC Servicing" },
  { value: "Lift Servicing", te: "లిఫ్ట్ సర్వీసింగ్", en: "Lift Servicing" },
  { value: "Carpenter", te: "కార్పెంటర్ వర్క్స్", en: "Carpenter Works" },
  { value: "Painter", te: "పెయింటింగ్ వర్క్స్", en: "Painting Works" },
  { value: "Pest Control", te: "పెస్ట్ కంట్రోల్ వర్క్స్", en: "Pest Control Works" },
  { value: "Water Tank Cleaning", te: "వాటర్ ట్యాంక్ క్లీనింగ్", en: "Water Tank Cleaning" },
  { value: "House Shifting", te: "ఇల్లు షిఫ్టింగ్ (ప్యాకర్స్ & మూవర్స్)", en: "House Shifting (Packers & Movers)" },
  { value: "Washing Machine & Fridge Servicing", te: "వాషింగ్ మెషీన్ మరియు రిఫ్రిజిరేటర్ సర్వీసింగ్", en: "Washing Machine & Refrigerator Servicing" },
  { value: "RO Water Servicing", te: "RO వాటర్ సర్వీసింగ్", en: "RO Water Servicing" },
  { value: "Waterproofing Works", te: "వాటర్ ప్రూఫింగ్ వర్క్స్", en: "Waterproofing Works" },
  { value: "AMC Works", te: "AMC వర్క్స్ (మెయింటెనెన్స్)", en: "AMC Works" },
  { value: "House Cleaning", te: "హౌస్ క్లీనింగ్ సర్వీసెస్", en: "House Cleaning Services" },
  { value: "Gardening & Landscaping", te: "గార్డెనింగ్ మరియు ల్యాండ్ స్కేపింగ్ వర్క్స్", en: "Gardening & Landscaping Works" },
];

const SYNONYM_MAP: Record<string, string[]> = {
  electrician: ["కరెంటు పని", "కరెంట్ పని", "కరెంటు", "కరెంట్", "ఎలక్ట్రీషియన్", "ఎలక్ట్రిషన్", "ఎలక్ట్రికల్", "వైరింగ్", "wiring", "current", "electrical"],
  plumber: ["ప్లంబర్", "ప్లంబింగ్", "నల్లా పని", "నల్లా", "పైపుల పని", "plumbing", "nalla"],
  "ac servicing": ["ఏసీ రిపేర్", "ఏసి", "ఏసీ", "ac repair", "air conditioner"],
  "lift servicing": ["లిఫ్ట్", "ఎలివేటర్", "lift", "elevator"],
  carpenter: ["కార్పెంటర్", "వడ్రంగి", "చెక్క పని", "wood work", "furniture"],
  painter: ["పెయింటర్", "పెయింటింగ్", "రంగులు", "రంగుల పని", "painting", "rangu"],
  "pest control": ["పెస్ట్ కంట్రోల్", "చెదలు", "పురుగుల మందు", "pest"],
  "water tank cleaning": ["వాటర్ ట్యాంక్", "ట్యాంక్ క్లీనింగ్", "నీళ్ల ట్యాంక్", "tank cleaning"],
  "house shifting": ["ఇల్లు షిఫ్టింగ్", "ప్యాకర్స్", "మూవర్స్", "సామాన్లు మార్చడం", "packers", "movers", "shifting"],
  "washing machine & fridge servicing": ["వాషింగ్ మెషీన్", "ఫ్రిడ్జ్", "రిఫ్రిజిరేటర్", "fridge", "refrigerator", "washing machine"],
  "ro water servicing": ["ro", "ఆర్వో", "వాటర్ ఫిల్టర్", "వాటర్ ప్యూరిఫైయర్", "water purifier", "ro water"],
  "waterproofing works": ["వాటర్ ప్రూఫింగ్", "లీకేజీ", "స్లాబ్ లీకేజీ", "waterproofing", "leakage"],
  "amc works": ["amc", "ఏఎంసి", "మెయింటెనెన్స్", "maintenance"],
  "house cleaning": ["హౌస్ క్లీనింగ్", "ఇల్లు శుభ్రం", "క్లీనింగ్", "cleaning"],
  "gardening & landscaping": ["గార్డెనింగ్", "ల్యాండ్ స్కేపింగ్", "తోటపని", "మొక్కలు", "gardening", "landscaping"],
  mason: ["తాపీ పని", "తాపీ మేస్త్రి", "మేస్త్రి", "బిల్డింగ్ పని", "mestri", "thapi"],
  mechanic: ["మెకానిక్", "బండి రిపేర్", "గారేజ్", "garage", "repair"],
  welder: ["వెల్డర్", "వెల్డింగ్", "ఇనుప పని", "welding"],
};

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\u0C00-\u0C7F]/g, "").trim();
}

const ALL_BASE_CATEGORIES = [
  ...PAMPHLET_SERVICES,
  ...TECHNICIAN_WORKS.filter(
    (tw) =>
      !PAMPHLET_SERVICES.some(
        (ps) => normalizeText(ps.value) === normalizeText(tw.value)
      )
  ),
];

function findExistingMatch(
  input: string,
  existingCategories: string[]
): { matchedValue: string; displayLabel: string } | null {
  const cleanInput = normalizeText(input);
  if (!cleanInput || cleanInput.length < 2) return null;

  for (const item of ALL_BASE_CATEGORIES) {
    const normVal = normalizeText(item.value);
    const normEn = normalizeText(item.en);
    const normTe = normalizeText(item.te);

    if (
      cleanInput === normVal ||
      cleanInput === normEn ||
      cleanInput === normTe ||
      (cleanInput.length >= 4 &&
        (normEn.includes(cleanInput) ||
          cleanInput.includes(normEn) ||
          normTe.includes(cleanInput) ||
          cleanInput.includes(normTe)))
    ) {
      return {
        matchedValue: item.value,
        displayLabel: `${item.te} / ${item.en}`,
      };
    }
  }

  for (const [key, synonyms] of Object.entries(SYNONYM_MAP)) {
    const normKey = normalizeText(key);
    const isMatch =
      cleanInput.includes(normKey) ||
      normKey.includes(cleanInput) ||
      synonyms.some((syn) => {
        const normSyn = normalizeText(syn);
        return (
          cleanInput === normSyn ||
          (cleanInput.length >= 3 &&
            (cleanInput.includes(normSyn) || normSyn.includes(cleanInput)))
        );
      });

    if (isMatch) {
      const foundInList = ALL_BASE_CATEGORIES.find(
        (item) =>
          normalizeText(item.value).includes(normKey) ||
          normalizeText(item.en).includes(normKey)
      );
      if (foundInList) {
        return {
          matchedValue: foundInList.value,
          displayLabel: `${foundInList.te} / ${foundInList.en}`,
        };
      }
      const foundInDb = existingCategories.find((cat) =>
        normalizeText(cat).includes(normKey)
      );
      if (foundInDb) {
        return { matchedValue: foundInDb, displayLabel: foundInDb };
      }
      return { matchedValue: key, displayLabel: key };
    }
  }

  for (const dbCat of existingCategories) {
    const normDb = normalizeText(dbCat);
    if (
      cleanInput === normDb ||
      (cleanInput.length >= 4 &&
        (normDb.includes(cleanInput) || cleanInput.includes(normDb)))
    ) {
      return { matchedValue: dbCat, displayLabel: dbCat };
    }
  }

  return null;
}

export function AccountProfile({ completionOnly = false }: AccountProfileProps) {
  const { data: me, isLoading } = useMe();
  const qc = useQueryClient();

  const [fullName, setFullName] = useState("");
  const [location, setLocation] = useState("");
  const [kind, setKind] = useState<AccountKind>("service");
  const [category, setCategory] = useState("");
  const [customCategoryText, setCustomCategoryText] = useState("");
  const [dbCategories, setDbCategories] = useState<string[]>([]);
  const [vehicleType, setVehicleType] = useState("");
  const [tons, setTons] = useState("");
  const [publicService, setPublicService] = useState(false);

  const [customCategory, setCustomCategory] = useState(false);
  const [customVehicle, setCustomVehicle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [, setSubscribeOpen] = useState(false);

  const [adminModeOpen, setAdminModeOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [foundUsers, setFoundUsers] = useState<any[]>([]);
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [adminSaving, setAdminSaving] = useState(false);

  const isHydrated = useRef(false);
  const isAdmin = Boolean(
    (me as any)?.is_admin ||
      (me as any)?.role === "admin" ||
      (me as any)?.kind === "admin"
  );

  useEffect(() => {
    async function loadExistingCategories() {
      try {
        const { data } = await supabase
          .from("profiles")
          .select("category")
          .not("category", "is", null);
        if (data) {
          const unique = Array.from(
            new Set(
              data
                .map((row: { category: string | null }) => row.category?.trim())
                .filter((val): val is string => Boolean(val))
            )
          );
          setDbCategories(unique);
        }
      } catch {
        // Silent ignore
      }
    }
    loadExistingCategories();
  }, []);

  useEffect(() => {
    if (!me) return;
    setFullName(me.full_name || "");
    setLocation(me.location || me.town || "");
    if (me.kind && me.kind !== "admin") {
      setKind(me.kind as AccountKind);
    }
    setCategory(me.category || "");
    setVehicleType(me.vehicle_type || "");
    setTons(me.tons ? String(me.tons) : "");
    setPublicService(Boolean(me.public_service));
    setTimeout(() => {
      isHydrated.current = true;
    }, 300);
  }, [me]);

  const vehicleProfile = kind === "owner" || kind === "driver";
  const providerProfile = kind === "service" || kind === "business";

  const silentAutoSave = async (overrideCategory?: string) => {
    if (!me?.id) return;
    try {
      const rawCat =
        overrideCategory !== undefined
          ? overrideCategory
          : vehicleProfile
          ? vehicleType.trim()
          : category.trim();

      const payload: Record<string, unknown> = {
        full_name: fullName.trim() || null,
        location: location.trim() || null,
        kind,
        occupation: rawCat || null,
        category: rawCat || null,
  useEffect(() => {
    if (!isHydrated.current || !me?.id) return;
    const timer = setTimeout(() => {
      silentAutoSave();
    }, 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullName, location, kind, category, vehicleType, tons, publicService]);

  const handleAddCustomCategory = async () => {
    const trimmed = customCategoryText.trim();
    if (!trimmed) return;

    const match = findExistingMatch(trimmed, dbCategories);
    if (match) {
      toast.info(
        `ఆల్రెడీ ఈ విభాగం ఉంది (${match.displayLabel})! లిస్ట్ నుండి సెలెక్ట్ చేయబడింది.`
      );
      setCategory(match.matchedValue);
      setCustomCategoryText("");
      setCustomCategory(false);
      await silentAutoSave(match.matchedValue);
      return;
    }

    setCategory(trimmed);
    setDbCategories((prev) => Array.from(new Set([...prev, trimmed])));
    setCustomCategoryText("");
    setCustomCategory(false);
    await silentAutoSave(trimmed);
    toast.success(`కొత్త విభాగం "${trimmed}" జతచేయబడింది!`);
  };

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      let selectedCategory = vehicleProfile
        ? vehicleType.trim()
        : category.trim();

      if (!vehicleProfile && customCategory && customCategoryText.trim()) {
        const match = findExistingMatch(customCategoryText.trim(), dbCategories);
        if (match) {
          toast.info(
            `ఆల్రెడీ ఈ విభాగం ఉంది (${match.displayLabel})! లిస్ట్ నుండి సెలెక్ట్ చేయబడింది.`
          );
          selectedCategory = match.matchedValue;
        } else {
          selectedCategory = customCategoryText.trim();
        }
        setCategory(selectedCategory);
        setCustomCategoryText("");
        setCustomCategory(false);
      }

      await silentAutoSave(selectedCategory);
      toast.success("మీ వివరాలు భద్రపడ్డాయి · Profile saved");
      await qc.invalidateQueries({ queryKey: ["me"] });
    } finally {
      setBusy(false);
    }
  };

  const handleAdminSearch = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .or(`full_name.ilike.%${q}%,phone.ilike.%${q}%,location.ilike.%${q}%`)
      .limit(10);
    setFoundUsers(data || []);
  };

  const handleAdminSaveUser = async () => {
    if (!editingUser?.id) return;
    setAdminSaving(true);
    try {
      const isVeh =
        editingUser.kind === "owner" || editingUser.kind === "driver";
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: editingUser.full_name || null,
          location: editingUser.location || null,
          kind: editingUser.kind || "service",
          category: editingUser.category || null,
          occupation: editingUser.category || null,
          vehicle_type: isVeh ? editingUser.vehicle_type || null : null,
          tons: isVeh && editingUser.tons ? Number(editingUser.tons) : null,
          public_service: Boolean(editingUser.public_service),
        })
        .eq("id", editingUser.id);

      if (!error) {
        toast.success("యూజర్ ప్రొఫైల్ అడ్మిన్ ద్వారా అప్‌డేట్ చేయబడింది");
        setEditingUser(null);
        handleAdminSearch();
      } else {
        toast.error("అప్‌డేట్ కాలేదు");
      }
    } finally {
      setAdminSaving(false);
    }
  };

  const allExtraCategories = dbCategories.filter(
    (dbCat) =>
      !ALL_BASE_CATEGORIES.some(
        (item) => normalizeText(item.value) === normalizeText(dbCat)
      )
  );

  return (
    <>
      <section className="space-y-4 rounded-2xl border bg-card p-4 shadow-card">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold">
            <BilingualLabel te="నా ప్రొఫైల్ వివరాలు" en="My Profile Details" />
          </h2>

          {isAdmin && (
            <Button
              type="button"
              size="sm"
              variant={adminModeOpen ? "default" : "outline"}
              className="gap-1 text-xs"
              onClick={() => setAdminModeOpen((v) => !v)}
            >
              <ShieldCheck className="h-4 w-4" />
              అడ్మిన్ ఎడిట్
            </Button>
          )}
        </div>

        {isAdmin && adminModeOpen && (
          <div className="space-y-3 rounded-xl border border-primary/40 bg-primary/5 p-3">
            <p className="text-xs font-semibold text-primary">
              అడ్మిన్ కంట్రోల్: ఏ యూజర్ వివరాలైనా ఇక్కడే మార్చండి
            </p>
            <div className="flex gap-2">
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="పేరు, ఫోన్ నంబర్ లేదా ఊరు రాయండి..."
                className="h-10 bg-card text-sm"
              />
              <Button
                type="button"
                size="sm"
                className="h-10 px-3"
                onClick={handleAdminSearch}
              >
                <Search className="h-4 w-4" />
              </Button>
            </div>

            {foundUsers.length > 0 && !editingUser && (
              <div className="max-h-48 space-y-1 overflow-y-auto">
                {foundUsers.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between rounded-lg border bg-card p-2 text-xs"
                  >
                    <div>
                      <div className="font-bold">
                        {u.full_name || "పేరు లేదు"} ({u.phone || "ఫోన్ లేదు"})
                      </div>
                      <div className="text-muted-foreground">
                        {u.location || "-"} • {u.kind || "-"} •{" "}
                        {u.category || u.vehicle_type || "-"}
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setEditingUser({ ...u })}
                    >
                      ఎడిట్
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {editingUser && (
              <div className="space-y-2 rounded-lg border bg-card p-3 text-xs">
                <div className="flex items-center justify-between font-bold">
                  <span>యూజర్ సవరణ: {editingUser.phone}</span>
                  <button
                    type="button"
                    className="text-muted-foreground underline"
                    onClick={() => setEditingUser(null)}
                  >
                    మూసివేయండి
                  </button>
                </div>
                <Input
                  value={editingUser.full_name || ""}
                  onChange={(e) =>
                    setEditingUser({ ...editingUser, full_name: e.target.value })
                  }
                  placeholder="పేరు"
                  className="h-9"
                />
                <Input
                  value={editingUser.location || ""}
                  onChange={(e) =>
                    setEditingUser({ ...editingUser, location: e.target.value })
                  }
                  placeholder="ఊరు / ప్రాంతం"
                  className="h-9"
                />
                <select
                  value={editingUser.kind || "service"}
                  onChange={(e) =>
                    setEditingUser({ ...editingUser, kind: e.target.value })
                  }
                  className="h-9 w-full rounded-md border bg-card px-2"
                >
                  <option value="service">సర్వీస్ / టెక్నీషియన్</option>
                  <option value="business">వ్యాపారస్తులు</option>
                  <option value="owner">వాహన యజమాని</option>
                  <option value="driver">డ్రైవర్</option>
                  <option value="customer">వినియోగదారు</option>
                </select>
                <Input
                  value={editingUser.category || ""}
                  onChange={(e) =>
                    setEditingUser({ ...editingUser, category: e.target.value })
                  }
                  placeholder="పని / వ్యాపార విభాగం (Category)"
                  className="h-9"
                />
                {(editingUser.kind === "owner" ||
                  editingUser.kind === "driver") && (
                  <div className="flex gap-2">
                    <Input
                      value={editingUser.vehicle_type || ""}
                      onChange={(e) =>
                        setEditingUser({
                          ...editingUser,
                          vehicle_type: e.target.value,
                        })
                      }
                      placeholder="వాహనం పేరు"
                      className="h-9"
                    />
                    <Input
                      type="number"
                      value={editingUser.tons || ""}
                      onChange={(e) =>
                        setEditingUser({ ...editingUser, tons: e.target.value })
                      }
                      placeholder="టన్నులు"
                      className="h-9 w-24"
                    />
                  </div>
                )}
                <label className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    checked={Boolean(editingUser.public_service)}
                    onChange={(e) =>
                      setEditingUser({
                        ...editingUser,
                        public_service: e.target.checked,
                      })
                    }
                  />
                  <span>పబ్లిక్ సర్వీస్ జాబితాలో చూపించు</span>
                </label>
                <Button
  useEffect(() => {
    if (!isHydrated.current || !me?.id) return;
    const timer = setTimeout(() => {
      silentAutoSave();
    }, 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullName, location, kind, category, vehicleType, tons, publicService]);

  const handleAddCustomCategory = async () => {
    const trimmed = customCategoryText.trim();
    if (!trimmed) return;

    const match = findExistingMatch(trimmed, dbCategories);
    if (match) {
      toast.info(
        `ఆల్రెడీ ఈ విభాగం ఉంది (${match.displayLabel})! లిస్ట్ నుండి సెలెక్ట్ చేయబడింది.`
      );
      setCategory(match.matchedValue);
      setCustomCategoryText("");
      setCustomCategory(false);
      await silentAutoSave(match.matchedValue);
      return;
    }

    setCategory(trimmed);
    setDbCategories((prev) => Array.from(new Set([...prev, trimmed])));
    setCustomCategoryText("");
    setCustomCategory(false);
    await silentAutoSave(trimmed);
    toast.success(`కొత్త విభాగం "${trimmed}" జతచేయబడింది!`);
  };

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      let selectedCategory = vehicleProfile
        ? vehicleType.trim()
        : category.trim();

      if (!vehicleProfile && customCategory && customCategoryText.trim()) {
        const match = findExistingMatch(customCategoryText.trim(), dbCategories);
        if (match) {
          toast.info(
            `ఆల్రెడీ ఈ విభాగం ఉంది (${match.displayLabel})! లిస్ట్ నుండి సెలెక్ట్ చేయబడింది.`
          );
          selectedCategory = match.matchedValue;
        } else {
          selectedCategory = customCategoryText.trim();
        }
        setCategory(selectedCategory);
        setCustomCategoryText("");
        setCustomCategory(false);
      }

      await silentAutoSave(selectedCategory);
      toast.success("మీ వివరాలు భద్రపడ్డాయి · Profile saved");
      await qc.invalidateQueries({ queryKey: ["me"] });
    } finally {
      setBusy(false);
    }
  };

  const handleAdminSearch = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .or(`full_name.ilike.%${q}%,phone.ilike.%${q}%,location.ilike.%${q}%`)
      .limit(10);
    setFoundUsers(data || []);
  };

  const handleAdminSaveUser = async () => {
    if (!editingUser?.id) return;
    setAdminSaving(true);
    try {
      const isVeh =
        editingUser.kind === "owner" || editingUser.kind === "driver";
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: editingUser.full_name || null,
          location: editingUser.location || null,
          kind: editingUser.kind || "service",
          category: editingUser.category || null,
          occupation: editingUser.category || null,
          vehicle_type: isVeh ? editingUser.vehicle_type || null : null,
          tons: isVeh && editingUser.tons ? Number(editingUser.tons) : null,
          public_service: Boolean(editingUser.public_service),
        })
        .eq("id", editingUser.id);

      if (!error) {
        toast.success("యూజర్ ప్రొఫైల్ అడ్మిన్ ద్వారా అప్‌డేట్ చేయబడింది");
        setEditingUser(null);
        handleAdminSearch();
      } else {
        toast.error("అప్‌డేట్ కాలేదు");
      }
    } finally {
      setAdminSaving(false);
    }
  };

  const allExtraCategories = dbCategories.filter(
    (dbCat) =>
      !ALL_BASE_CATEGORIES.some(
        (item) => normalizeText(item.value) === normalizeText(dbCat)
      )
  );

  return (
    <>
      <section className="space-y-4 rounded-2xl border bg-card p-4 shadow-card">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold">
            <BilingualLabel te="నా ప్రొఫైల్ వివరాలు" en="My Profile Details" />
          </h2>

          {isAdmin && (
            <Button
              type="button"
              size="sm"
              variant={adminModeOpen ? "default" : "outline"}
              className="gap-1 text-xs"
              onClick={() => setAdminModeOpen((v) => !v)}
            >
              <ShieldCheck className="h-4 w-4" />
              అడ్మిన్ ఎడిట్
            </Button>
          )}
        </div>

        {isAdmin && adminModeOpen && (
          <div className="space-y-3 rounded-xl border border-primary/40 bg-primary/5 p-3">
            <p className="text-xs font-semibold text-primary">
              అడ్మిన్ కంట్రోల్: ఏ యూజర్ వివరాలైనా ఇక్కడే మార్చండి
            </p>
            <div className="flex gap-2">
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="పేరు, ఫోన్ నంబర్ లేదా ఊరు రాయండి..."
                className="h-10 bg-card text-sm"
              />
              <Button
                type="button"
                size="sm"
                className="h-10 px-3"
                onClick={handleAdminSearch}
              >
                <Search className="h-4 w-4" />
              </Button>
            </div>

            {foundUsers.length > 0 && !editingUser && (
              <div className="max-h-48 space-y-1 overflow-y-auto">
                {foundUsers.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between rounded-lg border bg-card p-2 text-xs"
                  >
                    <div>
                      <div className="font-bold">
                        {u.full_name || "పేరు లేదు"} ({u.phone || "ఫోన్ లేదు"})
                      </div>
                      <div className="text-muted-foreground">
                        {u.location || "-"} • {u.kind || "-"} •{" "}
                        {u.category || u.vehicle_type || "-"}
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setEditingUser({ ...u })}
                    >
                      ఎడిట్
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {editingUser && (
              <div className="space-y-2 rounded-lg border bg-card p-3 text-xs">
                <div className="flex items-center justify-between font-bold">
                  <span>యూజర్ సవరణ: {editingUser.phone}</span>
                  <button
                    type="button"
                    className="text-muted-foreground underline"
                    onClick={() => setEditingUser(null)}
                  >
                    మూసివేయండి
                  </button>
                </div>
                <Input
                  value={editingUser.full_name || ""}
                  onChange={(e) =>
                    setEditingUser({ ...editingUser, full_name: e.target.value })
                  }
                  placeholder="పేరు"
                  className="h-9"
                />
                <Input
                  value={editingUser.location || ""}
                  onChange={(e) =>
                    setEditingUser({ ...editingUser, location: e.target.value })
                  }
                  placeholder="ఊరు / ప్రాంతం"
                  className="h-9"
                />
                <select
                  value={editingUser.kind || "service"}
                  onChange={(e) =>
                    setEditingUser({ ...editingUser, kind: e.target.value })
                  }
                  className="h-9 w-full rounded-md border bg-card px-2"
                >
                  <option value="service">సర్వీస్ / టెక్నీషియన్</option>
                  <option value="business">వ్యాపారస్తులు</option>
                  <option value="owner">వాహన యజమాని</option>
                  <option value="driver">డ్రైవర్</option>
                  <option value="customer">వినియోగదారు</option>
                </select>
                <Input
                  value={editingUser.category || ""}
                  onChange={(e) =>
                    setEditingUser({ ...editingUser, category: e.target.value })
                  }
                  placeholder="పని / వ్యాపార విభాగం (Category)"
                  className="h-9"
                />
                {(editingUser.kind === "owner" ||
                  editingUser.kind === "driver") && (
                  <div className="flex gap-2">
                    <Input
                      value={editingUser.vehicle_type || ""}
                      onChange={(e) =>
                        setEditingUser({
                          ...editingUser,
                          vehicle_type: e.target.value,
                        })
                      }
                      placeholder="వాహనం పేరు"
                      className="h-9"
                    />
                    <Input
                      type="number"
                      value={editingUser.tons || ""}
                      onChange={(e) =>
                        setEditingUser({ ...editingUser, tons: e.target.value })
                      }
                      placeholder="టన్నులు"
                      className="h-9 w-24"
                    />
                  </div>
                )}
                <label className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    checked={Boolean(editingUser.public_service)}
                    onChange={(e) =>
                      setEditingUser({
                        ...editingUser,
                        public_service: e.target.checked,
                      })
                    }
                  />
