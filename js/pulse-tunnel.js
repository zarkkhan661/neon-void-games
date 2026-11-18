const canvas = document.getElementById('game-canvas');
    const scoreEl = document.getElementById('score');
    const bestEl = document.getElementById('best');
    const overlay = document.getElementById('overlay');
    const startBtn = document.getElementById('start-btn');

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x03030a);
    scene.fog = new THREE.FogExp2(0x03030a, 0.022);

    const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 250);
    camera.position.set(0, 0, 8);

    scene.add(new THREE.AmbientLight(0x112233, 0.35));
    const ballLight = new THREE.PointLight(0x00e5ff, 3.5, 30);
    scene.add(ballLight);
    const fill = new THREE.PointLight(0xc026d3, 1.4, 60);
    fill.position.set(0, 5, -20);
    scene.add(fill);

    // Ship / ball
    const ship = new THREE.Mesh(
      new THREE.ConeGeometry(0.35, 1.1, 6),
      new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x00e5ff, emissiveIntensity: 1.1, metalness: 0.4, roughness: 0.2 })
    );
    ship.rotation.x = Math.PI / 2;
    scene.add(ship);

    // Trail
    const trail = [];
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.5 - i * 0.028 }));
      m.visible = false;
      scene.add(m);
      trail.push({ mesh: m, pos: new THREE.Vector3() });
    }

    // Tunnel segments + obstacles + rings
    const segments = [];
    const obstacles = [];
    const rings = [];
    const tunnelGroup = new THREE.Group();
    scene.add(tunnelGroup);

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x0a1525, emissive: 0x06101c, emissiveIntensity: 0.4,
      metalness: 0.7, roughness: 0.35, side: THREE.BackSide
    });
    const neonMat = new THREE.MeshStandardMaterial({
      color: 0x00e5ff, emissive: 0x00e5ff, emissiveIntensity: 1.8, metalness: 0.2, roughness: 0.3
    });
    const dangerMat = new THREE.MeshStandardMaterial({
      color: 0xff2d55, emissive: 0xff2d55, emissiveIntensity: 1.6, metalness: 0.3, roughness: 0.25
    });
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xf0abfc, emissive: 0xf0abfc, emissiveIntensity: 1.4, metalness: 0.3, roughness: 0.2
    });

    let gameState = 'menu';
    let score = 0;
    let best = parseInt(localStorage.getItem('pulsetunnel_best') || '0', 10);
    bestEl.textContent = best;
    let speed = 22;
    let targetSpeed = 22;
    let shipX = 0, shipY = 0;
    let targetX = 0, targetY = 0;
    let distance = 0;
    let lastSegZ = 0;
    const tunnelRadius = 5.5;

    function rand(a, b) { return Math.random() * (b - a) + a; }

    function createSegment(z) {
      // Tube section (open cylinder)
      const geo = new THREE.CylinderGeometry(tunnelRadius, tunnelRadius, 8, 24, 1, true);
      const mesh = new THREE.Mesh(geo, wallMat.clone());
      mesh.rotation.x = Math.PI / 2;
      mesh.position.z = z;
      tunnelGroup.add(mesh);
      segments.push({ mesh, z });

      // Neon rings every segment for visual
      const ringGeo = new THREE.TorusGeometry(tunnelRadius - 0.05, 0.07, 8, 48);
      const neon = new THREE.Mesh(ringGeo, neonMat.clone());
      neon.position.z = z;
      tunnelGroup.add(neon);
      segments.push({ mesh: neon, z });

      // Occasional obstacle (wall barrier with gap)
      if (Math.random() < 0.38) {
        const barrier = new THREE.Mesh(
          new THREE.BoxGeometry(tunnelRadius * 1.6, tunnelRadius * 1.6, 0.4),
          dangerMat.clone()
        );
        // Cut a random gap by offsetting
        const angle = rand(0, Math.PI * 2);
        barrier.position.set(Math.cos(angle) * 1.8, Math.sin(angle) * 1.8, z - 2);
        barrier.rotation.z = angle;
        tunnelGroup.add(barrier);
        obstacles.push({ mesh: barrier, z: z - 2, angle });
      }

      // Collectible ring
      if (Math.random() < 0.45) {
        const r = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.12, 8, 24), ringMat.clone());
        r.position.set(rand(-2.2, 2.2), rand(-2.2, 2.2), z - 3.5);
        r.rotation.y = Math.PI / 2;
        tunnelGroup.add(r);
        rings.push({ mesh: r, collected: false, z: z - 3.5 });
      }
    }

    function generateInitial() {
      // Clear
      while (tunnelGroup.children.length) {
        const c = tunnelGroup.children[0];
        tunnelGroup.remove(c);
        if (c.geometry) c.geometry.dispose();
      }
      segments.length = 0;
      obstacles.length = 0;
      rings.length = 0;

      lastSegZ = 10;
      for (let i = 0; i < 16; i++) {
        createSegment(lastSegZ);
        lastSegZ -= 8;
      }
    }

    function addMore() {
      while (lastSegZ > ship.position.z - 80) {
        createSegment(lastSegZ);
        lastSegZ -= 8;
      }
    }

    function removeOld() {
      const limit = ship.position.z + 20;
      for (let i = segments.length - 1; i >= 0; i--) {
        if (segments[i].z > limit) {
          tunnelGroup.remove(segments[i].mesh);
          segments[i].mesh.geometry.dispose();
          segments.splice(i, 1);
        }
      }
      for (let i = obstacles.length - 1; i >= 0; i--) {
        if (obstacles[i].z > limit) {
          tunnelGroup.remove(obstacles[i].mesh);
          obstacles[i].mesh.geometry.dispose();
          obstacles.splice(i, 1);
        }
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        if (rings[i].z > limit || rings[i].collected) {
          tunnelGroup.remove(rings[i].mesh);
          rings.splice(i, 1);
        }
      }
    }

    function checkCollisions() {
      // Tunnel wall (simple radius check)
      const distFromCenter = Math.sqrt(shipX * shipX + shipY * shipY);
      if (distFromCenter > tunnelRadius - 0.55) {
        die();
        return;
      }

      // Obstacles
      for (const o of obstacles) {
        const dz = Math.abs(ship.position.z - o.z);
        if (dz < 0.7) {
          const dx = shipX - o.mesh.position.x;
          const dy = shipY - o.mesh.position.y;
          if (Math.sqrt(dx*dx + dy*dy) < 2.6) {
            die();
            return;
          }
        }
      }

      // Rings
      for (const r of rings) {
        if (r.collected) continue;
        const d = ship.position.distanceTo(r.mesh.position);
        if (d < 1.3) {
          r.collected = true;
          r.mesh.visible = false;
          score += 50;
          targetSpeed += 1.0;
          ballLight.intensity = 6;
          setTimeout(() => ballLight.intensity = 3.5, 100);
        }
      }
    }

    function resetGame() {
      score = 0; distance = 0; speed = 20; targetSpeed = 20;
      shipX = 0; shipY = 0; targetX = 0; targetY = 0;
      ship.position.set(0, 0, 0);
      camera.position.set(0, 0, 7);
      generateInitial();
      scoreEl.textContent = '0';
      gameState = 'playing';
      overlay.classList.add('hidden');
    }

    function die() {
      if (gameState !== 'playing') return;
      gameState = 'dead';
      if (score > best) {
        best = score;
        localStorage.setItem('pulsetunnel_best', best);
        bestEl.textContent = best;
      }
      overlay.querySelector('.title').textContent = 'PULSE TUNNEL';
      overlay.querySelector('.subtitle').textContent = 'Signal Lost';
      let go = document.getElementById('game-over-score');
      if (!go) {
        go = document.createElement('div');
        go.id = 'game-over-score';
        overlay.insertBefore(go, startBtn);
      }
      go.textContent = `Score ${score}`;
      startBtn.textContent = 'AGAIN';
      overlay.classList.remove('hidden');
    }

    // Input – mouse / touch relative to center
    function updatePointer(clientX, clientY) {
      const nx = (clientX / window.innerWidth) * 2 - 1;
      const ny = -((clientY / window.innerHeight) * 2 - 1);
      targetX = nx * 3.8;
      targetY = ny * 3.2;
    }

    window.addEventListener('pointermove', e => updatePointer(e.clientX, e.clientY));
    window.addEventListener('touchmove', e => {
      if (e.touches[0]) updatePointer(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });

    canvas.addEventListener('pointerdown', () => {
      if (gameState !== 'playing') resetGame();
    });
    window.addEventListener('keydown', e => {
      if ((e.code === 'Space' || e.code === 'Enter') && gameState !== 'playing') resetGame();
    });
    startBtn.addEventListener('click', resetGame);

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    });

    const clock = new THREE.Clock();
    function animate() {
      requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const now = performance.now();

      if (gameState === 'playing') {
        // Smooth steer
        shipX += (targetX - shipX) * Math.min(1, 8 * dt);
        shipY += (targetY - shipY) * Math.min(1, 8 * dt);
        ship.position.x = shipX;
        ship.position.y = shipY;

        speed += (targetSpeed - speed) * 0.5 * dt;
        targetSpeed += 2.2 * dt;
        ship.position.z -= speed * dt;
        distance += speed * dt;
        // score already contains ring bonuses; base is distance
        const displayScore = Math.floor(distance) + Math.max(0, score - Math.floor(distance));
        scoreEl.textContent = displayScore;
        score = displayScore;

        checkCollisions();
        addMore();
        removeOld();

        // Camera slightly behind and follows
        camera.position.x += (shipX * 0.6 - camera.position.x) * 6 * dt;
        camera.position.y += (shipY * 0.5 - camera.position.y) * 6 * dt;
        camera.position.z = ship.position.z + 7;
        camera.lookAt(ship.position.x * 0.3, ship.position.y * 0.3, ship.position.z - 12);

        ballLight.position.copy(ship.position);
        ship.rotation.z = -shipX * 0.15;
        ship.rotation.x = Math.PI / 2 + shipY * 0.08;

        // Trail
        for (let i = trail.length - 1; i > 0; i--) {
          trail[i].pos.copy(trail[i-1].pos);
          trail[i].mesh.position.copy(trail[i].pos);
          trail[i].mesh.visible = true;
        }
        trail[0].pos.copy(ship.position);
        trail[0].mesh.position.copy(ship.position);

        // Pulse neon
        const pulse = 1.5 + Math.sin(now * 0.006) * 0.4;
        segments.forEach(s => {
          if (s.mesh.material && s.mesh.material.emissiveIntensity !== undefined) {
            s.mesh.material.emissiveIntensity = pulse;
          }
        });
      } else {
        const t = now * 0.0004;
        camera.position.x = Math.sin(t) * 1.2;
        camera.position.y = Math.cos(t * 0.7) * 0.8;
        camera.lookAt(0, 0, -10);
      }
      renderer.render(scene, camera);
    }

    generateInitial();
    animate();