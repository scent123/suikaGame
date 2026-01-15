const { Engine, Runner, Bodies, Composite, Events } = Matter;

const DEBUG_MODE = false; // 히트박스 시각화 여부

const characterData = [
    { size: 24, score: 2, image: "./images/카를로타.png", renderScale: 1.1 },
    { size: 40, score: 4, image: "./images/앙코.png", renderScale: 1.1 },
    { size: 56, score: 8, image: "./images/카르티시아.png", renderScale: 1.1 },
    { size: 72, score: 16, image: "./images/금희.png", renderScale: 1.1 },
    { size: 88, score: 32, image: "./images/루파.png", renderScale: 1.1 },
    { size: 104, score: 64, image: "./images/갈브레나.png", renderScale: 1.1 },
    { size: 120, score: 128, image: "./images/젠니.png", renderScale: 1.1 },
    { size: 136, score: 256, image: "./images/파수인.png", renderScale: 1.1 },
    { size: 152, score: 512, image: "./images/유노.png", renderScale: 1.1 },
    { size: 168, score: 1024, image: "./images/아우구스타.png", renderScale: 1.1 },
    { size: 184, score: 2048, image: "./images/칸타렐라.png", renderScale: 1.1 }
];

let engine, world, runner, canvas, ctx;
let currentCharacterType, nextCharacterType;
let score = 0, bestScore = parseInt(localStorage.getItem("watermelon-best")) || 0;
let isClickable = true, currentX = 240, gameOver = false;
let animationId, overTime = 0;

// 게임 플레이 영역
const GAME_WIDTH = 480;
const GAME_HEIGHT = 600;

// ==========================================
// Music Player
// ==========================================
let player;
let isLooping = false;
const PLAYLISTS = [
    'OLAK5uy_nWucafcxNq1i70xVWK5reeqWX83QFK8yo',
];
let currentPlaylistIndex = 0;

const tag = document.createElement('script');
tag.src = "https://www.youtube.com/iframe_api";
const firstScriptTag = document.getElementsByTagName('script')[0];
firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);

function onYouTubeIframeAPIReady() {
    player = new YT.Player('youtube-player-hidden', {
        height: '0', width: '0',
        playerVars: {
            'listType': 'playlist',
            'list': PLAYLISTS[currentPlaylistIndex],
            'autoplay': 0, 'loop': 0
        },
        events: { 'onReady': onPlayerReady, 'onStateChange': onPlayerStateChange }
    });
}

function onPlayerReady(event) {
    setupPlayerControls();
    setTimeout(() => {
        if (player.getPlaylist()) {
            createPlaylistUI(player.getPlaylist());
            const data = player.getVideoData();
            if (data && data.title) updatePlayerUI(data.video_id, data.title);
        }
    }, 1000);
}

function onPlayerStateChange(event) {
    const playBtnIcon = document.querySelector("#btn-play i");
    if (event.data == YT.PlayerState.PLAYING) {
        playBtnIcon.className = "fa-solid fa-pause";
        setTimeout(() => {
            const videoData = player.getVideoData();
            updatePlayerUI(videoData.video_id, videoData.title);
            const idx = player.getPlaylistIndex();
            document.querySelectorAll("#playlist-ul li").forEach((li, i) => {
                li.classList.toggle("playing", i === idx);
            });
        }, 500);
    } else if (event.data == YT.PlayerState.ENDED) {
        playBtnIcon.className = "fa-solid fa-play";
        if (isLooping) player.playVideo();
    } else {
        playBtnIcon.className = "fa-solid fa-play";
    }
}

function updatePlayerUI(videoId, title) {
    const safeTitle = (title && title !== "") ? title : "Playing from Sound Archive...";
    document.getElementById("current-song-title").innerText = safeTitle;
    if (videoId) {
        const thumbUrl = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
        document.getElementById("player-bg-thumb").style.backgroundImage = `url('${thumbUrl}')`;
    }
}

function setupPlayerControls() {
    document.getElementById("btn-loop").addEventListener("click", (e) => {
        isLooping = !isLooping;
        e.currentTarget.classList.toggle("active", isLooping);
    });
    document.getElementById("btn-prev").addEventListener("click", () => player.previousVideo());
    document.getElementById("btn-play").addEventListener("click", () => {
        const state = player.getPlayerState();
        if (state === YT.PlayerState.PLAYING) player.pauseVideo();
        else player.playVideo();
    });
    document.getElementById("btn-next").addEventListener("click", () => player.nextVideo());
    const playlistPopup = document.getElementById("playlist-popup");
    document.getElementById("btn-list").addEventListener("click", () => {
        playlistPopup.classList.remove("hidden");
    });
    document.getElementById("btn-close-list").addEventListener("click", () => {
        playlistPopup.classList.add("hidden");
    });
}

