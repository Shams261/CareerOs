import type { CSSProperties } from 'react';
import type { TimeOfDay } from './express-domain';

/**
 * The Weekly Express's colours (WI-170): the picture's own, by the owner's clock, not the app's
 * theme (a night sky stays a night sky in light mode, a day stays a day in dark mode). The card
 * around it, its words and its buttons follow the app's theme as every card does. Set as custom
 * properties on the card, so a change of hour only swaps values and the fills fade between them.
 */
const LANDSCAPE: Record<TimeOfDay, Record<string, string>> = {
  day: {
    sky: '#9cdff8',
    horizon: '#fff8d8',
    cloud: '#fffef4',
    title: '#10394a',
    sub: '#184f5c',
    sun: '#ffbb36',
    sunedge: '#ffe589',
    snow: '#fffdf2',
    ice: '#c4e5ed',
    rock: '#78b2ce',
    ridge: '#4287ac',
    far: '#97ced0',
    hill: '#6ab9a5',
    hill2: '#389688',
    pine: '#116761',
    fir: '#064956',
    leaf: '#339970',
    grass: '#88bf58',
    lawn: '#cee078',
    lake: '#50bec7',
    light: '#d8ffff',
    stone: '#efb779',
    shade: '#d68a5a',
    dark: '#90513f',
    wall: '#ffdd9c',
    roof: '#dc4a30',
    glass: '#93c9cd',
  },
  sunset: {
    sky: '#ff9883',
    horizon: '#ffe88c',
    cloud: '#fff1c7',
    title: '#421f32',
    sub: '#5d3340',
    sun: '#fff8bb',
    sunedge: '#ffc962',
    snow: '#ffe0ae',
    ice: '#e7a393',
    rock: '#ad789a',
    ridge: '#725584',
    far: '#eb9d8b',
    hill: '#b97875',
    hill2: '#8b5966',
    pine: '#4d425e',
    fir: '#283951',
    leaf: '#786052',
    grass: '#bb8549',
    lawn: '#f4bf60',
    lake: '#d98680',
    light: '#ffe298',
    stone: '#e19a69',
    shade: '#bf6d51',
    dark: '#693f4b',
    wall: '#ffc777',
    roof: '#c13933',
    glass: '#947c97',
  },
  night: {
    sky: '#0d2047',
    horizon: '#6b83ba',
    cloud: '#899bc4',
    title: '#fff9df',
    sub: '#dbe8ff',
    sun: '#ffbb36',
    sunedge: '#ffe589',
    snow: '#adceed',
    ice: '#7295c0',
    rock: '#4f6f9d',
    ridge: '#304979',
    far: '#6681b1',
    hill: '#365e88',
    hill2: '#234c6d',
    pine: '#163960',
    fir: '#0a2541',
    leaf: '#1d5261',
    grass: '#246267',
    lawn: '#458585',
    lake: '#236092',
    light: '#8fcbed',
    stone: '#63769a',
    shade: '#425679',
    dark: '#233755',
    wall: '#ab92a1',
    roof: '#9c3341',
    glass: '#375579',
  },
};

/** What shows by day or by night, as opacities (the sun sinks at sunset). */
const SHOW: Record<TimeOfDay, Record<string, string>> = {
  day: { day: '1', night: '0', 'cloud-o': '1', 'sun-drop': '0px' },
  sunset: { day: '1', night: '0', 'cloud-o': '1', 'sun-drop': '62px' },
  night: { day: '0', night: '1', 'cloud-o': '.23', 'sun-drop': '0px' },
};

/** The picture's fixed parts: the rails, a station's plate, the paper of its buttons. */
const FIXED: Record<string, string> = {
  rail: '#103544',
  paper: '#fffef8',
  'plate-ink': '#10394a',
  'tag-ink': '#fff7da',
  'chosen-ring': '#a6edd2',
  'chosen-tick': '#ffdf69',
};

/** The custom properties for one time of day, as a style for the card (`--x-sky` …). */
export function expressStyle(time: TimeOfDay): CSSProperties {
  const all = { ...FIXED, ...LANDSCAPE[time], ...SHOW[time] };
  return Object.fromEntries(
    Object.entries(all).map(([k, v]) => [`--x-${k}`, v]),
  ) as CSSProperties;
}

/** A station plate's colours: [face, lower edge]. */
export const PLATE = {
  counted: ['linear-gradient(#ffdc66, #ffbf2a)', '#f39c1d'],
  kept: ['linear-gradient(#fff1c2, #ffe08a)', '#e9c25a'],
  open: ['#fff8e4', '#e6d7b7'],
  ahead: ['#fffae9', '#e6d7b7'],
  chosen: ['#096e68', '#075451'],
} as const;
