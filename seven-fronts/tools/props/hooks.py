f='src/world-decor.js';s=open(f).read()
a=s.index("  // ---- props (world-props.js models placed by world-features.js): one InstancedMesh per (model variant, 120 u region)")
b=s.index("  const tmpA = new THREE.Matrix4(), tmpC = new THREE.Color();")
s=s[:a]+"  // ---- props placed by world-features.js: library models, or the generated ones of world-props.js (props-draw.js)\n  const props = createProps(T, tier, mats, look, { group, meshes, geos });\n\n"+s[b:]
def r(x,y):
    global s
    assert s.count(x)==1,(x,s.count(x)); s=s.replace(x,y)
r("import { PSTRIDE } from './world-features.js';\nimport { PROPS, PROP_META } from './world-props.js';\n","import { createProps } from './props-draw.js';\n")
i=s.index("function clear(x, z, r, rBlock, onBlocker)"); j=s.index("    return removed;",i)
s=s[:j]+"    return removed + props.clear(x, z, r, rBlock, onBlocker);"+s[j+len("    return removed;"):]
r("propCount, propTris, clear, dispose() {","propCount: props.propCount, propTris: props.propTris, clear, update: props.update, dispose() { props.dispose();")
D=s
f='src/world-unit.js';s=open(f).read()
r("""  if (bld) {
    const metal = new Float32Array(64), nb = bld.big.layers | 0, ns = bld.small.layers | 0;
    const ml = (g, o) => { const L = g.meta && g.meta.layers || []; for (let i = 0; i < L.length && o + i < 64; i++) metal[o + i] = +L[i].metal || 0; };
    ml(bld.big, 0); ml(bld.small, nb);
    BU = Object.assign({}, UU, {
      wBA0: { value: bld.big.texA }, wBN0: { value: bld.big.texN }, wBA1: { value: bld.small.texA }, wBN1: { value: bld.small.texN },
      wBldP: { value: new THREE.Vector4(nb, ns, 0, 0) }, wBldMetal: { value: metal },
    });
  }
""","""  const partSet = (set) => {
    const metal = new Float32Array(64), nb = set.big.layers | 0, ns = set.small.layers | 0;
    const ml = (g, o) => { const L = g.meta && g.meta.layers || []; for (let i = 0; i < L.length && o + i < 64; i++) metal[o + i] = +L[i].metal || 0; };
    ml(set.big, 0); ml(set.small, nb);
    return Object.assign({}, UU, {
      wBA0: { value: set.big.texA }, wBN0: { value: set.big.texN }, wBA1: { value: set.small.texA }, wBN1: { value: set.small.texN },
      wBldP: { value: new THREE.Vector4(nb, ns, 0, 0) }, wBldMetal: { value: metal },
    });
  };
  if (bld) BU = partSet(bld);
  // the scenery parts (props-data.js) have arrays of their own: make({ set: 'prp' }, 'prop' | 'prophug')
  const prp = A && A.prp && A.prp.big && A.prp.big.texA && A.prp.small && A.prp.small.texA ? A.prp : null, PU = prp ? partSet(prp) : null;
""")
r("    const tex = bld && (variant === '' ||","    const pset = PU && opts.set === 'prp', tex = (bld || pset) && (variant === '' ||")
r("    if (tex) m.defines = Object.assign(m.defines || {}, { W_BLD: 1 });\n","    if (tex) m.defines = Object.assign(m.defines || {}, { W_BLD: 1 });\n    if (pset) m.defines = Object.assign(m.defines || {}, { W_PRP: 1 });\n")
r("(tex ? 'B' : '')","(tex ? 'B' : '') + (pset ? 'P' : '')")
r("uniforms: Object.assign({}, tex ? BU :","uniforms: Object.assign({}, pset ? PU : tex ? BU :")
r("m.userData.wK = KU; ","m.userData.wK = KU; m.userData.wMake = make; ")
r("		if ( bA.a < 0.5 ) discard;\n","""#ifdef W_PRP
		// wire mesh thinner than a pixel: keep its share of the pixels instead of losing it to the mip levels
		if ( bA.a < 0.06 + 0.88 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) ) discard;
#else
		if ( bA.a < 0.5 ) discard;
#endif
""")
open('src/world-unit.js','w').write(s); open('src/world-decor.js','w').write(D)