function createPlaylistUI(playlist) {
    const ul = document.getElementById("playlist-ul");
    ul.innerHTML = "";
    if (!playlist) return;
    playlist.forEach((videoId, index) => {
        const li = document.createElement("li");
        const thumb = document.createElement("img");
        thumb.src = `https://img.youtube.com/vi/${videoId}/default.jpg`;
        thumb.className = "thumb-img";
        li.appendChild(thumb);
        const info = document.createElement("div");
        info.className = "track-info";
        const title = document.createElement("span");
        title.className = "track-title";
        title.innerText = `Track ${index + 1}`;
        info.appendChild(title);
        li.appendChild(info);
        li.addEventListener("click", () => {
            player.playVideoAt(index);
            document.getElementById("playlist-popup").classList.add("hidden");
        });
        ul.appendChild(li);
    });
}

// ==========================================
// Game Logic
// ==========================================
const images = characterData.map(f => {
    const img = new Image(); img.src = f.image; f.img = img; return img;
});

window.onload = () => {
    Promise.all(images.map(i => new Promise(res => {
        if (i.complete) res(); else i.onload = res;
    }))).then(() => init());
};

function init() {
    canvas = document.getElementById("game-canvas");
    if (!canvas) return;
    ctx = canvas.getContext("2d");

    const dpr = window.devicePixelRatio || 1;
    // [3. 게임 영역] 확장된 너비 적용
    canvas.width = GAME_WIDTH * dpr;
    canvas.height = GAME_HEIGHT * dpr;
    ctx.scale(dpr, dpr);

    engine = Engine.create();
    world = engine.world;
    runner = Runner.create();
    Runner.run(runner, engine);

    const wallOptions = { isStatic: true, friction: 0.1, render: { visible: DEBUG_MODE } };

    // 벽 배치
    // 중심좌표(x, y), 너비, 높이
    Composite.add(world, [
        // 바닥: 중심(240, 610), 너비 600
        Bodies.rectangle(GAME_WIDTH / 2, GAME_HEIGHT + 10, GAME_WIDTH + 100, 40, wallOptions),
        // 왼쪽 벽: 중심(-20, 300) -> 0px 지점에 벽면이 오도록
        Bodies.rectangle(-20, GAME_HEIGHT / 2, 40, GAME_HEIGHT, wallOptions),
        // 오른쪽 벽: 중심(500, 300) -> 480px 지점에 벽면이 오도록
        Bodies.rectangle(GAME_WIDTH + 20, GAME_HEIGHT / 2, 40, GAME_HEIGHT, wallOptions)
    ]);

    currentCharacterType = getRandomType();
    nextCharacterType = getRandomType();
    setupEvolutionTree();
    updateUI();
    updateCursorIcon();

    const handleMove = (e) => {
        if (gameOver) return;
        const rect = canvas.getBoundingClientRect();
        const scaleX = GAME_WIDTH / rect.width;
        const rawX = (e.clientX - rect.left) * scaleX;
        const radius = characterData[currentCharacterType].size / 2;
        // 480px 폭 안에서 이동 제한
        currentX = Math.max(radius + 6, Math.min((GAME_WIDTH - 6) - radius, rawX));

        const cursor = document.getElementById("cloud-cursor");
        if (cursor) cursor.style.left = `${currentX}px`;
    };

    window.addEventListener("pointermove", handleMove);
    canvas.addEventListener("pointerdown", (e) => {
        handleMove(e);
        if (!isClickable || gameOver) return;
        dropCharacter();
    });

    Events.on(engine, "collisionStart", handleCollision);
    loop();
}

function dropCharacter() {
    isClickable = false;
    spawnCharacter(currentCharacterType, currentX, 50);
    currentCharacterType = nextCharacterType;
    nextCharacterType = getRandomType();
    updateUI();
    updateCursorIcon();
    setTimeout(() => { if (!gameOver) isClickable = true; }, 450);
}

function spawnCharacter(type, x, y) {
    const data = characterData[type];
    const radius = data.size / 2;
    const safeX = Math.max(radius + 5, Math.min((GAME_WIDTH - 5) - radius, x));

    // 물리엔진 수정 - restitution(탄성) , friction(마찰력)
    const character = Bodies.circle(safeX, y, radius, {
        label: "character",
        restitution: 0.15, 
        friction: 0.2,     
    });
    character.characterType = type;
    Composite.add(world, character);
}

function updateCursorIcon() {
    const cursor = document.getElementById("cloud-cursor");
    if (!cursor) return;
    cursor.innerHTML = "";

    const data = characterData[currentCharacterType];
    const img = document.createElement("img");
    img.src = data.image;

    const drawSize = data.size * (data.renderScale || 1.0);
    cursor.style.width = `${drawSize}px`;
    cursor.style.height = `${drawSize}px`;
    cursor.appendChild(img);
}

function updateUI() {
    document.getElementById("score-display").innerText = score;
    if (score > bestScore) {
        bestScore = score;
        localStorage.setItem("watermelon-best", bestScore);
    }
    document.getElementById("best-score-display").innerText = bestScore;
    const nextEl = document.getElementById("next-preview");
    if (nextEl) nextEl.style.backgroundImage = `url('${characterData[nextCharacterType].image}')`;
}

