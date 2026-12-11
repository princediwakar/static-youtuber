// Path: lib/types.ts

export type CameraMove =
  | 'push_in'
  | 'pull_out'
  | 'pan_left'
  | 'pan_right'
  | 'tilt_up'
  | 'drift';

export type ContentEngine = 'history-shorts' | 'vox-maps';

export interface Shot {
  id: number;
  visual_prompt: string;
  caption_text: string;
  spoken_text: string;
  is_conclusion: boolean;
  camera_move?: CameraMove;
  beat_index?: number;
  duration_seconds?: number;
  imageUrl?: string;
  audioUrl?: string;
}

export type ContentType = 'shorts' | 'long';

export interface VoxMapSpec {
  service: 'World_Imagery' | 'World_Shaded_Relief';
  z: number;
  lon_min: number;
  lon_max: number;
  lat_min: number;
  lat_max: number;
}

export interface VoxPin {
  lon: number;
  lat: number;
  label: string;
  style?: 'blue' | 'red' | 'dark' | 'amber';
  icon?: 'chip' | 'fab' | 'city' | 'oil' | 'ship' | 'none';
  appear_frac?: number; // 0..1 within beat
}

export interface VoxRoute {
  from: [number, number]; // [lon, lat]
  to: [number, number];   // [lon, lat]
  label: string;
  style?: 'blue' | 'red' | 'dark' | 'amber';
  icon?: 'chip' | 'fab' | 'city' | 'oil' | 'ship' | 'none';
  curve_y?: number;
  start_frac?: number;
  arrive_frac?: number;
}

export interface VoxBeat {
  id: number;
  mode: 'A_3D_TILT' | 'B_PAPER_ATLAS' | 'C_ARCHIVAL_SPLIT' | 'D_CORRIDOR_ROUTES' | 'E_CLIMAX_STAT';
  spoken_text: string;
  caption_text: string;
  map_key?: string;
  center?: [number, number]; // [lon, lat]
  zoom_start?: number;
  zoom_end?: number;
  pins?: VoxPin[];
  median_line?: [number, number][];
  // Mode B (Paper Atlas)
  relief_key?: string;
  highlight_countries?: Array<{ name: string; color: string; label?: string; label_pos?: [number, number]; angle?: number }>;
  // Mode C (Archival Split)
  archival_query?: string;
  archival_caption?: string;
  wash_theme?: 'crimson' | 'slate';
  highlight_tokens?: string[]; // Tokens to box in ivory/crimson
  big_stat?: string;           // Optional giant hero stat inside split
  // Mode D (Corridor Routes)
  corridor_title?: string;
  origin?: { lon: number; lat: number; label: string };
  routes?: VoxRoute[];
  // Mode E (Climax Stat)
  climax_source?: string;
  climax_top_tag?: string;
  climax_number?: string;
  climax_sub?: string;
  climax_red?: string;
  climax_ring_center?: [number, number];
}

export interface VoxBlueprint {
  aspect_ratio: '9:16' | '16:9';
  maps: Record<string, VoxMapSpec>;
  archival_photos: Array<{ key: string; query: string; caption: string }>;
  beats: VoxBeat[];
}

export type VisualWorld =
  | 'history-painted-2d'
  | 'vox-maps'
  | 'history-cinematic'
  | 'learn-technical'
  | 'industrial-wealth'
  | 'raw-rebuild'
  | 'clinical-architectural';

export type FormatTemplate =
  | 'HISTORY_STORY'
  | 'VOX_EXPLAINER'
  | 'RAPID_FIRE'
  | 'SLOW_BURN'
  | 'THE_LIST'
  | 'DEEP_DIVE';

export type SlideshowScript = {
  title: string;
  description: string;
  engine?: ContentEngine;
  visual_world: VisualWorld;
  format_template: FormatTemplate;
  fact_check_and_sources: string;
  tags: string[];
  shots: Shot[];
  thumbnailPrompt: string;
  hook_intro: string;
  voiceName: string;
  cast_bible?: string;
  vox_blueprint?: VoxBlueprint;
  /** Set to 'long' by generateLongFormScript; undefined / 'shorts' for standard pipeline. */
  contentType?: ContentType;
  experiment_id?: string;
  experiment_config?: Record<string, any>;
};

export interface SlideshowJob {
  id: string;
  account_id: string;
  topic: string;
  niche: string;
  format_template: string;
  content_type: ContentType;
  status:
    | 'pending'
    | 'script_ready'
    | 'generating'
    | 'images_done'
    | 'tts_done'
    | 'assets_ready'
    | 'assembled'
    | 'uploaded'
    | 'published'
    | 'failed';
  inngest_run_id?: string;
  script?: SlideshowScript;
  shot_image_urls?: string[];
  shot_audio_urls?: string[];
  video_url?: string;
  thumbnail_url?: string;
  youtube_video_id?: string;
  error_message?: string;
  created_at: string;
  updated_at: string;
}

export interface AccountCredentials {
  id: string;
  youtubeChannelId: string;
  googleClientId: string;
  googleClientSecret: string;
  refreshToken: string;
  cloudinaryCloudName: string;
  cloudinaryApiKey: string;
  cloudinaryApiSecret: string;
}
