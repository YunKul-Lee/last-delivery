import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/** WebGL 렌더러 + 후처리(블룸) 파이프라인. RenderPass → UnrealBloom → OutputPass(톤매핑·sRGB). */
export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly composer: EffectComposer;
  readonly bloom: UnrealBloomPass;
  private renderPass: RenderPass;
  private viewCamera: THREE.PerspectiveCamera;

  constructor(container: HTMLElement, scene: THREE.Scene, private camera: THREE.PerspectiveCamera) {
    const dpr = Math.min(window.devicePixelRatio, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;

    this.gl = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.gl.setPixelRatio(dpr);
    this.gl.setSize(w, h);
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.0;
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.gl.domElement);

    // HDR(HalfFloat) + MSAA 타깃: 발광값이 1을 넘어야 블룸이 자연스럽다.
    const target = new THREE.WebGLRenderTarget(w * dpr, h * dpr, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.gl, target);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.viewCamera = camera;
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.45, 0.4, 0.9);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    window.addEventListener('resize', () => this.resize());
  }

  private resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (const c of new Set([this.camera, this.viewCamera])) {
      c.aspect = w / h;
      c.updateProjectionMatrix();
    }
    this.gl.setSize(w, h);
    this.composer.setSize(w, h);
  }

  /** 그릴 장면·카메라를 바꾼다(게임 / 지도 / 워프 터널). 같은 컴포저·블룸을 쓴다. */
  setView(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.renderPass.scene = scene;
    this.renderPass.camera = camera;
    this.viewCamera = camera;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }

  render() {
    this.composer.render();
  }
}
