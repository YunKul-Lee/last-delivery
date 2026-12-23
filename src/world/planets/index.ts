import type { PlanetDef } from './types';
import { belt } from './belt';
import { desert } from './desert';
import { echo } from './echo';
import { ice } from './ice';
import { jungle } from './jungle';
import { ocean } from './ocean';
import { station } from './station';
import { vela3 } from './vela3';
import { volcano } from './volcano';

export const PLANETS: PlanetDef[] = [vela3, ice, volcano, jungle, station, ocean, desert, belt, echo];

/** URL 검색 문자열(?planet=<id>)에서 시작 행성을 고른다. 없거나 모르면 벨라-3. */
export function resolvePlanetId(search: string): string {
  const id = new URLSearchParams(search).get('planet');
  if (!id) return 'vela3';
  if (!getPlanet(id)) {
    console.warn(`[planets] 알 수 없는 행성 '${id}', 벨라-3로 시작합니다`);
    return 'vela3';
  }
  return id;
}

export function getPlanet(id: string): PlanetDef | undefined {
  return PLANETS.find((p) => p.id === id);
}
