import type {
  HubId,
  LngLat,
  SocialThread,
  TjCorridor,
  TjHubInfo,
} from "@/types/tj";

export const TJ_HUBS: Record<HubId, TjHubInfo> = {
  HUB_RAGUNAN: {
    id: "HUB_RAGUNAN",
    name: "Ragunan",
    shortName: "Ragunan",
    coordinate: [106.819, -6.306],
    corridors: ["6", "6A", "6B", "6V"],
  },
  HUB_BLOK_M: {
    id: "HUB_BLOK_M",
    name: "Blok M",
    shortName: "Blok M",
    coordinate: [106.8019, -6.2433],
    corridors: ["1"],
  },
  HUB_CSW: {
    id: "HUB_CSW",
    name: "CSW / ASEAN",
    shortName: "CSW",
    coordinate: [106.7987, -6.2385],
    corridors: ["1", "13"],
  },
  HUB_SEMANGGI: {
    id: "HUB_SEMANGGI",
    name: "Semanggi",
    shortName: "Semanggi",
    coordinate: [106.8136, -6.2215],
    corridors: ["1", "6B", "9"],
  },
  HUB_KARET: {
    id: "HUB_KARET",
    name: "Karet",
    shortName: "Karet",
    coordinate: [106.8199, -6.2124],
    corridors: ["1", "6B", "B25"],
  },
  HUB_DUKUH_ATAS: {
    id: "HUB_DUKUH_ATAS",
    name: "Dukuh Atas",
    shortName: "Dukuh Atas",
    coordinate: [106.82223, -6.205702],
    corridors: ["1", "6B", "B25"],
  },
  HUB_TEGAL_MAMPANG: {
    id: "HUB_TEGAL_MAMPANG",
    name: "Tegal Mampang",
    shortName: "Tegal Mampang",
    coordinate: [106.8256, -6.2429],
    corridors: ["6A", "6B", "9", "13"],
  },
  HUB_KUNINGAN: {
    id: "HUB_KUNINGAN",
    name: "Kuningan",
    shortName: "Kuningan",
    coordinate: [106.8295, -6.2286],
    corridors: ["6A", "9"],
  },
  HUB_BALAI_KOTA: {
    id: "HUB_BALAI_KOTA",
    name: "Balai Kota",
    shortName: "Balai Kota",
    coordinate: [106.8286, -6.1812],
    corridors: ["1", "6A", "6B"],
  },
  HUB_CAWANG: {
    id: "HUB_CAWANG",
    name: "Cawang",
    shortName: "Cawang",
    coordinate: [106.8686, -6.2458],
    corridors: ["9", "B25"],
  },
  HUB_PANCORAN: {
    id: "HUB_PANCORAN",
    name: "Pancoran",
    shortName: "Pancoran",
    coordinate: [106.8372, -6.241672],
    corridors: ["9", "B25"],
  },
};

export const TJ_HUB_LIST: TjHubInfo[] = Object.values(TJ_HUBS);

// Road-aligned Jakarta coordinates [lng, lat]
const K1_OUTBOUND: LngLat[] = [
  [106.8019, -6.2433], // Blok M
  [106.8002, -6.2414], // Jl. Sisingamangaraja
  [106.7987, -6.2385], // CSW / ASEAN
  [106.7995, -6.2335], // Masjid Agung
  [106.8012, -6.2275], // Bundaran Senayan
  [106.8058, -6.2248], // Gelora Bung Karno
  [106.8098, -6.2232], // Polda Metro
  [106.8136, -6.2215], // Semanggi
  [106.8168, -6.2171], // Bendungan Hilir
  [106.8199, -6.2124], // Karet
  [106.8214, -6.2076], // Setiabudi Astra
  [106.8226, -6.2028], // Dukuh Atas
  [106.8230, -6.1978], // Tosari
  [106.8230, -6.1932], // Bundaran HI
  [106.8232, -6.1872], // MH Thamrin / Sarinah
  [106.8248, -6.1830], // Bank Indonesia
  [106.8286, -6.1812], // Balai Kota (akses Medan Merdeka Selatan)
  [106.8231, -6.1782], // Monas
  [106.8214, -6.1695], // Harmoni
  [106.8193, -6.1604], // Sawah Besar
  [106.8170, -6.1489], // Mangga Besar
  [106.8148, -6.1376], // Kota
];

