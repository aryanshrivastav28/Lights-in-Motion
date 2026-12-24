export interface GeoPoint {
  lat: number;
  lng: number;
  label?: string;
}

const CITY_COORDS: Record<string, [number, number]> = {
  // India major cities
  "new delhi": [28.6139, 77.209],
  delhi: [28.7041, 77.1025],
  mumbai: [19.076, 72.8777],
  "navi mumbai": [19.033, 73.0297],
  thane: [19.2183, 72.9781],
  bengaluru: [12.9716, 77.5946],
  bangalore: [12.9716, 77.5946],
  hyderabad: [17.385, 78.4867],
  secunderabad: [17.4399, 78.4983],
  chennai: [13.0827, 80.2707],
  kolkata: [22.5726, 88.3639],
  pune: [18.5204, 73.8567],
  ahmedabad: [23.0225, 72.5714],
  jaipur: [26.9124, 75.7873],
  surat: [21.1702, 72.8311],
  lucknow: [26.8467, 80.9462],
  kanpur: [26.4499, 80.3319],
  nagpur: [21.1458, 79.0882],
  indore: [22.7196, 75.8577],
  bhopal: [23.2599, 77.4126],
  patna: [25.5941, 85.1376],
  vadodara: [22.3072, 73.1812],
  ghaziabad: [28.6692, 77.4538],
  noida: [28.5355, 77.391],
  "greater noida": [28.4744, 77.504],
  gurugram: [28.4595, 77.0266],
  gurgaon: [28.4595, 77.0266],
  faridabad: [28.4089, 77.3178],
  chandigarh: [30.7333, 76.7794],
  ludhiana: [30.901, 75.8573],
  amritsar: [31.634, 74.8723],
  jalandhar: [31.326, 75.5762],
  agra: [27.1767, 78.0081],
  varanasi: [25.3176, 82.9739],
  prayagraj: [25.4358, 81.8463],
  meerut: [28.9845, 77.7064],
  nashik: [19.9975, 73.7898],
  rajkot: [22.3039, 70.8022],
  coimbatore: [11.0168, 76.9558],
  madurai: [9.9252, 78.1198],
  kochi: [9.9312, 76.2673],
  thiruvananthapuram: [8.5241, 76.9366],
  visakhapatnam: [17.6868, 83.2185],
  vijayawada: [16.5062, 80.648],
  bhubaneswar: [20.2961, 85.8245],
  guwahati: [26.1445, 91.7362],
  dehradun: [30.3165, 78.0322],
  ranchi: [23.3441, 85.3096],
  raipur: [21.2514, 81.6296],
  panipat: [29.3909, 76.9635],
  karnal: [29.6857, 76.9905],
  mysore: [12.2958, 76.6394],
  mysuru: [12.2958, 76.6394],
  mangalore: [12.9141, 74.856],
  udaipur: [24.5854, 73.7125],
  jodhpur: [26.2389, 73.0243],
  kota: [25.2138, 75.8648],
  goa: [15.2993, 74.124],
  panaji: [15.4909, 73.8278],
  shimla: [31.1048, 77.1734],
  srinagar: [34.0837, 74.7973],
  jammu: [32.7266, 74.857],
  siliguri: [26.7271, 88.3953],
  jamshedpur: [22.8046, 86.2029],
  jabalpur: [23.1815, 79.9864],
  gwalior: [26.2183, 78.1828],
  aurangabad: [19.8762, 75.3433],
  solapur: [17.6599, 75.9064],
  tirupati: [13.6288, 79.4192],
  warangal: [17.9689, 79.5941],
  salem: [11.6643, 78.146],
  trichy: [10.7905, 78.7047],
  kozhikode: [11.2588, 75.7804],
  wardha: [20.7453, 78.6022],
  pulgaon: [20.7204, 78.3204],
  baddi: [30.9578, 76.7914],

  // Global major cities
  "new york": [40.7128, -74.006],
  "los angeles": [34.0522, -118.2437],
  "san francisco": [37.7749, -122.4194],
  chicago: [41.8781, -87.6298],
  austin: [30.2672, -97.7431],
  seattle: [47.6062, -122.3321],
  london: [51.5074, -0.1278],
  manchester: [53.4808, -2.2426],
  dubai: [25.2048, 55.2708],
  "abu dhabi": [24.4539, 54.3773],
  singapore: [1.3521, 103.8198],
  toronto: [43.6532, -79.3832],
  vancouver: [49.2827, -123.1207],
  sydney: [-33.8688, 151.2093],
  melbourne: [-37.8136, 144.9631],
  tokyo: [35.6762, 139.6503],
  berlin: [52.52, 13.405],
  munich: [48.1351, 11.582],
  paris: [48.8566, 2.3522],
  amsterdam: [52.3676, 4.9041],
  doha: [25.2854, 51.531],
  riyadh: [24.7136, 46.6753],
  bangkok: [13.7563, 100.5018],
  "kuala lumpur": [3.139, 101.6869],
  kathmandu: [27.7172, 85.324],
  dhaka: [23.8103, 90.4125],
  colombo: [6.9271, 79.8612],
};

