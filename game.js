const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

canvas.width = 800;
canvas.height = 500;

const TILE_SIZE = 40;
const COLS = canvas.width / TILE_SIZE;
const ROWS = canvas.height / TILE_SIZE;

let gold = 250;
let lives = 30;
let wave = 1;
let score = 0;
let gameOver = false;
let waveInProgress = false;
let selectedTower = null;
let mouseX = 0, mouseY = 0;
let lastTime = 0;
let deltaTime = 0;

const path = [
    {x: 0, y: 6}, {x: 4, y: 6}, {x: 4, y: 2}, {x: 8, y: 2},
    {x: 8, y: 8}, {x: 12, y: 8}, {x: 12, y: 4}, {x: 16, y: 4},
    {x: 16, y: 10}, {x: 20, y: 10}
];

let towers = [];
let enemies = [];
let projectiles = [];
let particles = [];
let floatingTexts = [];

const towerTypes = {
    basic: {
        name: '基础塔',
        cost: 35,
        damage: 20,
        range: 130,
        fireRate: 700,
        color: '#4CAF50',
        description: '均衡的伤害和攻速'
    },
    sniper: {
        name: '狙击塔',
        cost: 75,
        damage: 90,
        range: 280,
        fireRate: 1400,
        color: '#9C27B0',
        description: '超远射程，高伤害'
    },
    slow: {
        name: '减速塔',
        cost: 55,
        damage: 12,
        range: 160,
        fireRate: 550,
        color: '#2196F3',
        slowEffect: 0.35,
        description: '减速敌人，持续输出'
    },
    cannon: {
        name: '炮塔',
        cost: 110,
        damage: 60,
        range: 110,
        fireRate: 1100,
        color: '#FF5722',
        splash: true,
        splashRadius: 90,
        description: '范围伤害，群体杀伤'
    }
};

class FloatingText {
    constructor(x, y, text, color) {
        this.x = x;
        this.y = y;
        this.text = text;
        this.color = color;
        this.life = 60;
        this.maxLife = 60;
        this.vy = -1.5;
    }
    
    update() {
        this.y += this.vy;
        this.life--;
        return this.life > 0;
    }
    
    draw() {
        ctx.save();
        ctx.globalAlpha = this.life / this.maxLife;
        ctx.fillStyle = this.color;
        ctx.font = 'bold 16px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(this.text, this.x, this.y);
        ctx.restore();
    }
}

class Enemy {
    constructor(type) {
        this.x = path[0].x * TILE_SIZE + TILE_SIZE / 2;
        this.y = path[0].y * TILE_SIZE + TILE_SIZE / 2;
        this.pathIndex = 0;
        this.speed = 0.75 + (wave - 1) * 0.04;
        this.baseSpeed = this.speed;
        this.slowTimer = 0;
        this.dead = false;
        
        if (type === 'fast') {
            this.maxHealth = 10 + wave * 3;
            this.speed *= 1.35;
            this.baseSpeed = this.speed;
            this.color = '#FFEB3B';
            this.reward = 22;
        } else if (type === 'tank') {
            this.maxHealth = 35 + wave * 10;
            this.speed *= 0.55;
            this.baseSpeed = this.speed;
            this.color = '#795548';
            this.reward = 45;
        } else {
            this.maxHealth = 18 + wave * 5;
            this.color = '#E91E63';
            this.reward = 18;
        }
        
        this.health = this.maxHealth;
        this.radius = 15;
        this.glowIntensity = 0;
    }
    
