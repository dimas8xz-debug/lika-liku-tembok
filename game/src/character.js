// The explorer: a chibi low-poly character built from Three.js primitives — big head
// with a real face (eyes with highlights, brows, nose, smile, blush), panelled safari
// hat, orange scarf that flutters, backpack with a rolled map and bottle, swinging
// arms/legs, squash-and-stretch bob. Bright colours so he reads clearly from the
// third-person camera. animate(t, world) drives walk/idle/win poses.

const T = window.THREE;

function mat(color, rough = 0.75) {
  return new T.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
}
// procedural cloth: woven threads, optional stripes / straw / hair strands, with bump
function clothTexture(base, accent, style = 'weave') {
  const size = 256;
  const c = document.createElement('canvas');
  const bc = document.createElement('canvas');
  c.width = c.height = bc.width = bc.height = size;
  const g = c.getContext('2d');
  const b = bc.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, size, size);
  let seed = 13;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  if (style === 'stripes') {
    for (let y = 0; y < size; y += 56) {
      g.fillStyle = accent;
      g.fillRect(0, y, size, 24);
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.fillRect(0, y + 24, size, 6);
      b.fillStyle = '#b5b5b5';
      b.fillRect(0, y, size, 24);
    }
  }
  if (style === 'straw') {
    for (let i = 0; i < 130; i++) {
      const x = rnd() * size;
      g.strokeStyle = rnd() > 0.5 ? 'rgba(160,110,40,0.55)' : 'rgba(255,232,170,0.65)';
      g.lineWidth = 2 + rnd() * 2.5;
      g.beginPath();
      g.moveTo(x, -4);
      g.lineTo(x + (rnd() - 0.5) * 26, size + 4);
      g.stroke();
    }
    for (let y = 0; y < size; y += 26) {
      g.fillStyle = 'rgba(150,100,36,0.35)';
      g.fillRect(0, y, size, 3);
      b.fillStyle = '#4a4a4a';
      b.fillRect(0, y, size, 3);
    }
  }
  if (style === 'hair') {
    for (let i = 0; i < 240; i++) {
      const x = rnd() * size;
      g.strokeStyle = rnd() > 0.45 ? 'rgba(20,10,4,0.7)' : 'rgba(146,94,52,0.65)';
      g.lineWidth = 1.6 + rnd() * 2;
      g.beginPath();
      g.moveTo(x, -4);
      g.quadraticCurveTo(x + (rnd() - 0.5) * 18, size / 2, x + (rnd() - 0.5) * 30, size + 4);
      g.stroke();
    }
  }
  if (style === 'canvas') {
    g.strokeStyle = accent;
    g.lineWidth = 3;
    g.setLineDash([9, 7]);
    g.strokeRect(14, 14, size - 28, size - 28);
    g.setLineDash([]);
  }
  // weave grid over everything
  for (let i = 0; i < size; i += 7) {
    g.fillStyle = 'rgba(0,0,0,0.10)';
    g.fillRect(0, i, size, 1.6);
    g.fillRect(i, 0, 1.6, size);
    g.fillStyle = 'rgba(255,255,255,0.10)';
    g.fillRect(0, i + 2, size, 1.2);
    b.fillStyle = i % 8 === 0 ? '#a6a6a6' : '#666666';
    b.fillRect(0, i, size, 2);
    b.fillRect(i, 0, 2, size);
  }
  for (let i = 0; i < 220; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(0,0,0,0.13)' : 'rgba(255,255,255,0.13)';
    g.fillRect(rnd() * size, rnd() * size, 2.2, 2.2);
  }
  const map = new T.CanvasTexture(c);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.encoding = T.sRGBEncoding;
  map.anisotropy = 8;
  const bump = new T.CanvasTexture(bc);
  bump.wrapS = bump.wrapT = T.RepeatWrapping;
  return { map, bump };
}
function clothMat(base, accent, style = 'weave', rough = 0.88) {
  const { map, bump } = clothTexture(base, accent, style);
  return new T.MeshStandardMaterial({
    map, bumpMap: bump, bumpScale: 0.42, roughness: rough, metalness: 0,
  });
}
function ballMat(r, material, sx = 1, sy = 1, sz = 1) {
  const m = new T.Mesh(new T.SphereGeometry(r, 28, 20), material);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  return m;
}
function boxMat(w, h, d, material) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), material);
  m.castShadow = true;
  return m;
}
function cylMat(rt, rb, h, material, seg = 22) {
  const m = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), material);
  m.castShadow = true;
  return m;
}
function ball(r, color, sx = 1, sy = 1, sz = 1, rough = 0.75) {
  const m = new T.Mesh(new T.SphereGeometry(r, 24, 18), mat(color, rough));
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  return m;
}
function box(w, h, d, color, rough = 0.8) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat(color, rough));
  m.castShadow = true;
  return m;
}
function cyl(rt, rb, h, color, seg = 18, rough = 0.8) {
  const m = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), mat(color, rough));
  m.castShadow = true;
  return m;
}

