// The photo set of the button pictures: our models before photographs of open land, sea and sky (Poly Haven, CC0), in one sun, with a shadow on the ground.
import * as THREE from 'three';
import hills from '../assets/ui/bg-hills.webp'; import rock from '../assets/ui/bg-rock.webp'; import sky from '../assets/ui/bg-sky.webp'; import sea from '../assets/ui/bg-sea.webp';
import { UNITS, BLDS } from './data.js';
const PLACE = { hills, rock, sky, sea }, FLY = new Set(['jet', 'heli', 'uav']), AIR = new Set(['c130', 'uh60', 'b2', 'tomahawk', 'interceptor', 'bomb']);
const TOP = { b2: .95, f35: .62, f15: .62, c130: .5 };   // shown nose on and tipped down towards the viewer: the wing tells which aircraft it is
const placeOf = k => { const d = UNITS[k] || BLDS[k]; return AIR.has(k) || !BLDS[k] && FLY.has(d?.kind) ? 'sky' : d?.kind === 'ship' || d?.sea ? 'sea' : BLDS[k] ? 'hills' : 'rock'; };
/** Loads the backdrops and returns the set for renderIcons. */
export async function photoSet(w = 360, h = 200) {
  const pic = {}; await Promise.all(Object.entries(PLACE).map(async ([k, src]) => { const i = new Image(); i.src = src; await i.decode(); pic[k] = i; }));
  let sun, floor, tex; const cut = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); const c = new THREE.Vector3(), s = new THREE.Vector3(), v = new THREE.Vector3();
  return {
    w, h,
    stage(r, sc, cam) {
      r.toneMappingExposure = 1.05; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; cam.fov = 26; tex = {};
      for (const k in pic) { const t = tex[k] = new THREE.Texture(pic[k]); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; }
      sun = new THREE.DirectionalLight(0xfff1dc, 4.2); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sc.add(sun, sun.target, new THREE.HemisphereLight(0xcfe2ff, 0xa8824e, 1.9));
      floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ color: 0x1a1006, opacity: .62 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
    },
    shoot({ r, sc, cam, g, k, box }) {
      const at = placeOf(k), b = !!BLDS[k], fly = at === 'sky'; sc.background = tex[at]; sc.backgroundIntensity = at === 'sea' ? .8 : .92; floor.visible = !fly && at !== 'sea';
      g.rotation.set(TOP[k] || 0, b ? .5 : TOP[k] ? .42 : fly ? .95 : .8, fly && !TOP[k] ? -.14 : 0); g.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); g.updateMatrixWorld(true); box.setFromObject(g); const deep = at === 'sea' ? -.7 : -.04; if (b) box.min.y = Math.max(box.min.y, deep); cut.constant = -deep; r.clippingPlanes = b ? [cut] : [];   // foundations stay under the ground
      box.getCenter(c); box.getSize(s); const R = s.length() / 2, tilt = b ? .34 : fly ? .1 : .2; floor.position.set(c.x, box.min.y + .03, c.z); floor.scale.setScalar(R * 8);
      sun.position.set(c.x - R * 1.6, c.y + R * 2.2, c.z + R * 1.5); sun.target.position.copy(c); const q = sun.shadow.camera; q.left = q.bottom = -R * 1.7; q.right = q.top = R * 1.7; q.near = .1; q.far = R * 6; q.updateProjectionMatrix();
      // move in until the model fills the frame. The buttons crop the picture by their shape: what matters stays in the middle, 3:2
      let D = R * 4, y = 0; const put = () => { cam.position.set(c.x, c.y + Math.sin(tilt) * D, c.z + Math.cos(tilt) * D); cam.near = Math.max(.05, D - R * 3); cam.far = D + R * 12; cam.lookAt(c); cam.setViewOffset(w, h, 0, y, w, h); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
      for (let n = 0; n < 5; n++) {
        put(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; g.traverse(m => { const p = m.isMesh && m.geometry.attributes.position; if (!p) return; const step = Math.max(1, p.count / 900 | 0); for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); if (b && v.y < deep) continue; v.project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } });
        const men = UNITS[k]?.kind === 'inf'; D *= Math.max((x1 - x0) / 1.5, (y1 - y0) / (men ? 1.9 : 1.56)); y -= (men ? y1 - .74 : (y0 + y1) / 2) * h / 2;   // soldiers come close, from the knees up
      }
      put(); r.render(sc, cam);
    },
    done() { for (const k in tex) tex[k].dispose(); floor.geometry.dispose(); floor.material.dispose(); sun.shadow.map?.dispose(); },
  };
}
