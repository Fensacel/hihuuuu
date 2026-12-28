export type LngLat = [number, number];

export type ServiceType =
  | "BRT Utama"
  | "Transjabodetabek"
  | "Non-BRT"
  | "Mikrotrans"
  | "AMARI 24J"
  | "KRL";

export type CorridorStatus = "smooth" | "crowded" | "disrupted";

export type DirectionType = "outbound" | "inbound";

export type HubId =
  | "HUB_RAGUNAN"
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
  stationId?: string;
  platformId?: string;
  headsign?: string;
  shapeIndex?: number;
  minutesToNext?: number;
  approximate?: boolean;
  transferTo?: string[];
  noPickup?: boolean;
  noDropOff?: boolean;
  id: string;
  name: string;
  hubId?: HubId;
  coordinate: LngLat;
  connectedCorridors: string[];
  isBrtIntegrated: boolean;
}

export interface ServiceCalendar {
  weekdays: string;
  start: string;
  end: string;
}

export interface TripVariant {
  headwayMinutes: number;
  tripId: string;
  stops: TjStop[];
  coordinates: LngLat[];
  headsign: string;
  hours: string;
  calendar: ServiceCalendar;
}

export interface TjCorridor {
  calendar?: ServiceCalendar;
  variants?: TripVariant[];
  inboundService?: { hours: string; headwayMinutes: number };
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
  inboundStops?: TjStop[];
  outboundHeadsign?: string;
  inboundHeadsign?: string;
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

export type BusDataSource = "simulation" | "demo" | "live_gps";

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
  dwellSeconds: number;
  id: string;
  busCode: string;
  corridorCode: string;
  direction: DirectionType;
  directionLabel: string;
  speedKmh: number;
  motionStatus: BusMotionStatus;
  dataSource: BusDataSource;
  fixTimestamp?: number;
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
  | "lost_found"
  | "critique"
  | "suggestion"
  | "appreciation";

export type LostFoundType = "lost" | "found";

export type IncidentStatus = "active" | "resolved";

export type IncidentSeverity = "normal" | "danger";

export type FollowUpStatus =
  | "Menunggu Respons"
  | "Ramai Didukung"
  | "Ditindaklanjuti"
  | "Selesai";

export interface ThreadComment {
  createdAtMs?: number;
  id: string;
  authorName: string;
  authorHandle: string;
  authorUid?: string;
  authorPhotoURL?: string;
  isModerator?: boolean;
  content: string;
  minutesAgo: number;
  upvotesCount: number;
  replies?: ThreadComment[];
}

export interface SocialThread {
  createdAtMs?: number;
  updatedAtMs?: number;
  id: string;
  category: ThreadCategory;
  corridorCode: string;
  hubId?: HubId;
  stopName?: string;
  busCode?: string;
  coordinate?: LngLat;
  authorName: string;
  authorHandle: string;
  authorUid?: string;
  authorPhotoURL?: string;
  title: string;
  content: string;
  minutesAgo: number;
  echoCount: number;
  upvotesCount: number;
  stillHappeningCount: number;
  clearedCount: number;
  status?: IncidentStatus;
  severity?: IncidentSeverity;
  lostFoundType?: LostFoundType;
  imageUrl?: string;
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

export interface TransitStopOption {
  id: string;
  name: string;
  coordinate: LngLat;
  corridors: string[];
  serviceTypes: ServiceType[];
  isBrt: boolean;
  isPopularHub: boolean;
  hubId?: HubId;
}

export interface TransitTransferPoint {
  stopId: string;
  hubId?: HubId;
  stopName: string;
  toStopName?: string;
  walkMeters?: number;
  walk?: TransitWalk;
  officialTransfer?: boolean;
  coordinate: LngLat;
  fromCorridor: string;
  toCorridor: string;
}

export interface TransitLeg {
  railStops?: { id: string; index: number }[];
  variant?: string;
  approximate?: boolean;
  corridorCode: string;
  corridorName: string;
  directionHeadsign: string;
  serviceType: ServiceType;
  color: string;
  textColor: string;
  fromStopName: string;
  toStopName: string;
  fromHubId?: string;
  toHubId?: string;
  stopCount: number;
  stopNames: string[];
  durationMinutes: number;
  distanceKm: number;
  coordinates: LngLat[];
  isCrowded?: boolean;
}

export interface TransitWalk {
  meters: number;
  from: LngLat;
  to: LngLat;
}

export interface TransitItinerary {
  startWalk?: TransitWalk;
  endWalk?: TransitWalk;
  remainingIncidents: string[];
  id: string;
  originHubId: string;
  destinationHubId: string;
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
  severity?: IncidentSeverity;
  lostFoundType?: LostFoundType;
  imageUrl?: string;
  corridorCode: string;
  hubId?: HubId;
  stopName?: string;
  coordinate?: LngLat;
  busCode?: string;
  title: string;
  content: string;
}

export type UserRole = "user" | "crew" | "admin";

export type NotificationType =
  | "danger_alert"
  | "lost_found_alert"
  | "hype_incident"
  | "thread_echo"
  | "thread_reply"
  | "admin_followup"
  | "crew_alert"
  | "incident_resolved";

export interface NotificationPreferences {
  enabled: boolean;
  browserPushEnabled: boolean;
  watchedCorridors: string[];
  hypeAlerts: boolean;
  threadInteractions: boolean;
  crewAndAdminUpdates: boolean;
}

export interface AppNotification {
  id: string;
  targetUid: string; // specific user UID or "ALL" for corridor broadcast
  type: NotificationType;
  corridorCode: string;
  title: string;
  body: string;
  threadId?: string;
  hubId?: HubId;
  coordinate?: LngLat;
  actorName?: string;
  actorUid: string;
  createdAtMs: number;
  readBy: string[];
}

export interface UserProfile {
  uid?: string;
  email?: string;
  photoURL?: string;
  role: UserRole;
  name: string;
  handle: string;
  roleTitle: string;
  primaryCorridor: string;
  joinedLabel: string;
  liveGpsSessions: number;
  verificationsCount: number;
  notificationPrefs?: NotificationPreferences;
}
