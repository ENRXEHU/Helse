export type Daily = {
  date: string;
  steps: number | null;
  step_goal: number | null;
  resting_hr: number | null;
  calories_total: number | null;
  calories_active: number | null;
  stress_avg: number | null;
  body_battery_max: number | null;
  body_battery_min: number | null;
  body_battery_end: number | null;
  body_battery_charged: number | null;
  body_battery_drained: number | null;
  intensity_moderate: number | null;
  intensity_vigorous: number | null;
  respiration_avg: number | null;
  spo2_avg: number | null;
  hydration_ml: number | null;
  sleep_seconds: number | null;
  sleep_deep_seconds: number | null;
  sleep_light_seconds: number | null;
  sleep_rem_seconds: number | null;
  sleep_awake_seconds: number | null;
  sleep_score: number | null;
  hrv_last_night: number | null;
  hrv_weekly_avg: number | null;
  hrv_status: string | null;
  sleep_start?: string | null;
  sleep_end?: string | null;
  raw?: { sleep?: any } | null;
};

export type Activity = {
  activity_id: number;
  start_time: string | null;
  name: string | null;
  type_key: string | null;
  distance_m: number | null;
  duration_s: number | null;
  avg_hr: number | null;
  max_hr: number | null;
  calories: number | null;
  aerobic_te: number | null;
  anaerobic_te: number | null;
  te_label: string | null;
};

export type SyncLog = { ran_at: string; ok: boolean; message: string | null };
