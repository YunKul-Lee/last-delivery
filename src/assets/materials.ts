import * as THREE from 'three';
import { MATERIALS, type MapKind, type MaterialDef, type MaterialId, type ProceduralDef, type TextureSet } from './manifest';
import { getProcTextures } from './procedural';

const TEX_ROOT = `${import.meta.env.BASE_URL}assets/tex/`;
const DEFAULT_MAPS: MapKind[] = ['albedo', 'normal', 'roughness', 'metalness'];

const loader = new THREE.TextureLoader();
const cache = new Map<MaterialId, THREE.MeshStandardMaterial>();

function attachTextures(mat: THREE.MeshStandardMaterial, set: TextureSet) {
  for (const kind of set.maps ?? DEFAULT_MAPS) {
    const url = `${TEX_ROOT}${set.path}_${kind}.webp`;
    loader.load(
      url,
      (tex) => {
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(...(set.repeat ?? [1, 1]));
        tex.anisotropy = 8;
        switch (kind) {
          case 'albedo':
            tex.colorSpace = THREE.SRGBColorSpace;
            mat.map = tex;
            mat.color.set(0xffffff);
            break;
          case 'normal':
            mat.normalMap = tex;
            break;
          case 'roughness':
            mat.roughnessMap = tex;
            mat.roughness = 1;
            break;
          case 'metalness':
            mat.metalnessMap = tex;
            mat.metalness = 1;
            break;
          case 'emissive':
            tex.colorSpace = THREE.SRGBColorSpace;
            mat.emissiveMap = tex;
            break;
        }
        mat.needsUpdate = true;
      },
      undefined,
      () => console.warn(`[materials] 텍스처 없음, 기본 색 사용: ${url}`),
    );
  }
}

function applyProcedural(mat: THREE.MeshStandardMaterial, p: ProceduralDef) {
  const t = getProcTextures(p.kind);
  // clone()은 이미지(Source)를 공유하므로 GPU 업로드는 한 번뿐이고 반복값만 다르다.
  const rep = (tex: THREE.Texture) => {
    const c = tex.clone();
    c.repeat.set(...(p.repeat ?? [1, 1]));
    return c;
  };
  mat.map = rep(t.albedo);
  mat.normalMap = rep(t.normal);
  mat.roughnessMap = rep(t.roughness);
  mat.normalScale.setScalar(p.normalScale ?? 1);
}

/** 같은 id는 같은 머티리얼 인스턴스를 공유한다(텍스처 교체가 한 번에 반영됨). */
export function getMaterial(id: MaterialId): THREE.MeshStandardMaterial {
  const hit = cache.get(id);
  if (hit) return hit;

  const def: MaterialDef = MATERIALS[id];
  const mat = new THREE.MeshStandardMaterial({
    name: id,
    color: def.color,
    roughness: def.roughness,
    metalness: def.metalness,
    emissive: def.emissive ?? 0x000000,
    emissiveIntensity: def.emissiveIntensity ?? 1,
    transparent: def.transparent ?? false,
    opacity: def.opacity ?? 1,
    vertexColors: def.vertexColors ?? false,
  });
  if (def.procedural) applyProcedural(mat, def.procedural);
  if (def.textures) attachTextures(mat, def.textures);
  cache.set(id, mat);
  return mat;
}

/** 깜빡이는 조명처럼 개별 값을 바꿔야 할 때 쓰는 복제본. */
export function cloneMaterial(id: MaterialId): THREE.MeshStandardMaterial {
  return getMaterial(id).clone();
}

/** 프리미티브 + 머티리얼 id로 메시 하나를 만든다. */
export function mesh(
  geo: THREE.BufferGeometry,
  mat: MaterialId | THREE.Material,
  opts: { pos?: [number, number, number]; rot?: [number, number, number]; shadow?: boolean } = {},
): THREE.Mesh {
  const m = new THREE.Mesh(geo, typeof mat === 'string' ? getMaterial(mat) : mat);
  if (opts.pos) m.position.set(...opts.pos);
  if (opts.rot) m.rotation.set(...opts.rot);
  const shadow = opts.shadow ?? true;
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  return m;
}

/** manifest 공유 머티리얼인지(행성 정리 때 이건 dispose하지 않는다). */
export function isSharedMaterial(m: THREE.Material): boolean {
  for (const v of cache.values()) if (v === m) return true;
  return false;
}

/** 공유 머티리얼 from을 쓰는 메시를 to로 바꾼다(같은 모델을 다른 색 조합으로 재사용). */
export function recolor(root: THREE.Object3D, map: Partial<Record<MaterialId, MaterialId>>) {
  const swap = new Map<THREE.Material, THREE.Material>();
  for (const [from, to] of Object.entries(map) as [MaterialId, MaterialId][]) swap.set(getMaterial(from), getMaterial(to));
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !Array.isArray(m.material)) {
      const to = swap.get(m.material);
      if (to) m.material = to;
    }
  });
}