    update(deltaTime) {
        if (this.dead || this.health <= 0) {
            return false;
        }
        
        if (this.slowTimer > 0) {
            this.slowTimer--;
            if (this.slowTimer <= 0) {
                this.speed = this.baseSpeed;
            }
        }
        
        this.glowIntensity = Math.sin(Date.now() / 200) * 0.3 + 0.7;
        
        const target = path[this.pathIndex + 1];
        if (!target) {
            lives--;
            floatingTexts.push(new FloatingText(this.x, this.y, '-1', '#FF0000'));
            updateUI();
            return false;
        }
        
        const targetX = target.x * TILE_SIZE + TILE_SIZE / 2;
        const targetY = target.y * TILE_SIZE + TILE_SIZE / 2;
        
        const dx = targetX - this.x;
        const dy = targetY - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < this.speed) {
            this.pathIndex++;
        } else {
            this.x += (dx / dist) * this.speed;
            this.y += (dy / dist) * this.speed;
        }
        
        return true;
    }
    
    draw() {
        ctx.save();
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 10 * this.glowIntensity;
        
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3;
        ctx.stroke();
        
        ctx.shadowBlur = 0;
        
        ctx.beginPath();
        ctx.arc(this.x - 4, this.y - 3, 4, 0, Math.PI * 2);
        ctx.arc(this.x + 4, this.y - 3, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.fill();
        
        ctx.beginPath();
        ctx.arc(this.x - 4, this.y - 3, 2, 0, Math.PI * 2);
        ctx.arc(this.x + 4, this.y - 3, 2, 0, Math.PI * 2);
        ctx.fillStyle = '#000';
        ctx.fill();
        
        const healthWidth = 36;
        const healthHeight = 6;
        const healthX = this.x - healthWidth / 2;
        const healthY = this.y - 28;
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.fillRect(healthX - 1, healthY - 1, healthWidth + 2, healthHeight + 2);
        
        ctx.fillStyle = '#2c3e50';
        ctx.fillRect(healthX, healthY, healthWidth, healthHeight);
        
        const healthPercent = this.health / this.maxHealth;
        let healthColor = '#4CAF50';
        if (healthPercent < 0.3) healthColor = '#E91E63';
        else if (healthPercent < 0.6) healthColor = '#FFC107';
        
        ctx.fillStyle = healthColor;
        ctx.fillRect(healthX, healthY, healthWidth * healthPercent, healthHeight);
        
        ctx.restore();
    }
    
    takeDamage(damage, tower) {
        this.health -= damage;
        
        floatingTexts.push(new FloatingText(this.x, this.y - 20, `-${damage}`, '#FFFF00'));
        
        if (tower.slowEffect) {
            this.speed = this.baseSpeed * tower.slowEffect;
            this.slowTimer = 70;
        }
        
        for (let i = 0; i < 6; i++) {
            particles.push(new Particle(this.x, this.y, this.color));
        }
        
        if (this.health <= 0) {
            gold += this.reward;
            score += this.reward * 10;
            floatingTexts.push(new FloatingText(this.x, this.y - 35, `+${this.reward}`, '#00FF00'));
            updateUI();
            return true;
        }
        return false;
    }
}

class Tower {
    constructor(x, y, type) {
        this.x = x;
        this.y = y;
        this.type = type;
        this.config = towerTypes[type];
        this.lastFire = 0;
        this.angle = 0;
        this.pulsePhase = Math.random() * Math.PI * 2;
        this.target = null;
    }
    
    update(deltaTime) {
        let newTarget = null;
        let minDist = Infinity;
        
        for (const enemy of enemies) {
            const dx = enemy.x - this.x;
            const dy = enemy.y - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist <= this.config.range && dist < minDist) {
                minDist = dist;
                newTarget = enemy;
            }
        }
        
        if (newTarget) {
            const targetAngle = Math.atan2(newTarget.y - this.y, newTarget.x - this.x);
            let angleDiff = targetAngle - this.angle;
            while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
            while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
            this.angle += angleDiff * 0.15;
            
            const now = Date.now();
            if (now - this.lastFire >= this.config.fireRate) {
                this.fire(newTarget);
                this.lastFire = now;
            }
        }
        
