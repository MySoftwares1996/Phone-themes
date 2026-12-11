export type InstalledApp = {
  packageName: string;
  label: string;
};

export type DefaultApps = {
  phone: string | null;
  messages: string | null;
  browser: string | null;
  camera: string | null;
};

export type IconStyle = 'glass' | 'colorful' | 'tinted' | 'original';

export type RingerMode = 'normal' | 'vibrate' | 'silent';

export type SystemPanel =
  | 'wifi'
  | 'internet'
  | 'bluetooth'
  | 'location'
  | 'airplane'
  | 'display'
  | 'sound'
  | 'battery'
  | 'alarms'
  | 'settings';

/** Everything the control centre shows; values are read from the system. */
export type ControlStatus = {
  wifi: boolean;
  /** null when it can't be read. */
  bluetooth: boolean | null;
  torch: boolean;
  hasTorch: boolean;
  ringerMode: RingerMode;
  doNotDisturb: boolean;
  autoRotate: boolean;
  location: boolean;
  airplane: boolean;
  /** 0..1 */
  brightness: number;
  autoBrightness: boolean;
  /** 0..1 */
  mediaVolume: number;
  batteryLevel: number | null;
  charging: boolean;
  canWriteSettings: boolean;
  hasDndAccess: boolean;
};
