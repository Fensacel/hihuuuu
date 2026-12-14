export type LngLat = [number, number];

export type ServiceType =
  | "BRT Utama"
  | "Transjabodetabek"
  | "Non-BRT"
  | "Mikrotrans"
  | "AMARI 24J";

export type CorridorStatus = "smooth" | "crowded" | "disrupted";

export type DirectionType = "outbound" | "inbound";

export type HubId =
  | "HUB_BLOK_M"
  | "HUB_CSW"
  | "HUB_SEMANGGI"
  | "HUB_KARET"
  | "HUB_DUKUH_ATAS"
  | "HUB_TEGAL_MAMPANG"
  | "HUB_KUNINGAN"
  | "HUB_BALAI_KOTA"
  | "HUB_CAWANG"
  | "HUB_PANCORAN";

export interface TjHubInfo {
  id: HubId;
  name: string;
  shortName: string;
  coordinate: LngLat;
  corridors: string[];
}

export interface TjStop {
  id: string;
  name: string;
  hubId?: HubId;
  coordinate: LngLat;
  connectedCorridors: string[];
  isBrtIntegrated: boolean;
}

export interface TjCorridor {
  code: string;
  name: string;
  origin: string;
  destination: string;
  via: string;
  serviceType: ServiceType;
  color: string;
  textColor: string;
  status: CorridorStatus;
  headwayMinutes: number;
  operatingHours: string;
  isDualTrackGeometry: boolean;
  stops: TjStop[];
  outboundCoordinates: LngLat[];
  inboundCoordinates: LngLat[];
  activeFleetCount: number;
}

export type BusMotionStatus =
  | "Berhenti di halte"
  | "Menambah kecepatan"
  | "Melaju stabil"
  | "Mendekati halte"
  | "Tertahan lalu lintas"
  | "Isi BBM / BBG"
  | "Sedang ngecas (EV)"
  | "Istirahat / Break"
  | "Armada trouble";

export type CrewRole = "Pramudi" | "Pramugara (PLB)";

export type BusOperationalStatus =
  | "operating"
  | "refueling"
  | "charging_ev"
  | "break"
  | "trouble";

export interface BusCrewBroadcast {
  busId: string;
  busCode: string;
  corridorCode: string;
  status: BusOperationalStatus;
  crewRole: CrewRole;
  crewName: string;
  estimatedMinutes?: number;
  batteryPercent?: number;
  note?: string;
  updatedClockWib: string;
  updatedAtMs: number;
}

export type BusDataSource = "schedule" | "live_gps";

export interface SimulatedBus {
  id: string;
  busCode: string;
  corridorCode: string;
  direction: DirectionType;
  distanceMeters: number;
  speedKmh: number;
  baseSpeedKmh: number;
  bearing: number;
  coordinate: LngLat;
  dataSource: BusDataSource;
  crowdContributors: number;
  delayMinutes: number;
  motionStatus: BusMotionStatus;
  isStalled: boolean;
  dwellRemainingSec: number;
  lastStoppedIndex: number;
}

export interface BusTelemetrySnapshot {
  id: string;
  busCode: string;
  corridorCode: string;
  direction: DirectionType;
  directionLabel: string;
  speedKmh: number;
  motionStatus: BusMotionStatus;
  dataSource: BusDataSource;
  crowdContributors: number;
  delayMinutes: number;
  prevStopName: string;
  prevStopTime: string;
  nextStopName: string;
  nextStopEtaTime: string;
  nextStopEtaMinutes: number;
  remainingKm: number;
  segmentProgress: number;
  departureTime: string;
  arrivalTime: string;
  currentStopIndex: number;
  orderedStops: TjStop[];
  distanceMeters: number;
  totalRouteMeters: number;
  coordinate: LngLat;
  isStalled: boolean;
  operationalStatus: BusOperationalStatus;
  crewBroadcast?: BusCrewBroadcast | null;
}

export type ThreadCategory =
  | "incident"
  | "critique"
  | "suggestion"
  | "appreciation";

export type IncidentStatus = "active" | "resolved";

export type FollowUpStatus =
  | "Menunggu Respons"
  | "Ramai Didukung"
  | "Ditindaklanjuti"
  | "Selesai";

export interface ThreadComment {
  id: string;
  authorName: string;
  authorHandle: string;
  isModerator?: boolean;
  content: string;
  minutesAgo: number;
  upvotesCount: number;
  replies?: ThreadComment[];
}

export interface SocialThread {
  id: string;
  category: ThreadCategory;
  corridorCode: string;
  hubId?: HubId;
  stopName?: string;
  busCode?: string;
  coordinate?: LngLat;
  authorName: string;
  authorHandle: string;
  title: string;
  content: string;
  minutesAgo: number;
  echoCount: number;
  upvotesCount: number;
  stillHappeningCount: number;
  clearedCount: number;
  status?: IncidentStatus;
  followUpStatus?: FollowUpStatus;
  comments: ThreadComment[];
  userEchoed?: boolean;
  userUpvoted?: boolean;
  userVotedStill?: boolean;
  userVotedCleared?: boolean;
  isOfficialCrew?: boolean;
  crewRole?: CrewRole;
  archived?: boolean;
  resolvedByAdmin?: boolean;
}

export interface TransitTransferPoint {
  hubId: HubId;
  stopName: string;
  coordinate: LngLat;
  fromCorridor: string;
  toCorridor: string;
}

export interface TransitLeg {
  corridorCode: string;
  corridorName: string;
  color: string;
  textColor: string;
  fromStopName: string;
  toStopName: string;
  fromHubId?: HubId;
  toHubId?: HubId;
  stopCount: number;
  durationMinutes: number;
  distanceKm: number;
  coordinates: LngLat[];
  isCrowded?: boolean;
}

export interface TransitItinerary {
  id: string;
  originHubId: HubId;
  destinationHubId: HubId;
  originName: string;
  destinationName: string;
  legs: TransitLeg[];
  transfers: TransitTransferPoint[];
  totalDurationMinutes: number;
  totalDistanceKm: number;
  transferCount: number;
  fareLabel: string;
  avoidedIncidents: string[];
  isDetour: boolean;
}

export type SnapState = "peek" | "half" | "full";

export type ActiveTab = "routes" | "feed";

export interface NewThreadDraft {
  category: ThreadCategory;
  corridorCode: string;
  hubId?: HubId;
  stopName?: string;
  coordinate?: LngLat;
  busCode?: string;
  title: string;
  content: string;
}

export interface UserProfile {
  name: string;
  handle: string;
  roleTitle: string;
  primaryCorridor: string;
  joinedLabel: string;
  liveGpsSessions: number;
  verificationsCount: number;
}
