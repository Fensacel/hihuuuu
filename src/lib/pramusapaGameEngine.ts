import type { HubId, SocialThread } from "@/types/tj";
import { INITIAL_THREADS, TJ_CORRIDORS, TJ_HUBS } from "@/data/mockTjData";
import { findBestTjRoute } from "@/lib/tjTransitRouter";

export type GameLevel = 1 | 2 | 3;

export type NpcProblemKind = "route_question" | "tap_in_help";

export interface RouteChoiceOption {
  id: string;
  label: string;
  sublabel: string;
  corridorBadges: string[];
  isCorrect: boolean;
  explanation: string;
}

export interface NpcScenario {
  id: string;
  kind: NpcProblemKind;
  level: GameLevel;
  passengerName: string;
  originHubId: HubId;
  destinationHubId: HubId;
  questionText: string;
  choices: RouteChoiceOption[];
  rewardScore: number;
  isTransitScenario: boolean;
  isEmergencyScenario: boolean;
}

export interface ShiftMission {
  id: string;
  title: string;
  target: number;
  current: number;
}

export const GAME_CORE_CORRIDORS = TJ_CORRIDORS; // 1, 6A, 6B, 9, 13, B25

/**
 * Builds active thread array used by the real Dijkstra transit router inside the game.
 * In Level 1 & 2, corridors run smoothly. In Level 3 (Mode Darurat), Koridor 1 at Dukuh Atas
 * is disrupted so the router automatically computes the real intra-TJ detour!
 */
export function getGameSimulationThreads(
  incidentActive: boolean
): SocialThread[] {
  if (!incidentActive) return [];
  const k1Incident = INITIAL_THREADS.find((t) => t.id === "thr-k1-dukuh-atas");
  return k1Incident
    ? [{ ...k1Incident, status: "active", archived: false }]
    : [];
}

function getCorridorRouteSummary(
  originHubId: HubId,
  destinationHubId: HubId,
  incidentActive: boolean
) {
  const threads = getGameSimulationThreads(incidentActive);
  return findBestTjRoute(
    GAME_CORE_CORRIDORS,
    threads,
    originHubId,
    destinationHubId,
    incidentActive
  );
}

const PASSENGER_NAMES = [
  "Budi (Karyawan)",
  "Siti (Mahasiswi)",
  "Pak Hendra",
  "Nadia (Komuter)",
  "Rizky (Anak Magang)",
  "Bu Dewi",
  "Dimas (Desainer)",
  "Rani (Warga Bekasi)",
  "Mas Fajar",
  "Tante Linda",
];

function formatChoiceFromItinerary(
  originHubId: HubId,
  destinationHubId: HubId,
  incidentActive: boolean,
  fallbackCorridors: string[],
  fallbackLabel: string,
  fallbackSub: string
): { label: string; sublabel: string; badges: string[] } {
  const itn = getCorridorRouteSummary(
    originHubId,
    destinationHubId,
    incidentActive
  );
  if (!itn || itn.legs.length === 0) {
    return {
      label: fallbackLabel,
      sublabel: fallbackSub,
      badges: fallbackCorridors,
    };
  }
  const badges = itn.legs.map((l) => l.corridorCode);
  if (itn.legs.length === 1) {
    return {
      label: `Koridor ${itn.legs[0].corridorCode} (Langsung)`,
      sublabel: `Dari ${TJ_HUBS[originHubId].shortName} → ${TJ_HUBS[destinationHubId].shortName} (±${itn.totalDurationMinutes} mnt)`,
      badges,
    };
  }
  const transferNames = itn.transfers.map((t) => t.stopName).join(" → ");
  return {
    label: badges.map((b) => `K${b}`).join(" → "),
    sublabel: `Transit ${transferNames} · Tetap Rp3.500 (±${itn.totalDurationMinutes} mnt)`,
    badges,
  };
}

function shuffleDeterministic<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let s = seed;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) % 4294967296;
    const j = s % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Generates a real TransJakarta passenger scenario verified against TJ PULSE's
 * live Dijkstra router (`findBestTjRoute`).
 */
