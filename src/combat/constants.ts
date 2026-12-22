/** 가벼운 비행 전투 수치(spec 값). 손맛 조정은 여기서. */
export const LOCK_H = (30 * Math.PI) / 180;
export const LOCK_V = (35 * Math.PI) / 180;
export const LOCK_RANGE = 220;
export const LOCK_HOLD = 0.5;

export const FIRE_RATE = 6;
export const PLAYER_BOLT_SPEED = 160;
export const PLAYER_BOLT_LIFE = 2;
export const PLAYER_BOLTS = 48;

export const DRONE_HP = 3;
export const DRONE_HIT_R = 2.0;
export const DRONE_SPEED = 45;
export const ORBIT_MIN = 40;
export const ORBIT_MAX = 80;
export const DRONE_MIN_CLEAR = 8;
export const DRONE_CEILING = 400;
export const SPAWN_MIN = 60;
export const SPAWN_MAX = 120;

/** 추격(사냥꾼): 우주선 뒤 이만큼 떨어져 따라온다. 크루즈(55)보다 빠르고 부스트(130)보다 느리다. */
export const HUNTER_TRAIL = 100;
export const HUNTER_SPEED = 62;
/** 기체 사이 좌우 간격(m) */
export const HUNTER_SPREAD = 12;
/** 사냥꾼 사격 간격 배수(드론보다 뜸하게 — 뒤에서 쏘는 탄은 곧게 날면 거의 다 맞으므로) */
export const HUNTER_FIRE_SLOW = 1.5;
/** 사냥꾼은 사격 창(ENEMY_FIRE_MIN × HUNTER_FIRE_SLOW)마다 한 발만 */
export const HUNTER_MAX_SHOOTERS = 1;

export const ENEMY_FIRE_MIN = 1.6;
export const ENEMY_FIRE_MAX = 2.4;
export const ENEMY_BOLT_SPEED = 35;
export const ENEMY_BOLT_LIFE = 6;
export const ENEMY_BOLTS = 16;
export const MAX_SHOOTERS = 2;

export const SHIELD = 100;
export const HULL = 100;
export const BOLT_DAMAGE = 12;
export const SHIP_HIT_R = 3.0;
export const REGEN_DELAY = 3;
export const REGEN_RATE = 25;

/** 지킬 대상을 노리는 기체의 체력(드론은 3) */
export const WARD_RAIDER_HP = 10;
/** 지킬 대상(운반차)을 노리는 적: 기체 수와 상관없이 전체에서 이 간격(초)마다 한 발. 25발(약 40초)이면 체력 100이 다 깎인다. */
export const WARD_FIRE_GAP = 1.6;
export const WARD_BOLT_DAMAGE = 4;
export const WARD_HIT_R = 4;
/** 이보다 멀면 쏘지 않는다(탄이 닿기 전에 사라짐) */
export const WARD_FIRE_RANGE = 200;
/** 대상 위로 맴도는 높이(m) */
export const WARD_LIFT_MIN = 15;
export const WARD_LIFT_MAX = 35;