const K6A_OUTBOUND: LngLat[] = [
  [106.8190, -6.3060], // Ragunan
  [106.8216, -6.2910], // Jati Padang
  [106.8238, -6.2752], // Pejaten
  [106.8250, -6.2615], // Buncit Indah
  [106.8260, -6.2512], // Mampang Prapatan
  [106.8256, -6.2429], // Tegal Mampang
  [106.8284, -6.2356], // Kuningan Timur
  [106.8295, -6.2286], // Kuningan (HR Rasuna Said)
  [106.8304, -6.2208], // Karet Kuningan
  [106.8312, -6.2130], // Setiabudi Utara
  [106.8316, -6.2054], // Latuharhary
  [106.8319, -6.1968], // Menteng
  [106.8310, -6.1888], // Kebon Sirih
  [106.8286, -6.1812], // Balai Kota
];

const K6B_OUTBOUND: LngLat[] = [
  [106.8190, -6.3060], // Ragunan
  [106.8216, -6.2910], // Jati Padang
  [106.8238, -6.2752], // Pejaten
  [106.8250, -6.2615], // Buncit Indah
  [106.8260, -6.2512], // Mampang Prapatan
  [106.8256, -6.2429], // Tegal Mampang
  [106.8218, -6.2348], // Gatot Subroto Selatan
  [106.8172, -6.2278], // Widya Chandra
  [106.8136, -6.2215], // Semanggi
  [106.8168, -6.2171], // Bendungan Hilir
  [106.8199, -6.2124], // Karet
  [106.8214, -6.2076], // Setiabudi Astra
  [106.8226, -6.2028], // Dukuh Atas
  [106.8230, -6.1932], // Bundaran HI
  [106.8248, -6.1830], // Bank Indonesia
  [106.8286, -6.1812], // Balai Kota
];

const K9_OUTBOUND: LngLat[] = [
  [106.8902, -6.2908], // Pinang Ranti
  [106.8832, -6.2762], // Garuda Taman Mini
  [106.8768, -6.2610], // Cawang UKI
  [106.8686, -6.2458], // Cawang
  [106.8565, -6.2439], // Cikoko
  [106.8432, -6.2427], // Pancoran
  [106.8342, -6.2428], // Pancoran Barat
  [106.8256, -6.2429], // Tegal Parang / Tegal Mampang
  [106.8295, -6.2286], // Kuningan Barat
  [106.8210, -6.2252], // Gatot Subroto LIPI
  [106.8136, -6.2215], // Semanggi
  [106.8058, -6.2116], // Senayan JCC
  [106.7985, -6.2008], // Slipi Petamburan
  [106.7924, -6.1865], // Slipi Kemanggisan
  [106.7890, -6.1672], // Grogol
  [106.7886, -6.1460], // Latumeten
  [106.7922, -6.1255], // Pluit
];

const K13_OUTBOUND: LngLat[] = [
  [106.7095, -6.2265], // CBD Ciledug
  [106.7270, -6.2312], // Puri Beta
  [106.7435, -6.2368], // Petukangan Utara
  [106.7595, -6.2378], // Swadarma
  [106.7745, -6.2383], // Cipulir
  [106.7842, -6.2389], // Velbak
  [106.7920, -6.2387], // Mayestik
  [106.7987, -6.2385], // CSW / ASEAN
  [106.8072, -6.2392], // Rawa Barat
  [106.8165, -6.2405], // Tendean
  [106.8256, -6.2429], // Tegal Mampang
];

