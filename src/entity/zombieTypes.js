/* 丧尸类型：外形参数 + 弱点部位 */
(function (root) {
  var THREE = root.THREE;
  function M(color, rough, metal, emiss, ei) {
    return new THREE.MeshStandardMaterial({ color: color, roughness: rough == null ? 0.95 : rough, metalness: metal || 0,
      emissive: emiss == null ? 0x000000 : emiss, emissiveIntensity: ei || 0 });
  }
  // 部位：head 头部；weak 弱点（y 为本地高度，r 半径，mult 伤害倍率，label 跳字）
  var TYPES = {
    0: { key: 'crawler', name: '爬行者', color: 0x5a8f3c, sc: 0.85, crouch: true, swing: 0.04, bob: 0.04, rate: 1.5, dmg: 0.8,
        head: { y: 0.5, r: 0.22 }, weak: { y: 0.78, r: 0.2, mult: 2.2, label: '脊椎', color: 0x8fff5a } },
    1: { key: 'walker', name: '游荡者', color: 0x8f8f3c, sc: 1.0, crouch: false, swing: 0.12, bob: 0.12, rate: 1.0, dmg: 1,
        head: { y: 1.85, r: 0.3 }, weak: { y: 1.85, r: 0.3, mult: 2.0, label: '头部', color: 0xffab00 } },
    2: { key: 'runner', name: '疾行者', color: 0x9c3b3b, sc: 0.95, lean: 0.25, swing: 0.16, bob: 0.18, rate: 0.7, dmg: 1,
        head: { y: 1.7, r: 0.28 }, weak: { y: 1.15, r: 0.36, mult: 2.4, label: '胸腔', color: 0xff3040 } },
    3: { key: 'spitter', name: '腐液投手', color: 0x5a3b6e, sc: 1.05, hunch: true, swing: 0.08, bob: 0.08, rate: 1.3, dmg: 0.9,
        head: { y: 1.75, r: 0.28 }, weak: { y: 1.45, r: 0.34, mult: 2.4, label: '口器', color: 0x66ff66 } },
    4: { key: 'brute', name: '装甲暴徒', color: 0x701010, sc: 1.3, wide: true, swing: 0.18, bob: 0.1, rate: 0.85, dmg: 1.4,
        head: { y: 1.72, r: 0.3 }, weak: { y: 1.0, r: 0.3, mult: 2.6, label: '关节', color: 0xffd24a } }
  };
  function typeOf(tier) { return TYPES[tier >= 4 ? 4 : tier] || TYPES[1]; }

  /* 搭模型：返回 { group, head, body, weak } */
  function build(tier) {
    var T = typeOf(tier), s = T.sc, grp = new THREE.Group();
    var skin = M(T.color, 0.95, 0), dark = M(0x2e2a26, 1, 0);
    var body, head;
    function box(w, h, d, mat, y, z) { var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(0, y, z || 0); m.castShadow = true; return m; }
    if (T.crouch) { // 爬行者：四肢着地
      body = box(0.7 * s, 0.4, 1.1 * s, skin, 0.5 * s); grp.add(body);
      grp.add(box(0.36 * s, 0.36 * s, 0.36 * s, skin, 0.78 * s, 0.58 * s)); // 后臀隆起=弱点
      head = box(0.36 * s, 0.32 * s, 0.4 * s, M(0xffb74d), 0.5 * s, 0.6 * s); grp.add(head);
      var lx = 0.22 * s;
      [[-lx, 0.28, 0.3], [lx, 0.28, 0.3], [-lx, 0.28, -0.32], [lx, 0.28, -0.32]].forEach(function (p) { grp.add(box(0.14 * s, 0.5 * s, 0.14 * s, dark, p[1], p[2])); });
      body.rotation.x = -0.25;
    } else {
      var bw = T.wide ? 1.0 * s : 0.8 * s;
      body = box(bw, 1.5 * s, T.wide ? 0.62 * s : 0.5 * s, skin, 0.95 * s); grp.add(body);
      head = box(0.4 * s, 0.4 * s, 0.4 * s, M(0xffab00), (T.head.y)); grp.add(head);
      var armY = 1.25 * s, ax = bw / 2 + 0.08 * s;
      var la = box(0.14 * s, 0.8 * s, 0.14 * s, skin, armY, 0.12 * s); la.position.x = -ax; la.rotation.x = -1.1; grp.add(la);
      var ra = box(0.14 * s, 0.8 * s, 0.14 * s, skin, armY, 0.12 * s); ra.position.x = ax; ra.rotation.x = -1.1; grp.add(ra);
      var ll = box(0.18 * s, 0.85 * s, 0.18 * s, dark, 0.42 * s); ll.position.x = -0.2 * s; grp.add(ll);
      var rl = box(0.18 * s, 0.85 * s, 0.18 * s, dark, 0.42 * s); rl.position.x = 0.2 * s; grp.add(rl);
      if (T.hunch) { // 投手：驼背 + 喉部酸液囊
        var hump = box(0.6 * s, 0.4 * s, 0.4 * s, skin, 1.45 * s, -0.12 * s); hump.rotation.x = -0.5; grp.add(hump);
        var sac = new THREE.Mesh(new THREE.SphereGeometry(0.2 * s, 8, 6), M(0x3bff3b, 0.4, 0, 0x2ecc40, 0.5));
        sac.position.set(0, 1.45 * s, 0.34 * s); sac.scale.y = 0.8; grp.add(sac);
      }
      if (T.wide) { // 暴徒：肩甲 + 胸甲
        var pad = M(0x4a4a4a, 0.7, 0.3);
        var lp = box(0.36 * s, 0.16 * s, 0.5 * s, pad, 1.4 * s); lp.position.x = -ax; grp.add(lp);
        var rp = box(0.36 * s, 0.16 * s, 0.5 * s, pad, 1.4 * s); rp.position.x = ax; grp.add(rp);
        var plate = box(0.7 * s, 0.7 * s, 0.1 * s, pad, 1.05 * s, bw * 0.5); grp.add(plate);
      }
      if (T.lean) { body.rotation.x = -0.3; head.position.z = 0.1 * s; }
      grp.rotation.order = 'YXZ';
      if (T.lean) grp.rotation.x = 0; // 前倾交给身体，整体仍由 lookAt 控制朝向
    }
    // 弱点发光标记
    var w = T.weak, mark = new THREE.Mesh(new THREE.SphereGeometry(w.r * 0.55, 8, 6),
      new THREE.MeshBasicMaterial({ color: w.color, transparent: true, opacity: 0.35 }));
    mark.position.y = w.y; mark.material._wk = 1; mark.scale.z = 0.4; grp.add(mark);
    body.material = skin;
    return { group: grp, head: head, body: body, weak: mark, type: T };
  }

  /* 命中判定：返回 { part:'head'|'weak'|'body', mult, label } */
  function hitPart(e, localY) {
    var T = e.type || typeOf(e.tier);
    var headDY = localY - (T.head ? T.head.y : 1.85);
    if (Math.abs(headDY) <= (T.head ? T.head.r : 0.3) + 0.08) return { part: 'head', mult: T.head && e.weaponHead ? e.weaponHead : 2.0, label: '爆头' };
    if (T.weak && Math.abs(localY - T.weak.y) <= T.weak.r + 0.06) return { part: 'weak', mult: T.weak.mult, label: T.weak.label + '突破' };
    return { part: 'body', mult: 1, label: '' };
  }

  root.ZombieTypes = { build: build, typeOf: typeOf, hitPart: hitPart, TYPES: TYPES };
})(window);
