(function(){
        // ---------- CANVAS ----------
        const canvas = document.getElementById('gameCanvas');
        const ctx = canvas.getContext('2d');
        const cw = 1000, ch = 600;
        canvas.width = cw;
        canvas.height = ch;
        
        // O'yin parametrlari
        let gameRunning = false;
        let score = 0;
        let shots = 0;
        let highScore = 0;
        let animationId = null;
        
        // Fizika
        let balls = [];
        let cueBall = null;
        let isDragging = false;
        let dragStart = null;
        let power = 0;
        let powerAnim = null;
        
        // Stol chegaralari (cho'ntaklar bilan)
        const POCKETS = [
            { x: 45, y: 45, r: 22 },          // chap yuqori
            { x: cw/2, y: 35, r: 22 },         // yuqori o'rta
            { x: cw-45, y: 45, r: 22 },        // o'ng yuqori
            { x: 45, y: ch-45, r: 22 },        // chap pastki
            { x: cw/2, y: ch-35, r: 22 },      // pastki o'rta
            { x: cw-45, y: ch-45, r: 22 }      // o'ng pastki
        ];
        
        // LocalStorage
        function loadHighScore() {
            let saved = localStorage.getItem('billiardsHigh');
            if(saved && !isNaN(parseInt(saved))) {
                highScore = parseInt(saved);
                document.getElementById('highScoreValue').innerText = highScore;
            }
        }
        
        function updateHighScore() {
            if(score > highScore) {
                highScore = score;
                localStorage.setItem('billiardsHigh', highScore);
                document.getElementById('highScoreValue').innerText = highScore;
            }
        }
        
        function updateUI() {
            document.getElementById('scoreValue').innerText = score;
            document.getElementById('shotsValue').innerText = shots;
            updateHighScore();
        }
        
        // To'p klassi
        class Ball {
            constructor(x, y, radius, color, number=null) {
                this.x = x;
                this.y = y;
                this.vx = 0;
                this.vy = 0;
                this.radius = radius;
                this.color = color;
                this.number = number;
                this.isPocketed = false;
            }
            
            draw(ctx) {
                if(this.isPocketed) return;
                ctx.save();
                ctx.shadowBlur = 6;
                ctx.shadowColor = 'rgba(0,0,0,0.5)';
                ctx.beginPath();
                ctx.arc(this.x, this.y, this.radius, 0, Math.PI*2);
                ctx.fillStyle = this.color;
                ctx.fill();
                ctx.strokeStyle = '#333';
                ctx.lineWidth = 1.5;
                ctx.stroke();
                if(this.number) {
                    ctx.fillStyle = 'white';
                    ctx.font = `bold ${this.radius+4}px "Arial"`;
                    ctx.shadowBlur = 2;
                    ctx.fillText(this.number.toString(), this.x-7, this.y+7);
                }
                ctx.restore();
            }
            
            update() {
                if(this.isPocketed) return;
                this.x += this.vx;
                this.y += this.vy;
                // Friction
                this.vx *= 0.985;
                this.vy *= 0.985;
                if(Math.abs(this.vx) < 0.05 && Math.abs(this.vy) < 0.05) {
                    this.vx = 0;
                    this.vy = 0;
                }
                
                // Devor bilan to'qnashuv (stol chegaralari)
                const leftBound = 40 + this.radius;
                const rightBound = cw - 40 - this.radius;
                const topBound = 40 + this.radius;
                const bottomBound = ch - 40 - this.radius;
                
                if(this.x < leftBound) { this.x = leftBound; this.vx = -this.vx * 0.9; }
                if(this.x > rightBound) { this.x = rightBound; this.vx = -this.vx * 0.9; }
                if(this.y < topBound) { this.y = topBound; this.vy = -this.vy * 0.9; }
                if(this.y > bottomBound) { this.y = bottomBound; this.vy = -this.vy * 0.9; }
            }
            
            checkPocket() {
                if(this.isPocketed) return false;
                for(let pocket of POCKETS) {
                    const dx = this.x - pocket.x;
                    const dy = this.y - pocket.y;
                    const dist = Math.hypot(dx, dy);
                    if(dist < this.radius + pocket.r - 5) {
                        this.isPocketed = true;
                        return true;
                    }
                }
                return false;
            }
        }
        
        // To'qnashuv ikki shar orasida
        function handleCollision(b1, b2) {
            if(b1.isPocketed || b2.isPocketed) return;
            const dx = b2.x - b1.x;
            const dy = b2.y - b1.y;
            const dist = Math.hypot(dx, dy);
            const minDist = b1.radius + b2.radius;
            if(dist < minDist) {
                const angle = Math.atan2(dy, dx);
                const overlap = minDist - dist;
                const moveX = Math.cos(angle) * overlap * 0.5;
                const moveY = Math.sin(angle) * overlap * 0.5;
                b1.x -= moveX;
                b1.y -= moveY;
                b2.x += moveX;
                b2.y += moveY;
                
                const nx = dx / dist;
                const ny = dy / dist;
                const vrelx = b2.vx - b1.vx;
                const vrely = b2.vy - b1.vy;
                const dot = vrelx * nx + vrely * ny;
                if(dot < 0) {
                    const e = 0.92;
                    const imp = (1+e) * dot / 2;
                    b1.vx += imp * nx;
                    b1.vy += imp * ny;
                    b2.vx -= imp * nx;
                    b2.vy -= imp * ny;
                }
            }
        }
        
        // To'plarni joylashtirish (8-ball uchburchagi)
        function setupBalls() {
            balls = [];
            const startX = cw - 180;
            const startY = ch/2;
            const radius = 12;
            const colors = [
                '#FFD700', '#FF6B6B', '#4ECDC4', '#FFE66D', '#B5EAD7', '#C7B9FF', '#FF9F4A', '#FF6F91',
                '#FFFFFF', '#FFB347', '#77DD77', '#AEC6CF', '#FDFD96', '#F49AC2', '#FFB7B2'
            ];
            // uchburchak: 15 ta to'p
            let rows = 5;
            let count = 0;
            for(let row=0; row<rows; row++) {
                for(let col=0; col<=row; col++) {
                    count++;
                    if(count > 15) break;
                    let xOff = row * 24;
                    let yOff = (col - row/2) * 25;
                    let x = startX + xOff;
                    let y = startY + yOff;
                    let number = count;
                    let color = (count === 8) ? '#222222' : colors[(count-1) % colors.length];
                    balls.push(new Ball(x, y, radius, color, (count === 8) ? 8 : count));
                }
            }
            // Oq sharni alohida
            cueBall = new Ball(150, ch/2, 12, '#FFFFFF', null);
            balls.push(cueBall);
        }
        
        // Zarba berish
        function applyCueForce(dirX, dirY, force) {
            if(!gameRunning) return;
            if(cueBall.isPocketed) return;
            const maxForce = 22;
            const f = Math.min(maxForce, force * 1.2);
            cueBall.vx = dirX * f;
            cueBall.vy = dirY * f;
            shots++;
            updateUI();
            playSound('hit');
        }
        
        // Cho'ntakka tushish ballari
        function checkPocketAndScore() {
            let pocketedThisTurn = false;
            for(let i=0; i<balls.length; i++) {
                const b = balls[i];
                if(!b.isPocketed && b.checkPocket()) {
                    pocketedThisTurn = true;
                    if(b.number === 8) {
                        score += 50;
                        playSound('jackpot');
                    } else {
                        score += 10;
                        playSound('pocket');
                    }
                    updateUI();
                }
            }
            if(pocketedThisTurn) {
                // oq to'p tushdimi? agar tushsa, jazo
                if(cueBall.isPocketed) {
                    score = Math.max(0, score - 20);
                    updateUI();
                    playSound('foul');
                    // oq to'pni qayta joylashtirish
                    cueBall.isPocketed = false;
                    cueBall.x = 150;
                    cueBall.y = ch/2;
                    cueBall.vx = 0;
                    cueBall.vy = 0;
                }
            }
        }
        
        // Animatsiya loop
        function updatePhysics() {
            if(!gameRunning) return;
            // Harakat
            for(let b of balls) if(!b.isPocketed) b.update();
            // To'qnashuv
            for(let i=0; i<balls.length; i++) {
                for(let j=i+1; j<balls.length; j++) {
                    handleCollision(balls[i], balls[j]);
                }
            }
            checkPocketAndScore();
            // Harakat to'xtaganmi?
            let anyMoving = false;
            for(let b of balls) {
                if(!b.isPocketed && (Math.abs(b.vx) > 0.3 || Math.abs(b.vy) > 0.3)) {
                    anyMoving = true;
                    break;
                }
            }
            if(!anyMoving && gameRunning) {
                // O'yin to'xtadi, keyingi zarbani kutish
            }
        }
        
        // ---------- RENDER ----------
        function drawTable() {
            // Stol yuzasi
            ctx.fillStyle = '#1a7a3a';
            ctx.fillRect(0,0,cw,ch);
            // Chegaralar
            ctx.strokeStyle = '#8B5A2B';
            ctx.lineWidth = 8;
            ctx.strokeRect(30,30,cw-60,ch-60);
            ctx.fillStyle = '#5a3a1a';
            ctx.fillRect(0,0,cw,25);
            ctx.fillRect(0,ch-25,cw,25);
            ctx.fillRect(0,0,25,ch);
            ctx.fillRect(cw-25,0,25,ch);
            // Cho'ntaklar
            for(let p of POCKETS) {
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r-5, 0, Math.PI*2);
                ctx.fillStyle = '#2a1a0a';
                ctx.fill();
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r-8, 0, Math.PI*2);
                ctx.fillStyle = '#000000';
                ctx.fill();
            }
            // Chiziqlar
            ctx.beginPath();
            ctx.moveTo(cw/2, 30);
            ctx.lineTo(cw/2, ch-30);
            ctx.strokeStyle = '#ccaa77';
            ctx.setLineDash([10,15]);
            ctx.stroke();
            ctx.setLineDash([]);
        }
        
        function drawGuide() {
            if(!gameRunning) return;
            if(isDragging && dragStart && !cueBall.isPocketed) {
                const dx = dragStart.x - cueBall.x;
                const dy = dragStart.y - cueBall.y;
                const len = Math.hypot(dx, dy);
                if(len > 0.01) {
                    const normX = dx / len;
                    const normY = dy / len;
                    ctx.beginPath();
                    ctx.moveTo(cueBall.x, cueBall.y);
                    ctx.lineTo(cueBall.x - normX * (len+20), cueBall.y - normY * (len+20));
                    ctx.strokeStyle = '#ffaa55';
                    ctx.lineWidth = 4;
                    ctx.setLineDash([5,8]);
                    ctx.stroke();
                    ctx.setLineDash([]);
                }
            }
        }
        
        function render() {
            if(!gameRunning) return;
            drawTable();
            for(let b of balls) b.draw(ctx);
            drawGuide();
            // Kuch metrni yangilash
            const powerPercent = Math.min(100, (power / 25) * 100);
            document.getElementById('powerFill').style.width = powerPercent + '%';
        }
        
        function animationLoop() {
            if(!gameRunning) return;
            updatePhysics();
            render();
            animationId = requestAnimationFrame(animationLoop);
        }
        
        // ---------- MOUSE / TOUCH ----------
        function getMouseCoord(e) {
            const rect = canvas.getBoundingClientRect();
            const scaleX = cw / rect.width;
            const scaleY = ch / rect.height;
            let clientX, clientY;
            if(e.touches) {
                clientX = e.touches[0].clientX;
                clientY = e.touches[0].clientY;
            } else {
                clientX = e.clientX;
                clientY = e.clientY;
            }
            let canvasX = (clientX - rect.left) * scaleX;
            let canvasY = (clientY - rect.top) * scaleY;
            return { x: Math.min(cw-20, Math.max(20, canvasX)), y: Math.min(ch-20, Math.max(20, canvasY)) };
        }
        
        function onDragStartEvent(e) {
            if(!gameRunning) return;
            e.preventDefault();
            if(cueBall.isPocketed) return;
            const pos = getMouseCoord(e);
            const dx = pos.x - cueBall.x;
            const dy = pos.y - cueBall.y;
            const dist = Math.hypot(dx, dy);
            if(dist < cueBall.radius + 15) {
                isDragging = true;
                dragStart = { x: cueBall.x, y: cueBall.y };
                power = 0;
            }
        }
        
        function onDragMoveEvent(e) {
            if(!gameRunning || !isDragging) return;
            e.preventDefault();
            const pos = getMouseCoord(e);
            let dx = dragStart.x - pos.x;
            let dy = dragStart.y - pos.y;
            let len = Math.hypot(dx, dy);
            len = Math.min(25, len);
            power = len;
            dragStart = { x: cueBall.x, y: cueBall.y };
            render();
        }
        
        function onDragEndEvent(e) {
            if(!gameRunning || !isDragging) return;
            e.preventDefault();
            if(power > 0.5 && dragStart) {
                const pos = getMouseCoord(e);
                let dirX = dragStart.x - pos.x;
                let dirY = dragStart.y - pos.y;
                const len = Math.hypot(dirX, dirY);
                if(len > 0.01) {
                    dirX /= len;
                    dirY /= len;
                    applyCueForce(dirX, dirY, power);
                }
            }
            isDragging = false;
            dragStart = null;
            power = 0;
            render();
        }
        
        // Audio
        let audioCtx = null;
        function playSound(type) {
            if(!audioCtx && window.AudioContext) audioCtx = new AudioContext();
            if(!audioCtx) return;
            if(audioCtx.state === 'suspended') audioCtx.resume();
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            gain.gain.value = 0.12;
            let freq = 500;
            if(type === 'hit') { freq = 300; gain.gain.value = 0.2; }
            if(type === 'pocket') { freq = 880; }
            if(type === 'jackpot') { freq = 1400; gain.gain.value = 0.25; }
            if(type === 'foul') { freq = 150; }
            osc.frequency.value = freq;
            osc.type = 'sine';
            osc.start();
            gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.2);
            osc.stop(audioCtx.currentTime + 0.2);
        }
        
        // O'yinni boshqarish
        function resetGame() {
            score = 0;
            shots = 0;
            updateUI();
            setupBalls();
            gameRunning = true;
            isDragging = false;
            power = 0;
            if(animationId) cancelAnimationFrame(animationId);
            animationId = requestAnimationFrame(animationLoop);
        }
        
        function init() {
            loadHighScore();
            setupBalls();
            gameRunning = false;
            render();
            
            document.getElementById('startBtn').onclick = () => {
                resetGame();
                document.getElementById('startScreen').style.display = 'none';
                gameRunning = true;
            };
            document.getElementById('restartBtn').onclick = () => {
                resetGame();
                document.getElementById('gameOverScreen').style.display = 'none';
                gameRunning = true;
            };
            
            canvas.addEventListener('mousedown', onDragStartEvent);
            canvas.addEventListener('mousemove', onDragMoveEvent);
            canvas.addEventListener('mouseup', onDragEndEvent);
            canvas.addEventListener('touchstart', onDragStartEvent, {passive:false});
            canvas.addEventListener('touchmove', onDragMoveEvent, {passive:false});
            canvas.addEventListener('touchend', onDragEndEvent);
        }
        
        // gameOver funksiyasi
        window.gameOver = function() {
            if(!gameRunning) return;
            gameRunning = false;
            document.getElementById('finalScore').innerText = score;
            let msg = (score >= highScore && score>0) ? "YANGI REKORD! 🎉" : "";
            document.getElementById('recordMsg').innerText = msg;
            document.getElementById('gameOverScreen').style.display = 'flex';
            if(animationId) cancelAnimationFrame(animationId);
        };
        
        // Shar tushganda tekshirish va gameOver (barcha sharlar tushganda)
        setInterval(() => {
            if(gameRunning && balls.filter(b => !b.isPocketed && b !== cueBall).length === 0 && balls.length > 1) {
                gameOver();
            }
        }, 500);
        
        init();
    })();