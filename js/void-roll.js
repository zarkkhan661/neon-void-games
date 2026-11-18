// ============================================================
    // VOID ROLL — Unique addictive 3D browser game
    // Built with Three.js | Single file | High-res ready
    // ============================================================

    const canvas = document.getElementById('game-canvas');
    const scoreEl = document.getElementById('score');
    const bestEl = document.getElementById('best');
    const comboEl = document.getElementById('combo');
    const overlay = document.getElementById('overlay');
    const startBtn = document.getElementById('start-btn');
    const fpsEl = document.getElementById('fps');

    // ---------- Renderer & Scene ----------
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050510);
    scene.fog = new THREE.FogExp2(0x050510, 0.018);

    // ---------- Camera ----------
    const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 400);
    camera.position.set(0, 8, 14);

    // ---------- Lights ----------
    const ambient = new THREE.AmbientLight(0x224466, 0.35);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0x88ccff, 0.9);
    keyLight.position.set(5, 20, 10);
    scene.add(keyLight);

    const fill = new THREE.PointLight(0xa855f7, 1.2, 80);
    fill.position.set(-10, 6, 0);
    scene.add(fill);

    // Ball glow light (follows ball)
    const ballLight = new THREE.PointLight(0x00e5ff, 2.5, 25);
    scene.add(ballLight);

    // ---------- Stars (simple particle field) ----------
    function createStars() {
      const geo = new THREE.BufferGeometry();
      const count = 900;
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pos[i * 3]     = (Math.random() - 0.5) * 300;
        pos[i * 3 + 1] = Math.random() * 120 - 20;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 400 - 100;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        color: 0xaaccff,
        size: 0.35,
        transparent: true,
        opacity: 0.7,
        sizeAttenuation: true
      });
      const stars = new THREE.Points(geo, mat);
      scene.add(stars);
      return stars;
    }
    const stars = createStars();

    // ---------- Ball ----------
    const ballRadius = 0.55;
    const ballGeo = new THREE.SphereGeometry(ballRadius, 32, 32);
    const ballMat = new THREE.MeshStandardMaterial({
      color: 0x00e5ff,
      emissive: 0x00e5ff,
      emissiveIntensity: 0.85,
      metalness: 0.3,
      roughness: 0.25
    });
    const ball = new THREE.Mesh(ballGeo, ballMat);
    scene.add(ball);

    // Trail
    const trailCount = 18;
    const trail = [];
    const trailGeo = new THREE.SphereGeometry(0.18, 8, 8);
    for (let i = 0; i < trailCount; i++) {
      const m = new THREE.Mesh(
        trailGeo,
        new THREE.MeshBasicMaterial({
          color: 0x00e5ff,
          transparent: true,
          opacity: 0.45 - i * 0.022
        })
      );
      m.visible = false;
      scene.add(m);
      trail.push({ mesh: m, pos: new THREE.Vector3() });
    }

    // ---------- Path / Platforms ----------
    const platforms = [];
    const platformGroup = new THREE.Group();
    scene.add(platformGroup);

    const platformMat = new THREE.MeshStandardMaterial({
      color: 0x0a1225,
      emissive: 0x061020,
      emissiveIntensity: 0.25,
      metalness: 0.7,
      roughness: 0.4
    });

    const edgeMat = new THREE.MeshStandardMaterial({
      color: 0x00e5ff,
      emissive: 0x00e5ff,
      emissiveIntensity: 2.2,
      metalness: 0.1,
      roughness: 0.25
    });

    // Collectible orbs
    const orbs = [];
    const orbGeo = new THREE.IcosahedronGeometry(0.32, 0);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xf0abfc,
      emissive: 0xf0abfc,
      emissiveIntensity: 1.1,
      metalness: 0.4,
      roughness: 0.2
    });

    // Game state
    let gameState = 'menu'; // menu | playing | dead
    let score = 0;
    let best = parseInt(localStorage.getItem('voidroll_best') || '0', 10);
    bestEl.textContent = best;
    let speed = 18;
    let targetSpeed = 18;
    let lateral = 0;          // -1 .. 1 target
    let lateralVel = 0;
    let ballY = 0;
    let ballVY = 0;
    let onGround = true;
    let distance = 0;
    let lastPlatformZ = 0;
    let combo = 0;
    let comboTimer = 0;
    let frameCount = 0;
    let lastFpsTime = performance.now();
    let fps = 60;
    let coyoteTime = 0;       // allows jump shortly after leaving platform
    let jumpBuffer = 0;       // allows jump if pressed slightly before landing
    let jumpsLeft = 1;        // 1 = single jump, can extend later

    // Input
    const keys = { left: false, right: false, jump: false };
    let pointerX = 0;
    let pointerActive = false;
    let jumpRequested = false;

    // ---------- Helpers ----------
    function rand(min, max) { return Math.random() * (max - min) + min; }

    function createPlatform(z, width, height, xOffset) {
      const geo = new THREE.BoxGeometry(width, height, 3.2);
      const mesh = new THREE.Mesh(geo, platformMat.clone());
      mesh.position.set(xOffset, -height / 2, z);
      // Neon edges
      const edgeGeo = new THREE.BoxGeometry(width + 0.12, 0.12, 3.32);
      const edge = new THREE.Mesh(edgeGeo, edgeMat.clone());
      edge.position.y = height / 2 + 0.04;
      mesh.add(edge);

      // Subtle side glow
      const sideGeo = new THREE.BoxGeometry(0.06, height * 0.7, 3.1);
      const leftSide = new THREE.Mesh(sideGeo, edgeMat.clone());
      leftSide.position.set(-width / 2 - 0.01, 0, 0);
      leftSide.material.emissiveIntensity = 0.6;
      mesh.add(leftSide);
      const rightSide = leftSide.clone();
      rightSide.position.x = width / 2 + 0.01;
      mesh.add(rightSide);

      platformGroup.add(mesh);
      platforms.push({
        mesh,
        z,
        width,
        offset: xOffset,
        height,
        active: true
      });
      return mesh;
    }

    function spawnOrb(z, x) {
      const orb = new THREE.Mesh(orbGeo, orbMat.clone());
      orb.position.set(x, 1.1, z);
      scene.add(orb);
      orbs.push({ mesh: orb, collected: false });
    }

    function generateInitialPath() {
      // Clear old
      while (platforms.length) {
        const p = platforms.pop();
        platformGroup.remove(p.mesh);
        p.mesh.geometry.dispose();
      }
      orbs.forEach(o => {
        scene.remove(o.mesh);
        o.mesh.geometry.dispose();
      });
      orbs.length = 0;

      lastPlatformZ = 6;
      let currentOffset = 0;
      for (let i = 0; i < 28; i++) {
        const w = rand(4.5, 7.5);
        const gapChance = i < 6 ? 0 : 0.18;
        if (Math.random() < gapChance) {
          lastPlatformZ -= 5.5;
          currentOffset += rand(-1.8, 1.8);
          continue;
        }
        currentOffset += rand(-1.2, 1.2);
        currentOffset = THREE.MathUtils.clamp(currentOffset, -6, 6);
        createPlatform(lastPlatformZ, w, 0.55, currentOffset);
        if (Math.random() < 0.22 && i > 4) {
          spawnOrb(lastPlatformZ, currentOffset + rand(-w * 0.3, w * 0.3));
        }
        lastPlatformZ -= 3.4;
      }
    }

    function addMorePlatforms() {
      const difficulty = Math.min(distance / 400, 1);
      while (lastPlatformZ > ball.position.z - 90) {
        const w = rand(3.8 - difficulty * 1.4, 6.8 - difficulty * 1.2);
        const gapChance = 0.12 + difficulty * 0.22;
        if (Math.random() < gapChance) {
          lastPlatformZ -= rand(4.5, 7.5);
          continue;
        }
        // Slight curve bias
        let offset = 0;
        if (platforms.length) {
          offset = platforms[platforms.length - 1].offset + rand(-2.1, 2.1);
        }
        offset = THREE.MathUtils.clamp(offset, -8, 8);
        createPlatform(lastPlatformZ, Math.max(2.8, w), 0.55, offset);
        if (Math.random() < 0.28) {
          spawnOrb(lastPlatformZ, offset + rand(-w * 0.25, w * 0.25));
        }
        lastPlatformZ -= 3.35;
      }
    }

    function removeOldPlatforms() {
      const limit = ball.position.z + 25;
      for (let i = platforms.length - 1; i >= 0; i--) {
        if (platforms[i].z > limit) {
          platformGroup.remove(platforms[i].mesh);
          platforms[i].mesh.geometry.dispose();
          platforms.splice(i, 1);
        }
      }
      for (let i = orbs.length - 1; i >= 0; i--) {
        if (orbs[i].mesh.position.z > limit || orbs[i].collected) {
          scene.remove(orbs[i].mesh);
          orbs.splice(i, 1);
        }
      }
    }

    // ---------- Physics & Collision ----------
    function checkPlatformCollision() {
      const bx = ball.position.x;
      const bz = ball.position.z;
      const by = ball.position.y;

      onGround = false;
      let bestY = -999;

      for (const p of platforms) {
        const halfW = p.width / 2;
        const halfD = 1.6;
        if (
          bz < p.z + halfD + 0.15 &&
          bz > p.z - halfD - 0.15 &&
          bx > p.offset - halfW - 0.12 &&
          bx < p.offset + halfW + 0.12
        ) {
          const top = 0; // platform top is at y=0
          if (by <= top + ballRadius + 0.25 && by >= top - 0.6 && ballVY <= 0.5) {
            onGround = true;
            bestY = top + ballRadius;
            ballVY = 0;
          }
        }
      }

      if (onGround) {
        ball.position.y = bestY;
        // Combo on landing after air
        if (comboTimer > 0.3) {
          combo++;
          showCombo();
        }
        comboTimer = 0;
      } else {
        comboTimer += 1 / 60;
      }

      // Fall death
      if (ball.position.y < -8) {
        die();
      }
    }

    function showCombo() {
      if (combo < 2) return;
      comboEl.textContent = `COMBO x${combo}`;
      comboEl.classList.add('show');
      clearTimeout(window._comboTO);
      window._comboTO = setTimeout(() => comboEl.classList.remove('show'), 900);
    }

    function collectOrbs() {
      for (const o of orbs) {
        if (o.collected) continue;
        const d = ball.position.distanceTo(o.mesh.position);
        if (d < 1.1) {
          o.collected = true;
          o.mesh.visible = false;
          score += 25 + combo * 5;
          // small speed boost
          targetSpeed += 0.6;
          // pulse light
          ballLight.intensity = 5;
          setTimeout(() => { ballLight.intensity = 2.5; }, 120);
        }
      }
    }

    // ---------- Game Flow ----------
    function resetGame() {
      score = 0;
      distance = 0;
      speed = 16;
      targetSpeed = 16;
      lateral = 0;
      lateralVel = 0;
      ball.position.set(0, ballRadius, 0);
      ballY = ballRadius;
      ballVY = 0;
      combo = 0;
      coyoteTime = 0;
      jumpBuffer = 0;
      jumpsLeft = 1;
      jumpRequested = false;
      camera.position.set(0, 7, 12);
      camera.lookAt(0, 1, -10);
      generateInitialPath();
      scoreEl.textContent = '0';
      gameState = 'playing';
      overlay.classList.add('hidden');
    }

    function die() {
      if (gameState !== 'playing') return;
      gameState = 'dead';
      if (score > best) {
        best = score;
        localStorage.setItem('voidroll_best', best);
        bestEl.textContent = best;
      }
      // Show overlay with score
      overlay.querySelector('.title').textContent = 'VOID ROLL';
      overlay.querySelector('.subtitle').textContent = 'Path Lost';
      const goScore = document.getElementById('game-over-score') || (() => {
        const d = document.createElement('div');
        d.id = 'game-over-score';
        overlay.insertBefore(d, startBtn);
        return d;
      })();
      goScore.textContent = `Score ${score}`;
      startBtn.textContent = 'AGAIN';
      overlay.classList.remove('hidden');
    }

    // ---------- Input ----------
    window.addEventListener('keydown', e => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
      if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') {
        keys.jump = true;
        jumpRequested = true;
        if (gameState !== 'playing') resetGame();
      }
      if (e.code === 'Enter' && gameState !== 'playing') {
        resetGame();
      }
    });
    window.addEventListener('keyup', e => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
      if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') keys.jump = false;
    });

    canvas.addEventListener('pointerdown', e => {
      pointerActive = true;
      pointerX = e.clientX;
      // Double-tap or right-side tap could jump, but for simplicity: if already playing and near center, treat as jump request on short press
      if (gameState !== 'playing') {
        resetGame();
      } else {
        // Tap anywhere while playing also requests a jump (mobile friendly)
        jumpRequested = true;
      }
    });
    window.addEventListener('pointermove', e => {
      if (!pointerActive) return;
      const dx = e.clientX - pointerX;
      pointerX = e.clientX;
      lateral += dx * 0.0045;
      lateral = THREE.MathUtils.clamp(lateral, -1, 1);
    });
    window.addEventListener('pointerup', () => { pointerActive = false; });
    window.addEventListener('pointercancel', () => { pointerActive = false; });

    // Keyboard also sets lateral target + jump
    function updateInput() {
      if (keys.left) lateral = Math.max(lateral - 0.08, -1);
      if (keys.right) lateral = Math.min(lateral + 0.08, 1);
      // gentle decay when no input
      if (!keys.left && !keys.right && !pointerActive) {
        lateral *= 0.92;
      }

      // Jump handling with coyote time + buffer
      if (onGround) {
        coyoteTime = 0.12; // seconds of grace
        jumpsLeft = 1;
      } else {
        coyoteTime -= 1/60;
      }

      if (jumpRequested) {
        jumpBuffer = 0.12;
        jumpRequested = false;
      } else {
        jumpBuffer -= 1/60;
      }

      if (jumpBuffer > 0 && (onGround || coyoteTime > 0) && jumpsLeft > 0) {
        ballVY = 13.5;          // nice jump height
        onGround = false;
        coyoteTime = 0;
        jumpBuffer = 0;
        jumpsLeft = 0;
        // small visual feedback
        ballLight.intensity = 4.5;
        setTimeout(() => { if (ballLight) ballLight.intensity = 2.5; }, 80);
      }
    }

    // ---------- Resize ----------
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    });

    startBtn.addEventListener('click', () => resetGame());

    // ---------- Main Loop ----------
    const clock = new THREE.Clock();

    function animate() {
      requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      frameCount++;

      // FPS counter
      const now = performance.now();
      if (now - lastFpsTime > 500) {
        fps = Math.round(frameCount / ((now - lastFpsTime) / 1000));
        fpsEl.textContent = fps + ' FPS';
        frameCount = 0;
        lastFpsTime = now;
      }

      if (gameState === 'playing') {
        updateInput();

        // Lateral movement (smooth)
        const targetX = lateral * 7.5;
        ball.position.x += (targetX - ball.position.x) * Math.min(1, 12 * dt);

        // Forward auto move
        speed += (targetSpeed - speed) * 0.4 * dt;
        targetSpeed += 1.8 * dt; // slowly accelerate forever
        ball.position.z -= speed * dt;
        distance += speed * dt;
        score = Math.floor(distance) + (combo > 1 ? combo * 8 : 0);
        scoreEl.textContent = score;

        // Gravity
        if (!onGround) {
          ballVY -= 28 * dt;
        }
        ball.position.y += ballVY * dt;

        checkPlatformCollision();
        collectOrbs();
        addMorePlatforms();
        removeOldPlatforms();

        // Camera follow – smooth, slightly above and behind
        const camTarget = new THREE.Vector3(
          ball.position.x * 0.55,
          ball.position.y + 5.5,
          ball.position.z + 11
        );
        camera.position.lerp(camTarget, 1 - Math.pow(0.001, dt));
        camera.lookAt(
          ball.position.x * 0.3,
          ball.position.y + 1.2,
          ball.position.z - 8
        );

        // Ball light & rotation
        ballLight.position.copy(ball.position);
        ballLight.position.y += 1;
        ball.rotation.x -= speed * 0.12 * dt;
        ball.rotation.z = -lateral * 0.35;

        // Trail
        for (let i = trail.length - 1; i > 0; i--) {
          trail[i].pos.copy(trail[i - 1].pos);
          trail[i].mesh.position.copy(trail[i].pos);
          trail[i].mesh.visible = true;
        }
        trail[0].pos.copy(ball.position);
        trail[0].mesh.position.copy(ball.position);

        // Subtle platform color pulse with speed
        const pulse = 0.35 + Math.sin(now * 0.004) * 0.08 + (speed / 80);
        platforms.forEach(p => {
          if (p.mesh.material) {
            p.mesh.material.emissiveIntensity = pulse * 0.5;
          }
        });

        // Stars slow drift
        stars.rotation.y += 0.0008 * dt * 60;
      } else {
        // Menu idle – gentle camera sway
        const t = now * 0.0004;
        camera.position.x = Math.sin(t) * 2;
        camera.position.y = 6 + Math.sin(t * 0.7) * 0.5;
        camera.lookAt(0, 0, -15);
      }

      renderer.render(scene, camera);
    }

    // Boot
    generateInitialPath();
    // Place ball on first platform
    ball.position.set(0, ballRadius, 2);
    animate();
