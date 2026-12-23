/** 에코의 좌표. 착륙장(원점) 위에는 바위 지붕, 남쪽(+z)에 마을, 북쪽(-z) 골짜기 끝에 신호기 능선. */

/** 추격 중 천장(지면 위 m). 비행 바위는 모두 이보다 높다. */
export const ECHO_CEILING = 40;

/** 착륙장을 하늘에서 숨기는 바위 지붕과 네 기둥 */
export const ROOF = { x: 0, z: 0, w: 90, d: 90, height: 26 };
export const PILLARS = [[42, 42], [42, -42], [-42, 42], [-42, -42]].map(([x, z]) => ({ x, z, r: 4, height: 26 }));

/** 마을 집. rot는 문이 마을 마당(0, 62)을 보는 방향. */
export const HOUSES = [[-56, 34], [-52, 54], [-38, 68], [-22, 78], [-3, 82], [17, 79], [34, 70], [52, 56], [58, 36]].map(([x, z]) => ({
  x, z, r: 3.6, rot: Math.atan2(-x, 62 - z),
}));
/** 방송 안테나 */
export const MAST = { x: -62, z: 8, r: 2, height: 34 };

export const CRATES = { x: 26, z: -12 };
export const STORE = { x: 12, z: 62 };
export const CHILD = { x: -12, z: 60 };
export const RHEA = { x: -25, z: 14 };

/** 낡은 신호기가 있는 능선과 함대가 정한 착륙지 */
export const DECOY_ZONE = { x: 0, z: -820, r: 20 };
export const DECOY = { x: 11, z: -827 };
export const FLEET_ZONE = { x: 430, z: -330, r: 24 };
export const CAPTAIN = { x: 443, z: -339 };

/** 추격 시작·재시도 위치 [x, z, yaw, 높이] */
export const CHASE_ORIGIN: [number, number, number, number] = [0, -820, 0, 25];
export const ARRIVAL: [number, number, number, number] = [150, -500, Math.atan2(-150, 500), 60];

/** 골짜기를 채운 비행 바위. 시드 고정이라 늘 같은 배치. */
export const ROCKS = (() => {
  let s = 2718;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const out: { x: number; z: number; r: number; height: number }[] = [];
  const off = (x: number, z: number, p: { x: number; z: number; r: number }) => Math.hypot(x - p.x, z - p.z) - p.r;
  for (let tries = 0; out.length < 46 && tries < 6000; tries++) {
    const x = Math.round((rand() - 0.5) * 420), z = Math.round(-780 + rand() * 660);
    const r = Math.round((5 + rand() ** 1.5 * 9) * 10) / 10;
    if (Math.hypot(x, z) < r + 100 || off(x, z, DECOY_ZONE) < r + 35 || off(x, z, FLEET_ZONE) < r + 35) continue;
    if (Math.hypot(x - ARRIVAL[0], z - ARRIVAL[1]) < r + 35) continue;
    if (out.some((o) => off(x, z, o) < r + 16)) continue;
    out.push({ x, z, r, height: Math.round(55 + rand() * 25) });
  }
  return out;
})();
