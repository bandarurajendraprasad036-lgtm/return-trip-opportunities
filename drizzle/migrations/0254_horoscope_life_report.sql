-- Applied to production on 2027-01-01 (record only).
-- ₹199 detailed life report for an AI jathakam (paid with its own screenshot).
ALTER TABLE public.horoscope_requests
  ADD COLUMN IF NOT EXISTS life_report text,
  ADD COLUMN IF NOT EXISTS life_report_status text NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS life_report_paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS life_report_screenshot_path text;