        this.pulsePhase += 0.05;
    }
    
    fire(target) {
        projectiles.push(new Projectile(
            this.x, this.y,
            target,
            this.config.damage,
            this.config.color,
            this.config
        ));
        
        for (let i = 0; i < 4; i++) {
            particles.push(new Particle(this.x, this.y, this.config.color));
        }
    }
    
    draw() {
        const pulse = Math.sin(this.pulsePhase) * 0.1 + 0.9;
        
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.config.range, 0, Math.PI * 2);
        ctx.strokeStyle = this.config.color + '30';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = this.config.color + '10';
        ctx.fill();
        
        ctx.save();
        ctx.translate(this.x, this.y);
        
        ctx.beginPath();
        ctx.arc(0, 0, 20 * pulse, 0, Math.PI * 2);
        ctx.fillStyle = this.config.color + '40';
        ctx.fill();
        
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        const gradient = ctx.createRadialGradient(0, -5, 0, 0, 0, 18);
        gradient.addColorStop(0, '#fff');
        gradient.addColorStop(0.3, this.config.color);
        gradient.addColorStop(1, this.config.color);
        ctx.fillStyle = gradient;
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3;
        ctx.stroke();
        
        ctx.rotate(this.angle);
        
        const barrelGradient = ctx.createLinearGradient(0, -5, 0, 5);
        barrelGradient.addColorStop(0, '#555');
        barrelGradient.addColorStop(0.5, '#333');
        barrelGradient.addColorStop(1, '#222');
        ctx.fillStyle = barrelGradient;
        ctx.fillRect(0, -5, 30, 10);
        
        ctx.fillStyle = '#222';
        ctx.fillRect(25, -7, 8, 14);
        
        ctx.restore();
    }
}

class Projectile {
    constructor(x, y, target, damage, color, towerConfig) {
        this.x = x;
        this.y = y;
        this.target = target;
        this.damage = damage;
        this.color = color;
        this.towerConfig = towerConfig;
        this.speed = 12;
        this.radius = 6;
        this.trail = [];
        this.maxTrailLength = 10;
    }
    
    update(deltaTime) {
        this.trail.push({ x: this.x, y: this.y });
        if (this.trail.length > this.maxTrailLength) {
            this.trail.shift();
        }
        
        if (!enemies.includes(this.target)) {
            return false;
        }
        
        const dx = this.target.x - this.x;
        const dy = this.target.y - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < this.speed + this.target.radius) {
            if (this.towerConfig.splash) {
                const splashRadius = this.towerConfig.splashRadius || 80;
                for (const enemy of enemies) {
                    const eDist = Math.sqrt(
                        Math.pow(enemy.x - this.x, 2) + 
                        Math.pow(enemy.y - this.y, 2)
                    );
                    if (eDist <= splashRadius) {
                        enemy.takeDamage(this.damage, this.towerConfig);
                    }
                }
                for (let i = 0; i < 18; i++) {
                    particles.push(new Particle(this.x, this.y, this.color));
                }
            } else {
                this.target.takeDamage(this.damage, this.towerConfig);
            }
            return false;
        }
        
        this.x += (dx / dist) * this.speed;
        this.y += (dy / dist) * this.speed;
        return true;
    }
    
    draw() {
        for (let i = 0; i < this.trail.length; i++) {
            const alpha = i / this.trail.length;
            const size = this.radius * alpha * 0.8;
            ctx.beginPath();
            ctx.arc(this.trail[i].x, this.trail[i].y, size, 0, Math.PI * 2);
            ctx.fillStyle = this.color + Math.floor(alpha * 128).toString(16).padStart(2, '0');
            ctx.fill();
        }
        
        ctx.save();
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 15;
        
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        const gradient = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.radius);
        gradient.addColorStop(0, '#fff');
        gradient.addColorStop(0.3, this.color);
        gradient.addColorStop(1, this.color);
        ctx.fillStyle = gradient;
        ctx.fill();
        
        ctx.restore();
    }
}

