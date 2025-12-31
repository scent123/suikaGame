const { Engine, Runner, Bodies, Composite, Events } = Matter;

/**
 * [정밀 조정 가이드]
 * 1. size: 캐릭터 '본체'의 실제 충돌 지름입니다. (작을수록 캐릭터끼리 더 밀착됨)
 * 2. renderScale: 이미지 전체 크기 / 캐릭터 본체 크기 비율입니다.
 * - 캐릭터가 히트박스보다 작아서 공중에 떠 보인다면 이 값을 키우세요.
 * - 캐릭터가 벽을 너무 많이 뚫는다면 이 값을 줄이세요.
 */
const fruitData = [
    { size: 24, renderScale: 1, image: "./images/카를로타.png", score: 2 },    
    { size: 40, renderScale: 1, image: "./images/앙코.png", score: 4 },    
    { size: 56, renderScale: 1, image: "./images/카르티시아.png", score: 8 },    
    { size: 72, renderScale: 1, image: "./images/금희.png", score: 16 },    
    { size: 88, renderScale: 1, image: "./images/루파.png", score: 32 },   
    { size: 104, renderScale: 1, image: "./images/갈브레나.png", score: 64 },   
    { size: 120, renderScale: 1, image: "./images/젠니.png", score: 128 },  
    { size: 136, renderScale: 1, image: "./images/파수인.png", score: 256 }, 
    { size: 152, renderScale: 1, image: "./images/유노.png", score: 512 }, 
    { size: 170, renderScale: 1, image: "./images/아우구스타.png", score: 1024 }, 
    { size: 200, renderScale: 1, image: "./images/칸타렐라.png", score: 2048 } 
];

let engine, world, runner;
let currentFruitType, nextFruitType;
let score = 0, bestScore = parseInt(localStorage.getItem("watermelon-best")) || 0;
let isClickable = true, currentX = 200, gameOver = false;

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const images = fruitData.map(f => {
    const img = new Image(); img.src = f.image; f.img = img; return img;
});

Promise.all(images.map(i => new Promise(res => i.onload = res))).then(() => init());

function init() {
    canvas.width = 400; canvas.height = 600;
    engine = Engine.create(); world = engine.world;
    runner = Runner.create(); Runner.run(runner, engine);

    // 벽을 아주 두껍게(100) 설정하여 이미지가 커져도 뚫고 나가는 것을 방지
    const ground = Bodies.rectangle(200, 645, 600, 100, { isStatic: true }); // 바닥을 아래로 내림
    const wallL = Bodies.rectangle(-50, 300, 100, 600, { isStatic: true });
    const wallR = Bodies.rectangle(450, 300, 100, 600, { isStatic: true });
    Composite.add(world, [ground, wallL, wallR]);

    currentFruitType = getRandomType();
    nextFruitType = getRandomType();
    setupEvolutionTree();
    updateUI();

    window.addEventListener("contextmenu", e => e.preventDefault());
    canvas.addEventListener("pointermove", (e) => {
        const rect = canvas.getBoundingClientRect();
        currentX = Math.max(25, Math.min(375, e.clientX - rect.left));
        document.getElementById("cloud-cursor").style.left = `${currentX - 55}px`;
    });
    canvas.addEventListener("pointerdown", handleDown);
    document.querySelectorAll(".restart-btn").forEach(btn => btn.onclick = () => location.reload());

    Events.on(engine, "collisionStart", handleCollision);
    loop();
}

function getRandomType() { return Math.floor(Math.random() * 4); }

function setupEvolutionTree() {
    const container = document.getElementById("evolution-circle-container");
    if(!container) return;
    fruitData.forEach((f, i) => {
        const item = document.createElement("div");
        item.className = "evo-item";
        const angle = (i + 1) * 30;
        const rad = (angle - 90) * (Math.PI / 180);
        const r = 80;
        item.style.left = `${110 + r * Math.cos(rad)}px`;
        item.style.top = `${110 + r * Math.sin(rad)}px`;
        item.style.backgroundImage = `url('${f.image}')`;
        const num = document.createElement("div");
        num.className = "evo-number"; num.innerText = i + 1;
        item.appendChild(num);
        container.appendChild(item);
    });
}

