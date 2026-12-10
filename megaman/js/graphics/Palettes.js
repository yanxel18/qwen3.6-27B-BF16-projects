/* MEGA-CORE 10 — Palettes.js
 * Indexed 16-color palettes for every character, boss, stage theme and FX.
 *
 * Color convention (spec §2):
 *   0        = transparent
 *   1        = dark outline  #0D0D14
 *   2..4     = primary armor shades (light / base / dark)
 *   5..7     = secondary trim shades
 *   8..9     = skin / visor highlights
 *   10..15   = environmental / FX colors
 *
 * Every palette is an array of 16 hex strings; index 0 is null.
 */
(function () {
  'use strict';

  var PAL = {};

  /* ------------------------------------------------------------------ */
  /* Playable characters                                                 */
  /* ------------------------------------------------------------------ */

  // Unit-X — balanced blue buster specialist.
  PAL.x = {
    id: 'x', label: 'UNIT-X',
    colors: [
      null,
      '#0D0D14', // 1  outline
      '#7FE3FF', // 2  armor light
      '#2E9BE8', // 3  armor base
      '#14549C', // 4  armor dark
      '#F2F7FF', // 5  trim light (white)
      '#B9D4EA', // 6  trim mid
      '#6E86A8', // 7  trim dark
      '#FFE3C4', // 8  skin
      '#22E6B8', // 9  visor / core glow
      '#FFD23E', // 10 charge tier 1
      '#FF4FD8', // 11 charge tier 2
      '#FFB03E', // 12 muzzle flash
      '#FF5A4E', // 13 hurt flash
      '#FFFFFF', // 14 pure white
      '#0A0E18'  // 15 deep shadow
    ]
  };

  // Unit-Z — crimson close-range saber.
  PAL.z = {
    id: 'z', label: 'UNIT-Z',
    colors: [
      null,
      '#0D0D14',
      '#FF9A86', // armor light
      '#D42B3E', // armor base
      '#7E1029', // armor dark
      '#FFE9C9', // trim light
      '#E8B36E', // trim mid
      '#9C6E3C', // trim dark
      '#FFE3C4',
      '#FFD23E', // saber gold
      '#FF6A3E',
      '#8CFF9E',
      '#B8C4D8', // blade steel
      '#FFFFFF',
      '#FF2E6A',
      '#1A0A10'
    ]
  };

  // Unit-A — aerial teal hover gunner.
  PAL.a = {
    id: 'a', label: 'UNIT-A',
    colors: [
      null,
      '#0D0D14',
      '#8CFFC9', // armor light
      '#1FBF7A', // armor base
      '#0E7A52', // armor dark
      '#F2FFF8', // trim light
      '#A8D8C4', // trim mid
      '#5E8A78', // trim dark
      '#FFE3C4',
      '#FFB03E', // jet glow
      '#66E6FF',
      '#C4FF6A',
      '#B8C4D8',
      '#FFFFFF',
      '#FF9A3E',
      '#081410'
    ]
  };

  PAL.characters = [PAL.x, PAL.z, PAL.a];

  /* ------------------------------------------------------------------ */
  /* Enemy archetypes                                                    */
  /* ------------------------------------------------------------------ */

  PAL.enemy = {
    met: [null, '#0D0D14', '#FFD23E', '#E8A21C', '#9C6410', '#F2F7FF', '#B9C6D8',
          '#5E6E86', '#3E2E14', '#FF5A4E', '#22E6B8', '#6FD8FF', '#FFFFFF', '#0A0E18',
          '#8C5A2E', '#C49A6C'],
    joe: [null, '#0D0D14', '#7FD88C', '#2EA84E', '#146C32', '#F2F7FF', '#B9C6D8',
          '#5E6E86', '#FFE3C4', '#FF5A4E', '#6FD8FF', '#FFD23E', '#FFFFFF', '#0A0E18',
          '#3E5A48', '#6E8A78'],
    batton: [null, '#0D0D14', '#B88CD8', '#7E4EA8', '#4E2E6E', '#F2F7FF', '#C4A8D8',
             '#3A2450', '#FFE3C4', '#FF5A4E', '#FFD23E', '#6FD8FF', '#FFFFFF', '#0A0E18',
             '#5E3E7E', '#8C6AAE'],
    heli: [null, '#0D0D14', '#D8D8E8', '#8C94B0', '#4E5670', '#F2F7FF', '#B9C6D8',
           '#3A4258', '#FFE3C4', '#FF5A4E', '#FFD23E', '#6FD8FF', '#FFFFFF', '#0A0E18',
           '#6E7690', '#9AA2BC'],
    hopper: [null, '#0D0D14', '#E8A26C', '#B06A32', '#6E3E18', '#F2F7FF', '#C8B49C',
             '#4E3220', '#FFE3C4', '#FF5A4E', '#FFD23E', '#8CFF6A', '#FFFFFF', '#0A0E18',
             '#7E5230', '#A87E52'],
    gabyoall: [null, '#0D0D14', '#C4C4D8', '#8484A0', '#4C4C68', '#F2F7FF', '#A8A8C0',
               '#32324A', '#FFE3C4', '#FF5A4E', '#FFD23E', '#6FD8FF', '#FFFFFF', '#0A0E18',
               '#5E5E78', '#9090A8'],
    shield: [null, '#0D0D14', '#D86A6A', '#A83232', '#6E1818', '#F2F7FF', '#C8A8A8',
             '#4E2020', '#FFE3C4', '#FF5A4E', '#FFD23E', '#6FD8FF', '#FFFFFF', '#0A0E18',
             '#7E3232', '#B05E5E'],
    turret: [null, '#0D0D14', '#9AB4D8', '#5E7EA8', '#324A6E', '#F2F7FF', '#B9C6D8',
             '#22304A', '#FFE3C4', '#FF5A4E', '#FFD23E', '#22E6B8', '#FFFFFF', '#0A0E18',
             '#48607E', '#7490B4'],
    totem: [null, '#0D0D14', '#C8A2E8', '#8E5EB8', '#5A3480', '#F2F7FF', '#C4B4D8',
            '#3A2456', '#FFE3C4', '#FF5A4E', '#FFD23E', '#6FD8FF', '#FFFFFF', '#0A0E18',
            '#6E4898', '#9E78C4'],
    goliath: [null, '#0D0D14', '#D8B46A', '#A87E32', '#6E4E18', '#F2F7FF', '#C8BC9C',
              '#4E3A16', '#FFE3C4', '#FF5A4E', '#FFD23E', '#6FD8FF', '#FFFFFF', '#0A0E18',
              '#84642A', '#B09050']
  };

  /* ------------------------------------------------------------------ */
  /* Robot Masters + fortress bosses                                     */
  /* ------------------------------------------------------------------ */

  PAL.boss = {
    // Flame Man — magma orange/red.
    flame: [null, '#0D0D14', '#FFB03E', '#FF6A1C', '#B03210', '#F2F7FF', '#FFD9A8',
            '#7E2408', '#FFE3C4', '#FF2E1C', '#FFD23E', '#8C1A08', '#FFFFFF', '#1A0C08',
            '#FF8C42', '#5A1606'],
    // Frost Man — ice blues.
    frost: [null, '#0D0D14', '#CFF2FF', '#6FC8EE', '#2E7EB4', '#F2F7FF', '#B9E4F2',
            '#1C5480', '#FFE3C4', '#22E6FF', '#8CFF9E', '#144068', '#FFFFFF', '#081420',
            '#9ADCF2', '#3E94C4'],
    // Spark Man — volt yellow/steel.
    spark: [null, '#0D0D14', '#FFF29A', '#FFD23E', '#B08A10', '#F2F7FF', '#D8DCE8',
            '#7E6410', '#FFE3C4', '#22E6FF', '#FFFFFF', '#5A4A0E', '#FFFFFF', '#141008',
            '#E8C452', '#8C7420'],
    // Tornado Man — wind teal/white.
    tornado: [null, '#0D0D14', '#C4FFF2', '#6AD8C2', '#2E8E7E', '#F2F7FF', '#B9E8DC',
              '#1C5E52', '#FFE3C4', '#22E6B8', '#8CFFC9', '#12443C', '#FFFFFF', '#081614',
              '#8CE8D4', '#48A894'],
    // Stone Man — quarry browns/greys.
    stone: [null, '#0D0D14', '#C8A878', '#94703E', '#5E4222', '#F2F7FF', '#B4A488',
            '#42301A', '#FFE3C4', '#8CFF6A', '#FFD23E', '#322412', '#FFFFFF', '#120E08',
            '#A88452', '#74562E'],
    // Tidal Man — deep water blues.
    tidal: [null, '#0D0D14', '#7AE8FF', '#2EA8D8', '#145A8C', '#F2F7FF', '#A8D8E8',
            '#0E3E64', '#FFE3C4', '#22E6FF', '#8CFF9E', '#0A2C4A', '#FFFFFF', '#06121E',
            '#52C4E8', '#2280B0'],
    // Data Man — neon cyber magenta/cyan.
    data: [null, '#0D0D14', '#FF8CE8', '#E832B4', '#8C1470', '#0A0A14', '#22E6FF',
           '#5A0E48', '#FFE3C4', '#22E6FF', '#C4FF6A', '#32082A', '#FFFFFF', '#05050C',
           '#FF5AD2', '#12E6C8'],
    // Vine Man — forest greens.
    vine: [null, '#0D0D14', '#A8E86A', '#4EA82E', '#2E6418', '#F2F7FF', '#C4D8A8',
           '#1C4210', '#FFE3C4', '#FF6A8C', '#FFD23E', '#143208', '#FFFFFF', '#0C1406',
           '#78C448', '#3E7E24'],
    // Goliath Mech — fortress gunmetal/gold.
    goliath: [null, '#0D0D14', '#B8C4D8', '#74809A', '#424C64', '#F2F7FF', '#98A4BC',
              '#2A3244', '#FFE3C4', '#FF5A4E', '#FFD23E', '#1A2030', '#FFFFFF', '#0A0E18',
              '#5E6A84', '#8C98B0'],
    // Twin Guardian — violet/white elite mech.
    guardian: [null, '#0D0D14', '#D8C4FF', '#9A6AE8', '#5E34A8', '#F2F7FF', '#C4B4E8',
               '#3A2070', '#FFE3C4', '#FF5A4E', '#FFD23E', '#22E6FF', '#FFFFFF', '#0E0A1E',
               '#7E52C4', '#B08CE8'],
    // Omega Overlord — black/red/gold final form.
    omega: [null, '#0D0D14', '#FF8C6A', '#D42B1C', '#7E1008', '#F2F7FF', '#E8B4A8',
            '#4E0A06', '#FFD23E', '#FF2E1C', '#FFB03E', '#2E0806', '#FFFFFF', '#0A0406',
            '#A82214', '#5E647E']
  };

  /* ------------------------------------------------------------------ */
  /* Stage themes (indices 10..15 carry the environment colors)          */
  /* ------------------------------------------------------------------ */

  PAL.stage = {
    s1: { // Magma Foundry — charred steel + lava.
      name: 'MAGMA FOUNDRY',
      colors: [null, '#0D0D14', '#3A2E2A', '#241C1A', '#161010', '#5E4A3E', '#8C6A52',
               '#FF6A1C', '#FFB03E', '#FFE3C4', '#B03210', '#FF4A10', '#FFD23E',
               '#2E2420', '#1A1412', '#0A0806']
    },
    s2: { // Glacier Spire.
      name: 'GLACIER SPIRE',
      colors: [null, '#0D1420', '#B9E4F2', '#7EC4E4', '#4E94BC', '#E8F8FF', '#9AD4EC',
               '#2E6488', '#FFE3C4', '#22E6FF', '#CFEFFA', '#1C4A6E', '#FFFFFF',
               '#16283C', '#0E1C2C', '#68A8C8']
    },
    s3: { // Volt Dynamo.
      name: 'VOLT DYNAMO',
      colors: [null, '#0D0D14', '#3E4458', '#2A2E3E', '#1A1C28', '#5E6478', '#8C92A8',
               '#FFD23E', '#FFF29A', '#22E6FF', '#B08A10', '#E8C452', '#FFFFFF',
               '#14161E', '#0C0D14', '#484E64']
    },
    s4: { // Gale Skyway.
      name: 'GALE SKYWAY',
      colors: [null, '#0D1830', '#8CD8F2', '#5AB4DC', '#3284B4', '#F2F7FF', '#D8ECF8',
               '#1C5480', '#FFE3C4', '#22E6B8', '#A8DCF2', '#6898B8', '#FFFFFF',
               '#122844', '#0C1C34', '#74A8C8']
    },
    s5: { // Quarry Depths.
      name: 'QUARRY DEPTHS',
      colors: [null, '#0D0A06', '#5E4A32', '#42331E', '#2A2012', '#8C6E4A', '#B08E62',
               '#FFD23E', '#C4A878', '#8CFF6A', '#322614', '#6E5638', '#FFFFFF',
               '#1C140A', '#120D06', '#78603E']
    },
    s6: { // Hydro Dam.
      name: 'HYDRO DAM',
      colors: [null, '#06121E', '#2E6E8C', '#1C4A66', '#10304A', '#5294B0', '#7AB4CE',
               '#22E6FF', '#A8D8E8', '#8CFF9E', '#0E2438', '#3E7E9C', '#FFFFFF',
               '#0A1C2C', '#071420', '#4488A8']
    },
    s7: { // Neon Cyber-Grid.
      name: 'NEON CYBER-GRID',
      colors: [null, '#05050C', '#1A1030', '#120A22', '#0A0616', '#E832B4', '#22E6FF',
               '#FF5AD2', '#C4FF6A', '#8CFF9E', '#5A1470', '#12E6C8', '#FFFFFF',
               '#0C0818', '#080510', '#2E1C52']
    },
    s8: { // Timber Canopy.
      name: 'TIMBER CANOPY',
      colors: [null, '#0C1406', '#4EA82E', '#357E1C', '#205212', '#8C6238', '#B08252',
               '#FFD23E', '#A8E86A', '#FF6A8C', '#163208', '#6E4E2A', '#FFFFFF',
               '#142208', '#0C1606', '#5E8C3E']
    },
    s9: { // Outer Citadel.
      name: 'OUTER CITADEL',
      colors: [null, '#0A0A12', '#42425E', '#2E2E44', '#1C1C2E', '#6A6A8C', '#8C8CB0',
               '#FF5A4E', '#FFD23E', '#22E6FF', '#242438', '#525272', '#FFFFFF',
               '#14141E', '#0C0C14', '#363650']
    },
    s10: { // Core Reactor.
      name: 'CORE REACTOR',
      colors: [null, '#0A0406', '#5E1810', '#420E08', '#2A0806', '#8C2E1C', '#B04226',
               '#FFD23E', '#FF8C6A', '#FF2E1C', '#320A06', '#742214', '#FFFFFF',
               '#1C0604', '#120404', '#4E140C']
    }
  };

  /* ------------------------------------------------------------------ */
  /* Shared UI / FX palette                                              */
  /* ------------------------------------------------------------------ */

  PAL.ui = {
    colors: [null, '#0D0D14', '#F2F7FF', '#B9C6D8', '#6E7E96', '#2E9BE8', '#6FD8FF',
             '#FF5A4E', '#FFD23E', '#22E6B8', '#8CFF6A', '#FF4FD8', '#FFB03E',
             '#1A2233', '#10141E', '#080A10']
  };

  window.PAL = PAL;
})();