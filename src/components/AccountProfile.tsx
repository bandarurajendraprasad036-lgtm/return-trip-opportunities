import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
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
import { AdditionalPhoneRecipients } from "@/components/AdditionalPhoneRecipients";
import { ProviderContacts } from "@/components/ProviderContacts";
import {
  PROFILE_OCCUPATIONS,
  TECHNICIAN_WORKS,
} from "@/lib/november-profile";
import { VEHICLE_TYPES, isCar } from "@/lib/vehicle-types";

interface AccountProfileProps {
  completionOnly?: boolean;
}

export function AccountProfile({ completionOnly = false }: AccountProfileProps) {
  const { data: me, isLoading, isError } = useMe();
  const qc = useQueryClient();

  const [fullName, setFullName] = useState("");
  const [location, setLocation] = useState("");
  const [kind, setKind] = useState<"service" | "owner" | "driver" | "customer">("service");
  const [occupation, setOccupation] = useState("");
  const [category, setCategory] = useState("");
  const [vehicleType, setVehicleType] = useState("");
  const [tons, setTons] = useState("");
  const [publicService, setPublicService] = useState(false);

  const [customProfession, setCustomProfession] = useState(false);
  const [customVehicle, setCustomVehicle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [, setSubscribeOpen] = useState(false);

  useEffect(() => {
    if (!me) return;
    setFullName(me.full_name || "");
    setLocation(me.location || me.town || "");
    if (me.kind) setKind(me.kind as any);
    setOccupation(me.occupation || "");
    setCategory(me.category || "");
    setVehicleType(me.vehicle_type || "");
    setTons(me.tons ? String(me.tons) : "");
    setPublicService(Boolean(me.public_service));
  }, [me]);

  const vehicleProfile = kind === "owner" || kind === "driver";

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!me?.id || !location.trim()) return;
    setBusy(true);
    try {
      const payload: Record<string, unknown> = {
        full_name: fullName.trim(),
        location: location.trim(),
        kind,
        occupation: occupation.trim(),
        category: vehicleProfile ? vehicleType.trim() : category.trim(),
        vehicle_type: vehicleProfile ? vehicleType.trim() : null,
        tons: vehicleProfile && !isCar(vehicleType) && tons ? Number(tons) : null,
        public_service: kind === "service" ? publicService : false,
      };

      const { error } = await supabase
        .from("profiles")
        .update(payload)
        .eq("id", me.id);

      if (error) {
        toast.error("వివరాలు భద్రపరచలేకపోయాం");
        return;
      }
      toast.success("మీ వివరాలు భద్రపడ్డాయి · Profile saved");
      await qc.invalidateQueries({ queryKey: ["me"] });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="space-y-4 rounded-2xl border bg-card p-4 shadow-card">
        <h2 className="text-base font-bold">
          <BilingualLabel te="నా ప్రొఫైల్ వివరాలు" en="My Profile Details" />
        </h2>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="account-name">
              <BilingualLabel te="మీ పేరు" en="Your Name" />
            </Label>
            <Input
              id="account-name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="పూర్తి పేరు రాయండి"
              maxLength={80}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="account-location">
              <BilingualLabel te="మీ ఊరు / ప్రాంతం" en="Your Town / Area" />
            </Label>
            <Input
              id="account-location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="ఉదా: మంచిర్యాల, శ్రీరాంపూర్"
              required
              maxLength={100}
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="account-kind">
              <BilingualLabel te="మీ విభాగం" en="Account Role" />
            </Label>
            <select
              id="account-kind"
              value={kind}
              onChange={(e) => setKind(e.target.value as any)}
              className="h-12 w-full rounded-md border bg-card px-3"
            >
              <option value="service">సర్వీస్ / టెక్నీషియన్ · Service</option>
              <option value="owner">వాహన యజమాని · Vehicle Owner</option>
              <option value="driver">డ్రైవర్ · Driver</option>
              <option value="customer">వినియోగదారు · Customer</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="account-work">
              <BilingualLabel te="మీరు ఏం చేస్తారు?" en="What Do You Do?" />
            </Label>
            <div className="flex gap-2">
              <select
                id="account-work"
                value={occupation}
                onChange={(event) => setOccupation(event.target.value)}
                required
                className="h-12 min-w-0 flex-1 rounded-md border bg-card px-3"
              >
                <option value="">ఎంచుకోండి</option>
                {occupation &&
                  !PROFILE_OCCUPATIONS.some((item) => item.value === occupation) && (
                    <option translate="no" value={occupation}>
                      {occupation}
                    </option>
                  )}
                {PROFILE_OCCUPATIONS.map((item) => (
                  <option translate="no" key={item.value} value={item.value}>
                    {item.te} / {item.en}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="మీ వృత్తి రాయండి"
                title="మీ వృత్తి రాయండి"
                onClick={() => setCustomProfession((value) => !value)}
              >
                <Plus />
              </Button>
            </div>
            {customProfession && (
              <Input
                aria-label="సొంత వృత్తి"
                translate="no"
                value={
                  PROFILE_OCCUPATIONS.some((item) => item.value === occupation)
                    ? ""
                    : occupation
                }
                onChange={(event) => {
                  setOccupation(event.target.value);
                  if (kind === "service") setCategory(event.target.value);
                }}
                placeholder="మీరు ఏంటి అనేది రాయండి - ఉదా: Electrician, Plumber"
                maxLength={100}
                className="placeholder:text-muted-foreground"
              />
            )}
          </div>

          {!vehicleProfile && (
            <div className="space-y-1">
              <Label htmlFor="account-category">
                <BilingualLabel te="ఏ వాహనం / ఏ పని?" en="Which Vehicle / Work?" />
              </Label>
              {kind === "service" ? (
                <select
                  id="account-category"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  required
                  className="h-12 w-full rounded-md border bg-card px-3"
                >
                  <option value="">ఎంచుకోండి</option>
                  {category &&
                    !TECHNICIAN_WORKS.some((item) => item.value === category) && (
                      <option translate="no" value={category}>
                        {category}
                      </option>
                    )}
                  {TECHNICIAN_WORKS.map((item) => (
                    <option translate="no" key={item.value} value={item.value}>
                      {item.te} / {item.en}
                    </option>
                  ))}
                </select>
              ) : (
                <Input
                  id="account-category"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  required
                  maxLength={100}
                />
              )}
            </div>
          )}

          {vehicleProfile && (
            <div className="profile-vehicle-panel space-y-3 rounded-xl p-3">
              <div className="space-y-1">
                <Label htmlFor="account-vehicle">
                  <BilingualLabel te="ఏ వాహనం / ఏ పని?" en="Which Vehicle / Work?" />
                </Label>
                <div className="flex gap-2">
                  <select
                    id="account-vehicle"
                    className="h-12 min-w-0 flex-1 rounded-md border bg-card px-3"
                    value={vehicleType}
                    onChange={(event) => {
                      setVehicleType(event.target.value);
                      if (isCar(event.target.value)) setTons("");
                    }}
                    required
                  >
                    <option value="">ఎంచుకోండి · Choose</option>
                    {vehicleType &&
                      !VEHICLE_TYPES.some((type) => type.value === vehicleType) && (
                        <option value={vehicleType}>{vehicleType}</option>
                      )}
                    {VEHICLE_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.te} · {type.en}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="సొంత వాహనం రాయండి"
                    title="సొంత వాహనం రాయండి"
                    onClick={() => setCustomVehicle((value) => !value)}
                  >
                    <Plus />
                  </Button>
                </div>
                {customVehicle && (
                  <Input
                    aria-label="సొంత వాహనం పేరు"
                    value={
                      VEHICLE_TYPES.some((type) => type.value === vehicleType)
                        ? ""
                        : vehicleType
                    }
                    onChange={(event) => {
                      setVehicleType(event.target.value);
                      if (isCar(event.target.value)) setTons("");
                    }}
                    placeholder="వాహనం పేరు రాయండి - ఉదా: Ashok Leyland Dost, DCM"
                    maxLength={60}
                  />
                )}
              </div>
              {!isCar(vehicleType) && (
                <div className="space-y-1">
                  <Label htmlFor="account-tons">ఎన్ని టన్నులు? · How many tons?</Label>
                  <div className="relative flex items-center">
                    <Input
                      id="account-tons"
                      type="number"
                      inputMode="decimal"
                      min="0.1"
                      max="100"
                      step="0.1"
                      value={tons}
                      onChange={(event) => setTons(event.target.value)}
                      placeholder="ఉదా: 3 (3+ టన్నులు)"
                      className="pr-10"
                    />
                    {tons && (
                      <span className="pointer-events-none absolute right-3 font-bold text-primary">
                        +
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {kind === "service" && (
            <label className="profile-copy flex items-start gap-2 rounded-xl border p-3 text-sm">
              <input
                type="checkbox"
                checked={publicService}
                onChange={(event) => setPublicService(event.target.checked)}
              />
              నా పని, ఊరు, వర్గం సేవల జాబితాలో అందరికీ చూపించండి; వ్యక్తిగత పేరు, నంబరు, ఫోటో జోడించవద్దు · Publish my service, town and category only
            </label>
          )}

          {kind === "service" && (
            <Button
              type="button"
              variant="outline"
              className="min-h-12 w-full whitespace-normal"
              disabled={busy || !location.trim() || !category.trim()}
              onClick={async () => {
                setBusy(true);
                try {
                  const result = await supabase.rpc("apply_service_priority", {
                    _area: location.trim(),
                    _category: category.trim(),
                  });
                  if (result.error) {
                    if (result.error.message.includes("PAID_BELL_REQUIRED"))
                      setSubscribeOpen(true);
                    else toast.error("ముందుగా సేవా వివరాలు భద్రపరచండి");
                    return;
                  }
                  await qc.invalidateQueries({ queryKey: ["service-priority"] });
                  toast.success(
                    "మీ దరఖాస్తు నమోదైంది; ఈ ప్రాంతంలో మొదటి పది అర్హమైన దరఖాస్తులకే ప్రత్యేక స్థానం"
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              నేను సర్వీస్ పాయింట్ లో ఉన్నాను
            </Button>
          )}

          <Button
            type="submit"
            disabled={busy || isLoading || isError || !location.trim()}
            className="min-h-12 w-full"
          >
            వివరాలు భద్రపరచండి · Save profile
          </Button>
        </form>

        <AadhaarBox />
        <PrivacyToggles />
        <div data-subscription-exempt>
          <AdminChatButton />
        </div>
        {isError && <p role="alert">వివరాలు రాలేదు · Profile unavailable</p>}
      </section>
      {vehicleProfile && <SavedVehicleRoutes owner={kind === "owner"} />}
      {!completionOnly && <AdditionalPhoneRecipients />}
      {!completionOnly && <ProviderContacts />}
    </>
  );
}
