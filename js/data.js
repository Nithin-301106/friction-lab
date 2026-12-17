/**
 * @fileoverview Static game configuration catalogs for FRICTION LAB.
 * Defines physics unit scaling, vehicle specs, tire compounds, surface friction
 * coefficients, visual customization options, engine upgrades, tracks, and
 * parking challenge missions.
 */
window.FrictionLab = window.FrictionLab || {};

(function (FL) {
  'use strict';

  // Physics scale: 1 world unit = 1 pixel; ~14 pixels = 1 meter (car ~60x28 px => ~4.3m x 2.0m)
  FL.PX_PER_METER = 14;

  // ==================== VEHICLE ROSTER ====================
  FL.CARS = [
    {
      id: 'civic_r',
      name: 'Apex Civic R',
      category: 'HATCHBACK',
      drivetrain: 'FWD',
      price: 0,
      desc: 'Nimble front-wheel hot hatch with predictable turn-in and high agility.',
      length: 56,
      width: 26,
      mass: 1180,
      power: 245,
      topSpeedKmh: 215,
      frontBias: 0.62,
      baseGrip: 1.04,
      maxSteerDeg: 34,
      spoiler: 'hatch',
      stripes: false,
      defaultColor: '#ff5a1f'
    },
    {
      id: 'volt_rs',
      name: 'Volt RS Rally',
      category: 'HATCHBACK',
      drivetrain: 'AWD',
      price: 1200,
      desc: 'All-wheel-drive turbo hatch built for wet roads and gravel grip.',
      length: 57,
      width: 27,
      mass: 1320,
      power: 310,
      topSpeedKmh: 235,
      frontBias: 0.54,
      baseGrip: 1.12,
      maxSteerDeg: 35,
      spoiler: 'rally',
      stripes: true,
      defaultColor: '#38bdf8'
    },
    {
      id: 'kuro_s15',
      name: 'Kuro S15 Spec-R',
      category: 'JDM',
      drivetrain: 'RWD',
      price: 1800,
      desc: 'Balanced rear-drive JDM coupe—effortless transitions and clean throttle control.',
      length: 60,
      width: 27,
      mass: 1240,
      power: 330,
      topSpeedKmh: 248,
      frontBias: 0.52,
      baseGrip: 1.02,
      maxSteerDeg: 38,
      spoiler: 'gt',
      stripes: false,
      defaultColor: '#f43f5e'
    },
    {
      id: 'akira_fd',
      name: 'Akira RX-7 FD',
      category: 'JDM',
      drivetrain: 'RWD',
      price: 2600,
      desc: 'Featherweight rotary icon with razor-sharp steering and high-rev oversteer.',
      length: 59,
      width: 27,
      mass: 1190,
      power: 365,
      topSpeedKmh: 262,
      frontBias: 0.50,
      baseGrip: 1.05,
      maxSteerDeg: 39,
      spoiler: 'gt',
      stripes: false,
      defaultColor: '#facc15'
    },
    {
      id: 'vipera_v8',
      name: 'Vipera V8 GT',
      category: 'MUSCLE',
      drivetrain: 'RWD',
      price: 2900,
      desc: 'Brutal V8 torque that melts rear tires on demand with heavy inertia.',
      length: 65,
      width: 30,
      mass: 1620,
      power: 490,
      topSpeedKmh: 275,
      frontBias: 0.56,
      baseGrip: 0.96,
      maxSteerDeg: 33,
      spoiler: 'ducktail',
      stripes: true,
      defaultColor: '#dc2626'
    },
    {
      id: 'kitsune_pro',
      name: 'Kitsune Pro-D',
      category: 'DRIFT',
      drivetrain: 'RWD',
      price: 3400,
      desc: 'Widebody angle-kit drift weapon with 48° steering lock and progressive slide.',
      length: 62,
      width: 30,
      mass: 1220,
      power: 520,
      topSpeedKmh: 268,
      frontBias: 0.53,
      baseGrip: 0.94,
      maxSteerDeg: 48,
      spoiler: 'big_gt',
      stripes: true,
      defaultColor: '#ff5a1f'
    },
    {
      id: 'obsidian_v10',
      name: 'Obsidian Apex V10',
      category: 'SUPERCAR',
      drivetrain: 'RWD',
      price: 5500,
      desc: 'Mid-engine aerodynamic track machine with ferocious lateral grip and speed.',
      length: 64,
      width: 30,
      mass: 1360,
      power: 640,
      topSpeedKmh: 325,
      frontBias: 0.44,
      baseGrip: 1.24,
      maxSteerDeg: 34,
      spoiler: 'super',
      stripes: false,
      defaultColor: '#e2e8f0'
    },
    {
      id: 'hyperion_gtr',
      name: 'Hyperion GT-R',
      category: 'SUPERCAR',
      drivetrain: 'AWD',
      price: 6800,
      desc: 'Twin-turbo AWD supercar delivering explosive launches and relentless cornering.',
      length: 63,
      width: 30,
      mass: 1510,
      power: 690,
      topSpeedKmh: 335,
      frontBias: 0.52,
      baseGrip: 1.28,
      maxSteerDeg: 36,
      spoiler: 'super',
      stripes: true,
      defaultColor: '#6366f1'
    }
  ];

  // ==================== TIRE COMPOUNDS ====================
  // Each compound defines base grip multiplier, peak slip angle, post-peak
  // drift falloff, and surface-specific traction modifiers.
  FL.TIRE_TYPES = {
    street: {
      id: 'street',
      name: 'Street',
      price: 0,
      grip: 1.0,
      slipPeak: 0.22,
      driftFalloff: 0.72,
      wetFactor: 0.78,
      offroadFactor: 0.65,
      desc: 'Balanced everyday compound.'
    },
    sport: {
      id: 'sport',
      name: 'Sport',
      price: 350,
      grip: 1.12,
      slipPeak: 0.20,
      driftFalloff: 0.75,
      wetFactor: 0.74,
      offroadFactor: 0.60,
      desc: 'Crisper turn-in and higher cornering speed.'
    },
    semislick: {
      id: 'semislick',
      name: 'Semi-Slick',
      price: 750,
      grip: 1.28,
      slipPeak: 0.17,
      driftFalloff: 0.64,
      wetFactor: 0.55,
      offroadFactor: 0.48,
      desc: 'Maximum dry track grip; twitchy in rain.'
    },
    drift: {
      id: 'drift',
      name: 'Drift Spec',
      price: 550,
      grip: 0.88,
      slipPeak: 0.28,
      driftFalloff: 0.90,
      wetFactor: 0.82,
      offroadFactor: 0.62,
      desc: 'Predictable progressive breakaway for long slides.'
    },
    wet: {
      id: 'wet',
      name: 'Wet / Rain',
      price: 450,
      grip: 0.98,
      slipPeak: 0.22,
      driftFalloff: 0.78,
      wetFactor: 1.05,
      offroadFactor: 0.72,
      desc: 'Deep tread channels water on soaked roads.'
    },
    offroad: {
      id: 'offroad',
      name: 'Off-Road',
      price: 500,
      grip: 0.92,
      slipPeak: 0.26,
      driftFalloff: 0.84,
      wetFactor: 0.88,
      offroadFactor: 1.12,
      desc: 'Chunky tread excels on gravel and rough dockyards.'
    }
  };

  // ==================== SURFACE FRICTION CATALOG ====================
  // Base Coulomb friction coefficients (mu), rolling drag, and particle styles.
  FL.SURFACE_TYPES = {
    asphalt: { id: 'asphalt', name: 'Dry Asphalt', mu: 1.05, drag: 1.0, smoke: 'smoke' },
    track:   { id: 'track',   name: 'Track Rubber', mu: 1.18, drag: 1.0, smoke: 'smoke' },
    wet:     { id: 'wet',     name: 'Wet Road', mu: 0.68, drag: 1.06, smoke: 'spray' },
    gravel:  { id: 'gravel',  name: 'Gravel / Dirt', mu: 0.62, drag: 1.22, smoke: 'dust' },
    ice:     { id: 'ice',     name: 'Oil / Ice', mu: 0.30, drag: 0.96, smoke: 'mist' }
  };

  // ==================== COSMETICS, UPGRADES & PRESETS ====================
  FL.WHEEL_STYLES = [
    { id: 'five',   name: '5-Spoke Sport', price: 0 },
    { id: 'mesh',   name: 'JDM Mesh',      price: 250 },
    { id: 'dish',   name: 'Deep Dish',     price: 350 },
    { id: 'turbo',  name: 'Aero Turbofan', price: 450 },
    { id: 'split',  name: 'Forged Split',  price: 600 }
  ];

  FL.CAR_COLORS = [
    '#ff5a1f', '#f43f5e', '#facc15', '#22c55e',
    '#38bdf8', '#6366f1', '#e2e8f0', '#1e2430',
    '#a855f7', '#fb923c', '#14b8a6', '#dc2626'
  ];

  FL.WHEEL_COLORS = ['#cbd5e1', '#1e2430', '#ff5a1f', '#eab308', '#f8fafc', '#94a3b8'];

  FL.ENGINE_LEVELS = [
    { level: 1, name: 'Stock ECU',     price: 0,    mult: 1.00 },
    { level: 2, name: 'Stage 1 Intake',price: 400,  mult: 1.12 },
    { level: 3, name: 'Stage 2 Tune',  price: 850,  mult: 1.24 },
    { level: 4, name: 'Turbo Kit',     price: 1400, mult: 1.38 },
    { level: 5, name: 'Pro Race Spec', price: 2200, mult: 1.54 }
  ];

  FL.HANDLING_PRESETS = {
    balanced: { id: 'balanced', name: 'Balanced',    steerSens: 1.0, gripTuning: 1.0,  suspStiff: 0.55, rearBias: 0.0 },
    drift:    { id: 'drift',    name: 'Drift Spec',  steerSens: 1.2, gripTuning: 0.88, suspStiff: 0.72, rearBias: -0.14 },
    grip:     { id: 'grip',     name: 'Grip Track',  steerSens: 0.95,gripTuning: 1.18, suspStiff: 0.82, rearBias: 0.06 },
    arcade:   { id: 'arcade',   name: 'Loose Slide', steerSens: 1.15,gripTuning: 0.94, suspStiff: 0.40, rearBias: -0.08 }
  };

  // ==================== 6 TRACK DEFINITIONS ====================
  // Waypoints define closed Catmull-Rom splines in world pixels (around 0..3200 x 0..2200)
  FL.TRACKS = [
    {
      id: 'city',
      name: 'Downtown Night Grid',
      env: 'CITY ROADS',
      surface: 'asphalt',
      roadWidth: 165,
      bgColor: '#0c0f15',
      roadColor: '#1f242e',
      kerbColorA: '#ff5a1f',
      kerbColorB: '#262b38',
      isNight: true,
      hasRain: false,
      targetTimes: [74, 61, 50], // Bronze, Silver, Gold (seconds per 3-lap run)
      driftTargets: [3000, 7500, 14000],
      desc: 'Neon-lit city blocks, crisp 90° corners, and wide boulevard sweepers.',
      waypoints: [
        [520, 420], [1250, 420], [2050, 420], [2500, 560],
        [2540, 1020], [2100, 1140], [1640, 1080], [1560, 1460],
        [2180, 1520], [2480, 1780], [1900, 1940], [1050, 1920],
        [480, 1760], [420, 1240], [720, 1020], [440, 740]
      ],
      patches: [
        { x: 1600, y: 1260, r: 95, surface: 'wet' }
      ],
      propStyle: 'city'
    },
    {
      id: 'circuit',
      name: 'Apex GP Circuit',
      env: 'RACING CIRCUIT',
      surface: 'track',
      roadWidth: 185,
      bgColor: '#0e1312',
      roadColor: '#22262f',
      kerbColorA: '#ef4444',
      kerbColorB: '#f1f5f9',
      isNight: false,
      hasRain: false,
      targetTimes: [76, 62, 51],
      driftTargets: [3500, 8500, 16000],
      desc: 'High-grip FIA-style circuit with sweeping S-curves and heavy braking hairpins.',
      waypoints: [
        [600, 380], [1450, 360], [2380, 420], [2680, 760],
        [2320, 1020], [1780, 880], [1420, 1180], [2180, 1380],
        [2560, 1720], [2050, 1960], [1280, 1780], [780, 1920],
        [380, 1580], [520, 1120], [360, 720]
      ],
      patches: [],
      propStyle: 'circuit'
    },
    {
      id: 'mountain',
      name: 'Touge Midnight Pass',
      env: 'MOUNTAIN ROADS',
      surface: 'asphalt',
      roadWidth: 145,
      bgColor: '#090e0c',
      roadColor: '#1d2128',
      kerbColorA: '#fbbf24',
      kerbColorB: '#1f2937',
      isNight: true,
      hasRain: false,
      targetTimes: [86, 72, 60],
      driftTargets: [4000, 9500, 18000],
      desc: 'Technical mountain switchbacks demanding smooth weight transfer and trail braking.',
      waypoints: [
        [450, 460], [1120, 340], [1640, 620], [2180, 360],
        [2640, 620], [2240, 960], [2680, 1340], [2260, 1760],
        [1740, 1480], [1360, 1860], [820, 1680], [1080, 1240],
        [520, 1320], [360, 920]
      ],
      patches: [
        { x: 1420, y: 1780, r: 80, surface: 'gravel' },
        { x: 2450, y: 1120, r: 75, surface: 'wet' }
      ],
      propStyle: 'mountain'
    },
    {
      id: 'industrial',
      name: 'Foundry Dockyard',
      env: 'INDUSTRIAL AREA',
      surface: 'asphalt',
      roadWidth: 175,
      bgColor: '#101014',
      roadColor: '#25272e',
      kerbColorA: '#f59e0b',
      kerbColorB: '#18181b',
      isNight: false,
      hasRain: false,
      targetTimes: [78, 65, 54],
      driftTargets: [3200, 8000, 15000],
      desc: 'Container yards, wide industrial lanes, and treacherous oil & gravel patches.',
      waypoints: [
        [480, 440], [1300, 440], [2150, 460], [2540, 760],
        [2480, 1280], [1860, 1260], [1820, 1660], [2380, 1860],
        [1760, 1980], [1080, 1880], [640, 1720], [980, 1280],
        [460, 1200], [420, 760]
      ],
      patches: [
        { x: 1320, y: 440, r: 90, surface: 'ice' },
        { x: 1840, y: 1460, r: 100, surface: 'gravel' },
        { x: 820, y: 1520, r: 85, surface: 'ice' }
      ],
      propStyle: 'industrial'
    },
    {
      id: 'drift',
      name: 'Neon Skidpad Arena',
      env: 'DRIFT ARENA',
      surface: 'asphalt',
      roadWidth: 235,
      bgColor: '#090a0f',
      roadColor: '#1d2029',
      kerbColorA: '#ff5a1f',
      kerbColorB: '#0f172a',
      isNight: true,
      hasRain: false,
      targetTimes: [66, 54, 44],
      driftTargets: [5000, 12000, 22000],
      desc: 'Extra-wide competition drift arena built for continuous high-angle transitions.',
      waypoints: [
        [720, 480], [1560, 420], [2340, 560], [2520, 1060],
        [2220, 1560], [1560, 1740], [920, 1580], [540, 1140]
      ],
      patches: [],
      propStyle: 'drift'
    },
    {
      id: 'wet',
      name: 'Monsoon Coastal Hwy',
      env: 'WET ROADS',
      surface: 'wet',
      roadWidth: 170,
      bgColor: '#070b12',
      roadColor: '#171f2b',
      kerbColorA: '#38bdf8',
      kerbColorB: '#1e293b',
      isNight: true,
      hasRain: true,
      targetTimes: [84, 70, 58],
      driftTargets: [3600, 9000, 17000],
      desc: 'Rain-soaked coastal tarmac with standing puddles and low lateral traction.',
      waypoints: [
        [520, 440], [1360, 380], [2180, 500], [2560, 920],
        [2320, 1460], [1780, 1340], [1340, 1680], [1980, 1920],
        [1240, 1980], [560, 1780], [420, 1240], [740, 920]
      ],
      patches: [
        { x: 1360, y: 380, r: 110, surface: 'ice' },
        { x: 2320, y: 1460, r: 105, surface: 'ice' },
        { x: 560, y: 1780, r: 105, surface: 'ice' }
      ],
      propStyle: 'wet'
    }
  ];

  // ==================== 5 PARKING CHALLENGE MISSIONS ====================
  FL.PARKING_MISSIONS = [
    {
      id: 'park_1',
      name: '01. Parallel Street Bay',
      trackId: 'city',
      desc: 'Slide smoothly between two parked sedans without scraping the curb.',
      surface: 'asphalt',
      reward: 250,
      timeLimit: 45,
      start: { x: 840, y: 420, angle: 0 },
      target: { x: 1160, y: 472, angle: 0, w: 86, h: 44 },
      obstacles: [
        { type: 'car', x: 1040, y: 472, angle: 0, w: 62, h: 28, color: '#475569' },
        { type: 'car', x: 1280, y: 472, angle: 0, w: 62, h: 28, color: '#334155' },
        { type: 'cone', x: 960, y: 365 },
        { type: 'cone', x: 1160, y: 365 },
        { type: 'cone', x: 1360, y: 365 }
      ]
    },
    {
      id: 'park_2',
      name: '02. Tight Reverse Garage',
      trackId: 'industrial',
      desc: 'Thread the cone chicane and reverse cleanly into the dock bay.',
      surface: 'asphalt',
      reward: 350,
      timeLimit: 55,
      start: { x: 760, y: 450, angle: 0 },
      target: { x: 1050, y: 345, angle: Math.PI / 2, w: 50, h: 86 },
      obstacles: [
        { type: 'cone', x: 900, y: 420 },
        { type: 'cone', x: 900, y: 490 },
        { type: 'car', x: 985, y: 345, angle: Math.PI / 2, w: 62, h: 28, color: '#64748b' },
        { type: 'car', x: 1115, y: 345, angle: Math.PI / 2, w: 62, h: 28, color: '#475569' },
        { type: 'cone', x: 1160, y: 470 }
      ]
    },
    {
      id: 'park_3',
      name: '03. Wet Angled Slalom',
      trackId: 'wet',
      desc: 'Control braking on wet tarmac through the slalom into the 45° bay.',
      surface: 'wet',
      reward: 450,
      timeLimit: 60,
      start: { x: 700, y: 440, angle: 0 },
      target: { x: 1240, y: 375, angle: -Math.PI / 4, w: 86, h: 48 },
      obstacles: [
        { type: 'cone', x: 860, y: 430 },
        { type: 'cone', x: 980, y: 465 },
        { type: 'cone', x: 1100, y: 415 },
        { type: 'car', x: 1185, y: 325, angle: -Math.PI / 4, w: 62, h: 28, color: '#3b82f6' },
        { type: 'car', x: 1295, y: 425, angle: -Math.PI / 4, w: 62, h: 28, color: '#64748b' }
      ]
    },
    {
      id: 'park_4',
      name: '04. Container Alleyway',
      trackId: 'industrial',
      desc: 'Navigate past heavy yard traffic and lock into the tight inner slot.',
      surface: 'asphalt',
      reward: 550,
      timeLimit: 65,
      start: { x: 640, y: 450, angle: 0 },
      target: { x: 1250, y: 490, angle: Math.PI, w: 86, h: 46 },
      obstacles: [
        { type: 'car', x: 880, y: 415, angle: 0, w: 64, h: 30, color: '#b45309' },
        { type: 'car', x: 1030, y: 485, angle: 0, w: 64, h: 30, color: '#334155' },
        { type: 'cone', x: 1150, y: 420 },
        { type: 'cone', x: 1150, y: 490 },
        { type: 'car', x: 1360, y: 490, angle: 0, w: 64, h: 30, color: '#475569' }
      ]
    },
    {
      id: 'park_5',
      name: '05. Pro Drift-Box Finisher',
      trackId: 'drift',
      desc: 'Swing around the clipping cones and park cleanly in the arena box.',
      surface: 'asphalt',
      reward: 700,
      timeLimit: 50,
      start: { x: 820, y: 480, angle: 0 },
      target: { x: 1350, y: 440, angle: Math.PI / 2, w: 50, h: 86 },
      obstacles: [
        { type: 'cone', x: 1000, y: 480 },
        { type: 'cone', x: 1140, y: 420 },
        { type: 'cone', x: 1140, y: 540 },
        { type: 'cone', x: 1290, y: 400 },
        { type: 'cone', x: 1290, y: 480 },
        { type: 'cone', x: 1410, y: 400 },
        { type: 'cone', x: 1410, y: 480 }
      ]
    }
  ];

})(window.FrictionLab);
