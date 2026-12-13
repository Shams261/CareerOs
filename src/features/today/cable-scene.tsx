import {
  ExpressBack,
  ExpressCable,
  ExpressDefs,
  ExpressStation,
} from '@/features/week/express-scene';

/**
 * Home's picture (WI-170, the owner's ask of 2026-12-13: Home in Goal's style), drawn on the
 * server: the Weekly Express's valley with a meadow where the viaduct stands, the TODAY station
 * with one window a goal of the day, lit once done, and the cable across the valley.
 */
export function CableScene({ done, total }: { done: number; total: number }) {
  return (
    <>
      <ExpressDefs />
      <ExpressBack viaduct={false} />
      <g transform="translate(1090 353)">
        <ExpressStation done={done} total={total} label="TODAY" />
      </g>
      <ExpressCable />
    </>
  );
}
