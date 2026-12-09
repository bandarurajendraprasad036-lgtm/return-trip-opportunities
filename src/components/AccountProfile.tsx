            <div className="space-y-1">
              <Label htmlFor="account-work">
                <BilingualLabel te="మీరు ఏం చేస్తారు?" en="What Do You Do?" />
              </Label>
              <div className="flex gap-2">
                <select
                  id="account-work"
                  value={occupation}
                  onChange={event => setOccupation(event.target.value)}
                  required
                  className="h-12 min-w-0 flex-1 rounded-md border bg-card px-3"
                >
                  <option value="">ఎంచుకోండి</option>
                  {occupation && !PROFILE_OCCUPATIONS.some(item => item.value === occupation) && (
                    <option translate="no" value={occupation}>
                      {occupation}
                    </option>
                  )}
                  {PROFILE_OCCUPATIONS.map(item => (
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
                  onClick={() => setCustomProfession(value => !value)}
                >
                  <Plus />
                </Button>
              </div>
              {customProfession && (
                <Input
                  aria-label="సొంత వృత్తి"
                  translate="no"
                  value={PROFILE_OCCUPATIONS.some(item => item.value === occupation) ? '' : occupation}
                  onChange={event => {
                    setOccupation(event.target.value);
                    if (kind === 'service') setCategory(event.target.value);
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
                {kind === 'service' ? (
                  <select
                    id="account-category"
                    value={category}
                    onChange={event => setCategory(event.target.value)}
                    required
                    className="h-12 w-full rounded-md border bg-card px-3"
                  >
                    <option value="">ఎంచుకోండి</option>
                    {category && !TECHNICIAN_WORKS.some(item => item.value === category) && (
                      <option translate="no" value={category}>
                        {category}
                      </option>
                    )}
                    {TECHNICIAN_WORKS.map(item => (
                      <option translate="no" key={item.value} value={item.value}>
                        {item.te} / {item.en}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    id="account-category"
                    value={category}
                    onChange={event => setCategory(event.target.value)}
                    required
                    maxLength={100}
                  />
                )}
              </div>
            )}
          </div>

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
                    onChange={event => {
                      setVehicleType(event.target.value);
                      if (isCar(event.target.value)) setTons('');
                    }}
                    required
                  >
                    <option value="">ఎంచుకోండి · Choose</option>
                    {vehicleType && !VEHICLE_TYPES.some(type => type.value === vehicleType) && (
                      <option value={vehicleType}>{vehicleType}</option>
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
                    aria-label="సొంత వాహనం రాయండి"
                    title="సొంత వాహనం రాయండి"
                    onClick={() => setCustomVehicle(value => !value)}
                  >
                    <Plus />
                  </Button>
                </div>
                {customVehicle && (
                  <Input
                    aria-label="సొంత వాహనం పేరు"
                    value={VEHICLE_TYPES.some(type => type.value === vehicleType) ? '' : vehicleType}
                    onChange={event => {
                      setVehicleType(event.target.value);
                      if (isCar(event.target.value)) setTons('');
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
                      onChange={event => setTons(event.target.value)}
                      placeholder="ఉదా: 3 (3+ టన్నులు)"
                      className="pr-10"
                    />
                    {tons && <span className="pointer-events-none absolute right-3 font-bold text-primary">+</span>}
                  </div>
                </div>
              )}
            </div>
          )}

          {kind === 'service' && (
            <label className="profile-copy flex items-start gap-2 rounded-xl border p-3 text-sm">
              <input type="checkbox" checked={publicService} onChange={event => setPublicService(event.target.checked)} />
              నా పని, ఊరు, వర్గం సేవల జాబితాలో అందరికీ చూపించండి; వ్యక్తిగత పేరు, నంబరు, ఫోటో జోడించవద్దు · Publish my service, town and category only
            </label>
          )}

          {kind === 'service' && (
            <Button
              type="button"
              variant="outline"
              className="min-h-12 w-full whitespace-normal"
              disabled={busy || !location.trim() || !category.trim()}
              onClick={async () => {
                setBusy(true);
                try {
                  const result = await supabase.rpc('apply_service_priority', {
                    _area: location.trim(),
                    _category: category.trim(),
                  });
                  if (result.error) {
                    if (result.error.message.includes('PAID_BELL_REQUIRED')) setSubscribeOpen(true);
                    else toast.error('ముందుగా సేవా వివరాలు భద్రపరచండి');
                    return;
                  }
                  await qc.invalidateQueries({ queryKey: ['service-priority'] });
                  toast.success('మీ దరఖాస్తు నమోదైంది; ఈ ప్రాంతంలో మొదటి పది అర్హమైన దరఖాస్తులకే ప్రత్యేక స్థానం');
                } finally {
                  setBusy(false);
                }
              }}
            >
              నేను సర్వీస్ పాయింట్ లో ఉన్నాను
            </Button>
          )}

          <Button type="submit" disabled={busy || isLoading || isError || !location.trim()} className="min-h-12 w-full">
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
      {vehicleProfile && <SavedVehicleRoutes owner={kind === 'owner'} />}
      {!completionOnly && <AdditionalPhoneRecipients />}
      {!completionOnly && <ProviderContacts />}
    </>
  );
}
            <div className="space-y-1">
              <Label htmlFor="account-work">
                <BilingualLabel te="మీరు ఏం చేస్తారు?" en="What Do You Do?" />
              </Label>
              <div className="flex gap-2">
                <select
                  id="account-work"
                  value={occupation}
                  onChange={event => setOccupation(event.target.value)}
                  required
                  className="h-12 min-w-0 flex-1 rounded-md border bg-card px-3"
                >
                  <option value="">ఎంచుకోండి</option>
                  {occupation && !PROFILE_OCCUPATIONS.some(item => item.value === occupation) && (
                    <option translate="no" value={occupation}>
                      {occupation}
                    </option>
                  )}
                  {PROFILE_OCCUPATIONS.map(item => (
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
                  onClick={() => setCustomProfession(value => !value)}
                >
                  <Plus />
                </Button>
              </div>
              {customProfession && (
                <Input
                  aria-label="సొంత వృత్తి"
                  translate="no"
                  value={PROFILE_OCCUPATIONS.some(item => item.value === occupation) ? '' : occupation}
                  onChange={event => {
                    setOccupation(event.target.value);
                    if (kind === 'service') setCategory(event.target.value);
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
                {kind === 'service' ? (
                  <select
                    id="account-category"
                    value={category}
                    onChange={event => setCategory(event.target.value)}
                    required
                    className="h-12 w-full rounded-md border bg-card px-3"
                  >
                    <option value="">ఎంచుకోండి</option>
                    {category && !TECHNICIAN_WORKS.some(item => item.value === category) && (
                      <option translate="no" value={category}>
                        {category}
                      </option>
                    )}
                    {TECHNICIAN_WORKS.map(item => (
                      <option translate="no" key={item.value} value={item.value}>
                        {item.te} / {item.en}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    id="account-category"
                    value={category}
                    onChange={event => setCategory(event.target.value)}
                    required
                    maxLength={100}
                  />
                )}
              </div>
            )}
          </div>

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
                    onChange={event => {
                      setVehicleType(event.target.value);
                      if (isCar(event.target.value)) setTons('');
                    }}
                    required
                  >
                    <option value="">ఎంచుకోండి · Choose</option>
                    {vehicleType && !VEHICLE_TYPES.some(type => type.value === vehicleType) && (
                      <option value={vehicleType}>{vehicleType}</option>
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
                    aria-label="సొంత వాహనం రాయండి"
                    title="సొంత వాహనం రాయండి"
                    onClick={() => setCustomVehicle(value => !value)}
                  >
                    <Plus />
                  </Button>
                </div>
                {customVehicle && (
                  <Input
                    aria-label="సొంత వాహనం పేరు"
                    value={VEHICLE_TYPES.some(type => type.value === vehicleType) ? '' : vehicleType}
                    onChange={event => {
                      setVehicleType(event.target.value);
                      if (isCar(event.target.value)) setTons('');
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
                      onChange={event => setTons(event.target.value)}
                      placeholder="ఉదా: 3 (3+ టన్నులు)"
                      className="pr-10"
                    />
                    {tons && <span className="pointer-events-none absolute right-3 font-bold text-primary">+</span>}
                  </div>
                </div>
              )}
            </div>
          )}

          {kind === 'service' && (
            <label className="profile-copy flex items-start gap-2 rounded-xl border p-3 text-sm">
              <input type="checkbox" checked={publicService} onChange={event => setPublicService(event.target.checked)} />
              నా పని, ఊరు, వర్గం సేవల జాబితాలో అందరికీ చూపించండి; వ్యక్తిగత పేరు, నంబరు, ఫోటో జోడించవద్దు · Publish my service, town and category only
            </label>
          )}

          {kind === 'service' && (
            <Button
              type="button"
              variant="outline"
              className="min-h-12 w-full whitespace-normal"
              disabled={busy || !location.trim() || !category.trim()}
              onClick={async () => {
                setBusy(true);
                try {
                  const result = await supabase.rpc('apply_service_priority', {
                    _area: location.trim(),
                    _category: category.trim(),
                  });
                  if (result.error) {
                    if (result.error.message.includes('PAID_BELL_REQUIRED')) setSubscribeOpen(true);
                    else toast.error('ముందుగా సేవా వివరాలు భద్రపరచండి');
                    return;
                  }
                  await qc.invalidateQueries({ queryKey: ['service-priority'] });
                  toast.success('మీ దరఖాస్తు నమోదైంది; ఈ ప్రాంతంలో మొదటి పది అర్హమైన దరఖాస్తులకే ప్రత్యేక స్థానం');
                } finally {
                  setBusy(false);
                }
              }}
            >
              నేను సర్వీస్ పాయింట్ లో ఉన్నాను
            </Button>
          )}

          <Button type="submit" disabled={busy || isLoading || isError || !location.trim()} className="min-h-12 w-full">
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
      {vehicleProfile && <SavedVehicleRoutes owner={kind === 'owner'} />}
      {!completionOnly && <AdditionalPhoneRecipients />}
      {!completionOnly && <ProviderContacts />}
    </>
  );
}
