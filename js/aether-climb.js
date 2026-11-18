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
    renderer.toneMappingExposure = 1.1;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050510);
    scene.fog = new THREE.FogExp2(0x050510, 0.012);

    const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 300);
    camera.position.set(0, 4, 12);

    scene.add(new THREE.AmbientLight(0x1a3a5a, 0.4));
    const key = new THREE.DirectionalLight(0x88eeff, 0.85);
    key.position.set(4, 15, 8);
    scene.add(key);
    const ballLight = new THREE.PointLight(0x22d3ee, 2.8, 22);
    scene.add(ballLight);

    // Stars
    (function() {
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(700 * 3);
      for (let i = 0; i < 700; i++) {
        pos[i*3] = (Math.random()-0.5)*200;
        pos[i*3+1] = Math.random()*250 - 30;
        pos[i*3+2] = (Math.random()-0.5)*200;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xaaccff, size: 0.3, transparent: true, opacity: 0.65 })));
    })();

    const ballRadius = 0.48;
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(ballRadius, 28, 28),
      new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 0.9, metalness: 0.25, roughness: 0.2 })
    );
    scene.add(ball);

    // Trail
    const trail = [];
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 6), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.4 - i*0.025 }));
      m.visible = false;
      scene.add(m);
      trail.push({ mesh: m, pos: new THREE.Vector3() });
    }

    const platforms = [];
    const platformGroup = new THREE.Group();
    scene.add(platformGroup);

    const platformMat = new THREE.MeshStandardMaterial({ color: 0x0c1828, emissive: 0x081420, emissiveIntensity: 0.3, metalness: 0.65, roughness: 0.4 });
    const edgeMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 2.0, metalness: 0.1, roughness: 0.25 });

    let gameState = 'menu';
    let score = 0;
    let best = parseInt(localStorage.getItem('aetherclimb_best') || '0', 10);
    bestEl.textContent = best;
    let ballVY = 0;
    let onGround = true;
    let lateral = 0;
    let highestY = 0;
    let lastPlatformY = 0;
    let coyote = 0;
    let jumpBuf = 0;
    let jumpReq = false;
    const keys = { left: false, right: false };

    function rand(a, b) { return Math.random() * (b - a) + a; }

    function createPlatform(y, width, xOff, moving = false) {
      const geo = new THREE.BoxGeometry(width, 0.45, 2.8);
      const mesh = new THREE.Mesh(geo, platformMat.clone());
      mesh.position.set(xOff, y, 0);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.1, 2.9), edgeMat.clone());
      edge.position.y = 0.28;
      mesh.add(edge);
      platformGroup.add(mesh);
      platforms.push({
        mesh, y, width, offset: xOff, moving,
        moveDir: Math.random() > 0.5 ? 1 : -1,
        moveSpeed: rand(1.2, 2.8),
        baseX: xOff
      });
    }

    function generateInitial() {
      while (platforms.length) {
        const p = platforms.pop();
        platformGroup.remove(p.mesh);
        p.mesh.geometry.dispose();
      }
      lastPlatformY = 0;
      createPlatform(0, 7, 0, false);
      for (let i = 1; i < 18; i++) {
        lastPlatformY += rand(2.6, 3.6);
        const w = rand(3.2, 5.8);
        const x = rand(-5.5, 5.5);
        createPlatform(lastPlatformY, w, x, Math.random() < 0.35);
      }
    }

    function addMore() {
      while (lastPlatformY < ball.position.y + 40) {
        lastPlatformY += rand(2.4, 3.8);
        const diff = Math.min(highestY / 80, 1);
        const w = rand(2.6 - diff * 0.8, 5.2 - diff * 1.2);
        const x = rand(-6.5, 6.5);
        createPlatform(lastPlatformY, Math.max(2.2, w), x, Math.random() < 0.4 + diff * 0.25);
      }
    }

    function removeOld() {
      const limit = ball.position.y - 18;
      for (let i = platforms.length - 1; i >= 0; i--) {
        if (platforms[i].y < limit) {
          platformGroup.remove(platforms[i].mesh);
          platforms[i].mesh.geometry.dispose();
          platforms.splice(i, 1);
        }
      }
    }

    function checkCollisions() {
      const bx = ball.position.x, by = ball.position.y;
      onGround = false;
      for (const p of platforms) {
        const hw = p.width / 2;
        if (by <= p.y + ballRadius + 0.2 && by >= p.y - 0.5 &&
            bx > p.offset - hw - 0.1 && bx < p.offset + hw + 0.1 && ballVY <= 0.8) {
          onGround = true;
          ball.position.y = p.y + ballRadius;
          ballVY = 0;
          break;
        }
      }
      if (onGround) coyote = 0.1;
      else coyote -= 1/60;

      if (ball.position.y < highestY - 25 || ball.position.y < -5) die();
    }

    function resetGame() {
      score = 0; highestY = 0; ballVY = 0; lateral = 0;
      ball.position.set(0, ballRadius, 0);
      coyote = 0; jumpBuf = 0; jumpReq = false;
      camera.position.set(0, 5, 11);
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
        localStorage.setItem('aetherclimb_best', best);
        bestEl.textContent = best;
      }
      overlay.querySelector('.title').textContent = 'AETHER CLIMB';
      overlay.querySelector('.subtitle').textContent = 'Fell to the Void';
      let go = document.getElementById('game-over-score');
      if (!go) {
        go = document.createElement('div');
        go.id = 'game-over-score';
        overlay.insertBefore(go, startBtn);
      }
      go.textContent = `Height ${score}`;
      startBtn.textContent = 'AGAIN';
      overlay.classList.remove('hidden');
    }

    window.addEventListener('keydown', e => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
      if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') {
        jumpReq = true;
        if (gameState !== 'playing') resetGame();
      }
      if (e.code === 'Enter' && gameState !== 'playing') resetGame();
    });
    window.addEventListener('keyup', e => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
    });

    let ptrActive = false, ptrX = 0;
    canvas.addEventListener('pointerdown', e => {
      ptrActive = true; ptrX = e.clientX;
      if (gameState !== 'playing') resetGame();
      else jumpReq = true;
    });
    window.addEventListener('pointermove', e => {
      if (!ptrActive) return;
      lateral += (e.clientX - ptrX) * 0.005;
      lateral = THREE.MathUtils.clamp(lateral, -1, 1);
      ptrX = e.clientX;
    });
    window.addEventListener('pointerup', () => { ptrActive = false; });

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
        if (keys.left) lateral = Math.max(lateral - 0.09, -1);
        if (keys.right) lateral = Math.min(lateral + 0.09, 1);
        if (!keys.left && !keys.right && !ptrActive) lateral *= 0.9;

        if (jumpReq) { jumpBuf = 0.12; jumpReq = false; }
        else jumpBuf -= dt;

        if (jumpBuf > 0 && (onGround || coyote > 0)) {
          ballVY = 14;
          onGround = false; coyote = 0; jumpBuf = 0;
          ballLight.intensity = 5;
          setTimeout(() => ballLight.intensity = 2.8, 70);
        }

        const targetX = lateral * 7;
        ball.position.x += (targetX - ball.position.x) * Math.min(1, 11 * dt);

        if (!onGround) ballVY -= 32 * dt;
        ball.position.y += ballVY * dt;

        // Move platforms
        platforms.forEach(p => {
          if (p.moving) {
            p.offset += p.moveDir * p.moveSpeed * dt;
            if (Math.abs(p.offset - p.baseX) > 4.5) p.moveDir *= -1;
            p.mesh.position.x = p.offset;
          }
        });

        checkCollisions();
        addMore();
        removeOld();

        if (ball.position.y > highestY) {
          highestY = ball.position.y;
          score = Math.floor(highestY * 2.5);
          scoreEl.textContent = score;
        }

        // Camera follows up
        const camT = new THREE.Vector3(ball.position.x * 0.4, ball.position.y + 3.5, 10);
        camera.position.lerp(camT, 1 - Math.pow(0.002, dt));
        camera.lookAt(ball.position.x * 0.2, ball.position.y + 1, 0);

        ballLight.position.copy(ball.position);
        ballLight.position.y += 0.8;
        ball.rotation.x -= 0.15 * dt * 60;
        ball.rotation.z = -lateral * 0.3;

        for (let i = trail.length - 1; i > 0; i--) {
          trail[i].pos.copy(trail[i-1].pos);
          trail[i].mesh.position.copy(trail[i].pos);
          trail[i].mesh.visible = true;
        }
        trail[0].pos.copy(ball.position);
        trail[0].mesh.position.copy(ball.position);
      } else {
        const t = now * 0.00035;
        camera.position.x = Math.sin(t) * 1.5;
        camera.position.y = 4 + Math.sin(t * 0.6) * 0.4;
        camera.lookAt(0, 2, 0);
      }
      renderer.render(scene, camera);
    }

    generateInitial();
    ball.position.set(0, ballRadius, 0);
    animate();