const B25_OUTBOUND: LngLat[] = [
  [106.9895, -6.2474], // Bekasi Barat
  [106.9560, -6.2468], // Tol Becakayu Jakasampurna
  [106.9210, -6.2462], // Tol Becakayu Pondok Kelapa
  [106.8920, -6.2460], // Tol Becakayu Cipinang
  [106.8686, -6.2458], // Cawang
  [106.8565, -6.2439], // Cikoko
  [106.8432, -6.2427], // Pancoran
  [106.8325, -6.2355], // Kuningan Selatan
  [106.8252, -6.2235], // Mega Kuningan
  [106.8199, -6.2124], // Karet
  [106.8214, -6.2076], // Setiabudi Astra
  [106.8226, -6.2028], // Dukuh Atas
];

export const TJ_CORRIDORS: TjCorridor[] = [
  {
    code: "1",
    name: "Blok M – Kota",
    origin: "Blok M",
    destination: "Kota",
    via: "Sudirman – Thamrin – Monas",
    serviceType: "BRT Utama",
    color: "#D62126",
    textColor: "#FFFFFF",
    status: "disrupted",
    headwayMinutes: 4,
    operatingHours: "05:00 – 22:00 (AMARI 24J)",
    isDualTrackGeometry: false,
    activeFleetCount: 8,
    outboundCoordinates: K1_OUTBOUND,
    inboundCoordinates: [...K1_OUTBOUND].reverse(),
    stops: [
      {
        id: "k1-blok-m",
        name: "Blok M",
        hubId: "HUB_BLOK_M",
        coordinate: [106.8019, -6.2433],
        connectedCorridors: ["1"],
        isBrtIntegrated: true,
      },
      {
        id: "k1-csw",
        name: "CSW / ASEAN",
        hubId: "HUB_CSW",
        coordinate: [106.7987, -6.2385],
        connectedCorridors: ["1", "13"],
        isBrtIntegrated: true,
      },
      {
        id: "k1-bundaran-senayan",
        name: "Bundaran Senayan",
        coordinate: [106.8012, -6.2275],
        connectedCorridors: ["1"],
        isBrtIntegrated: true,
      },
      {
        id: "k1-semanggi",
        name: "Semanggi",
        hubId: "HUB_SEMANGGI",
        coordinate: [106.8136, -6.2215],
        connectedCorridors: ["1", "6B", "9"],
        isBrtIntegrated: true,
      },
      {
        id: "k1-karet",
        name: "Karet",
        hubId: "HUB_KARET",
        coordinate: [106.8199, -6.2124],
        connectedCorridors: ["1", "6B", "B25"],
        isBrtIntegrated: true,
      },
      {
        id: "k1-dukuh-atas",
        name: "Dukuh Atas",
        hubId: "HUB_DUKUH_ATAS",
        coordinate: [106.8226, -6.2028],
        connectedCorridors: ["1", "6B", "B25"],
        isBrtIntegrated: true,
      },
      {
        id: "k1-bundaran-hi",
        name: "Bundaran HI",
        coordinate: [106.8230, -6.1932],
        connectedCorridors: ["1", "6B"],
        isBrtIntegrated: true,
      },
      {
        id: "k1-balai-kota",
        name: "Balai Kota",
        hubId: "HUB_BALAI_KOTA",
        coordinate: [106.8286, -6.1812],
        connectedCorridors: ["1", "6A", "6B"],
        isBrtIntegrated: true,
      },
      {
        id: "k1-monas",
        name: "Monas",
        coordinate: [106.8231, -6.1782],
        connectedCorridors: ["1"],
        isBrtIntegrated: true,
      },
      {
        id: "k1-kota",
        name: "Kota",
        coordinate: [106.8148, -6.1376],
        connectedCorridors: ["1"],
        isBrtIntegrated: true,
      },
    ],
  },
  {
    code: "6A",
    name: "Ragunan – Balai Kota",
    origin: "Ragunan",
    destination: "Balai Kota",
    via: "Kuningan / HR Rasuna Said",
    serviceType: "BRT Utama",
    color: "#1BAC47",
    textColor: "#FFFFFF",
    status: "smooth",
    headwayMinutes: 6,
    operatingHours: "05:00 – 22:00",
    isDualTrackGeometry: false,
    activeFleetCount: 6,
    outboundCoordinates: K6A_OUTBOUND,
    inboundCoordinates: [...K6A_OUTBOUND].reverse(),
    stops: [
      {
        id: "k6a-ragunan",
        name: "Ragunan",
        hubId: "HUB_RAGUNAN",
        coordinate: [106.8190, -6.3060],
        connectedCorridors: ["6A", "6B"],
        isBrtIntegrated: true,
      },
      {
        id: "k6a-tegal-mampang",
        name: "Tegal Mampang",
        hubId: "HUB_TEGAL_MAMPANG",
        coordinate: [106.8256, -6.2429],
        connectedCorridors: ["6A", "6B", "9", "13"],
        isBrtIntegrated: true,
      },
      {
        id: "k6a-kuningan",
        name: "Kuningan",
        hubId: "HUB_KUNINGAN",
        coordinate: [106.8295, -6.2286],
        connectedCorridors: ["6A", "9"],
        isBrtIntegrated: true,
      },
      {
        id: "k6a-setiabudi",
        name: "Setiabudi",
        coordinate: [106.8312, -6.2130],
        connectedCorridors: ["6A"],
        isBrtIntegrated: true,
      },
      {
        id: "k6a-menteng",
        name: "Menteng",
        coordinate: [106.8319, -6.1968],
        connectedCorridors: ["6A"],
        isBrtIntegrated: true,
      },
      {
        id: "k6a-balai-kota",
        name: "Balai Kota",
        hubId: "HUB_BALAI_KOTA",
        coordinate: [106.8286, -6.1812],
        connectedCorridors: ["1", "6A", "6B"],
        isBrtIntegrated: true,
      },
    ],
  },
  {
    code: "6B",
    name: "Ragunan – Balai Kota",
    origin: "Ragunan",
    destination: "Balai Kota",
    via: "Semanggi – Sudirman",
    serviceType: "BRT Utama",
    color: "#1BAC47",
    textColor: "#FFFFFF",
    status: "crowded",
    headwayMinutes: 7,
    operatingHours: "05:00 – 22:00",
    isDualTrackGeometry: false,
    activeFleetCount: 6,
    outboundCoordinates: K6B_OUTBOUND,
    inboundCoordinates: [...K6B_OUTBOUND].reverse(),
    stops: [
      {
        id: "k6b-ragunan",
        name: "Ragunan",
        hubId: "HUB_RAGUNAN",
        coordinate: [106.8190, -6.3060],
        connectedCorridors: ["6A", "6B"],
        isBrtIntegrated: true,
      },
      {
        id: "k6b-tegal-mampang",
        name: "Tegal Mampang",
        hubId: "HUB_TEGAL_MAMPANG",
        coordinate: [106.8256, -6.2429],
        connectedCorridors: ["6A", "6B", "9", "13"],
        isBrtIntegrated: true,
      },
      {
        id: "k6b-semanggi",
        name: "Semanggi",
        hubId: "HUB_SEMANGGI",
        coordinate: [106.8136, -6.2215],
        connectedCorridors: ["1", "6B", "9"],
        isBrtIntegrated: true,
      },
      {
        id: "k6b-karet",
        name: "Karet",
        hubId: "HUB_KARET",
        coordinate: [106.8199, -6.2124],
        connectedCorridors: ["1", "6B", "B25"],
        isBrtIntegrated: true,
      },
      {
        id: "k6b-dukuh-atas",
        name: "Dukuh Atas",
        hubId: "HUB_DUKUH_ATAS",
        coordinate: [106.8226, -6.2028],
        connectedCorridors: ["1", "6B", "B25"],
        isBrtIntegrated: true,
      },
      {
        id: "k6b-balai-kota",
        name: "Balai Kota",
        hubId: "HUB_BALAI_KOTA",
        coordinate: [106.8286, -6.1812],
        connectedCorridors: ["1", "6A", "6B"],
        isBrtIntegrated: true,
      },
    ],
  },
  {
    code: "9",
    name: "Pinang Ranti – Pluit",
    origin: "Pinang Ranti",
    destination: "Pluit",
    via: "Cawang – Pancoran – Gatot Subroto",
    serviceType: "BRT Utama",
    color: "#45A49E",
    textColor: "#FFFFFF",
    status: "disrupted",
    headwayMinutes: 5,
    operatingHours: "05:00 – 22:00 (AMARI 24J)",
    isDualTrackGeometry: false,
    activeFleetCount: 8,
    outboundCoordinates: K9_OUTBOUND,
    inboundCoordinates: [...K9_OUTBOUND].reverse(),
    stops: [
      {
        id: "k9-pinang-ranti",
        name: "Pinang Ranti",
        coordinate: [106.8902, -6.2908],
        connectedCorridors: ["9"],
        isBrtIntegrated: true,
      },
      {
        id: "k9-cawang",
        name: "Cawang",
        hubId: "HUB_CAWANG",
        coordinate: [106.8686, -6.2458],
        connectedCorridors: ["9", "B25"],
        isBrtIntegrated: true,
      },
      {
        id: "k9-pancoran",
        name: "Pancoran",
        hubId: "HUB_PANCORAN",
        coordinate: [106.8432, -6.2427],
        connectedCorridors: ["9", "B25"],
        isBrtIntegrated: true,
      },
      {
        id: "k9-tegal-parang",
        name: "Tegal Parang",
        hubId: "HUB_TEGAL_MAMPANG",
        coordinate: [106.8256, -6.2429],
        connectedCorridors: ["6A", "6B", "9", "13"],
        isBrtIntegrated: true,
      },
      {
        id: "k9-kuningan-barat",
        name: "Kuningan Barat",
        hubId: "HUB_KUNINGAN",
        coordinate: [106.8295, -6.2286],
        connectedCorridors: ["6A", "9"],
        isBrtIntegrated: true,
      },
      {
        id: "k9-semanggi",
        name: "Semanggi",
        hubId: "HUB_SEMANGGI",
        coordinate: [106.8136, -6.2215],
        connectedCorridors: ["1", "6B", "9"],
        isBrtIntegrated: true,
      },
      {
        id: "k9-slipi",
        name: "Slipi",
        coordinate: [106.7985, -6.2008],
        connectedCorridors: ["9"],
        isBrtIntegrated: true,
      },
      {
        id: "k9-pluit",
        name: "Pluit",
        coordinate: [106.7922, -6.1255],
        connectedCorridors: ["9"],
        isBrtIntegrated: true,
      },
    ],
  },
  {
    code: "13",
    name: "CBD Ciledug – Tegal Mampang",
    origin: "CBD Ciledug",
    destination: "Tegal Mampang",
    via: "Jalur Layang CSW – Tendean",
    serviceType: "BRT Utama",
    color: "#7A357B",
    textColor: "#FFFFFF",
    status: "smooth",
    headwayMinutes: 5,
    operatingHours: "05:00 – 22:00",
    isDualTrackGeometry: false,
    activeFleetCount: 6,
    outboundCoordinates: K13_OUTBOUND,
    inboundCoordinates: [...K13_OUTBOUND].reverse(),
    stops: [
      {
        id: "k13-ciledug",
        name: "CBD Ciledug",
        coordinate: [106.7095, -6.2265],
        connectedCorridors: ["13"],
        isBrtIntegrated: true,
      },
      {
        id: "k13-velbak",
        name: "Velbak",
        coordinate: [106.7842, -6.2389],
        connectedCorridors: ["13"],
        isBrtIntegrated: true,
      },
      {
        id: "k13-csw",
        name: "CSW / ASEAN",
        hubId: "HUB_CSW",
        coordinate: [106.7987, -6.2385],
        connectedCorridors: ["1", "13"],
        isBrtIntegrated: true,
      },
      {
        id: "k13-tendean",
        name: "Tendean",
        coordinate: [106.8165, -6.2405],
        connectedCorridors: ["13"],
        isBrtIntegrated: true,
      },
      {
        id: "k13-tegal-mampang",
        name: "Tegal Mampang",
        hubId: "HUB_TEGAL_MAMPANG",
        coordinate: [106.8256, -6.2429],
        connectedCorridors: ["6A", "6B", "9", "13"],
        isBrtIntegrated: true,
      },
    ],
  },
  {
    code: "B25",
    name: "Bekasi – Dukuh Atas",
    origin: "Bekasi Barat",
    destination: "Dukuh Atas",
    via: "Tol Becakayu – Cawang – Karet",
    serviceType: "Transjabodetabek",
    color: "#E5C100",
    textColor: "#000000",
    status: "crowded",
    headwayMinutes: 10,
    operatingHours: "05:30 – 21:30",
    isDualTrackGeometry: false,
    activeFleetCount: 6,
    outboundCoordinates: B25_OUTBOUND,
    inboundCoordinates: [...B25_OUTBOUND].reverse(),
    stops: [
      {
        id: "b25-bekasi",
        name: "Bekasi Barat",
        coordinate: [106.9895, -6.2474],
        connectedCorridors: ["B25"],
        isBrtIntegrated: false,
      },
      {
        id: "b25-cawang",
        name: "Cawang",
        hubId: "HUB_CAWANG",
        coordinate: [106.8686, -6.2458],
        connectedCorridors: ["9", "B25"],
        isBrtIntegrated: true,
      },
      {
        id: "b25-pancoran",
        name: "Pancoran",
        hubId: "HUB_PANCORAN",
        coordinate: [106.8432, -6.2427],
        connectedCorridors: ["9", "B25"],
        isBrtIntegrated: true,
      },
      {
        id: "b25-karet",
        name: "Karet",
        hubId: "HUB_KARET",
        coordinate: [106.8199, -6.2124],
        connectedCorridors: ["1", "6B", "B25"],
        isBrtIntegrated: true,
      },
      {
        id: "b25-dukuh-atas",
        name: "Dukuh Atas",
        hubId: "HUB_DUKUH_ATAS",
        coordinate: [106.8226, -6.2028],
        connectedCorridors: ["1", "6B", "B25"],
        isBrtIntegrated: true,
      },
    ],
  },
];

