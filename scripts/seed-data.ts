export type SeedTopic = {
  title: string;
  research_context: string;
};

import { ACCOUNT_NICHE } from "../lib/constants";
import { canvasCenter } from "./seeds/canvas-center";
import { canvasArea } from "./seeds/canvas-area";
import { canvasBase } from "./seeds/canvas-base";
import { canvasStation } from "./seeds/canvas-station";
import { clinicPlaybook } from "./seeds/clinic-playbook";

export const SEEDS: [string, string, SeedTopic[]][] = [
  [ACCOUNT_NICHE.canvas_center, 'canvas_center', canvasCenter[2]],
  [ACCOUNT_NICHE.canvas_area, 'canvas_area', canvasArea[2]],
  [ACCOUNT_NICHE.canvas_base, 'canvas_base', canvasBase[2]],
  [ACCOUNT_NICHE.canvas_station, 'canvas_station', canvasStation[2]],
  [ACCOUNT_NICHE.clinic_playbook, 'clinic_playbook', clinicPlaybook[2]],
];
