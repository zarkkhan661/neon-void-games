const COL = { orange:0xFF6B35, yellow:0xFFD166, green:0x06D6A0, cream:0xFFF8E7, rock:0x8B7355, dark:0x5C4A3A, sand:0xD4A574 };
    const FRUITS = [COL.orange, COL.yellow, COL.green];

    let W = innerWidth, H = innerHeight;
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xE8A87C, 0.018);

    const camera = new THREE.PerspectiveCamera(60, W/H, 0.1, 120);
    camera.position.set(0, 6, 10);

    const renderer = new THREE.WebGLRenderer({ antialias:true, powerPreference:'high-performance' });
    renderer.setSize(W, H);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0xE8A87C);
    document.body.appendChild(renderer.domElement);

    // Lights
    scene.add(new THREE.AmbientLight(0xFFE8C8, 0.6));
    const sun = new THREE.DirectionalLight(0xFFD166, 1.15);
    sun.position.set(8, 20, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024,1024);
    sun.shadow.camera.near = 2; sun.shadow.camera.far = 50;
    sun.shadow.camera.left = -16; sun.shadow.camera.right = 16;
    sun.shadow.camera.top = 16; sun.shadow.camera.bottom = -8;
    scene.add(sun);

    // Sky
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite:false,
      uniforms: { top:{value:new THREE.Color(0xFF8C42)}, bot:{value:new THREE.Color(0xFFE8C8)} },
      vertexShader:`varying vec3 v; void main(){ v=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader:`uniform vec3 top,bot; varying vec3 v; void main(){ float h=normalize(v+vec3(0,8,0)).y; gl_FragColor=vec4(mix(bot,top,max(h,0.)),1.); }`
    });
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(70,12,8), skyMat));

    // Ground strip (moves under player)
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 80),
      new THREE.MeshStandardMaterial({ color:COL.sand, roughness:0.92, flatShading:true })
    );
    ground.rotation.x = -Math.PI/2;
    ground.position.z = -20;
    ground.receiveShadow = true;
    scene.add(ground);

    // Side walls
    function wall(x) {
      const g = new THREE.BoxGeometry(3, 7, 80);
      const m = new THREE.MeshStandardMaterial({ color:COL.rock, roughness:0.95, flatShading:true });
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, 3.5, -20);
      mesh.castShadow = true; mesh.receiveShadow = true;
      scene.add(mesh);
    }
    wall(-9.5); wall(9.5);

    // Player (cute low-poly pouch character)
    const player = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 1.1, 0.9),
      new THREE.MeshStandardMaterial({ color:COL.orange, roughness:0.5, flatShading:true })
    );
    body.position.y = 0.7; body.castShadow = true;
    player.add(body);
    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.2, 1.0),
      new THREE.MeshStandardMaterial({ color:0xffffff, roughness:0.4, flatShading:true })
    );
    lid.position.y = 1.3; player.add(lid);
    player.position.set(0, 0, 4);
    scene.add(player);

    // Object pools
    const rocks = [], fruits = [];
    const rockPool = [], fruitPool = [];

    for (let i=0; i<14; i++) {
      const r = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.7 + Math.random()*0.5, 0),
        new THREE.MeshStandardMaterial({ color: Math.random()>0.5?COL.rock:COL.dark, roughness:0.9, flatShading:true })
      );
      r.castShadow = true; r.visible = false;
      scene.add(r); rockPool.push(r);
    }
    for (let i=0; i<12; i++) {
      const f = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.42, 0),
        new THREE.MeshStandardMaterial({ color:FRUITS[i%3], roughness:0.35, metalness:0.2, flatShading:true, emissive:FRUITS[i%3], emissiveIntensity:0.2 })
      );
      f.castShadow = true; f.visible = false;
      scene.add(f); fruitPool.push(f);
    }

    // State
    let score=0, distance=0, speed=8, playerX=0, targetX=0;
    let alive=false, spawnZ=-30;
    const keys = {l:false, r:false};
    let dragging=false, lastTouchX=0;

    const scoreEl = document.getElementById('score-box');
    const distEl  = document.getElementById('dist-box');
    const overlay = document.getElementById('overlay');
    const hint    = document.getElementById('hint');

    function reset() {
      score=0; distance=0; speed=8; playerX=0; targetX=0;
      player.position.set(0,0,4);
      scoreEl.textContent='Score: 0';
      distEl.textContent='0 m';
      rocks.forEach(r=>{ r.visible=false; }); rocks.length=0;
      fruits.forEach(f=>{ f.visible=false; }); fruits.length=0;
      spawnZ=-25;
      alive=true;
      overlay.style.display='none';
      hint.style.display='block';
    }

    document.getElementById('start').onclick = reset;
    document.getElementById('restart').onclick = reset;

    // Input
    addEventListener('keydown', e=>{ if(e.key==='ArrowLeft'||e.key==='a') keys.l=true; if(e.key==='ArrowRight'||e.key==='d') keys.r=true; });
    addEventListener('keyup',   e=>{ if(e.key==='ArrowLeft'||e.key==='a') keys.l=false; if(e.key==='ArrowRight'||e.key==='d') keys.r=false; });

    renderer.domElement.addEventListener('pointerdown', e=>{ dragging=true; lastTouchX=e.clientX; });
    renderer.domElement.addEventListener('pointermove', e=>{
      if(!dragging) return;
      targetX += (e.clientX - lastTouchX) * 0.028;
      lastTouchX = e.clientX;
    });
    addEventListener('pointerup', ()=> dragging=false);

    function spawn() {
      // Rock or fruit
      if (Math.random() < 0.55) {
        const r = rockPool.find(o=>!o.visible);
        if (!r) return;
        r.position.set((Math.random()-0.5)*7, 0.6, spawnZ);
        r.rotation.set(Math.random(), Math.random(), Math.random());
        r.visible = true;
        rocks.push(r);
      } else {
        const f = fruitPool.find(o=>!o.visible);
        if (!f) return;
        const c = FRUITS[Math.floor(Math.random()*3)];
        f.material.color.setHex(c);
        f.material.emissive.setHex(c);
        f.position.set((Math.random()-0.5)*7, 0.9, spawnZ);
        f.visible = true;
        fruits.push(f);
      }
      spawnZ -= 6 + Math.random()*4;
    }

    const clock = new THREE.Clock();
    function loop() {
      requestAnimationFrame(loop);
      const dt = Math.min(clock.getDelta(), 0.05);

      if (alive) {
        // Steer
        if (keys.l) targetX -= 14*dt;
        if (keys.r) targetX += 14*dt;
        targetX = Math.max(-3.8, Math.min(3.8, targetX));
        playerX += (targetX - playerX) * 12 * dt;
        player.position.x = playerX;
        player.position.y = 0.15 + Math.sin(clock.elapsedTime*8)*0.05;
        player.rotation.z = (targetX - playerX) * -0.08;

        // Move world toward player
        const move = speed * dt;
        distance += move;
        distEl.textContent = Math.floor(distance) + ' m';

        // Advance objects
        for (let i=rocks.length-1; i>=0; i--) {
          const r = rocks[i];
          r.position.z += move;
          if (r.position.z > 12) { r.visible=false; rocks.splice(i,1); continue; }
          // Collision
          if (Math.abs(r.position.z - player.position.z) < 1.2 && Math.abs(r.position.x - playerX) < 1.3) {
            // Hit rock – lose speed & points
            speed = Math.max(6, speed - 2.5);
            score = Math.max(0, score - 15);
            scoreEl.textContent = 'Score: ' + score;
            r.visible = false;
            rocks.splice(i,1);
            // Small camera shake
            camera.position.x += (Math.random()-0.5)*0.4;
          }
        }
        for (let i=fruits.length-1; i>=0; i--) {
          const f = fruits[i];
          f.position.z += move;
          f.rotation.y += 3*dt;
          if (f.position.z > 12) { f.visible=false; fruits.splice(i,1); continue; }
          if (Math.abs(f.position.z - player.position.z) < 1.1 && Math.abs(f.position.x - playerX) < 1.2) {
            score += 25;
            scoreEl.textContent = 'Score: ' + score;
            speed += 0.35;
            f.visible = false;
            fruits.splice(i,1);
          }
        }

        // Spawn ahead
        if (spawnZ > -60) spawn();

        // Slow difficulty ramp
        speed += dt * 0.15;

        // Camera follow with soft lag
        camera.position.x += (playerX * 0.55 - camera.position.x) * 4 * dt;
        camera.position.z = player.position.z + 7.5;
        camera.lookAt(playerX * 0.4, 1.5, player.position.z - 4);
      }

      // Scroll ground texture illusion
      ground.position.z = player.position.z - 20 - (distance % 8);

      renderer.render(scene, camera);
    }
    loop();

    addEventListener('resize', ()=>{
      W=innerWidth; H=innerHeight;
      camera.aspect=W/H; camera.updateProjectionMatrix();
      renderer.setSize(W,H);
    });