export const FLEET_CODES_BY_CORRIDOR: Record<string, string[]> = {
  "1": [
    "TJ-0412",
    "TJ-0418",
    "TJ-0425",
    "TJ-0431",
    "TJ-0440",
    "TJ-0452",
    "TJ-0466",
    "TJ-0479",
  ],
  "6A": ["MYS-19011", "MYS-19024", "MYS-19038", "MYS-19042", "MYS-19055", "MYS-19069"],
  "6B": ["DMR-22004", "DMR-22019", "DMR-22031", "DMR-22047", "DMR-22058", "DMR-22063"],
  "9": [
    "MYS-17022",
    "MYS-17035",
    "MYS-17048",
    "MYS-17061",
    "MYS-17074",
    "MYS-17082",
    "MYS-17090",
    "MYS-17104",
  ],
  "13": ["TJ-0711", "TJ-0724", "TJ-0738", "TJ-0745", "TJ-0759", "TJ-0762"],
  B25: ["BMP-24011", "BMP-24018", "BMP-24027", "BMP-24034", "BMP-24049", "BMP-24056"],
};

/**
 * Deterministic seed threads — zero new Date() / Math.random() for SSR safety.
 */
export const INITIAL_THREADS: SocialThread[] = [
  {
    id: "thr-k1-dukuh-atas",
    category: "incident",
    corridorCode: "1",
    hubId: "HUB_DUKUH_ATAS",
    stopName: "Dukuh Atas",
    busCode: "TJ-0412",
    coordinate: [106.82223, -6.205702],
    authorName: "Raka Pratama",
    authorHandle: "@rakapratama",
    title: "Armada TJ-0412 mogok di lajur BRT Dukuh Atas arah Bundaran HI",
    content:
      "Bus gandeng TJ-0412 mengalami gangguan teknis tepat di mulut halte Dukuh Atas arah Kota. Antrean bus di belakang sudah mengular sampai Karet dan headway melambat >15 menit. Disarankan ambil rute memutar via CSW → Koridor 13 → 6A Kuningan.",
    minutesAgo: 6,
    echoCount: 18,
    upvotesCount: 22,
    stillHappeningCount: 14,
    clearedCount: 1,
    status: "active",
    comments: [
      {
        id: "cmt-101",
        authorName: "Nadia Kusuma",
        authorHandle: "@nadiaksm",
        content:
          "Konfirmasi dari Halte Karet, sudah 4 bus tertahan di jalur khusus. Saya pindah ke 13 lalu 6A, jauh lebih lancar.",
        minutesAgo: 4,
        upvotesCount: 9,
        replies: [
          {
            id: "cmt-101-r1",
            authorName: "Tim Pantau TJ Pulse",
            authorHandle: "@tjpulse_mod",
            isModerator: true,
            content:
              "Terima kasih laporannya. Unit derek operasional sedang menuju Dukuh Atas, jalur memutar 1 → 13 → 6A aktif direkomendasikan di perencana transit.",
            minutesAgo: 2,
            upvotesCount: 12,
          },
        ],
      },
      {
        id: "cmt-102",
        authorName: "Dimas Arya",
        authorHandle: "@dimasarya",
        content:
          "Arah sebaliknya (Kota → Blok M) masih bisa melaju pelan, tapi arah utara benar-benar tersendat.",
        minutesAgo: 3,
        upvotesCount: 5,
      },
    ],
  },
  {
    id: "thr-k9-pancoran",
    category: "incident",
    corridorCode: "9",
    hubId: "HUB_PANCORAN",
    stopName: "Pancoran",
    busCode: "MYS-17022",
    coordinate: [106.8372, -6.241672],
    authorName: "Bima Santoso",
    authorHandle: "@bimasantoso",
    title: "Kepadatan parah lajur Pancoran arah Semanggi",
    content:
      "Volume kendaraan dari arah Cawang masuk ke lajur busway dekat Pancoran. Armada MYS-17022 merayap <8 km/jam menuju Tegal Parang dan Semanggi.",
    minutesAgo: 14,
    echoCount: 7,
    upvotesCount: 11,
    stillHappeningCount: 9,
    clearedCount: 2,
    status: "active",
    comments: [
      {
        id: "cmt-201",
        authorName: "Siti Rahma",
        authorHandle: "@sitirahma",
        content:
          "Barusan lewat Pancoran Barat, petugas sudah mulai sterilkan separator tapi antrean masih panjang.",
        minutesAgo: 8,
        upvotesCount: 4,
      },
    ],
  },
  {
    id: "thr-b25-ac-critique",
    category: "critique",
    corridorCode: "B25",
    hubId: "HUB_KARET",
    stopName: "Karet",
    busCode: "BMP-24011",
    authorName: "Fajar Hidayat",
    authorHandle: "@fajarhdy",
    title: "AC kabin belakang BMP-24011 kurang dingin saat jam padat",
    content:
      "Naik B25 dari Dukuh Atas arah Bekasi via Tol Becakayu. Blower bagian belakang terasa hangat sejak Karet, mohon pengecekan berkala di pool agar perjalanan tol tetap nyaman.",
    minutesAgo: 38,
    echoCount: 5,
    upvotesCount: 19,
    stillHappeningCount: 0,
    clearedCount: 0,
    followUpStatus: "Ditindaklanjuti",
    comments: [
      {
        id: "cmt-301",
        authorName: "Ayu Lestari",
        authorHandle: "@ayulestari",
        content:
          "Betul, kemarin sore juga sempat naik armada yang sama di jam 18.00, bagian depan dingin tapi belakang pengap.",
        minutesAgo: 26,
        upvotesCount: 7,
        replies: [
          {
            id: "cmt-301-r1",
            authorName: "Moderator Operasional",
            authorHandle: "@tj_care_mod",
            isModerator: true,
            content:
              "Laporan kode lambung BMP-24011 sudah dicatat ke tiket perawatan armada harian untuk inspeksi kompresor AC kabin belakang.",
            minutesAgo: 15,
            upvotesCount: 14,
          },
        ],
      },
    ],
  },
  {
    id: "thr-k13-csw-suggestion",
    category: "suggestion",
    corridorCode: "13",
    hubId: "HUB_CSW",
    stopName: "CSW / ASEAN",
    authorName: "Tania Wijaya",
    authorHandle: "@taniawjy",
    title: "Usulan garis pemisah antrean lebih tegas di peron CSW lantai atas",
    content:
      "Saat jam berangkat kerja, antrean penumpang tujuan Ciledug dan Tegal Mampang sering menyatu di tengah selasar CSW. Penambahan marka lantai monokrom kontras tinggi & papan arah gantung akan mempercepat boarding.",
    minutesAgo: 55,
    echoCount: 4,
    upvotesCount: 28,
    stillHappeningCount: 0,
    clearedCount: 0,
    followUpStatus: "Ramai Didukung",
    comments: [
      {
        id: "cmt-401",
        authorName: "Hendra Gunawan",
        authorHandle: "@hendrag",
        content:
          "Setuju banget, terutama buat penumpang transit dari Koridor 1 yang baru naik eskalator.",
        minutesAgo: 40,
        upvotesCount: 8,
      },
    ],
  },
  {
    id: "thr-k6a-kuningan-appreciation",
    category: "appreciation",
    corridorCode: "6A",
    hubId: "HUB_KUNINGAN",
    stopName: "Kuningan",
    authorName: "Laras Putri",
    authorHandle: "@larasputri",
    title: "Headway Koridor 6A via Kuningan pagi ini sangat konsisten",
    content:
      "Apresiasi untuk operasional Koridor 6A dan kebersihan Halte Kuningan. Jeda antarbus stabil di kisaran 5–6 menit sehingga jadi jalur alternatif andalan menuju Balai Kota.",
    minutesAgo: 72,
    echoCount: 3,
    upvotesCount: 16,
    stillHappeningCount: 0,
    clearedCount: 0,
    followUpStatus: "Selesai",
    comments: [],
  },
  {
    id: "thr-k6b-driver-appreciation",
    category: "appreciation",
    corridorCode: "6B",
    hubId: "HUB_SEMANGGI",
    stopName: "Semanggi",
    authorName: "Reza Mahendra",
    authorHandle: "@rezamhd",
    title: "Pramudi 6B sangat informatif mengumumkan halte transit",
    content:
      "Terima kasih untuk pramudi armada DMR-22019 Koridor 6B yang selalu mengingatkan penumpang titik transit Semanggi dan Karet dengan jelas sebelum pintu terbuka.",
    minutesAgo: 95,
    echoCount: 2,
    upvotesCount: 13,
    stillHappeningCount: 0,
    clearedCount: 0,
    followUpStatus: "Menunggu Respons",
    comments: [],
  },
];
