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

export type IconStyle = 'colorful' | 'tinted' | 'original';