class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.vx = (Math.random() - 0.5) * 8;
        this.vy = (Math.random() - 0.5) * 8;
        this.life = 50;
        this.maxLife = 50;
        this.size = Math.random() * 5 + 2;
        this.rotation = Math.random() * Math.PI * 2;
        this.rotationSpeed = (Math.random() - 0.5) * 0.2;
    }
    
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vx *= 0.94;
        this.vy *= 0.94;
        this.rotation += this.rotationSpeed;
        this.life--;
        return this.life > 0;
    }
    
    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);
        ctx.globalAlpha = this.life / this.maxLife;
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 10;
        
        ctx.beginPath();
        ctx.arc(0, 0, this.size * (this.life / this.maxLife), 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
        
        ctx.restore();
    }
}

function drawMap() {
    const bgGradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    bgGradient.addColorStop(0, '#1a1a2e');
    bgGradient.addColorStop(0.5, '#16213e');
    bgGradient.addColorStop(1, '#0f3460');
    ctx.fillStyle = bgGradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
            const tileGradient = ctx.createLinearGradient(
                x * TILE_SIZE, y * TILE_SIZE,
                (x + 1) * TILE_SIZE, (y + 1) * TILE_SIZE
            );
            tileGradient.addColorStop(0, '#1e1e3a');
            tileGradient.addColorStop(1, '#161630');
            ctx.fillStyle = tileGradient;
            ctx.fillRect(x * TILE_SIZE + 1, y * TILE_SIZE + 1, TILE_SIZE - 2, TILE_SIZE - 2);
            
            ctx.strokeStyle = '#252550';
            ctx.lineWidth = 1;
            ctx.strokeRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
        }
    }
    
    ctx.save();
    ctx.shadowColor = '#0f3460';
    ctx.shadowBlur = 10;
    
    ctx.strokeStyle = '#0f3460';
    ctx.lineWidth = TILE_SIZE - 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(path[0].x * TILE_SIZE + TILE_SIZE / 2, path[0].y * TILE_SIZE + TILE_SIZE / 2);
    for (let i = 1; i < path.length; i++) {
        ctx.lineTo(path[i].x * TILE_SIZE + TILE_SIZE / 2, path[i].y * TILE_SIZE + TILE_SIZE / 2);
    }
    ctx.stroke();
    
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#1a4a7a';
    ctx.lineWidth = TILE_SIZE - 12;
    ctx.beginPath();
    ctx.moveTo(path[0].x * TILE_SIZE + TILE_SIZE / 2, path[0].y * TILE_SIZE + TILE_SIZE / 2);
    for (let i = 1; i < path.length; i++) {
        ctx.lineTo(path[i].x * TILE_SIZE + TILE_SIZE / 2, path[i].y * TILE_SIZE + TILE_SIZE / 2);
    }
    ctx.stroke();
    ctx.restore();
    
    const startX = path[0].x * TILE_SIZE + TILE_SIZE / 2;
    const startY = path[0].y * TILE_SIZE + TILE_SIZE / 2;
    
    ctx.save();
    ctx.shadowColor = '#4CAF50';
    ctx.shadowBlur = 25;
    
    const startGradient = ctx.createRadialGradient(startX, startY, 0, startX, startY, 20);
    startGradient.addColorStop(0, '#81C784');
    startGradient.addColorStop(0.5, '#4CAF50');
    startGradient.addColorStop(1, '#2E7D32');
    
    ctx.fillStyle = startGradient;
    ctx.beginPath();
    ctx.arc(startX, startY, 20, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('入口', startX, startY);
    ctx.restore();
    
    const endX = path[path.length - 1].x * TILE_SIZE + TILE_SIZE / 2;
    const endY = path[path.length - 1].y * TILE_SIZE + TILE_SIZE / 2;
    
    ctx.save();
    ctx.shadowColor = '#E91E63';
    ctx.shadowBlur = 25;
    
    const endGradient = ctx.createRadialGradient(endX, endY, 0, endX, endY, 20);
    endGradient.addColorStop(0, '#F48FB1');
    endGradient.addColorStop(0.5, '#E91E63');
    endGradient.addColorStop(1, '#AD1457');
    
    ctx.fillStyle = endGradient;
    ctx.beginPath();
    ctx.arc(endX, endY, 20, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('终点', endX, endY);
    ctx.restore();
    
    if (selectedTower) {
        const gridX = Math.floor(mouseX / TILE_SIZE);
        const gridY = Math.floor(mouseY / TILE_SIZE);
        const canPlace = !isOnPath(gridX, gridY) && !hasTower(gridX, gridY);
        
        ctx.save();
        ctx.globalAlpha = 0.5;
        const centerX = gridX * TILE_SIZE + TILE_SIZE / 2;
        const centerY = gridY * TILE_SIZE + TILE_SIZE / 2;
        
        ctx.beginPath();
        ctx.arc(centerX, centerY, towerTypes[selectedTower].range, 0, Math.PI * 2);
        ctx.strokeStyle = canPlace ? '#00FF00' : '#FF0000';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = canPlace ? 'rgba(0, 255, 0, 0.1)' : 'rgba(255, 0, 0, 0.1)';
        ctx.fill();
        
        ctx.beginPath();
        ctx.arc(centerX, centerY, 18, 0, Math.PI * 2);
        ctx.fillStyle = canPlace ? towerTypes[selectedTower].color : '#FF0000';
        ctx.fill();
        ctx.restore();
    }
}

function isOnPath(gridX, gridY) {
    for (let i = 0; i < path.length - 1; i++) {
        const start = path[i];
        const end = path[i + 1];
        
        const minX = Math.min(start.x, end.x);
        const maxX = Math.max(start.x, end.x);
        const minY = Math.min(start.y, end.y);
        const maxY = Math.max(start.y, end.y);
        
        if (gridX >= minX && gridX <= maxX && gridY >= minY && gridY <= maxY) {
            return true;
        }
    }
    return false;
}

function hasTower(gridX, gridY) {
    for (const tower of towers) {
        const tx = Math.floor(tower.x / TILE_SIZE);
        const ty = Math.floor(tower.y / TILE_SIZE);
        if (tx === gridX && ty === gridY) {
            return true;
        }
    }
    return false;
}

function startWave() {
    if (waveInProgress || gameOver) return;
    
    waveInProgress = true;
    const enemyCount = 6 + wave * 2;
    let spawned = 0;
    
    const spawnInterval = setInterval(() => {
        if (spawned >= enemyCount || gameOver) {
            clearInterval(spawnInterval);
            return;
        }
        
        let type = 'normal';
        const rand = Math.random();
        if (wave >= 3 && rand < 0.25) {
            type = 'tank';
        } else if (wave >= 2 && rand < 0.45) {
            type = 'fast';
        }
        
        enemies.push(new Enemy(type));
        spawned++;
    }, 750);
}

function checkWaveComplete() {
    if (waveInProgress && enemies.length === 0) {
        waveInProgress = false;
        wave++;
        const bonus = 100 + wave * 15;
        gold += bonus;
        score += 200;
        floatingTexts.push(new FloatingText(canvas.width / 2, canvas.height / 2, `波次完成! +${bonus}金币`, '#FFD700'));
        updateUI();
    }
}

function updateUI() {
    document.getElementById('gold').textContent = gold;
    document.getElementById('lives').textContent = lives;
    document.getElementById('wave').textContent = wave;
    document.getElementById('score').textContent = score;
    
    document.querySelectorAll('.tower').forEach(tower => {
        const type = tower.dataset.tower;
        const cost = towerTypes[type].cost;
        tower.style.opacity = gold >= cost ? '1' : '0.5';
    });
    
    if (lives <= 0 && !gameOver) {
        endGame(false);
    }
}

function endGame(victory) {
    gameOver = true;
    const gameOverDiv = document.getElementById('game-over');
    const title = document.getElementById('game-over-title');
    const message = document.getElementById('game-over-message');
    const finalScore = document.getElementById('final-score');
    
    if (victory) {
        title.textContent = '🎉 胜利！';
        message.textContent = '恭喜你完成了所有波次！';
    } else {
        title.textContent = '💀 游戏结束';
        message.textContent = '你的生命已耗尽！';
    }
    
    finalScore.textContent = score;
    gameOverDiv.classList.remove('hidden');
}

function resetGame() {
    gold = 250;
    lives = 30;
    wave = 1;
    score = 0;
    gameOver = false;
    waveInProgress = false;
    towers = [];
    enemies = [];
    projectiles = [];
    particles = [];
    floatingTexts = [];
    selectedTower = null;
    
    document.getElementById('game-over').classList.add('hidden');
    document.querySelectorAll('.tower').forEach(t => t.classList.remove('selected'));
    updateUI();
}

function gameLoop(currentTime) {
    deltaTime = currentTime - lastTime;
    lastTime = currentTime;
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    drawMap();
    
    if (!gameOver) {
        towers.forEach(tower => {
            tower.update(deltaTime);
            tower.draw();
        });
        
        enemies = enemies.filter(enemy => {
            const alive = enemy.update(deltaTime);
            if (alive) enemy.draw();
            return alive;
        });
        
        projectiles = projectiles.filter(proj => {
            const active = proj.update(deltaTime);
            if (active) proj.draw();
            return active;
        });
        
        particles = particles.filter(particle => {
            const active = particle.update();
            if (active) particle.draw();
            return active;
        });
        
        floatingTexts = floatingTexts.filter(text => {
            const active = text.update();
            if (active) text.draw();
            return active;
        });
        
        checkWaveComplete();
    } else {
        particles = particles.filter(particle => {
            const active = particle.update();
            if (active) particle.draw();
            return active;
        });
    }
    
    requestAnimationFrame(gameLoop);
}

canvas.addEventListener('click', (e) => {
    if (gameOver) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const gridX = Math.floor(x / TILE_SIZE);
    const gridY = Math.floor(y / TILE_SIZE);
    
    if (selectedTower) {
        if (!isOnPath(gridX, gridY) && !hasTower(gridX, gridY)) {
            const cost = towerTypes[selectedTower].cost;
            if (gold >= cost) {
                gold -= cost;
                towers.push(new Tower(
                    gridX * TILE_SIZE + TILE_SIZE / 2,
                    gridY * TILE_SIZE + TILE_SIZE / 2,
                    selectedTower
                ));
                updateUI();
            }
        }
    }
});

canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
});

document.querySelectorAll('.tower').forEach(tower => {
    tower.addEventListener('click', (e) => {
        e.stopPropagation();
        const type = tower.dataset.tower;
        const cost = towerTypes[type].cost;
        
        if (gold >= cost) {
            document.querySelectorAll('.tower').forEach(t => t.classList.remove('selected'));
            tower.classList.add('selected');
            selectedTower = type;
        }
    });
});

document.getElementById('start-wave').addEventListener('click', startWave);
document.getElementById('restart').addEventListener('click', resetGame);
document.getElementById('play-again').addEventListener('click', resetGame);

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        selectedTower = null;
        document.querySelectorAll('.tower').forEach(t => t.classList.remove('selected'));
    } else if (e.key === '1') {
        document.querySelector('[data-tower="basic"]').click();
    } else if (e.key === '2') {
        document.querySelector('[data-tower="sniper"]').click();
    } else if (e.key === '3') {
        document.querySelector('[data-tower="slow"]').click();
    } else if (e.key === '4') {
        document.querySelector('[data-tower="cannon"]').click();
    } else if (e.key === ' ' || e.key === 'Enter') {
        startWave();
    }
});

updateUI();
requestAnimationFrame(gameLoop);