export function buildCharacter() {
  const root = new T.Group(); // positioned at feet, rotated to heading
  const body = new T.Group(); // bob / squash / lean
  root.add(body);

  const SKIN = '#ffcf9e';
  const SHIRT = '#00b8a9';
  const SHIRT_D = '#047a72';
  const SHORTS = '#8a5a2b';
  const HAT = '#f5b81e';
  const HAT_D = '#c98f2e';
  const SCARF = '#ff5e00';
  const HAIR = '#4a2c14';
  const skinMat = new T.MeshStandardMaterial({ color: SKIN, roughness: 0.52, metalness: 0 });
  const shirtMat = clothMat(SHIRT, SHIRT_D, 'stripes');
  const shirtDarkMat = clothMat(SHIRT_D, SHIRT, 'weave');
  const shortsMat = clothMat(SHORTS, '#6d421c', 'weave');
  const hatMat = clothMat(HAT, HAT_D, 'straw', 0.82);
  const hatDarkMat = clothMat(HAT_D, HAT, 'straw', 0.85);
  const scarfMat = clothMat(SCARF, '#ffd93d', 'stripes', 0.9);
  const scarfMat2 = clothMat('#ff6a00', '#fff3d6', 'stripes', 0.9);
  const hairMat = clothMat(HAIR, '#7a4a21', 'hair', 0.92);
  const packMat = clothMat('#b45309', '#7c3a06', 'canvas');
  const packDarkMat = clothMat('#92400e', '#5d2c04', 'canvas');
  const shoeMat = new T.MeshStandardMaterial({ color: '#e63946', roughness: 0.38, metalness: 0.05 });

  // --- legs (pivot at hip) with socks + chunky shoes ---
  const legs = [];
  for (const side of [-1, 1]) {
    const hip = new T.Group();
    hip.position.set(0.13 * side, 0.52, 0);
    const leg = cylMat(0.085, 0.075, 0.34, skinMat);
    leg.position.y = -0.17;
    hip.add(leg);
    const sock = cyl(0.082, 0.082, 0.09, '#ffffff');
    sock.position.y = -0.36;
    hip.add(sock);
    const shoe = ballMat(0.11, shoeMat, 1, 0.62, 1.55);
    shoe.position.set(0, -0.46, 0.06);
    hip.add(shoe);
    const sole = box(0.17, 0.045, 0.32, '#ffffff', 0.6);
    sole.position.set(0, -0.515, 0.06);
    hip.add(sole);
    body.add(hip);
    legs.push(hip);
  }

  // --- shorts + belt ---
  const shorts = cylMat(0.30, 0.34, 0.26, shortsMat, 24);
  shorts.position.y = 0.60;
  shorts.scale.z = 0.82;
  body.add(shorts);
  const belt = cyl(0.315, 0.315, 0.07, '#5d3a17', 20);
  belt.position.y = 0.74;
  belt.scale.z = 0.82;
  body.add(belt);
  const buckle = box(0.13, 0.09, 0.03, '#ffd93d', 0.35);
  buckle.position.set(0, 0.74, 0.27);
  body.add(buckle);

  // --- torso: teal shirt, belly round, collar, pocket, buttons ---
  const torso = ballMat(0.34, shirtMat, 1, 1.08, 0.84);
  torso.position.y = 1.02;
  body.add(torso);
  const collar = cylMat(0.17, 0.21, 0.10, shirtDarkMat, 22);
  collar.position.y = 1.34;
  body.add(collar);
  const pocket = boxMat(0.15, 0.16, 0.03, shirtDarkMat);
  pocket.position.set(-0.15, 1.08, 0.27);
  pocket.rotation.x = -0.15;
  body.add(pocket);
  for (let i = 0; i < 3; i++) {
    const b = ball(0.028, '#ffd93d', 1, 1, 0.5, 0.4);
    b.position.set(0, 1.22 - i * 0.16, 0.295 - i * 0.012);
    body.add(b);
  }

  // --- arms (pivot at shoulder): sleeve, arm, hand ---
  const arms = [];
  for (const side of [-1, 1]) {
    const shoulder = new T.Group();
    shoulder.position.set(0.34 * side, 1.24, 0);
    const sleeve = ballMat(0.13, shirtDarkMat, 1, 1.15, 1);
    sleeve.position.y = -0.05;
    shoulder.add(sleeve);
    const arm = cylMat(0.07, 0.062, 0.34, skinMat);
    arm.position.y = -0.30;
    shoulder.add(arm);
    const hand = ballMat(0.085, skinMat, 1, 1.1, 1);
    hand.position.y = -0.52;
    shoulder.add(hand);
    shoulder.rotation.z = 0.16 * side;
    body.add(shoulder);
    arms.push(shoulder);
  }

  // --- backpack: rounded pack, flap, straps, rolled map, bottle, bedroll ---
  const pack = new T.Group();
  pack.position.set(0, 1.04, -0.34);
  const packBody = ballMat(0.30, packMat, 0.95, 1.15, 0.62);
  pack.add(packBody);
  const flap = ballMat(0.27, packDarkMat, 0.95, 0.62, 0.6);
  flap.position.set(0, 0.20, -0.03);
  pack.add(flap);
  const packPocket = boxMat(0.26, 0.24, 0.06, packMat);
  packPocket.position.set(0, -0.14, -0.17);
  pack.add(packPocket);
  const bedroll = cyl(0.10, 0.10, 0.52, '#e63946', 14);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.40, 0);
  pack.add(bedroll);
  const map = cyl(0.055, 0.055, 0.55, '#fff3d6', 12);
  map.rotation.z = 0.5;
  map.position.set(0.24, 0.28, -0.05);
  pack.add(map);
  const mapBand = cyl(0.062, 0.062, 0.07, '#0ea5a4', 12);
  mapBand.rotation.z = 0.5;
  mapBand.position.set(0.20, 0.20, -0.05);
  pack.add(mapBand);
  const bottle = cyl(0.07, 0.07, 0.26, '#38bdf8', 14, 0.35);
  bottle.position.set(-0.30, -0.05, 0);
  pack.add(bottle);
  const bottleCap = cyl(0.045, 0.045, 0.07, '#0369a1', 12);
  bottleCap.position.set(-0.30, 0.11, 0);
  pack.add(bottleCap);
  body.add(pack);
  for (const side of [-1, 1]) {
    const strap = boxMat(0.09, 0.42, 0.03, packDarkMat);
    strap.position.set(0.17 * side, 1.14, 0.27);
    strap.rotation.x = 0.12;
    body.add(strap);
  }

  // --- scarf: neck ring + fluttering tail segments ---
  const scarfRing = new T.Mesh(new T.TorusGeometry(0.20, 0.085, 14, 28), scarfMat);
  scarfRing.rotation.x = Math.PI / 2 - 0.25;
  scarfRing.position.y = 1.40;
  scarfRing.castShadow = true;
  body.add(scarfRing);
  const scarfTail = [];
  let parent = body;
  let px = 0.16;
  let py = 1.38;
  let pz = -0.16;
  for (let i = 0; i < 4; i++) {
    const seg = new T.Group();
    seg.position.set(px, py, pz);
    const cloth = boxMat(0.16 - i * 0.012, 0.05, 0.24, i % 2 ? scarfMat2 : scarfMat);
    cloth.position.z = -0.12;
    seg.add(cloth);
    parent.add(seg);
    scarfTail.push(seg);
    parent = seg;
    px = 0; py = 0; pz = -0.24;
  }

  // --- head: big chibi sphere, ears, hair fringe, face ---
  const head = new T.Group();
  head.position.y = 1.78;
  body.add(head);
  const skull = ballMat(0.40, skinMat, 1, 0.96, 0.94);
  head.add(skull);
  for (const side of [-1, 1]) {
    const ear = ballMat(0.09, skinMat, 0.55, 1, 0.8);
    ear.position.set(0.39 * side, -0.02, 0);
    head.add(ear);
    const blush = ball(0.075, '#ff9e9e', 1, 0.62, 0.35, 0.9);
    blush.position.set(0.24 * side, -0.13, 0.32);
    head.add(blush);
  }
  // hair cap under the hat + fringe tufts
  const hair = ballMat(0.405, hairMat, 1, 0.92, 0.96);
  hair.position.set(0, 0.10, -0.05);
  hair.scale.y = 0.78;
  head.add(hair);
  for (let i = -2; i <= 2; i++) {
    const tuft = ballMat(0.09, hairMat, 1, 1.25, 0.7);
    tuft.position.set(i * 0.13, 0.24 - Math.abs(i) * 0.02, 0.33);
    tuft.rotation.x = 0.5;
    head.add(tuft);
  }
  // eyes: white, iris, pupil, highlight (blink by scaling group)
  const eyes = [];
  for (const side of [-1, 1]) {
    const eye = new T.Group();
    eye.position.set(0.15 * side, 0.03, 0.355);
    const white = ball(0.085, '#ffffff', 0.82, 1.15, 0.45, 0.35);
    eye.add(white);
    const iris = ball(0.052, '#3b2314', 0.9, 1.15, 0.4, 0.3);
    iris.position.z = 0.028;
    eye.add(iris);
    const pupil = ball(0.028, '#120a05', 0.9, 1.1, 0.4, 0.3);
    pupil.position.z = 0.045;
    eye.add(pupil);
    const glint = ball(0.018, '#ffffff', 1, 1, 0.4, 0.2);
    glint.position.set(0.02, 0.035, 0.058);
    eye.add(glint);
    head.add(eye);
    eyes.push(eye);
    const brow = box(0.13, 0.03, 0.03, HAIR, 0.9);
    brow.position.set(0.15 * side, 0.185, 0.36);
    brow.rotation.z = -0.12 * side;
    head.add(brow);
  }
  const nose = ball(0.045, '#f2a65a', 1, 0.85, 0.9);
  nose.position.set(0, -0.06, 0.39);
  head.add(nose);
  const smile = new T.Mesh(
    new T.TorusGeometry(0.11, 0.022, 8, 20, Math.PI * 0.85),
    mat('#8a4b2a', 0.7),
  );
  smile.position.set(0, -0.13, 0.36);
  smile.rotation.z = Math.PI + Math.PI * 0.075;
  smile.rotation.x = -0.15;
  head.add(smile);

  // --- safari hat: brim, crown, band, badge ---
  const hat = new T.Group();
  hat.position.y = 0.30;
  hat.rotation.x = -0.06;
  head.add(hat);
  const brim = cylMat(0.56, 0.58, 0.045, hatMat, 36);
  hat.add(brim);
  const brimEdge = new T.Mesh(new T.TorusGeometry(0.565, 0.028, 12, 44), hatDarkMat);
  brimEdge.rotation.x = Math.PI / 2;
  hat.add(brimEdge);
  const crown = cylMat(0.30, 0.36, 0.30, hatMat, 30);
  crown.position.y = 0.16;
  hat.add(crown);
  const crownTop = ballMat(0.30, hatMat, 1, 0.42, 1);
  crownTop.position.y = 0.31;
  hat.add(crownTop);
  const band = cylMat(0.365, 0.375, 0.10, shirtDarkMat, 30);
  band.position.y = 0.06;
  hat.add(band);
  const badge = cyl(0.07, 0.07, 0.03, '#ffd93d', 5, 0.35);
  badge.rotation.x = Math.PI / 2;
  badge.position.set(0, 0.07, 0.38);
  hat.add(badge);

  // inverted-hull outline: thin dark-brown shell so the explorer pops
  // against stone walls and sand from the third-person camera
  const outlineMat = new T.ShaderMaterial({
    side: T.BackSide,
    vertexShader: 'void main(){ vec3 p = position + normal * 0.02;'
      + ' gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
    fragmentShader: 'void main(){ gl_FragColor = vec4(0.16, 0.09, 0.04, 1.0); }',
  });
  const outlineTargets = [];
  root.traverse((obj) => { if (obj.isMesh) outlineTargets.push(obj); });
  for (const mesh of outlineTargets) {
    mesh.geometry.computeBoundingSphere();
    if (mesh.geometry.boundingSphere.radius < 0.055) continue; // eyes/details
    const shell = new T.Mesh(mesh.geometry, outlineMat);
    shell.raycast = () => {};
    mesh.add(shell);
  }
  root.scale.setScalar(0.82); // ~1.35 tiles tall incl. hat

  let blinkAt = 2.4;
  function animate(t, world) {
    const p = world.player;
    const moving = p.moving && world.screen === 'play';
    const speedFrac = Math.min(1, (p.speedNow || 0) / 8.2);
    const swing = moving ? Math.sin(p.walkCycle * 3.4) : 0;
    const amp = 0.25 + speedFrac * 0.65;

    if (world.screen === 'win') {
      const wt = t - world.winAt;
      body.position.y = Math.abs(Math.sin(wt * 6)) * 0.22;
      body.rotation.y = Math.sin(wt * 3) * 0.5;
      arms[0].rotation.x = -2.6 + Math.sin(wt * 9) * 0.35;
      arms[1].rotation.x = -2.6 - Math.sin(wt * 9) * 0.35;
      legs[0].rotation.x = Math.sin(wt * 6) * 0.3;
      legs[1].rotation.x = -Math.sin(wt * 6) * 0.3;
    } else {
      body.rotation.y = 0;
      body.position.y = moving ? Math.abs(Math.cos(p.walkCycle * 3.4)) * 0.07 : Math.sin(t * 2.1) * 0.015;
      const squash = moving ? 1 - Math.abs(Math.sin(p.walkCycle * 3.4)) * 0.05 : 1 + Math.sin(t * 2.1) * 0.012;
      body.scale.set(2 - squash > 1.06 ? 1.03 : 1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
      body.rotation.x = moving ? 0.10 + speedFrac * 0.14 : 0.02;
      arms[0].rotation.x = swing * amp;
      arms[1].rotation.x = -swing * amp;
      legs[0].rotation.x = -swing * amp * 0.95;
      legs[1].rotation.x = swing * amp * 0.95;
    }
    head.rotation.y = moving ? Math.sin(p.walkCycle * 1.7) * 0.06 : Math.sin(t * 0.7) * 0.14;
    head.rotation.z = moving ? Math.sin(p.walkCycle * 3.4) * 0.045 : Math.sin(t * 1.3) * 0.02;
    hat.rotation.z = Math.sin(t * 2.6) * 0.03 + (moving ? Math.sin(p.walkCycle * 3.4) * 0.05 : 0);

    // scarf flutter: stronger with speed
    const flutter = 0.35 + speedFrac * 1.1;
    scarfTail.forEach((seg, i) => {
      seg.rotation.x = -0.25 - speedFrac * 0.55 + Math.sin(t * 7 - i * 1.1) * 0.16 * flutter;
      seg.rotation.y = Math.sin(t * 5.2 - i * 0.9) * 0.22 * flutter;
    });

    // blink
    if (t > blinkAt) blinkAt = t + 2.2 + Math.random() * 2.4;
    const blinkPhase = blinkAt - t;
    const eyeScale = blinkPhase < 0.14 ? Math.max(0.08, blinkPhase / 0.14) : 1;
    eyes.forEach((e) => { e.scale.y = eyeScale; });
  }

  return { root, animate };
}