const STATE_OR_REGION_COORDS: Record<string, [number, number]> = {
  dl: [28.6139, 77.209],
  mh: [19.076, 72.8777],
  maharashtra: [19.7515, 75.7139],
  ka: [12.9716, 77.5946],
  karnataka: [15.3173, 75.7139],
  ts: [17.385, 78.4867],
  tg: [17.385, 78.4867],
  telangana: [18.1124, 79.0193],
  tn: [13.0827, 80.2707],
  "tamil nadu": [11.1271, 78.6569],
  wb: [22.5726, 88.3639],
  "west bengal": [22.9868, 87.855],
  gj: [23.0225, 72.5714],
  gujarat: [22.2587, 71.1924],
  rj: [26.9124, 75.7873],
  rajasthan: [27.0238, 74.2179],
  up: [26.8467, 80.9462],
  "uttar pradesh": [26.8467, 80.9462],
  hr: [29.0588, 76.0856],
  haryana: [29.0588, 76.0856],
  pb: [31.1471, 75.3412],
  punjab: [31.1471, 75.3412],
  mp: [22.9734, 78.6569],
  "madhya pradesh": [22.9734, 78.6569],
  br: [25.0961, 85.3131],
  bihar: [25.0961, 85.3131],
  kl: [10.8505, 76.2711],
  kerala: [10.8505, 76.2711],
  or: [20.9517, 85.0985],
  od: [20.9517, 85.0985],
  odisha: [20.9517, 85.0985],
  ap: [15.9129, 79.74],
  "andhra pradesh": [15.9129, 79.74],
  as: [26.2006, 92.9376],
  assam: [26.2006, 92.9376],
  jh: [23.6102, 85.2799],
  jharkhand: [23.6102, 85.2799],
  ct: [21.2787, 81.8661],
  cg: [21.2787, 81.8661],
  chhattisgarh: [21.2787, 81.8661],
  uk: [30.0668, 79.0193],
  uttarakhand: [30.0668, 79.0193],
  hp: [31.1048, 77.1734],
  "himachal pradesh": [31.1048, 77.1734],
};

const COUNTRY_COORDS: Record<string, [number, number]> = {
  in: [20.5937, 78.9629],
  india: [20.5937, 78.9629],
  us: [39.8283, -98.5795],
  usa: [39.8283, -98.5795],
  "united states": [39.8283, -98.5795],
  gb: [54.7024, -3.2766],
  uk: [54.7024, -3.2766],
  "united kingdom": [54.7024, -3.2766],
  ca: [56.1304, -106.3468],
  canada: [56.1304, -106.3468],
  au: [-25.2744, 133.7751],
  australia: [-25.2744, 133.7751],
  ae: [23.4241, 53.8478],
  uae: [23.4241, 53.8478],
  sg: [1.3521, 103.8198],
  de: [51.1657, 10.4515],
  germany: [51.1657, 10.4515],
  fr: [46.2276, 2.2137],
  france: [46.2276, 2.2137],
  nl: [52.1326, 5.2913],
  jp: [36.2048, 138.2529],
  japan: [36.2048, 138.2529],
  sa: [23.8859, 45.0792],
  qa: [25.3548, 51.1839],
  np: [28.3949, 84.124],
  bd: [23.685, 90.3563],
  lk: [7.8731, 80.7718],
  my: [4.2105, 101.9758],
  th: [15.87, 100.9925],
  nz: [-40.9006, 174.886],
  br: [-14.235, -51.9253],
};

function cleanGeoKey(value?: string | null): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function resolveGeoCoords(input: {
  lat?: number | null;
  lng?: number | null;
  city?: string | null;
  region?: string | null;
  country?: string | null;
}): GeoPoint | null {
  if (
    typeof input.lat === "number" &&
    typeof input.lng === "number" &&
    Number.isFinite(input.lat) &&
    Number.isFinite(input.lng) &&
    !(input.lat === 0 && input.lng === 0)
  ) {
    return { lat: input.lat, lng: input.lng };
  }

  const cityKey = cleanGeoKey(input.city);
  if (cityKey && CITY_COORDS[cityKey]) {
    const [lat, lng] = CITY_COORDS[cityKey];
    return { lat, lng, label: input.city || undefined };
  }

  if (cityKey) {
    for (const [k, coords] of Object.entries(CITY_COORDS)) {
      if (cityKey.includes(k) || k.includes(cityKey)) {
        return { lat: coords[0], lng: coords[1], label: input.city || undefined };
      }
    }
  }

  const regionKey = cleanGeoKey(input.region);
  if (regionKey && STATE_OR_REGION_COORDS[regionKey]) {
    const [lat, lng] = STATE_OR_REGION_COORDS[regionKey];
    return { lat, lng, label: input.region || undefined };
  }

  const countryKey = cleanGeoKey(input.country);
  if (countryKey && COUNTRY_COORDS[countryKey]) {
    const [lat, lng] = COUNTRY_COORDS[countryKey];
    return { lat, lng, label: input.country || undefined };
  }

  return null;
}

export function searchLocalGeoPoint(query: string): GeoPoint | null {
  const q = cleanGeoKey(query);
  if (!q) return null;

  for (const [name, coords] of Object.entries(CITY_COORDS)) {
    if (name === q || name.includes(q) || q.includes(name)) {
      return { lat: coords[0], lng: coords[1], label: name };
    }
  }
  for (const [name, coords] of Object.entries(STATE_OR_REGION_COORDS)) {
    if (name === q || name.includes(q)) {
      return { lat: coords[0], lng: coords[1], label: name };
    }
  }
  for (const [name, coords] of Object.entries(COUNTRY_COORDS)) {
    if (name === q || name.includes(q)) {
      return { lat: coords[0], lng: coords[1], label: name };
    }
  }
  return null;
}

/** Deterministic small visual spread (~2-6km) so co-located city pins remain individually clickable */
export function spreadCoLocatedCoord(
  lat: number,
  lng: number,
  seed: string,
  spreadDeg = 0.045
): { lat: number; lng: number } {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const angle = ((hash & 0xffff) / 0xffff) * Math.PI * 2;
  const radius = (((hash >>> 16) & 0xff) / 255) * spreadDeg;
  return {
    lat: lat + Math.sin(angle) * radius,
    lng: lng + Math.cos(angle) * radius,
  };
}