export function generatePassengerScenario(
  level: GameLevel,
  incidentActive: boolean,
  serial: number,
  preferTapIn = false
): NpcScenario {
  const passengerName = PASSENGER_NAMES[serial % PASSENGER_NAMES.length];

  // 1. Tap-In / Platform Etiquette Helper ("..." NPC bubble)
  if (preferTapIn) {
    const tapTemplates: Array<{
      q: string;
      correct: { label: string; sublabel: string; exp: string };
      wrongs: Array<{ label: string; sublabel: string; exp: string }>;
    }> = [
      {
        q: "Mas, kartu uang elektronik saya kok nggak kebaca di gate tap-in? Lampunya kedip merah terus...",
        correct: {
          label: "Cek saldo minimal Rp3.500 & tempel rata 2 detik",
          sublabel: "Arahkan cek saldo di mesin EDC / top-up di loket",
          exp: "Tepat! Saldo minimal Rp3.500 wajib tersedia dan kartu ditempel tenang di reader.",
        },
        wrongs: [
          {
            label: "Suruh langsung melompati palang gate",
            sublabel: "Biar cepat masuk peron",
            exp: "Wah, itu melanggar aturan keselamatan & tiket TransJakarta!",
          },
          {
            label: "Minta bayar tunai Rp5.000 di pintu bus",
            sublabel: "Bayar langsung ke pramudi",
            exp: "TransJakarta 100% non-tunai (kartu uang elektronik / QRIS Tije).",
          },
        ],
      },
      {
        q: "Permisi kak, saya mau transit dari Koridor 1 ke Koridor 13 di CSW. Harus tap-out bayar lagi nggak ya?",
        correct: {
          label: "Tidak perlu tap-out! Jalan lewat jembatan integrasi",
          sublabel: "Gratis integrasi BRT tetap 1x tarif Rp3.500",
          exp: "Betul! Selama di dalam area integrasi halte BRT, pindah koridor tetap Rp3.500.",
        },
        wrongs: [
          {
            label: "Wajib tap-out keluar halte lalu tap-in ulang",
            sublabel: "Bayar Rp3.500 lagi di lantai atas",
            exp: "Salah! Tap-out keluar membuat penumpang terkena tarif ganda.",
          },
          {
            label: "Naik ojek dulu karena CSW tidak nyambung",
            sublabel: "Koridor 1 dan 13 terpisah",
            exp: "CSW / ASEAN justru hub integrasi resmi antara Koridor 1 dan Koridor 13!",
          },
        ],
      },
      {
        q: "Kak, antrean di Pintu A penuh banget. Boleh nggak saya berdiri mepet garis kuning pembatas?",
        correct: {
          label: "Minta berdiri di belakang garis aman & dahulukan penumpang turun",
          sublabel: "Tertib antre di sisi kanan-kiri pintu peron",
          exp: "Mantap! Berdiri di belakang garis kuning menjaga keselamatan saat pintu otomatis buka.",
        },
        wrongs: [
          {
            label: "Persilakan berdiri tepat di depan pintu tengah",
            sublabel: "Biar langsung duluan masuk saat pintu buka",
            exp: "Berbahaya dan menghalangi penumpang yang hendak turun dari bus!",
          },
          {
            label: "Suruh ketuk-ketuk kaca bus biar cepat dibuka",
            sublabel: "Biar pramudi cepat merespons",
            exp: "Tidak aman! Pintu peron hanya dibuka setelah bus berhenti sempurna di titiknya.",
          },
        ],
      },
    ];

    const tpl = tapTemplates[serial % tapTemplates.length];
    const choices: RouteChoiceOption[] = shuffleDeterministic(
      [
        {
          id: "c-ok",
          label: tpl.correct.label,
          sublabel: tpl.correct.sublabel,
          corridorBadges: ["TJ"],
          isCorrect: true,
          explanation: tpl.correct.exp,
        },
        ...tpl.wrongs.map((w, i) => ({
          id: `c-w-${i}`,
          label: w.label,
          sublabel: w.sublabel,
          corridorBadges: ["!"],
          isCorrect: false,
          explanation: w.exp,
        })),
      ],
      serial + 17
    );

    return {
      id: `scn-tap-${serial}`,
      kind: "tap_in_help",
      level,
      passengerName,
      originHubId: "HUB_DUKUH_ATAS",
      destinationHubId: "HUB_CSW",
      questionText: tpl.q,
      choices,
      rewardScore: 90,
      isTransitScenario: false,
      isEmergencyScenario: false,
    };
  }

  // 2. LEVEL 3 — MODE DARURAT (Incident Detour verified by Dijkstra!)
  if (level === 3 && incidentActive) {
    const emergencyTemplates: Array<{
      origin: HubId;
      dest: HubId;
      q: string;
      trapCode: string;
      trapDesc: string;
      wrongCode: string;
      wrongDesc: string;
    }> = [
      {
        origin: "HUB_BLOK_M",
        dest: "HUB_BALAI_KOTA",
        q: "Mas! Katanya Koridor 1 macet parah & mogok di Dukuh Atas! Saya dari Blok M harus cepat ke Balai Kota, naik rute memutar yang mana?",
        trapCode: "1",
        trapDesc: "Tetap naik Koridor 1 langsung (terjebak kendala Dukuh Atas!)",
        wrongCode: "B25",
        wrongDesc: "Naik B25 ke arah Bekasi Barat",
      },
      {
        origin: "HUB_CSW",
        dest: "HUB_BALAI_KOTA",
        q: "Kak, Sudirman–Dukuh Atas lagi terkendala! Dari CSW / ASEAN ke Balai Kota paling aman memutar lewat rute apa?",
        trapCode: "1",
        trapDesc: "Tetap paksa naik Koridor 1 melewati Dukuh Atas",
        wrongCode: "9",
        wrongDesc: "Naik Koridor 9 ke arah Pluit",
      },
      {
        origin: "HUB_SEMANGGI",
        dest: "HUB_BALAI_KOTA",
        q: "Gawat, Dukuh Atas lagi mogok! Dari Semanggi mau ke Balai Kota sebaiknya putar balik/transit lewat koridor mana?",
        trapCode: "6B",
        trapDesc: "Tetap naik Koridor 6B lurus lewat Dukuh Atas",
        wrongCode: "13",
        wrongDesc: "Naik Koridor 13 ke arah Ciledug",
      },
    ];

    const tpl = emergencyTemplates[serial % emergencyTemplates.length];
    const optimal = formatChoiceFromItinerary(
      tpl.origin,
      tpl.dest,
      true,
      ["13", "6A"],
      "K13 → K6A (Via Kuningan)",
      "Memutar aman lewat Tegal Mampang & Kuningan · Rp3.500"
    );

    const choices = shuffleDeterministic<RouteChoiceOption>(
      [
        {
          id: "em-opt",
          label: optimal.label,
          sublabel: optimal.sublabel,
          corridorBadges: optimal.badges,
          isCorrect: true,
          explanation: `Cerdas! Rute memutar ${optimal.badges.map((b) => `K${b}`).join(" → ")} menghindari titik kendala Dukuh Atas dan tetap Rp3.500.`,
        },
        {
          id: "em-trap",
          label: `Koridor ${tpl.trapCode} (Langsung)`,
          sublabel: tpl.trapDesc,
          corridorBadges: [tpl.trapCode],
          isCorrect: false,
          explanation: `Aduh! Koridor ${tpl.trapCode} sedang terkendala parah di Dukuh Atas! Cek HP Dinas dulu sebelum mengarahkan.`,
        },
        {
          id: "em-wrong",
          label: `Koridor ${tpl.wrongCode}`,
          sublabel: tpl.wrongDesc,
          corridorBadges: [tpl.wrongCode],
          isCorrect: false,
          explanation: `Salah arah! Koridor ${tpl.wrongCode} menjauh dari tujuan ${TJ_HUBS[tpl.dest].shortName}.`,
        },
      ],
      serial + 73
    );

    return {
      id: `scn-em-${serial}`,
      kind: "route_question",
      level: 3,
      passengerName,
      originHubId: tpl.origin,
      destinationHubId: tpl.dest,
      questionText: tpl.q,
      choices,
      rewardScore: 180,
      isTransitScenario: true,
      isEmergencyScenario: true,
    };
  }

  // 3. LEVEL 2 — MULTI-HOP TRANSIT (1x–2x Pindah, verified by Dijkstra!)
  if (level >= 2) {
    const transitTemplates: Array<{
      origin: HubId;
      dest: HubId;
      q: string;
      wrongs: Array<{ badges: string[]; label: string; sub: string; exp: string }>;
    }> = [
      {
        origin: "HUB_BLOK_M",
        dest: "HUB_KUNINGAN",
        q: "Permisi mas, saya di Blok M mau ke Kuningan (HR Rasuna Said). Harus transit naik koridor apa saja ya?",
        wrongs: [
          {
            badges: ["1"],
            label: "Koridor 1 saja (Langsung)",
            sub: "Langsung turun di Kuningan",
            exp: "Koridor 1 melewati Sudirman–Thamrin, tidak melewati HR Rasuna Said Kuningan!",
          },
          {
            badges: ["B25"],
            label: "Rute B25 (Langsung)",
            sub: "Naik dari Blok M ke Kuningan",
            exp: "Rute B25 melayani Bekasi – Dukuh Atas, tidak masuk Halte Blok M.",
          },
        ],
      },
      {
        origin: "HUB_CAWANG",
        dest: "HUB_CSW",
        q: "Kak, saya baru turun di Cawang mau lanjut ke Halte CSW / ASEAN. Transitnya lewat koridor mana?",
        wrongs: [
          {
            badges: ["6A"],
            label: "Koridor 6A (Langsung)",
            sub: "Langsung dari Cawang ke CSW",
            exp: "Koridor 6A melayani Ragunan – Balai Kota via Kuningan, tidak lewat Cawang.",
          },
          {
            badges: ["1"],
            label: "Koridor 1 (Langsung)",
            sub: "Naik Koridor 1 dari Cawang",
            exp: "Koridor 1 tidak melayani Halte Cawang (poros Blok M – Kota).",
          },
        ],
      },
      {
        origin: "HUB_CSW",
        dest: "HUB_PANCORAN",
        q: "Mas, dari CSW / ASEAN mau ke Pancoran naik TransJakarta koridor apa lalu transit di mana?",
        wrongs: [
          {
            badges: ["6B"],
            label: "Koridor 6B (Langsung)",
            sub: "Dari CSW langsung ke Pancoran",
            exp: "Koridor 6B tidak berhenti di CSW maupun Pancoran!",
          },
          {
            badges: ["1"],
            label: "Koridor 1 → Turun Balai Kota",
            sub: "Jalan kaki dari Balai Kota ke Pancoran",
            exp: "Jauh sekali! Dari CSW cukup naik Koridor 13 ke Tegal Mampang lalu Koridor 9 ke Pancoran.",
          },
        ],
      },
      {
        origin: "HUB_DUKUH_ATAS",
        dest: "HUB_CAWANG",
        q: "Mas, dari Dukuh Atas mau ke Cawang naik bus apa ya yang paling praktis?",
        wrongs: [
          {
            badges: ["13"],
            label: "Koridor 13 (Langsung)",
            sub: "Naik jalur layang dari Dukuh Atas",
            exp: "Koridor 13 beroperasi di jalur layang Ciledug – Tegal Mampang, tidak ke Dukuh Atas.",
          },
          {
            badges: ["6A"],
            label: "Koridor 6A → Turun Ragunan",
            sub: "Lanjut ke Ragunan dulu",
            exp: "Terlalu memutar jauh! Ada B25 langsung Dukuh Atas – Cawang.",
          },
        ],
      },
    ];

    const tpl = transitTemplates[serial % transitTemplates.length];
    const optimal = formatChoiceFromItinerary(
      tpl.origin,
      tpl.dest,
      false,
      ["1", "13", "6A"],
      "K1 → K13 → K6A",
      "Transit di CSW & Tegal Mampang"
    );

    const choices = shuffleDeterministic<RouteChoiceOption>(
      [
        {
          id: "tr-opt",
          label: optimal.label,
          sublabel: optimal.sublabel,
          corridorBadges: optimal.badges,
          isCorrect: true,
          explanation: `Tepat sekali! Rute ${optimal.badges.map((b) => `K${b}`).join(" → ")} terverifikasi router TransJakarta (${optimal.sublabel}).`,
        },
        ...tpl.wrongs.map((w, i) => ({
          id: `tr-w-${i}`,
          label: w.label,
          sublabel: w.sub,
          corridorBadges: w.badges,
          isCorrect: false,
          explanation: w.exp,
        })),
      ],
      serial + 41
    );

    return {
      id: `scn-tr-${serial}`,
      kind: "route_question",
      level: 2,
      passengerName,
      originHubId: tpl.origin,
      destinationHubId: tpl.dest,
      questionText: tpl.q,
      choices,
      rewardScore: 140,
      isTransitScenario: optimal.badges.length > 1,
      isEmergencyScenario: false,
    };
  }

  // 4. LEVEL 1 — DIRECT CORRIDOR ROUTES
  const directTemplates: Array<{
    origin: HubId;
    dest: HubId;
    correctCode: string;
    q: string;
    wrongs: Array<{ code: string; sub: string }>;
  }> = [
    {
      origin: "HUB_DUKUH_ATAS",
      dest: "HUB_BLOK_M",
      correctCode: "1",
      q: "Mas, saya di Dukuh Atas mau ke Blok M. Naik koridor nomor berapa ya?",
      wrongs: [
        { code: "9", sub: "Pinang Ranti – Pluit via Gatot Subroto" },
        { code: "13", sub: "CBD Ciledug – Tegal Mampang (Layang)" },
      ],
    },
    {
      origin: "HUB_BALAI_KOTA",
      dest: "HUB_KUNINGAN",
      correctCode: "6A",
      q: "Permisi kak, dari Balai Kota mau ke HR Rasuna Said Kuningan langsung naik koridor berapa?",
      wrongs: [
        { code: "1", sub: "Blok M – Kota via Sudirman" },
        { code: "B25", sub: "Bekasi – Dukuh Atas via Tol Becakayu" },
      ],
    },
    {
      origin: "HUB_CAWANG",
      dest: "HUB_SEMANGGI",
      correctCode: "9",
      q: "Mas, dari Cawang mau langsung ke Semanggi lewat Pancoran & Gatot Subroto naik apa?",
      wrongs: [
        { code: "1", sub: "Blok M – Kota via Sudirman" },
        { code: "6A", sub: "Ragunan – Balai Kota via Kuningan" },
      ],
    },
    {
      origin: "HUB_CSW",
      dest: "HUB_TEGAL_MAMPANG",
      correctCode: "13",
      q: "Kak, dari CSW mau lewat jalur layang ke Tegal Mampang naik koridor nomor berapa?",
      wrongs: [
        { code: "6B", sub: "Ragunan – Balai Kota via Semanggi" },
        { code: "B25", sub: "Bekasi – Dukuh Atas via Tol" },
      ],
    },
    {
      origin: "HUB_DUKUH_ATAS",
      dest: "HUB_PANCORAN",
      correctCode: "B25",
      q: "Mas, dari Dukuh Atas mau ke Pancoran arah Bekasi via Transjabodetabek naik kode rute apa?",
      wrongs: [
        { code: "1", sub: "Blok M – Kota" },
        { code: "13", sub: "Ciledug – Tegal Mampang" },
      ],
    },
    {
      origin: "HUB_SEMANGGI",
      dest: "HUB_BALAI_KOTA",
      correctCode: "6B",
      q: "Permisi, dari Semanggi mau ke Balai Kota langsung via Sudirman–Thamrin naik yang mana?",
      wrongs: [
        { code: "9", sub: "Pinang Ranti – Pluit" },
        { code: "13", sub: "Ciledug – Tegal Mampang" },
      ],
    },
  ];

  const tpl = directTemplates[serial % directTemplates.length];
  const corObj = GAME_CORE_CORRIDORS.find((c) => c.code === tpl.correctCode);
  const choices = shuffleDeterministic<RouteChoiceOption>(
    [
      {
        id: "dir-ok",
        label: `Koridor ${tpl.correctCode} (Pintu Peron ${["A", "B", "C"][serial % 3]})`,
        sublabel: corObj ? `${corObj.name} · ${corObj.via}` : "Jalur BRT Utama",
        corridorBadges: [tpl.correctCode],
        isCorrect: true,
        explanation: `Betul! Koridor ${tpl.correctCode} (${corObj?.name ?? ""}) melayani ${TJ_HUBS[tpl.origin].shortName} → ${TJ_HUBS[tpl.dest].shortName} langsung.`,
      },
      ...tpl.wrongs.map((w, i) => ({
        id: `dir-w-${i}`,
        label: `Koridor ${w.code}`,
        sublabel: w.sub,
        corridorBadges: [w.code],
        isCorrect: false,
        explanation: `Kurang tepat! Koridor ${w.code} melayani ${w.sub}, bukan rute langsung ${TJ_HUBS[tpl.origin].shortName} → ${TJ_HUBS[tpl.dest].shortName}.`,
      })),
    ],
    serial + 11
  );

  return {
    id: `scn-dir-${serial}`,
    kind: "route_question",
    level: 1,
    passengerName,
    originHubId: tpl.origin,
    destinationHubId: tpl.dest,
    questionText: tpl.q,
    choices,
    rewardScore: 100,
    isTransitScenario: false,
    isEmergencyScenario: false,
  };
}

export function getCorridorColor(code: string): {
  bg: string;
  text: string;
} {
  const c = GAME_CORE_CORRIDORS.find((item) => item.code === code);
  if (c) return { bg: c.color, text: c.textColor };
  if (code === "TJ") return { bg: "#0E3C8C", text: "#FFFFFF" };
  return { bg: "#475569", text: "#FFFFFF" };
}