function updateUI() {
    document.getElementById("pc-score").innerText = score;
    document.getElementById("m-score").innerText = score;
    if (score > bestScore) {
        bestScore = score;
        localStorage.setItem("watermelon-best", bestScore);
    }
    const pcB = document.getElementById("pc-best"), mB = document.getElementById("m-best");
    if(pcB) pcB.innerText = bestScore; if(mB) mB.innerText = bestScore;

    const curData = fruitData[currentFruitType];
    const curPrev = document.getElementById("current-fruit-preview");
    // 프리뷰도 실제 렌더링 크기에 맞춤
    const displaySize = curData.size * curData.renderScale;
    curPrev.style.width = `${displaySize}px`;
    curPrev.style.height = `${displaySize}px`;
    curPrev.style.backgroundImage = `url('${curData.image}')`;

    const nextImg = `url('${fruitData[nextFruitType].image}')`;
    document.getElementById("pc-next-preview").style.backgroundImage = nextImg;
    document.getElementById("m-next-preview").style.backgroundImage = nextImg;
}

function handleDown(e) {
    if (e.button !== 0 || !isClickable || gameOver) return;
    const rect = canvas.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) return;

    isClickable = false;
    spawnFruit(currentFruitType, currentX, 40);
    currentFruitType = nextFruitType;
    nextFruitType = getRandomType();
    updateUI();
    setTimeout(() => { isClickable = true; }, 600);
}

function spawnFruit(type, x, y) {
    const data = fruitData[type];
    const fruit = Bodies.circle(x, y, data.size / 2, { label: "fruit", restitution: 0.3, friction: 0.1 });
    fruit.fruitType = type;
    Composite.add(world, fruit);
}

function handleCollision(event) {
    event.pairs.forEach((pair) => {
        const { bodyA, bodyB } = pair;
        if (bodyA.label === "fruit" && bodyB.label === "fruit" && bodyA.fruitType === bodyB.fruitType && !bodyA.isRemoving) {
            const type = bodyA.fruitType;
            if (type >= fruitData.length - 1) return;
            bodyA.isRemoving = true; bodyB.isRemoving = true;
            const pos = { x: (bodyA.position.x + bodyB.position.x)/2, y: (bodyA.position.y + bodyB.position.y)/2 };
            Composite.remove(world, bodyA); Composite.remove(world, bodyB);
            spawnFruit(type + 1, pos.x, pos.y);
            createMergeEffect(pos.x, pos.y);
            score += fruitData[type+1].score;
            updateUI(); 
        }
    });
}

function createMergeEffect(x, y) {
    const container = document.getElementById("game-container");
    for (let i = 0; i < 8; i++) {
        const p = document.createElement("div");
        p.className = "particle";
        p.style.width = "16px"; p.style.height = "16px"; p.style.backgroundColor = "#fff";
        p.style.left = x + "px"; p.style.top = y + "px";
        container.appendChild(p);
        const angle = (Math.PI * 2 / 8) * i;
        const vel = 40 + Math.random() * 30;
        requestAnimationFrame(() => {
            p.style.transform = `translate(${Math.cos(angle) * vel}px, ${Math.sin(angle) * vel}px) scale(0)`;
            p.style.opacity = "0";
        });
        setTimeout(() => p.remove(), 600);
    }
}

function loop() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    Composite.allBodies(world).forEach(body => {
        if (body.label === "fruit") {
            const data = fruitData[body.fruitType];
            // 각 과일 고유의 renderScale 적용
            const drawSize = data.size * data.renderScale;
            ctx.save();
            ctx.translate(body.position.x, body.position.y);
            ctx.rotate(body.angle);
            ctx.drawImage(data.img, -drawSize/2, -drawSize/2, drawSize, drawSize);
            ctx.restore();
            if (body.position.y < 100 && body.velocity.y < 0.1 && !isClickable && !gameOver) {
                gameOver = true; alert("GAME OVER! SCORE: " + score); location.reload();
            }
        }
    });
    requestAnimationFrame(loop);
}