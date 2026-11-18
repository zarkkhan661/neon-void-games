// ========== CONFIG ==========
    const COLORS = {
      orange: 0xFF6B35,
      yellow: 0xFFD166,
      green:  0x06D6A0,
      cream:  0xFFF8E7,
      rock:   0x8B7355,
      darkRock: 0x5C4A3A,
      sand:   0xD4A574
    };
    const FRUIT_TYPES = [
      { color: COLORS.orange, name: 'orange' },
      { color: COLORS.yellow, name: 'yellow' },
      { color: COLORS.green,  name: 'green' }
    ];

    // ========== SETUP ==========
    const container = document.getElementById('game-container');
    const scoreEl = document.getElementById('score-box');
    const restartBtn = document.getElementById('restart');
    const overlay = document.getElementById('overlay');
    const startBtn = document.getElementById('start-btn');
    const hint = document.getElementById('hint');

    let width = window.innerWidth;
    let height = window.innerHeight;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xE8A87C, 0.012);

    const camera = new THREE.PerspectiveCamera(55, width / height, 0.1, 200);
    camera.position.set(0, 12, 18);
    camera.lookAt(0, 2, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0xE8A87C);
    container.appendChild(renderer.domElement);

    // Lights
    const ambient = new THREE.AmbientLight(0xFFE8C8, 0.55);
    scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xFFD166, 1.1);
    sun.position.set(15, 25, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 60;
    sun.shadow.camera.left = -20;
    sun.shadow.camera.right = 20;
    sun.shadow.camera.top = 20;
    sun.shadow.camera.bottom = -10;
    sun.shadow.bias = -0.001;
    scene.add(sun);

    const fill = new THREE.DirectionalLight(0xFF6B35, 0.25);
    fill.position.set(-10, 8, -5);
    scene.add(fill);

    // ========== SKY GRADIENT (simple large sphere) ==========
    const skyGeo = new THREE.SphereGeometry(80, 16, 12);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0xFF8C42) },
        bottomColor: { value: new THREE.Color(0xFFE8C8) },
        offset: { value: 4 },
        exponent: { value: 0.7 }
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform float offset;
        uniform float exponent;
        varying vec3 vWorldPosition;
        void main() {
          float h = normalize(vWorldPosition + offset).y;
          gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), exponent), 0.0)), 1.0);
        }
      `
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    scene.add(sky);

    // ========== WORLD ==========
    // Ground
    const groundGeo = new THREE.PlaneGeometry(40, 30);
    const groundMat = new THREE.MeshStandardMaterial({ color: COLORS.sand, roughness: 0.9, metalness: 0.05 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    ground.receiveShadow = true;
    scene.add(ground);

    // Canyon walls (low-poly)
    function makeWall(x, z, w, h, d, rotY = 0) {
      const geo = new THREE.BoxGeometry(w, h, d);
      const mat = new THREE.MeshStandardMaterial({ color: COLORS.rock, roughness: 0.95, flatShading: true });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, h / 2, z);
      mesh.rotation.y = rotY;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      return mesh;
    }
    // Left wall
    makeWall(-11, 0, 4, 9, 28);
    makeWall(-9.5, -6, 3, 6, 10, 0.2);
    // Right wall
    makeWall(11, 0, 4, 9, 28);
    makeWall(9.5, -5, 3, 7, 12, -0.15);
    // Back rocks
    makeWall(0, -12, 18, 5, 3);
    makeWall(-5, -11, 5, 7, 2.5, 0.3);
    makeWall(6, -11.5, 4, 6, 2, -0.25);

    // Some random rocks for interest (keep under 200 total objects)
    for (let i = 0; i < 12; i++) {
      const s = 0.6 + Math.random() * 1.4;
      const geo = new THREE.DodecahedronGeometry(s, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: Math.random() > 0.5 ? COLORS.rock : COLORS.darkRock,
        roughness: 0.9,
        flatShading: true
      });
      const rock = new THREE.Mesh(geo, mat);
      const side = Math.random() > 0.5 ? 1 : -1;
      rock.position.set(side * (7 + Math.random() * 3), s * 0.6, -8 + Math.random() * 16);
      rock.rotation.set(Math.random(), Math.random(), Math.random());
      rock.castShadow = true;
      rock.receiveShadow = true;
      scene.add(rock);
    }

    // ========== BASKETS (pouches) ==========
    const basketGroup = new THREE.Group();
    scene.add(basketGroup);

    const basketWidth = 2.4;
    const basketSpacing = 3.2;
    const baskets = [];

    function createPouch(color, x) {
      const group = new THREE.Group();

      // Main body (slightly tapered box)
      const bodyGeo = new THREE.BoxGeometry(2.1, 1.5, 1.4);
      const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, flatShading: true });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = 0.75;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      // Top rim / opening
      const rimGeo = new THREE.BoxGeometry(2.3, 0.25, 1.55);
      const rimMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.2, flatShading: true });
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.y = 1.55;
      rim.castShadow = true;
      group.add(rim);

      // Small spout hint
      const spoutGeo = new THREE.BoxGeometry(0.6, 0.35, 0.5);
      const spout = new THREE.Mesh(spoutGeo, bodyMat);
      spout.position.set(0, 1.7, 0.6);
      group.add(spout);

      group.position.x = x;
      group.position.y = 0.05;
      group.position.z = 6.5;

      // Invisible catch volume (slightly larger)
      group.userData = {
        color: color,
        catchRadius: 1.5,
        width: 2.2
      };

      basketGroup.add(group);
      return group;
    }

    baskets.push(createPouch(COLORS.orange, -basketSpacing));
    baskets.push(createPouch(COLORS.yellow, 0));
    baskets.push(createPouch(COLORS.green, basketSpacing));

    // ========== FRUITS ==========
    const fruits = [];
    const fruitPool = [];

    function createFruitMesh(typeIndex) {
      const type = FRUIT_TYPES[typeIndex];
      // Low-poly fruit: icosahedron
      const geo = new THREE.IcosahedronGeometry(0.45, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: type.color,
        roughness: 0.4,
        metalness: 0.15,
        flatShading: true,
        emissive: type.color,
        emissiveIntensity: 0.15
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.userData = { typeIndex, type, alive: false, vy: 0 };
      return mesh;
    }

    // Pre-create a small pool
    for (let i = 0; i < 18; i++) {
      const f = createFruitMesh(i % 3);
      f.visible = false;
      scene.add(f);
      fruitPool.push(f);
    }

    function spawnFruit() {
      const f = fruitPool.find(p => !p.userData.alive);
      if (!f) return;

      const typeIndex = Math.floor(Math.random() * 3);
      const type = FRUIT_TYPES[typeIndex];
      f.material.color.setHex(type.color);
      f.material.emissive.setHex(type.color);

      f.position.set(
        (Math.random() - 0.5) * 9,
        14 + Math.random() * 3,
        5.5 + (Math.random() - 0.5) * 1.5
      );
      f.userData.alive = true;
      f.userData.typeIndex = typeIndex;
      f.userData.type = type;
      f.userData.vy = -0.04 - Math.random() * 0.03;
      f.scale.setScalar(0.9 + Math.random() * 0.3);
      f.visible = true;
      f.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      fruits.push(f);
    }

    // ========== GAME STATE ==========
    let score = 0;
    let basketX = 0;
    let targetBasketX = 0;
    let gameActive = false;
    let spawnTimer = 0;
    let spawnInterval = 1.1;
    let keys = { left: false, right: false };
    let touchStartX = null;
    let isDragging = false;

    // ========== CONTROLS ==========
    window.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft' || e.key === 'a') keys.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd') keys.right = true;
    });
    window.addEventListener('keyup', e => {
      if (e.key === 'ArrowLeft' || e.key === 'a') keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd') keys.right = false;
    });

    // Touch / mouse drag
    function onPointerDown(e) {
      isDragging = true;
      touchStartX = (e.touches ? e.touches[0].clientX : e.clientX);
    }
    function onPointerMove(e) {
      if (!isDragging) return;
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const dx = (clientX - touchStartX) * 0.025;
      targetBasketX = Math.max(-5.5, Math.min(5.5, targetBasketX + dx));
      touchStartX = clientX;
    }
    function onPointerUp() {
      isDragging = false;
    }

    renderer.domElement.addEventListener('mousedown', onPointerDown);
    renderer.domElement.addEventListener('mousemove', onPointerMove);
    renderer.domElement.addEventListener('mouseup', onPointerUp);
    renderer.domElement.addEventListener('mouseleave', onPointerUp);
    renderer.domElement.addEventListener('touchstart', onPointerDown, { passive: true });
    renderer.domElement.addEventListener('touchmove', onPointerMove, { passive: true });
    renderer.domElement.addEventListener('touchend', onPointerUp);

    // ========== GAME LOGIC ==========
    function resetGame() {
      score = 0;
      scoreEl.textContent = 'Score: 0';
      basketX = 0;
      targetBasketX = 0;
      basketGroup.position.x = 0;
      spawnTimer = 0;
      spawnInterval = 1.1;

      // Clear fruits
      fruits.forEach(f => {
        f.userData.alive = false;
        f.visible = false;
      });
      fruits.length = 0;

      gameActive = true;
      overlay.style.display = 'none';
      hint.style.display = 'block';
    }

    function endRound() {
      // Optional: could pause or show message. For now just keep going.
    }

    restartBtn.addEventListener('click', () => {
      resetGame();
    });
    startBtn.addEventListener('click', () => {
      resetGame();
    });

    // Show overlay at start
    overlay.style.display = 'flex';

    // ========== ANIMATION LOOP ==========
    const clock = new THREE.Clock();
    let lastSpawn = 0;

    function animate() {
      requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;

      if (gameActive) {
        // Move baskets
        if (keys.left) targetBasketX -= 12 * dt;
        if (keys.right) targetBasketX += 12 * dt;
        targetBasketX = Math.max(-5.5, Math.min(5.5, targetBasketX));

        // Smooth follow
        basketX += (targetBasketX - basketX) * 10 * dt;
        basketGroup.position.x = basketX;

        // Gentle bob
        basketGroup.position.y = Math.sin(t * 3) * 0.04;

        // Spawn fruits
        spawnTimer += dt;
        if (spawnTimer > spawnInterval) {
          spawnFruit();
          spawnTimer = 0;
          // Slowly increase difficulty
          spawnInterval = Math.max(0.55, spawnInterval - 0.012);
        }

        // Update fruits
        for (let i = fruits.length - 1; i >= 0; i--) {
          const f = fruits[i];
          if (!f.userData.alive) continue;

          f.position.y += f.userData.vy * 60 * dt;
          f.rotation.x += 1.5 * dt;
          f.rotation.y += 1.2 * dt;

          // Check catch
          let caught = false;
          for (const b of baskets) {
            const bx = basketGroup.position.x + b.position.x;
            const dx = f.position.x - bx;
            const dz = f.position.z - b.position.z;
            const dist = Math.sqrt(dx * dx + dz * dz);

            if (f.position.y < 2.2 && f.position.y > 0.6 && dist < b.userData.catchRadius) {
              // Color match?
              if (f.userData.type.color === b.userData.color) {
                score += 10;
                scoreEl.textContent = 'Score: ' + score;
                // Small pop scale
                f.scale.multiplyScalar(1.4);
              } else {
                // Wrong basket – small penalty feel (no points)
                score = Math.max(0, score - 2);
                scoreEl.textContent = 'Score: ' + score;
              }
              caught = true;
              break;
            }
          }

          if (caught || f.position.y < -1) {
            f.userData.alive = false;
            f.visible = false;
            fruits.splice(i, 1);
          }
        }
      }

      // Subtle camera drift for life
      camera.position.x = Math.sin(t * 0.15) * 0.6;
      camera.lookAt(basketGroup.position.x * 0.3, 2.5, 2);

      renderer.render(scene, camera);
    }
    animate();

    // Resize
    window.addEventListener('resize', () => {
      width = window.innerWidth;
      height = window.innerHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    });