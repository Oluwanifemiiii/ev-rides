/**
 * Vehicle facts from the manufacturer's product sheets:
 * "UP Minibus Product One-Pager V2" and "UP VAN Product One-Pager
 * (China-market version, 2026-08-14)". Update here if the operator supplies
 * Nigeria-specific specifications.
 */

export const minibus = {
  tagline: "Easy to board. Comfortable to ride.",
  stats: [
    { value: "7–14", unit: "seats", label: "Layouts available, including the driver" },
    { value: "22", unit: "min", label: "DC charging from 30–80%, at its quickest*" },
    { value: "Up to 66.67", unit: "kWh", label: "LFP battery (CATL or Gotion)" },
    { value: "100–110", unit: "km/h", label: "Top speed, front-wheel drive" },
  ],
  comfort: [
    "Front and separate rear air conditioning",
    "Synthetic leather seats with adjustable backrests",
    "Passenger seat belts (3-point on some layouts)",
    "Front USB charging, with more rear ports on some layouts",
    "12.3-inch touchscreen with phone mirroring and Bluetooth",
    "Swing passenger door, with an entry step (standard or optional by model)",
  ],
  safety: [
    "Driver and front-passenger airbags (optional on the 66.67 kWh model)",
    "Reversing camera and sensors",
    "Low-speed pedestrian warning",
    "Side-window emergency exit",
    "Disc brakes front and rear, electronic parking brake with Auto Hold",
    "Tyre pressure monitoring and collision warnings on some configurations",
  ],
  configurations: ["Kinglong V8 · 53.58 kWh", "Shaolin UP V6 · 53.76 kWh", "Kinglong V8 · 66.67 kWh"],
  specs: [
    { group: "Seating & size" },
    { label: "Seats, incl. driver", values: ["10–12", "7–14", "7–14"] },
    { label: "Length × width × height (mm)", values: ["5136 × 1900 × 2260", "5136 × 1900 × 2270", "5136 × 1900 × 2260"] },
    { label: "Wheelbase (mm)", values: ["3,380", "3,380", "3,380"] },
    { label: "Colours", values: ["White, green or grey", "White, green or grey", "White, green or grey"] },
    { group: "Battery & charging" },
    { label: "Battery", values: ["CATL LFP, 53.58 kWh", "Gotion LFP, 53.76 kWh", "CATL LFP, 66.67 kWh"] },
    { label: "Battery temperature control", values: ["Liquid cooling / heating", "Natural cooling / heating", "Liquid cooling / heating"] },
    { label: "DC fast charge, 30–80%*", values: ["22 min", "30 min", "26 min"] },
    { label: "AC charge (6.6 kW), 20–100%*", values: ["8.5 h", "8.5 h", "9 h"] },
    { group: "Performance" },
    { label: "Motor power, rated / peak (kW)", values: ["55 / 110", "60 / 110", "55 / 110"] },
    { label: "Peak torque (N·m)", values: ["260", "210", "260"] },
    { label: "Top speed (km/h)", values: ["100", "110", "100"] },
    { label: "Hill start, fully loaded", values: [">20%", "25%", ">20%"] },
  ] as ({ group: string } | { label: string; values: string[] })[],
};

export const van = {
  stats: [
    { value: "260–340", unit: "km", label: "Range per charge (WLTP)" },
    { value: "Up to 1,550", unit: "kg", label: "Payload" },
    { value: "7.6–10", unit: "m³", label: "Cargo space" },
    { value: "18", unit: "min", label: "DC charging from 30–80%, at its quickest*" },
  ],
  features: [
    "Rear double doors that open to 270°, plus a side door",
    "LED cargo-area lighting",
    "Liquid-cooled LFP battery (CATL), 50.23 or 66.67 kWh",
    "Three driving modes: empty, standard and heavy",
    "ESP stability control, reversing camera and tyre pressure monitoring",
    "Keyless start and automatic headlights and wipers",
  ],
  models: [
    { name: "UP VAN 7S", image: "7s", length: "4,806 mm", cargo: "7.6 m³", payload: "1,340 kg", range: "265 km" },
    { name: "UP VAN 9S", image: "9s", length: "5,136 mm", cargo: "8.5 m³", payload: "1,410–1,550 kg", range: "260–340 km" },
    { name: "UP VAN 10S", image: "10s", length: "5,136 mm (high roof)", cargo: "10 m³", payload: "1,410–1,550 kg", range: "260–340 km" },
  ] as const,
};