function loop() {
    ctx.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // 가이드라인
    if (isClickable && !gameOver) {
        ctx.beginPath();
        ctx.moveTo(currentX, 50); ctx.lineTo(currentX, GAME_HEIGHT);
        ctx.setLineDash([5, 5]); ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
        ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
    }

    // 데드라인
    ctx.beginPath();
    ctx.moveTo(0, 20); ctx.lineTo(GAME_WIDTH, 20);
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = overTime > 60 ? "#ff0000" : "rgba(255, 0, 0, 0)";
    ctx.lineWidth = 3;
    ctx.stroke(); ctx.setLineDash([]);

    let isAnyOver = false;

    Composite.allBodies(world).forEach(body => {
        if (body.label === "character") {
            const data = characterData[body.characterType];
            const img = data.img;
            ctx.save();
            ctx.translate(body.position.x, body.position.y);
            ctx.rotate(body.angle);

            const baseSize = data.size * (data.renderScale || 1.0);
            const ratio = img.width / img.height;
            let drawW, drawH;
            if (ratio > 1) { drawW = baseSize; drawH = baseSize / ratio; }
            else { drawH = baseSize; drawW = baseSize * ratio; }

            ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

            if (DEBUG_MODE) {
                ctx.beginPath();
                ctx.ellipse(0, 0, drawW / 2, drawH / 2, 0, 0, Math.PI * 2);
                ctx.strokeStyle = "rgba(255, 0, 0, 0.8)"; ctx.lineWidth = 2; ctx.stroke();
            }
            ctx.restore();

            // 게임 오버 조건
            if (body.position.y < 40 && Math.abs(body.velocity.y) < 0.2 && body.position.y > -50) {
                if (isClickable) isAnyOver = true;
            }
        }
    });

    if (isAnyOver) {
        overTime++;
        if (overTime > 90) { finishGame(); return; }
    } else { overTime = Math.max(0, overTime - 5); }

    animationId = requestAnimationFrame(loop);
}

function finishGame() {
    gameOver = true;
    Runner.stop(runner);
    cancelAnimationFrame(animationId);
    // 게임오버 시 박스 상단이 빨갛게 변함
    document.getElementById("box-outer").style.borderTop = "12px solid red";
    setTimeout(() => { alert("WAVE ENDED. RESONANCE SCORE: " + score); location.reload(); }, 100);
}

function handleCollision(event) {
    if (gameOver) return;
    event.pairs.forEach((pair) => {
        const { bodyA, bodyB } = pair;
        if (bodyA.label === "character" && bodyB.label === "character" &&
            bodyA.characterType === bodyB.characterType && !bodyA.isRemoving && !bodyB.isRemoving) {

            const type = bodyA.characterType;
            if (type >= characterData.length - 1) return;

            bodyA.isRemoving = true; bodyB.isRemoving = true;
            const pos = { x: (bodyA.position.x + bodyB.position.x) / 2, y: (bodyA.position.y + bodyB.position.y) / 2 };
            Composite.remove(world, bodyA); Composite.remove(world, bodyB);
            spawnCharacter(type + 1, pos.x, pos.y);
            createMergeEffect(pos.x, pos.y);
            score += characterData[type + 1].score; updateUI();
        }
    });
}

function createMergeEffect(x, y) {
    const container = document.getElementById("game-container");
    if (!container) return;
    for (let i = 0; i < 8; i++) {
        const p = document.createElement("div");
        p.className = "particle";
        p.style.position = "absolute";
        p.style.width = "8px"; p.style.height = "8px";
        p.style.backgroundColor = "#d4b185";
        p.style.borderRadius = "50%"; p.style.boxShadow = "0 0 8px #d4b185";
        p.style.left = x + "px"; p.style.top = y + "px"; p.style.zIndex = "100";
        container.appendChild(p);
        const angle = (Math.PI * 2 / 8) * i; const velocity = 50 + Math.random() * 20;
        setTimeout(() => {
            p.style.transition = "all 0.6s ease-out";
            p.style.transform = `translate(${Math.cos(angle) * velocity}px, ${Math.sin(angle) * velocity}px) scale(0)`;
            p.style.opacity = "0";
        }, 10);
        setTimeout(() => p.remove(), 600);
    }
}

function getRandomType() { return Math.floor(Math.random() * 4); }

function setupEvolutionTree() {
    const container = document.getElementById("evolution-circle-container");
    if (!container) return;
    container.innerHTML = "";
    const radius = 85; const parentCenter = 110;
    characterData.forEach((f, i) => {
        const item = document.createElement("div");
        item.className = "evo-item";
        const angleDegree = (i / characterData.length) * 360 - 90;
        const angleRad = angleDegree * (Math.PI / 180);
        const x = parentCenter + radius * Math.cos(angleRad);
        const y = parentCenter + radius * Math.sin(angleRad);
        item.style.left = `${x}px`; item.style.top = `${y}px`;
        item.style.transform = "translate(-50%, -50%)";
        item.style.backgroundImage = `url('${f.image}')`;
        container.appendChild(item);
    });
}

// 치트키 (콘솔용)
window.setCharacter = (index) => {
    if (index >= 0 && index < characterData.length) {
        currentCharacterType = index;
        updateCursorIcon();
        console.log(`[Cheat] Changed current character to: ${index}`);
    }
};