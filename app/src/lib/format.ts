export const fmtHours = (s: number | null | undefined) =>
  s == null ? '–' : `${Math.floor(s / 3600)} t ${Math.round((s % 3600) / 60)} min`;
export const fmtNum = (n: number | null | undefined, unit = '') => (n == null ? '–' : `${Math.round(n).toLocaleString('nb-NO')}${unit}`);
export const fmtKm = (m: number | null | undefined) => (m == null ? '–' : `${(m / 1000).toFixed(2).replace('.', ',')} km`);
export const fmtDur = (s: number | null | undefined) => {
  if (s == null) return '–';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${String(m).padStart(2, '0')} t` : `${m} min`;
};
export const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
export const shortDay = (d: string) => d.slice(8, 10) + '.' + d.slice(5, 7);
export const typeLabel = (k: string | null) =>
  ({ running: 'Løping', cycling: 'Sykling', walking: 'Gange', strength_training: 'Styrke', hiking: 'Fotturer', lap_swimming: 'Svømming', squash: 'Squash', tennis: 'Tennis', padel: 'Padel', badminton: 'Badminton', yoga: 'Yoga', indoor_cardio: 'Innendørs kardio', elliptical: 'Ellipse', e_bike_fitness: 'El-sykkel', soccer: 'Fotball', skiing_ws: 'Langrenn', resort_skiing_snowboarding_ws: 'Alpint', cross_country_skiing_ws: 'Langrenn', treadmill_running: 'Tredemølle', trail_running: 'Terrengløp', indoor_cycling: 'Spinning' } as Record<string, string>)[k ?? ''] ??
  (k ? k.replace(/_/g, ' ') : 'Aktivitet');
