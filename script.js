(function () {
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');

    // Carregar imagens dos personagens
    const images = {
        player: new Image(),
        donkey: new Image(),
        puss: new Image(),
        gingy: new Image(),
        enemy: new Image(),
        boss1: new Image(),
        boss2: new Image(),
        boss3: new Image(),
        background1: new Image(),
        background2: new Image(),
        background3: new Image()
    };

    images.player.src = 'images/shrek.png';
    images.donkey.src = 'images/donkey.png';
    images.puss.src = 'images/puss.png';
    images.gingy.src = 'images/gingy.png';
    images.enemy.src = 'images/enemy.png';
    images.boss1.src = 'images/bosses/boss1.png';
    images.boss2.src = 'images/bosses/boss2.png';
    images.boss3.src = 'images/bosses/boss3.png';
    images.background1.src = 'images/backgrounds/background1.png';
    images.background2.src = 'images/backgrounds/background2.png';
    images.background3.src = 'images/backgrounds/background3.png';
    
    // Certifique-se de que as imagens estão carregadas antes de desenhar
    const allImagesLoaded = new Promise((resolve) => {
        let loadedCount = 0;
        const totalImages = Object.keys(images).length;
        for (const key in images) {
            images[key].onload = () => {
                console.log(`Imagem carregada com sucesso: ${key}, caminho: ${images[key].src}`);
                loadedCount++;
                if (loadedCount === totalImages) resolve();
            };
            images[key].onerror = () => {
                console.error(`Erro ao carregar a imagem: ${key}, caminho: ${images[key].src}`);
            };
        }
    });

    // fixed CSS size in px (viewport)
    const CSS_WIDTH = 1000;
    const CSS_HEIGHT = 500;

    // level width (will be set per level)
    let levelWidth = 3000;

    // handle device pixel ratio for crisp rendering (fixed size)
    function setupCanvas() {
        const ratio = window.devicePixelRatio || 1;
        canvas.style.width = CSS_WIDTH + 'px';
        canvas.style.height = CSS_HEIGHT + 'px';
        canvas.width = Math.round(CSS_WIDTH * ratio);
        canvas.height = Math.round(CSS_HEIGHT * ratio);
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    setupCanvas();

    // player state (world coordinates)
    const player = {
        x: 80,
        y: 0,
        w: 48,
        h: 64,
        vx: 0,
        vy: 0,
        speed: 180, // px/s
        jumpStrength: -550,
        onGround: false,
        facing: 1,
        punching: 0 // timer for punch animation
    };

    const keys = {};
    window.addEventListener('keydown', e => { 
        if (document.activeElement === canvas) e.preventDefault(); // Impede o comportamento padrão no canvas
        if (e.key === ' ' || e.code === 'Space') e.preventDefault(); // Impede a rolagem da página
        keys[e.key.toLowerCase()] = true; 
    });
    window.addEventListener('keyup', e => { 
        if (document.activeElement === canvas) e.preventDefault();
        keys[e.key.toLowerCase()] = false; 
    });

    // platforms in world coordinates (x,y = top-left), y measured from top of canvas
    const groundY = 380;

    // ending block (160px wide) will be set per world
    let endBlock = null;

    // runtime flags
    let levelComplete = false;
    let levelState = 'world'; // 'world' or 'boss'
    let currentWorldIndex = 0; // 0..2 for three worlds

    // enemy defaults — change these to adjust all enemies easily
    const enemyDefaults = {
        w: 48,
        h: 48,
        vx: 80,     // patrol speed
        hp: 3,      // default health
        alive: true
    };

    function createEnemy(cfg) {
        const e = Object.assign({}, enemyDefaults, cfg);
        if (e.x === undefined) e.x = 0;
        if (e.minX === undefined) e.minX = Math.max(0, e.x - 200);
        if (e.maxX === undefined) e.maxX = Math.min(levelWidth - (e.w || 48), e.x + 200);
        console.log('Inimigo criado:', e); // Adicione este log
        return e;
    }

    // projectiles (used for Puss and bosses) in world coords
    const projectiles = [];

    // camera (viewport) position in world coords (left)
    let cameraX = 0;

    // specials
    const specials = {
        donkey: { key: 'e', cooldownMax: 15.0, cooldown: 0, duration: 1.0, activeTime: 0, active: false, x: 0, y: 0 },
        puss:   { key: 'r', cooldownMax: 20.0, cooldown: 0, duration: 2.0, activeTime: 0, active: false, x: 0, y: 0 },
        gingy:  { key: 'x', cooldownMax: 35.0, cooldown: 0, duration: 2.0, activeTime: 0, active: false, usedThisLevel: false, x: 0, y: 0 }
    };

    // simple level definitions (3 worlds + bosses)
    const worlds = [
        {
            width: 3000,
            background: images.background1, // Cenário da fase 1
            platforms: [
                { x: 0, y: groundY, w: 3000, h: CSS_HEIGHT - groundY },
                { x: 800, y: 200, w: 160, h: 20 },
                { x: 1300, y: 270, w: 200, h: 130 },
                { x: 1600, y: 270, w: 500, h: 20 }
            ],
            enemies: function() {
                return [
                    createEnemy({ x: 200, y: groundY - enemyDefaults.h, minX: 50, maxX: 400, hp: 1 }),
                    createEnemy({ x: 820, y: groundY - enemyDefaults.h, minX: 720, maxX: 960, hp: 3 })
                ];
            },
            boss: {
                image: images.boss1, // Visual do Boss da fase 1
                hp: 30,
                x: 2400,
                y: groundY - 160,
                w: 160,
                h: 160,
                shootInterval: 2.0,
                projSpeed: 300,
                move: 'stationary'
            }
        },
        {
            width: 3600,
            background: images.background2, // Cenário da fase 2
            platforms: [
                { x: 0, y: groundY, w: 3600, h: CSS_HEIGHT - groundY },
                { x: 600, y: 240, w: 180, h: 20 },
                { x: 1400, y: 230, w: 220, h: 20 },
                { x: 2200, y: 300, w: 400, h: 20 }
            ],
            enemies: function() {
                return [
                    createEnemy({ x: 150, y: groundY - enemyDefaults.h, minX: 50, maxX: 350, hp: 2 }),
                    createEnemy({ x: 640, y: groundY - enemyDefaults.h, minX: 560, maxX: 820, hp: 3 })
                ];
            },
            boss: {
                image: images.boss2, // Visual do Boss da fase 2
                hp: 45,
                x: 3000,
                y: groundY - 160,
                w: 160,
                h: 160,
                shootInterval: 1.5,
                projSpeed: 420,
                move: 'stationary'
            }
        },
        {
            width: 5000,
            background: images.background3, // Cenário da fase 3
            platforms: [
                { x: 0, y: groundY, w: 5000, h: CSS_HEIGHT - groundY },
                { x: 900, y: 220, w: 200, h: 20 },
                { x: 2000, y: 200, w: 300, h: 20 },
                { x: 3200, y: 260, w: 360, h: 20 }
            ],
            enemies: function() {
                return [
                    createEnemy({ x: 250, y: groundY - enemyDefaults.h, minX: 100, maxX: 420, hp: 2 }),
                    createEnemy({ x: 920, y: groundY - enemyDefaults.h, minX: 820, maxX: 1100, hp: 3 })
                ];
            },
            boss: {
                image: images.boss3, // Visual do Boss da fase 3
                hp: 70,
                x: 4200,
                y: groundY - 160,
                w: 160,
                h: 160,
                shootInterval: 1.0,
                projSpeed: 520,
                move: 'vertical',
                moveRange: { minY: groundY - 320, maxY: groundY - 100 },
                moveSpeed: 120
            }
        }
    ];

    // current platforms/enemies
    let platforms = [];
    let enemies = [];
    let pendingWorldIndex = null;
    // helper utilities
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    function rectIntersect(x1,y1,w1,h1, x2,y2,w2,h2) {
        return x1 < x2 + w2 && x1 + w1 > x2 && y1 < y2 + h2 && y1 + h1 > y2;
    }

    // damage handler
    function damageEnemy(e, dmg) {
        if (!e.alive) return;
        e.hp = (e.hp || 1) - dmg;
        if (e.hp <= 0) {
            e.alive = false;
            // if boss died, schedule advance to next world (defer actual load)
            if (e.isBoss) {
                onBossDefeated();
            }
            if (e.isBoss) {
                pendingWorldIndex = currentWorldIndex + 1;
            }
        }
    }

    // spawn specials
    function spawnDonkey() {
        specials.donkey.active = true;
        specials.donkey.activeTime = specials.donkey.duration;
        specials.donkey.cooldown = specials.donkey.cooldownMax;
        specials.donkey.x = clamp(player.x + (player.facing * 60), 10, levelWidth - 80);
        specials.donkey.y = clamp(player.y, 0, CSS_HEIGHT - 56);
        // damage nearby enemies
        for (const en of enemies) {
            if (!en.alive) continue;
            if (rectIntersect(specials.donkey.x - 20, specials.donkey.y - 20, 100, 100, en.x, en.y, en.w, en.h)) {
                damageEnemy(en, 3);
            }
        }
    }

    function spawnPuss() {
        specials.puss.active = true;
        specials.puss.activeTime = specials.puss.duration;
        specials.puss.cooldown = specials.puss.cooldownMax;
        specials.puss.x = clamp(player.x + (player.facing * 60), 10, levelWidth - 50);
        specials.puss.y = clamp(player.y, 0, CSS_HEIGHT - 48);
        projectiles.push({
            x: specials.puss.x + 20 * player.facing,
            y: specials.puss.y + 8,
            vx: 420 * player.facing,
            vy: 0,
            life: 1.5,
            damage: 3,
            owner: 'puss'
        });
    }

    function spawnGingy() {
    specials.gingy.active = true;
    specials.gingy.cooldown = specials.gingy.cooldownMax;
    specials.gingy.usedThisLevel = true;
    specials.gingy.x = Math.max(-200 + cameraX, cameraX - 220);
    specials.gingy.y = clamp(player.y - 20, 0, CSS_HEIGHT - 120);
    specials.gingy.vx = 700;
    specials.gingy.activeTime = Infinity;

    // Eliminar inimigos na tela
    for (const e of enemies) {
        if (!e.alive) continue;
        if (e.x + e.w >= cameraX && e.x <= cameraX + CSS_WIDTH) {
            damageEnemy(e, 9999);
        }
    }
}

    // level loader
    function loadWorld(index) {
        const w = worlds[index];
        currentWorldIndex = index;
        levelWidth = w.width;
        platforms = JSON.parse(JSON.stringify(w.platforms)); // simple copy
        endBlock = { x: levelWidth - 160, y: groundY - 160, w: 160, h: 160 };
        platforms.push(endBlock);
        enemies = w.enemies();
        console.log(`Inimigos carregados no mundo ${index}:`, enemies); // Adicione este log
        // reset player into start area
        player.x = 80;
        player.y = 0;
        player.vx = player.vy = 0;
        player.onGround = false;
        levelState = 'world';
        cameraX = 0;
        specials.gingy.usedThisLevel = false;
    }

    function loadBossForCurrentWorld() {
        const bossCfg = worlds[currentWorldIndex].boss;
        const boss = {
            x: bossCfg.x,
            y: bossCfg.y,
            w: bossCfg.w,
            h: bossCfg.h,
            vx: 0,
            vy: 0,
            minX: bossCfg.x - 100,
            maxX: bossCfg.x + 100,
            alive: true,
            hp: bossCfg.hp,
            isBoss: true,
            shootInterval: bossCfg.shootInterval,
            shootTimer: bossCfg.shootInterval,
            projSpeed: bossCfg.projSpeed,
            moveType: bossCfg.move,
            moveRange: bossCfg.moveRange || null,
            moveSpeed: bossCfg.moveSpeed || 0
        };
        enemies = [boss]; // Substitui os inimigos normais pelo Boss
        levelState = 'boss'; // Atualiza o estado para "fase de Boss"
    }

    function onBossDefeated() {
        // if more worlds remain, load next world; else mark game complete
        if (currentWorldIndex < worlds.length - 1) {
            loadWorld(currentWorldIndex + 1);
        } else {
            levelComplete = true; // final boss defeated -> game end
        }
    }

    // initial load
    loadWorld(0);

    // robust finish-block test
    function isTouchingEndBlock() {
        if (!endBlock) return false;
        const pad = 6; // tolerance in pixels
        return rectIntersect(
            player.x, player.y, player.w, player.h,
            endBlock.x - pad, endBlock.y - pad, endBlock.w + pad * 2, endBlock.h + pad * 2
        );
    }

    // player attack
    function doPunchAttack() {
        const range = 48;
        const attackBox = {
            x: player.facing > 0 ? player.x + player.w : player.x - range,
            y: player.y + 8,
            w: range,
            h: player.h - 16
        };
        for (const e of enemies) {
            if (!e.alive) continue;
            if (rectIntersect(attackBox.x, attackBox.y, attackBox.w, attackBox.h, e.x, e.y, e.w, e.h)) {
                // normal punch; specials already use different damage
                damageEnemy(e, 1);
                if (e.vx !== undefined) e.vx = (player.facing > 0 ? 80 : -80);
            }
        }
    }

    let last = performance.now();

    function update(dt) {
        // cooldown reduce
        for (const k of Object.keys(specials)) {
            if (specials[k].cooldown > 0) specials[k].cooldown = Math.max(0, specials[k].cooldown - dt);
            if (specials[k].active && k !== 'gingy') {
                specials[k].activeTime -= dt;
                if (specials[k].activeTime <= 0) specials[k].active = false;
            }
        }

        const prevX = player.x, prevY = player.y;

        if (!levelComplete) {
            // player input
            let moveX = 0;
            if (keys['a']) moveX -= 1;
            if (keys['d']) moveX += 1;
            player.vx = moveX * player.speed;
            if (moveX !== 0) player.facing = moveX > 0 ? 1 : -1;

            if (keys[' '] || keys['space']) {
                if (player.onGround) {
                    player.vy = player.jumpStrength;
                    player.onGround = false;
                }
            }

            if (keys['q'] && player.punching <= 0) {
                player.punching = 0.25;
                doPunchAttack();
            }

            if (keys['e'] && specials.donkey.cooldown <= 0) {
                spawnDonkey();
            }
            if (keys['r'] && specials.puss.cooldown <= 0) {
                spawnPuss();
            }
            if (keys['x'] && specials.gingy.cooldown <= 0 && !specials.gingy.usedThisLevel) spawnGingy();
        } else {
            player.vx = 0;
            player.vy = 0;
        }

        // physics
        player.vy += 1100 * dt;
        player.x += player.vx * dt;
        player.y += player.vy * dt;

        // platform collision
        player.onGround = false;
        for (const plat of platforms) {
            if (rectIntersect(player.x, player.y, player.w, player.h, plat.x, plat.y, plat.w, plat.h)) {
                if (prevY + player.h <= plat.y) {
                    player.y = plat.y - player.h;
                    player.vy = 0;
                    player.onGround = true;
                } else if (prevY >= plat.y + plat.h) {
                    player.y = plat.y + plat.h;
                    player.vy = 0;
                } else if (prevX + player.w <= plat.x) {
                    player.x = plat.x - player.w;
                    player.vx = 0;
                } else if (prevX >= plat.x + plat.w) {
                    player.x = plat.x + plat.w;
                    player.vx = 0;
                } else {
                    player.y = plat.y - player.h;
                    player.vy = 0;
                    player.onGround = true;
                }
            }
        }

        // clamp to level
        player.x = clamp(player.x, 0, levelWidth - player.w);
        if (player.y > CSS_HEIGHT + 400) {
            player.x = 80;
            player.y = 0;
            player.vy = 0;
        }

        if (player.punching > 0) player.punching -= dt;

        // update projectiles (puss or boss)
        for (let i = projectiles.length - 1; i >= 0; i--) {
            const p = projectiles[i];
            p.x += (p.vx || 0) * dt;
            p.y += (p.vy || 0) * dt;
            p.life -= dt;

            // collision with enemies (for player projectiles)
            if (p.owner === 'puss') {
                for (const en of enemies) {
                    if (!en.alive) continue;
                    if (rectIntersect(p.x - 6, p.y - 3, 12, 6, en.x, en.y, en.w, en.h)) {
                        damageEnemy(en, p.damage || 1);
                        projectiles.splice(i,1);
                        break;
                    }
                }
                if (!projectiles[i]) continue;
            }

            // collision with player (boss projectiles)
            if (p.owner === 'boss') {
                if (rectIntersect(player.x, player.y, player.w, player.h, p.x - 6, p.y - 3, 12, 6)) {
                    // hit player -> respawn simple
                    player.x = 80;
                    player.y = 0;
                    player.vx = player.vy = 0;
                    projectiles.splice(i,1);
                    continue;
                }
            }

            if (projectiles[i] && (p.life <= 0 || p.x < -200 || p.x > levelWidth + 200 || p.y < -200 || p.y > CSS_HEIGHT + 200)) {
                projectiles.splice(i,1);
            }
        }

        // boss shooting & movement
        for (const b of enemies) {
            if (!b.alive) continue;
            // boss movement patterns
            if (b.isBoss) {
                if (b.moveType === 'vertical' && b.moveRange) {
                    // move up/down between moveRange
                    if (!b._dir) b._dir = -1; // -1 up, 1 down
                    b.y += b._dir * (b.moveSpeed || 80) * dt;
                    if (b.y < b.moveRange.minY) { b.y = b.moveRange.minY; b._dir = 1; }
                    if (b.y > b.moveRange.maxY) { b.y = b.moveRange.maxY; b._dir = -1; }
                }
                // shooting timer
                b.shootTimer -= dt;
                if (b.shootTimer <= 0) {
                    b.shootTimer = b.shootInterval;
                    // spawn projectile towards player (normalized)
                    const bx = b.x + b.w/2;
                    const by = b.y + b.h/2;
                    const px = player.x + player.w/2;
                    const py = player.y + player.h/2;
                    const dx = px - bx, dy = py - by;
                    const dist = Math.max(1, Math.hypot(dx,dy));
                    const speed = b.projSpeed || 300;
                    const vx = dx / dist * speed;
                    const vy = dy / dist * speed;
                    projectiles.push({
                        x: bx,
                        y: by,
                        vx, vy,
                        life: 6,
                        damage: 1,
                        owner: 'boss'
                    });
                }
            } else {
                // regular enemy patrol
                b.x += (b.vx || 0) * dt;
                if (b.x < b.minX) { b.x = b.minX; b.vx *= -1; }
                if (b.x > b.maxX) { b.x = b.maxX; b.vx *= -1; }
            }

            // collision with player (stomp or hurt)
            if (rectIntersect(player.x, player.y, player.w, player.h, b.x, b.y, b.w, b.h)) {
                if (prevY + player.h <= b.y + 6) {
                    damageEnemy(b, 1);
                    player.vy = player.jumpStrength * 0.6;
                    player.onGround = false;
                } else if (player.punching > 0) {
                    // punching while colliding - do damage already applied in doPunchAttack
                } else {
                    // hurt player
                    player.x = 80;
                    player.y = 0;
                    player.vx = player.vy = 0;
                }
            }
        }

        // enemy movement
        for (const enemy of enemies) {
            if (!enemy.alive) continue;

            // Movimento dos inimigos
            enemy.x += (enemy.vx || 0) * dt;
            if (enemy.x < enemy.minX) {
                enemy.x = enemy.minX;
                enemy.vx *= -1;
            }
            if (enemy.x > enemy.maxX) {
                enemy.x = enemy.maxX;
                enemy.vx *= -1;
            }
        }

        // check finish block touch (only in world state)
        if (levelState === 'world' && isTouchingEndBlock()) {
            // Transição para a fase de Boss
            loadBossForCurrentWorld();
        }

        // update camera
        cameraX = clamp(player.x + player.w / 2 - CSS_WIDTH / 2, 0, Math.max(0, levelWidth - CSS_WIDTH));
        console.log('Posição da câmera:', cameraX);
        console.log('Posições dos inimigos:', enemies.map(e => ({ x: e.x, y: e.y })));

       // apply pending world transition (deferred to avoid reentrancy during enemy loop)
       if (pendingWorldIndex !== null) {
           const idx = pendingWorldIndex;
           pendingWorldIndex = null;
           if (idx < worlds.length) {
               loadWorld(idx);
           } else {
               levelComplete = true;
           }
       }
    }
    function specialFillTime(v) { return Math.ceil(v); }

    function draw() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#8fd3a6'; // Fundo sólido
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const currentWorld = worlds[currentWorldIndex];
        if (currentWorld.background.complete) {
            ctx.drawImage(currentWorld.background, 0, 0, levelWidth, CSS_HEIGHT);
        }

        // Desenhar o jogador
        ctx.drawImage(images.player, player.x, player.y, player.w, player.h);

        // Desenhar os inimigos
        for (const enemy of enemies) {
            if (enemy.alive) {
                ctx.drawImage(images.enemy, enemy.x, enemy.y, enemy.w, enemy.h);
            }
        }

        console.log('Desenhando inimigos:', enemies); // Adicione este log
    }

    function loop(ts) {
        console.log('Loop executando...');
        const dt = Math.min(0.033, (ts - last) / 1000);
        last = ts;
        update(dt);
        draw();
        requestAnimationFrame(loop);
    }

    // Aguarde o carregamento das imagens antes de iniciar o jogo
    allImagesLoaded.then(() => {
        console.log('Todas as imagens foram carregadas. Iniciando o jogo...');
        requestAnimationFrame(loop);
    }).catch((err) => {
        console.error('Erro ao carregar as imagens:', err);
    });

    // allow canvas to receive keyboard events when clicked
    canvas.addEventListener('click', () => canvas.focus());
})();