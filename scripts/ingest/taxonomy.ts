import type { SourceYears, SystemId, SystemInfo } from "../../lib/types";

export const SYSTEMS: SystemInfo[] = [
  { id: "engine", name: "Engine Mechanical", description: "Engine service, overhaul and technical data" },
  { id: "fuel-emissions", name: "Fuel, Intake, Exhaust & Engine Control", description: "Fuel delivery, intake air, exhaust, emissions and PCM" },
  { id: "cooling-lubrication", name: "Cooling & Lubrication", description: "Radiator, water pump, thermostat, oil system" },
  { id: "drivetrain", name: "Drivetrain", description: "Clutch, transmissions, propeller shaft, differential, drive shafts" },
  { id: "suspension-steering", name: "Suspension, Axles & Steering", description: "Front/rear suspension, hubs, knuckles, power steering" },
  { id: "brakes", name: "Brakes, ABS & DSC", description: "Service brakes, parking brake, ABS and stability control" },
  { id: "electrical", name: "Electrical & Lighting", description: "Charging, starting, ignition, lighting, instruments, wiring" },
  { id: "body-interior", name: "Body, Interior & Restraints", description: "Panels, doors, trim, seats, roof, airbags" },
  { id: "hvac", name: "HVAC", description: "Heater, ventilation and air conditioning" },
  { id: "general", name: "General & Owner's Info", description: "Owner's manual and general troubleshooting" },
];

/**
 * stem -> [system, group]. Groups join the same document across the two sources;
 * a group appearing under both years is shown as one manual with two year variants.
 */
const MAP: Record<string, [SystemId, string]> = {
  // 2006-2007 source
  "2001_2008_manual_trans_5_Spd_overhaul": ["drivetrain", "manual-transmission-5-speed-overhaul"],
  "2006_2008_manual_trans_6_Spd_overhaul": ["drivetrain", "manual-transmission-6-speed-overhaul"],
  "2006_2008_engine_overhaul": ["engine", "engine-overhaul"],
  "2007_owners_manual": ["general", "owners-manual"],
  abs_on_board_diagnostic: ["brakes", "abs-on-board-diagnostic"],
  advanced_keyless_entry: ["electrical", "advanced-keyless-entry"],
  airbags: ["body-interior", "airbags"],
  antilock_brakes: ["brakes", "antilock-brakes"],
  auto_trans_overhaul: ["drivetrain", "automatic-transmission-overhaul"],
  body_panels: ["body-interior", "body-panels"],
  brake_system: ["brakes", "brake-system"],
  brakes_general_procedures: ["brakes", "brakes-general-procedures"],
  charging_system: ["electrical", "charging-system"],
  clutch: ["drivetrain", "clutch"],
  cooling_system: ["cooling-lubrication", "cooling-system"],
  cruise_control: ["electrical", "cruise-control"],
  differential: ["drivetrain", "differential"],
  doors_and_liftgate: ["body-interior", "doors-and-liftgate"],
  drive_shaft: ["drivetrain", "drive-shafts"],
  driveline_axle_tech_data: ["drivetrain", "driveline-axle-technical-data"],
  dsc: ["brakes", "dsc"],
  electrical_component_locations: ["electrical", "electrical-component-locations"],
  emission_system: ["fuel-emissions", "emission-system"],
  engine_control_system: ["fuel-emissions", "engine-control-system"],
  engine_service_info: ["engine", "engine-mechanical"],
  engine_technical_data: ["engine", "engine-technical-data"],
  entertainment: ["electrical", "entertainment"],
  exhaust_system: ["fuel-emissions", "exhaust-system"],
  exterior_trim: ["body-interior", "exterior-trim"],
  front_axle: ["suspension-steering", "front-axle"],
  front_suspension: ["suspension-steering", "front-suspension"],
  fuel_system: ["fuel-emissions", "fuel-system"],
  hvac: ["hvac", "hvac"],
  hvac_2: ["hvac", "hvac-2"],
  hvac_3: ["hvac", "hvac-3"],
  ignition_system: ["electrical", "ignition-system"],
  instrument_cluster_troubleshooting: ["electrical", "instrument-cluster-troubleshooting"],
  instrumentation: ["electrical", "instrumentation"],
  intake_air: ["fuel-emissions", "intake-air-system"],
  interior_trim: ["body-interior", "interior-trim"],
  keyless_entry: ["electrical", "keyless-entry"],
  lighting_system: ["electrical", "lighting-system"],
  lubrication: ["cooling-lubrication", "lubrication"],
  parking_brakes: ["brakes", "parking-brakes"],
  power_roof: ["body-interior", "power-roof"],
  power_steering: ["suspension-steering", "power-steering"],
  power_systems: ["electrical", "power-systems"],
  power_window_troubleshooting: ["electrical", "power-window-troubleshooting"],
  propeller_shaft: ["drivetrain", "propeller-shaft"],
  rear_axle: ["suspension-steering", "rear-axle"],
  rear_suspension: ["suspension-steering", "rear-suspension"],
  seats: ["body-interior", "seats"],
  starting_system: ["electrical", "starting-system"],
  suspension_troubleshooting: ["suspension-steering", "suspension-troubleshooting"],
  troubleshooting: ["general", "troubleshooting"],
  windows_mirrors: ["body-interior", "windows-and-mirrors"],
  wiper_washer: ["electrical", "wiper-washer"],
  wiring: ["electrical", "wiring"],
  // 2008-2009 source: names that differ from the 2006-2007 file names
  brakes: ["brakes", "brake-system"],
  driveshaft: ["drivetrain", "propeller-shaft"],
  drive_shafts: ["drivetrain", "drive-shafts"],
  intake_air_system: ["fuel-emissions", "intake-air-system"],
};

const TITLE_OVERRIDES: Record<string, string> = {
  "brake-system": "Brake System",
  "propeller-shaft": "Propeller Shaft (Driveshaft)",
  "drive-shafts": "Drive Shafts (Half Shafts)",
  "intake-air-system": "Intake Air System",
  "engine-mechanical": "Engine Mechanical (Service Info)",
  "hvac": "HVAC (Part 1)",
  "hvac-2": "HVAC (Part 2)",
  "hvac-3": "HVAC (Part 3)",
};

export function classify(years: SourceYears, stem: string, title: string) {
  const hit = MAP[stem];
  if (!hit) throw new Error(`taxonomy: unmapped manual ${years}/${stem}`);
  const [system, group] = hit;
  return { system, group, title: TITLE_OVERRIDES[group] ?? title };
}
